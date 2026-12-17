// Shared helpers for Academy phase-2 endpoints (17/12/2026):
// practitioner applications, cohort registration, badge, referral,
// events/community. Same KV namespace as the certificate registry
// (CERT_REGISTRY binding), separate key prefixes. Minimal personal
// data: name + email only where contact is needed, never public.
import { json, randomCodePart, registry, FACULTIES } from "./exam-common.js";

export { json, registry, FACULTIES };
export const LANGS = ["en", "vi", "zh", "hi", "es", "fr", "ar", "bn", "pt", "ru", "ur", "id"];
export const AUDIENCES = ["teachers", "parents", "officials", "enterprises", "researchers", "community"];
export const LEVELS = ["practitioner", "lead", "trainer", "advanced"];

export function clean(s, max) {
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, max || 200);
}
export function validEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 120;
}
export async function readBody(request) {
  const ct = request.headers.get("content-type") || "";
  if (ct.includes("application/x-www-form-urlencoded") ||
      ct.includes("multipart/form-data")) {
    try {
      const fd = await request.formData();
      const body = {};
      fd.forEach(function (v, k) { body[k] = v; });
      body.attest = fd.has("attest");
      return body;
    } catch (e) { return null; }
  }
  try { return await request.json(); } catch (e) { return null; }
}
// Simple per-IP daily cap. Returns true when the caller may proceed.
export async function rateOk(kv, request, bucket, cap) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  const key = "rate:" + bucket + ":" + day + ":" + ip;
  const n = parseInt((await kv.get(key)) || "0", 10);
  if (n >= cap) return false;
  await kv.put(key, String(n + 1), { expirationTtl: 90000 });
  return true;
}
export async function newCode(kv, prefix, keyPrefix, len) {
  for (let i = 0; i < 6; i++) {
    const code = prefix + randomCodePart(len || 8);
    if (!(await kv.get(keyPrefix + code))) return code;
  }
  return null;
}
export function today() { return new Date().toISOString().slice(0, 10); }
