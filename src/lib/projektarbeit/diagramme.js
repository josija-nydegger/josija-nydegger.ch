// Diagramme der Seite /projektarbeit als SVG-Text. Reine Funktionen ohne DOM:
// beim Build in die Seite geschrieben (lesbar ohne JavaScript, im Druck) und im Browser in der
// tatsächlichen Breite neu gezeichnet (src/scripts/projektarbeit.ts). Farben nur über CSS-Klassen
// (src/styles/projektarbeit.css), damit hell/dunkel und Druck stimmen.
import { zehnerpotenz } from './pc.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = x => (Math.round(x * 10) / 10).toFixed(1);
export const prozent = (x, stellen = 1) => (x * 100).toFixed(stellen) + ' %';
export const tausender = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const faktor = x => (x >= 10 ? x.toFixed(1) : x >= 1 ? x.toFixed(2) : x.toPrecision(2));
const svg = (b, h, inhalt, label, klasse = '') =>
  `<svg class="pa-svg ${klasse}" viewBox="0 0 ${b} ${h}" width="${b}" height="${h}" role="img" aria-label="${esc(label)}">${inhalt}</svg>`;
const text = (x, y, t, attr = '') => `<text x="${r1(x)}" y="${r1(y)}" ${attr}>${t}</text>`;
const r1 = x => Math.round(x * 10) / 10;
/** "10⁻³" als SVG-Text mit hochgestelltem Exponenten. */
const zehnHoch = k => `10<tspan dy="-5" font-size="9">${k < 0 ? '−' : ''}${Math.abs(k)}</tspan>`;
const log = Math.log10;
const titel = t => `<title>${esc(t)}</title>`;

// ------------------------------------------------------------------ Histogramm
export const HIST_X = [-7.5, -1];
const GRUPPEN = ['Durchlaufträger', 'übrige ab 1973', 'übrige vor 1973'];
const LAND = { usa: 'USA', ch: 'Schweiz' };

/**
 * Verteilung von P_c (Anteil der Brücken je Viertel-Zehnerpotenz).
 * @param {any} v Variante aus daten.json
 * @param {{von:number, breite:number, anzahl:number}} bins
 * @param {{modus?: 'usa'|'ch'|'beide', gruppen?: boolean, breite?: number, hoehe?: number}} o
 */
export function histogramm(v, bins, { modus = 'beide', gruppen = false, breite = 640, hoehe = 270 } = {}) {
  const laender = modus === 'beide' ? ['usa', 'ch'] : [modus];
  const mitGruppen = gruppen && modus !== 'beide';
  const L = 44, R = 8, O = 44, U = 36, B = breite - L - R, H = hoehe - O - U;
  const x = lg => L + (lg - HIST_X[0]) / (HIST_X[1] - HIST_X[0]) * B;
  const summe = l => v[l].hist[0].map((_, i) => v[l].hist[0][i] + v[l].hist[1][i] + v[l].hist[2][i]);
  const maxWert = Math.max(...laender.flatMap(summe));
  const schritt = maxWert > 0.25 ? 0.1 : maxWert > 0.12 ? 0.05 : 0.02;
  const yMax = Math.ceil(maxWert / schritt) * schritt;
  const y = a => O + H - a / yMax * H;
  let s = `<rect class="pa-hoch" x="${r1(x(-3))}" y="${O - 8}" width="${r1(x(HIST_X[1]) - x(-3))}" height="${H + 8}"/>`;
  for (let a = 0; a <= yMax + 1e-9; a += schritt) {
    s += `<line class="pa-gitter" x1="${L}" x2="${L + B}" y1="${r1(y(a))}" y2="${r1(y(a))}"/>`;
    s += text(L - 6, y(a) + 4, prozent(a, 0), 'class="pa-achse" text-anchor="end"');
  }
  for (let k = Math.ceil(HIST_X[0]); k <= HIST_X[1]; k++) s += text(x(k), O + H + 18, zehnHoch(k), 'class="pa-achse" text-anchor="middle"');
  s += text(L + B / 2, hoehe - 2, 'Einsturzwahrscheinlichkeit P<tspan dy="3" font-size="9">c</tspan><tspan dy="-3"> pro Jahr</tspan>', 'class="pa-achse" text-anchor="middle"');
  const bw = (x(bins.breite) - x(0));
  for (let i = 0; i < bins.anzahl; i++) {
    const von = bins.von + i * bins.breite;
    if (von < HIST_X[0] - 1e-9 || von >= HIST_X[1] - 1e-9) continue;
    laender.forEach((l, j) => {
      const breiteBalken = laender.length === 2 ? bw / 2 - 1 : bw - 1.5;
      const x0 = x(von) + 0.75 + j * (bw / 2);
      const werte = v[l].hist.map(g => g[i]);
      const tot = werte[0] + werte[1] + werte[2];
      if (tot <= 0) return;
      const tip = `${LAND[l]}: ${prozent(tot)} der Brücken zwischen ${zehnerpotenz(10 ** von)} und ${zehnerpotenz(10 ** (von + bins.breite))}`;
      if (mitGruppen) {
        let unten = 0;
        werte.forEach((w, g) => {
          if (w <= 0) return;
          s += `<rect class="pa-g${g}" x="${r1(x0)}" y="${r1(y(unten + w))}" width="${r1(breiteBalken)}" height="${r1(y(unten) - y(unten + w))}">${titel(`${GRUPPEN[g]}: ${prozent(w)} (${tip})`)}</rect>`;
          unten += w;
        });
      } else {
        s += `<rect class="pa-${l}" x="${r1(x0)}" y="${r1(y(tot))}" width="${r1(breiteBalken)}" height="${r1(y(0) - y(tot))}">${titel(tip)}</rect>`;
      }
    });
  }
  s += `<line class="pa-achslinie" x1="${L}" x2="${L + B}" y1="${O + H}" y2="${O + H}"/>`;
  // Mediane
  laender.forEach((l, j) => {
    const xm = x(log(v[l].median));
    s += `<line class="pa-median pa-strich-${l}" x1="${r1(xm)}" x2="${r1(xm)}" y1="${O - 2}" y2="${O + H}"/>`;
    s += text(xm + (j === 0 && laender.length === 2 && v.usa.median > v.ch.median ? 4 : -4), O + 8 + j * 13,
      `Median ${laender.length === 2 ? LAND[l] : ''}`.trim(), `class="pa-klein pa-text-${l}" text-anchor="${j === 0 && laender.length === 2 && v.usa.median > v.ch.median ? 'start' : 'end'}"`);
  });
  // Anteile ab 10⁻³
  s += text(x(-3) + 6, O - 26, `ab ${zehnHoch(-3)}:`, 'class="pa-klein pa-fett"');
  laender.forEach((l, j) => {
    s += text(x(-3) + 6, O - 12 + j * 13 - (laender.length === 2 ? 0 : 0), `${LAND[l]} ${prozent(v[l].anteil)}`, `class="pa-klein pa-text-${l}"`);
  });
  return svg(breite, hoehe, s, `Histogramm der Einsturzwahrscheinlichkeit, ${laender.map(l => LAND[l]).join(' und ')}`);
}

