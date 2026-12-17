/* Academy catalog filter + sort (17/12/2026). Reuses the programme
   card markup; adds sorting by name, duration and faculty. */
(function () {
  "use strict";
  var list = document.getElementById("lfg-academy-cards");
  if (!list) return;
  var cards = Array.prototype.slice.call(list.querySelectorAll("[data-academy-card]"));
  var fields = {
    q: document.getElementById("lfg-academy-q"),
    faculty: document.getElementById("lfg-academy-faculty"),
    audience: document.getElementById("lfg-academy-audience"),
    level: document.getElementById("lfg-academy-level"),
    language: document.getElementById("lfg-academy-language"),
    duration: document.getElementById("lfg-academy-duration"),
    format: document.getElementById("lfg-academy-format"),
    sort: document.getElementById("lfg-academy-sort")
  };
  var count = document.getElementById("lfg-academy-count");
  var none = document.getElementById("lfg-academy-none");
  var countSuffix = count ? count.textContent.replace(/^\d+\s*/, "") : "";
  var params = new URLSearchParams(location.search);
  if (fields.q && params.get("q")) fields.q.value = params.get("q");
  function has(el, attr, val) {
    if (!val) return true;
    return (" " + (el.getAttribute(attr) || "") + " ").indexOf(" " + val + " ") !== -1;
  }
  function apply() {
    var q = fields.q ? fields.q.value.trim().toLowerCase() : "";
    var shown = 0;
    cards.forEach(function (card) {
      var ok = has(card, "data-faculty", fields.faculty && fields.faculty.value) &&
        has(card, "data-audience", fields.audience && fields.audience.value) &&
        has(card, "data-level", fields.level && fields.level.value) &&
        has(card, "data-language", fields.language && fields.language.value) &&
        has(card, "data-duration", fields.duration && fields.duration.value) &&
        has(card, "data-format", fields.format && fields.format.value) &&
        (!q || (card.getAttribute("data-search") || "").indexOf(q) !== -1 ||
         card.textContent.toLowerCase().indexOf(q) !== -1);
      card.hidden = !ok;
      if (ok) shown += 1;
    });
    if (count) count.textContent = shown + " " + countSuffix;
    if (none) none.hidden = shown !== 0;
  }
  function sortCards() {
    var mode = fields.sort ? fields.sort.value : "featured";
    var rank = { short: 1, medium: 2, long: 3 };
    var sorted = cards.slice().sort(function (a, b) {
      if (mode === "name") return a.textContent.localeCompare(b.textContent);
      if (mode === "duration") {
        return (rank[a.getAttribute("data-duration")] || 9) -
               (rank[b.getAttribute("data-duration")] || 9);
      }
      if (mode === "faculty") {
        return (a.getAttribute("data-faculty") || "")
          .localeCompare(b.getAttribute("data-faculty") || "");
      }
      return (parseInt(a.getAttribute("data-order"), 10) || 0) -
             (parseInt(b.getAttribute("data-order"), 10) || 0);
    });
    sorted.forEach(function (c) { list.appendChild(c); });
  }
  Object.keys(fields).forEach(function (k) {
    if (!fields[k]) return;
    fields[k].addEventListener("input", apply);
    fields[k].addEventListener("change", function () {
      if (k === "sort") sortCards();
      apply();
    });
  });
  /* filter-enter-2026-12-17: Enter in the search box must not submit/reload */
  var filterForm = document.getElementById("lfg-academy-filter");
  if (filterForm) filterForm.addEventListener("submit", function (ev) {
    ev.preventDefault(); apply();
  });
  var reset = document.getElementById("lfg-academy-reset");
  if (reset) reset.addEventListener("click", function () {
    Object.keys(fields).forEach(function (k) { if (fields[k]) fields[k].value = ""; });
    sortCards(); apply();
  });
  sortCards(); apply();
})();
