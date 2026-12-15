// Umfrage zum Vortrag auf /projektarbeit (vorübergehend bis 18.12.2026, siehe CLAUDE.md).
// Eine Frage pro Bildschirm: antippen, Live-Ergebnis sehen (alle ABRUF_S Sekunden neu geladen), weiter.
// Bewertung des Vortrags und Freitext sind privat: kein Ergebnis, so in der Frage angegeben.
// Antworten gehen an den eigenen Worker (/api/umfrage, D1);
// gesendet werden nur die zufällige Kennung dieses Geräts, die Frage und die Antwort. Ohne JavaScript bleibt der Block verborgen.
// Fragen, Prüfung und Zusammenfassen: src/lib/projektarbeit/umfrage.js (gleich wie im Worker).
import { FRAGEN, OEFFENTLICH, ENDE, MAX_FREITEXT, ABRUF_S, anteile, mittelwert, anrede } from '../lib/projektarbeit/umfrage.js';

type Frage = (typeof FRAGEN)[number];
type Zaehlung = Record<string, number>;
type Stand = { t: string; antworten: Record<string, string>; fertig: boolean };

const API = '/api/umfrage';
const SPEICHER = 'pa-umfrage-2026';
const WEITER_NACH = 3500; // ms bis zur nächsten Frage (ohne «Bewegung reduzieren»)
const box = document.getElementById('umfrage');

if (box && Date.now() < ENDE) {
  start(box);
  beamer();
}

/**
 * Ergebnisansicht für den Beamer: /projektarbeit#live. Ganzer Bildschirm, nur die öffentlichen Ergebnisse,
 * alle ABRUF_S Sekunden neu geladen. Stimmt nicht ab und ändert nichts am Speicher auf dem Gerät. Esc oder × schliesst.
 */
function beamer() {
  let ebene: HTMLElement | null = null;
  let abruf = 0;
  const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

  const pruefen = () => (location.hash === '#live' ? oeffnen() : schliessen());
  addEventListener('hashchange', pruefen);
  pruefen();

  function oeffnen() {
    if (ebene) return;
    ebene = document.createElement('div');
    ebene.className = 'pa-live';
    ebene.setAttribute('role', 'dialog');
    ebene.setAttribute('aria-label', 'Ergebnisse der Umfrage');
    ebene.innerHTML = `<div class="pa-live-kopf"><div><p class="pa-live-titel">Umfrage zum Vortrag · live</p>`
      + `<p class="pa-live-url">josija-nydegger.ch/projektarbeit</p></div>`
      + `<p class="pa-live-n"><b data-n>–</b><span data-n-text>Teilnahmen</span></p>`
      + `<button type="button" class="pa-live-zu" aria-label="Schliessen">×</button></div>`
      + `<div class="pa-live-raster">${OEFFENTLICH.map(f => `<section class="pa-live-frage"><h2>${esc(f.sie)}</h2>`
        + `<div class="pa-u-liste">${f.optionen.map(([wert, label]) => `<div class="pa-u-zeile" data-frage="${f.id}" data-wert="${esc(wert)}">`
          + `<span class="pa-u-name">${esc(f.art === 'skala' ? (wert === '1' ? `1 – ${f.links}` : wert === '5' ? `5 – ${f.rechts}` : wert) : label)}</span>`
          + `<span class="pa-u-prozent">0&nbsp;%</span></div>`).join('')}</div>`
        + `<p class="pa-u-meta" data-meta="${f.id}"></p></section>`).join('')}</div>`
      + `<p class="pa-live-status" role="status"></p>`;
    document.body.append(ebene);
    document.documentElement.classList.add('pa-live-offen');
    ebene.querySelector('.pa-live-zu')!.addEventListener('click', zu);
    addEventListener('keydown', taste);
    laden();
    abruf = window.setInterval(laden, ABRUF_S * 1000);
  }

  function schliessen() {
    if (!ebene) return;
    clearInterval(abruf);
    removeEventListener('keydown', taste);
    ebene.remove();
    ebene = null;
    document.documentElement.classList.remove('pa-live-offen');
  }

  /** Schliessen und #live aus der Adresse nehmen (ohne zu springen). */
  function zu() {
    history.replaceState(null, '', location.pathname + location.search);
    schliessen();
  }

  function taste(e: KeyboardEvent) {
    if (e.key === 'Escape') zu();
  }

  async function laden() {
    if (!ebene || document.visibilityState !== 'visible') return;
    let daten: { teilnehmende: number; fragen: Record<string, Zaehlung> } | null = null;
    try {
      const r = await fetch(API, { headers: { Accept: 'application/json' } });
      if (r.ok) daten = await r.json();
    } catch { /* unten gemeldet */ }
    if (!ebene) return;
    const status = ebene.querySelector('.pa-live-status')!;
    if (!daten) { status.textContent = 'Ergebnisse gerade nicht erreichbar – neuer Versuch in wenigen Sekunden.'; return; }
    status.textContent = '';
    const n = daten.teilnehmende;
    ebene.querySelector('[data-n]')!.textContent = String(n);
    ebene.querySelector('[data-n-text]')!.textContent = n === 1 ? 'Teilnahme' : 'Teilnahmen';
    for (const f of OEFFENTLICH) {
      const zaehlung = daten.fragen[f.id];
      if (!zaehlung) continue;
      const { summe, prozent } = anteile(zaehlung);
      const max = Math.max(...Object.values(zaehlung));
      ebene.querySelectorAll<HTMLElement>(`.pa-u-zeile[data-frage="${f.id}"]`).forEach(z => {
        const wert = z.dataset.wert!;
        z.style.setProperty('--anteil', (prozent[wert] ?? 0) + '%');
        z.classList.toggle('ist-vorne', max > 0 && zaehlung[wert] === max);
        z.querySelector('.pa-u-prozent')!.innerHTML = `${prozent[wert] ?? 0}&nbsp;%`;
      });
      const m = f.art === 'wahl' ? null : mittelwert(zaehlung);
      ebene.querySelector(`[data-meta="${f.id}"]`)!.textContent =
        `${summe} ${summe === 1 ? 'Antwort' : 'Antworten'}${m !== null ? ` · Durchschnitt ${m.toFixed(1)} von 5` : ''}`;
    }
  }
}

