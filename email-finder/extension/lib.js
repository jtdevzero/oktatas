// Közös logika: névkezelés, mintagenerálás, MX ellenőrzés, Hunter API.
// A popup (böngésző) és a tesztek (Node) is ezt használják.

export const PATTERNS = [
  "{f}.{l}", "{f}{l}", "{fi}{l}", "{fi}.{l}", "{f}", "{l}.{f}",
  "{l}{f}", "{l}", "{f}_{l}", "{f}-{l}", "{l}{fi}", "{f}{li}",
];

// Gyakori magyar keresztnevek: ebből találjuk ki, melyik sorrendben van a név.
const HU_GIVEN = new Set(`adam adrienn agnes akos alexandra andras andrea aniko anita anna attila balazs
bence bernadett csaba daniel david denes dora edit eniko erika erzsebet eszter eva ferenc gabor gabriella
gergely gergo gyorgy gyula hajnalka henrietta ildiko imre istvan janos jozsef judit julia katalin kata
kinga klara krisztian krisztina laszlo levente lili lilla marcell marianna marta marton mate matyas melinda
mihaly miklos monika nikolett noemi norbert orsolya otto peter petra reka richard robert roland sandor
sara szabolcs szilvia tamas tibor timea vanda viktor viktoria zoltan zsofia zsolt zsuzsanna dorina boglarka
botond barnabas benedek csilla emese fanni flora jenő kristof lajos laura nora renata rita szabina vivien`.split(/\s+/));

export function normalize(s = "") {
  return s.trim().toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
}

export function cleanDomain(v = "") {
  let d = v.trim().toLowerCase();
  if (d.includes("@")) d = d.split("@")[1];
  return d.replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "");
}

/** Teljes névből {first, last}. Kezeli a "Dr.", ", MBA", zárójeles részeket és a magyar névsorrendet. */
export function splitName(full = "") {
  let s = full.replace(/\(.*?\)/g, " ").split(",")[0];
  s = s.replace(/[^\p{L}\s.'-]/gu, " ");
  const tokens = s.split(/\s+/).filter(t => t && !/^(dr|ifj|id|prof|mr|mrs|ms|phd|mba)\.?$/i.test(t));
  if (tokens.length === 0) return { first: "", last: "" };
  if (tokens.length === 1) return { first: tokens[0], last: "" };
  const a = tokens[0], z = tokens[tokens.length - 1];
  const huOrder = HU_GIVEN.has(normalize(z)) && !HU_GIVEN.has(normalize(a));
  return huOrder
    ? { first: z, last: tokens.slice(0, -1).join(" ") }
    : { first: a, last: tokens.slice(1).join(" ") };
}

export function candidates(first, last, domain) {
  const f = normalize(first), l = normalize(last);
  if (!f || !l || !domain) return [];
  const parts = { f, l, fi: f[0], li: l[0] };
  const out = [];
  for (const p of PATTERNS) {
    const e = p.replace(/\{(\w+)\}/g, (_, k) => parts[k]) + "@" + domain;
    if (!out.includes(e)) out.push(e);
  }
  return out;
}

const LEGAL = /\b(kft|zrt|nyrt|bt|kkt|ev|rt|ltd|llc|inc|gmbh|ag|sa|srl|plc|co|corp|group|holding|hungary|magyarorszag)\b\.?/gi;

export function companySlug(company = "") {
  return normalize(company.replace(/&/g, " and ").replace(LEGAL, " "));
}

// ---------- DNS (DNS-over-HTTPS) ----------
const DOH = ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"];
const mxCache = new Map();

/** MX hostok; [] ha nincs MX; null ha a lekérdezés nem sikerült. */
export async function mxRecords(domain, fetchFn = fetch) {
  if (mxCache.has(domain)) return mxCache.get(domain);
  let hosts = null;
  for (const base of DOH) {
    try {
      const r = await fetchFn(`${base}?name=${encodeURIComponent(domain)}&type=MX`, {
        headers: { accept: "application/dns-json" },
      });
      const data = await r.json();
      if (data.Status !== 0 && data.Status !== 3) continue;
      hosts = (data.Answer || []).filter(a => a.type === 15).map(a => a.data.split(" ").pop().replace(/\.$/, ""));
      break;
    } catch { /* következő szolgáltató */ }
  }
  mxCache.set(domain, hosts);
  return hosts;
}

export function mailProvider(mx) {
  const j = (mx || []).join(" ").toLowerCase();
  if (j.includes("google")) return "Google Workspace";
  if (j.includes("outlook") || j.includes("microsoft")) return "Microsoft 365";
  return mx && mx.length ? "egyéb" : "";
}

/** Cégnévből domain-tipp: slug + .hu/.com/.eu, amelyiknek van MX rekordja. */
export async function guessDomain(company, fetchFn = fetch) {
  const slug = companySlug(company);
  if (!slug) return "";
  for (const tld of ["hu", "com", "eu", "io"]) {
    const d = `${slug}.${tld}`;
    const mx = await mxRecords(d, fetchFn);
    if (mx && mx.length) return d;
  }
  return "";
}

// ---------- Hunter ----------
const HUNTER = "https://api.hunter.io/v2";

async function hunterGet(endpoint, params, key, fetchFn = fetch) {
  const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)), api_key: key });
  const r = await fetchFn(`${HUNTER}/${endpoint}?${q}`);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = body?.errors?.[0]?.details || `HTTP ${r.status}`;
    throw new Error(`Hunter: ${msg}`);
  }
  return body.data || {};
}

