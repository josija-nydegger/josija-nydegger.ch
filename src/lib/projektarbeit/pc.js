// Einsturzwahrscheinlichkeit P_c einer Brücke nach Proske et al. (2020) und dem ASTRA-Bericht,
// mit dem Faktorsatz der Projektarbeit (Basisfall, Bericht Kap. 4, Handout Abschnitt 2).
// Reine Funktionen ohne DOM. Verwendet vom Rechner auf /projektarbeit, getestet in _tests/projektarbeit-pc.test.mjs.
// Werte aus mappings/faktoren.csv und mappings/klassengrenzen.csv des Projekt-Repositorys (josija-nydegger/projektarbeit-2).
//
//   P_c = (0.7 · H1(Zustandsklasse) + 0.3 · H2(Alter)) · K1 · K3 · K6 · K7 · K8 · K9   (K11 = K13 = 1)

/** Jahr, für das das Alter gerechnet wird (wie in den Ergebnissen der Arbeit). */
export const RECHENJAHR = 2026;
/** Frühestes zulässiges Jahr (die älteste Brücke im NBI ist von 1697; der Rechner begrenzt enger auf die Daten). */
export const JAHR_MIN = 1600;

/** K1 menschliche Fehler: [Obergrenze (Jahr, exklusiv), Wert]; danach 0.5, unbekannt 9 (Tab. 3.21). */
export const K1_KLASSEN = [[1967, 9], [1973, 6], [1979, 4], [1985, 2], [2003, 1]];
export const K1_SONST = 0.5;
export const K1_FEHLEND = 9;

/** H1 Zustand: Zustandsklasse 1–2, 3, 4, 5; unbekannt wie Klasse 5 (Tab. 3.23). */
export const H1 = { 1: 1e-6, 2: 1e-6, 3: 3e-6, 4: 1e-5, 5: 3e-5 };
export const H1_FEHLEND = 3e-5;

/** H2 Alterung: [Obergrenze Alter in Jahren (inklusiv), Wert]; danach und unbekannt 1.019e-4 (Tab. 3.24). */
export const H2_KLASSEN = [[1, 1.128e-6], [2, 2.112e-6], [5, 5.067e-6], [10, 9.712e-6], [15, 1.612e-5], [20, 2.066e-5],
  [30, 3.148e-5], [40, 4.025e-5], [50, 5.102e-5], [60, 6.079e-5], [70, 7.235e-5], [80, 8.117e-5], [90, 9.095e-5]];
export const H2_SONST = 1.019e-4;

/** H3 für K7 = 0.7 + 5 · H3: [Obergrenze Spannweite in m (exklusiv), Wert]; danach 0.0238; unbekannt: 25 m (Tab. 3.26). */
export const H3_KLASSEN = [[6, 0.0023], [12, 0.0047], [18, 0.0291]];
export const H3_SONST = 0.0238;
export const SPANNWEITE_FEHLEND = 25;

/** Gruppenwerte der übrigen Faktoren (Tab. 3.22, 3.25, 3.27, 3.28; Stahl 5.67 wie im Referenzprogramm). */
export const K3 = { 'Einfeldträger': 1, 'Gerberträger': 1, 'Durchlaufträger': 0.014 };
export const K6 = { 'Wasser': 8.7, 'Verkehr': 5, 'Natur/Leitungen': 1, 'Fehlend': 8.7 };
export const K8 = { 'Platte': 0.5, 'Plattenbalken': 0.5, 'Rahmen': 0.5, 'Balken': 1, 'Bogen': 2, 'Andere': 3, 'Hängebrücke': 3, 'Unbekannt': 0.4 };
export const K9 = { 'Beton': 1, 'Verbund': 1, 'Stahl': 5.67, 'Holz/Mauerwerk': 6.67, 'Sonstiges': 6.67 };
/** K3 gilt nur für Balken und Plattenbalken (A04, A32), sonst 1. */
export const MIT_TRAGSYSTEM = ['Balken', 'Plattenbalken'];

const klasse = (x, klassen, sonst, inklusiv) => {
  for (const [grenze, wert] of klassen) if (inklusiv ? x <= grenze : x < grenze) return wert;
  return sonst;
};

/**
 * P_c einer Brücke. Unbekannte Angaben (null) erhalten wie in der Arbeit den ungünstigsten Wert.
 * @param {{baujahr: number|null, zustandsklasse: number|null, baustoff: string, brueckentyp: string,
 *   tragsystem: string, ueberfuehrung: string, spannweite: number|null, normjahr?: number|null}} e
 * @returns {{fehler: string} | {alter: number|null, h1: number, h2: number, grundwert: number,
 *   faktoren: {id: string, wert: number}[], pc: number}}
 */
