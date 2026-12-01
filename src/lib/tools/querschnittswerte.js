// Querschnittswerte-Tool: Rechenkern, reine Funktionen ohne DOM. Einheiten mm.
// Standardquerschnitte als Liste von Rechtecken und Kreisen (Löcher mit s = −1), elastische und plastische Werte.
// Verwendet von src/scripts/tools/querschnittswerte.js, getestet in _tests/querschnittswerte.test.js.
// ---------- Elemente ----------
const R = (b, h, y, z, s, name) => ({ t: "r", b, h, y, z, s: s || 1, name: name || "Rechteck" });
const C = (d, y, z, s, name) => ({ t: "c", d, y, z, s: s || 1, name: name || "Kreis" });

// Koordinaten der Standardquerschnitte: Ursprung in der linken unteren Ecke.
const SHAPES = {
  rect: {
    name: "Rechteck",
    params: [["b", "Breite", 200], ["h", "Höhe", 400]],
    build: p => [R(p.b, p.h, p.b / 2, p.h / 2, 1, "Rechteck")]
  },
  circle: {
    name: "Kreis",
    params: [["D", "Durchmesser", 300]],
    build: p => [C(p.D, p.D / 2, p.D / 2, 1, "Kreis")]
  },
  tube: {
    name: "Kreisrohr",
    params: [["D", "Aussendurchmesser", 168.3], ["t", "Wanddicke", 8]],
    check: p => 2 * p.t < p.D || "Die Wanddicke muss kleiner als D/2 sein.",
    build: p => [
      C(p.D, p.D / 2, p.D / 2, 1, "Kreis aussen"),
      C(p.D - 2 * p.t, p.D / 2, p.D / 2, -1, "Kreis innen")
    ]
  },
  rhs: {
    name: "Rechteckrohr",
    params: [["b", "Breite", 200], ["h", "Höhe", 300], ["t", "Wanddicke", 10]],
    check: p => (2 * p.t < p.b && 2 * p.t < p.h) || "Die Wanddicke muss kleiner als b/2 und h/2 sein.",
    build: p => [
      R(p.b, p.h, p.b / 2, p.h / 2, 1, "Rechteck aussen"),
      R(p.b - 2 * p.t, p.h - 2 * p.t, p.b / 2, p.h / 2, -1, "Rechteck innen")
    ]
  },
  ibeam: {
    name: "I-Profil",
    params: [["b", "Flanschbreite", 200], ["h", "Höhe", 400], ["tw", "Stegdicke", 8.6], ["tf", "Flanschdicke", 13.5]],
    check: p => !(p.tw < p.b) ? "Die Stegdicke muss kleiner als die Flanschbreite sein." :
                !(2 * p.tf < p.h) ? "Die Flansche sind zusammen dicker als die Höhe." : true,
    build: p => [
      R(p.b, p.tf, p.b / 2, p.h - p.tf / 2, 1, "Flansch oben"),
      R(p.tw, p.h - 2 * p.tf, p.b / 2, p.h / 2, 1, "Steg"),
      R(p.b, p.tf, p.b / 2, p.tf / 2, 1, "Flansch unten")
    ]
  },
  tbeam: {
    name: "T-Profil",
    params: [["b", "Flanschbreite", 1000], ["h", "Höhe", 600], ["tw", "Stegbreite", 300], ["tf", "Flanschdicke", 200]],
    check: p => !(p.tw <= p.b) ? "Die Stegbreite darf nicht grösser als die Flanschbreite sein." :
                !(p.tf < p.h) ? "Die Flanschdicke muss kleiner als die Höhe sein." : true,
    build: p => [
      R(p.b, p.tf, p.b / 2, p.h - p.tf / 2, 1, "Flansch"),
      R(p.tw, p.h - p.tf, p.b / 2, (p.h - p.tf) / 2, 1, "Steg")
    ]
  },
  angle: {
    name: "Winkel (L)",
    params: [["h", "Schenkelhöhe", 100], ["b", "Schenkelbreite", 100], ["t", "Schenkeldicke", 10]],
    check: p => (p.t < p.b && p.t < p.h) || "Die Schenkeldicke muss kleiner als beide Schenkel sein.",
    build: p => [
      R(p.t, p.h, p.t / 2, p.h / 2, 1, "Schenkel senkrecht"),
      R(p.b - p.t, p.t, p.t + (p.b - p.t) / 2, p.t / 2, 1, "Schenkel waagrecht")
    ]
  },
  custom: { name: "Zusammengesetzt", params: [] }
};

// ---------- Rechnen ----------
function elementProps(e) {
  if (e.t === "r") {
    return {
      A: e.b * e.h, Iy0: e.b * Math.pow(e.h, 3) / 12, Iz0: e.h * Math.pow(e.b, 3) / 12,
      ymin: e.y - e.b / 2, ymax: e.y + e.b / 2, zmin: e.z - e.h / 2, zmax: e.z + e.h / 2
    };
  }
  const I = Math.PI * Math.pow(e.d, 4) / 64;
  return {
    A: Math.PI * e.d * e.d / 4, Iy0: I, Iz0: I,
    ymin: e.y - e.d / 2, ymax: e.y + e.d / 2, zmin: e.z - e.d / 2, zmax: e.z + e.d / 2
  };
}

