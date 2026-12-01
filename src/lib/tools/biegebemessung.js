// Biegebemessung-Tool: Rechenkern, reine Funktionen ohne DOM. Einheiten N, mm, N/mm²; M_d in kNm.
// Normwerte nach SIA 262:2025 (Vorlagen, in der Oberfläche überschreibbar).
// Verwendet von src/scripts/tools/biegebemessung.js, getestet in _tests/biegebemessung.test.js.
// ---------- Normwerte SIA 262:2025 (Vorlagen, jederzeit überschreibbar) ----------
// Tabelle 3: f_ck und f_ctm in N/mm²
const CONC = {
  "C12/15": [12, 1.6], "C16/20": [16, 1.9], "C20/25": [20, 2.2], "C25/30": [25, 2.6], "C30/37": [30, 2.9],
  "C35/45": [35, 3.2], "C40/50": [40, 3.5], "C45/55": [45, 3.8], "C50/60": [50, 4.1]
};
// Tabellen 5 und 9: f_yk in N/mm², ε_ud, Duktilitätsklasse
const STEEL = {
  "B500A": { fyk: 500, eud: 0.020, duct: "A" },
  "B500B": { fyk: 500, eud: 0.045, duct: "B" },
  "B500C": { fyk: 500, eud: 0.065, duct: "C" },
  "B700B": { fyk: 700, eud: 0.045, duct: "B" }
};
const DIAS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 26, 30, 34, 40];

const DEFAULTS = {
  b: 300, h: 600, c: 30, dw: 10, Md: 250,
  conc: "C30/37", fck: 30, fctm: 2.9, gc: 1.5, etat: 1,
  steel: "B500B", fyk: 500, eud: 0.045, gs: 1.15, Es: 200000,
  lim: "0.35", ds: 20, n: "", ds2: 12, n2: "", Dmax: 32
};

const EC2D = 0.0035; // ε_c2d, SIA 262 Tabelle 8
const KBLOCK = 0.85; // Höhe des Spannungsblocks 0.85·x, Figur 12

