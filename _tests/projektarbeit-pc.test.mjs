// P_c-Rechner der Seite /projektarbeit: Rechenkern src/lib/projektarbeit/pc.js gegen die Werte der Projektarbeit.
// Referenz: die beiden Beispielbrücken des Vortrags (results/praesentation/beispiel_bruecken.csv, gerechnet mit
// src/compute_pc.py des Projekts), die Faktortabelle des Handouts (Abschnitt 2) und die exportierten Daten.
// Start: node _tests/projektarbeit-pc.test.mjs
import fs from 'node:fs';
import { berechne, anteilTiefer, zehnerpotenz, verlauf, K9, K8, K6, K3 } from '../src/lib/projektarbeit/pc.js';

let fails = 0;
const chk = (name, got, exp, tol = 1e-9) => {
  const ok = typeof got === 'number' && Math.abs(got - exp) <= tol * Math.max(Math.abs(exp), 1e-300);
  if (!ok) fails++;
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + ': ' + (typeof got === 'number' ? +got.toPrecision(7) : got) + ' (soll ' + exp + ')');
};
const yes = (name, cond) => { if (!cond) fails++; console.log((cond ? 'OK  ' : 'FAIL') + ' ' + name); };
const f = (res, id) => res.faktoren.find(x => x.id === id).wert;
const basis = { baujahr: 1980, zustandsklasse: 2, baustoff: 'Beton', brueckentyp: 'Balken', tragsystem: 'Einfeldträger', ueberfuehrung: 'Verkehr', spannweite: 20 };
const mit = o => berechne({ ...basis, ...o });

// ---------- Beispielbrücken des Vortrags ----------
const daten = JSON.parse(fs.readFileSync(new URL('../src/data/projektarbeit/daten.json', import.meta.url), 'utf8'));
for (const b of daten.beispiele) {
  const res = berechne({ baujahr: b.baujahr, normjahr: b.normjahr, zustandsklasse: b.zustandsklasse, baustoff: b.k9_gruppe,
    brueckentyp: b.k8_gruppe, tragsystem: b.tragsystem, ueberfuehrung: b.k6_gruppe, spannweite: b.spannweite_m });
  chk(`Beispiel ${b.datensatz} ${b.baujahr}: P_c`, res.pc, b.pc);
  chk(`Beispiel ${b.datensatz} ${b.baujahr}: Grundwert`, res.grundwert, b.pf_k4);
  for (const id of ['k1', 'k3', 'k6', 'k7', 'k8', 'k9']) chk(`Beispiel ${b.datensatz} ${b.baujahr}: ${id}`, f(res, id), b[id]);
}
chk('US-Beispiel 1958 = 8.66·10⁻³ (Vortrag)', berechne({ baujahr: 1958, zustandsklasse: 3, baustoff: 'Stahl', brueckentyp: 'Balken',
  tragsystem: 'Einfeldträger', ueberfuehrung: 'Wasser', spannweite: 24.4 }).pc, 8.655594624494998e-3);

