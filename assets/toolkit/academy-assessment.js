/* Academy pathway + open-course track assessment (17/12/2026).
   Server-graded: questions come without answers from
   /api/academy/pathway/start or /api/academy/track/start; the named
   certificate is issued by the server into the registry and rendered by
   academy-cert.js. Interface strings in 12 languages; questions EN/VI;
   certificate face English. */
(function () {
  "use strict";
  var STR = {
    en: { q: "Question {n} of {total}", submit: "Submit answers", passed: "You passed", failed: "Not yet passed", score: "Your score: {score} / 100", safety: "Safety questions: {n} of {total} correct", error: "The assessment server could not be reached, or a requirement was not met. Please check the form and try again.", print: "Download / print certificate (PDF)", time: "Time left" },
    vi: { q: "Câu {n} / {total}", submit: "Nộp bài", passed: "Bạn đã đạt", failed: "Chưa đạt", score: "Điểm của bạn: {score} / 100", safety: "Câu an toàn: đúng {n} / {total}", error: "Không kết nối được máy chủ đánh giá, hoặc điều kiện chưa đủ. Hãy kiểm tra biểu mẫu và thử lại.", print: "Tải / in chứng nhận (PDF)", time: "Thời gian còn lại" },
    zh: { q: "第 {n} / {total} 题", submit: "提交答案", passed: "您已通过", failed: "尚未通过", score: "您的分数：{score} / 100", safety: "安全题：答对 {n} / {total}", error: "无法连接评估服务器，或条件未满足。请检查表单后重试。", print: "下载 / 打印证书 (PDF)", time: "剩余时间" },
    hi: { q: "प्रश्न {n} / {total}", submit: "उत्तर जमा करें", passed: "आप उत्तीर्ण हुए", failed: "अभी उत्तीर्ण नहीं", score: "आपका स्कोर: {score} / 100", safety: "सुरक्षा प्रश्न: {n} / {total} सही", error: "मूल्यांकन सर्वर से संपर्क नहीं हुआ, या शर्त पूरी नहीं हुई। फ़ॉर्म जाँचकर फिर कोशिश करें।", print: "प्रमाणपत्र डाउनलोड / प्रिंट करें (PDF)", time: "शेष समय" },
    es: { q: "Pregunta {n} de {total}", submit: "Enviar respuestas", passed: "Ha aprobado", failed: "Aún no ha aprobado", score: "Su puntuación: {score} / 100", safety: "Preguntas de seguridad: {n} de {total} correctas", error: "No se pudo contactar el servidor de evaluación o no se cumplió un requisito. Revise el formulario e inténtelo de nuevo.", print: "Descargar / imprimir certificado (PDF)", time: "Tiempo restante" },
    fr: { q: "Question {n} sur {total}", submit: "Envoyer les réponses", passed: "Vous avez réussi", failed: "Pas encore réussi", score: "Votre score : {score} / 100", safety: "Questions de sécurité : {n} sur {total} correctes", error: "Le serveur d'évaluation est injoignable ou une condition n'est pas remplie. Vérifiez le formulaire et réessayez.", print: "Télécharger / imprimer le certificat (PDF)", time: "Temps restant" },
    ar: { q: "السؤال {n} من {total}", submit: "إرسال الإجابات", passed: "لقد نجحت", failed: "لم تنجح بعد", score: "درجتك: {score} / 100", safety: "أسئلة السلامة: {n} من {total} صحيحة", error: "تعذّر الاتصال بخادم التقييم أو لم يتحقق شرط. تحقق من النموذج وحاول مجددًا.", print: "تنزيل / طباعة الشهادة (PDF)", time: "الوقت المتبقي" },
    bn: { q: "প্রশ্ন {n} / {total}", submit: "উত্তর জমা দিন", passed: "আপনি উত্তীর্ণ হয়েছেন", failed: "এখনো উত্তীর্ণ হননি", score: "আপনার স্কোর: {score} / 100", safety: "নিরাপত্তা প্রশ্ন: {n} / {total} সঠিক", error: "মূল্যায়ন সার্ভারে পৌঁছানো যায়নি, অথবা শর্ত পূরণ হয়নি। ফর্ম যাচাই করে আবার চেষ্টা করুন।", print: "সনদ ডাউনলোড / প্রিন্ট করুন (PDF)", time: "বাকি সময়" },
    pt: { q: "Pergunta {n} de {total}", submit: "Enviar respostas", passed: "Você foi aprovado", failed: "Ainda não aprovado", score: "Sua pontuação: {score} / 100", safety: "Perguntas de segurança: {n} de {total} corretas", error: "Não foi possível contactar o servidor de avaliação ou um requisito não foi cumprido. Verifique o formulário e tente novamente.", print: "Baixar / imprimir certificado (PDF)", time: "Tempo restante" },
    ru: { q: "Вопрос {n} из {total}", submit: "Отправить ответы", passed: "Вы сдали", failed: "Пока не сдали", score: "Ваш результат: {score} / 100", safety: "Вопросы безопасности: верно {n} из {total}", error: "Не удалось связаться с сервером оценки или условие не выполнено. Проверьте форму и попробуйте снова.", print: "Скачать / распечатать сертификат (PDF)", time: "Осталось времени" },
    ur: { q: "سوال {n} / {total}", submit: "جوابات جمع کریں", passed: "آپ کامیاب ہوئے", failed: "ابھی کامیاب نہیں", score: "آپ کا اسکور: {score} / 100", safety: "حفاظتی سوالات: {n} / {total} درست", error: "تشخیصی سرور سے رابطہ نہیں ہوا، یا شرط پوری نہیں ہوئی۔ فارم جانچ کر دوبارہ کوشش کریں۔", print: "سرٹیفکیٹ ڈاؤن لوڈ / پرنٹ کریں (PDF)", time: "باقی وقت" },
    id: { q: "Soal {n} dari {total}", submit: "Kirim jawaban", passed: "Anda lulus", failed: "Belum lulus", score: "Skor Anda: {score} / 100", safety: "Soal keselamatan: {n} dari {total} benar", error: "Server penilaian tidak dapat dihubungi, atau syarat belum terpenuhi. Periksa formulir dan coba lagi.", print: "Unduh / cetak sertifikat (PDF)", time: "Sisa waktu" }
  };
  var lang = (document.documentElement.lang || "en").slice(0, 2);
  var T = STR[lang] || STR.en;
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fill(s, o) {
    return String(s).replace(/\{(\w+)\}/g, function (_, k) {
      return o[k] != null ? o[k] : "{" + k + "}";
    });
  }
  document.querySelectorAll("form[data-assessment]").forEach(function (form) {
    var kind = form.getAttribute("data-assessment"); // pathway | track
    var root = form.parentNode.querySelector("[data-assessment-root]");
    var certEl = form.parentNode.querySelector("[data-assessment-cert]");
    var session = null, timer = null;
    form.addEventListener("submit", function (ev) { ev.preventDefault(); start(); });
    function val(name) {
      var el = form.querySelector("[name=" + name + "]");
      return el ? el.value : "";
    }
    function code() {
      return form.getAttribute("data-code") || val(kind === "pathway" ? "pathway" : "track");
    }
    function start() {
      var name = val("name").trim();
      var honour = form.querySelector("[name=honour]");
      if (!name) { form.querySelector("[name=name]").focus(); return; }
      if (honour && !honour.checked) { honour.focus(); return; }
      var body = { name: name, qlang: val("qlang") || "en", honour: true };
      if (kind === "pathway") {
        body.pathway = code();
        body.constituents = {};
        form.querySelectorAll("[data-constituent]").forEach(function (input) {
          body.constituents[input.getAttribute("data-constituent")] = input.value.trim();
        });
      } else {
        body.track = code();
      }
      root.innerHTML = "<p role='status'>…</p>";
      fetch("/api/academy/" + kind + "/start", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }).then(function (r) {
        return r.json().then(function (j) { return [r.status, j]; });
      }).then(function (pair) {
        if (pair[0] === 401 && pair[1].error === "login_required") {
          var pfx = lang === "en" ? "" : "/" + lang;
          var msg = lang === "vi"
            ? "Hãy đăng nhập hoặc đăng ký miễn phí trước — bằng của bạn sẽ được giữ trong tài khoản học viên."
            : "Please sign in or register free first — your certificate is kept in your learner account.";
          root.innerHTML = "<p role='alert'>" + esc(msg) + " <a href='" + pfx +
            "/academy/dashboard/'>" + esc(msg.split("—")[0].trim()) + "</a></p>";
          return;
        }
        if (pair[0] !== 200 || !pair[1].questions) throw new Error(pair[1].error || "start");
        session = { token: pair[1].token, qs: pair[1].questions, idx: 0,
          answers: {}, deadline: pair[1].deadline };
        renderQ();
        clearInterval(timer);
        timer = setInterval(tick, 1000); tick();
      }).catch(function () {
        root.innerHTML = "<p role='alert'>" + esc(T.error) + "</p>";
      });
    }
    function tick() {
      var el = root.querySelector("[data-timer]");
      if (!el || !session) return;
      var left = Math.max(0, session.deadline - Date.now());
      var mm = Math.floor(left / 60000), ss = Math.floor(left % 60000 / 1000);
      el.textContent = T.time + ": " + mm + ":" + ("0" + ss).slice(-2);
      if (left <= 0) { clearInterval(timer); finish(); }
    }
    function renderQ() {
      var q = session.qs[session.idx];
      var html = "<p class='lfg-exam-meta'><span>" +
        esc(fill(T.q, { n: session.idx + 1, total: session.qs.length })) +
        "</span> · <span data-timer role='timer'></span></p>";
      html += "<fieldset class='lfg-exam-q'><legend>" + esc(q.q) + "</legend>";
      q.options.forEach(function (opt, di) {
        var checked = session.answers[q.id] === di ? " checked" : "";
        html += "<label class='lfg-exam-opt'><input type='radio' name='lfg-aq' value='" +
          di + "'" + checked + "> " + esc(opt) + "</label>";
      });
      html += "</fieldset><p class='lfg-exam-nav'>";
      if (session.idx > 0) html += "<button type='button' data-prev>←</button> ";
      if (session.idx < session.qs.length - 1)
        html += "<button type='button' data-next>→</button> ";
      html += "<button type='button' data-submit>" + esc(T.submit) + "</button></p>";
      root.innerHTML = html;
      root.querySelectorAll("input[name='lfg-aq']").forEach(function (r) {
        r.addEventListener("change", function () {
          session.answers[q.id] = Number(r.value);
        });
      });
      var prev = root.querySelector("[data-prev]"),
          next = root.querySelector("[data-next]");
      if (prev) prev.addEventListener("click", function () { session.idx--; renderQ(); tick(); });
      if (next) next.addEventListener("click", function () { session.idx++; renderQ(); tick(); });
      root.querySelector("[data-submit]").addEventListener("click", finish);
      tick();
    }
    function finish() {
      if (!session) return;
      clearInterval(timer);
      var s = session; session = null;
      root.innerHTML = "<p role='status'>…</p>";
      fetch("/api/academy/" + kind + "/submit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: s.token, answers: s.answers })
      }).then(function (r) {
        return r.json().then(function (j) { return [r.status, j]; });
      }).then(function (pair) {
        var j = pair[1];
        if (pair[0] !== 200) throw new Error(j.error || "submit");
        root.innerHTML = "<div class='lfg-exam-result' role='status'><h3>" +
          esc(j.passed ? T.passed : T.failed) + "</h3><p>" +
          esc(fill(T.score, { score: j.score })) + " (" + j.correct + "/" + j.total +
          ") · " + esc(fill(T.safety, { n: j.safetyOk, total: j.safetyTotal })) +
          "</p></div>";
        if (j.passed && j.certificate && window.LFGRenderCertificate)
          window.LFGRenderCertificate(certEl, j.certificate, T.print);
        root.scrollIntoView({ block: "start" });
      }).catch(function () {
        root.innerHTML = "<p role='alert'>" + esc(T.error) + "</p>";
      });
    }
  });
})();
