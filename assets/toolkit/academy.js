/* Lead-Free Generation Academy programme filter (17/12/2026).
   Filters programme cards by faculty, audience, level, language,
   duration and free text. No tracking, no network calls. */
(function () {
  "use strict";
  var share = document.getElementById("lfg-academy-share");
  if (share) {
    share.addEventListener("click", function () {
      var url = location.origin + "/academy/";
      if (navigator.share) { navigator.share({ title: document.title, url: url }); }
      else if (navigator.clipboard) { navigator.clipboard.writeText(url); share.textContent = url; }
    });
  }
  var list = document.getElementById("lfg-academy-cards");
  if (!list) return;
  var cards = Array.prototype.slice.call(list.querySelectorAll("[data-academy-card]"));
  var fields = {
    q: document.getElementById("lfg-academy-q"),
    faculty: document.getElementById("lfg-academy-faculty"),
    audience: document.getElementById("lfg-academy-audience"),
    level: document.getElementById("lfg-academy-level"),
    language: document.getElementById("lfg-academy-language"),
    duration: document.getElementById("lfg-academy-duration")
  };
  var count = document.getElementById("lfg-academy-count");
  var none = document.getElementById("lfg-academy-none");
  var countSuffix = count ? count.textContent.replace(/^\d+\s*/, "") : "";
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
        (!q || (card.getAttribute("data-search") || "").indexOf(q) !== -1 ||
         card.textContent.toLowerCase().indexOf(q) !== -1);
      card.hidden = !ok;
      if (ok) shown += 1;
    });
    if (count) count.textContent = shown + " " + countSuffix;
    if (none) none.hidden = shown !== 0;
  }
  Object.keys(fields).forEach(function (k) {
    if (fields[k]) {
      fields[k].addEventListener("input", apply);
      fields[k].addEventListener("change", apply);
    }
  });
  var reset = document.getElementById("lfg-academy-reset");
  if (reset) reset.addEventListener("click", function () {
    Object.keys(fields).forEach(function (k) { if (fields[k]) fields[k].value = ""; });
    apply();
  });
  apply();
})();