// ---------- Faktortabelle des Handouts ----------
chk('K1 vor 1967 = 9', f(mit({ baujahr: 1966 }), 'k1'), 9);
chk('K1 1967 = 6', f(mit({ baujahr: 1967 }), 'k1'), 6);
chk('K1 1972 = 6', f(mit({ baujahr: 1972 }), 'k1'), 6);
chk('K1 1973 = 4', f(mit({ baujahr: 1973 }), 'k1'), 4);
chk('K1 1979 = 2', f(mit({ baujahr: 1979 }), 'k1'), 2);
chk('K1 1985 = 1', f(mit({ baujahr: 1985 }), 'k1'), 1);
chk('K1 2002 = 1', f(mit({ baujahr: 2002 }), 'k1'), 1);
chk('K1 ab 2003 = 0.5', f(mit({ baujahr: 2003 }), 'k1'), 0.5);
chk('K1 unbekannt = 9', f(mit({ baujahr: null }), 'k1'), 9);
chk('K1 aus Normjahr vor Baujahr', f(mit({ baujahr: 1990, normjahr: 1960 }), 'k1'), 9);
chk('K3 Durchlaufträger 0.014', f(mit({ tragsystem: 'Durchlaufträger' }), 'k3'), 0.014);
chk('K3 Gerberträger 1', f(mit({ tragsystem: 'Gerberträger' }), 'k3'), 1);
chk('K3 Plattenbalken Durchlauf 0.014', f(mit({ brueckentyp: 'Plattenbalken', tragsystem: 'Durchlaufträger' }), 'k3'), 0.014);
chk('K3 bei Rahmen 1 (kein Balken)', f(mit({ brueckentyp: 'Rahmen', tragsystem: 'Durchlaufträger' }), 'k3'), 1);
yes('K6 Wasser 8.7, Verkehr 5, Natur 1, fehlend 8.7', K6.Wasser === 8.7 && K6.Verkehr === 5 && K6['Natur/Leitungen'] === 1 && K6.Fehlend === 8.7);
yes('K8 Platte/Plattenbalken/Rahmen 0.5, Balken 1, Bogen 2, Andere/Hänge 3, unbekannt 0.4',
  K8.Platte === 0.5 && K8.Plattenbalken === 0.5 && K8.Rahmen === 0.5 && K8.Balken === 1 && K8.Bogen === 2 && K8.Andere === 3 && K8['Hängebrücke'] === 3 && K8.Unbekannt === 0.4);
yes('K9 Beton/Verbund 1, Stahl 5.67, Holz/Sonstiges 6.67', K9.Beton === 1 && K9.Verbund === 1 && K9.Stahl === 5.67 && K9['Holz/Mauerwerk'] === 6.67 && K9.Sonstiges === 6.67);
yes('K3 Einfeld 1, Durchlauf 0.014', K3['Einfeldträger'] === 1 && K3['Durchlaufträger'] === 0.014);
chk('K7 < 6 m', f(mit({ spannweite: 5.9 }), 'k7'), 0.7115);
chk('K7 6 m', f(mit({ spannweite: 6 }), 'k7'), 0.7235);
chk('K7 12–18 m (max.)', f(mit({ spannweite: 17 }), 'k7'), 0.8455);
chk('K7 ab 18 m', f(mit({ spannweite: 18 }), 'k7'), 0.819);
chk('K7 unbekannt = 25 m', f(mit({ spannweite: null }), 'k7'), 0.819);
yes('K7 ohne Rundungsreste (0.7115, 0.7235, 0.8455, 0.819)', [3, 7, 13, 20].map(sw => String(f(mit({ spannweite: sw }), 'k7'))).join() === '0.7115,0.7235,0.8455,0.819');
chk('Grundwert min. (Klasse 1, Alter 0)', mit({ zustandsklasse: 1, baujahr: 2026 }).grundwert, 0.7e-6 + 0.3 * 1.128e-6);
chk('Grundwert max. (Klasse 5, alt)', mit({ zustandsklasse: 5, baujahr: 1900 }).grundwert, 0.7 * 3e-5 + 0.3 * 1.019e-4);
chk('H1 unbekannt = Klasse 5', mit({ zustandsklasse: null }).h1, 3e-5);
chk('H2 Alter 50 (≤ 50)', mit({ baujahr: 1976 }).h2, 5.102e-5);
chk('H2 Alter 51', mit({ baujahr: 1975 }).h2, 6.079e-5);
chk('H2 unbekannt', mit({ baujahr: null }).h2, 1.019e-4);
// Baujahr-Regler beginnt bei "≤ 1935": davor ändert P_c nicht mehr (K1 = 9, Alter über 90 Jahre)
chk('P_c 1697 = P_c 1935 (Regler ≤ 1935)', mit({ baujahr: 1697 }).pc, mit({ baujahr: 1935 }).pc);
yes('P_c 1936 ≠ P_c 1935', mit({ baujahr: 1936 }).pc !== mit({ baujahr: 1935 }).pc);