/** Egy személy email címe. domain vagy company kell. */
export async function findEmail({ first, last, domain, company, key }, fetchFn = fetch) {
  domain = cleanDomain(domain || "");
  const res = { first, last, domain, company: company || "", email: "", confidence: 0, method: "",
                mx: "ismeretlen", provider: "", alternatives: [], note: "" };
  const notes = [];

  if (key && (domain || company)) {
    try {
      const d = await hunterGet("email-finder", { domain, company: domain ? "" : company, first_name: first, last_name: last }, key, fetchFn);
      if (d.domain && !domain) res.domain = domain = d.domain;
      if (d.email) {
        Object.assign(res, { email: d.email, confidence: d.score || 0, method: "hunter" });
        if (d.verification?.status) notes.push(`ellenőrzés: ${d.verification.status}`);
      } else notes.push("Hunter nem talált címet");
    } catch (e) { notes.push(e.message); }
  }

  if (!domain && company) {
    domain = res.domain = await guessDomain(company, fetchFn);
    if (domain) notes.push("domain a cégnévből kitalálva – ellenőrizd");
  }
  if (!domain) { res.note = [...notes, "hiányzó domain"].join("; "); return res; }

  const mx = await mxRecords(domain, fetchFn);
  res.mx = mx === null ? "ismeretlen" : mx.length ? "igen" : "nem";
  res.provider = mailProvider(mx);
  const cands = candidates(first, last, domain);

  if (mx && mx.length === 0) notes.push("a domain nem fogad levelet");
  if (!res.email && cands.length && !(mx && mx.length === 0)) {
    Object.assign(res, { email: cands[0], method: "minta", confidence: mx ? 40 : 20 });
  }
  res.alternatives = cands.filter(c => c !== res.email).slice(0, 3);
  res.note = notes.join("; ");
  return res;
}

export const SENIORITIES = { executive: "Felsővezető", senior: "Senior" };
export const DEPARTMENTS = {
  executive: "Cégvezetés", management: "Menedzsment", sales: "Értékesítés", marketing: "Marketing",
  it: "IT", finance: "Pénzügy", hr: "HR", operations: "Üzemeltetés",
};

export const LEADER_RE = /(?<!\p{L})(ceo|cto|cfo|coo|cmo|cio|cso|cpo|chief|founder|co-?founder|owner|president|vp|vice president|director|head of|managing|partner|alapító|tulajdonos|ügyvezető|igazgató|elnök|vezérigazgató|vezető)(?!\p{L})/iu;

/** Egy cég releváns emberei a Hunter cégkeresőjéből. */
export async function findPeople({ domain, company, seniority = [], department = [], keywords = "", limit = 10, key }, fetchFn = fetch) {
  const d = await hunterGet("domain-search", {
    domain: cleanDomain(domain || ""), company: domain ? "" : company, type: "personal",
    seniority: seniority.join(","), department: department.join(","), limit: String(limit),
  }, key, fetchFn);
  const kw = keywords.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  const people = (d.emails || []).map(e => ({
    company: d.organization || company || "", domain: d.domain || domain || "",
    first: e.first_name || "", last: e.last_name || "", position: e.position || "",
    seniority: e.seniority || "", department: e.department || "", email: e.value,
    confidence: e.confidence || 0, verification: e.verification?.status || "",
    linkedin: e.linkedin ? (e.linkedin.startsWith("http") ? e.linkedin : `https://www.linkedin.com/in/${e.linkedin}`) : "",
  }));
  const filtered = kw.length
    ? people.filter(p => kw.some(k => p.position.toLowerCase().includes(k)))
    : people;
  filtered.sort((a, b) => Number(LEADER_RE.test(b.position)) - Number(LEADER_RE.test(a.position)) || b.confidence - a.confidence);
  return { pattern: d.pattern || "", people: filtered };
}

/** Kézi kereséshez linkek (ha nincs Hunter-kulcs). Te nyitod meg őket, a bővítmény nem olvassa ki a találatokat. */
export function searchLinks(company, roles = "CEO OR ügyvezető OR igazgató OR founder") {
  const li = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${company} ${roles.replace(/ OR /g, " ")}`)}`;
  const g = `https://www.google.com/search?q=${encodeURIComponent(`site:linkedin.com/in "${company}" (${roles})`)}`;
  return { linkedin: li, google: g };
}

export function isSuppressed(email, domain, list) {
  const e = (email || "").toLowerCase(), d = (domain || "").toLowerCase();
  return list.some(x => x && (x === e || x === d || e.endsWith("@" + x)));
}

export function toCSV(rows, sep = ";") {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = v => {
    const s = Array.isArray(v) ? v.join(" ") : String(v ?? "");
    return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [cols.join(sep), ...rows.map(r => cols.map(c => esc(r[c])).join(sep))].join("\r\n");
}

/** Lista sorából {company, domain}: "Cég Kft; ceg.hu", "ceg.hu" vagy "Cég Kft". */
export function parseCompanyLine(line) {
  const parts = line.split(/[;\t,]/).map(s => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const looksDomain = s => /^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(s.replace(/^https?:\/\//, "")) && !/\s/.test(s);
  const domain = parts.find(looksDomain) || "";
  const company = parts.find(p => !looksDomain(p)) || "";
  return { company, domain: cleanDomain(domain) };
}
