// Local test for ../affiliate.js with a stub KV. Fake data only.
// Run: node functions/api/network/_tests/affiliate.test.mjs
// (Underscore folder: Cloudflare Pages does not route it as a function.)
import { onRequestPost, onRequestGet } from "../affiliate.js";

function stubKv() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async list({ prefix }) {
      const keys = [...map.keys()]
        .filter((k) => k.startsWith(prefix || ""))
        .sort()
        .map((name) => ({ name }));
      return { keys, list_complete: true, cursor: null };
    },
  };
}

const kv = stubKv();
const env = { CERT_REGISTRY: kv };
const BASE = "https://leadfreegeneration.org/api/network/affiliate";
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log("PASS", name); }
  else { failed++; console.log("FAIL", name, extra ?? ""); }
}
async function postJson(body) {
  const res = await onRequestPost({ env, request: new Request(BASE, {
    method: "POST",
    headers: { "content-type": "application/json",
      accept: "application/json", "CF-Connecting-IP": "203.0.113.7" },
    body: JSON.stringify(body),
  }) });
  return { status: res.status, data: await res.json() };
}
async function postForm(fields) {
  const res = await onRequestPost({ env, request: new Request(BASE, {
    method: "POST", redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded",
      accept: "text/html", "CF-Connecting-IP": "203.0.113.8",
      referer: "https://leadfreegeneration.org/network/affiliates/" },
    body: new URLSearchParams(fields).toString(),
  }) });
  return { status: res.status, location: res.headers.get("location") };
}
async function get(qs) {
  const res = await onRequestGet({ env,
    request: new Request(BASE + qs) });
  return { status: res.status, data: await res.json() };
}

const valid = {
  org: "Example Community Health Group", tier: "community",
  country: "Vietnam", contact_name: "Example Contact",
  contact_email: "contact@example.org",
  website: "https://example.org", field: "Child health education",
  commitments: true, conflicts: "none", public_consent: true,
  language: "vi", website_hp: "",
};

// Public register starts empty.
let r = await get("?list=public");
check("list public empty at start", r.data.count === 0 &&
  r.data.affiliates.length === 0, JSON.stringify(r.data));

// Valid registration.
r = await postJson(valid);
check("valid registration ok", r.status === 200 && r.data.ok === true,
  JSON.stringify(r));
check("code format AFF-XXXXXXXX", /^AFF-[A-Z2-9]{8}$/.test(r.data.code),
  r.data.code);
check("status pending, no promise in note", r.data.status === "pending" &&
  /does not guarantee approval, funding or endorsement/.test(r.data.note),
  r.data.note);
const code = r.data.code;
const stored = JSON.parse(kv.map.get("affiliate:" + code));
check("stored under affiliate: prefix, pending, dated",
  stored.status === "pending" && /^\d{4}-\d{2}-\d{2}$/.test(stored.date) &&
  stored.public_consent === true && stored.contact_email ===
  "contact@example.org", JSON.stringify(stored));

// Status lookup for the real code; contact details stay private.
r = await get("?code=" + code);
check("status lookup found/pending", r.data.found === true &&
  r.data.status === "pending" && r.data.tier === "community" &&
  r.data.org === valid.org && !("contact_email" in r.data),
  JSON.stringify(r.data));

// Fake and malformed codes.
r = await get("?code=AFF-ZZZZZZZZ");
check("fake code found:false", r.data.found === false, JSON.stringify(r.data));
r = await get("?code=not-a-code");
check("malformed code found:false", r.data.found === false,
  JSON.stringify(r.data));

// Pending affiliate is not in the public register, has no badge.
r = await get("?list=public");
check("list public still 0 while pending", r.data.count === 0,
  JSON.stringify(r.data));
r = await get("?badge=" + code);
check("badge refused while pending", r.data.found === false &&
  r.data.badge === false && r.data.status === "not_approved",
  JSON.stringify(r.data));
r = await get("?badge=AFF-ZZZZZZZZ");
check("badge fake code not_found", r.data.found === false &&
  r.data.status === "not_found", JSON.stringify(r.data));

// Industry without a plan (and without activity) is refused.
r = await postJson({ ...valid, tier: "industry",
  contact_email: "plant@example.org",
  industry_activity: "Battery collection and transport" });
check("industry missing plan refused", r.status === 400 &&
  r.data.error === "industry_plan_required", JSON.stringify(r));
r = await postJson({ ...valid, tier: "industry",
  contact_email: "plant@example.org",
  industry_plan: "Cut lead emissions 30% by 2028, measured quarterly." });
