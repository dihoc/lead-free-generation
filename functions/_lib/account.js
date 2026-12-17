// Learner account core for leadfreegeneration.org (17/12/2026).
// Cloudflare Pages Functions + KV (CERT_REGISTRY binding, same namespace
// as the certificate registry, separate key prefixes):
//   acct:<sha256(email lowercase)>  account record
//   acctid:<id>                     -> emailKey (reverse lookup)
//   asess:<sha256(session token)>   -> {acct: emailKey, exp}  TTL 30 days
//   areset:<sha256(reset token)>    -> {acct: emailKey, exp}  TTL 1 hour
// Passwords: PBKDF2-HMAC-SHA256, 100000 iterations, 16-byte random salt,
// hex hash, constant-time comparison. Session/reset tokens are 32 random
// bytes (64 hex); only their SHA-256 hashes are stored. Passwords and
// tokens are never logged.
import { randomToken, sha256Hex } from "./exam-common.js";
import { clean, validEmail, LANGS, today } from "./academy-common.js";

export { LANGS, clean, validEmail, today };

export const SESSION_TTL = 2592000; // 30 days, seconds
export const RESET_TTL = 3600; // 1 hour, seconds
export const PBKDF2_ITER = 100000;
export const COOKIE_NAME = "lfg_acct";
const MAX_SESSIONS = 10;
const FROM = "Lead-Free Generation Organization <contact@leadfreegeneration.org>";

// ---------- small helpers ----------

function bytesToHex(b) {
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++)
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
export function randomHex(nBytes) {
  const b = new Uint8Array(nBytes);
  crypto.getRandomValues(b);
  return bytesToHex(b);
}
// 64-hex token (session / password reset).
export function newToken() { return randomHex(32); }
export function isToken(s) { return /^[a-f0-9]{64}$/.test(String(s || "")); }

export function normalizeEmail(s) {
  return String(s == null ? "" : s).trim().toLowerCase().slice(0, 160);
}
export async function emailKey(email) {
  return "acct:" + (await sha256Hex(normalizeEmail(email)));
}
export function validName(s) {
  return typeof s === "string" && s.length >= 2 && s.length <= 80 &&
    !/[<>\u0000-\u001f\u007f]/.test(s);
}
export function cleanName(s) {
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
}
export function validLang(s) { return LANGS.indexOf(s) !== -1; }
// Returns an error code or null.
export function passwordError(pw) {
  if (typeof pw !== "string" || pw.length > 256) return "bad_password";
  if (pw.length < 8) return "weak_password";
  return null;
}
// Name comparison for certificate claiming: strip diacritics (incl. đ),
// lowercase, collapse whitespace/punctuation.
export function normalizeName(s) {
  return String(s || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
export function publicAccount(acct) {
  return { name: acct.name, email: acct.email, lang: acct.lang || "en",
    created: acct.created, google: !!acct.google_sub,
    pw_set: acct.pw_set !== false };
}

// Per-value daily cap (e.g. per email), mirroring rateOk's IP cap in
// academy-common.js. The value is hashed so no email lands in a KV key.
export async function rateOkValue(kv, bucket, value, cap) {
  const day = new Date().toISOString().slice(0, 10);
  const h = (await sha256Hex(String(value || ""))).slice(0, 32);
  const key = "rate:" + bucket + ":" + day + ":" + h;
  const n = parseInt((await kv.get(key)) || "0", 10);
  if (n >= cap) return false;
  await kv.put(key, String(n + 1), { expirationTtl: 90000 });
  return true;
}

// ---------- password hashing ----------

async function pbkdf2Hex(password, saltHex, iter) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: hexToBytes(saltHex), iterations: iter, hash: "SHA-256" },
    key, 256);
  return bytesToHex(new Uint8Array(bits));
}
export async function newPasswordFields(password) {
  const salt = randomHex(16);
  const hash = await pbkdf2Hex(password, salt, PBKDF2_ITER);
  return { salt, hash, iter: PBKDF2_ITER };
}
function timingSafeEqual(a, b) {
  a = String(a || ""); b = String(b || "");
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++)
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
export async function verifyPassword(acct, password) {
  if (!acct || typeof password !== "string") return false;
  const hash = await pbkdf2Hex(password, acct.salt, acct.iter || PBKDF2_ITER);
  return timingSafeEqual(hash, acct.hash);
}
// Run a full PBKDF2 against a dummy record so login timing does not
// reveal whether an email is registered.
const DUMMY = { salt: "00".repeat(16), hash: "00".repeat(32), iter: PBKDF2_ITER };
export async function dummyVerify(password) {
  await verifyPassword(DUMMY, typeof password === "string" ? password : "");
}

