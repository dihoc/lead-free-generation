// Shared helpers for the official examination endpoints (17/12/2026).
// Grading and certificate issuing happen on the server only. The official
// question bank (exam-bank.js) is never sent to the browser with answers;
// the public mock bank is a separate set of questions.
export function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

export function randomToken() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function randomCodePart(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => CODE_CHARS[x % CODE_CHARS.length]).join("");
}

export function registry(env) {
  return env && env.CERT_REGISTRY ? env.CERT_REGISTRY : null;
}

export async function sha256Hex(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, "0")).join("");
}

// Academy faculties (17/12/2026): code -> certificate programme.
export const FACULTIES = {"CHD": {"name": "Child Health & Lead Poisoning Prevention", "accent": "#16283f"}, "EDU": {"name": "Community Education & Lead-Safe Schools", "accent": "#1e4d3a"}, "BAT": {"name": "Lead Battery Life Cycle, Safe Recycling & Occupational Safety", "accent": "#3a3a3a"}, "WST": {"name": "Waste Management, EPR & Local Environmental Policy", "accent": "#5a3d1e"}, "GIS": {"name": "Data, GIS & Environmental Exposure Monitoring", "accent": "#0f4c4c"}, "RES": {"name": "Scientific Research, Writing & Evidence Communication", "accent": "#3d2b56"}, "NPO": {"name": "Nonprofit Leadership, Ethical Fundraising & Programme Management", "accent": "#5c1f2e"}};
