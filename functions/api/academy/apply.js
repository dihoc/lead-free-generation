// POST /api/academy/apply — Practitioner-and-above evidence application.
// Applications enter a queue. No higher certificate is issued until a
// named Assessment Board is published and approved; the status says so.
// GET /api/academy/apply?code=APP-XXXXXXXX — application status by code.
import { json, registry, FACULTIES, LEVELS, LANGS, clean, validEmail,
  readBody, rateOk, newCode, today } from "../../_lib/academy-common.js";

const CERT_RE = /^LFG-(CHD|EDU|BAT|WST|GIS|RES|NPO)-\d{8}-FND-[A-Z2-9]{8}$/;

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  const body = await readBody(request);
  if (!body) return json({ error: "bad_json" }, 400);
  if (body.website) return json({ ok: true }); // honeypot
  const name = clean(body.name, 80);
  const email = clean(body.email, 120).toLowerCase();
  const faculty = clean(body.faculty, 4).toUpperCase();
  const level = clean(body.level, 20).toLowerCase();
  const cert = clean(body.cert, 40).replace(/\s+/g, "").toUpperCase();
  const evidence = clean(body.evidence, 4000);
  const language = LANGS.includes(body.language) ? body.language : "en";
  if (name.length < 2) return json({ error: "bad_name" }, 400);
  if (!validEmail(email)) return json({ error: "bad_email" }, 400);
  if (!FACULTIES[faculty]) return json({ error: "bad_faculty" }, 400);
  if (!LEVELS.includes(level)) return json({ error: "bad_level" }, 400);
  if (!CERT_RE.test(cert) || !cert.startsWith("LFG-" + faculty + "-")) {
    return json({ error: "bad_cert_faculty" }, 400);
  }
  if (evidence.length < 50) return json({ error: "evidence_too_short" }, 400);
  if (body.attest !== true) return json({ error: "attest_required" }, 400);
  const certRaw = await kv.get("cert:" + cert);
  if (!certRaw) return json({ error: "cert_not_in_registry" }, 400);
  const certRec = JSON.parse(certRaw);
  if (certRec.status && certRec.status !== "valid") {
    return json({ error: "cert_not_valid", status: certRec.status }, 400);
  }
  if (!(await rateOk(kv, request, "apply", 10))) {
    return json({ error: "rate_limited" }, 429);
  }
  const code = await newCode(kv, "APP-", "app:", 8);
  if (!code) return json({ error: "code_collision" }, 500);
  const rec = { code, name, email, faculty, level, cert, evidence, language,
    status: "queued_board_forming", date: today() };
  await kv.put("app:" + code, JSON.stringify(rec));
  return json({ ok: true, code, status: rec.status, faculty, level,
    note: "Application received into the queue. No higher certificate is issued until the named Assessment Board is published and approved. Keep your code to check status." });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  const code = clean(new URL(request.url).searchParams.get("code"), 20).toUpperCase();
  if (!/^APP-[A-Z2-9]{8}$/.test(code)) return json({ found: false, code });
  const raw = await kv.get("app:" + code);
  if (!raw) return json({ found: false, code });
  const r = JSON.parse(raw);
  return json({ found: true, code, status: r.status, faculty: r.faculty,
    level: r.level, date: r.date,
    note: r.status === "queued_board_forming"
      ? "Queued. The Assessment Board is being formed; formal assessment opens only after its named members are published and approved."
      : undefined });
}
