// POST /api/account — learner accounts for the Academy dashboard
// (17/12/2026). Single endpoint, JSON body {action, ...}. Every action
// except "me" requires header X-LFG-Account: 1 (CSRF guard; the session
// cookie is SameSite=Lax + HttpOnly + Secure). Account/session/reset
// storage lives in _lib/account.js (KV binding CERT_REGISTRY).
// Actions: register, login, logout, me, google_config, google_login,
// update_profile,
// change_password, delete_account, forgot, reset, progress_save,
// claim_cert. Passwords and tokens are never logged.
import { json, registry, sha256Hex } from "../_lib/exam-common.js";
import { rateOk } from "../_lib/academy-common.js";
import { googleClientId, verifyGoogleIdToken } from "../_lib/google-auth.js";
import {
  validEmail, today, normalizeEmail, emailKey, cleanName,
  validName, validLang, passwordError, normalizeName, publicAccount,
  rateOkValue, newPasswordFields, verifyPassword, dummyVerify,
  loadAccount, saveAccount, newAccountId, sessionCookie, clearCookie,
  createSession, destroySessionHash, destroyOtherSessions,
  getAccountInternal, sessionTokenFromRequest, newToken, isToken,
  accountCertCodes, accountProgress, saveProgressEntry, accountAttempts,
  listKeys,
  RESET_TTL, isTestEmail, sendResetEmail,
} from "../_lib/account.js";

function respond(data, status, cookie) {
  const r = json(data, status);
  if (cookie) r.headers.append("Set-Cookie", cookie);
  return r;
}
function err(code, status) { return json({ error: code }, status || 400); }

async function register(kv, request, body, env) {
  if (!(await rateOk(kv, request, "acct-register", 10)))
    return err("rate_limited", 429);
  const name = cleanName(body.name);
  if (!validName(name)) return err("bad_name");
  const email = normalizeEmail(body.email);
  if (!validEmail(email)) return err("bad_email");
  const pwErr = passwordError(body.password);
  if (pwErr) return err(pwErr);
  let lang = "en";
  if (body.lang != null) {
    if (!validLang(body.lang)) return err("bad_lang");
    lang = body.lang;
  }
  const key = await emailKey(email);
  if (await loadAccount(kv, key)) return err("email_taken", 409);
  const id = await newAccountId(kv);
  if (!id) return err("server_error", 500);
  const pw = await newPasswordFields(body.password);
  const acct = {
    id, name, email, salt: pw.salt, hash: pw.hash, iter: pw.iter,
    created: today(), lang, certs: [], progress: {}, attempts: [],
    sessions: [], pw_set: true,
  };
  const token = await createSession(kv, key, acct, env);
  await saveAccount(kv, key, acct);
  await kv.put("acctid:" + id, key);
  await kv.delete("acctdel:" + key);
  return respond({ ok: true, logged_in: true, account: publicAccount(acct) }, 200,
    sessionCookie(token));
}

async function login(kv, request, body, env) {
  const email = normalizeEmail(body.email);
  if (!(await rateOk(kv, request, "acct-login", 30)) ||
      !(await rateOkValue(kv, "acct-login-email", email, 10)))
    return err("rate_limited", 429);
  const key = await emailKey(email);
  const acct = validEmail(email) ? await loadAccount(kv, key) : null;
  if (!acct) {
    await dummyVerify(body.password);
    return err("invalid_credentials", 401);
  }
  if (!(await verifyPassword(acct, body.password)))
    return err("invalid_credentials", 401);
  const token = await createSession(kv, key, acct, env);
  return respond({ ok: true, logged_in: true, account: publicAccount(acct) }, 200,
    sessionCookie(token));
}

// Public config for the dashboard: only the (public) Google client
// ID, or null when GOOGLE_CLIENT_ID is not configured yet -- the
// frontend then hides the Google button entirely.
function googleConfig(env) {
  return json({ client_id: googleClientId(env) });
}