// ------------------------------------------------------------------ Paarbalken (Bestand, Faktoranteile)
/**
 * Paarweise Balken USA / Schweiz.
 * @param {{label:string, usa:number, ch:number, nUsa?:number, nCh?:number}[]} zeilen Anteile in Prozent
 */
export function paarbalken(zeilen, { breite = 640, label = 'Vergleich USA und Schweiz' } = {}) {
  const breitLayout = breite >= 520;
  const LBL = breitLayout ? 170 : 0, R = 54, bh = 9;
  const zeilenHoehe = breitLayout ? 30 : 44;
  const max = Math.max(...zeilen.flatMap(z => [z.usa, z.ch]), 1);
  const B = breite - LBL - R;
  let s = '';
  zeilen.forEach((z, i) => {
    const y0 = i * zeilenHoehe + 4;
    const yb = breitLayout ? y0 + 2 : y0 + 17;
    s += text(breitLayout ? LBL - 10 : 0, breitLayout ? y0 + 15 : y0 + 11, esc(z.label), `class="pa-label" ${breitLayout ? 'text-anchor="end"' : ''}`);
    [['usa', 0], ['ch', 1]].forEach(([l, k]) => {
      const w = Math.max(z[l] / max * B, z[l] > 0 ? 1.5 : 0);
      const n = l === 'usa' ? z.nUsa : z.nCh;
      const tip = `${LAND[l]}: ${n1(z[l])} %${n !== undefined ? ` (${tausender(n)} Brücken)` : ''}`;
      s += `<rect class="pa-${l}" x="${LBL}" y="${yb + k * (bh + 2)}" width="${r1(w)}" height="${bh}" rx="1.5">${titel(tip)}</rect>`;
      s += text(LBL + w + 5, yb + k * (bh + 2) + 8.5, `${n1(z[l])} %`, `class="pa-klein pa-text-${l}"`);
    });
  });
  return svg(breite, zeilen.length * zeilenHoehe + 6, s, label);
}

