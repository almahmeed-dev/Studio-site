/* Plywood cut list page. No network, no cookies; last inputs in localStorage.
 * All display text comes from the page's #tool-strings block (tool-i18n.js),
 * so every language version shares this file. */
(function () {
  "use strict";

  var Packer = window.CutListPacker;
  var Numbers = window.CutListNumbers;
  var I18n = window.ToolI18n.fromPage(document, window.navigator);
  var t = I18n.t, count = I18n.count;
  var PAGE = I18n.strings.page; // { units, preset, example: { in, mm } }
  var LANG = document.documentElement.lang || "en";
  // Saved labels are in the page's language, so each version keeps its own.
  var STORE_KEY = "mubaraklab.plywoodCutList.v1" + (LANG === "en" ? "" : "." + LANG);
  var MAX_ROWS = 20;
  var MAX_QTY = 50;
  var SVG_NS = "http://www.w3.org/2000/svg";

  // Each page lists the sizes sold in its markets. Inch values never exceed
  // the metric sheet.
  var PRESETS = {
    "4x8": { in: { length: 96, width: 48 }, mm: { length: 2440, width: 1220 } },
    "5x5": { in: { length: 60, width: 60 }, mm: { length: 1525, width: 1525 } },
    "2440x1830": { in: { length: 96, width: 72 }, mm: { length: 2440, width: 1830 } },
    "2500x1830": { in: { length: 98.375, width: 72 }, mm: { length: 2500, width: 1830 } },
    "2750x1850": { in: { length: 108.25, width: 72.8125 }, mm: { length: 2750, width: 1850 } }
  };
  var DEFAULT_KERF = { in: 0.125, mm: 3 };
  var MIN_OFFCUT = { in: 2, mm: 50 };

  function unitName(units) { return t(units === "mm" ? "unitMm" : "unitIn"); }

  var $ = function (id) { return document.getElementById(id); };
  var form = $("cut-form");
  var els = {
    preset: $("sheet-preset"),
    length: $("sheet-length"),
    width: $("sheet-width"),
    kerf: $("kerf"),
    rotate: $("allow-rotate"),
    body: $("parts-body"),
    rowTpl: $("part-row"),
    count: $("part-count"),
    status: $("form-status"),
    add: $("add-part"),
    example: $("load-example"),
    clear: $("clear-parts"),
    print: $("print-btn"),
    oversize: $("oversize"),
    summary: $("summary"),
    sheets: $("sheets"),
    list: $("parts-list"),
    printSummary: $("print-summary")
  };

  var state = load() || defaultState();

  function defaultState() {
    var u = PAGE.units;
    return {
      units: u,
      preset: PAGE.preset,
      sheetLength: fmt(PRESETS[PAGE.preset][u].length, u),
      sheetWidth: fmt(PRESETS[PAGE.preset][u].width, u),
      kerf: fmt(DEFAULT_KERF[u], u),
      allowRotate: true,
      parts: PAGE.example[u].map(copyRow)
    };
  }

  function copyRow(r) {
    return { label: r.label, length: r.length, width: r.width, qty: r.qty };
  }

  function load() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || (s.units !== "in" && s.units !== "mm") || !Array.isArray(s.parts)) return null;
      return {
        units: s.units,
        preset: PRESETS[s.preset] || s.preset === "custom" ? s.preset : PAGE.preset,
        sheetLength: String(s.sheetLength || ""),
        sheetWidth: String(s.sheetWidth || ""),
        kerf: String(s.kerf == null ? "" : s.kerf),
        allowRotate: s.allowRotate !== false,
        parts: s.parts.slice(0, MAX_ROWS).map(function (r) {
          return {
            label: String(r.label || "").slice(0, 40),
            length: String(r.length || ""),
            width: String(r.width || ""),
            qty: String(r.qty || "")
          };
        })
      };
    } catch (e) {
      return null;
    }
  }

  function save() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      /* storage unavailable: the page still works */
    }
  }

  /* ---------- numbers ---------- */

  var parseLength = Numbers.parseLength; // the kerf: 3.175 is a real value
  var parseSize = Numbers.parseSize;     // sheets and parts

  // Plain dot decimals, for SVG attributes only.
  function attr(n) {
    return String(Number(n.toFixed(3)));
  }

  function fmt(n, units) {
    return Numbers.format(n, units, I18n.num);
  }

  function percent(n) {
    return t("percent", { n: I18n.num(n, 1) });
  }

  function fmtU(n) {
    return fmt(n, state.units) + (state.units === "mm" ? " mm" : "″");
  }

  function convert(n, from, to) {
    if (from === to) return n;
    return to === "mm" ? n * 25.4 : n / 25.4;
  }

  function roundFor(n, units) {
    return units === "mm" ? Math.round(n * 2) / 2 : Math.round(n * 16) / 16;
  }

  /* ---------- form <-> state ---------- */

  function syncForm() {
    var radios = form.querySelectorAll('input[name="units"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === state.units;
    els.preset.value = state.preset;
    els.length.value = state.sheetLength;
    els.width.value = state.sheetWidth;
    els.kerf.value = state.kerf;
    els.rotate.checked = state.allowRotate;
    var tags = document.querySelectorAll(".unit-tag");
    for (i = 0; i < tags.length; i++) tags[i].textContent = "(" + unitName(state.units) + ")";
    renderRows();
  }

  function renderRows() {
    els.body.textContent = "";
    state.parts.forEach(function (row, i) {
      var tr = els.rowTpl.content.firstElementChild.cloneNode(true);
      tr.querySelector(".cl-rownum").textContent = String(i + 1);
      ["label", "length", "width", "qty"].forEach(function (field) {
        var input = tr.querySelector('[data-field="' + field + '"]');
        var label = tr.querySelector('[data-for="' + field + '"]');
        var id = "part-" + i + "-" + field;
        input.id = id;
        input.value = row[field];
        input.dataset.row = String(i);
        label.htmlFor = id;
        label.textContent = t({ label: "fieldLabel", length: "fieldLength", width: "fieldWidth", qty: "fieldQty" }[field], { n: i + 1 });
        if (field === "label") input.placeholder = t("partN", { n: i + 1 });
        if (field === "qty") input.max = String(MAX_QTY);
      });
      var btn = tr.querySelector('[data-action="remove"]');
      btn.dataset.row = String(i);
      btn.setAttribute("aria-label", removeName(i, row.label));
      els.body.appendChild(tr);
    });
    els.count.textContent = t("rowCount", { n: state.parts.length, max: MAX_ROWS });
    els.add.disabled = state.parts.length >= MAX_ROWS;
  }

  function removeName(i, label) {
    return t(label ? "removePartNamed" : "removePart", { n: i + 1, label: label });
  }

  function blankRow() {
    return { label: "", length: "", width: "", qty: "1" };
  }

  function setStatus(text, isError) {
    els.status.textContent = text;
    els.status.classList.toggle("is-error", !!isError);
  }

  function changeUnits(next) {
    var prev = state.units;
    if (next === prev) return;
    function conv(text) {
      var n = parseSize(text, prev);
      return isFinite(n) ? fmt(roundFor(convert(n, prev, next), next), next) : text;
    }
    if (PRESETS[state.preset]) {
      state.sheetLength = fmt(PRESETS[state.preset][next].length, next);
      state.sheetWidth = fmt(PRESETS[state.preset][next].width, next);
    } else {
      state.sheetLength = conv(state.sheetLength);
      state.sheetWidth = conv(state.sheetWidth);
    }
    var k = parseLength(state.kerf, prev);
    state.kerf = Math.abs(k - DEFAULT_KERF[prev]) < 1e-9
      ? fmt(DEFAULT_KERF[next], next)
      : (isFinite(k) ? fmt(next === "mm" ? Math.round(convert(k, prev, next) * 10) / 10 : Math.round(convert(k, prev, next) * 64) / 64, next) : state.kerf);
    state.parts.forEach(function (r) {
      r.length = conv(r.length);
      r.width = conv(r.width);
    });
    state.units = next;
    syncForm();
    save();
    compute();
    setStatus(t(next === "mm" ? "switchedMm" : "switchedIn", { step: I18n.num(0.5, 1) }));
  }

  form.addEventListener("change", function (e) {
    var field = e.target;
    if (field.name === "units") {
      changeUnits(field.value);
    } else if (field === els.preset) {
      state.preset = field.value;
      if (PRESETS[field.value]) {
        state.sheetLength = fmt(PRESETS[field.value][state.units].length, state.units);
        state.sheetWidth = fmt(PRESETS[field.value][state.units].width, state.units);
        els.length.value = state.sheetLength;
        els.width.value = state.sheetWidth;
      } else {
        els.length.focus();
      }
      save();
      compute();
    } else if (field === els.rotate) {
      state.allowRotate = field.checked;
      save();
      compute();
    }
  });

  var timer = null;
  form.addEventListener("input", function (e) {
    var field = e.target;
    if (field === els.length || field === els.width) {
      state[field === els.length ? "sheetLength" : "sheetWidth"] = field.value;
      if (state.preset !== "custom") {
        state.preset = "custom";
        els.preset.value = "custom";
      }
    } else if (field === els.kerf) {
      state.kerf = field.value;
    } else if (field.dataset && field.dataset.field) {
      var row = state.parts[Number(field.dataset.row)];
      if (row) row[field.dataset.field] = field.value;
      if (field.dataset.field === "label") {
        var btn = els.body.querySelector('[data-action="remove"][data-row="' + field.dataset.row + '"]');
        if (btn) btn.setAttribute("aria-label", removeName(Number(field.dataset.row), field.value));
      }
    } else {
      return;
    }
    save();
    clearTimeout(timer);
    timer = setTimeout(compute, 350);
  });

  els.body.addEventListener("click", function (e) {
    var btn = e.target.closest('[data-action="remove"]');
    if (!btn) return;
    var i = Number(btn.dataset.row);
    var removed = state.parts[i];
    state.parts.splice(i, 1);
    if (!state.parts.length) state.parts.push(blankRow());
    renderRows();
    save();
    compute();
    var next = els.body.querySelector('[data-row="' + Math.min(i, state.parts.length - 1) + '"][data-field="label"]');
    if (next) next.focus();
    setStatus(t(removed && removed.label ? "removedPartNamed" : "removedPart", { n: i + 1, label: removed && removed.label }));
  });

  els.add.addEventListener("click", function () {
    if (state.parts.length >= MAX_ROWS) return;
    state.parts.push(blankRow());
    renderRows();
    save();
    var input = els.body.querySelector('[data-row="' + (state.parts.length - 1) + '"][data-field="label"]');
    if (input) input.focus();
  });

  els.example.addEventListener("click", function () {
    state.parts = PAGE.example[state.units].map(copyRow);
    renderRows();
    save();
    compute();
    setStatus(t("exampleLoaded"));
  });

  els.clear.addEventListener("click", function () {
    state.parts = [blankRow()];
    renderRows();
    save();
    compute();
    var input = els.body.querySelector('[data-field="label"]');
    if (input) input.focus();
    setStatus(t("cleared"));
  });

  els.print.addEventListener("click", function () {
    compute();
    window.print();
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    clearTimeout(timer);
    var ok = compute();
    if (ok) {
      var heading = $("results-heading");
      heading.setAttribute("tabindex", "-1");
      heading.focus();
    }
  });

  /* ---------- compute ---------- */

  function markInvalid(input, bad) {
    if (!input) return;
    if (bad) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }

  function compute() {
    var u = state.units;
    var errors = [];
    var unclear = "";
    function size(text) {
      if (!unclear && Numbers.isUnclear(text, u)) unclear = text.trim();
      return parseSize(text, u);
    }
    var sheet = { length: size(state.sheetLength), width: size(state.sheetWidth) };
    var kerf = String(state.kerf).trim() === "" ? 0 : parseLength(state.kerf, u);
    markInvalid(els.length, !(sheet.length > 0));
    markInvalid(els.width, !(sheet.width > 0));
    markInvalid(els.kerf, !(kerf >= 0));
    if (!(sheet.length > 0) || !(sheet.width > 0)) errors.push(t("errSheet"));
    if (!(kerf >= 0)) errors.push(t("errKerf", { example: fmt(DEFAULT_KERF[u], u) }));
    if (kerf > 0 && sheet.width > 0 && kerf >= Math.min(sheet.length, sheet.width) / 4) errors.push(t("errKerfLarge"));

    var parts = [];
    var badRows = [];
    var pieces = 0;
    state.parts.forEach(function (r, i) {
      var empty = !r.label.trim() && !r.length.trim() && !r.width.trim();
      var l = size(r.length), w = size(r.width);
      var q = Number(String(r.qty).trim() || "1");
      var lBad = !empty && !(l > 0), wBad = !empty && !(w > 0);
      var qBad = !empty && !(q >= 1 && q <= MAX_QTY && Math.floor(q) === q);
      var row = els.body.querySelectorAll("tr")[i];
      if (row) {
        markInvalid(row.querySelector('[data-field="length"]'), lBad);
        markInvalid(row.querySelector('[data-field="width"]'), wBad);
        markInvalid(row.querySelector('[data-field="qty"]'), qBad);
      }
      if (empty) return;
      if (lBad || wBad || qBad) {
        badRows.push(i + 1);
        return;
      }
      pieces += q;
      parts.push({ row: i + 1, label: r.label.trim() || t("partN", { n: i + 1 }), length: l, width: w, qty: q });
    });
    if (badRows.length) {
      errors.push(t("errParts", { rows: badRows.join(", "), max: MAX_QTY }));
    }
    if (unclear) errors.push(t("errUnclear", { text: unclear, plain: unclear.replace(/\D/g, "") }));

    if (errors.length && (!(sheet.length > 0) || !(sheet.width > 0) || !(kerf >= 0))) {
      clearResults(t("fixSheet"));
      setStatus(errors.join(" "), true);
      return false;
    }
    if (!parts.length) {
      clearResults(t("addOnePart"));
      setStatus(errors.join(" "), errors.length > 0);
      return false;
    }

    var result = Packer.pack({
      sheet: sheet,
      kerf: kerf,
      allowRotate: state.allowRotate,
      minOffcut: MIN_OFFCUT[u],
      parts: parts
    });
    renderResults(result, parts, sheet, kerf);
    if (errors.length) {
      setStatus(errors.join(" "), true);
    } else {
      var s = result.stats;
      setStatus(t(s.sheetCount ? "statusLayout" : "statusNone", {
        pieces: count("pieces", s.pieceCount), sheets: count("sheets", s.sheetCount), waste: percent(s.wastePct)
      }) + (result.oversize.length ? " " + count("statusOversize", result.oversize.length) : ""));
    }
    return true;
  }

  /* ---------- rendering ---------- */

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) for (var k in attrs) if (attrs[k] != null) node.setAttribute(k, attrs[k]);
    if (text != null) node.textContent = text;
    return node;
  }

  function svgEl(tag, attrs, text) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] != null) node.setAttribute(k, String(attrs[k]));
    if (text != null) node.textContent = text;
    return node;
  }

  function clearResults(message) {
    els.oversize.textContent = "";
    els.summary.textContent = "";
    els.sheets.textContent = "";
    els.list.textContent = "";
    els.sheets.appendChild(el("p", { "class": "cl-empty" }, message));
  }

  function sizeText(l, w) {
    return fmt(l, state.units) + " × " + fmt(w, state.units);
  }

  function stat(value, label) {
    var d = el("div", { "class": "cl-stat" });
    d.appendChild(el("strong", null, value));
    d.appendChild(el("span", null, label));
    return d;
  }

  function renderResults(result, parts, sheet, kerf) {
    var u = state.units;
    els.oversize.textContent = "";
    els.summary.textContent = "";
    els.sheets.textContent = "";
    els.list.textContent = "";

    els.printSummary.textContent = t("printSummary", {
      size: sizeText(sheet.length, sheet.width), kerf: fmt(kerf, u), unit: unitName(u),
      turn: t(state.allowRotate ? "turnOn" : "turnOff"),
      date: new Date().toLocaleDateString(LANG === "en" ? undefined : I18n.locale)
    });

    if (result.oversize.length) {
      var box = el("div", { "class": "cl-warn" });
      box.appendChild(el("p", null, t(state.allowRotate ? "notPlaced" : "notPlacedNoTurn", { size: sizeText(sheet.length, sheet.width), unit: unitName(u) })));
      var ul = el("ul");
      result.oversize.forEach(function (o) {
        var p = parts[o.partIndex];
        ul.appendChild(el("li", null, t("oversizeItem", { n: p.row, label: p.label, size: sizeText(o.length, o.width), unit: unitName(u), qty: o.qty })));
      });
      box.appendChild(ul);
      els.oversize.appendChild(box);
    }

    var st = result.stats;
    var offcutTotal = result.sheets.reduce(function (n, s) { return n + s.offcuts.length; }, 0);
    els.summary.appendChild(stat(String(st.sheetCount), count("statSheets", st.sheetCount)));
    els.summary.appendChild(stat(String(st.pieceCount), count("statPieces", st.pieceCount)));
    els.summary.appendChild(stat(st.sheetCount ? percent(st.wastePct) : "–", t("statWaste")));
    els.summary.appendChild(stat(String(offcutTotal), count("statOffcuts", offcutTotal, { min: fmt(MIN_OFFCUT[u], u), unit: unitName(u) })));

    if (!result.sheets.length) {
      els.sheets.appendChild(el("p", { "class": "cl-empty" }, t("noneFit")));
    }
    result.sheets.forEach(function (s) {
      els.sheets.appendChild(renderSheet(s, result.sheets.length, parts, sheet));
    });

    renderPartsList(result, parts);
  }

  function renderSheet(s, total, parts, sheet) {
    var u = state.units;
    var wrap = el("section", { "class": "cl-sheet", "aria-labelledby": "sheet-h-" + s.index });
    var fig = el("div", { "class": "cl-sheet-figure" });
    var h = el("h3", { id: "sheet-h-" + s.index }, t("sheetOf", { n: s.index, total: total }) + " ");
    h.appendChild(el("span", null, t("sheetUsed", { used: percent(100 - s.wastePct), pieces: count("pieces", s.placements.length) })));
    fig.appendChild(h);
    fig.appendChild(drawSheet(s, parts, sheet));

    var legend = el("ul", { "class": "cl-legend", "aria-hidden": "true" });
    var li1 = el("li");
    li1.appendChild(el("span", { "class": "cl-swatch" }));
    li1.appendChild(document.createTextNode(t("legendPart")));
    var li2 = el("li");
    li2.appendChild(el("span", { "class": "cl-swatch offcut" }));
    li2.appendChild(document.createTextNode(t("legendOffcut")));
    legend.appendChild(li1);
    legend.appendChild(li2);
    legend.appendChild(el("li", null, t("legendTurned")));
    fig.appendChild(legend);
    wrap.appendChild(fig);

    var table = el("table", { "class": "cl-table" });
    table.appendChild(el("caption", null, t("tableCaption", { n: s.index, unit: unitName(u) })));
    var thead = el("thead");
    var hr = el("tr");
    ["thPart", "thLabel", "thSize", "thLeft", "thTop", "thTurned"].forEach(function (key, i) {
      hr.appendChild(el("th", { scope: "col", "class": i >= 3 && i <= 4 ? "num" : null }, t(key)));
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tb = el("tbody");
    s.placements.forEach(function (p) {
      var part = parts[p.partIndex];
      var tr = el("tr");
      tr.appendChild(el("th", { scope: "row" }, String(part.row) + (part.qty > 1 ? "." + p.copy : "")));
      tr.appendChild(el("td", null, part.label));
      tr.appendChild(el("td", null, sizeText(part.length, part.width)));
      tr.appendChild(el("td", { "class": "num" }, fmt(p.x, u)));
      tr.appendChild(el("td", { "class": "num" }, fmt(p.y, u)));
      tr.appendChild(el("td", null, t(p.rotated ? "yes" : "no")));
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    var scroll = el("div", { "class": "cl-table-scroll" });
    scroll.appendChild(table);
    wrap.appendChild(scroll);

    var oc = el("p", { "class": "cl-hint" });
    if (s.offcuts.length) {
      oc.textContent = t("offcutList", {
        unit: unitName(u),
        list: s.offcuts.map(function (o) { return sizeText(Math.max(o.w, o.h), Math.min(o.w, o.h)); }).join("; ")
      });
    } else {
      oc.textContent = t("offcutNone", { min: fmt(MIN_OFFCUT[u], u), unit: unitName(u) });
    }
    wrap.appendChild(oc);
    return wrap;
  }

  function drawSheet(s, parts, sheet) {
    var u = state.units;
    var L = sheet.length, W = sheet.width;
    var base = Math.max(L, W) / 55;
    var pad = base * 2.2;
    var svg = svgEl("svg", {
      "class": "cl-svg",
      viewBox: [-pad, -pad, L + pad * 1.4, W + pad * 1.4].map(function (n) { return attr(n); }).join(" "),
      role: "img",
      "aria-labelledby": "sheet-t-" + s.index + " sheet-d-" + s.index
    });
    svg.appendChild(svgEl("title", { id: "sheet-t-" + s.index }, t("svgTitle", { n: s.index })));
    svg.appendChild(svgEl("desc", { id: "sheet-d-" + s.index },
      t("svgDesc", { size: sizeText(L, W), unit: unitName(u), pieces: count("pieces", s.placements.length), offcuts: count("offcuts", s.offcuts.length) })));

    var stroke = Math.max(L, W) / 900;
    svg.appendChild(svgEl("rect", { "class": "sheet", x: 0, y: 0, width: L, height: W, "stroke-width": stroke * 2 }));

    // Sheet dimensions
    svg.appendChild(svgEl("text", { "class": "dim-text", x: L / 2, y: -pad * 0.35, "text-anchor": "middle", "font-size": base * 1.1 }, fmtU(L)));
    svg.appendChild(svgEl("text", {
      "class": "dim-text", x: 0, y: 0, "text-anchor": "middle", "font-size": base * 1.1,
      transform: "translate(" + attr(-pad * 0.35) + " " + attr(W / 2) + ") rotate(-90)"
    }, fmtU(W)));

    s.offcuts.forEach(function (o) {
      svg.appendChild(svgEl("rect", {
        "class": "offcut", x: o.x, y: o.y, width: o.w, height: o.h, "stroke-width": stroke,
        "stroke-dasharray": attr(stroke * 5) + " " + attr(stroke * 3.5) // scaled, so inches and millimetres look alike
      }));
      addBoxText(svg, o, [sizeText(Math.max(o.w, o.h), Math.min(o.w, o.h))], base, "offcut-text");
    });

    s.placements.forEach(function (p) {
      var part = parts[p.partIndex];
      var g = svgEl("g");
      g.appendChild(svgEl("title", null, t(p.rotated ? "pieceTurned" : "piece", { label: part.label, size: sizeText(part.length, part.width), unit: unitName(u) })));
      g.appendChild(svgEl("rect", { "class": "part", x: p.x, y: p.y, width: p.w, height: p.h, "stroke-width": stroke }));
      var tag = String(part.row) + (part.qty > 1 ? "." + p.copy : "");
      addBoxText(g, p, [part.label + (p.rotated ? " ↻" : ""), sizeText(part.length, part.width)], base, null, tag);
      svg.appendChild(g);
    });
    return svg;
  }

  // Writes up to two lines centred in box r, shrinking or falling back to a
  // short tag when the box is too small. Tall boxes get vertical text.
  function addBoxText(parent, r, lines, base, cls, tag) {
    var vertical = r.h > r.w * 1.4;
    var along = vertical ? r.h : r.w;
    var across = vertical ? r.w : r.h;
    var longest = lines.reduce(function (m, t) { return Math.max(m, t.length); }, 1);
    var fs = Math.min(base, along * 0.9 / (longest * 0.58), across * 0.8 / (lines.length * 1.25));
    if (fs < base * 0.45) {
      lines = [lines[lines.length - 1]];
      fs = Math.min(base, along * 0.9 / (lines[0].length * 0.58), across * 0.8 / 1.25);
    }
    if (fs < base * 0.45 && tag) {
      lines = [tag];
      fs = Math.min(base, along * 0.9 / (tag.length * 0.62), across * 0.8 / 1.25);
    }
    if (fs < base * 0.3) return;
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    var text = svgEl("text", {
      x: 0, y: 0, "text-anchor": "middle", "font-size": attr(fs), "class": cls,
      transform: "translate(" + attr(cx) + " " + attr(cy) + ")" + (vertical ? " rotate(-90)" : "")
    });
    var lh = fs * 1.2;
    var start = -((lines.length - 1) * lh) / 2 + fs * 0.35;
    lines.forEach(function (t, i) {
      text.appendChild(svgEl("tspan", { x: 0, y: attr(start + i * lh), "font-weight": i === 0 && lines.length > 1 ? "600" : null }, t));
    });
    parent.appendChild(text);
  }

  function renderPartsList(result, parts) {
    var u = state.units;
    var placed = {};
    var where = {};
    result.sheets.forEach(function (s) {
      s.placements.forEach(function (p) {
        placed[p.partIndex] = (placed[p.partIndex] || 0) + 1;
        where[p.partIndex] = where[p.partIndex] || [];
        if (where[p.partIndex].indexOf(s.index) < 0) where[p.partIndex].push(s.index);
      });
    });
    var thead = el("thead");
    var hr = el("tr");
    ["thPart", "thLabel", "thLength", "thWidth", "thQty", "thPlaced", "thSheet"].forEach(function (key, i) {
      hr.appendChild(el("th", { scope: "col", "class": i >= 2 && i <= 5 ? "num" : null }, t(key, { unit: unitName(u) })));
    });
    thead.appendChild(hr);
    els.list.appendChild(thead);
    var tb = el("tbody");
    parts.forEach(function (p, i) {
      var tr = el("tr");
      tr.appendChild(el("th", { scope: "row" }, String(p.row)));
      tr.appendChild(el("td", null, p.label));
      tr.appendChild(el("td", { "class": "num" }, fmt(p.length, u)));
      tr.appendChild(el("td", { "class": "num" }, fmt(p.width, u)));
      tr.appendChild(el("td", { "class": "num" }, String(p.qty)));
      var n = placed[i] || 0;
      tr.appendChild(el("td", { "class": "num" + (n < p.qty ? " is-missing" : "") }, n < p.qty ? t("tooLarge", { n: n }) : String(n)));
      tr.appendChild(el("td", null, where[i] ? where[i].join(", ") : "–"));
      tb.appendChild(tr);
    });
    els.list.appendChild(tb);
  }

  syncForm();
  compute();
  setStatus("");
})();
