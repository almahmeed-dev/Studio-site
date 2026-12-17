/* Getting ready calculator page. No network, no cookies; last inputs in
 * localStorage. The arithmetic is in schedule.js. */
(function () {
  "use strict";

  var G = window.GettingReady;
  var STORE_KEY = "mubaraklab.gettingReady.v1";
  var EXAMPLE = {
    finish: "08:20",
    buffer: "5",
    steps: [["Shower", "10"], ["Get dressed", "8"], ["Breakfast", "15"], ["Brush teeth", "3"], ["Pack bag", "5"], ["Shoes and coat", "4"]]
  };

  var $ = function (id) { return document.getElementById(id); };
  var form = $("ready-form");
  var els = {
    finish: $("finish"), buffer: $("buffer"), list: $("step-list"), rowTpl: $("step-row"),
    count: $("step-count"), add: $("add-step"), status: $("form-status"),
    start: $("start-line"), detail: $("plan-detail"), table: $("plan-table"), empty: $("plan-empty")
  };

  var state = load() || exampleState();

  function localClock() {
    try {
      var cycle = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle;
      return cycle === "h23" || cycle === "h24" ? "24" : "12";
    } catch (e) {
      return "12";
    }
  }

  function exampleState() {
    return {
      finish: EXAMPLE.finish, buffer: EXAMPLE.buffer, clock: localClock(),
      steps: EXAMPLE.steps.map(function (s) { return { name: s[0], minutes: s[1] }; })
    };
  }

  function load() {
    try {
      var s = JSON.parse(window.localStorage.getItem(STORE_KEY));
      if (!s || !Array.isArray(s.steps)) return null;
      var steps = s.steps.slice(0, G.MAX_STEPS).map(function (r) {
        return { name: String((r && r.name) || "").slice(0, 80), minutes: String((r && r.minutes) || "").slice(0, 8) };
      });
      return {
        finish: String(s.finish || ""), buffer: String(s.buffer || ""),
        clock: s.clock === "24" || s.clock === "12" ? s.clock : localClock(),
        steps: steps.length ? steps : [blank()]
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

  function blank() { return { name: "", minutes: "" }; }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ---------- form ---------- */

  function syncForm() {
    els.finish.value = state.finish;
    els.buffer.value = state.buffer;
    form.querySelectorAll('input[name="clock"]').forEach(function (r) { r.checked = r.value === state.clock; });
    renderRows();
  }

  function renderRows() {
    els.list.textContent = "";
    state.steps.forEach(function (step, i) {
      var li = els.rowTpl.content.firstElementChild.cloneNode(true);
      li.dataset.row = String(i);
      li.querySelector(".gr-num").textContent = String(i + 1);
      ["name", "minutes"].forEach(function (field) {
        var input = li.querySelector('[data-field="' + field + '"]');
        input.value = step[field];
        input.setAttribute("aria-label", "Step " + (i + 1) + (field === "name" ? " name" : " minutes"));
      });
      li.querySelector('[data-action="up"]').disabled = i === 0;
      li.querySelector('[data-action="down"]').disabled = i === state.steps.length - 1;
      els.list.appendChild(li);
      nameButtons(li, i);
    });
    els.count.textContent = "(" + state.steps.length + " of " + G.MAX_STEPS + ")";
    els.add.disabled = state.steps.length >= G.MAX_STEPS;
  }

  function nameButtons(li, i) {
    var who = "step " + (i + 1) + (state.steps[i].name.trim() ? " (" + state.steps[i].name.trim() + ")" : "");
    li.querySelector('[data-action="up"]').setAttribute("aria-label", "Move " + who + " up");
    li.querySelector('[data-action="down"]').setAttribute("aria-label", "Move " + who + " down");
    li.querySelector('[data-action="remove"]').setAttribute("aria-label", "Remove " + who);
  }

  function rowAt(i) { return els.list.children[i]; }

  function setStatus(text, isError) {
    els.status.textContent = text;
    els.status.classList.toggle("is-error", !!isError);
  }

  var timer = null;
  form.addEventListener("input", function (e) {
    var f = e.target;
    if (f === els.finish) state.finish = f.value;
    else if (f === els.buffer) state.buffer = f.value;
    else if (f.name === "clock") state.clock = f.value;
    else if (f.dataset.field) {
      var li = f.closest("li"), i = Number(li.dataset.row);
      state.steps[i][f.dataset.field] = f.value;
      nameButtons(li, i);
    } else return;
    save();
    clearTimeout(timer);
    timer = setTimeout(compute, 350);
  });

  els.list.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-action]");
    if (!btn) return;
    var i = Number(btn.closest("li").dataset.row), action = btn.dataset.action;
    if (action === "remove") {
      var gone = state.steps.splice(i, 1)[0];
      if (!state.steps.length) state.steps.push(blank());
      refresh("Removed " + (gone.name.trim() || "step " + (i + 1)) + ".");
      rowAt(Math.min(i, state.steps.length - 1)).querySelector('[data-field="name"]').focus();
      return;
    }
    var to = i + (action === "up" ? -1 : 1);
    if (to < 0 || to >= state.steps.length) return;
    var moved = state.steps.splice(i, 1)[0];
    state.steps.splice(to, 0, moved);
    refresh("Moved to position " + (to + 1) + ".");
    var same = rowAt(to).querySelector('[data-action="' + action + '"]');
    (same.disabled ? rowAt(to).querySelector('[data-action="' + (action === "up" ? "down" : "up") + '"]') : same).focus();
  });

  // Redraw after a change made with a button; `said` goes in front of the result.
  function refresh(said) {
    clearTimeout(timer);
    renderRows();
    save();
    compute(said);
  }

  els.add.addEventListener("click", function () {
    if (state.steps.length >= G.MAX_STEPS) return;
    state.steps.push(blank());
    renderRows();
    save();
    rowAt(state.steps.length - 1).querySelector('[data-field="name"]').focus();
  });

  $("load-example").addEventListener("click", function () {
    var clock = state.clock;
    state = exampleState();
    state.clock = clock;
    syncForm();
    save();
    compute("Loaded the example.");
  });

  $("clear-steps").addEventListener("click", function () {
    state.steps = [blank()];
    refresh("Cleared the steps.");
    rowAt(0).querySelector('[data-field="name"]').focus();
  });

  $("print-btn").addEventListener("click", function () {
    clearTimeout(timer);
    if (compute()) window.print();
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    clearTimeout(timer);
    if (compute()) $("results-heading").focus();
    else {
      var bad = form.querySelector('[aria-invalid="true"]');
      if (bad) bad.focus();
    }
  });

  /* ---------- result ---------- */

  function message(errors) {
    var out = [], rows = [];
    errors.forEach(function (e) {
      if (e.code === "finish") out.push("Enter the time you need to be finished.");
      if (e.code === "buffer") out.push("Spare time must be whole minutes from 0 to " + G.MAX_MINUTES + ", or empty.");
      if (e.code === "empty") out.push("Add at least one step with its minutes.");
      if (e.code === "long") out.push("The steps and spare time add up to more than 24 hours.");
      if (e.code === "step") rows.push(e.row);
    });
    if (rows.length) out.push("Check step " + rows.join(", ") + ": minutes must be a whole number from 1 to " + G.MAX_MINUTES + ".");
    return out.join(" ");
  }

  function mark(input, bad) {
    if (bad) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }

  function compute(said) {
    var result = G.plan(state), plan = result.plan;
    var has = function (code) { return result.errors.some(function (e) { return e.code === code; }); };
    mark(els.finish, has("finish"));
    mark(els.buffer, has("buffer"));
    state.steps.forEach(function (s, i) {
      mark(rowAt(i).querySelector('[data-field="minutes"]'), result.errors.some(function (e) { return e.row === i + 1; }));
    });

    els.table.textContent = "";
    els.table.hidden = !plan;
    els.start.hidden = !plan;
    els.detail.hidden = !plan;
    els.empty.hidden = !!plan;
    var lead = typeof said === "string" ? said + " " : "";
    if (!plan) {
      setStatus(lead + message(result.errors), true);
      return false;
    }

    var time = function (m) { return G.formatTime(m, state.clock); };
    var startText = time(plan.start) + (plan.startsDayBefore ? ", the day before" : "");
    els.start.textContent = "Start at " + startText;
    els.detail.textContent = G.formatDuration(plan.total) + " of steps" +
      (plan.buffer ? ", then " + G.formatDuration(plan.buffer) + " spare" : "") +
      ". Finish by " + time(plan.finish) + ".";
    drawTable(plan, time);
    setStatus(lead + "Start at " + startText + ".");
    return true;
  }

  function drawTable(plan, time) {
    var head = el("thead"), hr = el("tr");
    [["Start", ""], ["Step", ""], ["Time", "num"], ["Done", "gr-tick"]].forEach(function (h) {
      var th = el("th", h[1], h[0]);
      th.scope = "col";
      hr.appendChild(th);
    });
    head.appendChild(hr);
    var body = el("tbody");
    function row(at, name, length, tick) {
      var tr = el("tr", tick ? "" : "gr-end");
      var th = el("th", "", time(at));
      th.scope = "row";
      if (G.isNextDay(at, plan.start)) th.appendChild(el("span", "gr-next", " next day"));
      tr.appendChild(th);
      tr.appendChild(el("td", "gr-name", name));
      tr.appendChild(el("td", "num", length));
      var td = el("td", "gr-tick");
      if (tick) td.appendChild(el("span", "gr-box"));
      tr.appendChild(td);
      body.appendChild(tr);
    }
    plan.steps.forEach(function (s) { row(s.start, s.name, G.formatDuration(s.minutes), true); });
    if (plan.buffer) row(plan.stepsEnd, "Spare time", G.formatDuration(plan.buffer), false);
    row(plan.finish, "Finish", "", false);
    els.table.appendChild(el("caption", "visually-hidden", "When each step starts"));
    els.table.appendChild(head);
    els.table.appendChild(body);
  }

  syncForm();
  compute();
})();
