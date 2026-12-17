// Sign in with Google: server-side ID-token verification for the
// Academy learner accounts (17/12/2026). Google Identity Services on
// the dashboard sends an ID token (JWT); this module verifies it
// before any session is issued: RS256 signature against Google's
// published JWKS, iss, aud (the configured client ID), exp/iat, and
// a verified email. The client ID comes only from the
// GOOGLE_CLIENT_ID Pages environment variable -- never hard-coded.
// No token or claim beyond name/email/sub is stored or logged.
const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["accounts.google.com", "https://accounts.google.com"];
let jwksCache = { keys: null, exp: 0 };

export function googleClientId(env) {
  const v = String((env && env.GOOGLE_CLIENT_ID) || "").trim();
  return /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(v) ? v : null;
}

function b64urlToBytes(s) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function b64urlToJson(s) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));
}

async function googleKeys() {
  if (jwksCache.keys && jwksCache.exp > Date.now()) return jwksCache.keys;
  const res = await fetch(JWKS_URL, {
    headers: { Accept: "application/json" },
    cf: { cacheTtl: 3600, cacheEverything: true },
  });
  if (!res.ok) throw new Error("jwks_unavailable");
  const data = await res.json();
  const keys = Array.isArray(data && data.keys) ? data.keys : [];
  let ttl = 3600;
  const cc = res.headers.get("cache-control") || "";
  const m = /max-age=(\d+)/.exec(cc);
  if (m) ttl = Math.max(60, Math.min(86400, parseInt(m[1], 10)));
  jwksCache = { keys, exp: Date.now() + ttl * 1000 };
  return keys;
}

// Returns {sub, email, name} for a valid token, null otherwise.
export async function verifyGoogleIdToken(token, clientId) {
  try {
    if (!clientId || typeof token !== "string" ||
        token.length < 100 || token.length > 8192) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const header = b64urlToJson(parts[0]);
    if (!header || header.alg !== "RS256" ||
        typeof header.kid !== "string" || !header.kid) return null;
    const keys = await googleKeys();
    const jwk = keys.find((k) => k && k.kid === header.kid &&
      k.kty === "RSA" && typeof k.n === "string" && typeof k.e === "string");
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      "jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]),
      new TextEncoder().encode(parts[0] + "." + parts[1]));
    if (!ok) return null;
    const p = b64urlToJson(parts[1]);
    const now = Math.floor(Date.now() / 1000);
    if (!p || ISSUERS.indexOf(p.iss) === -1) return null;
    if (p.aud !== clientId) return null;
    if (typeof p.exp !== "number" || p.exp <= now - 60) return null;
    if (typeof p.iat !== "number" || p.iat > now + 300) return null;
    if (p.email_verified !== true && p.email_verified !== "true") return null;
    if (typeof p.email !== "string" || !p.email) return null;
    if (typeof p.sub !== "string" || !p.sub || p.sub.length > 255) return null;
    return {
      sub: p.sub,
      email: p.email,
      name: typeof p.name === "string" ? p.name.slice(0, 120) : "",
    };
  } catch (e) {
    return null;
  }
}