function compute(p) {
  const num = (k, min, strict) => {
    const v = p[k];
    return typeof v === "number" && isFinite(v) && (strict ? v > min : v >= min);
  };
  const names = { b: "Breite b", h: "Höhe h", fck: "f_ck", fctm: "f_ctm", gc: "γ_c", etat: "η_t", fyk: "f_yk", eud: "ε_ud", gs: "γ_s", Es: "E_s", ds: "Ø", ds2: "Ø'" };
  for (const k in names) if (!num(k, 0, true)) return { error: names[k] + " muss eine Zahl grösser als 0 sein." };
  for (const k of ["c", "dw", "Md", "Dmax"]) {
    if (!num(k, 0, false)) return { error: { c: "Die Überdeckung c_nom", dw: "Der Bügeldurchmesser Ø_sw", Md: "Das Moment M_d", Dmax: "Das Grösstkorn D_max" }[k] + " muss eine Zahl ab 0 sein." };
  }
  const intOrAuto = (v, min) => v === "" || (typeof v === "number" && Number.isInteger(v) && v >= min && v <= 200);
  if (!intOrAuto(p.n, 1)) return { error: "Anzahl Stäbe n: ganze Zahl ab 1 oder leer (auto)." };
  if (!intOrAuto(p.n2, 0)) return { error: "Anzahl Stäbe n': ganze Zahl ab 0 oder leer (auto)." };
  if (["0.35", "0.50", "none"].indexOf(p.lim) < 0) return { error: "Ungültige Grenze für die Druckbewehrung." };

  const b = p.b, h = p.h, Es = p.Es;
  const etafc = Math.min(1, Math.cbrt(40 / p.fck));
  const fcd = etafc * p.etat * p.fck / p.gc;
  const fyd = p.fyk / p.gs;
  const eyd = fyd / Es;
  const d = h - p.c - p.dw - p.ds / 2;
  const d2 = p.c + p.dw + p.ds2 / 2;
  if (!(d > 0)) return { error: "Die statische Höhe d = h − c_nom − Ø_sw − Ø/2 ist nicht positiv." };
  if (!(d2 < d)) return { error: "Die Druckbewehrung liegt nicht oberhalb der Zugbewehrung (d' ≥ d)." };
  const inner = b - 2 * (p.c + p.dw);
  if (!(inner > 0)) return { error: "Der Querschnitt ist schmaler als Überdeckung und Bügel auf beiden Seiten." };

  const xi35 = 0.35 * 435 / fyd, xi50 = 0.5 * 435 / fyd;
  const xiY = EC2D / (EC2D + eyd); // Fliessbeginn der Zugbewehrung
  const xiLim = p.lim === "0.35" ? xi35 : p.lim === "0.50" ? xi50 : null;
  const M = p.Md * 1e6;

  // Spannung einer Bewehrungslage in der Tiefe t bei Nulllinie x (Druck positiv)
  const sig = (x, t) => Math.max(-fyd, Math.min(fyd, Es * EC2D * (x - t) / x));

  // Einfach bewehrt: x aus dem Momentengleichgewicht um die Zugbewehrung
  function single(Mx) {
    if (Mx <= 0) return { mu: 0, a: 0, x: 0, z: d, Fc: 0, sigS: fyd, As: 0 };
    const mu = Mx / (b * d * d * fcd);
    if (1 - 2 * mu < 0) return { mu, fail: true };
    const a = d * (1 - Math.sqrt(1 - 2 * mu)); // Höhe des Spannungsblocks
    const x = a / KBLOCK;
    const Fc = a * b * fcd;
    const sigS = -sig(x, d);
    if (!(sigS > 0)) return { mu, fail: true };
    return { mu, a, x, z: d - a / 2, Fc, sigS, As: Fc / sigS };
  }

  // Bemessung
  const s = single(M);
  let des;
  if (xiLim !== null && (s.fail || s.x / d > xiLim)) {
    const x = xiLim * d, a = KBLOCK * x;
    const Fc = a * b * fcd, z = d - a / 2, Mc = Fc * z, dM = M - Mc;
    const sigS2 = sig(x, d2);
    if (!(sigS2 > 0)) return { error: "Die Druckbewehrung liegt nicht in der Druckzone (d' ≥ x). Querschnitt vergrössern." };
    const As2 = dM / (sigS2 * (d - d2));
    const sigS = -sig(x, d);
    des = { comp: true, mu: s.mu, x, a, Fc, z, Mc, dM, sigS2, As2, sigS, As: (Fc + As2 * sigS2) / sigS };
  } else {
    if (s.fail) return { error: "Das Moment ist für den Querschnitt ohne Druckbewehrung zu gross. Druckbewehrung zulassen oder Querschnitt vergrössern." };
    des = Object.assign({ comp: false, As2: 0 }, s);
  }
  des.xi = des.x / d;

  // Mindestbewehrung gegen sprödes Versagen (4.3.1.2, 4.4.1.3)
  const t = h / 3 / 1000;
  const kt = 1 / (1 + 0.5 * t);
  const fctd = kt * p.fctm;
  const Mcr = fctd * b * h * h / 6;
  const mn = single(Mcr);
  if (mn.fail) return { error: "Die Mindestbewehrung lässt sich für diesen Querschnitt nicht bestimmen." };
  const AsMin = mn.As;
  const AsErf = Math.max(des.As, AsMin);
  const As2Erf = des.As2;

  // Stabwahl
  const A1 = Math.PI * p.ds * p.ds / 4, A2 = Math.PI * p.ds2 * p.ds2 / 4;
  const nAuto = Math.max(2, Math.ceil(AsErf / A1 - 1e-9));
  const n2Auto = As2Erf > 0 ? Math.max(2, Math.ceil(As2Erf / A2 - 1e-9)) : 2;
  const n = p.n === "" ? nAuto : p.n;
  const n2 = p.n2 === "" ? n2Auto : p.n2;
  const As = n * A1, As2 = n2 * A2;
  const sMin = Math.max(p.ds, p.Dmax, 20), sMin2 = Math.max(p.ds2, p.Dmax, 20);
  const sClear = n > 1 ? (inner - n * p.ds) / (n - 1) : null;
  const sClear2 = n2 > 1 ? (inner - n2 * p.ds2) / (n2 - 1) : null;

  // Biegewiderstand der gewählten Bewehrung: x aus dem Gleichgewicht der Kräfte (Halbierung)
  const res = resist(As, As2);
  if (res.error) return res;
  function resist(AsP, As2P) {
    const f = x => KBLOCK * x * b * fcd + As2P * sig(x, d2) + AsP * sig(x, d);
    let lo = 1e-9 * h, hi = h / KBLOCK;
    if (f(hi) < 0) return { error: "Die Bewehrung ist so stark, dass die Druckzone über die ganze Höhe reicht. Weniger Bewehrung wählen oder Querschnitt vergrössern." };
    for (let i = 0; i < 200; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < 0) lo = mid; else hi = mid;
    }
    const x = (lo + hi) / 2, a = KBLOCK * x;
    const Fc = a * b * fcd, sS = -sig(x, d), sS2 = sig(x, d2);
    const MRd = Fc * (d - a / 2) + As2P * sS2 * (d - d2);
    return { x, a, Fc, sigS: sS, sigS2: sS2, Fs: AsP * sS, Fs2: As2P * sS2, MRd, xi: x / d,
             epsS: EC2D * (d - x) / x, epsS2: EC2D * (x - d2) / x };
  }

  // Ampel x/d (4.1.4.2.5 und 4.1.4.2.6)
  const steel = STEEL[p.steel];
  const ductOk = p.steel === "free" ? null : steel.duct !== "A";
  const ampel = xi => xi <= xi35 + 1e-12 ? (ductOk === false || p.fck > 50 ? "warn" : "ok") : xi <= xi50 + 1e-12 ? "warn" : "bad";

  return {
    etafc, fcd, fyd, eyd, d, d2, inner, xi35, xi50, xiY, xiLim, M,
    des, ampelDes: ampel(des.xi),
    t, kt, fctd, Mcr, mn, AsMin, AsErf, As2Erf,
    A1, A2, nAuto, n2Auto, n, n2, As, As2, sMin, sMin2, sClear, sClear2,
    res, ampelRes: ampel(res.xi), ductOk,
    util: M / res.MRd, okM: res.MRd >= M * (1 - 1e-9), okMin: As >= AsMin * (1 - 1e-9), okEud: res.epsS <= p.eud,
    resist
  };
}

export { CONC, STEEL, DIAS, DEFAULTS, EC2D, KBLOCK, compute };
