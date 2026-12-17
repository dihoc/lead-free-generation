// POST /api/academy/track/start — open-course track assessment.
// Each of the 3 tracks has its own scenario bank plus questions from its
// faculty bank; the completion certificate is issued by the server into
// the same registry as every other Academy certificate.
import { json, registry } from "../../../_lib/exam-common.js";
import { TRACKS } from "../../../_lib/programmes.js";
import { startAssessment } from "../../../_lib/assessment.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = registry(env);
  if (!kv) return json({ error: "registry_unavailable" }, 503);
  let body;
  const ct = request.headers.get("content-type") || "";
  if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
    try {
      const fd = await request.formData(); body = {};
      fd.forEach(function (v, k) { body[k] = v; });
      body.honour = fd.has("honour");
      body.constituents = {};
      for (const [k, v] of Object.entries(body))
        if (k.startsWith("constituent_")) body.constituents[k.slice(12)] = v;
    } catch (e) { return json({ error: "bad_form" }, 400); }
  } else {
    try { body = await request.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
  }
  const code = String((body && body.track) || "").toUpperCase();
  if (!TRACKS[code]) return json({ error: "bad_track" }, 400);
  return startAssessment(kv, request, "track", code, body, {}, env);
}
