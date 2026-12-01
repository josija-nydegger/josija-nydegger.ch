// Lastkombinationen-Tool: Rechenkern, reine Funktionen ohne DOM. Alle Normwerte aus SIA 260:2013 (und SIA 261:2020).
// Verwendet von src/scripts/tools/lastkombinationen.js, getestet in _tests/lastkombinationen.test.mjs.
// Lastbeiwerte für den Nachweis der Tragsicherheit, Grenzzustand Typ 2: SIA 260:2013, Tabelle 1
const GAMMA = {
  G_sup: 1.35, // ständige Einwirkungen, ungünstig wirkend, γ_G,sup (Tabelle 1, Typ 2)
  G_inf: 0.80, // ständige Einwirkungen, günstig wirkend, γ_G,inf (Tabelle 1, Typ 2)
  Q: 1.50      // veränderliche Einwirkungen im Allgemeinen, γ_Q (Tabelle 1, Typ 2)
};

// Reduktionsbeiwerte für Gebäude [ψ0, ψ1, ψ2]: SIA 260:2013, Anhang A, Tabelle 2
const QTYPES = {
  A: { name: "Nutzlast Kat. A, Wohnflächen", psi: [0.7, 0.5, 0.3] },          // Tabelle 2
  B: { name: "Nutzlast Kat. B, Büroflächen", psi: [0.7, 0.5, 0.3] },          // Tabelle 2
  C: { name: "Nutzlast Kat. C, Versammlungsräume", psi: [0.7, 0.7, 0.6] },    // Tabelle 2
  D: { name: "Nutzlast Kat. D, Verkaufsflächen", psi: [0.7, 0.7, 0.6] },      // Tabelle 2
  E: { name: "Nutzlast Kat. E, Lagerflächen", psi: [1.0, 0.9, 0.8] },         // Tabelle 2
  F: { name: "Verkehrslast Kat. F, Fahrzeuge unter 3.5 t", psi: [0.7, 0.7, 0.6] }, // Tabelle 2
  G: { name: "Verkehrslast Kat. G, Fahrzeuge 3.5 bis 16 t", psi: [0.7, 0.5, 0.3] }, // Tabelle 2
  H: { name: "Kat. H, nicht begehbare Dächer", psi: [0, 0, 0] },              // Tabelle 2; Bezeichnung nach SIA 261:2020, Tabelle 8
  snow: { name: "Schnee", psi: null },                                         // Tabelle 2: 1 − 60/h0, 1 − 250/h0, 1 − 1000/h0
  wind: { name: "Wind", psi: [0.6, 0.5, 0] },                                  // Tabelle 2
  temp: { name: "Temperatur", psi: [0.6, 0.5, 0] }                             // Tabelle 2
};
// Schnee: SIA 260:2013, Tabelle 2, h0 = Bezugshöhe nach SIA 261 (Anhang D) in m.
// Negative Werte (h0 klein) werden auf 0 gesetzt (Annahme des Tools, siehe "Annahmen und Grenzen").
function snowPsi(h0) {
  return [1 - 60 / h0, 1 - 250 / h0, 1 - 1000 / h0].map(v => Math.max(0, v));
}