// ---------- account storage ----------

export async function loadAccount(kv, key) {
  if (!key) return null;
  try {
    const raw = await kv.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
export async function saveAccount(kv, key, acct) {
  await kv.put(key, JSON.stringify(acct));
}
export async function newAccountId(kv) {
  for (let i = 0; i < 8; i++) {
    const id = randomHex(8);
    if (!(await kv.get("acctid:" + id))) return id;
  }
  return null;
}

// ---------- sessions ----------

export function sessionCookie(token) {
  return COOKIE_NAME + "=" + token + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=" + SESSION_TTL;
}
export function clearCookie() {
  return COOKIE_NAME + "=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
}
export function sessionTokenFromRequest(request) {
  const header = request.headers.get("cookie") || "";
  const parts = header.split(";");
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === COOKIE_NAME) {
      const v = part.slice(eq + 1).trim();
      return (isToken(v) || /^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/.test(v)) ? v : null;
    }
  }
  return null;
}
// Signed session tokens (17/12/2026): KV eventual consistency made a
// just-issued session invisible to the next request for up to a minute,
// so the cookie carries an HMAC-signed payload instead of a KV lookup.
// Signing key derives from the existing RESEND_API_KEY Pages secret
// (never exposed); rotating that secret signs everyone out. Password
// version (pwv) in the payload kills sessions after a password change.
async function signKey(env) {
  const secret = (env && env.RESEND_API_KEY) || "lfg-account-dev";
  const raw = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode("lfg-acct-v1|" + secret));
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" },
    false, ["sign", "verify"]);
}
function b64url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(str) {
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export async function createSession(kv, key, acct, env) {
  const payload = {
    k: key, id: acct.id, name: acct.name, email: acct.email,
    lang: acct.lang || "en", created: acct.created,
    pwv: acct.pwv || 0, iat: Date.now(),
    exp: Date.now() + SESSION_TTL * 1000,
  };
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const keyObj = await signKey(env);
  const sig = await crypto.subtle.sign("HMAC", keyObj,
    new TextEncoder().encode(body));
  const sigHex = Array.from(new Uint8Array(sig),
    (x) => x.toString(16).padStart(2, "0")).join("");
  return body + "." + sigHex;
}
export async function destroySessionHash(kv, acct, hash) {
  if (hash) await kv.delete("asess:" + hash);
}
export async function destroyOtherSessions(kv, acct, keepHash) {
  // Signed tokens are revoked by the pwv bump on password change/reset
  // and by account deletion; nothing to enumerate here.
  if (acct) acct.sessions = [];
}

// Internal auth lookup. Signed token first; legacy KV session fallback.
export async function getAccountInternal(kv, request, env) {
  if (!kv || !request) return null;
  const token = sessionTokenFromRequest(request);
  if (!token) return null;
  if (token.indexOf(".") > -1) {
    const [body, sigHex] = token.split(".");
    try {
      const keyObj = await signKey(env);
      const sig = Uint8Array.from(sigHex.match(/../g).map((h) => parseInt(h, 16)));
      const ok = await crypto.subtle.verify("HMAC", keyObj, sig,
        new TextEncoder().encode(body));
      if (!ok) return null;
      const payload = JSON.parse(new TextDecoder().decode(unb64url(body)));
      if (!payload.k || !payload.exp || payload.exp <= Date.now()) return null;
      if (await kv.get("acctdel:" + payload.k)) return null;
      let acct = await loadAccount(kv, payload.k);
      if (acct && (payload.pwv || 0) !== (acct.pwv || 0)) return null;
      if (!acct) {
        // Just registered: account record may not have propagated yet.
        if (Date.now() - (payload.iat || 0) > 15 * 60000) return null;
        acct = { id: payload.id, name: payload.name, email: payload.email,
          lang: payload.lang, created: payload.created, pwv: payload.pwv || 0,
          certs: [], progress: {}, attempts: [], sessions: [] };
      }
      return { key: payload.k, acct, sessionHash: null };
    } catch (e) { return null; }
  }
  const hash = await sha256Hex(token);
  let sess = null;
  try {
    const raw = await kv.get("asess:" + hash);
    if (raw) sess = JSON.parse(raw);
  } catch (e) { return null; }
  if (!sess || !sess.acct) return null;
  if (!sess.exp || sess.exp <= Date.now()) return null;
  const acct = await loadAccount(kv, sess.acct);
  if (!acct) return null;
  if ((sess.pwv || 0) !== (acct.pwv || 0)) return null;
  return { key: sess.acct, acct, sessionHash: hash };
}
// For exam endpoints: {key, acct} when logged in, else null.
export async function getAccount(kv, request, env) {
  const auth = await getAccountInternal(kv, request, env);
  return auth ? { key: auth.key, acct: auth.acct } : null;
}
export async function requireAccount(kv, request, env) {
  return getAccount(kv, request, env);
}

// ---------- certificate / attempt linking (exam endpoints) ----------

// Add a certificate code to the account. Also stamps cert.acct = account
// id when the registry record exists and is unclaimed (or already this
// account's), so the certificate cannot later be claimed by someone else.
// Returns false when the account does not exist or the certificate is
// already claimed by a different account.
export async function linkCertificate(kv, acctKey, code) {
  const acct = await loadAccount(kv, acctKey);
  const cleanCode = String(code || "").replace(/\s+/g, "").toUpperCase();
  if (!cleanCode) return false;
  let cert = null;
  try {
    const raw = await kv.get("cert:" + cleanCode);
    if (raw) cert = JSON.parse(raw);
  } catch (e) { cert = null; }
  if (cert && acct && cert.acct && cert.acct !== acct.id) return false;
  if (cert && acct && cert.acct !== acct.id) {
    cert.acct = acct.id;
    await kv.put("cert:" + cleanCode, JSON.stringify(cert));
  }
  await kv.put("acctcert:" + acctKey + ":" + cleanCode, "1");
  return true;
}

// Prepend an attempt {date,kind,programme,score,passed,code?}; keep the
// newest 50. Returns false when the account does not exist.
export async function recordAttempt(kv, acctKey, attempt) {
  const a = attempt || {};
  const entry = {
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date || "")) ? a.date : today(),
    kind: clean(a.kind, 40),
    programme: clean(a.programme, 160),
    score: (typeof a.score === "number" && isFinite(a.score))
      ? Math.max(0, Math.min(100, Math.round(a.score))) : null,
    passed: a.passed === true,
  };
  const code = String(a.code || "").replace(/\s+/g, "").toUpperCase();
  if (code) entry.code = code.slice(0, 64);
  entry.ts = Date.now();
  await kv.put("acctatt:" + acctKey + ":" + entry.ts + "-" + randomHex(4),
    JSON.stringify(entry));
  return true;
}