// ------------------------------------------------------------------ Faktorbeitrag
export const FAKTOR_LABEL = {
  pf_k4: 'Zustand und Alter', k1: 'K1 Baujahr', k3: 'K3 Tragsystem', k6: 'K6 Überführung',
  k7: 'K7 Spannweite', k8: 'K8 Brückentyp', k9: 'K9 Baustoff'
};
/** Wie viel ungünstiger jeder Faktor in den USA ist (geometrisches Mittel USA / Schweiz). */
export function faktorbeitrag(faktoren, total, aktiv, { breite = 640 } = {}) {
  const LBL = breite >= 440 ? 150 : 112, R = 50, zh = 28;
  const B = breite - LBL - R, lo = log(0.5), hi = log(2.5);
  const x = v => LBL + (log(v) - lo) / (hi - lo) * B;
  const zeilen = [...faktoren.map(f => ({ id: f.id, label: FAKTOR_LABEL[f.id], ratio: f.ratio })), { id: 'total', label: 'Zusammen (P_c)', ratio: total }];
  const H = zeilen.length * zh + 30;
  let s = '';
  for (const v of [0.5, 1, 2]) {
    s += `<line class="${v === 1 ? 'pa-achslinie' : 'pa-gitter'}" x1="${r1(x(v))}" x2="${r1(x(v))}" y1="0" y2="${zeilen.length * zh}"/>`;
    s += text(x(v), zeilen.length * zh + 16, v === 1 ? 'gleich' : '× ' + v, 'class="pa-achse" text-anchor="middle"');
  }
  s += text(x(0.55), zeilen.length * zh + 28, '← in den USA günstiger', 'class="pa-klein pa-gedaempft"');
  s += text(x(2.45), zeilen.length * zh + 28, 'ungünstiger →', 'class="pa-klein pa-gedaempft" text-anchor="end"');
  zeilen.forEach((z, i) => {
    const y0 = i * zh;
    const klick = z.id !== 'total';
    const aktivKl = z.id === aktiv ? ' ist-aktiv' : '';
    s += `<g class="${klick ? 'pa-klick' : ''}${aktivKl}" ${klick ? `data-faktor="${z.id}" tabindex="0" role="button" aria-pressed="${z.id === aktiv}"` : ''}>`;
    s += `<rect class="pa-zeile" x="0" y="${y0}" width="${breite}" height="${zh}"/>`;
    const lbl = z.id === 'total' ? 'Zusammen (P<tspan dy="3" font-size="9">c</tspan><tspan dy="-3">)</tspan>' : esc(z.label);
    s += text(LBL - 10, y0 + 18, lbl, `class="pa-label${z.id === 'total' ? ' pa-fett' : ''}" text-anchor="end"`);
    const a = x(1), b = x(z.ratio);
    s += `<rect class="${z.ratio >= 1 ? 'pa-hoeher' : 'pa-tiefer'}" x="${r1(Math.min(a, b))}" y="${y0 + 7}" width="${r1(Math.max(Math.abs(b - a), 1.5))}" height="14" rx="2"/>`;
    s += text(Math.max(a, b) + 5, y0 + 18, '× ' + faktor(z.ratio), `class="pa-klein${z.id === 'total' ? ' pa-fett' : ''}"`);
    s += '</g>';
  });
  return svg(breite, H, s, 'Beitrag der Faktoren zum Unterschied USA / Schweiz');
}

/** Labels der Faktorwerte für die Anteile eines Faktors. */
export const WERT_LABEL = {
  k1: { 0.5: 'ab 2003 (0.5)', 1: '1985–2002 (1)', 2: '1979–1984 (2)', 4: '1973–1978 (4)', 6: '1967–1972 (6)', 9: 'vor 1967 oder unbekannt (9)' },
  k3: { 1: 'Einfeld-/Gerberträger, kein Balken (1)', 0.014: 'Durchlaufträger (0.014)' },
  k6: { 1: 'Natur, Leitungen (1)', 5: 'Verkehr (5)', 8.7: 'Wasser oder fehlend (8.7)' },
  k8: { 0.4: 'unbekannt (0.4)', 0.5: 'Platte, Plattenbalken, Rahmen (0.5)', 1: 'Balken (1)', 2: 'Bogen (2)', 3: 'Andere, Hängebrücke (3)' },
  k9: { 1: 'Beton, Verbund (1)', 5.67: 'Stahl (5.67)', 6.67: 'Holz, Mauerwerk, Sonstiges, fehlend (6.67)' },
  pf_k4: { 1: 'Zustandsklasse 1', 2: 'Zustandsklasse 2', 3: 'Zustandsklasse 3', 4: 'Zustandsklasse 4', 5: 'Zustandsklasse 5', null: 'Zustand unbekannt' }
};
export function faktorAnteile(f, o = {}) {
  const zeilen = f.anteile.map(a => ({ label: WERT_LABEL[f.id]?.[String(a.wert)] ?? String(a.wert), usa: a.usa * 100, ch: a.ch * 100 }));
  return paarbalken(zeilen, { ...o, label: `Anteile der Werte von ${FAKTOR_LABEL[f.id]}` });
}