// Schneelast auf Dächern, Lastmodell 1 (gleichmässige Ablagerung): SIA 261:2020, 5.2 und 5.3
const SNOW = {
  CE: [1.0, 0.8, 1.2],  // 5.2.4: normale Windexposition 1.0, dem Wind stark ausgesetzt 0.8, vor Wind geschützt 1.2
  SK0: 0.4,             // 5.2.6, Gl. (10): s_k = [1 + (h0/350)²]·0.4 kN/m²
  H350: 350,            // 5.2.6, Gl. (10)
  SKMIN: 0.9,           // 5.2.6, Gl. (10): s_k ≥ 0.9 kN/m²
  MU1: 0.8,             // Figur 2: μ1 = 0.8 für 0° ≤ α ≤ 30°, linear auf 0 bei α = 60°
  MU_STOP: 0.8,         // 5.3.4: Schneefänger, Schneestopper oder Brüstung am unteren Dachrand: μ1 = 0.8
  ALPHA_FIG4: 10,       // 5.3.5: quasi-horizontales Dach, Neigung kleiner als ca. 10°
  L_FIG4: 20            // 5.3.5 und Figur 4: Länge und Breite > 20 m; μ1 von 0.8 (20 m) linear auf 1.0 (25 m)
};
function snowLoad(s, h0) {
  const num = v => typeof v === "number" && isFinite(v);
  if (!s || typeof s !== "object") return { error: "Angaben zur Schneelast fehlen." };
  if (!(num(s.alpha) && s.alpha >= 0 && s.alpha < 90)) return { error: "Dachneigung α zwischen 0° und 90° angeben." };
  if (SNOW.CE.indexOf(s.Ce) < 0) return { error: "Ungültige Windexposition C_e." };
  if (!(num(s.CT) && s.CT > 0 && s.CT <= 1)) return { error: "Thermischer Beiwert C_T grösser als 0 und höchstens 1.0 angeben (in der Regel 1.0, SIA 261 5.2.5)." };
  const opt = v => (v === "" || v === undefined || v === null ? null : v);
  const Lr = opt(s.Lr), Br = opt(s.Br);
  if (Lr !== null && !(num(Lr) && Lr > 0)) return { error: "Dachlänge grösser als 0 angeben oder leer lassen." };
  if (Br !== null && !(num(Br) && Br > 0)) return { error: "Dachbreite grösser als 0 angeben oder leer lassen." };
  const skRaw = (1 + Math.pow(h0 / SNOW.H350, 2)) * SNOW.SK0;            // Gl. (10)
  const sk = Math.max(skRaw, SNOW.SKMIN);
  // μ1 nach Figur 2 bzw. 5.3.4
  const mu2 = s.alpha <= 30 ? SNOW.MU1 : s.alpha < 60 ? SNOW.MU1 * (60 - s.alpha) / 30 : 0;
  let mu1 = s.stop ? SNOW.MU_STOP : mu2, src = s.stop ? "stop" : "fig2";
  // Figur 4: quasi-horizontales Dach, Länge und Breite > 20 m
  let fig4 = null;
  if (s.alpha < SNOW.ALPHA_FIG4 && Lr !== null && Br !== null && Lr > SNOW.L_FIG4 && Br > SNOW.L_FIG4) {
    fig4 = Math.min(1.0, 0.8 + 0.2 * (Math.max(Lr, Br) - 20) / 5);
    if (fig4 > mu1) { mu1 = fig4; src = "fig4"; }
  }
  const qk = mu1 * s.Ce * s.CT * sk;                                        // Gl. (9)
  return { h0, skRaw, sk, mu1, mu2, src, fig4, Ce: s.Ce, CT: s.CT, alpha: s.alpha, Lr, Br, stop: !!s.stop, qk };
}

const UNITS = ["kN/m2", "kN/m", "kN"];

