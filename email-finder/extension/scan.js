// Cég weboldalának átnézése (impresszum, kapcsolat, rólunk, csapat, adatkezelés).
// Ugyanaz a logika, mint a Python scan.py-ben. Böngészőben és Node-ban is fut (nem kell DOMParser).
import { normalize, PATTERNS } from "./lib.js";

export const MAX_PAGES = 8;

const PAGE_HINT = /impresszum|impressum|imprint|kapcsolat|contact|r[oó]lunk|about|csapat|team|munkat[aá]rs|vezet[oő]s[eé]g|management|adatv[eé]delem|adatkezel|privacy|c[eé]gadat|c[eé]ginform/i;
const COMMON_PATHS = ["/impresszum", "/kapcsolat", "/rolunk", "/impressum", "/contact", "/about", "/csapat"];

export const HU_GIVEN = new Set(`adam adrienn agnes akos alexandra andras andrea aniko anita anna attila balazs
bence bernadett csaba daniel david denes dora edit eniko erika erzsebet eszter eva ferenc gabor gabriella
gergely gergo gyorgy gyula hajnalka henrietta ildiko imre istvan janos jozsef judit julia katalin kata
kinga klara krisztian krisztina laszlo levente lili lilla marcell marianna marta marton mate matyas melinda
mihaly miklos monika nikolett noemi norbert orsolya otto peter petra reka richard robert roland sandor
sara szabolcs szilvia tamas tibor timea vanda viktor viktoria zoltan zsofia zsolt zsuzsanna dorina boglarka
botond barnabas benedek csilla emese fanni flora jeno kristof lajos laura nora renata rita szabina vivien
agota aliz beata bela bianka brigitta dezso elemer endre erno erik geza hanna ilona iren jolan karoly
kornel lorand lorinc magdolna maria mark nandor nikoletta oliver pal piroska rozsa szilard tunde valeria
veronika`.split(/\s+/));

export const GENERIC_LOCAL = new Set(`info office iroda hello hi contact kapcsolat sales ertekesites support ugyfelszolgalat
admin marketing hr karrier allas jobs szamlazas penzugy finance konyveles adatvedelem dpo gdpr privacy
noreply no-reply webmaster web postmaster titkarsag recepcio rendeles order orders shop bolt sajto press media
uzlet ajanlat ajanlatkeres service szerviz help team mail email posta foglalas booking`.split(/\s+/));

const NOT_NAME = new Set(`kft zrt nyrt bt kkt rt ltd llc inc gmbh budapest magyarorszag hungary utca ut ter krt korut
tel telefon fax email adatkezelo adatfeldolgozo szekhely cim ceg cegjegyzekszam adoszam nev neve
kapcsolat impresszum tarhely tarhelyszolgaltato szolgaltato kozpont iroda ugyfelszolgalat felelos
szerkeszto kiado hirlevel altalanos szerzodesi feltetelek`.split(/\s+/));

const ROLES = ["ügyvezető igazgató", "ügyvezetője", "ügyvezető", "cégvezető", "vezérigazgató", "igazgató", "tulajdonos",
  "társalapító", "alapító", "elnök", "kapcsolattartó", "képviselő neve", "képviselő", "képviseli",
  "cégjegyzésre jogosult", "képviseletre jogosult", "CEO", "COO", "CFO", "CTO", "Managing Director",
  "Geschäftsführer", "Co-Founder", "Cofounder", "Founder", "Owner", "Director", "sales director",
  "kereskedelmi igazgató", "értékesítési vezető", "üzletfejlesztési vezető"];
// kis/nagybetű-független szerepkör, miközben a név kis/nagybetű-érzékeny marad
const ci = w => [...w].map(c => c === " " ? "\\s+" : c === "-" ? "-?" :
  c.toLowerCase() !== c.toUpperCase() ? `[${c.toLowerCase()}${c.toUpperCase()}]` : c).join("");