// ------------------------------------------------------------------ Punktdiagramm auf log-Skala (gleicher Baustoff, Plausibilisierung)
function hanteln(zeilen, { breite, von, bis, a, b, aLabel, bLabel, label }) {
  const breitLayout = breite >= 520;
  const LBL = breitLayout ? 150 : 0, R = 56, zh = breitLayout ? 34 : 48;
  const B = breite - LBL - R - 6;
  const x = v => LBL + 6 + (log(v) - von) / (bis - von) * B;
  const H = zeilen.length * zh + 34;
  let s = '';
  for (let k = Math.ceil(von); k <= bis; k++) {
    s += `<line class="pa-gitter" x1="${r1(x(10 ** k))}" x2="${r1(x(10 ** k))}" y1="0" y2="${zeilen.length * zh}"/>`;
    s += text(x(10 ** k), zeilen.length * zh + 16, zehnHoch(k), 'class="pa-achse" text-anchor="middle"');
  }
  s += `<circle class="${a}" cx="${LBL + 10}" cy="${H - 8}" r="4.5"/>` + text(LBL + 18, H - 4, aLabel, 'class="pa-klein"');
  s += `<circle class="${b}" cx="${LBL + 30 + aLabel.length * 6.2}" cy="${H - 8}" r="4.5"/>` + text(LBL + 38 + aLabel.length * 6.2, H - 4, bLabel, 'class="pa-klein"');
  zeilen.forEach((z, i) => {
    const y0 = i * zh, ym = breitLayout ? y0 + zh / 2 : y0 + 30;
    s += text(breitLayout ? LBL - 8 : 0, breitLayout ? ym - 2 : y0 + 12, esc(z.label), `class="pa-label" ${breitLayout ? 'text-anchor="end"' : ''}`);
    if (z.unter) s += text(breitLayout ? LBL - 8 : 0, breitLayout ? ym + 11 : y0 + 12, breitLayout ? esc(z.unter) : '', `class="pa-klein pa-gedaempft" ${breitLayout ? 'text-anchor="end"' : ''}`);
    if (!breitLayout && z.unter) s += text(z.label.length * 7 + 8, y0 + 12, esc(z.unter), 'class="pa-klein pa-gedaempft"');
    const xa = z.a != null ? x(z.a) : null, xb = z.b != null ? x(z.b) : null;
    if (xa != null && xb != null) s += `<line class="pa-verbindung" x1="${r1(xa)}" x2="${r1(xb)}" y1="${ym}" y2="${ym}"/>`;
    if (xa != null) s += `<circle class="${a}" cx="${r1(xa)}" cy="${ym}" r="5">${titel(`${aLabel}: ${zehnerpotenz(z.a)}`)}</circle>`;
    if (xb != null) s += `<circle class="${b}" cx="${r1(xb)}" cy="${ym}" r="5">${titel(`${bLabel}: ${zehnerpotenz(z.b)}`)}</circle>`;
    if (z.ratio != null) s += text(Math.max(xa ?? 0, xb ?? 0) + 9, ym + 4, '× ' + faktor(z.ratio), 'class="pa-klein pa-fett"');
  });
  return svg(breite, H, s, label);
}

export function gleicherBaustoff(rows, { breite = 640 } = {}) {
  const reihe = ['Beton', 'Stahl', 'Holz/Mauerwerk', 'Sonstiges'];
  const zeilen = rows.filter(r => r.nUsa).sort((a, b) => reihe.indexOf(a.gruppe) - reihe.indexOf(b.gruppe)).map(r => ({
    label: r.gruppe, unter: `${tausender(r.nUsa)} / ${tausender(r.nCh)}`, a: r.usa, b: r.ch, ratio: r.ratio
  }));
  return hanteln(zeilen, { breite, von: -5, bis: -2, a: 'pa-usa', b: 'pa-ch', aLabel: 'Median USA', bLabel: 'Median Schweiz', label: 'Median von P_c nach Baustoff, USA und Schweiz' });
}

export function plausibilisierung(rows, { breite = 640 } = {}) {
  const zeilen = rows.slice(0, 4).map(r => ({
    label: r.gruppe.replace(' (Bestand NBI 2024)', ''), a: r.beobachtet, b: r.mittel, ratio: r.faktorMittel
  }));
  return hanteln(zeilen, { breite, von: -5, bis: -2, a: 'pa-beob', b: 'pa-usa', aLabel: 'beobachtet 2000–2012', bLabel: 'berechnet (Mittelwert)', label: 'Beobachtete und berechnete Einsturzhäufigkeit pro Jahr in den USA' });
}

// ------------------------------------------------------------------ Varianten (Belastbarkeit)
/** Verhältnis USA / Schweiz mit 95 %-Vertrauensbereich für alle Varianten. */
/** Varianten ohne Einfluss auf Median und Anteil (gleiche Verhältnisse wie der Basisfall); im Bericht (Tab. 23) weggelassen. */
export const ohneEinfluss = liste => liste.filter((v, i) => i > 0 && v.medianRatio === liste[0].medianRatio && v.anteilRatio === liste[0].anteilRatio);

