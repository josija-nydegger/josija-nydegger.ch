// Bedienung der Seite /projektarbeit: Rechner, Umschalter, Karte und verknüpftes Streudiagramm.
// Zeichnet die Diagramme in der tatsächlichen Breite neu (gleiche Funktionen wie beim Build, src/lib/projektarbeit/diagramme.js).
// Damit es flüssig bleibt, zeichnet jede Bedienung nur ihre eigenen Diagramme, höchstens einmal pro Bildschirmbild
// (requestAnimationFrame), und die Breite wird nur bei Grössenänderungen gemessen.
// Alles läuft im Browser, nichts wird gesendet.
import datenJson from '../data/projektarbeit/daten.json';
import { berechne, anteilTiefer, zehnerpotenz, verlauf } from '../lib/projektarbeit/pc.js';
import {
  histogramm, paarbalken, faktorbeitrag, faktorAnteile, gleicherBaustoff, plausibilisierung, varianten,
  treppe, stufenLogs, stufenkurve, ergebnisHtml, streu, kartenLegende, prozent, tausender, faktor, METRIKEN, FAKTOR_LABEL
} from '../lib/projektarbeit/diagramme.js';

const d = datenJson as any;
const root = document.querySelector<HTMLElement>('.pa');

if (root) {
  root.classList.add('pa-js');
  root.querySelectorAll<HTMLElement>('[data-nur-js]').forEach(el => { el.hidden = false; });

  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const figur = (name: string) => $(`[data-diagramm="${name}"]`);
  const setze = (name: string, html: string) => { const f = figur(name); if (f) f.innerHTML = html; };
  const basis = d.varianten[0];
  const KORRELATION: Record<string, string> = { alter: 'median_alter', vor1973: 'anteil_vor_1973', durchlauf: 'anteil_durchlauftraeger', stahl: 'anteil_stahl' };
  type Metrik = keyof typeof METRIKEN;

  const zustand = {
    land: 'beide' as 'beide' | 'usa' | 'ch', gruppen: false, bestand: 'baustoff', faktor: 'k3',
    variante: 'basisfall', kennwert: 'anteil' as 'anteil' | 'median', metrik: 'ratio' as Metrik, streuX: 'alter' as Metrik, staat: null as string | null
  };

  // ---------------------------------------------------------------- Zeichnen nach Bedarf
  // Breite des Textbereichs; gemessen nur beim Start und bei Grössenänderungen (Messen erzwingt ein Layout)
  let breite = Math.max(280, Math.round(figur('histogramm')?.clientWidth || 640));
  // Breite der Stufenkurven = Breite der Regler-Spur
  const kurvenMass = () => Math.round($('[data-kurve]')?.clientWidth || 0);
  let kurvenBreite = kurvenMass();
  const ZEICHNER: Record<string, () => void> = {
    rechner: () => rechne(),
    hist: () => {
      setze('histogramm', histogramm(basis, d.bins, { modus: zustand.land, gruppen: zustand.gruppen, breite }));
      const hl = $('#pa-hist-legende');
      if (hl) hl.hidden = !(zustand.gruppen && zustand.land !== 'beide');
    },
    bestand: () => setze('bestand', paarbalken(d.bestand[zustand.bestand], { breite, label: `${zustand.bestand}, USA und Schweiz` })),
    faktoren: () => {
      setze('faktoren', faktorbeitrag(d.faktoren, d.faktorTotal, zustand.faktor, { breite }));
      const f = d.faktoren.find((x: any) => x.id === zustand.faktor);
      const titel = $('#pa-faktor-titel');
      const name = FAKTOR_LABEL[zustand.faktor as keyof typeof FAKTOR_LABEL];
      setze('faktor-anteile', f.anteile.length ? faktorAnteile(f, { breite }) : '');
      if (titel) titel.textContent = f.anteile.length ? `Anteile der Werte von ${name}:` : `${name}: in beiden Beständen praktisch gleich (× ${faktor(f.ratio)}).`;
    },
    baustoff: () => setze('baustoff', gleicherBaustoff(d.gleicherBaustoff, { breite })),
    varianten: () => {
      setze('varianten', varianten(d.varianten, zustand.variante, zustand.kennwert, { breite }));
      const v = d.varianten.find((x: any) => x.id === zustand.variante);
      const p = $('#pa-var-detail p');
      if (p) p.innerHTML = `<b>${v.label}</b>${v.annahme ? ` (betrifft ${v.betrifft}): ${v.annahme}.` : ':'} `
        + `Anteil ab 10<sup>−3</sup> USA ${prozent(v.usa.anteil)}, Schweiz ${prozent(v.ch.anteil)} `
        + `(× ${faktor(v.anteilRatio)}, 95 %-VB ${faktor(v.anteilVb[0])}–${faktor(v.anteilVb[1])}); `
        + `Median × ${faktor(v.medianRatio)} (${faktor(v.medianVb[0])}–${faktor(v.medianVb[1])}).`;
      setze('variante-hist', histogramm(v, d.bins, { breite, hoehe: 220 }));
    },
    plausi: () => setze('plausi', plausibilisierung(d.plausi, { breite })),
    karte: () => {
      if (karte) {
        karte.dataset.art = METRIKEN[zustand.metrik].art;
        staatsFlaechen.forEach(el => { el.dataset.k = el.dataset[zustand.metrik] ?? ''; });
      }
      const legende = $('#pa-karte-legende');
      if (legende) legende.innerHTML = kartenLegende(zustand.metrik);
    },
    streu: () => {
      setze('streu', streu(d.staaten, zustand.streuX, zustand.staat, { breite }));
      const t = $('#pa-streu-text');
      const k = d.staatenKennwerte.korrelation[KORRELATION[zustand.streuX]];
      if (t) t.textContent = `${METRIKEN[zustand.streuX].label}${k !== undefined ? `: Rangkorrelation mit dem Median ${k}` : ''}. `
        + 'Jeder Punkt ein Staat oder Gebiet; gestrichelt: gleich wie ASTRA.';
    }
  };
  const offen = new Set<string>();
  let bild = 0;
  /** Teile zum Neuzeichnen vormerken; gezeichnet wird einmal im nächsten Bildschirmbild. */
  function plane(...teile: string[]) {
    teile.forEach(t => offen.add(t));
    if (bild) return;
    bild = requestAnimationFrame(() => {
      bild = 0;
      const jetzt = [...offen];
      offen.clear();
      for (const t of jetzt) ZEICHNER[t]();
    });
  }

  // ---------------------------------------------------------------- Rechner
  const form = $<HTMLFormElement>('.pa-form');
  const feld = (name: string) => form?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
  const wert = (name: string) => feld(name)?.value ?? '';
  const trag = feld('tragsystem') as HTMLSelectElement | null;
  const text = $('#pa-rechner-text');
  const JAHR = d.baujahre as { von: number; bis: number };
  let letzteEingabe = '', letzteBreite = 0;
  function eingaben() {
    const zk = wert('zustandsklasse');
    // Leeres Feld = unbekannt (wie in der Arbeit: ungünstigster Wert bzw. 25 m)
    const zahl = (name: string) => { const v = wert(name).trim().replace(',', '.'); return v === '' ? null : Number(v); };
    return {
      baujahr: zahl('baujahr'), zustandsklasse: zk === '' ? null : Number(zk), baustoff: wert('baustoff'),
      brueckentyp: wert('brueckentyp'), tragsystem: wert('tragsystem'), ueberfuehrung: wert('ueberfuehrung'), spannweite: zahl('spannweite')
    };
  }
  function fehler(name: string, meldung: string) {
    if (text) text.textContent = meldung;
    feld(name)?.setAttribute('aria-invalid', 'true');
  }
  function rechne() {
    if (!form) return;
    const e = eingaben();
    const schluessel = JSON.stringify(e);
    if (schluessel === letzteEingabe && breite === letzteBreite) return; // nichts geändert
    letzteEingabe = schluessel; letzteBreite = breite;
    if (trag) trag.disabled = !['Balken', 'Plattenbalken'].includes(e.brueckentyp);
    feld('baujahr')?.setAttribute('aria-invalid', 'false');
    feld('spannweite')?.setAttribute('aria-invalid', 'false');
    // Baujahr nur im Bereich der Daten (älteste bis jüngste Brücke im NBI)
    if (e.baujahr !== null && !(Number.isInteger(e.baujahr) && e.baujahr >= JAHR.von && e.baujahr <= JAHR.bis))
      return fehler('baujahr', `Baujahr als ganze Zahl zwischen ${JAHR.von} und ${JAHR.bis}, oder leer für unbekannt.`);
    const res: any = berechne(e);
    if ('fehler' in res) return fehler(res.fehler.startsWith('Spannweite') ? 'spannweite' : 'baujahr', res.fehler);
    zeichneTreppe(res, stufenLogs(res));
    if (text) text.innerHTML = ergebnisHtml(res.pc, anteilTiefer(res.pc, d.perzentile.usa), anteilTiefer(res.pc, d.perzentile.ch));
    // Stufenkurven über den Reglern: P_c für jeden Reglerwert, alles andere wie gewählt
    for (const feldName of ['baujahr', 'spannweite'] as const) {
      const r = regler(feldName), ziel = $(`[data-kurve="${feldName}"]`);
      if (!r || !ziel) continue;
      const punkte = verlauf(e, feldName, Number(r.min), Number(r.max), Number(r.step));
      ziel.innerHTML = stufenkurve(punkte, e[feldName], { breite: kurvenBreite || 300, von: Number(r.min), bis: Number(r.max) });
    }
  }
  // Treppe gleitet in rund 0.16 s zum neuen Ergebnis (ohne Bewegung, wenn "Bewegung reduzieren" eingestellt ist)
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  let logsJetzt: number[] | null = null, gleiten = 0;
  function zeichneTreppe(res: any, ziel: number[]) {
    cancelAnimationFrame(gleiten);
    const start = logsJetzt;
    if (!start || ruhig.matches || start.length !== ziel.length) {
      logsJetzt = ziel;
      setze('treppe', treppe(res, basis, d.bins, { breite, logs: ziel }));
      return;
    }
    const t0 = performance.now(), dauer = 160;
    const schritt = (t: number) => {
      const u = Math.min(1, (t - t0) / dauer), k = 1 - (1 - u) ** 3;
      logsJetzt = start.map((a, i) => a + (ziel[i] - a) * k);
      setze('treppe', treppe(res, basis, d.bins, { breite, logs: logsJetzt }));
      if (u < 1) gleiten = requestAnimationFrame(schritt);
    };
    gleiten = requestAnimationFrame(schritt);
  }
  const regler = (name: string) => form?.querySelector<HTMLInputElement>(`input[data-fuer="${name}"]`);
  function vorlage(datensatz: string) {
    const b = d.beispiele.find((x: any) => x.datensatz === datensatz);
    if (!b || !form) return;
    const werte: Record<string, unknown> = {
      baujahr: b.baujahr, zustandsklasse: b.zustandsklasse, baustoff: b.k9_gruppe, brueckentyp: b.k8_gruppe,
      tragsystem: b.tragsystem ?? 'Einfeldträger', ueberfuehrung: b.k6_gruppe, spannweite: b.spannweite_m
    };
    for (const [name, v] of Object.entries(werte)) { const f = feld(name); if (f) f.value = String(v); }
    for (const name of ['baujahr', 'spannweite']) { const r = regler(name); if (r) r.value = wert(name); }
    plane('rechner');
  }
  // Regler und Zahlenfeld gleichhalten: der Regler nur im Bereich, in dem sich P_c ändert (Baujahr ab 1935,
  // Spannweite bis 18 m), das Feld genau und auch darüber hinaus
  form?.addEventListener('input', ev => {
    const t = ev.target as HTMLInputElement;
    if (t.dataset.fuer) {
      const f = feld(t.dataset.fuer) as HTMLInputElement;
      // Regler am Anschlag (Baujahr ≤ 1935, Spannweite ≥ 18 m): ein eingetippter Wert jenseits davon bleibt stehen,
      // denn er ergibt dasselbe P_c
      const v = Number(f.value), jenseits = f.value !== '' && ((t.value === t.max && v > Number(t.max)) || (t.value === t.min && v < Number(t.min)));
      if (!jenseits) f.value = t.value;
    } else if (t.type === 'number') {
      const r = regler(t.name);
      if (r && t.value !== '' && Number.isFinite(Number(t.value))) r.value = t.value;
    }
    plane('rechner');
  });
  root.querySelectorAll<HTMLButtonElement>('[data-vorlage]').forEach(k => k.addEventListener('click', () => vorlage(k.dataset.vorlage!)));

  // ---------------------------------------------------------------- Schätzfrage
  const quiz = $('#pa-quiz');
  if (quiz) {
    const schieber = quiz.querySelector<HTMLInputElement>('input')!, out = quiz.querySelector('output')!;
    const antwort = quiz.querySelector<HTMLElement>('.pa-quiz-antwort')!;
    schieber.addEventListener('input', () => { out.textContent = `${schieber.value} %`; });
    quiz.querySelector('button')!.addEventListener('click', () => {
      const usa = Number(antwort.dataset.usa), ch = Number(antwort.dataset.ch), schaetzung = Number(schieber.value);
      antwort.innerHTML = `<b>USA ${usa.toFixed(1)} %, Schweiz ${ch.toFixed(1)} %.</b> Deine Schätzung: ${schaetzung} %`
        + (Math.abs(schaetzung - usa) <= 5 ? ' – sehr nahe.' : '.') + ' Stahl hat den Faktor K<sub>9</sub> = 5.67, Beton 1.';
      antwort.hidden = false;
    });
  }

  // ---------------------------------------------------------------- Umschalter (Segmente)
  function segment(id: string, attr: string, teil: string, aendere: (v: string) => void) {
    const gruppe = $(`#${id}`);
    gruppe?.addEventListener('click', ev => {
      const b = (ev.target as Element).closest<HTMLButtonElement>(`button[data-${attr}]`);
      if (!b) return;
      gruppe.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      aendere(b.getAttribute(`data-${attr}`)!);
      plane(teil);
    });
  }
  const gruppenSchalter = $<HTMLInputElement>('#pa-hist-gruppen');
  segment('pa-hist-land', 'land', 'hist', v => {
    zustand.land = v as typeof zustand.land;
    if (gruppenSchalter) gruppenSchalter.disabled = v === 'beide';
  });
  gruppenSchalter?.addEventListener('change', () => { zustand.gruppen = gruppenSchalter.checked; plane('hist'); });
  segment('pa-bestand-wahl', 'bestand', 'bestand', v => { zustand.bestand = v; });
  segment('pa-var-kennwert', 'kennwert', 'varianten', v => { zustand.kennwert = v as typeof zustand.kennwert; });

  // Zeilen in SVG-Diagrammen: Klick, Enter und Leertaste (sofort zeichnen, damit der Fokus auf der Zeile bleibt)
  function klickbar(name: string, attr: string, teil: string, aendere: (v: string) => void) {
    const fig = figur(name);
    if (!fig) return;
    const los = (ev: Event) => {
      const g = (ev.target as Element).closest(`[data-${attr}]`);
      if (!g) return;
      const v = g.getAttribute(`data-${attr}`)!;
      aendere(v);
      ZEICHNER[teil]();
      if (ev.type === 'keydown') figur(name)?.querySelector<SVGGElement>(`[data-${attr}="${v}"]`)?.focus();
    };
    fig.addEventListener('click', los);
    fig.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); los(ev); } });
  }
  klickbar('faktoren', 'faktor', 'faktoren', v => { zustand.faktor = v; });
  klickbar('varianten', 'variante', 'varianten', v => { zustand.variante = v; });

  // ---------------------------------------------------------------- Karte und Streudiagramm
  const karte = $('.pa-karte');
  const staatsFlaechen = [...(karte?.querySelectorAll<SVGElement>('.pa-staat') ?? [])];
  const metrikWahl = $<HTMLSelectElement>('#pa-metrik');
  metrikWahl?.addEventListener('change', () => {
    zustand.metrik = metrikWahl.value as Metrik;
    if (zustand.metrik !== 'ratio') zustand.streuX = zustand.metrik;
    plane('karte', 'streu');
  });
  function waehleStaat(fips: string | null) {
    if (fips === zustand.staat) return;
    zustand.staat = fips;
    staatsFlaechen.forEach(p => p.classList.toggle('ist-aktiv', p.dataset.fips === fips));
    const info = $('#pa-info');
    const s = d.staaten.find((x: any) => x.fips === fips);
    if (info && s) {
      info.innerHTML = `<b>${s.name}</b>: ${tausender(s.n)} Brücken · Median ${zehnerpotenz(s.median)} (× ${faktor(s.ratio)} gegenüber ASTRA)`
        + ` · ab 10<sup>−3</sup>: ${prozent(s.anteil, 0)}<br><span class="pa-gedaempft">medianes Alter ${Math.round(s.alter)} Jahre · vor 1973: ${prozent(s.vor1973, 0)}`
        + ` · Stahl: ${prozent(s.stahl, 0)} · Durchlaufträger: ${prozent(s.durchlauf, 0)}</span>`;
    }
    plane('streu');
  }
  const staatAus = (ev: Event) => (ev.target as Element).closest('[data-fips]')?.getAttribute('data-fips') ?? null;
  for (const ziel of [karte, figur('streu')]) {
    ziel?.addEventListener('click', ev => { const f = staatAus(ev); if (f) waehleStaat(f); });
    ziel?.addEventListener('pointerover', ev => { const f = staatAus(ev); if (f && (ev as PointerEvent).pointerType === 'mouse') waehleStaat(f); });
    ziel?.addEventListener('focusin', ev => { const f = staatAus(ev); if (f) waehleStaat(f); });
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
  window.addEventListener('scroll', () => { if (!rollt) rollt = requestAnimationFrame(() => { rollt = 0; markiere(); }); }, { passive: true });
  markiere();

  // ---------------------------------------------------------------- Start und Grössenänderungen: alles in der echten Breite
  const ALLE = Object.keys(ZEICHNER);
  plane(...ALLE);
  new ResizeObserver(eintraege => {
    const w = Math.max(280, Math.round(figur('histogramm')?.clientWidth || eintraege[0].contentRect.width));
    const kb = kurvenMass();
    if (w === breite && kb === kurvenBreite) return;
    breite = w; kurvenBreite = kb;
    letzteEingabe = '';
    plane(...ALLE);
  }).observe(root);
}
