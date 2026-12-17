// Canonical Academy programme + certificate naming (17/12/2026).
// Every programme issues its OWN named certificate: 7 faculties x 5 levels
// (35 names), 6 pathways, 3 open-course tracks. Certificate titles are
// always in English, whatever the interface language. A code is valid
// only because its record exists in the registry KV.
export const FACULTIES = {
  CHD: { name: "Child Health & Lead Poisoning Prevention", accent: "#16283f" },
  EDU: { name: "Community Education & Lead-Safe Schools", accent: "#1e4d3a" },
  BAT: { name: "Lead Battery Life Cycle, Safe Recycling & Occupational Safety", accent: "#3a3a3a" },
  WST: { name: "Waste Management, EPR & Local Environmental Policy", accent: "#5a3d1e" },
  GIS: { name: "Data, GIS & Environmental Exposure Monitoring", accent: "#0f4c4c" },
  RES: { name: "Scientific Research, Writing & Evidence Communication", accent: "#3d2b56" },
  NPO: { name: "Nonprofit Leadership, Ethical Fundraising & Programme Management", accent: "#5c1f2e" },
  ESG: { name: "ESG, Sustainability Reporting & Climate Governance", accent: "#14532d" },
  CAR: { name: "Carbon, Climate & Energy", accent: "#7c2d12" },
};

// Named Foundation programmes (ESG/Carbon wave 1): own bank, own
// certificate title, own code segment. Never a generic title.
export const NAMED_PROGRAMMES = {
  ESGF: { faculty: "ESG", name: "ESG Foundations", accent: "#14532d" },
  SRGI: { faculty: "ESG", name: "Sustainability Reporting with GRI and ISSB", accent: "#14532d" },
  GHG12: { faculty: "CAR", name: "Greenhouse Gas Inventory: Scope 1 and 2", accent: "#7c2d12" },
  CCOI: { faculty: "CAR", name: "Carbon Credits and Offset Integrity", accent: "#7c2d12" },
  CBAMX: { faculty: "CAR", name: "CBAM Compliance for Exporters", accent: "#7c2d12" },
};
export function namedCertTitle(code) {
  return "Certificate in " + NAMED_PROGRAMMES[code].name;
}


// level slug -> code segment, display level, validity years, previous level
export const LEVELS = {
  foundation:   { code: "FND", label: "Foundation", years: 3, prev: null },
  practitioner: { code: "PRC", label: "Practitioner", years: 3, prev: "foundation" },
  lead:         { code: "COO", label: "Coordinator / Lead", years: 3, prev: "practitioner" },
  trainer:      { code: "TRA", label: "Trainer / Assessor", years: 2, prev: "lead" },
  advanced:     { code: "ADV", label: "Advanced", years: 3, prev: "trainer" },
};
export const LEVEL_BY_CODE = {};
for (const [slug, v] of Object.entries(LEVELS)) LEVEL_BY_CODE[v.code] = slug;

// The 35 standard certificate names (faculty x level). EDU Practitioner is
// the Educator Certificate; every other name carries its faculty programme.
export function facultyCertTitle(faculty, levelSlug) {
  const prog = FACULTIES[faculty] ? FACULTIES[faculty].name : faculty;
  if (levelSlug === "practitioner" && faculty === "EDU")
    return "Educator Certificate in " + prog;
  const label = LEVELS[levelSlug] ? LEVELS[levelSlug].label : levelSlug;
  return label + " Certificate in " + prog;
}
export const CERT_NAMES = {};
for (const f of Object.keys(FACULTIES)) {
  CERT_NAMES[f] = {};
  for (const l of Object.keys(LEVELS)) CERT_NAMES[f][l] = facultyCertTitle(f, l);
}

// Pathways: required constituent Foundation faculties (must be valid, in
// the same name) + a server-graded integrative assessment. Optional
// faculties are recommended stages, not required for the certificate.
export const PATHWAYS = {
  LSS: { name: "Lead-Safe School Pathway", slug: "lead-safe-schools",
         faculties: ["EDU", "CHD"], optional: ["GIS"], accent: "#1e4d3a" },
  LFF: { name: "Lead-Free Family Pathway", slug: "parents-families",
         faculties: ["CHD", "EDU"], optional: [], accent: "#16283f" },
  PVO: { name: "Provincial Officer Pathway", slug: "provincial-officers",
         faculties: ["WST", "CHD", "GIS", "EDU"], optional: [], accent: "#5a3d1e" },
  SRE: { name: "Safe Recycling Enterprise Pathway", slug: "safe-recycling-enterprises",
         faculties: ["BAT", "WST"], optional: [], accent: "#3a3a3a" },
  YRS: { name: "Young Researcher Pathway", slug: "young-researchers",
         faculties: ["RES", "GIS", "CHD"], optional: [], accent: "#3d2b56" },
  CAM: { name: "Community Ambassador Pathway", slug: "community-ambassadors",
         faculties: ["CHD", "EDU"], optional: ["NPO"], accent: "#5c1f2e" },
};
export function pathwayCertTitle(code) {
  return PATHWAYS[code].name + " Completion Certificate";
}