/** Text auf höchstens zwei Zeilen umbrechen (an Leerzeichen). */
function zweiZeilen(t, zeichen) {
  if (t.length <= zeichen) return [t];
  const worte = t.split(' ');
  let erste = '';
  while (worte.length && (erste + ' ' + worte[0]).trim().length <= zeichen) erste = (erste + ' ' + worte.shift()).trim();
  return erste ? [erste, worte.join(' ')] : [t];
}

/**
 * Verhältnis USA / Schweiz mit 95 %-Vertrauensbereich für alle Varianten mit Einfluss (wie Tabelle 23 im Bericht).
 * Breit: Namen rechtsbündig links; schmal (Handy): Namen links auf bis zu zwei Zeilen, Punkte rechts daneben.
 * Die Achse passt sich dem Kennwert an (Anteil 0.8 bis 8, Median 0.5 bis 4.5).
 */
export function varianten(liste, aktiv, kennwert = 'anteil', { breite = 640 } = {}) {
  const ohne = new Set(ohneEinfluss(liste).map(v => v.id));
  const zeilen = liste.filter(v => !ohne.has(v.id));
  const breitLayout = breite >= 520;
  const LBL = breitLayout ? 200 : Math.round(breite * 0.42), R = breitLayout ? 44 : 34, zh = breitLayout ? 26 : 36;
  const [lo, hi, ticks] = kennwert === 'anteil' ? [0.8, 8, [1, 2, 4, 8]] : [0.5, 4.5, [0.5, 1, 2, 4]];
  const B = breite - LBL - R - 8, von = log(lo), bis = log(hi);
  const x = v => LBL + 8 + (log(v) - von) / (bis - von) * B;
  const key = kennwert === 'anteil' ? ['anteilRatio', 'anteilVb'] : ['medianRatio', 'medianVb'];
  const basis = liste[0];
  const unten = zeilen.length * zh;
  const H = unten + 26;
  let s = '';
  for (const v of ticks) {
    s += `<line class="${v === 1 ? 'pa-achslinie' : 'pa-gitter'}" x1="${r1(x(v))}" x2="${r1(x(v))}" y1="0" y2="${unten}"/>`;
    s += text(x(v), unten + 16, v === 1 ? 'gleich' : '× ' + v, 'class="pa-achse" text-anchor="middle"');
  }
  s += `<line class="pa-referenz" x1="${r1(x(basis[key[0]]))}" x2="${r1(x(basis[key[0]]))}" y1="0" y2="${unten}"/>`;
  const zeichen = Math.max(10, Math.floor((LBL - 8) / 6.6));
  zeilen.forEach((v, i) => {
    const y0 = i * zh, ym = y0 + zh / 2;
    s += `<g class="pa-klick${v.id === aktiv ? ' ist-aktiv' : ''}" data-variante="${v.id}" tabindex="0" role="button" aria-pressed="${v.id === aktiv}">`;
    s += `<rect class="pa-zeile" x="0" y="${y0}" width="${breite}" height="${zh}"/>`;
    const kl = `class="pa-label${i === 0 ? ' pa-fett' : ''}"`;
    if (breitLayout) s += text(LBL - 6, ym + 4, esc(v.label), `${kl} text-anchor="end"`);
    else {
      const z = zweiZeilen(v.label, zeichen);
      z.forEach((t, k) => { s += text(2, ym + 4 + (k - (z.length - 1) / 2) * 14, esc(t), kl); });
    }
    const [a, b] = v[key[1]];
    s += `<line class="pa-vb" x1="${r1(x(a))}" x2="${r1(x(b))}" y1="${ym}" y2="${ym}"/>`;
    s += `<circle class="pa-punkt" cx="${r1(x(v[key[0]]))}" cy="${ym}" r="4.5">${titel(`${v.label}: ${faktor(v[key[0]])} (95 % VB ${faktor(a)} bis ${faktor(b)})`)}</circle>`;
    s += text(Math.min(x(b) + 5, breite - 2), ym + 4, faktor(v[key[0]]), `class="pa-klein" ${x(b) + 5 > breite - R + 6 ? 'text-anchor="end"' : ''}`);
    s += '</g>';
  });
  return svg(breite, H, s, `Verhältnis USA zu Schweiz (${kennwert === 'anteil' ? 'Anteil ab 10⁻³' : 'Median'}) in den Varianten`);
}