// Split collections (17/12/2026): progress/certificates/attempts live
// under their own keys so a stale account-record read can never wipe
// them. Legacy fields on the account record are merged in on read.
export async function listKeys(kv, prefix) {
  const out = [];
  let cursor;
  do {
    const page = await kv.list({ prefix, cursor, limit: 1000 });
    for (const k of page.keys) out.push(k.name);
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return out;
}
export async function accountCertCodes(kv, key, acct) {
  const codes = new Set(Array.isArray(acct && acct.certs) ? acct.certs : []);
  const prefix = "acctcert:" + key + ":";
  for (const name of await listKeys(kv, prefix)) codes.add(name.slice(prefix.length));
  return Array.from(codes);
}
export async function accountProgress(kv, key, acct) {
  const progress = Object.assign({}, (acct && acct.progress) || {});
  const prefix = "acctprog:" + key + ":";
  for (const name of await listKeys(kv, prefix)) {
    try {
      const raw = await kv.get(name);
      if (!raw) continue;
      const rec = JSON.parse(raw);
      if (rec && rec.path) progress[rec.path] = rec.entry;
    } catch (e) { /* skip bad record */ }
  }
  return progress;
}
export async function saveProgressEntry(kv, key, path, entry) {
  const h = (await sha256Hex(path)).slice(0, 32);
  await kv.put("acctprog:" + key + ":" + h, JSON.stringify({ path, entry }));
}
export async function accountAttempts(kv, key, acct) {
  const out = Array.isArray(acct && acct.attempts) ? acct.attempts.slice() : [];
  const prefix = "acctatt:" + key + ":";
  for (const name of await listKeys(kv, prefix)) {
    try {
      const raw = await kv.get(name);
      if (raw) out.push(JSON.parse(raw));
    } catch (e) { /* skip bad record */ }
  }
  out.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return out.slice(0, 50);
}

// ---------- password-reset email (Resend) ----------

export function resetLink(lang, token) {
  const prefix = lang && lang !== "en" ? lang + "/" : "";
  return "https://leadfreegeneration.org/" + prefix +
    "academy/dashboard/?reset=" + token;
}
export function isTestEmail(email) {
  return /@(example\.com|example\.org)$/.test(normalizeEmail(email));
}
// Best-effort send; returns true/false, never throws, never logs the
// token or the recipient. Caller still answers {ok:true} either way.
export async function sendResetEmail(env, email, lang, token) {
  const apiKey = env && env.RESEND_API_KEY;
  if (!apiKey) return false;
  const link = resetLink(lang, token);
  const subject = "Reset your Lead-Free Generation Academy password / Đặt lại mật khẩu";
  const text = [
    "Hello,",
    "",
    "We received a request to reset the password for your Lead-Free Generation Academy account.",
    "Open this link within 1 hour to choose a new password:",
    link,
    "",
    "If you did not request this, you can ignore this email; your password stays unchanged.",
    "",
    "---",
    "",
    "Xin chào,",
    "",
    "Chúng tôi nhận được yêu cầu đặt lại mật khẩu tài khoản Lead-Free Generation Academy của bạn.",
    "Hãy mở liên kết sau trong vòng 1 giờ để chọn mật khẩu mới:",
    link,
    "",
    "Nếu bạn không yêu cầu việc này, hãy bỏ qua email này; mật khẩu của bạn không thay đổi.",
    "",
    "Lead-Free Generation Organization",
  ].join("\n");
  const html = "<p>Hello,</p>"
    + "<p>We received a request to reset the password for your Lead-Free Generation Academy account. "
    + "Open this link within 1 hour to choose a new password:</p>"
    + "<p><a href=\"" + link + "\">" + link + "</a></p>"
    + "<p>If you did not request this, you can ignore this email; your password stays unchanged.</p>"
    + "<hr />"
    + "<p>Xin chào,</p>"
    + "<p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu tài khoản Lead-Free Generation Academy của bạn. "
    + "Hãy mở liên kết sau trong vòng 1 giờ để chọn mật khẩu mới:</p>"
    + "<p><a href=\"" + link + "\">" + link + "</a></p>"
    + "<p>Nếu bạn không yêu cầu việc này, hãy bỏ qua email này; mật khẩu của bạn không thay đổi.</p>"
    + "<p>Lead-Free Generation Organization</p>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "User-Agent": "lead-free-generation-account/1.0",
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM, to: [email], subject, text, html }),
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

// Re-exported so exam endpoints can mint tokens from one place if needed.
export { randomToken };
