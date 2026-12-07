import {
  splitName, findEmail, findPeople, searchLinks, parseCompanyLine, isSuppressed,
  toCSV, SENIORITIES, DEPARTMENTS, cleanDomain,
} from "./lib.js";
import { extractPage } from "./extract.js";

const $ = id => document.getElementById(id);
const store = chrome.storage.local;

// Egyszerű DOM-építő: minden szöveg textContent-ként kerül be (nincs innerHTML a külső adatokkal).
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const state = { settings: { apiKey: "", suppress: [] }, saved: [] };

async function load() {
  const { settings, saved } = await store.get(["settings", "saved"]);
  state.settings = { apiKey: "", suppress: [], ...settings };
  state.saved = saved || [];
  $("apiKey").value = state.settings.apiKey;
  $("suppress").value = state.settings.suppress.join("\n");
  const { leaderForm } = await store.get("leaderForm");
  if (leaderForm) {
    $("companies").value = leaderForm.companies || "";
    $("keywords").value = leaderForm.keywords ?? "";
    $("limit").value = leaderForm.limit || 10;
  }
  buildChips("seniorityBoxes", SENIORITIES, leaderForm?.seniority ?? ["executive"]);
  buildChips("departmentBoxes", DEPARTMENTS, leaderForm?.department ?? ["executive", "management"]);
  renderSaved();
  if (!state.settings.apiKey) {
    $("leadersStatus").textContent = "Hunter-kulcs nélkül cégenként kész keresési linkeket kapsz, ezeket kézzel nyitod meg. A kulcsot a ⚙ fülön adhatod meg.";
  }
}

function buildChips(id, map, checked) {
  $(id).replaceChildren(...Object.entries(map).map(([v, label]) =>
    h("label", {}, h("input", { type: "checkbox", value: v, checked: checked.includes(v) }), label)));
}
const checkedValues = id => [...$(id).querySelectorAll("input:checked")].map(i => i.value);

// ---------- fülek ----------
document.querySelectorAll(".tabs button").forEach(btn => btn.addEventListener("click", () => showTab(btn.dataset.tab)));
function showTab(name) {
  document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
  document.querySelectorAll(".panel").forEach(p => (p.hidden = p.id !== `tab-${name}`));
}

// ---------- oldal beolvasása ----------
async function readActivePage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !/^https:\/\/([a-z]+\.)?linkedin\.com\//.test(tab.url)) {
    $("pageHint").textContent = "Nyiss meg egy LinkedIn profilt a kitöltéshez, vagy írd be kézzel az adatokat.";
    return;
  }
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractPage });
    if (result.type === "profile") {
      const { first, last } = splitName(result.name);
      $("first").value = first; $("last").value = last;
      $("company").value = result.company || "";
      $("headline").value = result.headline || "";
      $("liurl").value = result.url;
      $("pageHint").textContent = result.company
        ? "Kitöltve a megnyitott profilból. Ellenőrizd a nevet és a céget."
        : "A nevet kitöltöttem, a céget nem találtam: írd be kézzel.";
    } else if (result.type === "company") {
      const line = [result.company, result.website ? cleanDomain(result.website) : ""].filter(Boolean).join("; ");
      $("pageHint").textContent = `Cégoldal: ${result.company}. Hozzáadtam a Vezetők fül listájához.`;
      const cur = $("companies").value.trim();
      if (!cur.split("\n").some(l => l.trim() === line)) $("companies").value = cur ? `${cur}\n${line}` : line;
      showTab("leaders");
    } else {
      $("pageHint").textContent = "Nyiss meg egy LinkedIn profilt vagy cégoldalt.";
    }
  } catch (e) {
    $("pageHint").textContent = "Az oldalt nem sikerült beolvasni. Töltsd újra a LinkedIn fület, vagy írd be kézzel az adatokat.";
  }
}

$("swap").addEventListener("click", () => {
  const a = $("first").value; $("first").value = $("last").value; $("last").value = a;
});

// ---------- egy személy ----------
const scoreClass = n => (n >= 80 ? "hi" : n >= 50 ? "mid" : "lo");

