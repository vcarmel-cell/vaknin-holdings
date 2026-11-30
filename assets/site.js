/* Language switch: English (LTR, default) and Hebrew (RTL). */
(function () {
  "use strict";
  var root = document.documentElement;
  var meta = {
    he: { title: root.getAttribute("data-title-he"), desc: root.getAttribute("data-desc-he") },
    en: { title: root.getAttribute("data-title-en"), desc: root.getAttribute("data-desc-en") }
  };

  function apply(lang, announce) {
    if (lang !== "he") lang = "en";
    root.lang = lang;
    root.dir = lang === "he" ? "rtl" : "ltr";
    if (meta[lang].title) document.title = meta[lang].title;
    var d = document.querySelector('meta[name="description"]');
    if (d && meta[lang].desc) d.setAttribute("content", meta[lang].desc);
    document.querySelectorAll("[data-lang-opt]").forEach(function (el) {
      el.setAttribute("aria-current", el.getAttribute("data-lang-opt") === lang ? "true" : "false");
    });
    document.querySelectorAll(".lang-btn").forEach(function (b) {
      b.setAttribute("aria-label", lang === "he" ? "Switch to English" : "מעבר לעברית");
      b.setAttribute("lang", lang === "he" ? "en" : "he");
    });
    try { localStorage.setItem("vh-lang-v2", lang); } catch (e) {}
    var url = new URL(window.location.href);
    if (lang === "he") url.searchParams.set("lang", "he"); else url.searchParams.delete("lang");
    history.replaceState(null, "", url);
    document.querySelectorAll("a[data-keep-lang]").forEach(function (a) {
      var u = new URL(a.getAttribute("href"), window.location.href);
      if (lang === "he") u.searchParams.set("lang", "he"); else u.searchParams.delete("lang");
      a.setAttribute("href", u.pathname.split("/").pop() + u.search + u.hash);
    });
    if (announce) document.dispatchEvent(new Event("langchange"));
  }

  var q = new URLSearchParams(window.location.search).get("lang");
  var stored = null; try { stored = localStorage.getItem("vh-lang-v2"); } catch (e) {}
  apply(q || stored || "en", false);

  document.querySelectorAll(".lang-btn").forEach(function (b) {
    b.addEventListener("click", function () { apply(root.lang === "he" ? "en" : "he", true); });
  });

  var y = document.querySelector("[data-year]");
  if (y) y.textContent = String(new Date().getFullYear());
})();