const ROLE = `(?:${ROLES.sort((a, b) => b.length - a.length).map(ci).join("|")})`;
const UP = "A-ZÁÉÍÓÖŐÚÜŰ", LO = "a-záéíóöőúüű";
const NAME = `(?:(?:Dr|dr|Prof|ifj|id)\\.\\s*)?[${UP}][${LO}]+(?:[ -][${UP}][${LO}]+){1,2}`;
const RE_ROLE_NAME = new RegExp(`(?<role>${ROLE})[^\\n:]{0,25}?[:\\-–]\\s*(?<name>${NAME})`, "gu");
const RE_NAME_ROLE = new RegExp(`(?<name>${NAME})\\s*[,\\-–|(]?\\s*(?:${ci("az")}\\s+|${ci("a")}\\s+)?(?:${ci("cég")}\\s+|${ci("társaság")}\\s+)?(?<role>${ROLE})(?:j?[ae])?(?![${LO}])`, "gu");
const RE_NAME_LINE = new RegExp(`^\\s*(?<name>${NAME})\\s*$`, "u");
const RE_ROLE_LINE = new RegExp(`^\\s*(?<role>${ROLE})(?![${LO}])`, "u");
const WEAK_ROLE = /képvisel|cégjegyzésre|képviseletre|kapcsolattartó/i;
const RE_EMAIL = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const RE_CG = /(?:Cg\.?|c[ée]gjegyz[ée]ksz[áa]m[^\d]{0,10})\s*(\d{2}\s?-\s?\d{2}\s?-\s?\d{6})/i;
const RE_TAX = /ad[óo]sz[áa]m[^\d]{0,10}(\d{8}-\d-\d{2})/i;

// ---------- HTML -> szöveg + linkek ----------
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", aacute: "á", eacute: "é", iacute: "í",
  oacute: "ó", ouml: "ö", odblac: "ő", uacute: "ú", uuml: "ü", udblac: "ű", Aacute: "Á", Eacute: "É", Iacute: "Í",
  Oacute: "Ó", Ouml: "Ö", Odblac: "Ő", Uacute: "Ú", Uuml: "Ü", Udblac: "Ű", ndash: "–", mdash: "—", copy: "©" };
const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);