// Sign in with Google: verify the ID token server-side, then sign in
// to the existing account with the same verified email (linking the
// Google subject id) or create a new account. Google-created
// accounts get an unusable random password hash (pw_set: false) --
// the learner can set a real password later, or keep using Google.
async function googleLogin(kv, request, body, env) {
  const clientId = googleClientId(env);
  if (!clientId) return err("google_not_configured", 503);
  if (!(await rateOk(kv, request, "acct-google-login", 30)))
    return err("rate_limited", 429);
  const claims = await verifyGoogleIdToken(body.credential, clientId);
  if (!claims) return err("google_invalid", 401);
  const email = normalizeEmail(claims.email);
  if (!validEmail(email)) return err("google_invalid", 401);
  let lang = "en";
  if (body.lang != null) {
    if (!validLang(body.lang)) return err("bad_lang");
    lang = body.lang;
  }
  const key = await emailKey(email);
  let acct = await loadAccount(kv, key);
  if (acct) {
    if (acct.google_sub && acct.google_sub !== claims.sub)
      return err("google_mismatch", 409);
    if (!acct.google_sub) {
      acct.google_sub = claims.sub;
      await saveAccount(kv, key, acct);
    }
  } else {
    const id = await newAccountId(kv);
    if (!id) return err("server_error", 500);
    let name = cleanName(claims.name);
    if (!validName(name)) name = cleanName(email.split("@")[0]);
    if (!validName(name)) name = "Learner";
    const pw = await newPasswordFields(newToken());
    acct = {
      id, name, email, salt: pw.salt, hash: pw.hash, iter: pw.iter,
      created: today(), lang, certs: [], progress: {}, attempts: [],
      sessions: [], pw_set: false, google_sub: claims.sub,
    };
    const token = await createSession(kv, key, acct, env);
    await saveAccount(kv, key, acct);
    await kv.put("acctid:" + id, key);
    await kv.delete("acctdel:" + key);
    return respond({ ok: true, logged_in: true, account: publicAccount(acct) }, 200,
      sessionCookie(token));
  }
  const token = await createSession(kv, key, acct, env);
  return respond({ ok: true, logged_in: true, account: publicAccount(acct) }, 200,
    sessionCookie(token));
}

async function logout(kv, request, env) {
  const auth = await getAccountInternal(kv, request, env);
  if (auth) {
    await destroySessionHash(kv, auth.acct, auth.sessionHash);
  } else {
    // Still drop a stray/expired session record if one was presented.
    const token = sessionTokenFromRequest(request);
    if (token) await kv.delete("asess:" + (await sha256Hex(token)));
  }
  return respond({ ok: true }, 200, clearCookie());
}

async function me(kv, request, env) {
  const auth = await getAccountInternal(kv, request, env);
  if (!auth) return json({ ok: true, logged_in: false });
  const acct = auth.acct;
  const codes = await accountCertCodes(kv, auth.key, acct);
  const records = await Promise.all(codes.map(async (code) => {
    try {
      const raw = await kv.get("cert:" + code);
      if (!raw) return null;
      const rec = JSON.parse(raw);
      delete rec.acct; // internal linkage field, never exposed
      return Object.assign({}, rec, { code });
    } catch (e) { return null; }
  }));
  return json({
    ok: true, logged_in: true, account: publicAccount(acct),
    progress: await accountProgress(kv, auth.key, acct),
    attempts: await accountAttempts(kv, auth.key, acct),
    certificates: records.filter(Boolean),
  });
}

async function updateProfile(kv, request, body, env) {
  const auth = await getAccountInternal(kv, request, env);
  if (!auth) return err("not_logged_in", 401);
  const hasName = Object.prototype.hasOwnProperty.call(body, "name");
  const hasLang = Object.prototype.hasOwnProperty.call(body, "lang");
  if (!hasName && !hasLang) return err("bad_request");
  if (hasName) {
    const name = cleanName(body.name);
    if (!validName(name)) return err("bad_name");
    // Note: names on already-issued certificates do not change.
    auth.acct.name = name;
  }
  if (hasLang) {
    if (!validLang(body.lang)) return err("bad_lang");
    auth.acct.lang = body.lang;
  }
  await saveAccount(kv, auth.key, auth.acct);
  return json({ ok: true, account: publicAccount(auth.acct) });
}

async function changePassword(kv, request, body, env) {
  const auth = await getAccountInternal(kv, request, env);
  if (!auth) return err("not_logged_in", 401);
  const pwErr = passwordError(body.next);
  if (pwErr) return err(pwErr);
  // Google-created accounts have no password yet: setting the first
  // one needs no current password (the session already proves who).
  if (auth.acct.pw_set !== false &&
      !(await verifyPassword(auth.acct, body.current)))
    return err("invalid_credentials", 401);
  const pw = await newPasswordFields(body.next);
  auth.acct.salt = pw.salt; auth.acct.hash = pw.hash; auth.acct.iter = pw.iter;
  auth.acct.pw_set = true;
  auth.acct.pwv = (auth.acct.pwv || 0) + 1;
  await destroyOtherSessions(kv, auth.acct, null);
  const token = await createSession(kv, auth.key, auth.acct, env);
  await saveAccount(kv, auth.key, auth.acct);
  return respond({ ok: true }, 200, sessionCookie(token));
}

