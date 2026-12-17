// GET /api/verify?code=LFG-EDU-... — look the code up in the registry.
// A code is valid only if the server issued it and it is in the registry;
// codes invented in a browser are rejected. Revoked records report revoked.
import { json, registry } from "../_lib/exam-common.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  const code = String(new URL(request.url).searchParams.get("code") || "")
    .replace(/\s+/g, "").toUpperCase();
  if (!/^LFG-EDU-\d{8}-FND-[A-Z2-9]{8}$/.test(code)) {
    return json({ valid: false, code });
  }
  const raw = await kv.get("cert:" + code);
  if (!raw) return json({ valid: false, code });
  const r = JSON.parse(raw);
  if (r.status === "revoked") {
    return json({ valid: false, revoked: true, code, name: r.name, level: r.level, score: r.score, date: r.date });
  }
  return json({ valid: true, code, name: r.name, level: r.level, score: r.score, date: r.date });
}
