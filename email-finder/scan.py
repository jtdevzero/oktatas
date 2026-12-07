"""Cég weboldalának átnézése: impresszum, kapcsolat, rólunk, csapat, adatkezelési tájékoztató.

Kinyeri a vezetők nevét és szerepkörét, a weboldalon szereplő email címeket, a cégjegyzékszámot és
az adószámot. A személyes címekből megtanulja a cég email mintáját, és azzal képezi a vezetők címét.

Udvarias: betartja a robots.txt-t, legfeljebb MAX_PAGES oldalt olvas be, az oldalak között vár.
"""
from __future__ import annotations

import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from collections import Counter
from html.parser import HTMLParser

USER_AGENT = "Mozilla/5.0 (compatible; LeadFinder/0.2; +impresszum-kereso)"
MAX_PAGES = 8
MAX_BYTES = 1_500_000
DELAY = 0.5

PATTERNS = [
    "{f}.{l}", "{f}{l}", "{fi}{l}", "{fi}.{l}", "{f}", "{l}.{f}",
    "{l}{f}", "{l}", "{f}_{l}", "{f}-{l}", "{l}{fi}", "{f}{li}",
]

PAGE_HINT = re.compile(
    r"impresszum|impressum|imprint|kapcsolat|contact|r[oó]lunk|about|csapat|team|munkat[aá]rs|vezet[oő]s[eé]g|"
    r"management|adatv[eé]delem|adatkezel|privacy|c[eé]gadat|c[eé]ginform", re.IGNORECASE)
COMMON_PATHS = ["/impresszum", "/kapcsolat", "/rolunk", "/impressum", "/contact", "/about", "/csapat"]

HU_GIVEN = set("""adam adrienn agnes akos alexandra andras andrea aniko anita anna attila balazs
bence bernadett csaba daniel david denes dora edit eniko erika erzsebet eszter eva ferenc gabor gabriella
gergely gergo gyorgy gyula hajnalka henrietta ildiko imre istvan janos jozsef judit julia katalin kata
kinga klara krisztian krisztina laszlo levente lili lilla marcell marianna marta marton mate matyas melinda
mihaly miklos monika nikolett noemi norbert orsolya otto peter petra reka richard robert roland sandor
sara szabolcs szilvia tamas tibor timea vanda viktor viktoria zoltan zsofia zsolt zsuzsanna dorina boglarka
botond barnabas benedek csilla emese fanni flora jeno kristof lajos laura nora renata rita szabina vivien
agota aliz beata bela bianka brigitta dezso elemer endre erno erik geza hanna ilona iren jolan karoly
kornel lorand lorinc magdolna maria mark nandor nikoletta oliver pal piroska rozsa szilard tunde valeria
veronika""".split())

GENERIC_LOCAL = set("""info office iroda hello hi contact kapcsolat sales ertekesites support ugyfelszolgalat
admin marketing hr karrier allas jobs szamlazas penzugy finance konyveles adatvedelem dpo gdpr privacy
noreply no-reply webmaster web postmaster titkarsag recepcio rendeles order orders shop bolt sajto press media
uzlet ajanlat ajanlatkeres service szerviz help team mail email posta foglalas booking""".split())

NOT_NAME = set("""kft zrt nyrt bt kkt rt ltd llc inc gmbh budapest magyarorszag hungary utca ut ter krt korut
tel telefon fax email adatkezelo adatfeldolgozo szekhely cim ceg cegjegyzekszam adoszam nev neve
kapcsolat impresszum tarhely tarhelyszolgaltato szolgaltato kozpont iroda ugyfelszolgalat felelos
szerkeszto kiado hirlevel altalanos szerzodesi feltetelek""".split())

ROLE = (r"(?i:ügyvezető(?:\s+igazgató)?|ügyvezetője|cégvezető|vezérigazgató|igazgató|tulajdonos|alapító|"
        r"társalapító|elnök|kapcsolattartó|képviselő(?:\s+neve)?|képviseli|cégjegyzésre\s+jogosult|képviseletre\s+jogosult|"
        r"CEO|COO|CFO|CTO|Managing\s+Director|Geschäftsführer|Co-?Founder|Founder|Owner|Director|"
        r"sales\s+director|kereskedelmi\s+igazgató|értékesítési\s+vezető|üzletfejlesztési\s+vezető)")