// ------------------------------------------------------------------ Rechner: Faktor-Treppe
export const RECHNER_X = [-9, -1];
const FAKTOR_KURZ = { k1: 'K1 Baujahr', k3: 'K3 Tragsystem', k6: 'K6 Überführung', k7: 'K7 Spannweite', k8: 'K8 Brückentyp', k9: 'K9 Baustoff' };
/** Lage der Schritte (log10): Grundwert, dann nach jedem Faktor. Für das Gleiten zwischen zwei Ergebnissen. */
export function stufenLogs(res) {
  const logs = [log(res.grundwert)];
  for (const f of res.faktoren) logs.push(logs[logs.length - 1] + log(f.wert));
  return logs;
}

/**
 * Weg vom Grundwert über die Faktoren zu P_c, vor den Verteilungen der beiden Bestände.
 * @param {any} res Ergebnis von berechne()
 * @param {any} basis Basisfall aus daten.json (Histogramme, Mediane)
 * @param {{von:number, breite:number, anzahl:number}} bins
 * @param {{breite?: number, logs?: number[]|null}} [optionen] logs: Lage der Schritte (stufenLogs), z. B. zwischen
 *   zwei Ergebnissen interpoliert; Beschriftungen kommen immer aus res
 */
export function treppe(res, basis, bins, { breite = 640, logs = null } = {}) {
  const breitLayout = breite >= 480;
  const LBL = breitLayout ? 176 : 0, R = 14, zh = breitLayout ? 26 : 34;
  const B = breite - LBL - R - 8;
  const x = lg => LBL + 8 + (lg - RECHNER_X[0]) / (RECHNER_X[1] - RECHNER_X[0]) * B;
  const schritte = [{ label: 'Grundwert (Zustand, Alter)', wert: res.grundwert }];
  let p = res.grundwert;
  for (const f of res.faktoren) { p *= f.wert; schritte.push({ label: FAKTOR_KURZ[f.id], f: f.wert, wert: p }); }
  const yVert = schritte.length * zh + 12;
  const H = yVert + 76;
  let s = `<rect class="pa-hoch" x="${r1(x(-3))}" y="0" width="${r1(x(RECHNER_X[1]) - x(-3))}" height="${yVert + 34}"/>`;
  for (let k = RECHNER_X[0]; k <= RECHNER_X[1]; k++) {
    s += `<line class="pa-gitter" x1="${r1(x(k))}" x2="${r1(x(k))}" y1="0" y2="${yVert + 34}"/>`;
    if (breite >= 400 || k % 2 === 1) s += text(x(k), H - 4, zehnHoch(k), 'class="pa-achse" text-anchor="middle"');
  }
  let vorher = null;
  schritte.forEach((st, i) => {
    const y0 = i * zh, ym = breitLayout ? y0 + zh / 2 + 2 : y0 + 26;
    const xn = x(logs ? logs[i] : log(st.wert));
    const lbl = st.f === undefined ? st.label : `${st.label} <tspan class="pa-fett">× ${+st.f.toPrecision(4)}</tspan>`;
    s += text(breitLayout ? LBL - 4 : 0, breitLayout ? ym + 4 : y0 + 12, lbl, `class="pa-label" ${breitLayout ? 'text-anchor="end"' : ''}`);
    if (vorher !== null) {
      const kl = st.f > 1 ? 'pa-pfeil-hoeher' : st.f < 1 ? 'pa-pfeil-tiefer' : 'pa-pfeil-gleich';
      s += `<line class="pa-fuehrung" x1="${r1(vorher)}" x2="${r1(vorher)}" y1="${ym - zh}" y2="${ym}"/>`;
      if (Math.abs(xn - vorher) > 2) {
        const d = xn > vorher ? -1 : 1;
        s += `<line class="${kl}" x1="${r1(vorher)}" x2="${r1(xn + d * 3)}" y1="${ym}" y2="${ym}"/>`;
        s += `<path class="${kl} pa-spitze" d="M${r1(xn)},${ym}l${d * 7},-4.5v9z"/>`;
      }
    }
    s += `<circle class="pa-schritt" cx="${r1(xn)}" cy="${ym}" r="3.5"/>`;
    vorher = xn;
  });
  // Ergebnis
  const xp = x(logs ? logs[logs.length - 1] : log(res.pc));
  s += `<circle class="pa-ergebnis" cx="${r1(xp)}" cy="${yVert + 22}" r="7"/>`;
  s += `<line class="pa-fuehrung" x1="${r1(xp)}" x2="${r1(xp)}" y1="${(schritte.length - 1) * zh + (breitLayout ? zh / 2 + 2 : 26)}" y2="${yVert + 15}"/>`;
  const rechts = xp < x(-4.5);
  s += text(xp + (rechts ? 12 : -12), yVert + 27, `P<tspan dy="3" font-size="9">c</tspan><tspan dy="-3"> = ${zehnerpotenz(res.pc)} pro Jahr</tspan>`, `class="pa-label pa-fett" text-anchor="${rechts ? 'start' : 'end'}"`);
  // Verteilungen der Bestände als schmale Streifen
  ['usa', 'ch'].forEach((l, j) => {
    const yy = yVert + 36 + j * 9;
    const tot = basis[l].hist[0].map((_, i) => basis[l].hist[0][i] + basis[l].hist[1][i] + basis[l].hist[2][i]);
    const max = Math.max(...tot);
    tot.forEach((w, i) => {
      const von = bins.von + i * bins.breite;
      if (w <= 0 || von < RECHNER_X[0]) return;
      s += `<rect class="pa-${l}" x="${r1(x(von))}" y="${yy}" width="${r1(x(von + bins.breite) - x(von))}" height="7" opacity="${(0.12 + 0.88 * w / max).toFixed(2)}"/>`;
    });
    s += `<line class="pa-median-kurz" x1="${r1(x(log(basis[l].median)))}" x2="${r1(x(log(basis[l].median)))}" y1="${yy - 1}" y2="${yy + 8}"/>`;
    s += text(breitLayout ? LBL - 4 : x(RECHNER_X[0]) - 2, yy + 7, LAND[l], `class="pa-klein pa-text-${l}" text-anchor="${breitLayout ? 'end' : 'start'}"`);
  });
  return svg(breite, H, s, `Weg vom Grundwert zu P_c = ${zehnerpotenz(res.pc)} pro Jahr`);
}