async function deleteAccount(kv, request, body, env) {
  const auth = await getAccountInternal(kv, request, env);
  if (!auth) return err("not_logged_in", 401);
  if (auth.acct.pw_set !== false &&
      !(await verifyPassword(auth.acct, body.password)))
    return err("invalid_credentials", 401);
  const acct = auth.acct;
  // Certificates stay in the public registry; only the account linkage
  // is removed so they can be claimed again by a future account.
  const codes = await accountCertCodes(kv, auth.key, acct);
  for (const code of codes) {
    try {
      const raw = await kv.get("cert:" + code);
      if (!raw) continue;
      const rec = JSON.parse(raw);
      if (rec.acct === acct.id) {
        delete rec.acct;
        await kv.put("cert:" + code, JSON.stringify(rec));
      }
    } catch (e) { /* a bad record must not block deletion */ }
  }
  for (const prefix of ["acctcert:", "acctprog:", "acctatt:"]) {
    for (const name of await listKeys(kv, prefix + auth.key + ":"))
      await kv.delete(name);
  }
  await destroyOtherSessions(kv, acct, null);
  if (acct.id) await kv.delete("acctid:" + acct.id);
  await kv.put("acctdel:" + auth.key, "1", { expirationTtl: 31 * 86400 });
  await kv.delete(auth.key);
  return respond({ ok: true }, 200, clearCookie());
}

async function forgot(kv, request, body, env) {
  const email = normalizeEmail(body.email);
  if (!(await rateOk(kv, request, "acct-forgot", 5)) ||
      !(await rateOkValue(kv, "acct-forgot-email", email, 3)))
    return err("rate_limited", 429);
  // Always {ok:true} from here: never reveal whether the email exists.
  if (!validEmail(email)) return json({ ok: true });
  const key = await emailKey(email);
  const acct = await loadAccount(kv, key);
  if (!acct) return json({ ok: true });
  const lang = validLang(body.lang) ? body.lang : (acct.lang || "en");
  const token = newToken();
  const hash = await sha256Hex(token);
  await kv.put("areset:" + hash,
    JSON.stringify({ acct: key, exp: Date.now() + RESET_TTL * 1000 }),
    { expirationTtl: RESET_TTL });
  // Test exception: example.com/.org accounts never receive real mail;
  // the token is returned so automated tests can complete the flow.
  if (isTestEmail(email)) return json({ ok: true, test_reset_token: token });
  await sendResetEmail(env, email, lang, token);
  return json({ ok: true });
}

async function reset(kv, request, body, env) {
  const pwErr = passwordError(body.password);
  if (pwErr) return err(pwErr);
  if (!isToken(body.token)) return err("invalid_token");
  const hash = await sha256Hex(body.token);
  let rec = null;
  try {
    const raw = await kv.get("areset:" + hash);
    if (raw) rec = JSON.parse(raw);
  } catch (e) { rec = null; }
  if (!rec || !rec.acct || !rec.exp || rec.exp <= Date.now()) {
    await kv.delete("areset:" + hash);
    return err("invalid_token");
  }
  const acct = await loadAccount(kv, rec.acct);
  await kv.delete("areset:" + hash); // single use, whatever happens next
  if (!acct) return err("invalid_token");
  const pw = await newPasswordFields(body.password);
  acct.salt = pw.salt; acct.hash = pw.hash; acct.iter = pw.iter;
  acct.pw_set = true;
  acct.pwv = (acct.pwv || 0) + 1;
  await destroyOtherSessions(kv, acct, null);
  const token = await createSession(kv, rec.acct, acct, env);
  await saveAccount(kv, rec.acct, acct);
  return respond({ ok: true, logged_in: true, account: publicAccount(acct) }, 200,
    sessionCookie(token));
}

const PROGRESS_FLAGS = ["practice", "official", "portfolio"];
function validProgressEntry(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  if (!Array.isArray(v.done) || v.done.length > 50) return false;
  for (const n of v.done)
    if (!Number.isInteger(n) || n < 0 || n > 99) return false;
  for (const f of PROGRESS_FLAGS)
    if (v[f] != null && typeof v[f] !== "boolean") return false;
  return true;
}

