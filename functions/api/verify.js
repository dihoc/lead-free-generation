// GET /api/verify?code=LFG-CHD-... — look the code up in the registry.
// A code is valid only if the server issued it and it is in the registry;
// codes invented in a browser are rejected. Revoked and expired records
// report their status. Legacy LFG-EDU codes (pre-Academy CHD) still verify.
import { json, registry } from "../_lib/exam-common.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  const code = String(new URL(request.url).searchParams.get("code") || "")
    .replace(/\s+/g, "").toUpperCase();
  if (!/^LFG-(CHD|EDU|BAT|WST|GIS|RES|NPO)-\d{8}-FND-[A-Z2-9]{8}$/.test(code)) {
    return json({ valid: false, code });
  }
  const raw = await kv.get("cert:" + code);
  if (!raw) return json({ valid: false, code });
  const r = JSON.parse(raw);
  const base = { code, name: r.name, level: r.level, score: r.score,
    date: r.date, faculty: r.faculty || null,
    programme: r.programme || null, expiry: r.expiry || null,
    status: r.status || "valid",
    revoked_date: r.revoked_date || null };
  if (r.status === "suspended") {
    return json(Object.assign({ valid: false, suspended: true }, base));
  }
  if (r.status === "revoked") {
    return json(Object.assign({ valid: false, revoked: true }, base));
  }
  if (r.expiry && new Date().toISOString().slice(0, 10) > r.expiry) {
    return json(Object.assign({ valid: false, expired: true }, base));
  }
  return json(Object.assign({ valid: true }, base));
}
