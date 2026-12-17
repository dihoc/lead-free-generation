// POST /api/academy/pathway/start — integrative pathway assessment.
// Gate: every required constituent Foundation certificate must be in the
// registry, valid and unexpired, in the candidate's own name. Registering
// interest alone never issues a Pathway Completion Certificate.
import { json, registry } from "../../../_lib/exam-common.js";
import { PATHWAYS, FACULTIES, sameName, recordUsable } from "../../../_lib/programmes.js";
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
  const code = String((body && body.pathway) || "").toUpperCase();
  const prog = PATHWAYS[code];
  if (!prog) return json({ error: "bad_pathway" }, 400);
  const name = String((body && body.name) || "").trim().replace(/\s+/g, " ");
  const today = new Date().toISOString().slice(0, 10);
  const given = (body && body.constituents) || {};
  const constituents = {};
  for (const f of prog.faculties) {
    const cert = String(given[f] || "").replace(/\s+/g, "").toUpperCase();
    if (!cert) return json({ error: "constituent_required", faculty: f }, 400);
    const raw = await kv.get("cert:" + cert);
    if (!raw) return json({ error: "constituent_not_in_registry", faculty: f }, 400);
    const r = JSON.parse(raw);
    if (r.faculty !== f || r.programme !== FACULTIES[f].name ||
        (r.level && r.level !== "Foundation"))
      return json({ error: "constituent_wrong_faculty", faculty: f }, 400);
    if (!recordUsable(r, today))
      return json({ error: "constituent_not_valid", faculty: f }, 400);
    if (!sameName(r.name, name))
      return json({ error: "constituent_name_mismatch", faculty: f }, 400);
    constituents[f] = cert;
  }
  return startAssessment(kv, request, "pathway", code, body, { constituents }, env);
}