function compute(els) {
  const rows = els.map(e => Object.assign({ e }, elementProps(e)));
  let A = 0, Sy = 0, Sz = 0;
  for (const r of rows) { A += r.e.s * r.A; Sz += r.e.s * r.A * r.e.y; Sy += r.e.s * r.A * r.e.z; }
  if (!(A > 0)) return { error: "Die Gesamtfläche ist nicht positiv. Sind die Aussparungen grösser als die Elemente?" };
  const ys = Sz / A, zs = Sy / A;
  let Iy = 0, Iz = 0, Iyz = 0;
  for (const r of rows) {
    const dy = r.e.y - ys, dz = r.e.z - zs, s = r.e.s;
    r.dy = dy; r.dz = dz;
    r.Ady2 = r.A * dy * dy; r.Adz2 = r.A * dz * dz;
    Iy += s * (r.Iy0 + r.Adz2);
    Iz += s * (r.Iz0 + r.Ady2);
    Iyz += s * r.A * dy * dz;
  }
  // Randfasern aus den positiven Elementen
  let ymin = Infinity, ymax = -Infinity, zmin = Infinity, zmax = -Infinity;
  for (const r of rows) {
    if (r.e.s < 0) continue;
    ymin = Math.min(ymin, r.ymin); ymax = Math.max(ymax, r.ymax);
    zmin = Math.min(zmin, r.zmin); zmax = Math.max(zmax, r.zmax);
  }
  const res = { rows, A, Sy, Sz, ys, zs, Iy, Iz, Iyz, ymin, ymax, zmin, zmax };
  if (Math.abs(Iyz) > 1e-9 * (Iy + Iz)) {
    const m = (Iy + Iz) / 2, rr = Math.hypot((Iy - Iz) / 2, Iyz);
    res.I1 = m + rr; res.I2 = m - rr;
    res.alpha = 0.5 * Math.atan2(-2 * Iyz, Iy - Iz); // Winkel von y zur Hauptachse 1, Gegenuhrzeigersinn
  }
  res.ply = plastic(els, A, "y");
  res.plz = plastic(els, A, "z");
  return res;
}

// ---------- Plastisch ----------
// Biegung um y: Koordinate z, Nulllinie waagrecht. Biegung um z: Koordinate y, Nulllinie senkrecht.
// "oben" bedeutet: Koordinate grösser als die Nulllinie (bei z-Biegung also rechts).
const segArea = (r, a) => r * r * Math.acos(a / r) - a * Math.sqrt(Math.max(r * r - a * a, 0)); // Kreisfläche oberhalb u = a
const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi);

function toParts(els, dir) {
  return els.map(e => {
    const c = dir === "y" ? e.z : e.y;
    if (e.t === "r") return { t: "r", c, len: dir === "y" ? e.h : e.b, w: dir === "y" ? e.b : e.h, s: e.s, e };
    return { t: "c", c, r: e.d / 2, s: e.s, e };
  });
}
function extent(p) { return p.t === "r" ? p.len / 2 : p.r; }

function areaAbove(p, t) {
  if (p.t === "r") return p.w * clamp(p.c + p.len / 2 - t, 0, p.len);
  return segArea(p.r, clamp(t - p.c, -p.r, p.r));
}

// ∫|u − t| dA, getrennt in den Teil oberhalb und unterhalb der Linie t
function absMoment(p, t) {
  if (p.t === "r") {
    const lo = p.c - p.len / 2, hi = p.c + p.len / 2;
    const a = Math.max(t, lo), c = Math.min(t, hi);
    const up = a < hi ? p.w * (Math.pow(hi - t, 2) - Math.pow(a - t, 2)) / 2 : 0;
    const down = c > lo ? p.w * (Math.pow(t - lo, 2) - Math.pow(t - c, 2)) / 2 : 0;
    return { up, down };
  }
  const r = p.r, u0 = t - p.c, a = clamp(u0, -r, r);
  const k = 2 / 3 * Math.pow(Math.max(r * r - a * a, 0), 1.5);
  return { up: k - u0 * segArea(r, a), down: k + u0 * segArea(r, -a) };
}

function plastic(els, A, dir) {
  const parts = toParts(els, dir);
  let lo = Infinity, hi = -Infinity;
  for (const p of parts) { lo = Math.min(lo, p.c - extent(p)); hi = Math.max(hi, p.c + extent(p)); }
  const f = t => parts.reduce((s, p) => s + p.s * areaAbove(p, t), 0) - A / 2;
  // Fläche oberhalb nimmt mit t ab: Halbierung
  for (let i = 0; i < 200 && hi - lo > 1e-10 * (Math.abs(hi) + 1); i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid; else hi = mid;
  }
  const t = (lo + hi) / 2;
  let up = 0, down = 0;
  const rows = parts.map(p => {
    const m = absMoment(p, t);
    up += p.s * m.up; down += p.s * m.down;
    return { e: p.e, up: p.s * m.up, down: p.s * m.down, Aup: p.s * areaAbove(p, t) };
  });
  return { t, up, down, W: up + down, rows };
}

export { R, C, SHAPES, elementProps, compute, plastic };
