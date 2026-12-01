// Lastkombinationen-Tool: Oberfläche (Eingaben, Zustand in der Adresszeile, Ausgabe, Rechenweg).
// Rechenkern: src/lib/tools/lastkombinationen.js. Farbschema, "URL kopieren", Drucken und App: src/scripts/tool-page.ts.
import { QTYPES, SNOW, UNITS, compute } from '../../lib/tools/lastkombinationen.js';

(function () {
  "use strict";

  const DEFAULTS = {
    actions: [
      { name: "Eigengewicht Platte", kind: "G", value: 6.0, unit: "kN/m2", type: "", fav: false },
      { name: "Dachaufbau", kind: "G", value: 1.5, unit: "kN/m2", type: "", fav: false },
      { name: "Schnee", kind: "Q", value: 1.2, unit: "kN/m2", type: "snow", fav: false },
      { name: "Wind Druck", kind: "Q", value: 0.6, unit: "kN/m2", type: "wind", fav: false }
    ],
    h0: 800, be: 5, L: 6, show: "both",
    snow: { calc: true, alpha: 5, Ce: 1, CT: 1, Lr: "", Br: "", stop: false }
  };
  const clone = o => JSON.parse(JSON.stringify(o));

  // ---------- Zustand (in der Adresszeile) ----------
  function sanitize(s) {
    const d = clone(DEFAULTS);
    if (!s || typeof s !== "object") return d;
    const num = v => typeof v === "number" && isFinite(v);
    if (Array.isArray(s.actions) && s.actions.length >= 1 && s.actions.length <= 30) {
      const ok = s.actions.every(a => a && typeof a === "object" && (a.kind === "G" || a.kind === "Q") &&
        (num(a.value) || a.value === "") && UNITS.indexOf(a.unit) >= 0 && (a.kind === "G" || QTYPES[a.type]));
      if (ok) d.actions = s.actions.map(a => ({
        name: typeof a.name === "string" ? a.name.slice(0, 60) : "", kind: a.kind, value: a.value,
        unit: a.unit, type: a.kind === "Q" ? a.type : "", fav: !!a.fav
      }));
    }
    if (num(s.h0)) d.h0 = s.h0;
    if (s.snow && typeof s.snow === "object") {
      const n = s.snow, o = d.snow;
      if (typeof n.calc === "boolean") o.calc = n.calc;
      if (num(n.alpha)) o.alpha = n.alpha;
      if (SNOW.CE.indexOf(n.Ce) >= 0) o.Ce = n.Ce;
      if (num(n.CT)) o.CT = n.CT;
      if (n.Lr === "" || num(n.Lr)) o.Lr = n.Lr;
      if (n.Br === "" || num(n.Br)) o.Br = n.Br;
      if (typeof n.stop === "boolean") o.stop = n.stop;
    } else if (Array.isArray(s.actions)) d.snow.calc = false; // ältere Links ohne Schneerechner: Werte wie eingegeben
    if (s.be === "" || num(s.be)) d.be = s.be;
    if (num(s.L)) d.L = s.L;
    if (["both", "uls", "sls"].indexOf(s.show) >= 0) d.show = s.show;
    return d;
  }
  let state = clone(DEFAULTS);
  try {
    if (location.hash.length > 1) state = sanitize(JSON.parse(decodeURIComponent(location.hash.slice(1))));
  } catch (e) { state = clone(DEFAULTS); /* ungültiger Link: Standardwerte */ }

  function save() {
    try { history.replaceState(null, "", "#" + encodeURIComponent(JSON.stringify(state))); } catch (e) { /* z. B. in eingebetteten Vorschauen */ }
  }

  // ---------- Formatierung ----------
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clean = x => (Math.abs(x) < 1e-9 ? 0 : x);
  const f2 = x => clean(x).toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fN = x => clean(x).toLocaleString("de-CH", { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  const uHtml = u => u.replace("kN/m2", "kN/m²");
  const PSI_NAMES = ["ψ<sub>0</sub>", "ψ<sub>1</sub>", "ψ<sub>2</sub>"];

  // ---------- Liste der Einwirkungen ----------
  function typeOptions(sel) {
    return Object.keys(QTYPES).map(k => "<option value='" + k + "'" + (k === sel ? " selected" : "") + ">" + esc(QTYPES[k].name) + "</option>").join("");
  }
  function renderRows() {
    const tb = $("rows");
    tb.innerHTML = "";
    state.actions.forEach((a, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML =
        "<td class='c-name'><input class='txt' type='text' maxlength='60' aria-label='Name Zeile " + (i + 1) + "'></td>" +
        "<td class='c-art'><select aria-label='Art Zeile " + (i + 1) + "' title='G ständig, Q veränderlich'><option value='G'>G</option><option value='Q'>Q</option></select></td>" +
        "<td class='c-val'><span class='inp'><input type='number' step='any' inputmode='decimal' min='0' aria-label='Wert Zeile " + (i + 1) + "'></span></td>" +
        "<td class='c-unit'><select aria-label='Einheit Zeile " + (i + 1) + "'><option value='kN/m2'>kN/m²</option><option value='kN/m'>kN/m</option><option value='kN'>kN</option></select></td>" +
        "<td class='c-type'><select aria-label='Typ Zeile " + (i + 1) + "'></select></td>" +
        "<td><input type='checkbox' aria-label='günstig wirkend Zeile " + (i + 1) + "'></td>" +
        "<td><button class='btn btn-x' type='button' aria-label='Zeile " + (i + 1) + " entfernen' title='Entfernen'>×</button></td>";
      const [nameI, kindS, valI, unitS, typeS, favC, delB] = [
        tr.querySelector("input.txt"), tr.querySelectorAll("select")[0], tr.querySelector("input[type=number]"),
        tr.querySelectorAll("select")[1], tr.querySelectorAll("select")[2], tr.querySelector("input[type=checkbox]"), tr.querySelector("button")
      ];
      nameI.value = a.name; kindS.value = a.kind; valI.value = a.value; unitS.value = a.unit; favC.checked = a.fav;
      const syncType = () => {
        if (a.kind === "Q") { typeS.innerHTML = typeOptions(a.type); typeS.disabled = false; }
        else { typeS.innerHTML = "<option value=''>–</option>"; typeS.disabled = true; }
      };
      syncType();
      nameI.addEventListener("input", () => { a.name = nameI.value; update(); });
      kindS.addEventListener("change", () => { a.kind = kindS.value; if (a.kind === "Q" && !QTYPES[a.type]) a.type = "B"; if (a.kind === "G") a.type = ""; syncType(); update(); });
      valI.dataset.row = i;
      valI.addEventListener("input", () => { a.value = valI.value === "" ? "" : parseFloat(valI.value); update(); });
      unitS.addEventListener("change", () => { a.unit = unitS.value; update(); });
      typeS.addEventListener("change", () => { a.type = typeS.value; update(); });
      favC.addEventListener("change", () => { a.fav = favC.checked; update(); });
      delB.disabled = state.actions.length <= 1;
      delB.addEventListener("click", () => { state.actions.splice(i, 1); renderRows(); update(); });
      tb.appendChild(tr);
    });
    $("add-g").disabled = $("add-q").disabled = state.actions.length >= 30;
  }
  function addRow(kind) {
    const unit = state.actions.length ? state.actions[state.actions.length - 1].unit : "kN/m2";
    state.actions.push({ name: "", kind, value: "", unit, type: kind === "Q" ? "B" : "", fav: false });
    renderRows(); update();
    const inputs = $("rows").querySelectorAll("input.txt");
    inputs[inputs.length - 1].focus();
  }

  // ---------- Ausgabe ----------
  // Formel einer Kombination mit Zahlen, z. B. 1.35·6.00 + 1.50·0.60·1.20
  function formula(c) {
    return c.terms.map((t, k) => {
      const parts = [];
      if (t.gamma !== 1) parts.push(f2(t.gamma));
      if (t.psi !== null) parts.push(f2(t.psi));
      parts.push(f2(t.v));
      const s = parts.join("·");
      return (t.sign < 0 ? (k === 0 ? "−" : " − ") : (k === 0 ? "" : " + ")) + s;
    }).join("") || "0";
  }
  function symbolic(c, kindLabel) {
    return c.terms.map((t, k) => {
      let s;
      const nm = "<span class='c'>" + esc(t.name) + "</span>";
      // Leiteinwirkung mit Index 1, Begleiteinwirkungen mit Index i (SIA 260, Gl. 16, 20 bis 22)
      const ix = t.kind === "G" ? "" : (t.i === c.lead ? "1" : "i");
      const id = (t.kind === "G" ? "G<sub>k</sub>" : "Q<sub>k" + ix + "</sub>");
      const g = t.gamma === 1 ? "" : (t.kind === "G" ? (t.sign < 0 ? "γ<sub>G,inf</sub>·" : "γ<sub>G,sup</sub>·") : "γ<sub>Q" + ix + "</sub>·");
      s = g + (t.psi !== null ? PSI_NAMES[t.psiIdx].replace("</sub>", ix + "</sub>") + "·" : "") + id + "(" + nm + ")";
      return (t.sign < 0 ? (k === 0 ? "−" : " − ") : (k === 0 ? "" : " + ")) + s;
    }).join("");
  }
  function comboTable(res, unit) {
    const rows = res.combos.map(c =>
      "<tr" + (c.gov ? " class='gov'" : "") + "><td>" + (c.lead === null ? "–" : esc(c.leadName)) +
      (c.gov && res.combos.length > 1 ? " <span class='mark'>massgebend</span>" : "") +
      "</td><td class='f'>" + formula(c) + "</td><td class='num'>" + f2(c.value) + "</td><td class='unit'>" + uHtml(unit) + "</td></tr>").join("");
    return "<table><thead><tr><th>Leiteinwirkung</th><th>Formel</th><th style='text-align:right'>Ergebnis</th><th></th></tr></thead><tbody>" + rows + "</tbody></table>";
  }

  function beamLink(r) {
    const a = $("to-beam"), n = $("beam-note");
    const okL = typeof state.L === "number" && isFinite(state.L) && state.L > 0;
    let msg = "";
    if (r.unit !== "kN/m") msg = "Übergabe ans Balken-Tool nur für Linienlasten in kN/m (bei kN/m² eine Lasteinzugsbreite b<sub>e</sub> angeben).";
    else if (!(r.qd > 0)) msg = "Übergabe nur für eine Bemessungslast q<sub>d</sub> grösser als 0.";
    else if (!okL) msg = "Für die Übergabe eine Spannweite l grösser als 0 angeben.";
    if (msg) {
      a.setAttribute("aria-disabled", "true"); a.href = "/tools/balken/"; a.tabIndex = -1;
      n.innerHTML = msg; return;
    }
    const q = Math.round(r.qd * 1000) / 1000;
    // Format des Balken-Tools: #{"t":"einfeld","e":{a,qa,b,qb,spans:[{L,q}],loads:[]}}; E und I ergänzt es selbst
    const s = { t: "einfeld", e: { a: 0, qa: 0, b: 0, qb: 0, spans: [{ L: state.L, q }], loads: [] } };
    a.href = "/tools/balken/#" + encodeURIComponent(JSON.stringify(s));
    a.removeAttribute("aria-disabled"); a.tabIndex = 0;
    n.innerHTML = "Öffnet einen Einfeldträger mit l = " + fN(state.L) + " m und q = " + f2(q) + " kN/m auf der ganzen Länge (ohne Kragarme, ohne Punktlasten). E und I dort ergänzen.";
  }

  function render(r) {
    const u = uHtml(r.unit);
    const showU = state.show !== "sls", showS = state.show !== "uls";
    let h = "";
    if (showU) {
      const g = r.uls.combos[r.uls.gov];
      h += "<div class='big'>q<sub>d</sub> = " + f2(r.qd) + " " + u + "</div>" +
        "<p>Tragsicherheit Typ 2, " + (g.lead === null ? "nur ständige Einwirkungen" : "Leiteinwirkung: <b>" + esc(g.leadName) + "</b>") + ".</p>";
    } else {
      h += "<div class='big'>q<sub>selten</sub> = " + f2(r.qk) + " " + u + "</div><p>Gebrauchstauglichkeit, seltene Lastfälle.</p>";
    }
    if (r.qd < 0) h += "<p>Die günstig wirkenden Einwirkungen überwiegen: Die massgebende Richtung tritt nicht auf.</p>";
    if (r.Qignored.length) h += "<p>Nicht angesetzt (günstig wirkend, veränderlich): " + r.Qignored.map(x => esc(x.name)).join(", ") + ".</p>";
    $("main-result").innerHTML = h;
    const gq = r.uls.combos[r.uls.gov];
    $("quick").innerHTML = "Bemessungslast <b>q<sub>d</sub> = " + f2(r.qd) + " " + u + "</b> · " +
      (gq.lead === null ? "nur ständige Einwirkungen" : "Leiteinwirkung " + esc(gq.leadName));

    const rows = [];
    if (showU) rows.push(["q<sub>d</sub> (Tragsicherheit, Gl. 16)", r.qd]);
    if (showS) rows.push(["q<sub>selten</sub> (Gl. 20)", r.qk], ["q<sub>häufig</sub> (Gl. 21)", r.qf], ["q<sub>quasi-ständig</sub> (Gl. 22)", r.qqs]);
    $("results").innerHTML = rows.map(x => "<tr><td>" + x[0] + "</td><td class='num'>" + f2(x[1]) + "</td><td class='unit'>" + u + "</td></tr>").join("");

    $("uls-wrap").hidden = !showU;
    $("sls-wrap").hidden = !showS;
    $("uls").innerHTML = comboTable(r.uls, r.unit);
    $("sls-sel").innerHTML = comboTable(r.sel, r.unit);
    $("sls-hf").innerHTML = comboTable(r.hf, r.unit);
    $("sls-qs").innerHTML = comboTable(r.qs, r.unit);
    beamLink(r);
    renderSteps(r);
  }

  function renderSteps(r) {
    const L = [];
    const H = t => L.push("</div><h3>" + t + "</h3><div class='formula'>");
    const l = s => L.push(s + "<br>");
    const c = s => L.push("<span class='c'>" + s + "</span><br>");
    const u = uHtml(r.unit);

    H("1 Einwirkungen");
    r.rows.forEach(x => {
      let s = (x.kind === "G" ? "G" : "Q") + "<sub>k</sub> " + esc(x.name) + " = " + fN(x.valueIn) + " " + uHtml(x.unitIn);
      if (x.conv !== 1) s += " · b<sub>e</sub> " + fN(x.conv) + " m = " + f2(x.v) + " kN/m";
      if (x.auto) s += " &nbsp;<span class='c'>berechnet, siehe Schneelast</span>";
      s += x.kind === "G" ? (x.fav ? " &nbsp;<span class='c'>günstig</span>" : "") : " &nbsp;<span class='c'>" + esc(QTYPES[x.type].name) + (x.fav ? ", günstig: nicht angesetzt" : "") + "</span>";
      l(s);
    });
    if (r.rows.some(x => x.conv !== 1)) c("Flächenlast in Linienlast: q = b<sub>e</sub>·q<sub>Fläche</sub>");

    if (r.snow) {
      const S = r.snow;
      H("1a Schneelast auf dem Dach (SIA 261, 5.2)");
      l("s<sub>k</sub> = [1 + (h<sub>0</sub>/350)²]·0.4 = [1 + (" + fN(S.h0) + "/350)²]·0.4 = " + f2(S.skRaw) + " kN/m²" +
        (S.skRaw < S.sk ? " &lt; 0.90 → s<sub>k</sub> = 0.90 kN/m²" : "") + " &nbsp;<span class='c'>Gl. (10)</span>");
      if (S.src === "stop") l("μ<sub>1</sub> = 0.80 (Schneefänger oder Brüstung, 5.3.4)");
      else if (S.alpha <= 30) l("μ<sub>1</sub> = 0.80 (α = " + fN(S.alpha) + "° ≤ 30°, Figur 2)");
      else if (S.alpha < 60) l("μ<sub>1</sub> = 0.8·(60° − α)/30° = 0.8·(60 − " + fN(S.alpha) + ")/30 = " + f2(S.mu2) + " (Figur 2)");
      else l("μ<sub>1</sub> = 0 (α ≥ 60°, Figur 2 und 5.3.3)");
      if (S.src === "fig4") l("Figur 4, quasi-horizontales Dach " + fN(S.Lr) + " × " + fN(S.Br) + " m: μ<sub>1</sub> = 0.8 + 0.2·(max(L; B) − 20)/5 ≤ 1.0 = " + f2(S.mu1));
      l("q<sub>k</sub> = μ<sub>1</sub>·C<sub>e</sub>·C<sub>T</sub>·s<sub>k</sub> = " + f2(S.mu1) + "·" + f2(S.Ce) + "·" + f2(S.CT) + "·" + f2(S.sk) + " = <b>" + f2(S.qk) + " kN/m²</b> &nbsp;<span class='c'>Gl. (9), Lastmodell 1</span>");
    }
    H("2 Lastbeiwerte (SIA 260, Tabelle 1, Typ 2)");
    l("γ<sub>G,sup</sub> = " + f2(r.gamma.G_sup) + " (ungünstig) &nbsp;·&nbsp; γ<sub>G,inf</sub> = " + f2(r.gamma.G_inf) + " (günstig, 4.4.2.6) &nbsp;·&nbsp; γ<sub>Q</sub> = " + f2(r.gamma.Q));
    c("Gebrauchstauglichkeit: γ<sub>F</sub> = 1.0 (4.4.4.3)");

    if (r.Q.length || r.Qignored.length) {
      H("3 Reduktionsbeiwerte (SIA 260, Anhang A, Tabelle 2)");
      r.rows.filter(x => x.kind === "Q").forEach(x => {
        let s = esc(x.name) + ": ψ<sub>0</sub> = " + f2(x.psi[0]) + ", ψ<sub>1</sub> = " + f2(x.psi[1]) + ", ψ<sub>2</sub> = " + f2(x.psi[2]);
        if (x.type === "snow") s += " &nbsp;<span class='c'>(1 − 60/h<sub>0</sub>, 1 − 250/h<sub>0</sub>, 1 − 1000/h<sub>0</sub> mit h<sub>0</sub> = " + fN(r.h0) + " m, mindestens 0)</span>";
        l(s);
      });
    }

    H("4 Tragsicherheit, Grundkombination (4.4.3.4, Gl. 16)");
    c("E<sub>d</sub> = E&#123;γ<sub>G</sub>·G<sub>k</sub>, γ<sub>Q1</sub>·Q<sub>k1</sub>, ψ<sub>0i</sub>·Q<sub>ki</sub>&#125;: jede veränderliche Einwirkung der Reihe nach als Leiteinwirkung, Begleiteinwirkungen mit ψ<sub>0i</sub>·Q<sub>ki</sub> ohne γ<sub>Q</sub>");
    r.uls.combos.forEach(cb => {
      l((cb.lead === null ? "nur ständig" : "Leiteinwirkung " + esc(cb.leadName)) + ": " + symbolic(cb));
      l("&nbsp;&nbsp;= " + formula(cb) + " = " + f2(cb.value) + " " + u + (cb.gov ? " ← massgebend" : ""));
    });
    l("q<sub>d</sub> = max = <b>" + f2(r.qd) + " " + u + "</b>");

    H("5 Gebrauchstauglichkeit (4.4.4.4)");
    c("Seltene Lastfälle, Gl. (20): G<sub>k</sub> + Q<sub>k1</sub> + ψ<sub>0i</sub>·Q<sub>ki</sub>");
    r.sel.combos.forEach(cb => l((cb.lead === null ? "nur ständig" : esc(cb.leadName)) + ": " + formula(cb) + " = " + f2(cb.value) + " " + u + (cb.gov && r.sel.combos.length > 1 ? " ← massgebend" : "")));
    c("Häufige Lastfälle, Gl. (21): G<sub>k</sub> + ψ<sub>11</sub>·Q<sub>k1</sub> + ψ<sub>2i</sub>·Q<sub>ki</sub>");
    r.hf.combos.forEach(cb => l((cb.lead === null ? "nur ständig" : esc(cb.leadName)) + ": " + formula(cb) + " = " + f2(cb.value) + " " + u + (cb.gov && r.hf.combos.length > 1 ? " ← massgebend" : "")));
    c("Quasi-ständige Lastfälle, Gl. (22): G<sub>k</sub> + ψ<sub>2i</sub>·Q<sub>ki</sub>");
    l(formula(r.qs.combos[0]) + " = " + f2(r.qqs) + " " + u);

    $("steps").innerHTML = (L.join("") + "</div>").replace(/^<\/div>/, "");
  }

  function update() {
    save();
    const p = {
      actions: state.actions.map(a => Object.assign({}, a, { value: a.value === "" ? NaN : a.value })),
      h0: state.h0, be: state.be, L: state.L, snow: state.snow
    };
    const r = compute(p);
    syncSnowUi(r);
    const err = $("error");
    if (r.error) {
      err.textContent = r.error;
      err.hidden = false;
      $("quick").innerHTML = "q<sub>d</sub> = – (Eingaben prüfen)";
      return; // letzte gültige Ausgabe bleibt stehen
    }
    err.hidden = true;
    render(r);
  }

  // Schnee-Abschnitt nur mit Schnee-Zeile; berechnete Werte in den Schnee-Zeilen anzeigen
  function syncSnowUi(r) {
    const has = state.actions.some(a => a.kind === "Q" && a.type === "snow");
    $("snow-wrap").hidden = !has;
    document.querySelectorAll("[data-snow]").forEach(e => { e.hidden = !state.snow.calc; });
    $("rows").querySelectorAll("input[type=number]").forEach(inp => {
      const a = state.actions[+inp.dataset.row];
      const auto = !!a && state.snow.calc && a.kind === "Q" && a.type === "snow";
      const was = inp.disabled;
      inp.disabled = auto;
      inp.title = auto ? "berechnet im Abschnitt Schneelast" : "";
      if (auto && r && !r.error && r.snow) inp.value = Math.round(r.snow.qk * 1000) / 1000;
      else if (!auto && was && a) inp.value = a.value;
    });
  }

  function bindGlobal() {
    const numIn = (id, k, allowEmpty) => {
      $(id).value = state[k];
      $(id).addEventListener("input", () => { const v = $(id).value; state[k] = v === "" ? (allowEmpty ? "" : NaN) : parseFloat(v); update(); });
    };
    numIn("h0", "h0"); numIn("be", "be", true); numIn("L", "L");
    const sIn = (id, k, allowEmpty) => {
      $(id).value = state.snow[k];
      $(id).addEventListener("input", () => { const v = $(id).value; state.snow[k] = v === "" ? (allowEmpty ? "" : NaN) : parseFloat(v); update(); });
    };
    sIn("s-alpha", "alpha"); sIn("s-ct", "CT"); sIn("s-lr", "Lr", true); sIn("s-br", "Br", true);
    $("s-ce").value = String(state.snow.Ce);
    $("s-ce").addEventListener("change", () => { state.snow.Ce = parseFloat($("s-ce").value); update(); });
    $("snow-calc").checked = state.snow.calc;
    $("snow-calc").addEventListener("change", () => {
      // beim Ausschalten den zuletzt berechneten Wert als Startwert in die Schnee-Zeilen übernehmen
      if (!$("snow-calc").checked) {
        const r = compute({ actions: state.actions.map(a => Object.assign({}, a, { value: a.value === "" ? NaN : a.value })), h0: state.h0, be: state.be, snow: state.snow });
        if (!r.error && r.snow) state.actions.forEach(a => { if (a.kind === "Q" && a.type === "snow") a.value = Math.round(r.snow.qk * 1000) / 1000; });
      }
      state.snow.calc = $("snow-calc").checked;
      update();
    });
    $("s-stop").checked = state.snow.stop;
    $("s-stop").addEventListener("change", () => { state.snow.stop = $("s-stop").checked; update(); });
    $("show").value = state.show;
    $("show").addEventListener("change", () => { state.show = $("show").value; update(); });
  }

  $("add-g").addEventListener("click", () => addRow("G"));
  $("add-q").addEventListener("click", () => addRow("Q"));
  $("reset").addEventListener("click", () => {
    state = clone(DEFAULTS);
    ["h0", "be", "L"].forEach(k => { $(k).value = state[k]; });
    $("s-alpha").value = state.snow.alpha; $("s-ct").value = state.snow.CT; $("s-lr").value = state.snow.Lr; $("s-br").value = state.snow.Br;
    $("s-ce").value = String(state.snow.Ce); $("snow-calc").checked = state.snow.calc; $("s-stop").checked = state.snow.stop;
    $("show").value = state.show;
    renderRows(); update();
  });

  bindGlobal();
  renderRows();
  update();
})();

// Besucherstatistik (Umami): Übergaben ans Balken-Tool zählen, ohne die Werte (die stehen nur im # der Adresse)
document.getElementById("to-beam").addEventListener("click", function () {
  if (this.getAttribute("aria-disabled") !== "true" && window.umami) window.umami.track("Ins Balken-Tool übernommen");
});