UP, LO = "A-ZÁÉÍÓÖŐÚÜŰ", "a-záéíóöőúüű"
NAME = rf"(?:(?:Dr|dr|Prof|ifj|id)\.\s*)?[{UP}][{LO}]+(?:[ -][{UP}][{LO}]+){{1,2}}"
RE_ROLE_NAME = re.compile(rf"(?P<role>{ROLE})[^\n:]{{0,25}}?[:\-–]\s*(?P<name>{NAME})", re.UNICODE)
RE_NAME_ROLE = re.compile(
    rf"(?P<name>{NAME})\s*[,\-–|(]?\s*(?:(?i:a|az)\s+)?(?:(?i:cég|társaság|vállalat)\s+)?(?P<role>{ROLE})(?:j?[ae])?(?![{LO}])",
    re.UNICODE)
RE_NAME_LINE = re.compile(rf"^\s*(?P<name>{NAME})\s*$", re.UNICODE)
RE_ROLE_LINE = re.compile(rf"^\s*(?P<role>{ROLE})(?![{LO}])", re.UNICODE)
RE_EMAIL = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
RE_CG = re.compile(r"(?:Cg\.?|c[ée]gjegyz[ée]ksz[áa]m[^\d]{0,10})\s*(\d{2}\s?-\s?\d{2}\s?-\s?\d{6})", re.IGNORECASE)
RE_TAX = re.compile(r"ad[óo]sz[áa]m[^\d]{0,10}(\d{8}-\d-\d{2})", re.IGNORECASE)


def ascii_fold(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.lower())
    return "".join(c for c in s if not unicodedata.combining(c))