async function progressSave(kv, request, body, env) {
  const auth = await getAccountInternal(kv, request, env);
  if (!auth) return err("not_logged_in", 401);
  const incoming = body.progress;
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming))
    return err("bad_progress");
  const keys = Object.keys(incoming);
  if (keys.length > 200) return err("bad_progress");
  const progress = await accountProgress(kv, auth.key, auth.acct);
  const mergedKeys = new Set(Object.keys(progress).concat(keys));
  if (mergedKeys.size > 200) return err("bad_progress");
  for (const k of keys) {
    if (!k || k.length > 120 || /[<>]/.test(k) ||
        k === "__proto__" || k === "constructor" || k === "prototype" ||
        !validProgressEntry(incoming[k]))
      return err("bad_progress");
  }
  for (const k of keys) {
    const cur = (progress[k] && typeof progress[k] === "object")
      ? progress[k] : {};
    const done = new Set(
      (Array.isArray(cur.done) ? cur.done : []).filter(
        (n) => Number.isInteger(n) && n >= 0 && n <= 99));
    for (const n of incoming[k].done) done.add(n);
    const entry = { done: Array.from(done).sort((a, b) => a - b).slice(0, 50) };
    for (const f of PROGRESS_FLAGS)
      entry[f] = cur[f] === true || incoming[k][f] === true;
    progress[k] = entry;
  }
  for (const k of keys) await saveProgressEntry(kv, auth.key, k, progress[k]);
  return json({ ok: true, progress });
}

async function claimCert(kv, request, body, env) {
  const auth = await getAccountInternal(kv, request, env);
  if (!auth) return err("not_logged_in", 401);
  const acct = auth.acct;
  // The submitted email must be the account email; check this first so
  // certificate existence is not probed through other people's emails.
  if (normalizeEmail(body.email) !== normalizeEmail(acct.email))
    return err("email_mismatch", 403);
  const code = String(body.code || "").replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9-]{4,64}$/.test(code)) return err("cert_not_found", 404);
  let cert = null;
  try {
    const raw = await kv.get("cert:" + code);
    if (raw) cert = JSON.parse(raw);
  } catch (e) { cert = null; }
  if (!cert) return err("cert_not_found", 404);
  const status = cert.status || "valid";
  if (status !== "valid" && status !== "pending_portfolio")
    return err("cert_not_claimable", 409);
  if (cert.acct && cert.acct !== acct.id)
    return err("cert_already_claimed", 409);
  const nameMatches = normalizeName(cert.name).length >= 2 &&
    normalizeName(cert.name) === normalizeName(acct.name);
  const emailMatches = !!cert.email &&
    normalizeEmail(cert.email) === normalizeEmail(acct.email);
  if (!nameMatches && !emailMatches) return err("cert_name_mismatch", 403);
  if (cert.acct !== acct.id) {
    cert.acct = acct.id;
    await kv.put("cert:" + code, JSON.stringify(cert));
  }
  await kv.put("acctcert:" + auth.key + ":" + code, "1");
  const pub = Object.assign({}, cert, { code });
  delete pub.acct;
  return json({ ok: true, code, certificate: pub });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return err("registry_unavailable", 503);
  let body = null;
  try { body = await request.json(); } catch (e) { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body))
    return err("bad_json");
  const action = String(body.action || "");
  // CSRF guard: every state-changing / credential action needs the
  // custom header (a cross-site form cannot set it). "me" and
  // "google_config" are read-only (config returns only the public
  // client ID, or null).
  if (action !== "me" && action !== "google_config" &&
      request.headers.get("X-LFG-Account") !== "1")
    return err("csrf", 403);
  try {
    switch (action) {
      case "register": return await register(kv, request, body, env);
      case "login": return await login(kv, request, body, env);
      case "google_config": return googleConfig(env);
      case "google_login": return await googleLogin(kv, request, body, env);
      case "logout": return await logout(kv, request, env);
      case "me": return await me(kv, request, env);
      case "update_profile": return await updateProfile(kv, request, body, env);
      case "change_password": return await changePassword(kv, request, body, env);
      case "delete_account": return await deleteAccount(kv, request, body, env);
      case "forgot": return await forgot(kv, request, body, env);
      case "reset": return await reset(kv, request, body, env);
      case "progress_save": return await progressSave(kv, request, body, env);
      case "claim_cert": return await claimCert(kv, request, body, env);
      default: return err("unknown_action");
    }
  } catch (e) {
    console.log("account endpoint error", action);
    return err("server_error", 500);
  }
}