// ---------- Stufenkurven über den Reglern ----------
const kurve = verlauf(basis, 'baujahr', 1935, 2024, 1);
yes('Verlauf Baujahr: 90 Punkte von 1935 bis 2024', kurve.length === 90 && kurve[0].x === 1935 && kurve[89].x === 2024);
chk('Verlauf = berechne für 1967', kurve.find(p => p.x === 1967).pc, mit({ baujahr: 1967 }).pc);
const spann = verlauf(basis, 'spannweite', 2, 18, 0.5);
yes('Verlauf Spannweite: 33 Punkte, Schritt 0.5 m', spann.length === 33 && spann[1].x === 2.5);
yes('Verlauf lässt Fehler weg', verlauf({ ...basis, baustoff: 'Glas' }, 'baujahr', 1935, 2024, 1).length === 0);

// ---------- Eingaben prüfen ----------
for (const [name, o] of [['Baujahr in der Zukunft', { baujahr: 2030 }], ['Baujahr Text', { baujahr: '1980' }], ['Zustand 6', { zustandsklasse: 6 }],
  ['Spannweite 0', { spannweite: 0 }], ['Baustoff Glas', { baustoff: 'Glas' }], ['Typ fehlt', { brueckentyp: undefined }],
  ['Überführung falsch', { ueberfuehrung: 'Luft' }], ['Tragsystem falsch', { tragsystem: 'x' }]])
  yes('Fehlermeldung: ' + name, typeof mit(o).fehler === 'string');
yes('Tragsystem egal bei Bogen', !mit({ brueckentyp: 'Bogen', tragsystem: 'x' }).fehler);

// ---------- Perzentile und Formatierung ----------
chk('Anteil tiefer als Median USA ≈ 0.5', anteilTiefer(daten.basisfall.median.usa, daten.perzentile.usa), 0.5, 0.1);
chk('Anteil tiefer als Median CH ≈ 0.5', anteilTiefer(daten.basisfall.median.ch, daten.perzentile.ch), 0.5, 0.1);
chk('Anteil USA ab 10⁻³ = 23.3 %', 1 - anteilTiefer(1e-3, daten.perzentile.usa), 0.2326, 0.002);
chk('Anteil CH ab 10⁻³ = 11.8 %', 1 - anteilTiefer(1e-3, daten.perzentile.ch), 0.1181, 0.002);
chk('Sehr kleiner Wert: 0', anteilTiefer(1e-12, daten.perzentile.usa), 0);
chk('Sehr grosser Wert: 1', anteilTiefer(1, daten.perzentile.usa), 1);
yes('zehnerpotenz 1.4612e-4', zehnerpotenz(1.4612e-4) === '1.46·10⁻⁴');
yes('zehnerpotenz 9.9078e-5', zehnerpotenz(9.9078e-5) === '9.91·10⁻⁵');
yes('zehnerpotenz 1e-3', zehnerpotenz(1e-3) === '10⁻³');
yes('zehnerpotenz 9.996e-4 rundet auf 10⁻³', zehnerpotenz(9.996e-4) === '10⁻³');

// ---------- Exportierte Daten = Zahlen des Handouts ----------
const b = daten.varianten[0];
chk('Median USA 1.46·10⁻⁴', b.usa.median, 1.46e-4, 0.005);
chk('Median CH 9.91·10⁻⁵', b.ch.median, 9.91e-5, 0.001);
chk('Anteil USA 23.3 %', b.usa.anteil, 0.233, 0.003);
chk('Anteil CH 11.8 %', b.ch.anteil, 0.118, 0.003);
chk('Verhältnis Median 1.47', b.medianRatio, 1.47, 0.005);
chk('Verhältnis Anteil 1.97', b.anteilRatio, 1.97, 0.005);
chk('Faktorbeitrag gesamt 2.09', daten.faktorTotal, 2.09, 0.005);
yes('16 Varianten + Basisfall', daten.varianten.length === 17);
for (const v of daten.varianten) for (const l of ['usa', 'ch']) {
  const s = v[l].hist.flat().reduce((a, c) => a + c, 0);
  if (Math.abs(s - 1) > 1e-3) { fails++; console.log(`FAIL Histogramm ${v.id} ${l} summiert zu ${s}`); }
}
yes('Histogramme summieren je zu 100 %', true);
yes('54 Staaten und Gebiete', daten.staaten.length === 54);

console.log(fails ? fails + ' FEHLER' : 'Alle Tests bestanden');
process.exitCode = fails ? 1 : 0;
