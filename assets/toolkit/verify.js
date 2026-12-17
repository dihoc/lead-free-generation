/* Lead-Free Generation certificate verification (17/12/2026).
   Self-contained code check: format + checksum + embedded details.
   No central registry server exists yet; this page says so plainly. */
(function () {
  "use strict";
  var cfgEl = document.getElementById("lfg-verify-config");
  if (!cfgEl) return;
  var T = JSON.parse(cfgEl.textContent).t;
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hash36(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36).toUpperCase();
  }
  function check(code) {
    code = String(code || "").replace(/\s+/g, "").toUpperCase(); /* verify-enter: pasted codes may carry spaces/newlines */
    var m = code.match(/^LFG-EDU-(\d{8})-(FND|EDU|COO)-(\d{1,3})-([A-Z2-9]{6})-([A-Z0-9]{4})-([A-Z0-9]{2})$/);
    if (!m) return null;
    var payload = code.slice(0, code.length - 3);
    var expect = ("00" + hash36(payload + "|lead-free-generation")).slice(-2);
    if (expect !== m[6]) return null;
    var score = Number(m[3]);
    if (score < 80 || score > 100) return null;
    var y = m[1].slice(0, 4), mo = m[1].slice(4, 6), d = m[1].slice(6, 8);
    var dt = new Date(Date.UTC(+y, +mo - 1, +d));
    if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +mo - 1 || dt.getUTCDate() !== +d) return null;
    var levels = { FND: "Foundation · Cơ bản", EDU: "Educator · Giáo viên", COO: "Coordinator · Điều phối viên" };
    return { code: code, date: y + "-" + mo + "-" + d, level: levels[m[2]], score: score };
  }
  window.LFGCheckCode = check;
  function run() {
    var input = document.getElementById("lfg-verify-code");
    var out = document.getElementById("lfg-verify-result");
    var r = check(input.value);
    if (!r) {
      out.innerHTML = "<p role='alert'><b>" + esc(T.verify_invalid) + "</b></p>";
      return;
    }
    out.innerHTML = "<div role='status'><p><b>" + esc(T.verify_valid) + "</b></p><ul>" +
      "<li>" + esc(T.cert_code) + ": <b>" + esc(r.code) + "</b></li>" +
      "<li>" + esc(T.level) + ": " + esc(r.level) + "</li>" +
      "<li>" + esc(T.issue_date) + ": " + esc(r.date) + "</li>" +
      "<li>" + esc(T.your_score.replace("{score}", r.score)) + "</li></ul></div>";
  }
  var btn = document.getElementById("lfg-verify-btn");
  if (btn) btn.addEventListener("click", run);
  var form = document.getElementById("lfg-verify-form");
  if (form) form.addEventListener("submit", function (ev) { ev.preventDefault(); run(); });
  var params = new URLSearchParams(location.search);
  var pre = params.get("code");
  if (pre) {
    document.getElementById("lfg-verify-code").value = pre;
    run();
  }
})();