function start(box: HTMLElement) {
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stand = laden();
  let timer = 0;
  let abruf = 0;

  const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  const du = () => anrede(stand.antworten) === 'du';
  const text = (f: Frage) => (du() ? f.du : f.sie);
  const offen = () => FRAGEN.findIndex(f => !(f.id in stand.antworten));

  box.hidden = false;
  if (stand.fertig) kompakt(); else frage(Math.max(0, offen()), false);

  // ---------------------------------------------------------------- Bildschirme
  function kopf(schritt: string, fortschritt: number) {
    return `<div class="pa-u-kopf"><span>Umfrage zum Vortrag</span><span class="pa-u-schritt">${schritt}</span></div>`
      + `<div class="pa-u-fortschritt" aria-hidden="true"><i style="width:${(fortschritt * 100).toFixed(1)}%"></i></div>`;
  }

  function zeige(html: string, fokus = true) {
    clearTimeout(timer);
    clearInterval(abruf);
    box!.innerHTML = html;
    if (!fokus) return;
    const h = box!.querySelector<HTMLElement>('.pa-u-frage');
    h?.focus({ preventScroll: true });
    // Kopf des Blocks sichtbar halten, wenn er oben aus dem Bild gerutscht ist
    if (box!.getBoundingClientRect().top < 0) box!.scrollIntoView({ block: 'start', behavior: ruhig ? 'auto' : 'smooth' });
  }

  function frage(i: number, fokus = true) {
    const f = FRAGEN[i];
    if (!f) return schluss(true);
    if (f.art === 'text') return freitext(i, fokus);
    const einleitung = i === 0
      ? `<p class="pa-u-intro">${FRAGEN.length} kurze Fragen, anonym. Nach jeder Antwort sehen Sie, wie das Publikum bisher geantwortet hat. <a href="/datenschutz#umfrage">Datenschutz</a></p>`
      : f.privat ? '<p class="pa-u-intro">Nur für mich – erscheint nicht in den Ergebnissen.</p>' : '';
    let optionen: string;
    if (f.art === 'wahl') {
      optionen = `<div class="pa-u-optionen">${f.optionen.map(([wert, label]) =>
        `<button type="button" class="pa-u-option" data-wert="${esc(wert)}">${esc(label)}</button>`).join('')}</div>`;
    } else if (f.art === 'sterne') {
      optionen = `<div class="pa-u-sterne">${f.optionen.map(([wert]) =>
        `<button type="button" data-wert="${wert}" aria-label="${wert} von 5 Sternen">★</button>`).join('')}</div>`;
    } else {
      optionen = `<div class="pa-u-skala">${f.optionen.map(([wert]) => `<button type="button" data-wert="${wert}">${wert}</button>`).join('')}</div>`
        + `<div class="pa-u-skala-text" aria-hidden="true"><span>${esc(f.links || '')}</span><span>${esc(f.rechts || '')}</span></div>`;
    }
    zeige(kopf(`${i + 1} / ${FRAGEN.length}`, i / FRAGEN.length)
      + `<h2 class="pa-u-frage" tabindex="-1">${esc(text(f))}</h2>${einleitung}`
      + `<div class="pa-u-antwort">${optionen}</div><p class="pa-u-status" role="status"></p><div class="pa-u-fuss"></div>`, fokus);

    box!.querySelectorAll<HTMLButtonElement>('.pa-u-antwort button').forEach(b => b.addEventListener('click', () => antworten(i, b.dataset.wert!)));
  }

  async function antworten(i: number, wert: string) {
    const f = FRAGEN[i];
    const knoepfe = box!.querySelectorAll<HTMLButtonElement>('.pa-u-antwort button');
    knoepfe.forEach(b => { b.disabled = true; b.classList.toggle('ist-gewaehlt', b.dataset.wert === wert); });
    status('Wird gesendet …');
    const r = await senden(f.id, wert);
    if (!r.ok) {
      status(r.text, true);
      if (r.ende) return;
      knoepfe.forEach(b => { b.disabled = false; b.classList.remove('ist-gewaehlt'); });
      return;
    }
    stand.antworten[f.id] = wert;
    sichern();
    if (f.privat) {
      // Kein Ergebnis: die Bewertung sieht nur der Autor
      status(du() ? 'Danke! Deine Bewertung sehe nur ich.' : 'Danke! Ihre Bewertung sehe nur ich.');
    } else {
      // Ergebnis an Stelle der Knöpfe, danach laufend aktualisiert; Anrede kann sich nach der ersten Frage geändert haben
      const zaehlung: Zaehlung = r.daten.zaehlung;
      box!.querySelector('.pa-u-antwort')!.innerHTML = liste(f, zaehlung, wert, true);
      status(meta(f, zaehlung));
      const st = box!.querySelector('.pa-u-status');
      st?.setAttribute('data-meta', f.id);
      abruf = window.setInterval(async () => {
        if (document.visibilityState !== 'visible') return;
        const daten = await abrufen();
        st?.setAttribute('aria-live', 'off'); // Aktualisierungen nicht jedes Mal vorlesen
        if (daten && box!.contains(st)) aktualisiere(f, daten.fragen[f.id]);
      }, ABRUF_S * 1000);
    }
    const fuss = box!.querySelector('.pa-u-fuss')!;
    fuss.innerHTML = `<button type="button" class="button primary pa-u-weiter${ruhig ? '' : ' ist-auto'}" style="--dauer:${WEITER_NACH}ms">Weiter</button>`;
    const weiter = () => frage(i + 1);
    fuss.querySelector('button')!.addEventListener('click', weiter);
    (fuss.querySelector('button') as HTMLElement).focus({ preventScroll: true });
    if (!ruhig) timer = window.setTimeout(weiter, WEITER_NACH);
  }

  function freitext(i: number, fokus: boolean) {
    const f = FRAGEN[i];
    zeige(kopf(`${i + 1} / ${FRAGEN.length}`, i / FRAGEN.length)
      + `<h2 class="pa-u-frage" tabindex="-1">${esc(text(f))} <span class="pa-u-optional">(freiwillig)</span></h2>`
      + `<p class="pa-u-intro">Nur ich lese das; es erscheint nicht in den Ergebnissen. Bitte ohne Namen oder Kontaktdaten.</p>`
      + `<textarea class="pa-u-text" rows="3" maxlength="${MAX_FREITEXT}" aria-label="${esc(text(f))}"></textarea>`
      + `<div class="pa-u-zaehler" aria-hidden="true">0 / ${MAX_FREITEXT}</div><p class="pa-u-status" role="status"></p>`
      + `<div class="pa-u-fuss"><button type="button" class="button primary" data-senden disabled>Absenden</button>`
      + `<button type="button" class="button" data-ueberspringen>Überspringen</button></div>`, fokus);
    const feld = box!.querySelector<HTMLTextAreaElement>('textarea')!;
    const senden_ = box!.querySelector<HTMLButtonElement>('[data-senden]')!;
    const zaehler = box!.querySelector('.pa-u-zaehler')!;
    feld.addEventListener('input', () => {
      zaehler.textContent = `${[...feld.value].length} / ${MAX_FREITEXT}`;
      senden_.disabled = !feld.value.trim();
    });
    box!.querySelector('[data-ueberspringen]')!.addEventListener('click', () => { stand.antworten[f.id] = ''; sichern(); schluss(true); });
    senden_.addEventListener('click', async () => {
      // Steuerzeichen (z. B. aus Einfügen) entfernen, wie sie der Server ablehnen würde
      const wert = feld.value.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim();
      if (!wert) return;
      senden_.disabled = true;
      status('Wird gesendet …');
      const r = await senden(f.id, wert);
      if (!r.ok) { status(r.text, true); senden_.disabled = r.ende; return; }
      stand.antworten[f.id] = '(gesendet)'; // der Text selbst bleibt nicht auf dem Gerät
      sichern();
      schluss(true);
    });
  }

  async function schluss(neu: boolean) {
    stand.fertig = true;
    sichern();
    const titel = du() ? 'Danke fürs Mitmachen!' : 'Vielen Dank für Ihre Teilnahme!';
    zeige(kopf('fertig', 1)
      + `<h2 class="pa-u-frage" tabindex="-1">${titel}</h2>`
      + `<p class="pa-u-intro" data-teilnehmende>So hat das Publikum bisher geantwortet.</p>`
      + `<p class="pa-u-intro">Die Bewertung des Vortrags und die Anmerkungen sehe nur ich.</p>`
      + `<div class="pa-u-ergebnisse"><p class="pa-u-status" role="status">Ergebnisse werden geladen …</p></div>`
      + `<div class="pa-u-fuss"><a class="button primary" href="#rechner">Selbst ausprobieren: zum Rechner</a>`
      + `<button type="button" class="button" data-zu aria-expanded="true">Ergebnisse ausblenden</button></div>`, neu);
    box!.querySelector('[data-zu]')!.addEventListener('click', () => { kompakt(); box!.querySelector<HTMLElement>('button')?.focus(); });
    let erstes = true;
    const laden_ = async () => {
      if (document.visibilityState !== 'visible' || Date.now() >= ENDE) return;
      const daten = await abrufen();
      const ziel = box!.querySelector('.pa-u-ergebnisse');
      if (!ziel) return;
      if (!daten) { if (erstes) ziel.innerHTML = '<p class="pa-u-status ist-fehler">Ergebnisse gerade nicht erreichbar.</p>'; return; }
      const n = daten.teilnehmende;
      box!.querySelector('[data-teilnehmende]')!.textContent =
        `So hat das Publikum bisher geantwortet: ${n} ${n === 1 ? 'Teilnahme' : 'Teilnahmen'}. Die Ergebnisse werden laufend aktualisiert.`;
      // Erstes Mal aufbauen, danach nur Balken und Zahlen ändern (die Balken gleiten zum neuen Wert)
      if (erstes) ziel.innerHTML = OEFFENTLICH.map(f => `<h3 class="pa-u-ergebnis-titel">${esc(text(f))}</h3>`
        + liste(f, daten.fragen[f.id], stand.antworten[f.id], true) + `<p class="pa-u-meta" data-meta="${f.id}">${meta(f, daten.fragen[f.id])}</p>`).join('');
      else for (const f of OEFFENTLICH) aktualisiere(f, daten.fragen[f.id]);
      erstes = false;
    };
    await laden_();
    abruf = window.setInterval(laden_, ABRUF_S * 1000);
  }

  function kompakt() {
    zeige(`<div class="pa-u-kompakt"><span>${du() ? 'Danke fürs Mitmachen bei der Umfrage.' : 'Danke für Ihre Teilnahme an der Umfrage.'}</span>`
      + `<button type="button" class="pa-knopf" aria-expanded="false">Ergebnisse ansehen</button></div>`, false);
    box!.querySelector('button')!.addEventListener('click', () => schluss(true));
  }

  // ---------------------------------------------------------------- Ergebnisse
  function liste(f: Frage, zaehlung: Zaehlung, gewaehlt: string | undefined, animiert: boolean) {
    const { prozent } = anteile(zaehlung);
    const zeilen = f.optionen.map(([wert, label]) => {
      const name = f.art === 'sterne' ? `<span class="pa-u-st" role="img" aria-label="${wert} von 5 Sternen">${'★'.repeat(+wert)}<span>${'★'.repeat(5 - +wert)}</span></span>`
        : f.art === 'skala' ? esc(wert === '1' ? `1 – ${f.links}` : wert === '5' ? `5 – ${f.rechts}` : wert) : esc(label);
      const ist = wert === gewaehlt;
      return `<div class="pa-u-zeile${ist ? ' ist-gewaehlt' : ''}" style="--anteil:${animiert ? 0 : prozent[wert]}%" data-anteil="${prozent[wert]}" data-frage="${f.id}" data-wert="${esc(wert)}">`
        + `<span class="pa-u-name">${name}${ist ? `<span class="pa-u-du"> · ${du() ? 'deine' : 'Ihre'} Antwort</span>` : ''}</span>`
        + `<span class="pa-u-prozent">${prozent[wert]}&nbsp;%</span></div>`;
    }).join('');
    if (animiert) requestAnimationFrame(() => requestAnimationFrame(() =>
      box!.querySelectorAll<HTMLElement>('.pa-u-zeile[data-anteil]').forEach(z => z.style.setProperty('--anteil', z.dataset.anteil + '%'))));
    return `<div class="pa-u-liste">${zeilen}</div>`;
  }

  /** Balken, Prozente und Anzahl einer Frage an Ort und Stelle auf neue Zahlen setzen. */
  function aktualisiere(f: Frage, zaehlung: Zaehlung | undefined) {
    if (!zaehlung) return;
    const { prozent } = anteile(zaehlung);
    box!.querySelectorAll<HTMLElement>(`.pa-u-zeile[data-frage="${f.id}"]`).forEach(z => {
      const p = prozent[z.dataset.wert!] ?? 0;
      z.dataset.anteil = String(p);
      z.style.setProperty('--anteil', p + '%');
      const el = z.querySelector('.pa-u-prozent');
      if (el) el.innerHTML = `${p}&nbsp;%`;
    });
    const m = box!.querySelector(`[data-meta="${f.id}"]`);
    if (m) m.textContent = meta(f, zaehlung);
  }

  function meta(f: Frage, zaehlung: Zaehlung) {
    const { summe } = anteile(zaehlung);
    const m = f.art === 'wahl' ? null : mittelwert(zaehlung);
    return `${summe} ${summe === 1 ? 'Antwort' : 'Antworten'}${m !== null ? ` · Durchschnitt ${m.toFixed(1)} von 5` : ''}`;
  }

  function status(t: string, fehler = false) {
    const s = box!.querySelector<HTMLElement>('.pa-u-status');
    if (!s) return;
    s.textContent = t;
    s.classList.toggle('ist-fehler', fehler);
  }

  // ---------------------------------------------------------------- Server
  async function senden(frageId: string, wert: string): Promise<{ ok: true; daten: any } | { ok: false; text: string; ende: boolean }> {
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: stand.t, f: frageId, a: wert }) });
      if (r.status === 410) return { ok: false, text: 'Die Umfrage ist beendet. Danke fürs Interesse!', ende: true };
      if (!r.ok) return { ok: false, text: 'Das hat nicht geklappt. Bitte nochmals versuchen.', ende: false };
      return { ok: true, daten: await r.json() };
    } catch {
      return { ok: false, text: 'Keine Verbindung. Bitte nochmals versuchen.', ende: false };
    }
  }

  async function abrufen(): Promise<{ teilnehmende: number; fragen: Record<string, Zaehlung> } | null> {
    try {
      const r = await fetch(API, { headers: { Accept: 'application/json' } });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------- Speicher auf dem Gerät (nur hier, nie gesendet ausser t)
  function laden(): Stand {
    try {
      const s = JSON.parse(localStorage.getItem(SPEICHER) || 'null');
      if (s && typeof s.t === 'string' && s.antworten && typeof s.antworten === 'object') return { t: s.t, antworten: s.antworten, fertig: !!s.fertig };
    } catch { /* kein Speicher: jede Seite neu */ }
    return { t: kennung(), antworten: {}, fertig: false };
  }
  function sichern() {
    try { localStorage.setItem(SPEICHER, JSON.stringify(stand)); } catch { /* privat surfen: ohne Speicher */ }
  }
}

/** Zufällige Kennung (UUID v4) dieses Geräts; verbindet nur die Antworten derselben Teilnahme. */
function kennung(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