$("findBtn").addEventListener("click", async () => {
  const first = $("first").value.trim(), last = $("last").value.trim();
  const company = $("company").value.trim(), domain = $("domain").value.trim();
  const out = $("profileResult");
  if (!first || !last || (!company && !domain)) {
    out.replaceChildren(h("p", { class: "error" }, "Add meg a vezeték- és keresztnevet, valamint a céget vagy a domaint."));
    return;
  }
  $("findBtn").disabled = true;
  out.replaceChildren(h("p", { class: "hint" }, "Keresés…"));
  try {
    const r = await findEmail({ first, last, company, domain, key: state.settings.apiKey });
    if (r.domain && !domain) $("domain").value = r.domain;
    if (isSuppressed(r.email, r.domain, state.settings.suppress)) {
      out.replaceChildren(h("p", { class: "error" }, "Ez a cím vagy domain a tiltólistán van."));
      return;
    }
    const lead = { first, last, company, domain: r.domain, position: $("headline").value, email: r.email,
      confidence: r.confidence, method: r.method, verification: "", linkedin: $("liurl").value,
      alternatives: r.alternatives.join(" "), note: r.note };
    out.replaceChildren(resultCard(r, lead));
  } catch (e) {
    out.replaceChildren(h("p", { class: "error" }, e.message));
  } finally { $("findBtn").disabled = false; }
});

function resultCard(r, lead) {
  if (!r.email) {
    return h("div", { class: "card" }, h("div", {}, "Nem találtam címet."),
      r.note && h("div", { class: "meta" }, r.note),
      r.alternatives.length ? h("div", { class: "meta" }, "Lehetséges: ", r.alternatives.join(", ")) : null);
  }
  return h("div", { class: "card" },
    h("div", { class: "email" }, r.email),
    h("div", { class: "meta" },
      h("span", { class: `score ${scoreClass(r.confidence)}` }, `${r.confidence}%`),
      ` · ${r.method === "hunter" ? "Hunter" : "mintából becsülve, ellenőrizetlen"}`,
      ` · MX: ${r.mx}`, r.provider ? ` · ${r.provider}` : ""),
    r.note && h("div", { class: "meta" }, r.note),
    r.alternatives.length ? h("div", { class: "meta" }, "Alternatívák: ", r.alternatives.join(", ")) : null,
    h("div", { class: "actions" },
      h("button", { onclick: () => copy(r.email) }, "Másolás"),
      h("button", { onclick: e => { saveLead(lead); e.target.textContent = "Mentve ✓"; e.target.disabled = true; } }, "Mentés a listába")));
}

async function copy(text) { await navigator.clipboard.writeText(text); }

// ---------- vezetők ----------
$("leadersBtn").addEventListener("click", async () => {
  const lines = $("companies").value.split("\n").map(parseCompanyLine).filter(Boolean);
  const seniority = checkedValues("seniorityBoxes"), department = checkedValues("departmentBoxes");
  const keywords = $("keywords").value, limit = Math.min(100, Math.max(1, +$("limit").value || 10));
  await store.set({ leaderForm: { companies: $("companies").value, seniority, department, keywords, limit } });

  const out = $("leadersResult"), status = $("leadersStatus");
  if (!lines.length) { status.textContent = "Adj meg legalább egy céget."; return; }
  out.replaceChildren();
  const key = state.settings.apiKey;

  if (!key) {
    status.textContent = "Hunter-kulcs nélkül: nyisd meg a linkeket, majd a megtalált profilokon használd a Profil fület.";
    const roles = keywords.trim() ? keywords.split(",").map(s => s.trim()).filter(Boolean).join(" OR ") : undefined;
    out.replaceChildren(...lines.map(({ company, domain }) => {
      const name = company || domain;
      const l = searchLinks(name, roles);
      return h("div", { class: "card" }, h("div", { class: "company-head" }, name),
        h("div", { class: "actions" },
          h("a", { href: l.linkedin, target: "_blank" }, "LinkedIn keresés"), " · ",
          h("a", { href: l.google, target: "_blank" }, "Google keresés")));
    }));
    return;
  }

  $("leadersBtn").disabled = true;
  let total = 0;
  for (let i = 0; i < lines.length; i++) {
    const { company, domain } = lines[i];
    status.textContent = `Keresés: ${company || domain} (${i + 1}/${lines.length})…`;
    const block = h("div", {});
    out.append(block);
    try {
      const { people, pattern } = await findPeople({ domain, company, seniority, department, keywords, limit, key });
      const visible = people.filter(p => !isSuppressed(p.email, p.domain, state.settings.suppress));
      total += visible.length;
      const head = h("div", { class: "company-head" }, people[0]?.company || company || domain,
        h("small", {}, `${visible.length} fő${pattern ? ` · minta: ${pattern}` : ""}`));
      const bulk = visible.length ? h("button", { onclick: e => { visible.map(personToLead).forEach(saveLead); e.target.textContent = "Mind mentve ✓"; e.target.disabled = true; } }, "Mind mentése") : null;
      block.replaceChildren(head, visible.length
        ? h("div", { class: "list" }, ...visible.map(personCard), bulk)
        : h("p", { class: "hint" }, "Nincs találat ezekkel a szűrőkkel. Próbáld lazábbra venni őket."));
    } catch (e) {
      block.replaceChildren(h("div", { class: "company-head" }, company || domain), h("p", { class: "error" }, e.message));
      if (/limit|quota|429|exceeded/i.test(e.message)) break;
    }
    await new Promise(r => setTimeout(r, 300)); // Hunter rate limit
  }
  status.textContent = `Kész: ${total} fő ${lines.length} cégből.`;
  $("leadersBtn").disabled = false;
});

