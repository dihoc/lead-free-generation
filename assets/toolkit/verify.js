/* Lead-Free Generation certificate verification (17/12/2026).
   Looks the Certificate No. up in the organisation registry on the server
   (/api/verify). A number the server never issued is rejected, however
   well-formed; revoked certificates report as revoked. */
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
  function run() {
    var input = document.getElementById("lfg-verify-code");
    var out = document.getElementById("lfg-verify-result");
    var code = String(input.value || "").replace(/\s+/g, "").toUpperCase();
    if (!code) return;
    out.innerHTML = "<p role='status'>…</p>";
    fetch("/api/verify?code=" + encodeURIComponent(code))
      .then(function (r) {
        if (!r.ok) throw new Error("verify");
        return r.json();
      })
      .then(function (j) {
        if (j.revoked) {
          out.innerHTML = "<p role='alert'><b>" + esc(T.revoked) + "</b></p>";
          return;
        }
        if (!j.valid) {
          out.innerHTML = "<p role='alert'><b>" + esc(T.verify_invalid) + "</b></p>";
          return;
        }
        out.innerHTML = "<div role='status'><p><b>" + esc(T.verify_valid) + "</b></p><ul>" +
          "<li>" + esc(T.cert_code) + ": <b>" + esc(j.code) + "</b></li>" +
          "<li>" + esc(T.recipient) + ": <b>" + esc(j.name) + "</b></li>" +
          (j.programme ? "<li>" + esc(j.faculty || "") + " — " + esc(j.programme) + "</li>" : "") +
          "<li>" + esc(T.level) + ": " + esc(j.level) + "</li>" +
          (j.expiry ? "<li>Valid until: " + esc(j.expiry) + "</li>" : "") +
          "<li>" + esc(T.issue_date) + ": " + esc(j.date) + "</li>" +
          "<li>" + esc(T.your_score.replace("{score}", j.score)) + "</li></ul></div>";
      })
      .catch(function () {
        out.innerHTML = "<p role='alert'><b>" + esc(T.server_error) + "</b></p>";
      });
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
