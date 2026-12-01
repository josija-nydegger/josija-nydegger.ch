// Querschnittswerte-Tool: Oberfläche (Auswahl, Eingaben, Zustand in der Adresszeile, Zeichnung, Ergebnis, Rechenweg).
// Rechenkern: src/lib/tools/querschnittswerte.js. Farbschema, "URL kopieren", Drucken und App: src/scripts/tool-page.ts.
import { R, C, SHAPES, compute } from '../../lib/tools/querschnittswerte.js';

(function () {
  "use strict";

  const SYM = { b: "b", h: "h", D: "D", t: "t", tw: "t<sub>w</sub>", tf: "t<sub>f</sub>" };

  // Geschlossene Formeln für W_pl (Kontrolle im Rechenweg)
  const TF = "t<sub>f</sub>", TW = "t<sub>w</sub>";
  const WPL = {
    rect: p => ({ y: p.b * p.h * p.h / 4, fy: "b·h²/4", z: p.h * p.b * p.b / 4, fz: "h·b²/4" }),
    circle: p => ({ y: Math.pow(p.D, 3) / 6, fy: "D³/6", z: Math.pow(p.D, 3) / 6, fz: "D³/6" }),
    tube: p => {
      const d = p.D - 2 * p.t, v = (Math.pow(p.D, 3) - Math.pow(d, 3)) / 6;
      return { y: v, fy: "(D³ − d³)/6 mit d = D − 2t", z: v, fz: "(D³ − d³)/6" };
    },
    rhs: p => ({
      y: (p.b * p.h * p.h - (p.b - 2 * p.t) * Math.pow(p.h - 2 * p.t, 2)) / 4, fy: "[b·h² − (b−2t)·(h−2t)²]/4",
      z: (p.h * p.b * p.b - (p.h - 2 * p.t) * Math.pow(p.b - 2 * p.t, 2)) / 4, fz: "[h·b² − (h−2t)·(b−2t)²]/4"
    }),
    ibeam: p => ({
      y: p.b * p.tf * (p.h - p.tf) + p.tw * Math.pow(p.h - 2 * p.tf, 2) / 4,
      fy: "b·" + TF + "·(h−" + TF + ") + " + TW + "·(h−2" + TF + ")²/4",
      z: p.tf * p.b * p.b / 2 + (p.h - 2 * p.tf) * p.tw * p.tw / 4,
      fz: TF + "·b²/2 + (h−2" + TF + ")·" + TW + "²/4"
    })
  };

  const DEFAULT_CUSTOM = [
    { t: "r", b: 1000, h: 200, d: 0, y: 0, z: 500, hole: false },
    { t: "r", b: 300, h: 400, d: 0, y: 0, z: 200, hole: false }
  ];

  function defaults() {
    const p = {};
    for (const k in SHAPES) {
      p[k] = {};
      for (const [key, , v] of SHAPES[k].params) p[k][key] = v;
    }
    return { shape: "ibeam", p, custom: DEFAULT_CUSTOM.map(e => Object.assign({}, e)), gamma: "" };
  }

  // ---------- Zustand (in der Adresszeile) ----------
  let state = defaults();
  try {
    if (location.hash.length > 1) {
      const s = JSON.parse(decodeURIComponent(location.hash.slice(1)));
      if (s && SHAPES[s.shape]) {
        const d = defaults();
        state.shape = s.shape;
        for (const k in d.p) state.p[k] = Object.assign(d.p[k], (s.p && s.p[k]) || {});
        if (Array.isArray(s.custom) && s.custom.length) state.custom = s.custom;
        if (s.gamma !== undefined) state.gamma = s.gamma;
      }
    }
  } catch (e) { /* ungültiger Link: Standardwerte */ }

  function save() {
    try {
      history.replaceState(null, "", "#" + encodeURIComponent(JSON.stringify(state)));
    } catch (e) { /* z. B. in eingebetteten Vorschauen */ }
  }

  // ---------- Formatierung ----------
  const clean = x => (Math.abs(x) < 1e-9 ? 0 : x);
  const sig = (x, d) => clean(x).toLocaleString("de-CH", { maximumSignificantDigits: d || 4 });
  const fix = (x, d) => clean(x).toLocaleString("de-CH", { minimumFractionDigits: 0, maximumFractionDigits: d === undefined ? 1 : d });

  // ---------- Oberfläche ----------
  const $ = id => document.getElementById(id);

  function renderShapeButtons() {
    const box = $("shapes");
    box.innerHTML = "";
    for (const k in SHAPES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = SHAPES[k].name;
      btn.setAttribute("aria-pressed", String(state.shape === k));
      btn.addEventListener("click", () => { state.shape = k; renderShapeButtons(); renderParams(); update(); });
      box.appendChild(btn);
    }
  }

  function numInput(value, onInput, attrs, unit) {
    const inp = document.createElement("input");
    inp.type = "number"; inp.step = "any"; inp.inputMode = "decimal";
    inp.value = value;
    if (attrs) for (const a in attrs) inp.setAttribute(a, attrs[a]);
    inp.addEventListener("input", () => onInput(inp.value === "" ? NaN : parseFloat(inp.value)));
    if (!unit) return inp;
    // Feld mit Einheit rechts im Rahmen (wie im Balken-Tool)
    const box = document.createElement("span");
    box.className = "inp";
    const u = document.createElement("span");
    u.innerHTML = unit;
    box.appendChild(inp); box.appendChild(u);
    return box;
  }

  function renderParams() {
    const sec = $("params");
    sec.innerHTML = "";
    const grid = document.createElement("div");
    grid.className = "grid";

    if (state.shape === "custom") {
      sec.appendChild(renderCustom());
    } else {
      const sh = SHAPES[state.shape];
      for (const [key, label] of sh.params) {
        const lab = document.createElement("label");
        lab.innerHTML = label + ' <span class="sym">' + SYM[key] + "</span>";
        lab.appendChild(numInput(state.p[state.shape][key], v => { state.p[state.shape][key] = v; update(); }, { min: "0" }, "mm"));
        grid.appendChild(lab);
      }
    }

    const lg = document.createElement("label");
    lg.innerHTML = 'Wichte <span class="sym">γ</span>, optional (Stahl 78.5)';
    lg.appendChild(numInput(state.gamma, v => { state.gamma = isNaN(v) ? "" : v; update(); }, { min: "0", placeholder: "–" }, "kN/m³"));
    grid.appendChild(lg);
    sec.appendChild(grid);

    if (state.shape === "custom") {
      const n = document.createElement("p");
      n.className = "note";
      n.textContent = "y, z: Lage des Elementschwerpunkts, Bezugspunkt frei wählbar. Neue Elemente werden bündig unter dem untersten Element angehängt, mittig unter dem zuletzt eingefügten; danach lassen sich y und z frei ändern. Elemente dürfen sich nicht überlappen; Aussparungen müssen innerhalb eines Elements liegen.";
      sec.appendChild(n);
    }
  }

  function renderCustom() {
    const wrap = document.createElement("div");
    wrap.className = "custom";
    const sc = document.createElement("div");
    sc.className = "scroll";
    const tbl = document.createElement("table");
    tbl.innerHTML = "<thead><tr><th>#</th><th>Form</th><th>b bzw. D [mm]</th><th>h [mm]</th><th>y [mm]</th><th>z [mm]</th><th>Aussparung</th><th></th></tr></thead>";
    const tb = document.createElement("tbody");

    state.custom.forEach((el, i) => {
      const tr = document.createElement("tr");
      const td = c => { const x = document.createElement("td"); if (c) x.appendChild(c); tr.appendChild(x); return x; };
      td().textContent = String(i + 1);

      const sel = document.createElement("select");
      sel.innerHTML = '<option value="r">Rechteck</option><option value="c">Kreis</option>';
      sel.value = el.t;
      sel.setAttribute("aria-label", "Form Element " + (i + 1));
      sel.addEventListener("change", () => {
        el.t = sel.value;
        if (el.t === "c" && !(el.d > 0)) el.d = el.b > 0 ? el.b : 100;
        if (el.t === "r" && !(el.b > 0)) el.b = el.d > 0 ? el.d : 100;
        renderParams(); update();
      });
      td(sel);

      const sizeKey = el.t === "c" ? "d" : "b";
      td(numInput(el[sizeKey], v => { el[sizeKey] = v; update(); }, { min: "0", "aria-label": (el.t === "c" ? "D" : "b") + " Element " + (i + 1) }));
      const hIn = numInput(el.t === "c" ? "" : el.h, v => { el.h = v; update(); }, { min: "0", "aria-label": "h Element " + (i + 1) });
      if (el.t === "c") { hIn.disabled = true; hIn.placeholder = "–"; }
      td(hIn);
      td(numInput(el.y, v => { el.y = v; update(); }, { "aria-label": "y Element " + (i + 1) }));
      td(numInput(el.z, v => { el.z = v; update(); }, { "aria-label": "z Element " + (i + 1) }));

      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = !!el.hole;
      cb.setAttribute("aria-label", "Element " + (i + 1) + " ist Aussparung");
      cb.addEventListener("change", () => { el.hole = cb.checked; update(); });
      td(cb);

      const del = document.createElement("button");
      del.type = "button"; del.className = "btn btn-x"; del.textContent = "×";
      del.title = "Element entfernen";
      del.setAttribute("aria-label", "Element " + (i + 1) + " entfernen");
      del.disabled = state.custom.length <= 1;
      del.addEventListener("click", () => { state.custom.splice(i, 1); renderParams(); update(); });
      td(del);

      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    sc.appendChild(tbl);
    wrap.appendChild(sc);

    const act = document.createElement("div");
    act.className = "row-actions";
    const addR = document.createElement("button");
    addR.type = "button"; addR.className = "btn"; addR.textContent = "+ Rechteck";
    addR.addEventListener("click", () => { appendBelow("r"); renderParams(); update(); });
    const addC = document.createElement("button");
    addC.type = "button"; addC.className = "btn"; addC.textContent = "+ Kreis";
    addC.addEventListener("click", () => { appendBelow("c"); renderParams(); update(); });
    act.appendChild(addR); act.appendChild(addC);
    wrap.appendChild(act);
    return wrap;
  }

  // Neues Element bündig unter das tiefste bestehende Element setzen,
  // horizontal mittig unter dem zuletzt eingefügten Element.
  function appendBelow(t) {
    const size = 100;
    let bottom = Infinity;
    for (const c of state.custom) {
      if (c.hole) continue;
      const half = c.t === "c" ? c.d / 2 : c.h / 2;
      if (isFinite(c.z) && half > 0) bottom = Math.min(bottom, c.z - half);
    }
    const last = state.custom[state.custom.length - 1];
    const y = last && isFinite(last.y) ? last.y : 0;
    const z = isFinite(bottom) ? Math.round((bottom - size / 2) * 1000) / 1000 : 0;
    state.custom.push(t === "c"
      ? { t: "c", b: 0, h: 0, d: size, y, z, hole: false }
      : { t: "r", b: size, h: size, d: 0, y, z, hole: false });
  }

  function buildElements() {
    if (state.shape === "custom") {
      const els = [];
      for (let i = 0; i < state.custom.length; i++) {
        const c = state.custom[i], n = i + 1;
        if (!isFinite(c.y) || !isFinite(c.z)) return { error: "Element " + n + ": Lage y und z angeben." };
        if (c.t === "c") {
          if (!(c.d > 0)) return { error: "Element " + n + ": Durchmesser muss grösser als 0 sein." };
          els.push(C(c.d, c.y, c.z, c.hole ? -1 : 1, "Element " + n + (c.hole ? " (Aussparung)" : "")));
        } else {
          if (!(c.b > 0 && c.h > 0)) return { error: "Element " + n + ": b und h müssen grösser als 0 sein." };
          els.push(R(c.b, c.h, c.y, c.z, c.hole ? -1 : 1, "Element " + n + (c.hole ? " (Aussparung)" : "")));
        }
      }
      if (!els.some(e => e.s > 0)) return { error: "Mindestens ein Element darf keine Aussparung sein." };
      return { els };
    }
    const sh = SHAPES[state.shape], p = state.p[state.shape];
    for (const [key, label] of sh.params) {
      if (!(p[key] > 0)) return { error: label + " muss grösser als 0 sein." };
    }
    if (sh.check) {
      const ok = sh.check(p);
      if (ok !== true) return { error: ok };
    }
    return { els: sh.build(p) };
  }

  // ---------- Zeichnung ----------
  const SVGNS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent) {
    const n = document.createElementNS(SVGNS, tag);
    for (const a in attrs) n.setAttribute(a, attrs[a]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function draw(els, res) {
    const svg = $("figure");
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    let ymin = Infinity, ymax = -Infinity, zmin = Infinity, zmax = -Infinity;
    for (const r of res.rows) {
      ymin = Math.min(ymin, r.ymin); ymax = Math.max(ymax, r.ymax);
      zmin = Math.min(zmin, r.zmin); zmax = Math.max(zmax, r.zmax);
    }
    const W = ymax - ymin, H = zmax - zmin, L = Math.max(W, H);
    const m = 0.16 * L;
    svg.setAttribute("viewBox", [ymin - m, -(zmax + m), W + 2 * m, H + 2 * m].join(" "));
    const fs = 0.055 * L;

    const shape = (e, isHole) => {
      const common = {
        fill: isHole ? "var(--bg)" : "var(--fill)",
        stroke: isHole ? "var(--hole-stroke)" : "var(--fill-stroke)",
        "stroke-width": "1.5",
        "vector-effect": "non-scaling-stroke"
      };
      if (isHole) common["stroke-dasharray"] = "4 3";
      if (e.t === "r") el("rect", Object.assign({ x: e.y - e.b / 2, y: -(e.z + e.h / 2), width: e.b, height: e.h }, common), svg);
      else el("circle", Object.assign({ cx: e.y, cy: -e.z, r: e.d / 2 }, common), svg);
    };
    els.filter(e => e.s > 0).forEach(e => shape(e, false));
    els.filter(e => e.s < 0).forEach(e => shape(e, true));
    $("legend-hole").hidden = !els.some(e => e.s < 0);

    // Schwerachsen
    const ax = { stroke: "var(--axis)", "stroke-width": "1.2", "vector-effect": "non-scaling-stroke" };
    el("line", Object.assign({ x1: ymin - 0.7 * m, y1: -res.zs, x2: ymax + 0.7 * m, y2: -res.zs }, ax), svg);
    el("line", Object.assign({ x1: res.ys, y1: -(zmin - 0.7 * m), x2: res.ys, y2: -(zmax + 0.7 * m) }, ax), svg);
    const lab = (txt, x, y, color, anchor) => {
      const t = el("text", { x, y, fill: color, "font-size": fs, "font-style": "italic", "text-anchor": anchor || "start", "dominant-baseline": "middle", "font-family": "system-ui, sans-serif" }, svg);
      t.textContent = txt;
    };
    lab("y", ymax + 0.78 * m, -res.zs, "var(--axis)");
    lab("z", res.ys + 0.04 * L, -(zmax + 0.75 * m), "var(--axis)");

    // Hauptachse
    $("legend-principal").hidden = res.alpha === undefined;
    if (res.alpha !== undefined) {
      const c = Math.cos(res.alpha), s = Math.sin(res.alpha), len = 0.62 * L;
      el("line", {
        x1: res.ys - c * len, y1: -(res.zs - s * len), x2: res.ys + c * len, y2: -(res.zs + s * len),
        stroke: "var(--principal)", "stroke-width": "1.2", "stroke-dasharray": "6 4", "vector-effect": "non-scaling-stroke"
      }, svg);
      lab("1", res.ys + c * (len + 0.04 * L), -(res.zs + s * (len + 0.04 * L)), "var(--principal)", "middle");
    }

    // Plastische Nulllinien, nur wenn sie sichtbar von den Schwerachsen abweichen
    const pl = { stroke: "var(--muted)", "stroke-width": "1.2", "stroke-dasharray": "1.5 3", "vector-effect": "non-scaling-stroke" };
    let showPl = false;
    if (Math.abs(res.ply.t - res.zs) > 0.005 * L) {
      el("line", Object.assign({ x1: ymin - 0.7 * m, y1: -res.ply.t, x2: ymax + 0.7 * m, y2: -res.ply.t }, pl), svg);
      lab("pl", ymin - 0.72 * m, -res.ply.t, "var(--muted)", "end");
      showPl = true;
    }
    if (Math.abs(res.plz.t - res.ys) > 0.005 * L) {
      el("line", Object.assign({ x1: res.plz.t, y1: -(zmin - 0.7 * m), x2: res.plz.t, y2: -(zmax + 0.7 * m) }, pl), svg);
      lab("pl", res.plz.t, -(zmin - 0.78 * m), "var(--muted)", "middle");
      showPl = true;
    }
    $("legend-plastic").hidden = !showPl;

    // Schwerpunkt
    el("circle", { cx: res.ys, cy: -res.zs, r: 0.014 * L, fill: "var(--axis)" }, svg);
    lab("S", res.ys + 0.03 * L, -(res.zs + 0.045 * L), "var(--axis)");
  }

  // ---------- Ausgabe ----------
  function rowsHtml(list) {
    return list.map(r => "<tr><td class='sym'>" + r[0] + "</td><td class='num'>" + r[1] + "</td><td class='unit'>" + r[2] +
      "</td><td class='num'>" + (r[3] || "") + "</td><td class='unit'>" + (r[4] || "") + "</td></tr>").join("");
  }

  function renderResults(res) {
    const zo = res.zmax - res.zs, zu = res.zs - res.zmin, yl = res.ys - res.ymin, yr = res.ymax - res.ys;
    const list = [
      ["Fläche A", sig(res.A), "mm²", sig(res.A / 100), "cm²"],
      ["Schwerpunkt y<sub>s</sub>", fix(res.ys), "mm"],
      ["Schwerpunkt z<sub>s</sub>", fix(res.zs), "mm"],
      ["I<sub>y</sub>", sig(res.Iy / 1e6), "· 10⁶ mm⁴", sig(res.Iy / 1e4), "cm⁴"],
      ["I<sub>z</sub>", sig(res.Iz / 1e6), "· 10⁶ mm⁴", sig(res.Iz / 1e4), "cm⁴"]
    ];
    if (res.alpha !== undefined) {
      list.push(["I<sub>yz</sub> (Deviationsmoment)", sig(res.Iyz / 1e6), "· 10⁶ mm⁴", sig(res.Iyz / 1e4), "cm⁴"]);
      list.push(["I<sub>1</sub> (Hauptachse)", sig(res.I1 / 1e6), "· 10⁶ mm⁴", sig(res.I1 / 1e4), "cm⁴"]);
      list.push(["I<sub>2</sub> (Hauptachse)", sig(res.I2 / 1e6), "· 10⁶ mm⁴", sig(res.I2 / 1e4), "cm⁴"]);
      list.push(["Winkel α von y zu Achse 1", fix(res.alpha * 180 / Math.PI, 2), "°"]);
    }
    list.push(
      ["W<sub>el,y,oben</sub> = I<sub>y</sub> / " + fix(zo), sig(res.Iy / zo / 1e3), "· 10³ mm³", sig(res.Iy / zo / 1e3), "cm³"],
      ["W<sub>el,y,unten</sub> = I<sub>y</sub> / " + fix(zu), sig(res.Iy / zu / 1e3), "· 10³ mm³", sig(res.Iy / zu / 1e3), "cm³"],
      ["W<sub>el,z,links</sub> = I<sub>z</sub> / " + fix(yl), sig(res.Iz / yl / 1e3), "· 10³ mm³", sig(res.Iz / yl / 1e3), "cm³"],
      ["W<sub>el,z,rechts</sub> = I<sub>z</sub> / " + fix(yr), sig(res.Iz / yr / 1e3), "· 10³ mm³", sig(res.Iz / yr / 1e3), "cm³"],
      ["W<sub>pl,y</sub> (plastisch)", sig(res.ply.W / 1e3), "· 10³ mm³", sig(res.ply.W / 1e3), "cm³"],
      ["W<sub>pl,z</sub> (plastisch)", sig(res.plz.W / 1e3), "· 10³ mm³", sig(res.plz.W / 1e3), "cm³"],
      ["Formfaktor W<sub>pl,y</sub> / W<sub>el,y,min</sub>", fix(res.ply.W / (res.Iy / Math.max(zo, zu)), 3), "–"],
      ["Formfaktor W<sub>pl,z</sub> / W<sub>el,z,min</sub>", fix(res.plz.W / (res.Iz / Math.max(yl, yr)), 3), "–"],
      ["Trägheitsradius i<sub>y</sub>", fix(Math.sqrt(res.Iy / res.A)), "mm"],
      ["Trägheitsradius i<sub>z</sub>", fix(Math.sqrt(res.Iz / res.A)), "mm"]
    );
    if (state.gamma !== "" && state.gamma > 0) {
      list.push(["Eigengewicht g = A · γ", sig(res.A * 1e-6 * state.gamma, 3), "kN/m"]);
    }
    $("results").innerHTML = rowsHtml(list);
  }

  function renderSteps(res) {
    let h = "<thead><tr><th>Element</th><th>A<sub>i</sub> [mm²]</th><th>y<sub>i</sub></th><th>z<sub>i</sub></th>" +
      "<th>I<sub>y,i</sub></th><th>A<sub>i</sub>·(z<sub>i</sub>−z<sub>s</sub>)²</th>" +
      "<th>I<sub>z,i</sub></th><th>A<sub>i</sub>·(y<sub>i</sub>−y<sub>s</sub>)²</th></tr></thead><tbody>";
    for (const r of res.rows) {
      const s = r.e.s < 0 ? "−" : "";
      h += "<tr><td>" + r.e.name + "</td><td class='num'>" + s + sig(r.A, 5) + "</td><td class='num'>" + fix(r.e.y) +
        "</td><td class='num'>" + fix(r.e.z) + "</td><td class='num'>" + s + sig(r.Iy0 / 1e6) +
        "</td><td class='num'>" + s + sig(r.Adz2 / 1e6) + "</td><td class='num'>" + s + sig(r.Iz0 / 1e6) +
        "</td><td class='num'>" + s + sig(r.Ady2 / 1e6) + "</td></tr>";
    }
    let sIy0 = 0, sAdz = 0, sIz0 = 0, sAdy = 0;
    for (const r of res.rows) { sIy0 += r.e.s * r.Iy0; sAdz += r.e.s * r.Adz2; sIz0 += r.e.s * r.Iz0; sAdy += r.e.s * r.Ady2; }
    h += "<tr class='sum'><td>Summe</td><td class='num'>" + sig(res.A, 5) + "</td><td></td><td></td><td class='num'>" + sig(sIy0 / 1e6) +
      "</td><td class='num'>" + sig(sAdz / 1e6) + "</td><td class='num'>" + sig(sIz0 / 1e6) + "</td><td class='num'>" + sig(sAdy / 1e6) + "</td></tr></tbody>";
    $("steps").innerHTML = h;

    let f = "Trägheitsmomente in der Tabelle in 10⁶ mm⁴, Koordinaten in mm.<br>" +
      "y<sub>s</sub> = Σ A<sub>i</sub>·y<sub>i</sub> / Σ A<sub>i</sub> = " + sig(res.Sz, 5) + " / " + sig(res.A, 5) + " = " + fix(res.ys, 2) + " mm<br>" +
      "z<sub>s</sub> = Σ A<sub>i</sub>·z<sub>i</sub> / Σ A<sub>i</sub> = " + sig(res.Sy, 5) + " / " + sig(res.A, 5) + " = " + fix(res.zs, 2) + " mm<br>" +
      "I<sub>y</sub> = Σ [ I<sub>y,i</sub> + A<sub>i</sub>·(z<sub>i</sub>−z<sub>s</sub>)² ] = " + sig(sIy0 / 1e6) + " + " + sig(sAdz / 1e6) + " = " + sig(res.Iy / 1e6) + " · 10⁶ mm⁴<br>" +
      "I<sub>z</sub> = Σ [ I<sub>z,i</sub> + A<sub>i</sub>·(y<sub>i</sub>−y<sub>s</sub>)² ] = " + sig(sIz0 / 1e6) + " + " + sig(sAdy / 1e6) + " = " + sig(res.Iz / 1e6) + " · 10⁶ mm⁴<br>" +
      "Rechteck: I<sub>y,i</sub> = b·h³/12, I<sub>z,i</sub> = h·b³/12 &nbsp;·&nbsp; Kreis: I<sub>i</sub> = π·D⁴/64";
    if (res.alpha !== undefined) {
      f += "<br>I<sub>yz</sub> = Σ A<sub>i</sub>·(y<sub>i</sub>−y<sub>s</sub>)·(z<sub>i</sub>−z<sub>s</sub>) = " + sig(res.Iyz / 1e6) + " · 10⁶ mm⁴" +
        "<br>I<sub>1,2</sub> = (I<sub>y</sub>+I<sub>z</sub>)/2 ± √[ ((I<sub>y</sub>−I<sub>z</sub>)/2)² + I<sub>yz</sub>² ]" +
        "<br>tan 2α = −2·I<sub>yz</sub> / (I<sub>y</sub>−I<sub>z</sub>)";
    }
    $("formulas").innerHTML = f;
    renderPlasticSteps(res);
  }

  function renderPlasticSteps(res) {
    const py = res.ply, pz = res.plz;
    let h = "<thead><tr><th>Element</th>" +
      "<th>∫|z−z<sub>pl</sub>| dA<br>oberhalb</th><th>∫|z−z<sub>pl</sub>| dA<br>unterhalb</th>" +
      "<th>∫|y−y<sub>pl</sub>| dA<br>rechts</th><th>∫|y−y<sub>pl</sub>| dA<br>links</th></tr></thead><tbody>";
    py.rows.forEach((r, i) => {
      const q = pz.rows[i];
      h += "<tr><td>" + r.e.name + "</td><td class='num'>" + sig(r.up / 1e3) + "</td><td class='num'>" + sig(r.down / 1e3) +
        "</td><td class='num'>" + sig(q.up / 1e3) + "</td><td class='num'>" + sig(q.down / 1e3) + "</td></tr>";
    });
    h += "<tr class='sum'><td>Summe</td><td class='num'>" + sig(py.up / 1e3) + "</td><td class='num'>" + sig(py.down / 1e3) +
      "</td><td class='num'>" + sig(pz.up / 1e3) + "</td><td class='num'>" + sig(pz.down / 1e3) + "</td></tr></tbody>";
    $("steps-pl").innerHTML = h;

    let f = "Werte in der Tabelle in 10³ mm³.<br>" +
      "<b>Biegung um y:</b> Die plastische Nulllinie teilt die Fläche in zwei gleich grosse Hälften:<br>" +
      "A<sub>oben</sub> = A<sub>unten</sub> = A/2 = " + sig(res.A / 2, 5) + " mm² &nbsp;→&nbsp; z<sub>pl</sub> = " + fix(py.t, 2) + " mm" +
      " (elastisch z<sub>s</sub> = " + fix(res.zs, 2) + " mm)<br>" +
      "W<sub>pl,y</sub> = ∫|z − z<sub>pl</sub>| dA = S<sub>oben</sub> + S<sub>unten</sub> = " + sig(py.up / 1e3) + " + " + sig(py.down / 1e3) +
      " = " + sig(py.W / 1e3) + " · 10³ mm³<br>" +
      "<b>Biegung um z:</b> A<sub>links</sub> = A<sub>rechts</sub> = A/2 &nbsp;→&nbsp; y<sub>pl</sub> = " + fix(pz.t, 2) + " mm" +
      " (elastisch y<sub>s</sub> = " + fix(res.ys, 2) + " mm)<br>" +
      "W<sub>pl,z</sub> = ∫|y − y<sub>pl</sub>| dA = S<sub>rechts</sub> + S<sub>links</sub> = " + sig(pz.up / 1e3) + " + " + sig(pz.down / 1e3) +
      " = " + sig(pz.W / 1e3) + " · 10³ mm³<br>" +
      "S = statisches Moment einer Hälfte bezüglich der plastischen Nulllinie = Teilfläche · Abstand ihres Schwerpunkts.<br>" +
      "Rechteckteil der Breite w zwischen den Abständen a₁ und a₂ von der Nulllinie: S = w·(a₂² − a₁²)/2<br>" +
      "Kreisteil (Radius r, Mittelpunkt im Abstand u₀ unter der Nulllinie, Segment oberhalb): S = ⅔·(r² − u₀²)<sup>3/2</sup> − u₀·A<sub>Segment</sub>";
    const ctrl = WPL[state.shape];
    if (ctrl) {
      const k = ctrl(state.p[state.shape]);
      f += "<br><b>Kontrolle mit geschlossener Formel:</b><br>" +
        "W<sub>pl,y</sub> = " + k.fy + " = " + sig(k.y / 1e3) + " · 10³ mm³<br>" +
        "W<sub>pl,z</sub> = " + k.fz + " = " + sig(k.z / 1e3) + " · 10³ mm³";
    }
    $("formulas-pl").innerHTML = f;
  }

  function update() {
    save();
    const err = $("error");
    const b = buildElements();
    const res = b.error ? b : compute(b.els);
    if (res.error) {
      err.textContent = res.error;
      err.hidden = false;
      return; // letzte gültige Ausgabe bleibt stehen
    }
    err.hidden = true;
    draw(b.els, res);
    renderResults(res);
    renderSteps(res);
  }

  $("reset").addEventListener("click", () => {
    state = defaults();
    renderShapeButtons(); renderParams(); update();
  });

  renderShapeButtons();
  renderParams();
  update();
})();
