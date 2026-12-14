// Bedienung der Seite /projektarbeit: Rechner, Umschalter, Karte und verknüpftes Streudiagramm.
// Zeichnet die Diagramme in der tatsächlichen Breite neu (gleiche Funktionen wie beim Build, src/lib/projektarbeit/diagramme.js).
// Alles läuft im Browser, nichts wird gesendet.
import datenJson from '../data/projektarbeit/daten.json';
import { berechne, anteilTiefer, zehnerpotenz } from '../lib/projektarbeit/pc.js';
import {
  histogramm, paarbalken, faktorbeitrag, faktorAnteile, gleicherBaustoff, plausibilisierung, varianten,
  treppe, streu, kartenLegende, prozent, tausender, faktor, METRIKEN, FAKTOR_LABEL
} from '../lib/projektarbeit/diagramme.js';

const d = datenJson as any;
const root = document.querySelector<HTMLElement>('.pa');

if (root) {
  root.classList.add('pa-js');
  root.querySelectorAll<HTMLElement>('[data-nur-js]').forEach(el => { el.hidden = false; });

  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const figur = (name: string) => $(`[data-diagramm="${name}"]`);
  const basis = d.varianten[0];
  const KORRELATION: Record<string, string> = { alter: 'median_alter', vor1973: 'anteil_vor_1973', durchlauf: 'anteil_durchlauftraeger', stahl: 'anteil_stahl' };

  const zustand = {
    land: 'beide' as 'beide' | 'usa' | 'ch', gruppen: false, bestand: 'baustoff', faktor: 'k3',
    variante: 'basisfall', kennwert: 'anteil' as 'anteil' | 'median', metrik: 'ratio', streuX: 'alter', staat: null as string | null
  };

  // ---------------------------------------------------------------- Rechner
  const form = $<HTMLFormElement>('.pa-form');
  const wert = (name: string) => (form?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null)?.value ?? '';
  function eingaben() {
    const zk = wert('zustandsklasse');
    // Leeres Feld = unbekannt (wie in der Arbeit: ungünstigster Wert bzw. 25 m)
    const zahl = (name: string) => { const v = wert(name).trim().replace(',', '.'); return v === '' ? null : Number(v); };
    return {
      baujahr: zahl('baujahr'), zustandsklasse: zk === '' ? null : Number(zk), baustoff: wert('baustoff'),
      brueckentyp: wert('brueckentyp'), tragsystem: wert('tragsystem'), ueberfuehrung: wert('ueberfuehrung'), spannweite: zahl('spannweite')
    };
  }
  function rechne(breite: number) {
    if (!form) return;
    const e = eingaben();
    const trag = form.elements.namedItem('tragsystem') as HTMLSelectElement;
    trag.disabled = !['Balken', 'Plattenbalken'].includes(e.brueckentyp);
    const res: any = berechne(e);
    const text = $('#pa-rechner-text');
    form.querySelectorAll<HTMLInputElement>('input[type="number"]').forEach(f => f.setAttribute('aria-invalid', 'false'));
    if ('fehler' in res) {
      if (text) text.textContent = res.fehler;
      const feld = res.fehler.startsWith('Baujahr') ? 'baujahr' : res.fehler.startsWith('Spannweite') ? 'spannweite' : '';
      if (feld) (form.elements.namedItem(feld) as HTMLInputElement).setAttribute('aria-invalid', 'true');
      return;
    }
    const fig = figur('treppe');
    if (fig) fig.innerHTML = treppe(res, basis, d.bins, { breite });
    const usa = anteilTiefer(res.pc, d.perzentile.usa), ch = anteilTiefer(res.pc, d.perzentile.ch);
    if (text) text.innerHTML = `<b>P<sub>c</sub> = ${zehnerpotenz(res.pc)}</b> pro Jahr. Höher als ${prozent(usa, 0)} der US-Brücken `
      + `und ${prozent(ch, 0)} der Schweizer Nationalstrassenbrücken${res.pc >= 1e-3 ? '; im Bereich hoher Werte ab 10<sup>−3</sup>' : ''}.`;
  }
  function vorlage(datensatz: string) {
    const b = d.beispiele.find((x: any) => x.datensatz === datensatz);
    if (!b || !form) return;
    const setze = (name: string, v: unknown) => { (form.elements.namedItem(name) as HTMLInputElement).value = String(v); };
    setze('baujahr', b.baujahr); setze('zustandsklasse', b.zustandsklasse); setze('baustoff', b.k9_gruppe); setze('brueckentyp', b.k8_gruppe);
    setze('tragsystem', b.tragsystem ?? 'Einfeldträger'); setze('ueberfuehrung', b.k6_gruppe); setze('spannweite', b.spannweite_m);
    form.querySelectorAll<HTMLInputElement>('input[data-fuer]').forEach(r => { r.value = wert(r.dataset.fuer!); });
    zeichne();
  }
  // Regler und Zahlenfeld gleichhalten: der Regler grob, das Feld genau (auch ausserhalb des Reglerbereichs)
  form?.addEventListener('input', ev => {
    const t = ev.target as HTMLInputElement;
    if (t.dataset.fuer) (form.elements.namedItem(t.dataset.fuer) as HTMLInputElement).value = t.value;
    else if (t.type === 'number') {
      const regler = form.querySelector<HTMLInputElement>(`input[data-fuer="${t.name}"]`);
      if (regler && t.value !== '' && Number.isFinite(Number(t.value))) regler.value = t.value;
    }
    zeichne();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-vorlage]').forEach(k => k.addEventListener('click', () => vorlage(k.dataset.vorlage!)));

  // ---------------------------------------------------------------- Schätzfrage
  const quiz = $('#pa-quiz');
  if (quiz) {
    const regler = quiz.querySelector<HTMLInputElement>('input')!, out = quiz.querySelector('output')!;
    const antwort = quiz.querySelector<HTMLElement>('.pa-quiz-antwort')!;
    regler.addEventListener('input', () => { out.textContent = `${regler.value} %`; });
    quiz.querySelector('button')!.addEventListener('click', () => {
      const usa = Number(antwort.dataset.usa), ch = Number(antwort.dataset.ch), schaetzung = Number(regler.value);
      const abstand = Math.abs(schaetzung - usa);
      antwort.innerHTML = `<b>USA ${usa.toFixed(1)} %, Schweiz ${ch.toFixed(1)} %.</b> Deine Schätzung: ${schaetzung} %`
        + (abstand <= 5 ? ' – sehr nahe.' : '.') + ' Stahl hat den Faktor K<sub>9</sub> = 5.67, Beton 1.';
      antwort.hidden = false;
    });
  }

  // ---------------------------------------------------------------- Umschalter (Segmente)
  function segment(id: string, attr: string, setze: (v: string) => void) {
    const gruppe = $(`#${id}`);
    gruppe?.addEventListener('click', ev => {
      const b = (ev.target as Element).closest<HTMLButtonElement>(`button[data-${attr}]`);
      if (!b) return;
      gruppe.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      setze(b.getAttribute(`data-${attr}`)!);
      zeichne();
    });
  }
  const gruppenSchalter = $<HTMLInputElement>('#pa-hist-gruppen');
  segment('pa-hist-land', 'land', v => {
    zustand.land = v as typeof zustand.land;
    if (gruppenSchalter) gruppenSchalter.disabled = v === 'beide';
  });
  gruppenSchalter?.addEventListener('change', () => { zustand.gruppen = gruppenSchalter.checked; zeichne(); });
  segment('pa-bestand-wahl', 'bestand', v => { zustand.bestand = v; });
  segment('pa-var-kennwert', 'kennwert', v => { zustand.kennwert = v as typeof zustand.kennwert; });

  // Zeilen in SVG-Diagrammen: Klick, Enter und Leertaste
  function klickbar(name: string, attr: string, setze: (v: string) => void) {
    const fig = figur(name);
    if (!fig) return;
    const los = (ev: Event) => {
      const g = (ev.target as Element).closest(`[data-${attr}]`);
      if (!g) return;
      setze(g.getAttribute(`data-${attr}`)!);
      zeichne();
      // Fokus nach dem Neuzeichnen auf dieselbe Zeile
      if (ev.type === 'keydown') figur(name)?.querySelector<SVGGElement>(`[data-${attr}="${g.getAttribute(`data-${attr}`)}"]`)?.focus();
    };
    fig.addEventListener('click', los);
    fig.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); los(ev); } });
  }
  klickbar('faktoren', 'faktor', v => { zustand.faktor = v; });
  klickbar('varianten', 'variante', v => { zustand.variante = v; });

  // ---------------------------------------------------------------- Karte und Streudiagramm
  const karte = $('.pa-karte');
  const metrikWahl = $<HTMLSelectElement>('#pa-metrik');
  metrikWahl?.addEventListener('change', () => {
    zustand.metrik = metrikWahl.value;
    if (zustand.metrik !== 'ratio') zustand.streuX = zustand.metrik;
    zeichne();
  });
  function waehleStaat(fips: string | null) {
    zustand.staat = fips;
    karte?.querySelectorAll('.pa-staat').forEach(p => p.classList.toggle('ist-aktiv', p.getAttribute('data-fips') === fips));
    const info = $('#pa-info');
    const s = d.staaten.find((x: any) => x.fips === fips);
    if (info && s) {
      info.innerHTML = `<b>${s.name}</b>: ${tausender(s.n)} Brücken · Median ${zehnerpotenz(s.median)} (× ${faktor(s.ratio)} gegenüber ASTRA)`
        + ` · ab 10<sup>−3</sup>: ${prozent(s.anteil, 0)}<br><span class="pa-gedaempft">medianes Alter ${Math.round(s.alter)} Jahre · vor 1973: ${prozent(s.vor1973, 0)}`
        + ` · Stahl: ${prozent(s.stahl, 0)} · Durchlaufträger: ${prozent(s.durchlauf, 0)}</span>`;
    }
    zeichneStreu();
  }
  const staatAus = (ev: Event) => (ev.target as Element).closest('[data-fips]')?.getAttribute('data-fips') ?? null;
  for (const ziel of [karte, figur('streu')]) {
    ziel?.addEventListener('click', ev => { const f = staatAus(ev); if (f) waehleStaat(f); });
    ziel?.addEventListener('pointerover', ev => { const f = staatAus(ev); if (f && (ev as PointerEvent).pointerType === 'mouse') waehleStaat(f); });
    ziel?.addEventListener('focusin', ev => { const f = staatAus(ev); if (f) waehleStaat(f); });
  }

  // ---------------------------------------------------------------- Zeichnen
  const breite = (el: Element | null) => Math.max(280, Math.round(el?.clientWidth || 640));
  function zeichneStreu() {
    const fig = figur('streu');
    if (fig) fig.innerHTML = streu(d.staaten, zustand.streuX, zustand.staat, { breite: breite(fig) });
    const t = $('#pa-streu-text');
    const k = d.staatenKennwerte.korrelation[KORRELATION[zustand.streuX]];
    if (t) t.textContent = `${METRIKEN[zustand.streuX as keyof typeof METRIKEN].label}${k !== undefined ? `: Rangkorrelation mit dem Median ${k}` : ''}. `
      + 'Jeder Punkt ein Staat oder Gebiet; gestrichelt: gleich wie ASTRA.';
  }
  function zeichne() {
    const w = breite(figur('histogramm'));
    rechne(w);
    const set = (name: string, html: string) => { const f = figur(name); if (f) f.innerHTML = html; };
    set('histogramm', histogramm(basis, d.bins, { modus: zustand.land, gruppen: zustand.gruppen, breite: w }));
    const hl = $('#pa-hist-legende');
    if (hl) hl.hidden = !(zustand.gruppen && zustand.land !== 'beide');
    set('bestand', paarbalken(d.bestand[zustand.bestand], { breite: w, label: `${zustand.bestand}, USA und Schweiz` }));
    set('faktoren', faktorbeitrag(d.faktoren, d.faktorTotal, zustand.faktor, { breite: w }));
    const f = d.faktoren.find((x: any) => x.id === zustand.faktor);
    const titel = $('#pa-faktor-titel');
    if (f.anteile.length) {
      set('faktor-anteile', faktorAnteile(f, { breite: w }));
      if (titel) titel.textContent = `Anteile der Werte von ${FAKTOR_LABEL[zustand.faktor as keyof typeof FAKTOR_LABEL]}:`;
    } else {
      set('faktor-anteile', '');
      if (titel) titel.textContent = `${FAKTOR_LABEL[zustand.faktor as keyof typeof FAKTOR_LABEL]}: in beiden Beständen praktisch gleich (× ${faktor(f.ratio)}).`;
    }
    set('baustoff', gleicherBaustoff(d.gleicherBaustoff, { breite: w }));
    set('varianten', varianten(d.varianten, zustand.variante, zustand.kennwert, { breite: w }));
    const v = d.varianten.find((x: any) => x.id === zustand.variante);
    const detail = $('#pa-var-detail');
    const p = detail?.querySelector('p');
    if (p) p.innerHTML = `<b>${v.label}</b>${v.annahme ? ` (betrifft ${v.betrifft}): ${v.annahme}.` : ':'} `
      + `Anteil ab 10<sup>−3</sup> USA ${prozent(v.usa.anteil)}, Schweiz ${prozent(v.ch.anteil)} `
      + `(× ${faktor(v.anteilRatio)}, 95 %-VB ${faktor(v.anteilVb[0])}–${faktor(v.anteilVb[1])}); `
      + `Median × ${faktor(v.medianRatio)} (${faktor(v.medianVb[0])}–${faktor(v.medianVb[1])}).`;
    set('variante-hist', histogramm(v, d.bins, { breite: w, hoehe: 220 }));
    set('plausi', plausibilisierung(d.plausi, { breite: w }));
    // Karte: Farbklasse des gewählten Merkmals
    if (karte) {
      karte.dataset.art = METRIKEN[zustand.metrik as keyof typeof METRIKEN].art;
      karte.querySelectorAll<SVGElement>('.pa-staat').forEach(el => { el.dataset.k = el.dataset[zustand.metrik] ?? ''; });
    }
    const legende = $('#pa-karte-legende');
    if (legende) legende.innerHTML = kartenLegende(zustand.metrik);
    zeichneStreu();
  }

  // ---------------------------------------------------------------- Inhaltsverzeichnis: aktuellen Abschnitt markieren
  const nav = $('.pa-nav');
  const links = [...(nav?.querySelectorAll<HTMLAnchorElement>('a[href^="#"]') ?? [])];
  const abschnitte = links.map(a => document.getElementById(a.hash.slice(1))).filter((x): x is HTMLElement => !!x);
  let aktuell = '';
  function markiere() {
    // Abschnitt, dessen Anfang zuletzt über das obere Drittel des Fensters gerollt ist
    const linie = window.innerHeight / 3;
    let id = abschnitte[0]?.id ?? '';
    for (const a of abschnitte) if (a.getBoundingClientRect().top <= linie) id = a.id;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) id = abschnitte[abschnitte.length - 1]?.id ?? id;
    if (id === aktuell) return;
    aktuell = id;
    for (const a of links) {
      const an = a.hash === '#' + id;
      if (an) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      // Leiste oben: aktiven Eintrag seitlich sichtbar halten (ohne die Seite zu verschieben)
      if (an && nav && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
  let rollt = 0;
  window.addEventListener('scroll', () => { cancelAnimationFrame(rollt); rollt = requestAnimationFrame(markiere); }, { passive: true });
  markiere();

  let letzteBreite = 0, geplant = 0;
  new ResizeObserver(() => {
    const w = breite(figur('histogramm'));
    if (w === letzteBreite) return;
    letzteBreite = w;
    cancelAnimationFrame(geplant);
    geplant = requestAnimationFrame(zeichne);
  }).observe(root);
}
