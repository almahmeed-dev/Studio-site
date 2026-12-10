/*
 * Reading and writing sizes for the cut list. Accepts a comma or a dot as the
 * decimal mark, and inch fractions. No dependencies; runs in the browser
 * (window.CutListNumbers) and in Node for tests.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CutListNumbers = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var INCH_WORDS = /(inches|inch|in|pulgadas?|pulg\.?|polegadas?|pol\.?|"|”|″)$/;

  function clean(text) {
    return String(text == null ? "" : text).replace(/[  ]/g, " ").trim().toLowerCase();
  }

  function decimal(s) {
    s = s.replace(",", ".");
    return /^\d*\.?\d+$|^\d+\.$/.test(s) ? parseFloat(s) : NaN;
  }

  /*
   * "2.750" mm could be 2750 or 2.75. A part or sheet is never measured to a
   * thousandth of a millimetre, so the page asks instead of guessing.
   */
  function isUnclear(text, units) {
    return units === "mm" && /^[1-9]\d{0,2}[.,]\d{3}$/.test(clean(text).replace(/\s*mm$/, ""));
  }

  function parseLength(text, units) {
    var s = clean(text);
    if (!s) return NaN;
    if (units === "mm") {
      s = s.replace(/\s*mm$/, "");
      if (/^\d{1,3}( \d{3})+([.,]\d+)?$/.test(s)) s = s.replace(/ /g, "");        // 2 750
      else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, "");        // 2.750,5
      else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(s)) s = s.replace(/,/g, "");         // 2,750.5
      return decimal(s);
    }
    s = s.replace(INCH_WORDS, "").trim();
    var m = s.match(/^(\d+)(?:\s+|\s*-\s*)(\d+)\s*\/\s*(\d+)$/); // 23 1/2, 23-1/2
    if (m) return Number(m[3]) ? Number(m[1]) + Number(m[2]) / Number(m[3]) : NaN;
    m = s.match(/^(\d+)\s*\/\s*(\d+)$/); // 1/8
    if (m) return Number(m[2]) ? Number(m[1]) / Number(m[2]) : NaN;
    return decimal(s);
  }

  /* Sheet and part sizes: the same, but an unclear "2.750" is refused. */
  function parseSize(text, units) {
    return isUnclear(text, units) ? NaN : parseLength(text, units);
  }

  /* num(n, places) writes a decimal in the page's style. */
  function format(n, units, num) {
    if (!isFinite(n)) return "";
    if (units === "mm") return num(n, 1);
    var whole = Math.floor(n + 1e-9);
    var frac = n - whole;
    var sixteenths = Math.round(frac * 16);
    if (Math.abs(frac * 16 - sixteenths) < 1e-6) {
      if (sixteenths === 16) return String(whole + 1);
      if (sixteenths === 0) return String(whole);
      var top = sixteenths, den = 16;
      while (top % 2 === 0) { top /= 2; den /= 2; }
      return (whole ? whole + " " : "") + top + "/" + den;
    }
    return num(n, 3);
  }

  return { parseLength: parseLength, parseSize: parseSize, isUnclear: isUnclear, format: format };
});