// Open-course tracks (/learn/): own server assessment + registry record.
export const TRACKS = {
  PAR: { name: "Parents & Community Track", track: "Track 1 — Parents & community",
         faculties: ["CHD"], accent: "#16283f" },
  TEA: { name: "Teachers & Local Officers Track", track: "Track 2 — Teachers & local officers",
         faculties: ["EDU"], accent: "#1e4d3a" },
  JOU: { name: "Journalists & Communicators Track", track: "Track 3 — Journalists & communicators",
         faculties: ["RES", "CHD"], accent: "#3d2b56" },
};
export function trackCertTitle(code) {
  return "Open Course Completion Certificate — " + TRACKS[code].name;
}

const FAC = Object.keys(FACULTIES).join("|");
const PWY = Object.keys(PATHWAYS).join("|");
const TRK = Object.keys(TRACKS).join("|");
const NAMED = Object.keys(NAMED_PROGRAMMES).join("|");
export const CERT_RE = new RegExp(
  "^LFG-(?:(?:" + FAC + ")-\\d{8}-(?:FND|PRC|COO|TRA|ADV)" +
  "|(?:ESG|CAR)-(?:" + NAMED + ")-\\d{8}-FND" +
  "|(?:" + PWY + ")-\\d{8}-PWY" +
  "|(?:" + TRK + ")-\\d{8}-TRK)-[A-Z2-9]{8}$");
export const FOUNDATION_RE = new RegExp(
  "^LFG-(" + FAC + ")-\\d{8}-FND-[A-Z2-9]{8}$");

// Parse a certificate code into {kind, programmeCode, levelSlug} or null.
export function parseCode(code) {
  const nm = /^LFG-(ESG|CAR)-([A-Z0-9]+)-\d{8}-FND-[A-Z2-9]{8}$/.exec(code || "");
  if (nm && CERT_RE.test(code))
    return { kind: "programme", programmeCode: nm[2], faculty: nm[1], levelSlug: "foundation" };
  const m = /^LFG-([A-Z]{3})-\d{8}-([A-Z]{3})-[A-Z2-9]{8}$/.exec(code || "");
  if (!m || !CERT_RE.test(code)) return null;
  const [, pc, lc] = m;
  if (lc === "PWY") return { kind: "pathway", programmeCode: pc, levelSlug: "pathway" };
  if (lc === "TRK") return { kind: "track", programmeCode: pc, levelSlug: "track" };
  return { kind: "faculty", programmeCode: pc, levelSlug: LEVEL_BY_CODE[lc] };
}

// Certificate title for a registry record, deriving it for older records
// that predate the cert_title field. Legacy pre-Academy records (no
// faculty/programme fields) are named as legacy, never as a faculty award.
export function certTitleFor(record, code) {
  if (record && record.cert_title) return record.cert_title;
  const p = parseCode(code || (record && record.code) || "");
  if (!p) return "Lead-Free Generation Academy Certificate";
  if (p.kind === "programme") return namedCertTitle(p.programmeCode);
  if (p.kind === "pathway") return pathwayCertTitle(p.programmeCode);
  if (p.kind === "track") return trackCertTitle(p.programmeCode);
  if (!record || !record.faculty || !record.programme)
    return "Foundation Certificate (pre-Academy legacy record)";
  return facultyCertTitle(p.programmeCode, p.levelSlug);
}

export function accentFor(record, code) {
  if (record && record.accent) return record.accent;
  const p = parseCode(code || "");
  if (!p) return "#16283f";
  const table = p.kind === "pathway" ? PATHWAYS
    : p.kind === "track" ? TRACKS
    : p.kind === "programme" ? NAMED_PROGRAMMES : FACULTIES;
  return (table[p.programmeCode] || {}).accent || "#16283f";
}

// Name comparison for constituent/previous certificates: case, spacing,
// punctuation and diacritics-insensitive (Vietnamese names included).
export function normalizeName(s) {
  return String(s || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
export function sameName(a, b) {
  const x = normalizeName(a), y = normalizeName(b);
  return x.length >= 2 && x === y;
}

export function isExpired(record, todayIso) {
  return !!(record && record.expiry && todayIso > record.expiry);
}
export function recordUsable(record, todayIso) {
  return !!record && (!record.status || record.status === "valid") &&
    !isExpired(record, todayIso);
}
