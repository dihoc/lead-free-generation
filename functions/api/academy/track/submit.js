// POST /api/academy/track/submit — grade the track assessment on the
// server; on a pass issue the track's own Open Course Completion
// Certificate into the registry.
import { json, registry } from "../../../_lib/exam-common.js";
import { submitAssessment } from "../../../_lib/assessment.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
  return submitAssessment(kv, body, env);
}
