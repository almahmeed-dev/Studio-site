/*
 * Time arithmetic for /getting-ready-calculator/. Works back from a finish time
 * in whole minutes. No display text, no dependencies, no network. Runs in the
 * browser (window.GettingReady) and in Node (module.exports) for tests.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GettingReady = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DAY = 24 * 60;
  var MAX_STEPS = 30;
  var MAX_MINUTES = 600; // one step, or the buffer

  // "08:20" from <input type="time"> (some browsers add seconds) to minutes after midnight.
  function parseTime(text) {
    var m = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(String(text == null ? "" : text).trim());
    if (!m) return NaN;
    var h = Number(m[1]), min = Number(m[2]);
    return h < 24 && min < 60 ? h * 60 + min : NaN;
  }

  // Whole minutes only: "1.5", "-5", "5 min" and "" are not numbers here.
  function parseMinutes(text) {
    var s = String(text == null ? "" : text).trim();
    if (!/^\d{1,4}$/.test(s)) return NaN;
    var n = Number(s);
    return n <= MAX_MINUTES ? n : NaN;
  }

  // Minutes after midnight, any day, as the clock shows them.
  function formatTime(minutes, clock) {
    var t = ((minutes % DAY) + DAY) % DAY;
    var h = Math.floor(t / 60), m = t % 60;
    var mm = (m < 10 ? "0" : "") + m;
    if (clock === "24") return (h < 10 ? "0" : "") + h + ":" + mm;
    return (h % 12 || 12) + ":" + mm + (h < 12 ? " AM" : " PM");
  }

  function formatDuration(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    if (!h) return m + " min";
    return h + " h" + (m ? " " + m + " min" : "");
  }

  /*
   * input: { finish, buffer, steps: [{ name, minutes }] } as typed.
   * Rows with neither a name nor minutes are ignored. A row with a name but no
   * usable minutes is an error: leaving it out would give a start that is too late.
   * returns { errors: [{ code, row? }], plan }
   *   plan times are minutes after midnight on the finish day, so a time
   *   before midnight on the day before is negative.
   */
  function plan(input) {
    var errors = [];
    var finish = parseTime(input.finish);
    if (isNaN(finish)) errors.push({ code: "finish" });
    var blank = String(input.buffer == null ? "" : input.buffer).trim() === "";
    var buffer = blank ? 0 : parseMinutes(input.buffer);
    if (isNaN(buffer)) errors.push({ code: "buffer" });

    var rows = [], total = 0, bad = false;
    (input.steps || []).slice(0, MAX_STEPS).forEach(function (s, i) {
      var name = String(s.name || "").trim(), typed = String(s.minutes == null ? "" : s.minutes).trim();
      if (!name && !typed) return;
      var n = parseMinutes(typed);
      if (!(n >= 1)) {
        bad = true;
        errors.push({ code: "step", row: i + 1 });
        return;
      }
      rows.push({ row: i + 1, name: name || "Step " + (i + 1), minutes: n });
      total += n;
    });
    if (!rows.length && !bad) errors.push({ code: "empty" });
    if (!errors.length && total + buffer > DAY) errors.push({ code: "long" });
    if (errors.length) return { errors: errors, plan: null };

    var start = finish - buffer - total;
    var at = start;
    rows.forEach(function (r) {
      r.start = at;
      at += r.minutes;
      r.end = at;
    });
    return {
      errors: [],
      plan: { start: start, stepsEnd: at, finish: finish, total: total, buffer: buffer, steps: rows, startsDayBefore: start < 0 }
    };
  }

  // The finish day is day 0. True for a time on a later day than the start.
  function isNextDay(minutes, start) {
    return Math.floor(minutes / DAY) > Math.floor(start / DAY);
  }

  return {
    MAX_STEPS: MAX_STEPS, MAX_MINUTES: MAX_MINUTES,
    parseTime: parseTime, parseMinutes: parseMinutes, formatTime: formatTime,
    formatDuration: formatDuration, plan: plan, isNextDay: isNextDay
  };
});