function compute(p) {
  const num = v => typeof v === "number" && isFinite(v);
  if (!p || !Array.isArray(p.actions)) return { error: "Keine Einwirkungen angegeben." };
  const A = p.actions;
  if (A.length === 0) return { error: "Mindestens eine Einwirkung angeben." };
  if (A.length > 30) return { error: "Höchstens 30 Einwirkungen." };
  const needSnow = A.some(a => a && a.kind === "Q" && a.type === "snow");
  if (needSnow && !(num(p.h0) && p.h0 > 0)) return { error: "Für Schnee die Bezugshöhe h0 grösser als 0 angeben." };
  let snow = null;
  if (needSnow && p.snow && p.snow.calc) {
    snow = snowLoad(p.snow, p.h0);
    if (snow.error) return { error: snow.error };
  }
  const be = p.be === "" || p.be === undefined || p.be === null ? null : p.be;
  if (be !== null && !(num(be) && be > 0)) return { error: "Die Lasteinzugsbreite b_e muss grösser als 0 sein oder leer bleiben." };

  const rows = [];
  for (let i = 0; i < A.length; i++) {
    const a = A[i], nr = "Zeile " + (i + 1) + ": ";
    if (!a || typeof a !== "object") return { error: nr + "ungültige Angabe." };
    if (a.kind !== "G" && a.kind !== "Q") return { error: nr + "Art muss ständig (G) oder veränderlich (Q) sein." };
    const auto = snow !== null && a.kind === "Q" && a.type === "snow";
    if (auto && a.unit !== "kN/m2") return { error: nr + "Die berechnete Schneelast ist eine Flächenlast: Einheit kN/m² wählen." };
    const value = auto ? snow.qk : a.value;
    if (!num(value)) return { error: nr + "Wert fehlt oder ist keine Zahl." };
    if (value < 0) return { error: nr + "Wert positiv eingeben; für entgegenwirkende Einwirkungen «günstig» wählen." };
    if (UNITS.indexOf(a.unit) < 0) return { error: nr + "ungültige Einheit." };
    if (a.kind === "Q" && !QTYPES[a.type]) return { error: nr + "Typ der veränderlichen Einwirkung fehlt." };
    const name = (typeof a.name === "string" && a.name.trim()) ? a.name.trim().slice(0, 60) : (a.kind === "G" ? "G" : "Q") + (i + 1);
    let unit = a.unit, conv = 1;
    if (unit === "kN/m2" && be !== null) { unit = "kN/m"; conv = be; }
    const psi = a.kind === "Q" ? (a.type === "snow" ? snowPsi(p.h0) : QTYPES[a.type].psi.slice()) : null;
    rows.push({ i, name, kind: a.kind, type: a.kind === "Q" ? a.type : null, fav: !!a.fav, auto, valueIn: value, unitIn: a.unit, conv, v: value * conv, unit, psi });
  }
  const units = rows.map(r => r.unit).filter((u, k, s) => s.indexOf(u) === k);
  if (units.length > 1) {
    return { error: "Die Einheiten passen nicht zusammen (" + units.join(", ").replace(/2/g, "²") + "). Gleiche Einheiten verwenden" +
      (units.indexOf("kN/m2") >= 0 && units.indexOf("kN/m") >= 0 ? " oder für kN/m² eine Lasteinzugsbreite b_e angeben." : ".") };
  }
  const unit = units[0];

  const G = rows.filter(r => r.kind === "G");
  const Qall = rows.filter(r => r.kind === "Q");
  const Q = Qall.filter(r => !r.fav);         // ungünstig wirkende veränderliche Einwirkungen
  const Qignored = Qall.filter(r => r.fav);   // günstig wirkende veränderliche: nicht angesetzt

  // Ein Summand: Faktor·(ψ)·Wert, Vorzeichen −1 für günstige ständige Einwirkungen
  const term = (r, gamma, psiIdx, sign) => {
    const psi = psiIdx === null ? null : r.psi[psiIdx];
    const val = sign * gamma * (psi === null ? 1 : psi) * r.v;
    return { i: r.i, name: r.name, kind: r.kind, sign, gamma, psi, psiIdx, v: r.v, val };
  };
  const gTermsULS = () => G.map(r => term(r, r.fav ? GAMMA.G_inf : GAMMA.G_sup, null, r.fav ? -1 : 1));
  const gTermsSLS = () => G.map(r => term(r, 1, null, r.fav ? -1 : 1));
  const sum = ts => ts.reduce((s, t) => s + t.val, 0);
  const pick = combos => {
    let k = 0;
    combos.forEach((c, j) => { if (c.value > combos[k].value + 1e-12) k = j; });
    combos.forEach((c, j) => { c.gov = j === k; });
    return { combos, max: combos[k].value, gov: k };
  };
  // Leiteinwirkung der Reihe nach; ohne veränderliche Einwirkung eine Kombination nur mit G
  const build = (gTerms, leadTerm, accTerm) => {
    if (Q.length === 0) { const t = gTerms(); return pick([{ lead: null, terms: t, value: sum(t) }]); }
    return pick(Q.map(L => {
      const t = gTerms().concat([leadTerm(L)], Q.filter(r => r !== L).map(accTerm));
      return { lead: L.i, leadName: L.name, terms: t, value: sum(t) };
    }));
  };

  // Tragsicherheit Typ 2, SIA 260:2013 4.4.3.4, Gl. (16): γG·Gk + γQ1·Qk1 + ψ0i·Qki (Begleiteinwirkungen ohne γQ)
  const uls = build(gTermsULS, L => term(L, GAMMA.Q, null, 1), r => term(r, 1, 0, 1));
  // Gebrauchstauglichkeit, γF = 1.0 (4.4.4.3)
  const sel = build(gTermsSLS, L => term(L, 1, null, 1), r => term(r, 1, 0, 1));  // Gl. (20) selten
  const hf = build(gTermsSLS, L => term(L, 1, 1, 1), r => term(r, 1, 2, 1));    // Gl. (21) häufig
  const qsT = gTermsSLS().concat(Q.map(r => term(r, 1, 2, 1)));                   // Gl. (22) quasi-ständig
  const qs = pick([{ lead: null, terms: qsT, value: sum(qsT) }]);

  return { rows, unit, be, h0: needSnow ? p.h0 : null, snow, G, Q, Qignored, uls, sel, hf, qs,
    qd: uls.max, qk: sel.max, qf: hf.max, qqs: qs.max, gamma: GAMMA };
}

export { GAMMA, QTYPES, SNOW, UNITS, snowPsi, snowLoad, compute };
