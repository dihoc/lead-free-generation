// GET /api/academy/badge?code=LFG-XXX-... — digital badge data tied to
// a real registry certificate. A badge exists only for a valid,
// unexpired, unrevoked certificate; anything else returns its status
// and no badge.
import { json, registry, clean } from "../../_lib/academy-common.js";

const CERT_RE = /^LFG-(CHD|EDU|BAT|WST|GIS|RES|NPO)-\d{8}-FND-[A-Z2-9]{8}$/;

export async function onRequestGet(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  const code = clean(new URL(request.url).searchParams.get("code"), 40)
    .replace(/\s+/g, "").toUpperCase();
  if (!CERT_RE.test(code)) return json({ badge: false, code, status: "not_found" });
  const raw = await kv.get("cert:" + code);
  if (!raw) return json({ badge: false, code, status: "not_found" });
  const r = JSON.parse(raw);
  const status = r.status || "valid";
  const expired = r.expiry && new Date().toISOString().slice(0, 10) > r.expiry;
  if (status !== "valid" || expired) {
    return json({ badge: false, code, status: expired ? "expired" : status,
      expiry: r.expiry || null, revoked_date: r.revoked_date || null });
  }
  const verifyUrl = "https://leadfreegeneration.org/verify/?code=" + code;
  const badgeUrl = "https://leadfreegeneration.org/academy/badge/?code=" + code;
  return json({ badge: true, code, name: r.name, level: r.level || "Foundation",
    faculty: r.faculty || null, programme: r.programme || null,
    date: r.date, expiry: r.expiry || null, status: "valid",
    verify_url: verifyUrl, badge_url: badgeUrl,
    share_text: "I earned the " + (r.level || "Foundation") +
      " Certificate in " + (r.programme || "Lead-Free Generation Academy") +
      " from Lead-Free Generation Academy (free, verifiable): " + badgeUrl,
    linkedin_share: "https://www.linkedin.com/sharing/share-offsite/?url=" +
      encodeURIComponent(badgeUrl) });
}