check("industry missing activity refused", r.status === 400 &&
  r.data.error === "industry_activity_required", JSON.stringify(r));
r = await postJson({ ...valid, tier: "industry",
  contact_email: "plant@example.org",
  industry_activity: "Battery collection and transport",
  industry_plan: "Cut lead emissions 30% by 2028, measured quarterly." });
check("industry with activity+plan accepted pending",
  r.data.ok === true && r.data.status === "pending", JSON.stringify(r));

// Commitments checkbox is mandatory; bad tier/email refused.
r = await postJson({ ...valid, commitments: false });
check("no commitments refused", r.status === 400 &&
  r.data.error === "commitments_required", JSON.stringify(r));
r = await postJson({ ...valid, tier: "member" });
check("bad tier refused", r.status === 400 && r.data.error === "bad_tier",
  JSON.stringify(r));
r = await postJson({ ...valid, contact_email: "not-an-email" });
check("bad email refused", r.status === 400 &&
  r.data.error === "bad_contact_email", JSON.stringify(r));

// Honeypot pretends success and stores nothing.
const before = [...kv.map.keys()].filter((k) =>
  k.startsWith("affiliate:")).length;
r = await postJson({ ...valid, website_hp: "http://spam.example" });
const after = [...kv.map.keys()].filter((k) =>
  k.startsWith("affiliate:")).length;
check("honeypot fake-ok, nothing stored", r.data.ok === true &&
  !r.data.code && after === before, JSON.stringify(r.data));

// No-JS form POST: 303 back to the join page carrying the code.
r = await postForm({ org: "Example School Network", tier: "education",
  country: "Vietnam", contact_name: "Example Teacher",
  contact_email: "school@example.org", website: "example.org/schools",
  field: "Lead-safe schools", commitments: "on", conflicts: "none",
  language: "en", website_hp: "" });
const loc = new URL(r.location);
check("no-JS form redirects 303 with code", r.status === 303 &&
  loc.hostname === "leadfreegeneration.org" &&
  loc.searchParams.get("affiliate") === "pending" &&
  /^AFF-[A-Z2-9]{8}$/.test(loc.searchParams.get("code") || ""),
  r.location);
const formRec = JSON.parse(kv.map.get(
  "affiliate:" + loc.searchParams.get("code")));
check("no-JS record: consent absent = false, commitments true",
  formRec.public_consent === false && formRec.commitments === true,
  JSON.stringify(formRec));

// No-JS failure redirects with a reason, no personal data.
r = await postForm({ org: "Example Plant", tier: "industry",
  country: "Vietnam", contact_name: "Example Manager",
  contact_email: "plant@example.org", field: "Recycling",
  commitments: "on", conflicts: "none",
  industry_activity: "Battery recycling" });
check("no-JS industry missing plan redirects failed",
  r.status === 303 && r.location.includes("affiliate=failed") &&
  r.location.includes("reason=industry_plan_required") &&
  !r.location.includes("plant%40example.org"), r.location);

// Seeded approved records: public list shows consenting approved only,
// badge works only for approved.
const seed = (c, over) => kv.map.set("affiliate:" + c, JSON.stringify({
  code: c, org: "Seeded " + c, tier: "community", country: "Vietnam",
  field: "Testing", status: "approved", public_consent: true,
  date: "2026-12-17", approved_date: "2026-12-20", expiry: "2027-12-20",
  ...over }));
seed("AFF-AAAA2222", {});
seed("AFF-BBBB3333", { public_consent: false });
seed("AFF-CCCC4444", { status: "suspended" });
r = await get("?list=public");
check("list public = approved + consent only", r.data.count === 1 &&
  r.data.affiliates[0].code === "AFF-AAAA2222" &&
  r.data.affiliates[0].year === 2026 &&
  !("contact_email" in r.data.affiliates[0]), JSON.stringify(r.data));
r = await get("?badge=AFF-AAAA2222");
check("badge for approved", r.data.found === true && r.data.badge === true &&
  r.data.year === 2026 &&
  r.data.verify_url.endsWith("/network/affiliates/?code=AFF-AAAA2222"),
  JSON.stringify(r.data));
r = await get("?badge=AFF-CCCC4444");
check("badge refused when suspended", r.data.found === false &&
  r.data.status === "not_approved" &&
  r.data.affiliate_status === "suspended", JSON.stringify(r.data));
r = await get("?code=AFF-AAAA2222");
check("approved status + expiry returned", r.data.found === true &&
  r.data.status === "approved" && r.data.expiry === "2027-12-20",
  JSON.stringify(r.data));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