def normalize(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", ascii_fold(s))


def deobfuscate(text: str) -> str:
    """'kovacs.janos [kukac] ceg [pont] hu' -> 'kovacs.janos@ceg.hu'"""
    t = re.sub(r"\s*[\[(]\s*(?:kukac|at|@)\s*[\])]\s*", "@", text, flags=re.IGNORECASE)
    t = re.sub(r"\s+kukac\s+", "@", t, flags=re.IGNORECASE)
    t = re.sub(r"\s*[\[(]\s*(?:pont|dot)\s*[\])]\s*", ".", t, flags=re.IGNORECASE)
    return t


class _Page(HTMLParser):
    BLOCK = {"p", "div", "br", "li", "tr", "td", "th", "h1", "h2", "h3", "h4", "h5", "h6", "section",
             "article", "header", "footer", "address", "dt", "dd", "span"}
    SKIP = {"script", "style", "noscript", "svg", "template"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.links: list[tuple[str, str]] = []
        self.mailtos: list[str] = []
        self._skip = 0
        self._a: list | None = None

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self._skip += 1
        if tag in self.BLOCK:
            self.parts.append("\n")
        if tag == "a":
            href = dict(attrs).get("href") or ""
            if href.lower().startswith("mailto:"):
                self.mailtos.append(urllib.parse.unquote(href[7:].split("?")[0]))
            self._a = [href, ""]

    def handle_endtag(self, tag):
        if tag in self.SKIP and self._skip:
            self._skip -= 1
        if tag in self.BLOCK:
            self.parts.append("\n")
        if tag == "a" and self._a is not None:
            self.links.append((self._a[0], self._a[1].strip()))
            self._a = None

    def handle_data(self, data):
        if self._skip:
            return
        self.parts.append(data)
        if self._a is not None:
            self._a[1] += data

    @property
    def text(self) -> str:
        t = "".join(self.parts).replace("\xa0", " ")
        lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in t.split("\n")]
        return "\n".join(ln for ln in lines if ln)


def parse_html(html: str) -> _Page:
    p = _Page()
    try:
        p.feed(html)
    except Exception:
        pass
    return p


# ---------- letöltés ----------
def http_get(url: str) -> tuple[str, str] | None:
    """(végső URL, HTML) vagy None."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,*/*;q=0.5"})
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            ctype = r.headers.get("Content-Type") or "text/html"
            if "html" not in ctype and "text/plain" not in ctype:
                return None
            raw = r.read(MAX_BYTES)
            charset = r.headers.get_content_charset()
            if not charset:
                m = re.search(rb'charset=["\']?([\w-]+)', raw[:3000])
                charset = m.group(1).decode() if m else "utf-8"
            try:
                return r.geturl(), raw.decode(charset, errors="replace")
            except LookupError:
                return r.geturl(), raw.decode("utf-8", errors="replace")
    except (urllib.error.URLError, TimeoutError, ValueError, ConnectionError, OSError):
        return None


# ---------- kinyerés ----------
def clean_name(raw: str) -> str | None:
    name = re.sub(r"^(?:Dr|dr|Prof|ifj|id)\.\s*", "", raw.strip())
    tokens = name.split()
    if len(tokens) < 2 or len(tokens) > 3:
        return None
    if any(normalize(t) in NOT_NAME for t in re.split(r"[ -]", name)):
        return None
    return name


def split_name(name: str) -> tuple[str, str]:
    """(keresztnév, vezetéknév). Magyar oldalon jellemzően 'Vezetéknév Keresztnév' a sorrend."""
    tokens = name.split()
    first_tok, last_tok = normalize(tokens[0]), normalize(tokens[-1])
    if first_tok in HU_GIVEN and last_tok not in HU_GIVEN:
        return tokens[0], " ".join(tokens[1:])
    return tokens[-1], " ".join(tokens[:-1])


def looks_like_person(name: str, explicit: bool) -> bool:
    toks = [normalize(t) for t in name.split()]
    return explicit or any(t in HU_GIVEN for t in toks)


WEAK_ROLE = re.compile(r"(?i)képvisel|cégjegyzésre|képviseletre|kapcsolattartó")


def extract_people(text: str) -> list[dict]:
    found: dict[str, dict] = {}

    def add(raw_name: str, role: str, explicit: bool):
        name = clean_name(raw_name)
        if not name or not looks_like_person(name, explicit):
            return
        key = normalize(name)
        role = re.sub(r"\s+", " ", role).strip()
        if key not in found or (WEAK_ROLE.match(found[key]["role"]) and not WEAK_ROLE.match(role)):
            found[key] = {"name": name, "role": role}

    for m in RE_ROLE_NAME.finditer(text):
        add(m.group("name"), m.group("role"), explicit=True)
    for m in RE_NAME_ROLE.finditer(text):
        add(m.group("name"), m.group("role"), explicit=False)
    lines = text.split("\n")
    for a, b in zip(lines, lines[1:]):
        nm, rl = RE_NAME_LINE.match(a), RE_ROLE_LINE.match(b)
        if nm and rl:
            add(nm.group("name"), rl.group("role"), explicit=False)
    return list(found.values())


def extract_emails(text: str, mailtos: list[str]) -> set[str]:
    out = set()
    for e in RE_EMAIL.findall(deobfuscate(text)) + mailtos:
        e = e.strip().strip(".").lower()
        if re.search(r"\.(png|jpe?g|gif|svg|webp)$", e) or "example" in e or "sentry" in e:
            continue
        out.add(e)
    return out


def pattern_from(local: str, first: str, last: str) -> str | None:
    f, l = normalize(first), normalize(last)
    if not f or not l:
        return None
    parts = {"f": f, "l": l, "fi": f[0], "li": l[0]}
    for p in PATTERNS:
        if p.format(**parts) == local:
            return p
    return None


def infer_pattern(local: str) -> str | None:
    """Név nélkül, a helyi részből: 'kovacs.janos' -> '{l}.{f}' (ha a második tag ismert keresztnév)."""
    m = re.fullmatch(r"([a-z]+)([._-])([a-z]+)", local)
    if not m:
        return None
    a, sep, b = m.groups()
    if b in HU_GIVEN and a not in HU_GIVEN:
        return "{l}" + sep + "{f}"
    if a in HU_GIVEN and b not in HU_GIVEN:
        return "{f}" + sep + "{l}"
    return None


def make_email(pattern: str, first: str, last: str, domain: str) -> str:
    f, l = normalize(first), normalize(last)
    return pattern.format(f=f, l=l, fi=f[:1], li=l[:1]) + "@" + domain


# ---------- fő folyamat ----------
def candidate_urls(base: str, page: _Page) -> list[str]:
    host = urllib.parse.urlparse(base).netloc.removeprefix("www.")
    urls: list[str] = []
    for href, label in page.links:
        if not href or href.startswith(("mailto:", "tel:", "javascript:", "#")):
            continue
        u = urllib.parse.urljoin(base, href).split("#")[0]
        pu = urllib.parse.urlparse(u)
        if pu.netloc.removeprefix("www.") != host or re.search(r"\.(pdf|jpe?g|png|zip|docx?)$", pu.path, re.I):
            continue
        if PAGE_HINT.search(pu.path) or PAGE_HINT.search(label):
            urls.append(u)
    urls += [urllib.parse.urljoin(base, p) for p in COMMON_PATHS]
    seen, out = set(), []
    for u in urls:
        k = u.rstrip("/")
        if k not in seen:
            seen.add(k)
            out.append(u)
    return out


def scan_domain(domain: str, fetch=http_get, robots: bool = True, delay: float = DELAY, max_pages: int = MAX_PAGES) -> dict:
    """Weboldal átnézése. Visszaad: people, emails, generic, pattern, cg, tax, pages, error."""
    domain = domain.strip().lower().removeprefix("www.")
    res = {"domain": domain, "people": [], "emails": set(), "pattern": "", "pattern_source": "",
           "cg": "", "tax": "", "pages": [], "error": ""}
    home = None
    for start in (f"https://{domain}/", f"https://www.{domain}/", f"http://{domain}/"):
        home = fetch(start)
        if home:
            break
    if not home:
        res["error"] = "a weboldal nem érhető el"
        return res
    base, html = home
    rp = None
    if robots:
        got = fetch(urllib.parse.urljoin(base, "/robots.txt"))
        body = got[1] if got and "<html" not in got[1][:500].lower() else ""
        rp = urllib.robotparser.RobotFileParser()
        rp.parse(body.splitlines())

    texts: list[tuple[str, str]] = []
    mailtos: list[str] = []
    page = parse_html(html)
    texts.append((base, page.text))
    mailtos += page.mailtos
    res["pages"].append(base)

    for url in candidate_urls(base, page):
        if len(res["pages"]) >= max_pages:
            break
        if rp and not rp.can_fetch(USER_AGENT, url):
            continue
        time.sleep(delay)
        got = fetch(url)
        if not got or got[0].rstrip("/") in (p.rstrip("/") for p in res["pages"]):
            continue
        p = parse_html(got[1])
        texts.append((got[0], p.text))
        mailtos += p.mailtos
        res["pages"].append(got[0])

    all_text = "\n".join(t for _, t in texts)
    res["emails"] = extract_emails(all_text, mailtos)
    if m := RE_CG.search(all_text):
        res["cg"] = re.sub(r"\s", "", m.group(1))
    if m := RE_TAX.search(all_text):
        res["tax"] = m.group(1)

    people: dict[str, dict] = {}
    for url, text in texts:
        for p in extract_people(text):
            people.setdefault(normalize(p["name"]), {**p, "page": url})
    res["people"] = list(people.values())

    # minta tanulása a weboldalon szereplő személyes címekből
    same = [e for e in res["emails"] if e.endswith("@" + domain)]
    personal = [e for e in same if e.split("@")[0] not in GENERIC_LOCAL and not re.search(r"\d", e.split("@")[0])]
    votes: Counter = Counter()
    for e in personal:
        local = e.split("@")[0]
        matched = False
        for p in res["people"]:
            first, last = split_name(p["name"])
            pat = pattern_from(local, first, last)
            if pat:
                votes[pat] += 3
                matched = True
        if not matched and (pat := infer_pattern(local)):
            votes[pat] += 1
    if votes:
        res["pattern"], score = votes.most_common(1)[0]
        res["pattern_source"] = "névvel egyeztetve" if score >= 3 else "címből kikövetkeztetve"
    return res


TOP_ROLE = re.compile(r"(?i)ügyvezet|vezérigazgató|\bceo\b|managing director|geschäftsführer|tulajdonos|owner|founder|alapító")
MID_ROLE = re.compile(r"(?i)igazgató|director|\bc[otfm]o\b|elnök|vezető|head")


def role_rank(role: str) -> int:
    return 0 if TOP_ROLE.search(role) else 1 if MID_ROLE.search(role) else 2


def people_rows(res: dict, mx_ok: bool | None = None) -> list[dict]:
    """A scan eredményéből CSV-sorok: személyenként egy, vagy egy általános sor, ha nincs név."""
    domain = res["domain"]
    same = sorted(e for e in res["emails"] if e.endswith("@" + domain))
    generic = [e for e in same if e.split("@")[0] in GENERIC_LOCAL]
    base = {"domain": domain, "cegjegyzekszam": res["cg"], "adoszam": res["tax"],
            "generic_emails": " ".join(generic[:3]), "pattern": res["pattern"]}
    rows = []
    for p in sorted(res["people"], key=lambda p: role_rank(p["role"])):
        first, last = split_name(p["name"])
        cands = {make_email(pat, first, last, domain) for pat in PATTERNS}
        on_site = sorted(cands & set(same))
        if on_site:
            email, conf, method = on_site[0], 95, "weboldalon szerepel"
        elif res["pattern"]:
            email, conf, method = make_email(res["pattern"], first, last, domain), 75, f"tanult minta ({res['pattern_source']})"
        else:
            email, conf, method = make_email(PATTERNS[0], first, last, domain), 35, "alapminta (ellenőrizetlen)"
        if mx_ok is False:
            conf, method = 0, method + "; a domain nem fogad levelet"
        rows.append({**base, "name": p["name"], "first_name": first, "last_name": last, "role": p["role"],
                     "email": email, "confidence": conf, "method": method, "source_page": p["page"]})
    if not rows:
        rows.append({**base, "name": "", "first_name": "", "last_name": "", "role": "",
                     "email": generic[0] if generic else (same[0] if same else ""),
                     "confidence": 60 if (generic or same) else 0,
                     "method": "általános cím (nem találtam vezetőt)" if (generic or same) else (res["error"] or "nem találtam se nevet, se címet"),
                     "source_page": res["pages"][0] if res["pages"] else ""})
    return rows