const personToLead = p => ({ first: p.first, last: p.last, company: p.company, domain: p.domain, position: p.position,
  email: p.email, confidence: p.confidence, method: "hunter", verification: p.verification, linkedin: p.linkedin,
  alternatives: "", note: "" });

function personCard(p) {
  const lead = personToLead(p);
  return h("div", { class: "card" },
    h("div", {}, h("strong", {}, `${p.last} ${p.first}`.trim() || "(név nélkül)"), p.position ? ` – ${p.position}` : ""),
    h("div", { class: "email" }, p.email),
    h("div", { class: "meta" },
      h("span", { class: `score ${scoreClass(p.confidence)}` }, `${p.confidence}%`),
      p.verification ? ` · ellenőrzés: ${p.verification}` : "",
      p.department ? ` · ${DEPARTMENTS[p.department] || p.department}` : ""),
    h("div", { class: "actions" },
      h("button", { onclick: () => copy(p.email) }, "Másolás"),
      p.linkedin ? h("a", { href: p.linkedin, target: "_blank" }, "LinkedIn") : null,
      h("button", { onclick: e => { saveLead(lead); e.target.textContent = "Mentve ✓"; e.target.disabled = true; } }, "Mentés")));
}

// ---------- mentett lista ----------
async function saveLead(lead) {
  if (!lead.email || state.saved.some(s => s.email.toLowerCase() === lead.email.toLowerCase())) return;
  state.saved.push({ ...lead, source: lead.method === "hunter" ? "Hunter.io" : "kézi bevitel / nyilvános LinkedIn profil",
    saved_at: new Date().toISOString().slice(0, 19).replace("T", " ") });
  await store.set({ saved: state.saved });
  renderSaved();
}

function renderSaved() {
  $("savedCount").textContent = state.saved.length;
  $("savedList").replaceChildren(...(state.saved.length ? state.saved.map((s, i) =>
    h("div", { class: "card" },
      h("div", {}, h("strong", {}, `${s.last} ${s.first}`.trim()), s.company ? ` – ${s.company}` : ""),
      h("div", { class: "email" }, s.email),
      h("div", { class: "meta" }, `${s.confidence}% · ${s.method === "hunter" ? "Hunter" : "minta"}`, s.position ? ` · ${s.position}` : ""),
      h("div", { class: "actions" }, h("button", { onclick: async () => {
        state.saved.splice(i, 1); await store.set({ saved: state.saved }); renderSaved();
      } }, "Törlés"))))
    : [h("p", { class: "hint" }, "Még nincs mentett kapcsolat.")]));
}

$("exportBtn").addEventListener("click", () => {
  if (!state.saved.length) return;
  const blob = new Blob([toCSV(state.saved)], { type: "text/csv;charset=utf-8" });
  const a = h("a", { href: URL.createObjectURL(blob), download: `leadek-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$("clearBtn").addEventListener("click", async () => {
  if (!state.saved.length || !confirm(`Biztosan törlöd mind a(z) ${state.saved.length} mentett kapcsolatot?`)) return;
  state.saved = []; await store.set({ saved: [] }); renderSaved();
});

// ---------- beállítások ----------
$("saveSettings").addEventListener("click", async () => {
  state.settings = {
    apiKey: $("apiKey").value.trim(),
    suppress: $("suppress").value.split("\n").map(s => s.trim().toLowerCase()).filter(Boolean),
  };
  await store.set({ settings: state.settings });
  $("settingsStatus").textContent = "Mentve.";
  $("leadersStatus").textContent = "";
});

load().then(readActivePage);