export function parseHtml(html) {
  const clean = html.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ");
  const links = [], mailtos = [];
  for (const m of clean.matchAll(/<a\b[^>]*?href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = decode(m[1]);
    if (/^mailto:/i.test(href)) mailtos.push(decodeURIComponent(href.slice(7).split("?")[0]));
    links.push([href, decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()]);
  }
  const text = decode(clean
    .replace(/<\/?(p|div|br|li|tr|td|th|h[1-6]|section|article|header|footer|address|dt|dd|span)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " "))
    .replace(/ /g, " ").split("\n").map(l => l.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n");
  return { text, links, mailtos };
}

// ---------- kinyerés ----------
export function deobfuscate(t) {
  return t.replace(/\s*[[(]\s*(?:kukac|at|@)\s*[\])]\s*/gi, "@").replace(/\s+kukac\s+/gi, "@")
    .replace(/\s*[[(]\s*(?:pont|dot)\s*[\])]\s*/gi, ".");
}

function cleanName(raw) {
  const name = raw.trim().replace(/^(?:Dr|dr|Prof|ifj|id)\.\s*/, "");
  const tokens = name.split(/\s+/);
  if (tokens.length < 2 || tokens.length > 3) return null;
  if (name.split(/[ -]/).some(t => NOT_NAME.has(normalize(t)))) return null;
  return name;
}

/** [keresztnév, vezetéknév]. Magyar oldalon jellemzően "Vezetéknév Keresztnév". */
export function splitHuName(name) {
  const t = name.split(/\s+/);
  const a = normalize(t[0]), z = normalize(t[t.length - 1]);
  if (HU_GIVEN.has(a) && !HU_GIVEN.has(z)) return [t[0], t.slice(1).join(" ")];
  return [t[t.length - 1], t.slice(0, -1).join(" ")];
}

export function extractPeople(text) {
  const found = new Map();
  const add = (rawName, role, explicit) => {
    const name = cleanName(rawName);
    if (!name) return;
    if (!explicit && !name.split(/\s+/).some(t => HU_GIVEN.has(normalize(t)))) return;
    const key = normalize(name);
    role = role.replace(/\s+/g, " ").trim();
    const cur = found.get(key);
    if (!cur || (WEAK_ROLE.test(cur.role) && !WEAK_ROLE.test(role))) found.set(key, { name, role });
  };
  for (const m of text.matchAll(RE_ROLE_NAME)) add(m.groups.name, m.groups.role, true);
  for (const m of text.matchAll(RE_NAME_ROLE)) add(m.groups.name, m.groups.role, false);
  const lines = text.split("\n");
  for (let i = 0; i + 1 < lines.length; i++) {
    const n = lines[i].match(RE_NAME_LINE), r = lines[i + 1].match(RE_ROLE_LINE);
    if (n && r) add(n.groups.name, r.groups.role, false);
  }
  return [...found.values()];
}

export function extractEmails(text, mailtos = []) {
  const out = new Set();
  for (let e of [...(deobfuscate(text).match(RE_EMAIL) || []), ...mailtos]) {
    e = e.trim().replace(/\.$/, "").toLowerCase();
    if (/\.(png|jpe?g|gif|svg|webp)$/.test(e) || e.includes("example") || e.includes("sentry")) continue;
    out.add(e);
  }
  return out;
}

const fmt = (p, f, l) => p.replace(/\{(\w+)\}/g, (_, k) => ({ f, l, fi: f[0], li: l[0] })[k]);

export function patternFrom(local, first, last) {
  const f = normalize(first), l = normalize(last);
  if (!f || !l) return null;
  return PATTERNS.find(p => fmt(p, f, l) === local) || null;
}

export function inferPattern(local) {
  const m = local.match(/^([a-z]+)([._-])([a-z]+)$/);
  if (!m) return null;
  const [, a, sep, b] = m;
  if (HU_GIVEN.has(b) && !HU_GIVEN.has(a)) return `{l}${sep}{f}`;
  if (HU_GIVEN.has(a) && !HU_GIVEN.has(b)) return `{f}${sep}{l}`;
  return null;
}

export const makeEmail = (pattern, first, last, domain) => `${fmt(pattern, normalize(first), normalize(last))}@${domain}`;

/** Egyszerű robots.txt: a "User-agent: *" csoport Disallow sorai. */
export function robotsDisallow(txt = "") {
  const out = [];
  let active = false;
  for (const raw of txt.split("\n")) {
    const line = raw.split("#")[0].trim();
    const [k, ...rest] = line.split(":");
    const v = rest.join(":").trim();
    if (/^user-agent$/i.test(k)) active = v === "*";
    else if (active && /^disallow$/i.test(k) && v) out.push(v);
  }
  return out;
}

function candidateUrls(base, page) {
  const host = new URL(base).host.replace(/^www\./, "");
  const urls = [];
  for (const [href, label] of page.links) {
    if (!href || /^(mailto:|tel:|javascript:|#)/i.test(href)) continue;
    let u;
    try { u = new URL(href, base); } catch { continue; }
    u.hash = "";
    if (u.host.replace(/^www\./, "") !== host || /\.(pdf|jpe?g|png|zip|docx?)$/i.test(u.pathname)) continue;
    if (PAGE_HINT.test(decodeURIComponent(u.pathname)) || PAGE_HINT.test(label)) urls.push(u.href);
  }
  for (const p of COMMON_PATHS) urls.push(new URL(p, base).href);
  const seen = new Set();
  return urls.filter(u => { const k = u.replace(/\/$/, ""); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Alapértelmezett letöltő a böngészőben: [végső URL, szöveg] vagy null. */
export async function browserFetch(url) {
  try {
    const r = await fetch(url, { credentials: "omit", redirect: "follow" });
    if (!r.ok) return null;
    const ct = r.headers.get("content-type") || "text/html";
    if (!/html|text\/plain/.test(ct)) return null;
    return [r.url || url, (await r.text()).slice(0, 1_500_000)];
  } catch { return null; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function scanDomain(domain, { fetchFn = browserFetch, delay = 400, maxPages = MAX_PAGES, onPage } = {}) {
  domain = domain.trim().toLowerCase().replace(/^www\./, "");
  const res = { domain, people: [], emails: new Set(), pattern: "", patternSource: "", cg: "", tax: "", pages: [], error: "" };
  let home = null;
  for (const start of [`https://${domain}/`, `https://www.${domain}/`, `http://${domain}/`]) {
    home = await fetchFn(start);
    if (home) break;
  }
  if (!home) { res.error = "a weboldal nem érhető el"; return res; }
  const [base, html] = home;
  const robots = await fetchFn(new URL("/robots.txt", base).href);
  const disallow = robots && !/<html/i.test(robots[1].slice(0, 500)) ? robotsDisallow(robots[1]) : [];
  const allowed = u => !disallow.some(d => new URL(u).pathname.startsWith(d));

  const texts = [];
  let mailtos = [];
  const page = parseHtml(html);
  texts.push([base, page.text]); mailtos.push(...page.mailtos); res.pages.push(base);
  onPage?.(base);

  for (const url of candidateUrls(base, page)) {
    if (res.pages.length >= maxPages) break;
    if (!allowed(url)) continue;
    await sleep(delay);
    const got = await fetchFn(url);
    if (!got || res.pages.some(p => p.replace(/\/$/, "") === got[0].replace(/\/$/, ""))) continue;
    const p = parseHtml(got[1]);
    texts.push([got[0], p.text]); mailtos.push(...p.mailtos); res.pages.push(got[0]);
    onPage?.(got[0]);
  }

  const all = texts.map(t => t[1]).join("\n");
  res.emails = extractEmails(all, mailtos);
  res.cg = (all.match(RE_CG)?.[1] || "").replace(/\s/g, "");
  res.tax = all.match(RE_TAX)?.[1] || "";

  const people = new Map();
  for (const [url, text] of texts) {
    for (const p of extractPeople(text)) if (!people.has(normalize(p.name))) people.set(normalize(p.name), { ...p, page: url });
  }
  res.people = [...people.values()];

  const same = [...res.emails].filter(e => e.endsWith("@" + domain));
  const personal = same.filter(e => { const l = e.split("@")[0]; return !GENERIC_LOCAL.has(l) && !/\d/.test(l); });
  const votes = new Map();
  for (const e of personal) {
    const local = e.split("@")[0];
    let matched = false;
    for (const p of res.people) {
      const [f, l] = splitHuName(p.name);
      const pat = patternFrom(local, f, l);
      if (pat) { votes.set(pat, (votes.get(pat) || 0) + 3); matched = true; }
    }
    const inf = !matched && inferPattern(local);
    if (inf) votes.set(inf, (votes.get(inf) || 0) + 1);
  }
  if (votes.size) {
    const [pat, score] = [...votes].sort((a, b) => b[1] - a[1])[0];
    res.pattern = pat;
    res.patternSource = score >= 3 ? "névvel egyeztetve" : "címből kikövetkeztetve";
  }
  return res;
}

const TOP_ROLE = /ügyvezet|vezérigazgató|\bceo\b|managing director|geschäftsführer|tulajdonos|owner|founder|alapító/i;
const MID_ROLE = /igazgató|director|\bc[otfm]o\b|elnök|vezető|head/i;
export const roleRank = r => (TOP_ROLE.test(r) ? 0 : MID_ROLE.test(r) ? 1 : 2);

/** Személyenként egy sor; ha nincs név, egy általános címes sor. */
export function peopleRows(res, mxOk = null) {
  const { domain } = res;
  const same = [...res.emails].filter(e => e.endsWith("@" + domain)).sort();
  const generic = same.filter(e => GENERIC_LOCAL.has(e.split("@")[0]));
  const base = { domain, cg: res.cg, tax: res.tax, generic: generic.slice(0, 3), pattern: res.pattern };
  const rows = [...res.people].sort((a, b) => roleRank(a.role) - roleRank(b.role)).map(p => {
    const [first, last] = splitHuName(p.name);
    const cands = new Set(PATTERNS.map(pt => makeEmail(pt, first, last, domain)));
    const onSite = same.filter(e => cands.has(e));
    let email, confidence, method;
    if (onSite.length) [email, confidence, method] = [onSite[0], 95, "weboldalon szerepel"];
    else if (res.pattern) [email, confidence, method] = [makeEmail(res.pattern, first, last, domain), 75, `tanult minta (${res.patternSource})`];
    else [email, confidence, method] = [makeEmail(PATTERNS[0], first, last, domain), 35, "alapminta (ellenőrizetlen)"];
    if (mxOk === false) [confidence, method] = [0, method + "; a domain nem fogad levelet"];
    return { ...base, name: p.name, first, last, role: p.role, email, confidence, method, page: p.page };
  });
  if (!rows.length) {
    const any = generic[0] || same[0] || "";
    rows.push({ ...base, name: "", first: "", last: "", role: "", email: any, confidence: any ? 60 : 0,
      method: any ? "általános cím (nem találtam vezetőt)" : (res.error || "nem találtam se nevet, se címet"),
      page: res.pages[0] || "" });
  }
  return rows;
}

/** A popup engedélykéréséhez: az adott domain(ek) összes változata. */
export const originsFor = domains => domains.flatMap(d => [`https://${d}/*`, `https://www.${d}/*`, `http://${d}/*`, `http://www.${d}/*`]);
