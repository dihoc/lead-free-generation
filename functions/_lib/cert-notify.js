// Certificate-issued email notification (founder order 17/12/2026):
// every time a learner passes and a certificate is issued (any Academy
// faculty/programme, pathway, open-course track, and Practitioner when
// issuing opens), email contact@leadfreegeneration.org via the existing
// Resend setup (RESEND_API_KEY Pages secret, same as the contact form).
// Cost 0 on the current plan.
//
// Guarantees:
// - Called only after the registry record is written; a mail failure
//   never loses or blocks the certificate (errors are caught here).
// - Failures are queued in KV (notifyq:<code>) and retried on the next
//   issuance; the queue entry is the log.
// - Dedupe: notify:cert:<code> marks a sent notification, so a duplicate
//   submission / retry never sends twice for the same certificate.
// - Only the fields the founder asked for are sent: recipient name,
//   programme/faculty certificate title, level, score, Certificate No.,
//   issue date, expiry, verification link. Nothing else.
const TO = "contact@leadfreegeneration.org";
// Test certificates NEVER notify (founder 15:19 17/12/2026).
export function isTestRecord(r) {
  if (!r) return false;
  if (r.test === true) return true;
  return /\btest\b|test learner|notification check/i.test(String(r.name || ""));
}
const FROM = "Lead-Free Generation Organization <contact@leadfreegeneration.org>";

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildEmail(code, r) {
  const title = r.cert_title || r.programme || "Lead-Free Generation Academy Certificate";
  const verifyUrl = "https://leadfreegeneration.org/verify/?code=" + code;
  const expiry = r.expiry || "No expiry";
  const score = (r.score == null ? "" : r.score + "/100");
  const subject = "Certificate issued — " + title + " — " + code;
  const lines = [
    "A learner has passed and a certificate has been issued.",
    "",
    "Recipient: " + (r.name || ""),
    "Certificate: " + title,
    "Programme: " + (r.programme || ""),
    "Level: " + (r.level || ""),
    "Score: " + score,
    "Certificate No.: " + code,
    "Issued: " + (r.date || ""),
    "Expiry: " + expiry,
    "Verify: " + verifyUrl,
  ];
  const html = "<p>A learner has passed and a certificate has been issued.</p>"
    + "<p><strong>Recipient:</strong> " + esc(r.name) + "<br />"
    + "<strong>Certificate:</strong> " + esc(title) + "<br />"
    + "<strong>Programme:</strong> " + esc(r.programme) + "<br />"
    + "<strong>Level:</strong> " + esc(r.level) + "<br />"
    + "<strong>Score:</strong> " + esc(score) + "<br />"
    + "<strong>Certificate No.:</strong> " + esc(code) + "<br />"
    + "<strong>Issued:</strong> " + esc(r.date) + "<br />"
    + "<strong>Expiry:</strong> " + esc(expiry) + "<br />"
    + "<strong>Verify:</strong> <a href=\"" + esc(verifyUrl) + "\">"
    + esc(verifyUrl) + "</a></p>";
  return { subject, text: lines.join("\n"), html };
}

async function sendOne(env, code, record) {
  const apiKey = env && env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: "not_configured" };
  const mail = buildEmail(code, record);
  let res;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "User-Agent": "lead-free-generation-cert-notify/1.0",
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM, to: [TO],
        subject: mail.subject, text: mail.text, html: mail.html,
      }),
    });
  } catch (e) {
    return { ok: false, error: "send_failed" };
  }
  if (!res.ok) return { ok: false, error: "send_failed_" + res.status };
  let id = null;
  try { id = (await res.json()).id || null; } catch (e) {}
  return { ok: true, id };
}

// Retry queued notifications (bounded sweep). Called on each issuance so
// a transient Resend failure is retried without any cron infrastructure.
async function sweepQueue(env, kv, exceptCode) {
  try {
    const list = await kv.list({ prefix: "notifyq:", limit: 10 });
    for (const k of list.keys) {
      const code = k.name.slice("notifyq:".length);
      if (code === exceptCode) continue;
      if (await kv.get("notify:cert:" + code)) {
        await kv.delete(k.name); continue;
      }
      let q = null;
      try { q = JSON.parse(await kv.get(k.name)); } catch (e) {}
      if (!q || !q.record || isTestRecord(q.record)) { await kv.delete(k.name); continue; }
      const r = await sendOne(env, code, q.record);
      if (r.ok) {
        await kv.put("notify:cert:" + code,
          JSON.stringify({ sent_at: new Date().toISOString(), id: r.id }));
        await kv.delete(k.name);
      } else {
        q.attempts = (q.attempts || 0) + 1;
        q.last_error = r.error;
        q.last_attempt = new Date().toISOString();
        await kv.put(k.name, JSON.stringify(q));
      }
    }
  } catch (e) { /* queue sweep must never break issuance */ }
}

export async function notifyCertificateIssued(env, kv, code, record) {
  try {
    if (!kv || !code || !record) return { ok: false, error: "bad_args" };
    if (env && String(env.CERT_NOTIFY_DISABLED || "") === "1")
      return { ok: true, skipped: "notify_disabled" };
    if (isTestRecord(record)) {
      await kv.delete("notifyq:" + code);
      return { ok: true, skipped: "test_record" };
    }
    if (await kv.get("notify:cert:" + code))
      return { ok: true, deduped: true };
    const r = await sendOne(env, code, record);
    if (r.ok) {
      await kv.put("notify:cert:" + code,
        JSON.stringify({ sent_at: new Date().toISOString(), id: r.id }));
      await kv.delete("notifyq:" + code);
    } else {
      // Queue for retry; the certificate itself is already issued.
      await kv.put("notifyq:" + code, JSON.stringify({
        record, attempts: 1, last_error: r.error,
        queued_at: new Date().toISOString(),
      }));
      console.log("cert-notify queued", code, r.error);
    }
    await sweepQueue(env, kv, code);
    return r;
  } catch (e) {
    try {
      await kv.put("notifyq:" + code, JSON.stringify({
        record, attempts: 1, last_error: "exception",
        queued_at: new Date().toISOString(),
      }));
    } catch (e2) {}
    return { ok: false, error: "exception" };
  }
}