export function berechne(e) {
  const zahlOderNull = v => v === null || (typeof v === 'number' && Number.isFinite(v));
  if (!e || typeof e !== 'object') return { fehler: 'Keine Eingaben.' };
  if (!zahlOderNull(e.baujahr) || (e.baujahr !== null && (e.baujahr < JAHR_MIN || e.baujahr > RECHENJAHR)))
    return { fehler: `Baujahr zwischen ${JAHR_MIN} und ${RECHENJAHR} oder unbekannt.` };
  if (e.normjahr !== undefined && (!zahlOderNull(e.normjahr) || (e.normjahr !== null && (e.normjahr < JAHR_MIN || e.normjahr > RECHENJAHR))))
    return { fehler: `Normjahr zwischen ${JAHR_MIN} und ${RECHENJAHR} oder unbekannt.` };
  if (e.zustandsklasse !== null && !(e.zustandsklasse in H1)) return { fehler: 'Zustandsklasse 1 bis 5 oder unbekannt.' };
  if (!zahlOderNull(e.spannweite) || (e.spannweite !== null && !(e.spannweite > 0 && e.spannweite <= 1000)))
    return { fehler: 'Spannweite grösser als 0 m oder unbekannt.' };
  if (!(e.baustoff in K9)) return { fehler: 'Unbekannter Baustoff.' };
  if (!(e.brueckentyp in K8)) return { fehler: 'Unbekannter Brückentyp.' };
  if (!(e.ueberfuehrung in K6)) return { fehler: 'Unbekannte Überführung.' };
  const mitK3 = MIT_TRAGSYSTEM.includes(e.brueckentyp);
  if (mitK3 && !(e.tragsystem in K3)) return { fehler: 'Unbekanntes Tragsystem.' };

  const alter = e.baujahr === null ? null : RECHENJAHR - e.baujahr;
  const h1 = e.zustandsklasse === null ? H1_FEHLEND : H1[e.zustandsklasse];
  const h2 = alter === null ? H2_SONST : klasse(alter, H2_KLASSEN, H2_SONST, true);
  const grundwert = 0.7 * h1 + 0.3 * h2;
  // K1: Normjahr, ohne Normjahr das Baujahr (A02, A21)
  const jahr = e.normjahr ?? e.baujahr;
  const k1 = jahr === null ? K1_FEHLEND : klasse(jahr, K1_KLASSEN, K1_SONST, false);
  const spannweite = e.spannweite ?? SPANNWEITE_FEHLEND;
  const faktoren = [
    { id: 'k1', wert: k1 },
    { id: 'k3', wert: mitK3 ? K3[e.tragsystem] : 1 },
    { id: 'k6', wert: K6[e.ueberfuehrung] },
    // K7 = 0.7 + 5 · H3, auf 4 Nachkommastellen gerundet (sonst Rundungsreste wie 0.7234999999999999)
    { id: 'k7', wert: Math.round((0.7 + 5 * klasse(spannweite, H3_KLASSEN, H3_SONST, false)) * 1e4) / 1e4 },
    { id: 'k8', wert: K8[e.brueckentyp] },
    { id: 'k9', wert: K9[e.baustoff] }
  ];
  const pc = faktoren.reduce((p, f) => p * f.wert, grundwert);
  return { alter, h1, h2, grundwert, faktoren, pc };
}

/**
 * P_c für eine Reihe von Werten eines Merkmals (z. B. jedes Baujahr), alle übrigen Eingaben fest.
 * Werte mit Fehlermeldung fehlen in der Liste.
 * @param {Parameters<typeof berechne>[0]} e
 * @param {'baujahr'|'spannweite'} feld
 * @returns {{x: number, pc: number}[]}
 */
export function verlauf(e, feld, von, bis, schritt) {
  const punkte = [];
  const n = Math.round((bis - von) / schritt);
  for (let i = 0; i <= n; i++) {
    const v = Math.round((von + i * schritt) * 1000) / 1000;
    const res = berechne({ ...e, [feld]: v });
    if (!('fehler' in res)) punkte.push({ x: v, pc: res.pc });
  }
  return punkte;
}

/**
 * Anteil der Brücken mit kleinerem P_c als pc.
 * @param {number} pc
 * @param {[number, number][]} tabelle sortierte Paare [log10 P_c (2 Nachkommastellen), Anteil mit kleinerem P_c]
 */
export function anteilTiefer(pc, tabelle) {
  const lg = Math.round(Math.log10(pc) * 100) / 100;
  let unten = 0, oben = tabelle.length; // erster Eintrag mit Wert >= lg
  while (unten < oben) { const m = (unten + oben) >> 1; if (tabelle[m][0] < lg - 1e-9) unten = m + 1; else oben = m; }
  return unten < tabelle.length ? tabelle[unten][1] : 1;
}

const HOCH = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
/** Zahl als "1.46·10⁻⁴" (Mantisse mit 3 Stellen, wie in Bericht und Handout). */
export function zehnerpotenz(x, stellen = 3) {
  if (!(x > 0)) return String(x);
  let exp = Math.floor(Math.log10(x));
  let mant = +(x / 10 ** exp).toPrecision(stellen);
  if (mant >= 10) { mant /= 10; exp += 1; }
  const e = (exp < 0 ? '⁻' : '') + String(Math.abs(exp)).split('').map(c => HOCH[+c]).join('');
  return (mant === 1 ? '' : mant + '·') + '10' + e;
}
