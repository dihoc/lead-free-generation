/* Shared Academy certificate face (17/12/2026). Every programme's own
   certificate renders here: its exact English title as the prominent
   heading, faculty/pathway/track code, level, issue + expiry dates,
   Certificate No., signature, seal and QR to the registry. English 100%
   on the face, whatever the interface language. */
(function () {
  "use strict";
  var ACCENTS = {
    CHD: "#16283f", EDU: "#1e4d3a", BAT: "#3a3a3a", WST: "#5a3d1e",
    GIS: "#0f4c4c", RES: "#3d2b56", NPO: "#5c1f2e",
    LSS: "#1e4d3a", LFF: "#16283f", PVO: "#5a3d1e", SRE: "#3a3a3a",
    YRS: "#3d2b56", CAM: "#5c1f2e",
    PAR: "#16283f", TEA: "#1e4d3a", JOU: "#3d2b56"
  };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(iso) {
    if (!iso) return "";
    return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB",
      { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
  function crest(accent) {
    /* logo-shield-2026-12-17: site shield logo */
    return "<img src='/assets/logo.svg?v=shield-green-20261217' alt='' aria-hidden='true'>";
  }
  function programmeCode(cert) {
    return cert.faculty || cert.pathway || cert.track || "";
  }
  function kindLine(cert) {
    var code = programmeCode(cert);
    if (cert.kind === "pathway")
      return "Pathway Completion Certificate · " + code + " pathway";
    if (cert.kind === "track")
      return "Open Course Completion Certificate · " + code + " track";
    return (cert.level || "Foundation") + " level · " + code + " faculty";
  }
  window.LFGRenderCertificate = function (el, cert, printLabel) {
    if (!el || !cert) return;
    var code = cert.code;
    var pcode = programmeCode(cert);
    var accent = cert.accent || ACCENTS[pcode] || "#16283f";
    var verifyUrl = "https://leadfreegeneration.org/verify/?code=" +
      encodeURIComponent(code);
    var qrSvg = "";
    try {
      var qr = qrcode(0, "M"); qr.addData(verifyUrl); qr.make();
      qrSvg = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
    } catch (e) { qrSvg = ""; }
    var title = cert.cert_title ||
      ((cert.level || "Foundation") + " Certificate in " +
        (cert.programme || "Lead-Free Generation Academy"));
    var expiryLine = cert.expiry
      ? "Valid until " + esc(fmtDate(cert.expiry))
      : "No expiry — completion record";
    el.innerHTML =
      "<div class='lfg-cert-print-area'>" +
      "<div class='lfg-cert-sheet lfg-cert-accent-" + esc(pcode) + "' lang='en' dir='ltr'>" +
      "<div class='lfg-cert-head'><div class='lfg-cert-crest'>" + crest(accent) + "</div>" +
      "<div class='lfg-cert-divider'></div>" +
      "<div class='lfg-cert-wordmark'><div>Lead-Free</div><div>Generation</div>" +
      "<div class='lfg-cert-wm-org'>Organization</div></div></div>" +
      "<p class='lfg-cert-slogan'>Keeping Lead Out of Children’s Blood</p>" +
      "<p class='lfg-cert-eyebrow'>Lead-Free Generation Academy</p>" +
      "<h2 class='lfg-cert-title lfg-cert-programme-title'>" + esc(title) + "</h2>" +
      "<p class='lfg-cert-kindline'>" + esc(kindLine(cert)) + "</p>" +
      "<p class='lfg-cert-presented'>Presented to</p>" +
      "<p class='lfg-cert-name'>" + esc(cert.name) + "</p>" +
      "<p class='lfg-cert-body'>In recognition of " +
      esc(cert.basis || ("completing the programme " + (cert.programme || ""))) + "</p>" +
      "<p class='lfg-cert-meta'>" +
      (cert.score != null ? "Score&nbsp; " + esc(cert.score) + " / 100<br>" : "") +
      "Issued " + esc(fmtDate(cert.date)) + "<br>" + expiryLine + "</p>" +
      "<p class='lfg-cert-no'><b>Certificate No.:</b> " + esc(code) + "</p>" +
      "<div class='lfg-cert-foot'>" +
      "<div class='lfg-cert-sign'><img src='/assets/toolkit/certificate-signature.png' alt=''>" +
      "<div class='lfg-cert-sigline'></div><b>Prof Duong Van Sinh</b>" +
      "<span>Founder, Lead-Free Generation organization</span></div>" +
      "<div class='lfg-cert-qr'>" + qrSvg +
      "<small>Verify at<br>leadfreegeneration.org/verify</small></div>" +
      "<img class='lfg-cert-seal' src='/assets/toolkit/certificate-seal.png' alt=''>" +
      "</div>" +
      "<p class='lfg-cert-small'>This certificate records completion of the named " +
      "Lead-Free Generation Academy programme and its assessment. It is not a university " +
      "degree, diploma or professional licence and does not by itself qualify the holder " +
      "for regulated practice. The programme is hosted by RIDES HCMC Branch, certificate " +
      "A-1684. Verify this Certificate No. at leadfreegeneration.org/verify.</p>" +
      "</div></div>" +
      "<p class='lfg-cert-controls'><button type='button' class='lfg-print-cert'>" +
      esc(printLabel || "Download / print certificate (PDF)") + "</button></p>";
    el.hidden = false;
    var btn = el.querySelector(".lfg-print-cert");
    if (btn) btn.addEventListener("click", function () {
      document.body.classList.add("lfg-printing-cert");
      window.print();
      setTimeout(function () {
        document.body.classList.remove("lfg-printing-cert");
      }, 500);
    });
  };
})();
