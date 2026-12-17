/* Academy library search (17/12/2026): searches this language's
   public search index (articles and pages) with type and topic
   filters. Loading, empty and error are three distinct states. */
(function () {
  "use strict";
  var root = document.getElementById("lfg-library");
  if (!root) return;
  var q = document.getElementById("lfg-library-q");
  var type = document.getElementById("lfg-library-type");
  var topic = document.getElementById("lfg-library-topic");
  var out = document.getElementById("lfg-library-results");
  var status = document.getElementById("lfg-library-status");
  var lang = root.getAttribute("data-lang") || "en";
  var entries = null;
  /* form-state-2026-12-18: restore/share library state in the URL */
  var params = new URLSearchParams(location.search);
  [[q, "q"], [type, "type"], [topic, "topic"]].forEach(function (pair) {
    var el = pair[0], val = params.get(pair[1]);
    if (!el || val == null) return;
    if (el.tagName === "SELECT" && !Array.prototype.some.call(el.options, function (o) { return o.value === val; })) return;
    el.value = val;
  });
  function syncUrl() {
    var next = new URLSearchParams(location.search);
    [[q, "q"], [type, "type"], [topic, "topic"]].forEach(function (pair) {
      var val = pair[0] ? pair[0].value : "";
      if (val) next.set(pair[1], val); else next.delete(pair[1]);
    });
    var qs = next.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  }
  function fold(s) {
    return String(s || "").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function render() {
    if (!entries) return;
    var needle = fold(q ? q.value : "");
    var t = type ? type.value : "";
    var tp = topic ? topic.value : "";
    var hits = entries.filter(function (e) {
      var isArticle = /\/updates\//.test(e.url || "");
      if (t === "article" && !isArticle) return false;
      if (t === "page" && isArticle) return false;
      if (tp && fold((e.title || "") + " " + (e.text || "")).indexOf(tp) === -1) return false;
      if (needle && fold((e.title || "") + " " + (e.text || "")).indexOf(needle) === -1) return false;
      return true;
    }).slice(0, 60);
    if (status) status.textContent = hits.length + " / " + entries.length;
    out.innerHTML = hits.map(function (e) {
      var a = document.createElement("a");
      a.href = e.url; a.textContent = e.title || e.url;
      var li = document.createElement("li");
      li.appendChild(a);
      if (e.text) {
        var p = document.createElement("p");
        p.textContent = String(e.text).slice(0, 220);
        li.appendChild(p);
      }
      return li.outerHTML;
    }).join("");
    if (!hits.length && status) {
      status.textContent = root.getAttribute("data-empty") || "No results.";
    }
  }
  if (status) status.textContent = root.getAttribute("data-loading") || "Loading…";
  fetch("/assets/search-index." + lang + ".json")
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      entries = Array.isArray(data) ? data : (data.entries || data.items || []);
      render();
    })
    .catch(function () {
      if (status) status.textContent =
        root.getAttribute("data-error") || "The library index could not load. Please try again.";
    });
  /* filter-enter-2026-12-17: Enter in the search box must not submit/reload */
  var libraryForm = document.getElementById("lfg-library-form");
  if (libraryForm) libraryForm.addEventListener("submit", function (ev) {
    ev.preventDefault(); syncUrl(); render();
  });
  [q, type, topic].forEach(function (el) {
    if (el) { el.addEventListener("input", render); el.addEventListener("change", render); }
  });
})();