/** Ergebnis des Rechners als zwei Zeilen gleicher Länge (damit beim Ziehen nichts springt). */
export function ergebnisHtml(pc, anteilUsa, anteilCh) {
  return `<b>P<sub>c</sub> = ${zehnerpotenz(pc)} pro Jahr</b>`
    + `<span>${pc >= 1e-3 ? 'hoch (ab 10<sup>−3</sup>)' : 'unter 10<sup>−3</sup>'} · höher als ${prozent(anteilUsa, 0)} der US- und ${prozent(anteilCh, 0)} der Schweizer Brücken</span>`;
}

// ------------------------------------------------------------------ Stufenkurve über einem Regler
/**
 * P_c in Abhängigkeit von einem Merkmal (Baujahr, Spannweite), alle übrigen Eingaben fest. Die Methode rechnet
 * in Klassen, darum eine Treppe; der Punkt zeigt den Reglerwert. x passt zur Spur des Reglers darunter.
 * @param {{x: number, pc: number}[]} punkte sortiert nach x, Abstand = Schritt des Reglers
 * @param {number|null} aktuell Reglerwert (null: unbekannt, kein Punkt)
 * @param {{breite?: number, von: number, bis: number, hoehe?: number, rand?: number}} optionen
 */
export function stufenkurve(punkte, aktuell, { breite = 400, von, bis, hoehe = 54, rand = 10 }) {
  if (!punkte.length) return svg(breite, hoehe, '', 'Keine Kurve');
  const lgs = punkte.map(p => log(p.pc));
  // Gleicher Massstab für alle Kurven (mindestens 2 Zehnerpotenzen über die Höhe), damit kleine Wirkungen klein aussehen
  let lo = Math.min(...lgs), hi = Math.max(...lgs);
  const fehlt = Math.max(0, 2 - (hi - lo)) / 2;
  lo -= fehlt; hi += fehlt;
  const O = 8, U = 8, H = hoehe - O - U;
  const x = v => rand + (v - von) / (bis - von) * (breite - 2 * rand);
  const y = lg => O + (hi - lg) / (hi - lo) * H;
  let s = '';
  if (lo < -3 && hi > -3) {
    s += `<line class="pa-referenz" x1="${rand}" x2="${breite - rand}" y1="${r1(y(-3))}" y2="${r1(y(-3))}"/>`;
    s += text(rand + 2, y(-3) - 3, zehnHoch(-3), 'class="pa-achse"');
  }
  // Treppe: waagrecht bis zur Mitte zwischen zwei Reglerwerten, dort senkrecht
  let d = `M${r1(x(punkte[0].x))},${r1(y(lgs[0]))}`;
  for (let i = 1; i < punkte.length; i++) {
    if (lgs[i] === lgs[i - 1]) continue;
    const xm = x((punkte[i - 1].x + punkte[i].x) / 2);
    d += `H${r1(xm)}V${r1(y(lgs[i]))}`;
  }
  d += `H${r1(x(punkte[punkte.length - 1].x))}`;
  s += `<path class="pa-stufe" d="${d}"/>`;
  if (aktuell !== null) {
    const v = Math.min(bis, Math.max(von, aktuell));
    const nah = punkte.reduce((a, b) => Math.abs(b.x - v) < Math.abs(a.x - v) ? b : a);
    s += `<circle class="pa-stufe-punkt" cx="${r1(x(v))}" cy="${r1(y(log(nah.pc)))}" r="4.5"/>`;
  }
  return svg(breite, hoehe, s, 'Einsturzwahrscheinlichkeit in Abhängigkeit des Reglers');
}

