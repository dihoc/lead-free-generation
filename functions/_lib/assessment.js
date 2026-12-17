// Shared server assessment engine (17/12/2026): pathway integrative
// assessment and open-course track assessment. Questions are drawn from
// the programme's own scenario bank plus its constituent faculty banks,
// graded on the server, and certificates are issued into the same
// registry as Foundation certificates. Attempt rule (Regulations):
// maximum 3 official attempts per programme in 30 days, at least 7 days
// apart, enforced per candidate name + IP.
import { BANKS } from "./exam-bank.js";
import { PATHWAY_BANK, TRACK_BANK } from "./scenario-bank.js";
import { json, shuffle, randomToken, randomCodePart, sha256Hex } from "./exam-common.js";
import { notifyCertificateIssued } from "./cert-notify.js";
import { requireAccount, linkCertificate, recordAttempt } from "./account.js";
import { PATHWAYS, TRACKS, pathwayCertTitle, trackCertTitle,
  normalizeName, sameName, recordUsable } from "./programmes.js";

export async function attemptGate(kv, request, programmeKey, name) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const h = (await sha256Hex(ip + "|" + normalizeName(name))).slice(0, 32);
  const key = "att:" + programmeKey + ":" + h;
  const now = Date.now();
  let rec = { n: 0, first: now, last: 0 };
  try { const raw = await kv.get(key); if (raw) rec = JSON.parse(raw); } catch (e) {}
  if (now - rec.first > 30 * 86400000) rec = { n: 0, first: now, last: 0 };
  if (rec.n >= 3) return { ok: false, error: "attempt_limit_30d" };
  if (rec.last && now - rec.last < 7 * 86400000)
    return { ok: false, error: "attempt_too_soon_7d" };
  rec.n += 1; rec.last = now;
  await kv.put(key, JSON.stringify(rec), { expirationTtl: 31 * 86400 });
  return { ok: true };
}

function pickFacultyQuestions(faculties, count) {
  // Spread across constituent faculties; keep at least 2 safety questions.
  const pools = faculties.map((f) => shuffle(BANKS[f] || []));
  const picked = [];
  const seen = new Set();
  function take(pred) {
    for (let round = 0; round < 60 && picked.length < count; round++) {
      let progressed = false;
      for (let i = 0; i < pools.length && picked.length < count; i++) {
        const q = pools[i].find((x) => !seen.has(faculties[i] + ":" + x.id) && pred(x));
        if (q) {
          seen.add(faculties[i] + ":" + q.id);
          picked.push({ source: faculties[i], q });
          progressed = true;
        }
      }
      if (!progressed) break;
    }
  }
  take((q) => q.safety);
  // safety pass above may overfill; trim safety to 2, then fill the rest
  const safety = picked.filter((p) => p.q.safety).slice(0, 2);
  picked.length = 0; seen.clear();
  for (const p of safety) { picked.push(p); seen.add(p.source + ":" + p.q.id); }
  take(() => true);
  return picked.slice(0, count);
}

export function buildPaper(kind, code) {
  if (kind === "pathway") {
    const prog = PATHWAYS[code];
    const own = shuffle(PATHWAY_BANK[code]).slice(0, 8)
      .map((q) => ({ source: "PWY:" + code, q }));
    const fac = pickFacultyQuestions(prog.faculties, 12);
    return shuffle(own.concat(fac)); // 20 questions
  }
  const prog = TRACKS[code];
  const own = shuffle(TRACK_BANK[code]).slice(0, 6)
    .map((q) => ({ source: "TRK:" + code, q }));
  const fac = pickFacultyQuestions(prog.faculties, 6);
  return shuffle(own.concat(fac)); // 12 questions
}

export function bankFor(source) {
  if (source.startsWith("PWY:")) return PATHWAY_BANK[source.slice(4)];
  if (source.startsWith("TRK:")) return TRACK_BANK[source.slice(4)];
  return BANKS[source];
}

export async function startAssessment(kv, request, kind, code, body, extra, env) {
  const who = await requireAccount(kv, request, env);
  if (!who) return json({ error: "login_required" }, 401);
  const name = who.acct.name;
  const qlang = body && body.qlang === "vi" ? "vi" : "en";
  if (name.length < 2 || name.length > 80 || /[<>]/.test(name))
    return json({ error: "bad_name" }, 400);
  if (!body || body.honour !== true) return json({ error: "honour_required" }, 400);
  const gate = await attemptGate(kv, request, kind + ":" + code, name);
  if (!gate.ok) return json({ error: gate.error }, 429);
  const paper = buildPaper(kind, code);
  const questions = [], items = [];
  paper.forEach(function (item, i) {
    const perm = shuffle([0, 1, 2, 3]);
    const src = item.q[qlang] || item.q.en;
    const qid = "q" + (i + 1);
    items.push({ qid, source: item.source, id: item.q.id, perm });
    questions.push({ id: qid, q: src.q, options: perm.map((oi) => src.options[oi]) });
  });
  const minutes = kind === "pathway" ? 25 : 15;
  const token = randomToken();
  const deadline = Date.now() + minutes * 60000;
  await kv.put("sess:" + token, JSON.stringify(Object.assign(
    { name, qlang, kind, code, items, deadline, acctKey: who.key, acctId: who.acct.id, email: who.acct.email }, extra || {})),
    { expirationTtl: (minutes + 15) * 60 });
  return json({ token, deadline, kind, code, questions });
}

