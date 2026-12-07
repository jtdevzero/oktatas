#!/usr/bin/env python3
"""Email-cím kereső hidegmegkereséshez.

Név + cég domain -> valószínű céges email cím.
  1. Ha van HUNTER_API_KEY: a Hunter email-finder API adja a címet és a pontszámot.
  2. Ha nincs: gyakori mintákból jelölteket generál, és ellenőrzi, hogy a domain fogad-e levelet (MX).

Nem tölt le semmit a LinkedInről: a bemenetet te adod (CSV vagy parancssor).
Csak a Python standard könyvtárát használja (a dnspython opcionális).
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone

import scan

HUNTER_BASE = "https://api.hunter.io/v2"

# Gyakoriság szerinti sorrend (európai B2B tapasztalat alapján).
PATTERNS = [
    "{f}.{l}",   # janos.kovacs
    "{f}{l}",    # janoskovacs
    "{fi}{l}",   # jkovacs
    "{fi}.{l}",  # j.kovacs
    "{f}",       # janos
    "{l}.{f}",   # kovacs.janos
    "{l}{f}",    # kovacsjanos
    "{l}",       # kovacs
    "{f}_{l}",   # janos_kovacs
    "{f}-{l}",   # janos-kovacs
    "{l}{fi}",   # kovacsj
    "{f}{li}",   # janosk
]


def normalize(part: str) -> str:
    """Ékezetek és nem betű karakterek eltávolítása: 'Szőke-Nagy Ádám' -> 'szokenagyadam'."""
    s = unicodedata.normalize("NFKD", part.strip().lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]", "", s)


def clean_domain(value: str) -> str:
    v = value.strip().lower()
    if "@" in v:
        v = v.split("@", 1)[1]
    v = re.sub(r"^https?://", "", v)
    v = v.split("/", 1)[0]
    return v.removeprefix("www.")


def candidates(first: str, last: str, domain: str) -> list[str]:
    f, l = normalize(first), normalize(last)
    if not f or not l:
        return []
    parts = {"f": f, "l": l, "fi": f[0], "li": l[0]}
    seen: list[str] = []
    for p in PATTERNS:
        email = f"{p.format(**parts)}@{domain}"
        if email not in seen:
            seen.append(email)
    return seen


# ---------- DNS ----------
_mx_cache: dict[str, list[str] | None] = {}
DOH_URLS = ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"]


def mx_records(domain: str) -> list[str] | None:
    """MX hostok listája; [] ha a domainnek nincs MX rekordja; None ha a lekérdezés nem sikerült."""
    if domain in _mx_cache:
        return _mx_cache[domain]
    hosts: list[str] | None = None
    try:
        import dns.resolver  # type: ignore
        import dns.exception  # type: ignore

        try:
            hosts = [str(r.exchange).rstrip(".") for r in dns.resolver.resolve(domain, "MX")]
        except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
            hosts = []
        except dns.exception.DNSException:
            hosts = None
    except ImportError:
        for base in DOH_URLS:
            url = f"{base}?{urllib.parse.urlencode({'name': domain, 'type': 'MX'})}"
            req = urllib.request.Request(url, headers={"accept": "application/dns-json"})
            try:
                with urllib.request.urlopen(req, timeout=10) as r:
                    data = json.load(r)
            except Exception:
                continue
            if data.get("Status") not in (0, 3):  # 0 = OK, 3 = NXDOMAIN
                continue
            hosts = [a["data"].split()[-1].rstrip(".") for a in data.get("Answer", []) if a.get("type") == 15]
            break
    _mx_cache[domain] = hosts
    return hosts


def mail_provider(mx: list[str] | None) -> str:
    joined = " ".join(mx or []).lower()
    if "google" in joined:
        return "Google Workspace"
    if "outlook" in joined or "microsoft" in joined:
        return "Microsoft 365"
    return "egyéb" if mx else ""


# ---------- Hunter ----------
def hunter_get(endpoint: str, params: dict, key: str) -> dict:
    params = {**params, "api_key": key}
    url = f"{HUNTER_BASE}/{endpoint}?{urllib.parse.urlencode(params)}"
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.load(r).get("data", {}) or {}
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 2:
                time.sleep(2 ** attempt * 2)
                continue
            body = e.read().decode(errors="replace")[:200]
            raise RuntimeError(f"Hunter {endpoint} HTTP {e.code}: {body}") from e
    return {}


@dataclass
class Result:
    first_name: str
    last_name: str
    domain: str
    email: str = ""
    confidence: int = 0
    method: str = ""
    mx_ok: bool | None = None
    provider: str = ""
    alternatives: list[str] = field(default_factory=list)
    note: str = ""
    linkedin_url: str = ""
    checked_at: str = ""

    def row(self) -> dict:
        return {
            "first_name": self.first_name,
            "last_name": self.last_name,
            "domain": self.domain,
            "email": self.email,
            "confidence": self.confidence,
            "method": self.method,
            "mx_ok": {True: "igen", False: "nem", None: "ismeretlen"}[self.mx_ok],
            "provider": self.provider,
            "alternatives": " ".join(self.alternatives),
            "note": self.note,
            "linkedin_url": self.linkedin_url,
            "source": "kézi bevitel / LinkedIn profil (nyilvános)",
            "checked_at": self.checked_at,
        }


def find(first: str, last: str, domain: str, key: str | None, linkedin_url: str = "") -> Result:
    domain = clean_domain(domain)
    res = Result(first, last, domain, linkedin_url=linkedin_url,
                 checked_at=datetime.now(timezone.utc).isoformat(timespec="seconds"))
    if not domain:
        res.note = "hiányzó domain"
        return res
    mx = mx_records(domain)
    res.mx_ok, res.provider = (None if mx is None else bool(mx)), mail_provider(mx)
    cands = candidates(first, last, domain)
    if not cands:
        res.note = "hiányzó név"
        return res
    if mx == []:
        res.note = "a domain nem fogad levelet (nincs MX rekord)"
        res.alternatives = cands[:3]
        return res
    if mx is None:
        res.note = "MX ellenőrzés nem sikerült (hálózati hiba)"

    if key:
        try:
            data = hunter_get("email-finder", {"domain": domain, "first_name": first, "last_name": last}, key)
            if data.get("email"):
                res.email = data["email"]
                res.confidence = int(data.get("score") or 0)
                res.method = "hunter"
                ver = (data.get("verification") or {}).get("status")
                if ver:
                    res.note = f"hunter ellenőrzés: {ver}"
                res.alternatives = [c for c in cands if c != res.email][:3]
                return res
            res.note = "; ".join(filter(None, [res.note, "Hunter nem talált címet, mintából becsülve"]))
        except RuntimeError as e:
            res.note = "; ".join(filter(None, [res.note, f"{e} – mintából becsülve"]))

    res.email = cands[0]
    res.alternatives = cands[1:4]
    res.method = "minta"
    res.confidence = 40 if mx else 20  # csak becslés: ellenőrizetlen
    return res


# ---------- Vezetők keresése (Hunter domain-search) ----------
LEADER_RE = re.compile(
    r"(?<![^\W\d_])(ceo|cto|cfo|coo|cmo|cio|chief|founder|co-?founder|owner|president|vp|vice president|director|"
    r"head of|managing|partner|alapító|tulajdonos|ügyvezető|igazgató|elnök|vezérigazgató|vezető)(?![^\W\d_])",
    re.IGNORECASE,
)


def find_people(domain: str, company: str, key: str, seniority: str, department: str,
                keywords: list[str], limit: int) -> list[dict]:
    params = {"type": "personal", "limit": str(limit)}
    if domain:
        params["domain"] = clean_domain(domain)
    else:
        params["company"] = company
    if seniority:
        params["seniority"] = seniority
    if department:
        params["department"] = department
    data = hunter_get("domain-search", params, key)
    people = []
    for e in data.get("emails", []):
        pos = e.get("position") or ""
        if keywords and not any(k in pos.lower() for k in keywords):
            continue
        li = e.get("linkedin") or ""
        people.append({
            "company": data.get("organization") or company,
            "domain": data.get("domain") or domain,
            "first_name": e.get("first_name") or "",
            "last_name": e.get("last_name") or "",
            "position": pos,
            "seniority": e.get("seniority") or "",
            "department": e.get("department") or "",
            "email": e.get("value") or "",
            "confidence": e.get("confidence") or 0,
            "verification": (e.get("verification") or {}).get("status") or "",
            "linkedin_url": li if li.startswith("http") or not li else f"https://www.linkedin.com/in/{li}",
            "source": "Hunter.io",
            "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        })
    people.sort(key=lambda p: (not LEADER_RE.search(p["position"]), -p["confidence"]))
    return people


def search_links(company: str, roles: str) -> dict:
    li = "https://www.linkedin.com/search/results/people/?" + urllib.parse.urlencode(
        {"keywords": f"{company} {roles.replace(' OR ', ' ')}"})
    g = "https://www.google.com/search?" + urllib.parse.urlencode({"q": f'site:linkedin.com/in "{company}" ({roles})'})
    return {"company": company, "linkedin_search": li, "google_search": g}


LEGAL_RE = re.compile(r"\b(kft|zrt|nyrt|bt|kkt|ev|rt|ltd|llc|inc|gmbh|ag|plc|co|corp|group|holding|hungary|magyarorszag)\b\.?",
                      re.IGNORECASE)


def guess_domain(company: str) -> str:
    slug = normalize(LEGAL_RE.sub(" ", company.replace("&", " and ")))
    for tld in ("hu", "com", "eu", "io"):
        d = f"{slug}.{tld}"
        if slug and mx_records(d):
            return d
    return ""


def run_scan(args, suppressed: set[str]) -> int:
    """Impresszum / kapcsolat oldalak átnézése, vezetők neve, címek a megtanult mintával."""
    with open(args.companies, newline="", encoding="utf-8-sig") as fh:
        rows = list(csv.DictReader(fh))
    out: list[dict] = []
    for n, row in enumerate(rows, 1):
        company = pick(row, "company", "ceg", "cég", "cegnev", "cégnév", "name")
        domain = clean_domain(pick(row, "domain", "website", "weboldal"))
        if not domain and company:
            domain = guess_domain(company)
        label = company or domain
        if not domain:
            print(f"[{n}/{len(rows)}] {label}: nincs domain, kihagyva", file=sys.stderr)
            continue
        if domain in suppressed:
            continue
        res = scan.scan_domain(domain)
        mx = mx_records(domain)
        for r in scan.people_rows(res, mx_ok=None if mx is None else bool(mx)):
            if r["email"].lower() in suppressed:
                continue
            out.append({"company": company, **r, "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds")})
        names = ", ".join(f"{p['name']} ({p['role']})" for p in res["people"]) or res["error"] or "nincs név"
        print(f"[{n}/{len(rows)}] {label}: {names}" + (f" | minta: {res['pattern']}" if res["pattern"] else ""),
              file=sys.stderr)
    if out:
        with open(args.output, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=list(out[0].keys()))
            w.writeheader()
            w.writerows(out)
    print(f"Kész: {len(out)} sor -> {args.output}", file=sys.stderr)
    return 0


def run_companies(args, key: str | None, suppressed: set[str]) -> int:
    with open(args.companies, newline="", encoding="utf-8-sig") as fh:
        rows = list(csv.DictReader(fh))
    keywords = [k.strip().lower() for k in args.keywords.split(",") if k.strip()]
    out: list[dict] = []
    for n, row in enumerate(rows, 1):
        company = pick(row, "company", "ceg", "cég", "cegnev", "cégnév", "name")
        domain = clean_domain(pick(row, "domain", "website", "weboldal"))
        label = company or domain
        if not label or domain in suppressed:
            continue
        if not key:
            roles = " OR ".join(keywords) if keywords else "CEO OR ügyvezető OR igazgató OR founder"
            out.append(search_links(label, roles))
            continue
        try:
            people = find_people(domain, company, key, args.seniority, args.department, keywords, args.limit)
        except RuntimeError as e:
            print(f"[{n}/{len(rows)}] {label}: {e}", file=sys.stderr)
            if "429" in str(e) or "quota" in str(e).lower():
                break
            continue
        people = [p for p in people if p["email"].lower() not in suppressed]
        out.extend(people)
        print(f"[{n}/{len(rows)}] {label}: {len(people)} fő", file=sys.stderr)
        time.sleep(0.3)
    if out:
        with open(args.output, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=list(out[0].keys()))
            w.writeheader()
            w.writerows(out)
    what = "fő" if key else "keresési link (Hunter-kulcs nélkül)"
    print(f"Kész: {len(out)} {what} -> {args.output}", file=sys.stderr)
    return 0


# ---------- CLI ----------
def load_suppression(path: str | None) -> set[str]:
    if not path or not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as fh:
        return {line.strip().lower() for line in fh if line.strip() and not line.startswith("#")}


def pick(row: dict, *names: str) -> str:
    lower = {k.strip().lower(): (v or "") for k, v in row.items() if k}
    for n in names:
        if lower.get(n):
            return lower[n].strip()
    return ""


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Céges email cím kereső hidegmegkereséshez.")
    ap.add_argument("--input", "-i", help="Bemeneti CSV (first_name,last_name,domain[,linkedin_url])")
    ap.add_argument("--output", "-o", default="eredmeny.csv", help="Kimeneti CSV (alap: eredmeny.csv)")
    ap.add_argument("--first", help="Keresztnév (egyetlen kereséshez)")
    ap.add_argument("--last", help="Vezetéknév (egyetlen kereséshez)")
    ap.add_argument("--domain", help="Cég domain, pl. ceg.hu")
    ap.add_argument("--suppress", default="tiltolista.txt",
                    help="Nem megkereshető címek/domainek listája (alap: tiltolista.txt)")
    ap.add_argument("--no-hunter", action="store_true", help="Hunter API kihagyása akkor is, ha van kulcs")
    ap.add_argument("--companies", "-c", help="Cégek CSV-je (company,domain): a releváns vezetők keresése")
    ap.add_argument("--scan", action="store_true",
                    help="--companies mellett: a cégek weboldalán (impresszum, kapcsolat, csapat) keres vezetőket, Hunter nélkül")
    ap.add_argument("--seniority", default="executive", help="Szint: executive,senior,junior (alap: executive)")
    ap.add_argument("--department", default="executive,management",
                    help="Terület: executive,management,sales,marketing,it,finance,hr,operations (alap: executive,management)")
    ap.add_argument("--keywords", default="", help="Beosztás kulcsszavak vesszővel, pl. 'ceo,ügyvezető,sales director'")
    ap.add_argument("--limit", type=int, default=10, help="Max. fő cégenként (alap: 10)")
    args = ap.parse_args(argv)

    key = None if args.no_hunter else os.environ.get("HUNTER_API_KEY")
    suppressed = load_suppression(args.suppress)

    if args.companies and args.scan:
        return run_scan(args, suppressed)
    if args.companies:
        return run_companies(args, key, suppressed)

    if args.first and args.last and args.domain:
        r = find(args.first, args.last, args.domain, key)
        if r.email.lower() in suppressed or r.domain in suppressed:
            print("Ez a cím vagy domain a tiltólistán van, nem keressük meg.")
            return 0
        print(json.dumps(r.row(), ensure_ascii=False, indent=2))
        return 0

    if not args.input:
        ap.error("adj meg --input CSV-t, vagy --first/--last/--domain értékeket")

    with open(args.input, newline="", encoding="utf-8-sig") as fh:
        rows = list(csv.DictReader(fh))

    out_rows, skipped = [], 0
    for n, row in enumerate(rows, 1):
        first = pick(row, "first_name", "keresztnev", "keresztnév", "first name")
        last = pick(row, "last_name", "vezeteknev", "vezetéknév", "last name")
        domain = pick(row, "domain", "website", "weboldal", "company_domain")
        url = pick(row, "linkedin_url", "linkedin", "profile_url")
        if clean_domain(domain) in suppressed:
            skipped += 1
            continue
        r = find(first, last, domain, key, url)
        if r.email.lower() in suppressed:
            skipped += 1
            continue
        out_rows.append(r.row())
        print(f"[{n}/{len(rows)}] {first} {last} -> {r.email or '-'} ({r.method or r.note})", file=sys.stderr)
        if key:
            time.sleep(0.2)  # a Hunter rate limit miatt

    if out_rows:
        with open(args.output, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=list(out_rows[0].keys()))
            w.writeheader()
            w.writerows(out_rows)
    print(f"Kész: {len(out_rows)} sor -> {args.output}" + (f", {skipped} kihagyva (tiltólista)" if skipped else ""),
          file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
