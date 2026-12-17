// POST /api/exam/start — start an official examination sitting.
// Picks 30 questions (5 per module, exactly 1 safety question per module)
// from the server-only bank, shuffles question and option order, stores the
// sitting in KV, and returns questions WITHOUT answers. Free; adults only;
// the only personal data stored is the certificate name, kept in the
// registry only if the candidate passes (shown when the code is verified).
import { BANKS } from "../../_lib/exam-bank.js";
import { json, shuffle, randomToken, registry, sha256Hex, FACULTIES } from "../../_lib/exam-common.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
  const name = String((body && body.name) || "").trim().replace(/\s+/g, " ");
  const qlang = body && body.qlang === "vi" ? "vi" : "en";
  if (name.length < 2 || name.length > 80 || /[<>]/.test(name)) {
    return json({ error: "bad_name" }, 400);
  }
  if (!body || body.honour !== true) return json({ error: "honour_required" }, 400);
  const faculty = FACULTIES[body.faculty] ? body.faculty : "CHD";
  const BANK = BANKS[faculty];

  // Light rate limit: at most 10 official sittings per IP per day.
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const rlKey = "rl:" + faculty + ":" + (await sha256Hex(ip)).slice(0, 32);
  const rl = Number((await kv.get(rlKey)) || "0");
  if (rl >= 10) return json({ error: "rate_limited" }, 429);
  await kv.put(rlKey, String(rl + 1), { expirationTtl: 86400 });

  const picked = [];
  for (let m = 1; m <= 6; m++) {
    const inMod = BANK.filter((q) => q.module === m);
    const safety = shuffle(inMod.filter((q) => q.safety));
    const rest = shuffle(inMod.filter((q) => !q.safety));
    picked.push(safety[0], ...rest.slice(0, 4));
  }
  const questions = [];
  const perms = {};
  for (const q of shuffle(picked)) {
    const perm = shuffle([0, 1, 2, 3]); // perm[displayIndex] = originalIndex
    perms[q.id] = perm;
    const src = q[qlang] || q.en;
    questions.push({
      id: q.id, module: q.module, q: src.q,
      options: perm.map((oi) => src.options[oi]),
    });
  }
  const token = randomToken();
  const deadline = Date.now() + 30 * 60000;
  await kv.put("sess:" + token, JSON.stringify({
    name, qlang, faculty, perms, deadline, ids: questions.map((q) => q.id),
  }), { expirationTtl: 2700 });
  return json({ token, deadline, faculty, questions });
}