export async function submitAssessment(kv, body, env) {
  const token = String((body && body.token) || "");
  if (!/^[a-f0-9]{48}$/.test(token)) return json({ error: "bad_token" }, 400);
  const raw = await kv.get("sess:" + token);
  if (!raw) return json({ error: "session_expired" }, 410);
  await kv.delete("sess:" + token);
  const sess = JSON.parse(raw);
  if (Date.now() > sess.deadline + 60000) return json({ error: "time_expired" }, 410);
  const answers = (body && body.answers) || {};
  let correct = 0, safetyOk = 0, safetyTotal = 0;
  for (const item of sess.items) {
    const q = (bankFor(item.source) || []).find((x) => x.id === item.id);
    if (!q) continue;
    const src = q[sess.qlang] || q.en;
    const disp = answers[item.qid];
    const orig = Number.isInteger(disp) ? item.perm[disp] : -1;
    const ok = orig === src.answer;
    if (ok) correct++;
    if (q.safety) { safetyTotal++; if (ok) safetyOk++; }
  }
  const total = sess.items.length;
  const score = Math.round((correct / total) * 100);
  const passed = score >= 80 && safetyOk === safetyTotal;
  const result = { passed, score, correct, total, safetyOk, safetyTotal };
  if (!passed) {
    if (sess.acctKey) await recordAttempt(kv, sess.acctKey, {
      date: new Date().toISOString().slice(0, 10), kind: sess.kind,
      programme: sess.kind === "pathway" ? PATHWAYS[sess.code].name : TRACKS[sess.code].name,
      score, passed: false });
    return json(result);
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const ymd = today.replace(/-/g, "");
  let record, codePrefix;
  if (sess.kind === "pathway") {
    const prog = PATHWAYS[sess.code];
    // Re-check constituents at issue time: still valid, same name.
    for (const f of prog.faculties) {
      const c = (sess.constituents || {})[f];
      const r = c ? JSON.parse((await kv.get("cert:" + c)) || "null") : null;
      if (!r || !recordUsable(r, today) || !sameName(r.name, sess.name))
        return json({ error: "constituent_not_valid", faculty: f }, 400);
    }
    const expiries = [];
    for (const f of prog.faculties) {
      const r = JSON.parse(await kv.get("cert:" + sess.constituents[f]));
      if (r.expiry) expiries.push(r.expiry);
    }
    const plus3 = new Date(now); plus3.setUTCFullYear(plus3.getUTCFullYear() + 3);
    expiries.push(plus3.toISOString().slice(0, 10));
    record = {
      name: sess.name, kind: "pathway", level: "Pathway Completion",
      score, pathway: sess.code, programme: prog.name,
      cert_title: pathwayCertTitle(sess.code), accent: prog.accent,
      constituents: sess.constituents,
      basis: "Completing the " + prog.name + " constituent Foundation certificates (" +
        prog.faculties.join(", ") + ") and passing its integrative assessment",
      date: today, expiry: expiries.sort()[0], status: "valid",
    };
    codePrefix = "LFG-" + sess.code + "-" + ymd + "-PWY-";
  } else {
    const prog = TRACKS[sess.code];
    record = {
      name: sess.name, kind: "track", level: "Open Course Completion",
      score, track: sess.code, programme: prog.name,
      cert_title: trackCertTitle(sess.code), accent: prog.accent,
      basis: "Completing the open course " + prog.track +
        " and passing its track assessment",
      date: today, expiry: null, status: "valid",
    };
    codePrefix = "LFG-" + sess.code + "-" + ymd + "-TRK-";
  }
  let code = null;
  for (let attempt = 0; attempt < 5 && !code; attempt++) {
    const candidate = codePrefix + randomCodePart(8);
    if (!(await kv.get("cert:" + candidate))) code = candidate;
  }
  if (!code) return json({ error: "code_collision" }, 500);
  if (/\btest\b|test learner|notification check/i.test(record.name || "")) {
    record.test = true; record.status = "revoked";
    record.revoked_date = record.date;
  }
  record.acct = sess.acctId || null; record.email = sess.email || null;
  await kv.put("cert:" + code, JSON.stringify(record));
  if (sess.acctKey) {
    await linkCertificate(kv, sess.acctKey, code);
    await recordAttempt(kv, sess.acctKey, {
      date: record.date, kind: record.kind, programme: record.programme,
      score, passed: true, code });
  }
  await notifyCertificateIssued(env, kv, code, record);
  result.certificate = Object.assign({ code }, record);
  return json(result);
}