// ------------------------------------------------------------------ Bundesstaaten
/** Merkmale der Karte: Grenzen der Farbklassen und Formatierung. */
export const METRIKEN = {
  ratio: { label: 'Median im Verhältnis zu ASTRA', grenzen: [0.5, 0.8, 1.25, 2, 4, 8], art: 'div', fmt: v => '× ' + faktor(v) },
  anteil: { label: 'Anteil Brücken ab 10⁻³', grenzen: [0.1, 0.2, 0.3, 0.4], art: 'seq', fmt: v => prozent(v, 0) },
  alter: { label: 'Medianes Alter', grenzen: [40, 45, 50, 55], art: 'seq', fmt: v => Math.round(v) + ' Jahre' },
  vor1973: { label: 'Anteil vor 1973 gebaut', grenzen: [0.3, 0.4, 0.5, 0.6], art: 'seq', fmt: v => prozent(v, 0) },
  stahl: { label: 'Anteil Stahlbrücken', grenzen: [0.15, 0.3, 0.45, 0.6], art: 'seq', fmt: v => prozent(v, 0) },
  durchlauf: { label: 'Anteil Durchlaufträger', grenzen: [0.1, 0.2, 0.3, 0.4], art: 'seq', fmt: v => prozent(v, 0) }
};
export const klasseVon = (metrik, wert) => METRIKEN[metrik].grenzen.filter(g => wert >= g).length;

export function kartenLegende(metrik) {
  const m = METRIKEN[metrik];
  const g = m.grenzen;
  const labels = [`unter ${m.fmt(g[0])}`, ...g.slice(0, -1).map((v, i) => `${m.fmt(v)} bis ${m.fmt(g[i + 1]).replace('× ', '')}`), `ab ${m.fmt(g[g.length - 1])}`];
  return labels.map((l, k) => `<span class="pa-legende-eintrag"><i class="pa-${m.art}${k}"></i>${esc(l)}</span>`).join('');
}

const X_ACHSE = { alter: [30, 70], vor1973: [0, 1], stahl: [0, 0.7], durchlauf: [0, 0.5], anteil: [0, 0.6] };
/** Streudiagramm: Merkmal eines Staats gegen den Median im Verhältnis zu ASTRA. */
export function streu(staaten, merkmal, aktiv, { breite = 640 } = {}) {
  const L = 46, R = 12, O = 10, U = 40, hoehe = Math.min(320, Math.max(240, breite * 0.55));
  const B = breite - L - R, H = hoehe - O - U;
  const [xa, xb] = X_ACHSE[merkmal];
  const x = v => L + (v - xa) / (xb - xa) * B;
  const ylo = log(0.2), yhi = log(20);
  const y = v => O + H - (log(v) - ylo) / (yhi - ylo) * H;
  let s = '';
  for (const v of [0.2, 0.5, 1, 2, 5, 10, 20]) {
    s += `<line class="${v === 1 ? 'pa-referenz' : 'pa-gitter'}" x1="${L}" x2="${L + B}" y1="${r1(y(v))}" y2="${r1(y(v))}"/>`;
    s += text(L - 6, y(v) + 4, v === 1 ? '= CH' : '× ' + v, 'class="pa-achse" text-anchor="end"');
  }
  const schritte = merkmal === 'alter' ? [30, 40, 50, 60, 70] : [0, 0.2, 0.4, 0.6, 0.8, 1].filter(v => v <= xb + 1e-9);
  for (const v of schritte) s += text(x(v), O + H + 16, merkmal === 'alter' ? v : prozent(v, 0), 'class="pa-achse" text-anchor="middle"');
  s += text(L + B / 2, hoehe - 4, esc(METRIKEN[merkmal].label), 'class="pa-achse" text-anchor="middle"');
  for (const st of staaten) {
    const v = st[merkmal];
    s += `<circle class="pa-staat-punkt${st.fips === aktiv ? ' ist-aktiv' : ''}" data-fips="${st.fips}" cx="${r1(x(v))}" cy="${r1(y(st.ratio))}" r="${st.fips === aktiv ? 6 : 4}">${titel(`${st.name}: ${METRIKEN[merkmal].fmt(v)}, Median × ${faktor(st.ratio)}`)}</circle>`;
  }
  const a = staaten.find(st => st.fips === aktiv);
  if (a) s += text(x(a[merkmal]) + 9, y(a.ratio) + 4, a.abk, 'class="pa-label pa-fett"');
  return svg(breite, hoehe, s, `Bundesstaaten: ${METRIKEN[merkmal].label} gegen Median im Verhältnis zu ASTRA`);
}
