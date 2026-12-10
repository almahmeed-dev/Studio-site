/*
 * Text and number helpers shared by the free tools (/plywood-cut-list/,
 * /image-to-svg/ and their language versions). Each page carries its own words
 * in <script type="application/json" id="tool-strings">, so the tool scripts
 * hold no display text. No dependencies and no network. Runs in the browser
 * (window.ToolI18n) and in Node (module.exports) for tests.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ToolI18n = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /*
   * The locale used for decimals and dates. A page is written for a language,
   * but the decimal mark follows the country: a visitor from Mexico reads 2.5
   * and one from Argentina 2,5 on the same Spanish page. English stays as is.
   */
  function pickLocale(pageLang, browserLangs) {
    var base = String(pageLang || "en").split("-")[0].toLowerCase();
    if (base === "en") return "en-US";
    var list = browserLangs || [];
    for (var i = 0; i < list.length; i++) {
      var tag = String(list[i]);
      if (/^[a-z]{2}-/i.test(tag) && tag.split("-")[0].toLowerCase() === base) return tag;
    }
    return base === "es" ? "es-419" : pageLang;
  }

  function decimalMark(locale) {
    try {
      return /,/.test(new Intl.NumberFormat(locale).format(1.5)) ? "," : ".";
    } catch (e) {
      return ".";
    }
  }

  function create(strings, pageLang, browserLangs) {
    var locale = pickLocale(pageLang, browserLangs);
    var mark = decimalMark(locale);
    var base = String(pageLang || "en").split("-")[0].toLowerCase();

    function fill(text, vars) {
      return text.replace(/\{(\w+)\}/g, function (all, name) {
        return vars && vars[name] != null ? String(vars[name]) : all;
      });
    }

    // A missing key shows as its own name; the tests fail on any missing key.
    function t(key, vars) {
      return typeof strings[key] === "string" ? fill(strings[key], vars) : key;
    }

    // Strings with a count are { one, other }. French also uses "one" for 0.
    function count(key, n, vars) {
      var forms = strings[key];
      if (!forms || typeof forms !== "object") return key;
      var one = base === "fr" ? n < 2 : n === 1;
      var all = { n: n };
      for (var k in vars) all[k] = vars[k];
      return fill(one ? forms.one : forms.other, all);
    }

    // Up to `places` decimals, no trailing zeros, never a thousands separator.
    function num(n, places) {
      return String(Number(n.toFixed(places))).replace(".", mark);
    }

    return { t: t, count: count, num: num, locale: locale, mark: mark };
  }

  function fromPage(doc, nav) {
    var node = doc.getElementById("tool-strings");
    var strings = node ? JSON.parse(node.textContent) : {};
    var api = create(strings, doc.documentElement.lang, nav && (nav.languages || [nav.language]));
    api.strings = strings;
    return api;
  }

  return { create: create, fromPage: fromPage, pickLocale: pickLocale, decimalMark: decimalMark };
});
