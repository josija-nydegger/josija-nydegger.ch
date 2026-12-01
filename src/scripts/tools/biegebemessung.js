// Biegebemessung-Tool: Oberfläche (Eingaben, Zustand in der Adresszeile, Zeichnung, Ergebnis, Rechenweg).
// Rechenkern: src/lib/tools/biegebemessung.js. Farbschema, "URL kopieren", Drucken und App: src/scripts/tool-page.ts.
import { CONC, STEEL, DIAS, DEFAULTS, EC2D, compute } from '../../lib/tools/biegebemessung.js';

(function () {
  "use strict";

  // ---------- Zustand (in der Adresszeile) ----------
  const clone = o => JSON.parse(JSON.stringify(o));
  let state = clone(DEFAULTS);
  try {
    if (location.hash.length > 1) {
      const s = JSON.parse(decodeURIComponent(location.hash.slice(1)));
      if (s && typeof s === "object") {
        for (const k in DEFAULTS) {
          if (!(k in s)) continue;
          const v = s[k], dv = DEFAULTS[k];
          if (k === "conc") { if (v === "free" || CONC[v]) state[k] = v; }
          else if (k === "steel") { if (v === "free" || STEEL[v]) state[k] = v; }
          else if (k === "lim") { if (["0.35", "0.50", "none"].indexOf(v) >= 0) state[k] = v; }
          else if (k === "etat") { if ([1, 0.85, 1.2].indexOf(v) >= 0) state[k] = v; }
          else if (k === "ds" || k === "ds2") { if (DIAS.indexOf(v) >= 0) state[k] = v; }
          else if (k === "n" || k === "n2") { if (v === "" || (typeof v === "number" && isFinite(v))) state[k] = v; }
          else if (typeof v === "number" && isFinite(v) && typeof dv === "number") state[k] = v;
        }
      }
    }
  } catch (e) { /* ungültiger Link: Standardwerte */ }

  function save() {
    try { history.replaceState(null, "", "#" + encodeURIComponent(JSON.stringify(state))); } catch (e) { /* z. B. in eingebetteten Vorschauen */ }
  }

  // ---------- Formatierung ----------
  const clean = x => (Math.abs(x) < 1e-9 ? 0 : x);
  const sig = (x, d) => clean(x).toLocaleString("de-CH", { maximumSignificantDigits: d || 4 });
  const fix = (x, d) => clean(x).toLocaleString("de-CH", { minimumFractionDigits: 0, maximumFractionDigits: d === undefined ? 1 : d });
  const fixed = (x, d) => clean(x).toLocaleString("de-CH", { minimumFractionDigits: d, maximumFractionDigits: d });
  const permil = x => fixed(x * 1000, 2) + " ‰";
  const $ = id => document.getElementById(id);

  // ---------- Oberfläche ----------
  const NUM = ["b", "h", "c", "dw", "Md", "fck", "fctm", "gc", "fyk", "eud", "gs", "Es", "n", "n2", "Dmax"];
  function fillSelects() {
    $("conc").innerHTML = Object.keys(CONC).map(k => "<option value='" + k + "'>" + k + "</option>").join("") + "<option value='free'>frei</option>";
    $("steel").innerHTML = Object.keys(STEEL).map(k => "<option value='" + k + "'>" + k + "</option>").join("") + "<option value='free'>frei</option>";
    const o = DIAS.map(v => "<option value='" + v + "'>Ø " + v + "</option>").join("");
    $("ds").innerHTML = o; $("ds2").innerHTML = o;
  }
  function toInputs() {
    for (const k of NUM) $(k).value = state[k];
    for (const k of ["conc", "steel", "lim", "etat", "ds", "ds2"]) $(k).value = String(state[k]);
  }
  function bind() {
    for (const k of NUM) {
      $(k).addEventListener("input", () => {
        const raw = $(k).value;
        state[k] = raw === "" ? ((k === "n" || k === "n2") ? "" : NaN) : parseFloat(raw);
        if (k === "fck" || k === "fctm") { state.conc = "free"; $("conc").value = "free"; }
        if (k === "fyk" || k === "eud") { state.steel = "free"; $("steel").value = "free"; }
        update();
      });
    }
    $("conc").addEventListener("change", () => {
      state.conc = $("conc").value;
      const c = CONC[state.conc];
      if (c) { state.fck = c[0]; state.fctm = c[1]; $("fck").value = c[0]; $("fctm").value = c[1]; }
      update();
    });
    $("steel").addEventListener("change", () => {
      state.steel = $("steel").value;
      const s = STEEL[state.steel];
      if (s) { state.fyk = s.fyk; state.eud = s.eud; $("fyk").value = s.fyk; $("eud").value = s.eud; }
      update();
    });
    for (const k of ["lim", "etat", "ds", "ds2"]) {
      $(k).addEventListener("change", () => {
        state[k] = k === "lim" ? $(k).value : parseFloat($(k).value);
        update();
      });
    }
  }

  // ---------- Zeichnung ----------
  const SVGNS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent) {
    const n = document.createElementNS(SVGNS, tag);
    for (const a in attrs) n.setAttribute(a, attrs[a]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function draw(r) {
    const svg = $("figure");
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const b = state.b, h = state.h, U = Math.max(b, h);
    const gap = 0.2 * U, We = 0.34 * U, Ws = 0.5 * U;
    const X0 = b + gap, X1 = X0 + We + gap;
    const W = X1 + Ws, fs = 0.03 * Math.max(W, h);
    const mL = 4.2 * fs, mT = 1.6 * fs, mB = 2.6 * fs, mR = 3.4 * fs;
    svg.setAttribute("viewBox", [-mL, -mT, W + mL + mR, h + mT + mB].join(" "));
    const sw = { "vector-effect": "non-scaling-stroke" };
    const text = (txt, x, y, attrs) => {
      const t = el("text", Object.assign({ x, y, "font-size": fs, fill: "var(--text)", "font-family": "system-ui, sans-serif", "dominant-baseline": "middle" }, attrs || {}), svg);
      t.innerHTML = txt; return t;
    };
    const sub = s => "<tspan font-size='" + (0.75 * fs) + "' dy='" + (0.25 * fs) + "'>" + s + "</tspan><tspan dy='" + (-0.25 * fs) + "'></tspan>";

    // Querschnitt, Bügel, Stäbe
    el("rect", Object.assign({ x: 0, y: 0, width: b, height: h, fill: "var(--fill)", stroke: "var(--fill-stroke)", "stroke-width": 1.5 }, sw), svg);
    const cw = state.c + state.dw / 2;
    if (state.dw > 0) el("rect", { x: cw, y: cw, width: b - 2 * cw, height: h - 2 * cw, rx: 2 * state.dw, fill: "none", stroke: "var(--stirrup)", "stroke-width": state.dw }, svg);
    const row = (n, ds, yc) => {
      if (n <= 0) return;
      const x0 = state.c + state.dw + ds / 2, x1 = b - x0;
      for (let i = 0; i < n; i++) {
        const xc = n === 1 ? b / 2 : x0 + (x1 - x0) * i / (n - 1);
        el("circle", { cx: xc, cy: yc, r: ds / 2, fill: "var(--steel)" }, svg);
      }
    };
    row(r.n, state.ds, r.d);
    row(r.n2, state.ds2, r.d2);

    // Bemassung
    const dim = (x1, y1, x2, y2, label, side) => {
      el("line", Object.assign({ x1, y1, x2, y2, stroke: "var(--muted)", "stroke-width": 1 }, sw), svg);
      const tk = 0.18 * fs;
      if (x1 === x2) {
        el("line", Object.assign({ x1: x1 - tk, y1, x2: x1 + tk, y2: y1, stroke: "var(--muted)", "stroke-width": 1 }, sw), svg);
        el("line", Object.assign({ x1: x1 - tk, y1: y2, x2: x1 + tk, y2, stroke: "var(--muted)", "stroke-width": 1 }, sw), svg);
        text(label, x1 - 0.3 * fs, (y1 + y2) / 2, { "text-anchor": "middle", fill: "var(--muted)", transform: "rotate(-90 " + (x1 - 0.3 * fs) + " " + ((y1 + y2) / 2) + ")", "dominant-baseline": "auto" });
      } else {
        el("line", Object.assign({ x1, y1: y1 - tk, x2: x1, y2: y1 + tk, stroke: "var(--muted)", "stroke-width": 1 }, sw), svg);
        el("line", Object.assign({ x1: x2, y1: y1 - tk, x2, y2: y1 + tk, stroke: "var(--muted)", "stroke-width": 1 }, sw), svg);
        text(label, (x1 + x2) / 2, y1 + 0.9 * fs, { "text-anchor": "middle", fill: "var(--muted)" });
      }
    };
    dim(0, h + 0.8 * fs, b, h + 0.8 * fs, "b = " + fix(b, 0));
    dim(-2.5 * fs, 0, -2.5 * fs, h, "h = " + fix(h, 0));
    dim(-0.8 * fs, 0, -0.8 * fs, r.d, "d = " + fix(r.d, 0));

    const R = r.res, x = R.x;
    // Nulllinie über alles
    el("line", Object.assign({ x1: 0, y1: x, x2: W, y2: x, stroke: "var(--axis)", "stroke-width": 1.2, "stroke-dasharray": "6 4" }, sw), svg);

    // Dehnungen
    const k = (We * 0.8) / (EC2D + Math.abs(R.epsS));
    const ax0 = X0 + EC2D * k + 0.1 * We;
    el("line", Object.assign({ x1: ax0, y1: 0, x2: ax0, y2: h, stroke: "var(--muted)", "stroke-width": 1 }, sw), svg);
    const yBot = r.d;
    el("polygon", Object.assign({ points: [ax0, 0, ax0 - EC2D * k, 0, ax0, x].join(" "), fill: "var(--fill)", stroke: "var(--fill-stroke)", "stroke-width": 1.2 }, sw), svg);
    el("polygon", Object.assign({ points: [ax0, x, ax0 + R.epsS * k, yBot, ax0, yBot].join(" "), fill: "none", stroke: "var(--tension)", "stroke-width": 1.2 }, sw), svg);
    text("ε" + sub("c2d") + " = " + permil(EC2D), ax0, -0.7 * fs, { "text-anchor": "middle" });
    text("ε" + sub("s") + " = " + permil(R.epsS), ax0 + 0.15 * fs, yBot + 0.9 * fs, { "text-anchor": "start", fill: "var(--tension)" });

    // Spannungsblock links der Achse, Kräfte rechts davon
    const sx = X1 + 0.3 * Ws, bw = 0.25 * Ws;
    el("line", Object.assign({ x1: sx, y1: 0, x2: sx, y2: h, stroke: "var(--muted)", "stroke-width": 1 }, sw), svg);
    el("rect", Object.assign({ x: sx - bw, y: 0, width: bw, height: R.a, fill: "var(--fill)", stroke: "var(--fill-stroke)", "stroke-width": 1.2 }, sw), svg);
    text("f" + sub("cd"), sx - bw / 2, -0.7 * fs, { "text-anchor": "middle" });
    const Fmax = Math.max(R.Fc, R.Fs, Math.abs(R.Fs2), 1);
    const L = F => 0.3 * Ws * Math.max(0.3, F / Fmax);
    // Pfeil von x1 nach x2 (Spitze bei x2)
    const arrow = (x1, x2, y, color) => {
      el("line", Object.assign({ x1, y1: y, x2, y2: y, stroke: color, "stroke-width": 2 }, sw), svg);
      const hd = 0.45 * fs * Math.sign(x2 - x1);
      el("polygon", { points: [x2, y, x2 - hd, y - 0.28 * fs, x2 - hd, y + 0.28 * fs].join(" "), fill: color }, svg);
    };
    arrow(sx + L(R.Fc), sx, R.a / 2, "var(--fill-stroke)");
    text("F" + sub("c") + " = " + fix(R.Fc / 1000, 0) + " kN", sx + L(R.Fc) + 0.3 * fs, R.a / 2, { "text-anchor": "start" });
    if (Math.abs(R.Fs2) > 1e-6) {
      if (R.Fs2 > 0) arrow(sx + L(R.Fs2), sx, r.d2, "var(--fill-stroke)");
      else arrow(sx, sx + L(-R.Fs2), r.d2, "var(--tension)");
    }
    arrow(sx, sx + L(R.Fs), r.d, "var(--tension)");
    text("F" + sub("s") + " = " + fix(R.Fs / 1000, 0) + " kN", sx, r.d + 1.0 * fs, { "text-anchor": "start", fill: "var(--tension)" });
    text("x = " + fix(x, 0), X0 - 0.3 * fs, x + 0.8 * fs, { "text-anchor": "end", fill: "var(--axis)" });
  }

  // ---------- Ausgabe ----------
  const LIGHT_TEXT = {
    ok: "Umlagerung der Schnittgrössen ohne Nachweis des Verformungsvermögens zulässig (4.1.4.2.5).",
    warn: "Schnittgrössen nach Elastizitätstheorie ohne Umlagerung; Umlagerung nur mit Nachweis des Verformungsvermögens.",
    bad: "Zu hoch: nach 4.1.4.2.6 möglichst vermeiden. Druckbewehrung, grösseren Querschnitt oder höhere Betonfestigkeit wählen."
  };
  function lightWhy(r, cls, xi) {
    if (cls === "warn" && xi <= r.xi35 + 1e-12) {
      if (r.ductOk === false) return "x/d wäre klein genug, aber Betonstahl der Klasse A erlaubt keine Umlagerung ohne Nachweis (4.1.4.2.5).";
      return "x/d wäre klein genug, aber für Beton über C50/60 gilt die Umlagerung ohne Nachweis nicht (4.1.4.2.5).";
    }
    return LIGHT_TEXT[cls];
  }
  const LIGHT_HEAD = { ok: "x/d in Ordnung", warn: "x/d erhöht", bad: "x/d zu hoch" };

  function renderMain(r) {
    const R = r.res;
    let h = "<div class='big'>erf. A<sub>s</sub> = " + fix(r.AsErf, 0) + " mm²";
    if (r.As2Erf > 0) h += " &nbsp;·&nbsp; erf. A<sub>s</sub>' = " + fix(r.As2Erf, 0) + " mm²";
    h += "</div>";
    h += "<p>Gewählt: unten <b>" + r.n + " Ø " + state.ds + "</b> = " + fix(r.As, 0) + " mm²" +
      ", oben " + (r.n2 > 0 ? "<b>" + r.n2 + " Ø " + state.ds2 + "</b> = " + fix(r.As2, 0) + " mm²" + (r.As2Erf > 0 ? "" : " (Montagestäbe)") : "keine") + "</p>";
    if (r.AsMin > r.des.As) h += "<p>Massgebend ist die Mindestbewehrung A<sub>s,min</sub> = " + fix(r.AsMin, 0) + " mm² (Biegung allein: " + fix(r.des.As, 0) + " mm²).</p>";

    const lights = [];
    const lt = (cls, head, why) => "<div class='light " + cls + "'><span class='dot'></span><span><b>" + head + "</b> " + why + "</span></div>";
    lights.push(lt(r.ampelRes, LIGHT_HEAD[r.ampelRes] + ": x/d = " + fixed(R.xi, 3) + ".",
      "<span class='why'>Grenzen " + fixed(r.xi35, 3) + " / " + fixed(r.xi50, 3) + ". " + lightWhy(r, r.ampelRes, R.xi) + "</span>"));
    lights.push(lt(r.okM ? "ok" : "bad", "M<sub>Rd</sub> = " + fix(R.MRd / 1e6, 1) + " kNm " + (r.okM ? "≥" : "<") + " M<sub>d</sub> = " + fix(state.Md, 1) + " kNm.",
      "<span class='why'>Ausnutzung " + fix(r.util * 100, 0) + " %." + (r.okM ? "" : " Mehr Bewehrung wählen.") + "</span>"));
    if (!r.okMin) lights.push(lt("bad", "Mindestbewehrung nicht eingehalten.", "<span class='why'>A<sub>s</sub> = " + fix(r.As, 0) + " mm² &lt; A<sub>s,min</sub> = " + fix(r.AsMin, 0) + " mm².</span>"));
    const tight = (s, sMin) => s !== null && s < sMin - 1e-9;
    if (tight(r.sClear, r.sMin)) lights.push(lt("warn", "Stäbe unten zu eng.", "<span class='why'>Lichter Abstand " + fix(r.sClear, 0) + " mm &lt; " + fix(r.sMin, 0) + " mm (5.2.3.2). Grösseren Durchmesser oder zwei Lagen wählen (zwei Lagen rechnet der Rechner nicht).</span>"));
    if (tight(r.sClear2, r.sMin2)) lights.push(lt("warn", "Stäbe oben zu eng.", "<span class='why'>Lichter Abstand " + fix(r.sClear2, 0) + " mm &lt; " + fix(r.sMin2, 0) + " mm (5.2.3.2).</span>"));
    if (!r.okEud) lights.push(lt("warn", "Stahldehnung ε<sub>s</sub> = " + permil(R.epsS) + " &gt; ε<sub>ud</sub> = " + permil(state.eud) + ".", "<span class='why'>Der Stahl erreicht seine Bruchdehnung, bevor der Beton ε<sub>c2d</sub> erreicht; M<sub>Rd</sub> ist nur eine Näherung.</span>"));
    if (R.epsS < r.eyd) lights.push(lt("warn", "Zugbewehrung fliesst nicht.", "<span class='why'>ε<sub>s</sub> = " + permil(R.epsS) + " &lt; ε<sub>yd</sub> = " + permil(r.eyd) + ": sprödes Versagen der Druckzone.</span>"));
    if (r.des.comp && state.n2 !== "" && r.As2 < r.As2Erf * (1 - 1e-9)) lights.push(lt("warn", "Druckbewehrung kleiner als erforderlich.", "<span class='why'>Gewählt " + fix(r.As2, 0) + " mm² &lt; erf. " + fix(r.As2Erf, 0) + " mm²; x/d steigt.</span>"));
    if (state.lim === "none" && r.des.xi > r.xi50) lights.push(lt("bad", "Ohne Druckbewehrung: x/d = " + fixed(r.des.xi, 3) + " in der Bemessung.", "<span class='why'>Druckbewehrung zulassen oder Querschnitt vergrössern.</span>"));
    h += "<div class='lights'>" + lights.join("") + "</div>";
    $("main-result").innerHTML = h;
  }

  function renderResults(r) {
    const D = r.des, R = r.res;
    const rows = [
      ["Statische Höhe d / d'", fix(r.d, 1) + " / " + fix(r.d2, 1), "mm"],
      ["f<sub>cd</sub> = η<sub>fc</sub>·η<sub>t</sub>·f<sub>ck</sub>/γ<sub>c</sub>", fixed(r.fcd, 2), "N/mm²"],
      ["f<sub>yd</sub> = f<sub>yk</sub>/γ<sub>s</sub>", fix(r.fyd, 1), "N/mm²"],
      ["<b>Bemessung</b>", "", ""],
      ["x (Bemessung)", fix(D.x, 1), "mm"],
      ["x/d (Bemessung)", fixed(D.xi, 3), "", r.ampelDes],
      ["Hebelarm z", fix(D.z, 1), "mm"],
      ["A<sub>s</sub> aus Biegung", fix(D.As, 0), "mm²"],
      ["A<sub>s,min</sub> (sprödes Versagen)", fix(r.AsMin, 0), "mm²"],
      ["erf. A<sub>s</sub>", fix(r.AsErf, 0), "mm²", null, true],
      ["erf. A<sub>s</sub>' (Druckbewehrung)", fix(r.As2Erf, 0), "mm²", null, r.As2Erf > 0],
      ["<b>Gewählte Bewehrung</b>", "", ""],
      ["A<sub>s</sub> = " + r.n + " Ø " + state.ds, fix(r.As, 0), "mm²"],
      ["A<sub>s</sub>' = " + r.n2 + " Ø " + state.ds2, fix(r.As2, 0), "mm²"],
      ["Bewehrungsgehalt ρ = A<sub>s</sub>/(b·d)", fixed(r.As / (state.b * r.d) * 100, 2), "%"],
      ["Lichter Abstand unten (min. " + fix(r.sMin, 0) + ")", r.sClear === null ? "–" : fix(r.sClear, 0), "mm", r.sClear === null ? null : r.sClear >= r.sMin - 1e-9 ? "ok" : "warn"],
      ["Lichter Abstand oben (min. " + fix(r.sMin2, 0) + ")", r.sClear2 === null ? "–" : fix(r.sClear2, 0), "mm", r.sClear2 === null ? null : r.sClear2 >= r.sMin2 - 1e-9 ? "ok" : "warn"],
      ["x", fix(R.x, 1), "mm"],
      ["x/d", fixed(R.xi, 3), "", r.ampelRes],
      ["ε<sub>s</sub> (Zugbewehrung)", permil(R.epsS), "", R.epsS >= r.eyd && r.okEud ? "ok" : "warn"],
      ["σ<sub>s</sub>' (Druckbewehrung)", fix(R.sigS2, 0), "N/mm²"],
      ["M<sub>Rd</sub>", fix(R.MRd / 1e6, 1), "kNm", r.okM ? "ok" : "bad", true],
      ["Ausnutzung M<sub>d</sub>/M<sub>Rd</sub>", fix(r.util * 100, 0), "%", r.okM ? "ok" : "bad"]
    ];
    const FLAG = { ok: "✓", warn: "!", bad: "✗" };
    $("results").innerHTML = rows.map(x => {
      if (x[1] === "" && x[2] === "") return "<tr><td colspan='4' style='color:var(--text);padding-top:16px'>" + x[0] + "</td></tr>";
      return "<tr" + (x[4] ? " class='key'" : "") + "><td>" + x[0] + "</td><td class='num'>" + x[1] + "</td><td class='unit'>" + x[2] +
        "</td><td class='flag " + (x[3] || "") + "'>" + (x[3] ? FLAG[x[3]] : "") + "</td></tr>";
    }).join("");
  }

  function renderSteps(r) {
    const p = state, D = r.des, R = r.res, mn = r.mn;
    const L = [];
    const H = t => L.push("</div><h3>" + t + "</h3><div class='formula'>");
    const l = s => L.push(s + "<br>");
    const c = s => L.push("<span class='c'>" + s + "</span><br>");

    H("1 Baustoffe (SIA 262, 2.4.2 und 4.2)");
    l("η<sub>fc</sub> = (40/f<sub>ck</sub>)<sup>1/3</sup> = (40/" + fix(p.fck, 1) + ")<sup>1/3</sup> = " + fixed(Math.cbrt(40 / p.fck), 3) + (Math.cbrt(40 / p.fck) > 1 ? " → 1.0 (≤ 1.0)" : ""));
    l("f<sub>cd</sub> = η<sub>fc</sub>·η<sub>t</sub>·f<sub>ck</sub>/γ<sub>c</sub> = " + fixed(r.etafc, 3) + "·" + fix(p.etat, 2) + "·" + fix(p.fck, 1) + "/" + fix(p.gc, 2) + " = " + fixed(r.fcd, 2) + " N/mm²");
    l("f<sub>yd</sub> = f<sub>yk</sub>/γ<sub>s</sub> = " + fix(p.fyk, 1) + "/" + fix(p.gs, 2) + " = " + fix(r.fyd, 1) + " N/mm²");
    l("ε<sub>yd</sub> = f<sub>yd</sub>/E<sub>s</sub> = " + fix(r.fyd, 1) + "/" + fix(p.Es, 0) + " = " + permil(r.eyd) + " &nbsp;·&nbsp; ε<sub>c2d</sub> = 3.5 ‰");

    H("2 Geometrie");
    l("d = h − c<sub>nom</sub> − Ø<sub>sw</sub> − Ø/2 = " + fix(p.h) + " − " + fix(p.c) + " − " + fix(p.dw) + " − " + fix(p.ds / 2) + " = " + fix(r.d, 1) + " mm");
    l("d' = c<sub>nom</sub> + Ø<sub>sw</sub> + Ø'/2 = " + fix(p.c) + " + " + fix(p.dw) + " + " + fix(p.ds2 / 2) + " = " + fix(r.d2, 1) + " mm");

    H("3 Grenzen der Druckzonenhöhe (4.1.4.2.5 und 4.1.4.2.6)");
    l("(x/d)<sub>1</sub> = 0.35·435/f<sub>yd</sub> = 0.35·435/" + fix(r.fyd, 1) + " = " + fixed(r.xi35, 3) + " &nbsp;<span class='c'>Umlagerung ohne Nachweis</span>");
    l("(x/d)<sub>2</sub> = 0.50·435/f<sub>yd</sub> = 0.50·435/" + fix(r.fyd, 1) + " = " + fixed(r.xi50, 3) + " &nbsp;<span class='c'>darüber möglichst vermeiden</span>");
    c("Fliessbeginn der Zugbewehrung bei x/d = ε<sub>c2d</sub>/(ε<sub>c2d</sub> + ε<sub>yd</sub>) = " + fixed(r.xiY, 3));

    H("4 Bemessung für M<sub>d</sub> = " + fix(p.Md, 1) + " kNm");
    c("Gleichgewicht: F<sub>c</sub> = 0.85·x·b·f<sub>cd</sub>, Moment um die Zugbewehrung M<sub>d</sub> = F<sub>c</sub>·(d − 0.85·x/2)");
    if (p.Md > 0) {
      l("μ = M<sub>d</sub>/(b·d²·f<sub>cd</sub>) = " + sig(r.M, 5) + "/(" + fix(p.b) + "·" + fix(r.d, 1) + "²·" + fixed(r.fcd, 2) + ") = " + fixed(D.mu, 4));
      if (D.mu <= 0.5) {
        const a0 = r.d * (1 - Math.sqrt(1 - 2 * D.mu));
        l("0.85·x = d·(1 − √(1 − 2μ)) = " + fix(r.d, 1) + "·(1 − √(1 − 2·" + fixed(D.mu, 4) + ")) = " + fix(a0, 1) + " mm");
        l("x = " + fix(a0, 1) + "/0.85 = " + fix(a0 / 0.85, 1) + " mm &nbsp;→&nbsp; x/d = " + fixed(a0 / 0.85 / r.d, 3));
      } else {
        l("1 − 2μ &lt; 0: ohne Druckbewehrung keine Lösung");
      }
    }
    if (D.comp) {
      l("x/d &gt; Grenze " + fixed(r.xiLim, 3) + " → Druckbewehrung, x = " + fixed(r.xiLim, 3) + "·d = " + fix(D.x, 1) + " mm");
      l("F<sub>c</sub> = 0.85·x·b·f<sub>cd</sub> = 0.85·" + fix(D.x, 1) + "·" + fix(p.b) + "·" + fixed(r.fcd, 2) + " = " + fix(D.Fc / 1000, 1) + " kN");
      l("z = d − 0.85·x/2 = " + fix(D.z, 1) + " mm &nbsp;→&nbsp; M<sub>c</sub> = F<sub>c</sub>·z = " + fix(D.Mc / 1e6, 1) + " kNm");
      l("ΔM = M<sub>d</sub> − M<sub>c</sub> = " + fix(p.Md, 1) + " − " + fix(D.Mc / 1e6, 1) + " = " + fix(D.dM / 1e6, 1) + " kNm");
      const e2 = EC2D * (D.x - r.d2) / D.x;
      l("ε<sub>s</sub>' = ε<sub>c2d</sub>·(x − d')/x = " + permil(e2) + " &nbsp;→&nbsp; σ<sub>s</sub>' = min(E<sub>s</sub>·ε<sub>s</sub>'; f<sub>yd</sub>) = " + fix(D.sigS2, 1) + " N/mm²");
      l("A<sub>s</sub>' = ΔM/(σ<sub>s</sub>'·(d − d')) = " + sig(D.dM, 5) + "/(" + fix(D.sigS2, 1) + "·" + fix(r.d - r.d2, 1) + ") = " + fix(D.As2, 0) + " mm²");
      l("A<sub>s</sub> = (F<sub>c</sub> + A<sub>s</sub>'·σ<sub>s</sub>')/σ<sub>s</sub> = (" + fix(D.Fc / 1000, 1) + " + " + fix(D.As2 * D.sigS2 / 1000, 1) + ")·10³/" + fix(D.sigS, 1) + " = " + fix(D.As, 0) + " mm²");
    } else if (p.Md > 0) {
      const es = EC2D * (r.d - D.x) / D.x;
      l("ε<sub>s</sub> = ε<sub>c2d</sub>·(d − x)/x = " + permil(es) + (es >= r.eyd ? " ≥ ε<sub>yd</sub> → σ<sub>s</sub> = f<sub>yd</sub>" : " &lt; ε<sub>yd</sub> → σ<sub>s</sub> = E<sub>s</sub>·ε<sub>s</sub> = " + fix(D.sigS, 1) + " N/mm²"));
      l("z = d − 0.85·x/2 = " + fix(D.z, 1) + " mm");
      l("A<sub>s</sub> = M<sub>d</sub>/(z·σ<sub>s</sub>) = " + sig(r.M, 5) + "/(" + fix(D.z, 1) + "·" + fix(D.sigS, 1) + ") = " + fix(D.As, 0) + " mm²");
    } else {
      l("M<sub>d</sub> = 0 → A<sub>s</sub> = 0");
    }

    H("5 Mindestbewehrung gegen sprödes Versagen (4.3.1.2, 4.4.1.3)");
    l("t = h/3 = " + fix(r.t * 1000, 1) + " mm = " + fixed(r.t, 3) + " m &nbsp;→&nbsp; k<sub>t</sub> = 1/(1 + 0.5·t) = " + fixed(r.kt, 3));
    l("f<sub>ctd</sub> = f<sub>ct,eff</sub> = k<sub>t</sub>·f<sub>ctm</sub> = " + fixed(r.kt, 3) + "·" + fix(p.fctm, 2) + " = " + fixed(r.fctd, 2) + " N/mm²");
    l("M<sub>cr</sub> = f<sub>ctd</sub>·b·h²/6 = " + fixed(r.fctd, 2) + "·" + fix(p.b) + "·" + fix(p.h) + "²/6 = " + fix(r.Mcr / 1e6, 1) + " kNm");
    l("A<sub>s,min</sub> aus M<sub>Rd</sub> = M<sub>cr</sub>: z = " + fix(mn.z, 1) + " mm, A<sub>s,min</sub> = M<sub>cr</sub>/(z·f<sub>yd</sub>) = " + fix(r.AsMin, 0) + " mm²");
    l("erf. A<sub>s</sub> = max(" + fix(D.As, 0) + "; " + fix(r.AsMin, 0) + ") = <b>" + fix(r.AsErf, 0) + " mm²</b>" + (r.As2Erf > 0 ? " &nbsp;·&nbsp; erf. A<sub>s</sub>' = <b>" + fix(r.As2Erf, 0) + " mm²</b>" : ""));

    H("6 Stabwahl (5.2.3.2)");
    l("A<sub>Ø" + p.ds + "</sub> = π·" + p.ds + "²/4 = " + fix(r.A1, 1) + " mm² &nbsp;→&nbsp; n = ⌈" + fix(r.AsErf, 0) + "/" + fix(r.A1, 1) + "⌉ = " + r.nAuto + (p.n === "" ? "" : " (gewählt " + r.n + ")") + " &nbsp;→&nbsp; A<sub>s</sub> = " + fix(r.As, 0) + " mm²");
    l("A<sub>s</sub>': " + (r.As2Erf > 0 ? "n' = ⌈" + fix(r.As2Erf, 0) + "/" + fix(r.A2, 1) + "⌉ = " + r.n2Auto : "nicht erforderlich, 2 Montagestäbe") + (p.n2 === "" ? "" : " (gewählt " + r.n2 + ")") + " &nbsp;→&nbsp; A<sub>s</sub>' = " + fix(r.As2, 0) + " mm²");
    if (r.sClear !== null) l("lichter Abstand unten = (b − 2·(c<sub>nom</sub> + Ø<sub>sw</sub>) − n·Ø)/(n − 1) = (" + fix(r.inner, 0) + " − " + r.n + "·" + p.ds + ")/" + (r.n - 1) + " = " + fix(r.sClear, 0) + " mm " + (r.sClear >= r.sMin - 1e-9 ? "≥" : "&lt;") + " max(Ø; D<sub>max</sub>; 20) = " + fix(r.sMin, 0) + " mm");

    H("7 Biegewiderstand der gewählten Bewehrung");
    c("x aus dem Gleichgewicht der Kräfte, Stahlspannungen aus den Dehnungen (σ = E<sub>s</sub>·ε, höchstens f<sub>yd</sub>)");
    l("0.85·x·b·f<sub>cd</sub> + A<sub>s</sub>'·σ<sub>s</sub>' = A<sub>s</sub>·σ<sub>s</sub> &nbsp;→&nbsp; x = " + fix(R.x, 1) + " mm, x/d = " + fixed(R.xi, 3));
    l("ε<sub>s</sub> = " + permil(R.epsS) + " → σ<sub>s</sub> = " + fix(R.sigS, 1) + " N/mm² &nbsp;·&nbsp; ε<sub>s</sub>' = " + permil(R.epsS2) + " → σ<sub>s</sub>' = " + fix(R.sigS2, 1) + " N/mm²");
    l("F<sub>c</sub> = " + fix(R.Fc / 1000, 1) + " kN, F<sub>s</sub>' = " + fix(R.Fs2 / 1000, 1) + " kN, F<sub>s</sub> = " + fix(R.Fs / 1000, 1) + " kN");
    l("M<sub>Rd</sub> = F<sub>c</sub>·(d − 0.85·x/2) + F<sub>s</sub>'·(d − d') = " + fix(R.Fc / 1000, 1) + "·" + fix(r.d - R.a / 2, 1) + " + " + fix(R.Fs2 / 1000, 1) + "·" + fix(r.d - r.d2, 1) + " = <b>" + fix(R.MRd / 1e6, 1) + " kNm</b>");
    l("M<sub>d</sub>/M<sub>Rd</sub> = " + fix(p.Md, 1) + "/" + fix(R.MRd / 1e6, 1) + " = " + fixed(r.util, 3) + (r.okM ? " ≤ 1.0 ✓" : " &gt; 1.0 ✗"));

    $("steps").innerHTML = (L.join("") + "</div>").replace(/^<\/div>/, "");
  }

  function update() {
    save();
    const r = compute(state);
    const err = $("error");
    if (r.error) {
      err.textContent = r.error;
      err.hidden = false;
      return; // letzte gültige Ausgabe bleibt stehen
    }
    err.hidden = true;
    $("n").placeholder = "auto (" + r.nAuto + ")";
    $("n2").placeholder = "auto (" + r.n2Auto + ")";
    renderMain(r);
    draw(r);
    renderResults(r);
    renderSteps(r);
  }

  $("reset").addEventListener("click", () => {
    state = clone(DEFAULTS);
    toInputs(); update();
  });

  fillSelects();
  toInputs();
  bind();
  update();
})();
