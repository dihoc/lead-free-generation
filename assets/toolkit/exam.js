/* Lead-Free Generation online examination + certificate (17/12/2026).
   Runs entirely in the browser: no data is sent to or stored on a server.
   Certificate codes are self-contained (format + checksum + embedded
   details); there is no central registry server yet. */
(function () {
  "use strict";
  var cfgEl = document.getElementById("lfg-exam-config");
  if (!cfgEl) return;
  var CFG = JSON.parse(cfgEl.textContent);
  var T = CFG.t, LANG = CFG.lang;
  var root = document.getElementById("lfg-exam");
  var bank = null, session = null, timer = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fill(s, o) {
    return String(s).replace(/\{(\w+)\}/g, function (_, k) { return o[k] != null ? o[k] : "{" + k + "}"; });
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function hash36(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36).toUpperCase();
  }
  function makeCode(name, level, score, date) {
    var ymd = date.getFullYear() + ("0" + (date.getMonth() + 1)).slice(-2) + ("0" + date.getDate()).slice(-2);
    var lvl = { foundation: "FND", educator: "EDU", coordinator: "COO" }[level] || "FND";
    var rand = "";
    var chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    for (var i = 0; i < 6; i++) rand += chars[Math.floor(Math.random() * chars.length)];
    var nameHash = ("0000" + hash36(name.trim().toLowerCase())).slice(-4);
    var payload = ["LFG", "EDU", ymd, lvl, String(score), rand, nameHash].join("-");
    return payload + "-" + ("00" + hash36(payload + "|lead-free-generation")).slice(-2);
  }
  window.LFGMakeCode = makeCode;

  function loadBank() {
    if (bank) return Promise.resolve(bank);
    return fetch("/assets/toolkit/exam-questions.json").then(function (r) {
      if (!r.ok) throw new Error("bank");
      return r.json();
    }).then(function (j) { bank = j.questions; return bank; });
  }

  function pick(mode) {
    // mock: 15 (at least 1 safety per module); official: 30 = 5/module
    // incl. exactly 1 safety per module (6 safety total, all must pass).
    var out = [];
    for (var m = 1; m <= 6; m++) {
      var inMod = bank.filter(function (q) { return q.module === m; });
      var safety = shuffle(inMod.filter(function (q) { return q.safety; }));
      var rest = shuffle(inMod.filter(function (q) { return !q.safety; }));
      if (mode === "official") out = out.concat([safety[0]]).concat(rest.slice(0, 4));
      else out = out.concat([safety[0]]).concat(rest.slice(0, 1)).concat(shuffle(rest.slice(1)).slice(0, m <= 3 ? 1 : 0));
    }
    return shuffle(out).slice(0, mode === "official" ? 30 : 15);
  }

  function start(mode) {
    var nameEl = document.getElementById("lfg-exam-name");
    var honourEl = document.getElementById("lfg-exam-honour");
    var levelEl = document.getElementById("lfg-exam-level");
    var qlangEl = document.getElementById("lfg-exam-qlang");
    if (mode === "official") {
      if (!nameEl.value.trim()) { nameEl.focus(); nameEl.setAttribute("aria-invalid", "true"); return; }
      if (!honourEl.checked) { honourEl.focus(); return; }
    }
    loadBank().then(function () {
      session = {
        mode: mode, qs: pick(mode), idx: 0, answers: {},
        name: nameEl.value.trim(), level: levelEl.value,
        qlang: qlangEl.value, deadline: Date.now() + (mode === "official" ? 30 : 15) * 60000
      };
      session.qs.forEach(function (q) {
        q._order = shuffle([0, 1, 2, 3]);
      });
      renderQ();
      clearInterval(timer);
      timer = setInterval(tick, 1000); tick();
    }).catch(function () {
      root.innerHTML = "<p role='alert'>" + esc(T.verify_invalid) + "</p>";
    });
  }

  function tick() {
    var el = document.getElementById("lfg-exam-timer");
    if (!el || !session) return;
    var left = Math.max(0, session.deadline - Date.now());
    var mm = Math.floor(left / 60000), ss = Math.floor(left % 60000 / 1000);
    el.textContent = T.time_left + ": " + mm + ":" + ("0" + ss).slice(-2);
    if (left <= 0) { clearInterval(timer); finish(); }
  }

  function renderQ() {
    var q = session.qs[session.idx], body = q[session.qlang] || q.en;
    var html = "<p class='lfg-exam-meta'><span>" +
      esc(fill(T.question_of, { n: session.idx + 1, total: session.qs.length })) +
      "</span> · <span id='lfg-exam-timer' role='timer'></span> · <span>" +
      esc(T.module_check) + " " + q.module + "</span></p>";
    html += "<fieldset class='lfg-exam-q'><legend>" + esc(body.q) + "</legend>";
    q._order.forEach(function (oi) {
      var checked = session.answers[q.id] === oi ? " checked" : "";
      html += "<label class='lfg-exam-opt'><input type='radio' name='lfg-q' value='" + oi + "'" + checked + "> " +
        esc(body.options[oi]) + "</label>";
    });
    html += "</fieldset><p class='lfg-exam-nav'>";
    if (session.idx > 0) html += "<button type='button' id='lfg-prev'>" + esc(T.previous) + "</button> ";
    if (session.idx < session.qs.length - 1)
      html += "<button type='button' id='lfg-next'>" + esc(T.next) + "</button> ";
    html += "<button type='button' id='lfg-submit'>" + esc(T.submit) + "</button></p>";
    root.innerHTML = html;
    root.querySelectorAll("input[name='lfg-q']").forEach(function (r) {
      r.addEventListener("change", function () { session.answers[q.id] = Number(r.value); });
    });
    var prev = document.getElementById("lfg-prev"), next = document.getElementById("lfg-next");
    if (prev) prev.addEventListener("click", function () { session.idx--; renderQ(); tick(); });
    if (next) next.addEventListener("click", function () { session.idx++; renderQ(); tick(); });
    document.getElementById("lfg-submit").addEventListener("click", finish);
    tick();
  }

  function finish() {
    if (!session) return;
    clearInterval(timer);
    var s = session; session = null;
    var correct = 0, safetyOk = 0, safetyTotal = 0, weak = {};
    s.qs.forEach(function (q) {
      var body = q[s.qlang] || q.en;
      var ok = s.answers[q.id] === body.answer;
      if (ok) correct++; else weak[q.module] = (weak[q.module] || 0) + 1;
      if (q.safety) { safetyTotal++; if (ok) safetyOk++; }
    });
    var score = Math.round(correct / s.qs.length * 100);
    var passed = s.mode === "official" && score >= 80 && safetyOk === safetyTotal;
    var html = "<div class='lfg-exam-result' role='status'><h3>" +
      esc(s.mode === "mock" ? T.mock_done : (passed ? T.passed : T.failed)) + "</h3><p>" +
      esc(fill(T.your_score, { score: score })) + " (" + correct + "/" + s.qs.length + ") · " +
      esc(fill(T.safety_score, { n: safetyOk, total: safetyTotal })) + "</p>";
    if (s.mode === "official" && !passed) {
      html += "<p>" + esc(T.retake_advice) + "</p>";
      var mods = Object.keys(weak).sort();
      if (mods.length) html += "<p>" + esc(T.weak_modules) + ": " + mods.map(function (m) {
        return esc(T.module_check) + " " + m;
      }).join(", ") + "</p>";
    }
    html += "</div>";
    if (s.mode === "mock" || !passed) {
      html += "<div class='lfg-exam-review'>";
      s.qs.forEach(function (q, i) {
        var body = q[s.qlang] || q.en;
        var ok = s.answers[q.id] === body.answer;
        html += "<div class='lfg-exam-rev'><p><b>" + (i + 1) + ". " + esc(ok ? T.correct : T.incorrect) +
          "</b> — " + esc(body.q) + "</p><p>" + esc(body.options[body.answer]) + "</p><p><i>" +
          esc(T.explanation) + ":</i> " + esc(body.why) + "</p></div>";
      });
      html += "</div>";
    }
    root.innerHTML = html;
    if (passed) showCertificate(s, score);
    root.scrollIntoView({ block: "start" });
  }

  function showCertificate(s, score) {
    var date = new Date();
    var code = makeCode(s.name, s.level, score, date);
    var dateStr = date.toLocaleDateString(LANG === "vi" ? "vi-VN" : "en-GB",
      { day: "numeric", month: "long", year: "numeric" });
    var levelLabel = { foundation: "Foundation · Cơ bản", educator: "Educator · Giáo viên",
      coordinator: "Coordinator · Điều phối viên" }[s.level];
    var verifyUrl = "https://leadfreegeneration.org/verify/?code=" + encodeURIComponent(code);
    var qrSvg = "";
    try {
      var qr = qrcode(0, "M"); qr.addData(verifyUrl); qr.make();
      qrSvg = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
    } catch (e) { qrSvg = ""; }
    var cert = document.getElementById("lfg-certificate");
    cert.innerHTML =
      "<div class='lfg-cert-sheet' lang='en'>" +
      "<div class='lfg-cert-frame'>" +
      "<p class='lfg-cert-org'>LEAD-FREE GENERATION ORGANIZATION</p>" +
      "<p class='lfg-cert-slogan'>Keeping Lead Out of Children’s Blood</p>" +
      "<div class='lfg-cert-rule'><span></span><i></i><span></span></div>" +
      "<h2 class='lfg-cert-title'>CERTIFICATE OF ACHIEVEMENT</h2>" +
      "<p class='lfg-cert-title-vi'>CHỨNG NHẬN THÀNH TÍCH</p>" +
      "<p class='lfg-cert-presented'>This certificate is proudly presented to · Chứng nhận này được trân trọng trao cho</p>" +
      "<p class='lfg-cert-name'>" + esc(s.name) + "</p>" +
      "<p class='lfg-cert-body'>for successfully completing the Lead-Free Generation education programme and passing its online examination.<br>" +
      "Đã hoàn thành chương trình giáo dục Lead-Free Generation và đạt kỳ kiểm tra trực tuyến của tổ chức.</p>" +
      "<div class='lfg-cert-meta'>" +
      "<div><span>LEVEL · CẤP ĐỘ</span><b>" + esc(levelLabel) + "</b></div>" +
      "<div><span>SCORE · ĐIỂM</span><b>" + score + " / 100</b></div>" +
      "<div><span>DATE OF ISSUE · NGÀY CẤP</span><b>" + esc(dateStr) + "</b></div></div>" +
      "<div class='lfg-cert-foot'>" +
      "<div class='lfg-cert-qr'>" + qrSvg + "<b>" + esc(code) + "</b>" +
      "<small>Verify at leadfreegeneration.org/verify<br>Tra cứu xác minh bằng mã trên</small></div>" +
      "<div class='lfg-cert-seal' aria-hidden='true'><div class='lfg-seal-ring'><span>LEAD-FREE GENERATION</span>" +
      "<strong>Pb</strong><span>EDUCATION · EST. 2026</span></div><div class='lfg-seal-ribbons'><i></i><i></i></div></div>" +
      "<div class='lfg-cert-sign'><img src='/assets/toolkit/certificate-signature.png' alt=''>" +
      "<b>Prof Duong Van Sinh</b><span>Founder, Lead-Free Generation organization</span></div>" +
      "</div>" +
      "<p class='lfg-cert-small'>This certificate records completion of the Lead-Free Generation education programme and its online examination. " +
      "It is not a university degree or a professional licence. The programme is hosted by RIDES HCMC Branch, certificate A-1684. · " +
      "Chứng nhận này ghi nhận việc hoàn thành chương trình giáo dục và kỳ kiểm tra trực tuyến của tổ chức; không phải bằng đại học hay chứng chỉ hành nghề.</p>" +
      "</div></div>" +
      "<p class='lfg-cert-controls'><button type='button' id='lfg-print-cert'>" + esc(T.download_cert) + "</button></p>";
    cert.hidden = false;
    document.getElementById("lfg-print-cert").addEventListener("click", function () { window.print(); });
  }

  var examForm = document.getElementById("lfg-exam-form");
  if (examForm) examForm.addEventListener("submit", function (ev) { ev.preventDefault(); });
  var mockBtn = document.getElementById("lfg-start-mock");
  var offBtn = document.getElementById("lfg-start-official");
  if (mockBtn) mockBtn.addEventListener("click", function () { start("mock"); });
  if (offBtn) offBtn.addEventListener("click", function () { start("official"); });
})();
