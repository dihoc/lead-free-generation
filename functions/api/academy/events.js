// POST /api/academy/events — Academy Live topic proposals, event
// notifications, community and ambassador sign-ups. There is no fixed
// event calendar yet, so nothing here promises a date or a speaker;
// proposals and sign-ups are stored and answered by email.
import { json, registry, FACULTIES, LANGS, clean, validEmail, readBody,
  rateOk, newCode, today } from "../../_lib/academy-common.js";

const KINDS = ["topic", "notify", "community", "ambassador"];

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  const body = await readBody(request);
  if (!body) return json({ error: "bad_json" }, 400);
  if (body.website) return json({ ok: true }); // honeypot
  const kind = KINDS.includes(body.kind) ? body.kind : null;
  const name = clean(body.name, 80);
  const email = clean(body.email, 120).toLowerCase();
  const topic = clean(body.topic, 1000);
  const faculty = clean(body.faculty, 4).toUpperCase();
  const language = LANGS.includes(body.language) ? body.language : "en";
  if (!kind) return json({ error: "bad_kind" }, 400);
  if (name.length < 2) return json({ error: "bad_name" }, 400);
  if (!validEmail(email)) return json({ error: "bad_email" }, 400);
  if (kind === "topic" && topic.length < 10) {
    return json({ error: "topic_too_short" }, 400);
  }
  if (body.attest !== true) return json({ error: "attest_required" }, 400);
  if (!(await rateOk(kv, request, "events", 20))) {
    return json({ error: "rate_limited" }, 429);
  }
  const code = await newCode(kv, "EVT-", "event:", 8);
  if (!code) return json({ error: "code_collision" }, 500);
  const rec = { code, kind, name, email, topic,
    faculty: FACULTIES[faculty] ? faculty : null, language,
    status: "received", date: today() };
  await kv.put("event:" + code, JSON.stringify(rec));
  return json({ ok: true, code, kind, status: rec.status,
    note: "Received. Academy Live has no fixed calendar yet; we email you when a session is scheduled. No date or speaker is promised before that." });
}
