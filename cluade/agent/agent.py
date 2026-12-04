#!/usr/bin/env python3
"""Közlekedési figyelő – adatfrissítő ügynök a cluade/ dashboardhoz.

Futtatás:  python cluade/agent/agent.py [--force]

Az ügynök a megadott forrásokat ellenőrzi, és kizárólag a cluade/data/
könyvtárba ír. Minden adatcsoport külön kezelt: ha egy forrás hibázik,
a legutóbbi sikeresen ellenőrzött adat megmarad, a csoport pedig hibás /
elavult jelölést kap. Adathiányból soha nem következtet arra, hogy nincs
esemény.

Csak a Python standard könyvtárát használja; a PannonRIS-hirdetmények PDF-
szövegének ellenőrzéséhez a `pypdf` csomag opcionális.
"""
from __future__ import annotations

import gzip
import hashlib
import html
import io
import json
import math
import os
import re
import sys
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Budapest")
ROOT = Path(__file__).resolve().parents[1]          # .../cluade
DATA = ROOT / "data"
CACHE = DATA / "cache"
DASHBOARD = DATA / "dashboard.json"
EVENTS = DATA / "events.json"
EDITORIAL = DATA / "editorial.json"
GEOMETRY = DATA / "hungaria.json"
PAUSE_FILE = ROOT / "agent" / "PAUSED"

AGENT_VERSION = "1.0.0"
USER_AGENT = "oktatas-cluade-dashboard/1.0 (+https://jtdevzero.github.io/oktatas/cluade/)"
HEARTBEAT_MINUTES = 30          # legalább ilyen gyakran rögzítjük az ellenőrzési időt
NOW = datetime.now(TZ).replace(microsecond=0)
TODAY = NOW.date()

HU_MONTHS = {
    "január": 1, "február": 2, "március": 3, "április": 4, "május": 5, "június": 6,
    "július": 7, "augusztus": 8, "szeptember": 9, "október": 10, "november": 11, "december": 12,
}
HU_WEEKDAYS = {"hétfő": 0, "kedd": 1, "szerd": 2, "csütörtök": 3, "péntek": 4, "szombat": 5, "vasárnap": 6}


# --------------------------------------------------------------------------- #
# Segédfüggvények
# --------------------------------------------------------------------------- #
def iso(dt: datetime | None) -> str | None:
    return dt.astimezone(TZ).isoformat(timespec="seconds") if dt else None


def parse_iso(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        d = datetime.fromisoformat(s)
        return d if d.tzinfo else d.replace(tzinfo=TZ)
    except ValueError:
        return None


def log(msg: str) -> None:
    print(f"[{datetime.now(TZ).strftime('%H:%M:%S')}] {msg}", flush=True)


_last_host_hit: dict[str, float] = {}


def http_get(url: str, *, timeout: int = 25, accept: str = "*/*", data: bytes | None = None,
             headers: dict | None = None, min_interval: float = 0.0, retries: int = 1) -> bytes:
    """Egyszerű HTTP GET/POST udvarias ütemezéssel és egy újrapróbálással."""
    host = urllib.parse.urlparse(url).netloc
    if min_interval:
        wait = _last_host_hit.get(host, 0) + min_interval - time.time()
        if wait > 0:
            time.sleep(wait)
    h = {"User-Agent": USER_AGENT, "Accept": accept, "Accept-Encoding": "gzip", "Accept-Language": "hu,en;q=0.5"}
    if headers:
        h.update(headers)
    last_err: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, data=data, headers=h)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
                _last_host_hit[host] = time.time()
                return body
        except urllib.error.HTTPError as e:
            _last_host_hit[host] = time.time()
            last_err = RuntimeError(f"HTTP {e.code} – {url}")
            if e.code in (400, 401, 403, 404, 410, 451):
                break
        except Exception as e:  # hálózati hiba, időtúllépés
            last_err = RuntimeError(f"{type(e).__name__}: {e} – {url}")
        if attempt < retries:
            time.sleep(3 * (attempt + 1))
    raise last_err  # type: ignore[misc]


def get_text(url: str, **kw) -> str:
    return http_get(url, **kw).decode("utf-8", errors="replace")


def get_json(url: str, **kw):
    return json.loads(http_get(url, accept="application/json", **kw).decode("utf-8"))


def strip_tags(s: str) -> str:
    s = re.sub(r"<(script|style)\b.*?</\1>", " ", s, flags=re.S | re.I)
    s = re.sub(r"<br\s*/?>|</p>|</li>|</h\d>", "\n", s, flags=re.I)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    s = re.sub(r"[ \t\r\f\v\u00a0]+", " ", s)
    s = re.sub(r"\s*\n\s*", "\n", s)
    return s.strip()


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", strip_tags(s)).strip()


def short(s: str, n: int = 320) -> str:
    s = re.sub(r"\s+", " ", s).strip()
    if len(s) <= n:
        return s
    cut = s[:n].rsplit(" ", 1)[0]
    return cut.rstrip(",;:") + "…"


def sentence_with(text: str, word: str, n: int = 360) -> str:
    for sent in re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", text)):
        if word.lower() in sent.lower():
            return short(sent, n)
    return ""


def load_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def dump_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1, sort_keys=False) + "\n", encoding="utf-8")
    tmp.replace(path)


def stable_hash(obj) -> str:
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


# --------------------------------------------------------------------------- #
# Magyar dátumok felismerése szövegből
# --------------------------------------------------------------------------- #
_MONTH_RE = "|".join(HU_MONTHS)
_DATE_RE = re.compile(
    rf"(?:(20\d\d)\.\s*)?({_MONTH_RE})\s+(\d{{1,2}})(?:\.|-?\s*(?:á|é|i|t|a|e|j)[a-zéáí]*)?"
    rf"((?:\s*(?:,|és|–|-|valamint)\s*(?:{_MONTH_RE}\s+)?\d{{1,2}}(?:\.|-?\s*(?:á|é|i|t|a|e|j)[a-zéáí]*)?)*)",
    re.I,
)
_STREET_AFTER = re.compile(r"\.?\s*(tér|terét|teret|téri|utca|utcá|út|útja|körút|park|híd|hidat|rakpart|sétány|lakótelep)", re.I)
_NUMDATE_RE = re.compile(r"\b(20\d\d)\.\s*(\d{1,2})\.\s*(\d{1,2})\.")


def _infer_year(month: int, day: int, ref: date, explicit: str | None) -> date | None:
    try:
        if explicit:
            return date(int(explicit), month, day)
        d = date(ref.year, month, day)
    except ValueError:
        return None
    if d < ref - timedelta(days=150):
        d = d.replace(year=ref.year + 1)
    elif d > ref + timedelta(days=215):
        d = d.replace(year=ref.year - 1)
    return d


def extract_dates(text: str, ref: date) -> list[date]:
    out: set[date] = set()
    for m in _DATE_RE.finditer(text):
        if _STREET_AFTER.match(text, m.end()):
            continue      # pl. „Március 15. tér” – utcanév, nem dátum
        year, month_name, day, tail = m.group(1), m.group(2).lower(), int(m.group(3)), m.group(4) or ""
        month = HU_MONTHS[month_name]
        d = _infer_year(month, day, ref, year)
        if d:
            out.add(d)
        for t in re.finditer(rf"(?:({_MONTH_RE})\s+)?(\d{{1,2}})", tail, re.I):
            mth = HU_MONTHS[t.group(1).lower()] if t.group(1) else month
            d2 = _infer_year(mth, int(t.group(2)), ref, year)
            if d2:
                out.add(d2)
    for m in _NUMDATE_RE.finditer(text):
        try:
            out.add(date(int(m.group(1)), int(m.group(2)), int(m.group(3))))
        except ValueError:
            pass
    return sorted(out)


def weekday_dates(text: str, ref: date) -> list[date]:
    """'szombaton', 'ezen a hétvégén' típusú kifejezések a közzététel napjához képest."""
    t = text.lower()
    out = []
    if "hétvég" in t:
        sat = ref + timedelta(days=(5 - ref.weekday()) % 7)
        out += [sat, sat + timedelta(days=1)]
    for name, wd in HU_WEEKDAYS.items():
        if re.search(rf"\b{name}(?:en|n|on|ön|i)?\b", t):
            out.append(ref + timedelta(days=(wd - ref.weekday()) % 7))
    return sorted(set(out))


def is_ranged(text: str) -> bool:
    """Van-e a szövegben időszakot jelölő (-tól/-től … -ig) kifejezés."""
    return bool(re.search(r"\d\s*-?\s*(?:t[óő]l|[aáeé]?t[óő]l|ig|jéig|áig|éig)\b|\bóta\b|további értesítésig|\bfolyamatos", text, re.I))


def classify_timing(dates: list[date], today: date, *, until_only: bool = False, published: date | None = None,
                    discrete: bool = False) -> dict:
    if not dates:
        return {"phase": "ismeretlen", "start": None, "end": None, "dates": []}
    start, end = min(dates), max(dates)
    if until_only and published and published < start:
        start = published
    if end < today:
        phase = "lejárt"
    elif start <= today:
        phase = "aktuális"
        if discrete and len(dates) > 1 and today not in dates:
            phase = "tervezett"      # különálló napok, ma nincs érintett nap
    else:
        phase = "tervezett"
    return {"phase": phase, "start": start.isoformat(), "end": end.isoformat(),
            "dates": [d.isoformat() for d in dates][:12], "discrete": bool(discrete and len(dates) > 1)}


# --------------------------------------------------------------------------- #
# Közös forráslekérések (egy futáson belül gyorsítótárazva)
# --------------------------------------------------------------------------- #
_run_cache: dict[str, object] = {}
_article_cache: dict = {}


def cached(key: str, fn):
    if key not in _run_cache:
        try:
            _run_cache[key] = ("ok", fn())
        except Exception as e:  # noqa: BLE001
            _run_cache[key] = ("err", e)
    status, val = _run_cache[key]
    if status == "err":
        raise val  # type: ignore[misc]
    return val


POLICE_BASE = "https://www.police.hu"
POLICE_LISTS = {
    "forgalmirend": "/hu/hirek-es-informaciok/utinfo/forgalmirend-valtozasok",
    "baleset": "/hu/hirek-es-informaciok/utinfo/baleseti-hirek",
}


def police_list(kind: str, page: int = 0) -> list[dict]:
    def fetch():
        url = POLICE_BASE + POLICE_LISTS[kind] + (f"?page={page}" if page else "")
        t = get_text(url, min_interval=1.5)
        items = []
        for a in re.findall(r"<article>.*?</article>", t, re.S):
            h = re.search(r'<h1><a href="([^"]+)"[^>]*>(.*?)</a>', a, re.S)
            tm = re.search(r'datetime="([^"]+)"', a)
            if not h or not tm:
                continue
            loc = re.search(r'class="location"[^>]*>(.*?)</span>', a, re.S)
            lead = re.search(r'class="lead-text">(.*?)</div>', a, re.S)
            try:
                pub = datetime.strptime(tm.group(1).strip(), "%Y-%m-%d %H:%M").replace(tzinfo=TZ)
            except ValueError:
                continue
            items.append({
                "title": clean(h.group(2)),
                "url": urllib.parse.urljoin(POLICE_BASE, h.group(1)),
                "published": iso(pub),
                "issuer": clean(loc.group(1)) if loc else "",
                "lead": clean(lead.group(1)) if lead else "",
            })
        if len(items) < 3:
            raise RuntimeError(f"police.hu {kind}: a lista szerkezete nem ismerhető fel ({len(items)} elem)")
        return items
    return cached(f"police:{kind}:{page}", fetch)


def police_article(url: str) -> str:
    ent = _article_cache.get(url)
    if ent:
        return ent["text"]
    t = get_text(url, min_interval=1.5)
    m = re.search(r'class="content">(.*?)(?:<div class="content">\s*Kapcsolódó|<footer|class="field--name-field-tags")', t, re.S)
    text = strip_tags(m.group(1)) if m else ""
    text = re.split(r"A megjelenítéshez nyissa meg a térképet", text)[0]
    text = short(text, 2400)
    _article_cache[url] = {"fetched": iso(NOW), "text": text}
    return text


BKK_LIST = "https://bkk.hu/menetrend-utazastervezes/forgalmi-hirek/"


def bkk_list() -> list[dict]:
    def fetch():
        t = get_text(BKK_LIST, min_interval=1.0)
        items = []
        for m in re.finditer(r'<a aria-label="([^"]*)" class="tilefill boxfill" href="(https://bkk\.hu/menetrend-utazastervezes/forgalmi-hirek/[^"]+)">(.*?)</a>', t, re.S):
            dm = re.search(r"(\d{4})\.(\d{2})\.(\d{2})\.\s*(\d{1,2}):(\d{2})", m.group(3))
            if not dm:
                continue
            y, mo, d, hh, mm = map(int, dm.groups())
            items.append({"title": html.unescape(m.group(1)).strip(), "url": m.group(2),
                          "published": iso(datetime(y, mo, d, hh, mm, tzinfo=TZ))})
        if len(items) < 3:
            raise RuntimeError(f"bkk.hu: a forgalmi hírek listája nem ismerhető fel ({len(items)} elem)")
        return items
    return cached("bkk:list", fetch)


def bkk_article(url: str) -> str:
    ent = _article_cache.get(url)
    if ent:
        return ent["text"]
    t = get_text(url, min_interval=1.0)
    m = re.search(r'<article class="details-cnt[^"]*"[^>]*>(.*?)</article>', t, re.S)
    if not m:
        raise RuntimeError(f"bkk.hu: a cikk szövege nem ismerhető fel – {url}")
    body = re.sub(r'<h1 class="content-title">.*?</h1>|<p class="content-date">.*?</p>', " ", m.group(1), flags=re.S)
    text = strip_tags(body)
    text = short(text, 2400)
    _article_cache[url] = {"fetched": iso(NOW), "text": text}
    return text


TELEX_RSS = "https://telex.hu/rss"


def telex_items() -> list[dict]:
    def fetch():
        root = ET.fromstring(http_get(TELEX_RSS, accept="application/rss+xml"))
        out = []
        for it in root.findall(".//item"):
            try:
                pub = datetime.strptime(it.findtext("pubDate", "").strip(), "%a, %d %b %Y %H:%M:%S %z").astimezone(TZ)
            except ValueError:
                continue
            out.append({"title": (it.findtext("title") or "").strip(), "url": (it.findtext("link") or "").strip(),
                        "published": iso(pub), "summary": short(clean(it.findtext("description") or ""), 300)})
        if len(out) < 5:
            raise RuntimeError(f"telex.hu RSS: túl kevés elem ({len(out)})")
        return out
    return cached("telex", fetch)


# --------------------------------------------------------------------------- #
# Gyűjtők – mindegyik (data, data_time) párt ad vissza, vagy kivételt dob
# --------------------------------------------------------------------------- #
WMO = {0: "Derült", 1: "Többnyire derült", 2: "Változóan felhős", 3: "Borult", 45: "Köd", 48: "Zúzmarás köd",
       51: "Gyenge szitálás", 53: "Szitálás", 55: "Erős szitálás", 56: "Ónos szitálás", 57: "Erős ónos szitálás",
       61: "Gyenge eső", 63: "Eső", 65: "Erős eső", 66: "Ónos eső", 67: "Erős ónos eső", 71: "Gyenge havazás",
       73: "Havazás", 75: "Erős havazás", 77: "Hószemcse", 80: "Gyenge zápor", 81: "Zápor", 82: "Heves zápor",
       85: "Hózápor", 86: "Erős hózápor", 95: "Zivatar", 96: "Zivatar jégesővel", 99: "Erős zivatar jégesővel"}


def collect_weather():
    url = ("https://api.open-meteo.com/v1/forecast?latitude=47.4979&longitude=19.0402"
           "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day"
           "&hourly=temperature_2m,precipitation_probability&forecast_hours=14&timezone=Europe%2FBudapest")
    j = get_json(url)
    c = j.get("current") or {}
    if not isinstance(c.get("temperature_2m"), (int, float)) or not c.get("time"):
        raise RuntimeError("Open-Meteo: hiányos aktuális adat")
    h = j.get("hourly") or {}
    hours = [{"time": t, "temp": v, "precip_prob": p}
             for t, v, p in zip(h.get("time", []), h.get("temperature_2m", []), h.get("precipitation_probability", []) or [None] * 99)
             if isinstance(v, (int, float)) and t >= c["time"][:13]]
    data_time = datetime.fromisoformat(c["time"]).replace(tzinfo=TZ)
    return {
        "current": {"time": c["time"], "temp": c["temperature_2m"], "apparent": c.get("apparent_temperature"),
                    "code": c.get("weather_code"), "condition": WMO.get(c.get("weather_code"), f"Kód: {c.get('weather_code')}"),
                    "wind": c.get("wind_speed_10m"), "wind_dir": c.get("wind_direction_10m"), "gusts": c.get("wind_gusts_10m"),
                    "is_day": c.get("is_day")},
        "hourly": hours[:12],
        "note": "Modellalapú adat (Open-Meteo), nem állomási mérés.",
    }, data_time


SEVERE_WORDS = ("halálos", "elhunyt", "életét vesztette", "súlyos", "teljes útlezárás", "teljes szélességében", "lezárták", "mentőhelikopter", "több jármű", "tömegszerencsétlenség")
INCIDENT_WORDS = ("baleset", "ütközött", "ütközés", "karambol", "elütött", "felborult", "gázolás", "torlódás", "dugó")


def _hungaria_item(src: str, title: str, url: str, published: str, text: str, ref_today: date) -> dict:
    full = f"{title}. {text}"
    low = full.lower()
    kind = "baleset" if any(w in low for w in INCIDENT_WORDS) else "korlátozás" if any(w in low for w in ("lezár", "korlátoz", "terel", "sávlezárás", "forgalomkorlátozás")) else "egyéb"
    severity = "súlyos" if any(w in low for w in SEVERE_WORDS) else "nem ismert"
    pub = parse_iso(published)
    dates = extract_dates(full, pub.date() if pub else ref_today)
    timing = classify_timing(dates, ref_today, until_only="-ig" in low and len(dates) == 1, published=pub.date() if pub else None,
                             discrete=not is_ranged(full))
    if timing["phase"] == "ismeretlen" and kind == "baleset" and pub:
        timing = {"phase": "megtörtént", "start": pub.date().isoformat(), "end": None}
    return {"id": hashlib.sha1(url.encode()).hexdigest()[:12], "source": src, "title": title, "url": url,
            "published": published, "kind": kind, "severity": severity, "timing": timing,
            "location": sentence_with(full, "hungária") or "A forrás nem nevez meg pontos helyet.",
            "summary": short(text or title, 420)}


def collect_hungaria():
    found: dict[str, dict] = {}
    errors, checked = [], []
    horizon = NOW - timedelta(hours=72)

    def keep(pub: str | None, item: dict) -> bool:
        p = parse_iso(pub)
        return (p and p >= horizon) or item["timing"]["phase"] in ("aktuális", "tervezett")

    for kind in ("baleset", "forgalmirend"):
        try:
            for it in police_list(kind):
                hay = f"{it['title']} {it['lead']}".lower()
                if "hungária" not in hay:
                    continue
                body = police_article(it["url"])
                if "hungária" not in (hay + body.lower()):
                    continue
                item = _hungaria_item("police.hu (ORFK/BRFK)", it["title"], it["url"], it["published"], body or it["lead"], TODAY)
                if keep(it["published"], item):
                    found[item["id"]] = item
            checked.append(f"police.hu {'baleseti hírek' if kind == 'baleset' else 'forgalmirend-változások'}")
        except Exception as e:  # noqa: BLE001
            errors.append(str(e))
    try:
        for it in bkk_list():
            if "hungária" in it["title"].lower():
                body = bkk_article(it["url"])
                item = _hungaria_item("BKK", it["title"], it["url"], it["published"], body, TODAY)
                if keep(it["published"], item):
                    found[item["id"]] = item
        checked.append("BKK forgalmi hírek")
    except Exception as e:  # noqa: BLE001
        errors.append(str(e))
    try:
        for it in telex_items():
            if "hungária" in f"{it['title']} {it['summary']}".lower():
                item = _hungaria_item("Telex (sajtó)", it["title"], it["url"], it["published"], it["summary"], TODAY)
                if keep(it["published"], item):
                    found[item["id"]] = item
        checked.append("Telex RSS (sajtó)")
    except Exception as e:  # noqa: BLE001
        errors.append(str(e))
    if not checked:
        raise RuntimeError("Egyik Hungária körúti forrás sem volt ellenőrizhető: " + " | ".join(errors))
    items = sorted(found.values(), key=lambda x: x["published"] or "", reverse=True)
    return {"items": items, "checked_sources": checked, "partial_errors": errors,
            "window_hours": 72,
            "note": "Kulcsszavas szűrés („Hungária”) a felsorolt forrásokban. Ha nincs találat, az csak azt jelenti, hogy ezek a források nem közöltek ilyen hírt – nem bizonyítja, hogy nincs baleset vagy korlátozás."}, NOW


EVENT_WORDS = ("rendezvény", "futóverseny", "futás", "maraton", "mérkőzés", "meccs", "delegáció", "felvonulás", "vonulás",
               "koncert", "fesztivál", "ünnep", "megemlékezés", "demonstráció", "tüntetés", "gyűlés", "vásár", "verseny",
               "sportesemény", "forgatás", "advent", "karácsony", "szilveszter", "látogatás", "kerékpáros", "mikulás")
DAILY_ROADWORK = re.compile(r"^(hétfői|keddi|szerdai|csütörtöki|pénteki|szombati|vasárnapi) forgalomkorlátozások", re.I)


def _is_budapest(it: dict) -> bool:
    t = f"{it['title']} {it.get('issuer', '')}"
    return bool(re.search(r"budapest|kispest|ferencváros|óbuda|újpest|csepel|kőbánya|zugló|angyalföld|józsefváros|erzsébetváros|terézváros|budafok|rákospalota|pestszentlőrinc|soroksár|budapesti rendőr", t, re.I))


def collect_closures():
    out: list[dict] = []
    errors, checked = [], []
    for page in (0, 1):
        try:
            for it in police_list("forgalmirend", page):
                if not _is_budapest(it) or DAILY_ROADWORK.search(it["title"]):
                    continue
                pub = parse_iso(it["published"])
                if pub and pub < NOW - timedelta(days=45):
                    continue
                body = police_article(it["url"])
                full = f"{it['title']}. {it['lead']} {body}"
                low = full.lower()
                is_event = any(w in low for w in EVENT_WORDS)
                if not is_event:
                    continue
                dates = extract_dates(full, pub.date() if pub else TODAY)
                timing = classify_timing(dates, TODAY, discrete=not is_ranged(full))
                out.append({"id": hashlib.sha1(it["url"].encode()).hexdigest()[:12], "source": "police.hu (BRFK)",
                            "title": it["title"], "url": it["url"], "published": it["published"],
                            "category": "közúti lezárás / korlátozás", "timing": timing,
                            "summary": short(it["lead"] or body, 260), "details": short(body, 900)})
            checked.append(f"police.hu forgalmirend-változások ({page + 1}. oldal)")
        except Exception as e:  # noqa: BLE001
            errors.append(str(e))
    try:
        for it in bkk_list():
            pub = parse_iso(it["published"])
            if pub and pub < NOW - timedelta(days=45):
                continue
            body = bkk_article(it["url"])
            title_dates = extract_dates(it["title"], pub.date())
            body_dates = extract_dates(body[:1200], pub.date())
            dates = title_dates or weekday_dates(it["title"], pub.date()) or body_dates
            low_title = it["title"].lower()
            basis = it["title"] if (title_dates or dates != body_dates) else body[:1200]
            timing = classify_timing(dates, TODAY, until_only=bool(re.search(r"\d+-ig\b", low_title)) and len(title_dates) == 1,
                                     published=pub.date(), discrete=not is_ranged(basis))
            low = f"{it['title']} {body}".lower()
            out.append({"id": hashlib.sha1(it["url"].encode()).hexdigest()[:12], "source": "BKK",
                        "title": it["title"], "url": it["url"], "published": it["published"],
                        "category": "közösségi közlekedés" + (" · rendezvény miatt" if any(w in low for w in EVENT_WORDS) else ""),
                        "timing": timing, "summary": short(body, 260) if body else "", "details": ""})
        checked.append("BKK forgalmi hírek (előre tervezett változások)")
    except Exception as e:  # noqa: BLE001
        errors.append(str(e))
    if not checked:
        raise RuntimeError("Sem a police.hu, sem a BKK nem volt ellenőrizhető: " + " | ".join(errors))
    # A régen lejártakat elhagyjuk, a 3 napon belül lejártakat jelölve megtartjuk.
    keep = []
    for x in out:
        end = x["timing"].get("end")
        if x["timing"]["phase"] == "lejárt" and end and date.fromisoformat(end) < TODAY - timedelta(days=3):
            continue
        if x["timing"]["phase"] == "ismeretlen":
            pub = parse_iso(x["published"])
            if pub and pub < NOW - timedelta(days=10):
                continue
        keep.append(x)
    order = {"aktuális": 0, "tervezett": 1, "ismeretlen": 2, "lejárt": 3}
    keep.sort(key=lambda x: (order.get(x["timing"]["phase"], 9), x["timing"].get("start") or "9999", x["title"]))
    return {"items": keep, "checked_sources": checked, "partial_errors": errors,
            "note": "A rendőrségi tételek közül a budapesti, rendezvényhez köthető forgalmirend-változásokat mutatjuk; a BKK-tételek a közösségi közlekedés előre tervezett változásai. Az időszakot a közlemény szövegéből olvassuk ki – mindig a hivatkozott közlemény az irányadó."}, NOW


# ---- PannonRIS ------------------------------------------------------------- #
PANNONRIS_LIST = "https://pannonris.hu/hszh"
PANNONRIS_PAKS = "https://pannonris.hu/paks_info"
BUDAPEST_FKM = (1630.0, 1660.0)
PAKS_FKM = (1516.0, 1545.0)
BUDAPEST_WORDS = ("óbudai-duna-ág", "újpesti-öböl", "kvassay", "budapest-csepel", "csepeli szabadkikötő", "hajógyári", "margitsziget")
EXCLUDE_TITLE = re.compile(r"kikötőrend|üzemeltetési szabályzat|\bERI\b|elektronikus bejelentési|utaslist", re.I)


def _fkm_values(text: str) -> list[float]:
    vals = []
    for m in re.finditer(r"(\d{3,4})(?:\s*[,+]\s*(\d{1,3}))?(?=\s*(?:fkm|–|-|és)\s*(?:\d{3,4}(?:\s*[,+]\s*\d{1,3})?\s*)?fkm|\s*fkm)", text):
        whole, frac = m.group(1), m.group(2)
        if frac is None:
            v = float(whole)
        elif "+" in m.group(0):
            v = float(whole) + int(frac) / 1000.0
        else:
            v = float(f"{whole}.{frac}")
        vals.append(round(v, 3))
    return vals


DISRUPT_RE = re.compile(r"zárlat|korlátoz|szűkítés|lezár|alacsony vízállás|munkavégzés|kotrás|hídépítés|felújítás|gázló|ideiglenes", re.I)


def _region(river: str, fkms: list[float], text: str, title: bool = False) -> str:
    low = text.lower()
    if river.lower() == "tisza" or ("tisza" in low and not fkms) or "/ti/" in low:
        return "tisza"
    words = BUDAPEST_WORDS + (("budapest",) if title else ())
    if any(BUDAPEST_FKM[0] <= v <= BUDAPEST_FKM[1] for v in fkms) or any(w in low for w in words):
        return "budapest"
    if any(PAKS_FKM[0] <= v <= PAKS_FKM[1] for v in fkms) or "paks" in low:
        return "paks"
    if fkms:
        return "egyéb"
    return "ismeretlen"


def _pdf_text(url: str) -> str | None:
    try:
        from pypdf import PdfReader  # type: ignore
    except ImportError:
        return None
    raw = http_get(url, timeout=40, min_interval=1.0)
    reader = PdfReader(io.BytesIO(raw))
    return "\n".join((p.extract_text() or "") for p in reader.pages[:6])


def collect_danube():
    t = get_text(PANNONRIS_LIST, timeout=40)
    cards = re.split(r'<div class="card" id="', t)[1:]
    parsed, revoked = [], set()
    for c in cards:
        num = c.split('"', 1)[0]
        href = re.search(r'<a href="([^"]+)"', c)
        title = re.search(r'<p class="card-title">(.*?)</p>', c, re.S)
        texts = [clean(x) for x in re.findall(r'<p class="card-text">(.*?)</p>', c, re.S)]
        meta = texts[0] if texts else ""
        rest = " ".join(texts[1:]) + " " + clean(c.split("</p>", 3)[-1])
        pubm = re.search(r"Publikálás ideje:\s*(\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}:\d{2})", meta)
        valm = re.search(r"Érvényesség:\s*(\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}:\d{2})\s*-\s*(\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}:\d{2})", rest)
        if not (href and title and pubm and valm):
            continue
        parts = [p.strip() for p in meta.split("|")]
        f = "%Y.%m.%d %H:%M:%S"
        rec = {
            "number": num, "url": href.group(1), "title": clean(title.group(1)),
            "type": parts[0] if parts else "", "river": parts[1] if len(parts) > 1 else "",
            "subject": (re.search(r"Tárgy:\s*([^|]+)", meta).group(1).strip() if "Tárgy:" in meta else ""),
            "published": iso(datetime.strptime(pubm.group(1), f).replace(tzinfo=TZ)),
            "valid_from": iso(datetime.strptime(valm.group(1), f).replace(tzinfo=TZ)),
            "valid_to": iso(datetime.strptime(valm.group(2), f).replace(tzinfo=TZ)),
        }
        rv = re.search(r"visszavonja a\(z\)\s*([^\s]+(?:,\s*[^\s]+)*)\s*HSZH", rest)
        if rv:
            rec["revokes"] = [x.strip() for x in rv.group(1).split(",")]
            revoked.update(rec["revokes"])
        parsed.append(rec)
    if len(parsed) < 10:
        raise RuntimeError(f"PannonRIS: a hirdetménylista nem ismerhető fel ({len(parsed)} tétel)")

    pdf_cache = load_json(CACHE / "pannonris_pdf.json", {})
    pdf_budget = 8
    prelim = []
    for r in parsed:
        vf, vt = parse_iso(r["valid_from"]), parse_iso(r["valid_to"])
        if vt < NOW or EXCLUDE_TITLE.search(r["title"]):
            continue
        if set(r["number"].split(",")) & revoked:
            continue
        if r["type"].lower().startswith("tájékoztató") and "zárlat" not in r["title"].lower():
            continue
        title_fkm = _fkm_values(r["title"])
        region0 = _region(r["river"], title_fkm, r["title"], title=True)
        prelim.append((r, vf, vt, title_fkm, region0))
    prio = {"budapest": 0, "paks": 1, "ismeretlen": 2, "egyéb": 3, "tisza": 4}
    prelim.sort(key=lambda x: (prio.get(x[4], 9), x[0]["published"]), reverse=False)
    items = []
    for r, vf, vt, title_fkm, region0 in prelim:
        key = f"{r['number']}|{r['published']}"
        text_info = pdf_cache.get(key)
        if text_info is None and pdf_budget > 0 and region0 != "tisza":
            pdf_budget -= 1
            try:
                txt = _pdf_text(r["url"])
                if txt is not None:
                    body = re.sub(r"\s+", " ", txt)
                    start = body.find("Hajósoknak szóló hirdetmény")
                    text_info = {"fkm": sorted(set(_fkm_values(body)))[:20], "checked": iso(NOW),
                                 "excerpt": short(body[start:] if start >= 0 else body, 600),
                                 "mentions_revocation": bool(re.search(r"visszavon", body, re.I)),
                                 "budapest_words": [w for w in BUDAPEST_WORDS if w in body.lower()]}
                    pdf_cache[key] = text_info
            except Exception as e:  # noqa: BLE001
                text_info = None
                log(f"PannonRIS PDF hiba ({r['number']}): {e}")
        text_fkm = (text_info or {}).get("fkm") or []
        region = region0
        if region0 == "ismeretlen" and text_info:
            region = _region(r["river"], text_fkm, " ".join(text_info.get("budapest_words", [])))
        elif region0 not in ("budapest", "tisza") and text_info and text_info.get("budapest_words") and not title_fkm:
            region = "budapest"
        verified = None
        if text_info is not None:
            verified = (not title_fkm) or any(abs(x - y) <= 1.0 for x in title_fkm for y in text_fkm)
        disruptive = (r["subject"] in ("Zárlat", "Esemény", "Munkavégzés", "Gázlók")
                      or bool(DISRUPT_RE.search(r["title"])))
        long_term = (vt - vf).days > 400
        items.append({**r, "fkm_title": title_fkm, "fkm_text": text_fkm if text_info else None,
                      "region": region, "phase": "aktuális" if vf <= NOW <= vt else "tervezett",
                      "category": "korlátozás / zavar" if disruptive else "tartós közlekedési szabály",
                      "long_term": long_term,
                      "text_checked": text_info is not None, "location_verified": verified,
                      "excerpt": (text_info or {}).get("excerpt", "")})
    # elavult PDF-gyorsítótár-bejegyzések törlése
    live_keys = {f"{r['number']}|{r['published']}" for r in parsed}
    pdf_cache = {k: v for k, v in pdf_cache.items() if k in live_keys}
    dump_json(CACHE / "pannonris_pdf.json", pdf_cache)

    paks_note = None
    try:
        pt = strip_tags(get_text(PANNONRIS_PAKS, timeout=30, min_interval=1.0))
        m = re.search(r"(Kiegészítés[^\n]{0,600})", pt)
        if m:
            paks_note = short(m.group(1), 500)
    except Exception as e:  # noqa: BLE001
        log(f"PannonRIS Paks-oldal hiba: {e}")
    order = {"budapest": 0, "paks": 1, "egyéb": 2, "ismeretlen": 3, "tisza": 4}
    items.sort(key=lambda x: (order.get(x["region"], 9), x["category"] != "korlátozás / zavar", x["phase"] != "aktuális", x["valid_from"]))
    return {"items": items, "parsed_total": len(parsed), "revoked": sorted(revoked), "paks_note": paks_note,
            "budapest_fkm": list(BUDAPEST_FKM),
            "note": "A budapesti szakaszt kb. az 1630–1660 fkm közötti Duna-szakasznak és a fővárosi mellékágaknak tekintjük. A helyet a hirdetmény címéből és – ahol a PDF szövege feldolgozható volt – a hirdetmény szövegéből olvassuk ki; a visszavont hirdetményeket kihagyjuk."}, NOW


# ---- Budapest Airport ----------------------------------------------------- #
BUD_SEARCH = "https://www.bud.hu/ajax/flight-search"
WIZZ_PREFIX = ("W6", "W4", "W9", "5W")
RYAN_PREFIX = ("FR", "RK")


def _carrier(fl: dict) -> str | None:
    name = (fl.get("airline") or {}).get("name", "") or ""
    num = (fl.get("flightNumber") or "").replace(" ", "")
    if "wizz" in name.lower() or num.startswith(WIZZ_PREFIX):
        return "Wizz Air"
    if "ryanair" in name.lower() or num.startswith(RYAN_PREFIX):
        return "Ryanair"
    return None


def collect_flights():
    slots = []
    base = NOW.replace(minute=0, second=0) - timedelta(hours=NOW.hour % 2)
    for k in (-1, 0, 1, 2):
        s = base + timedelta(hours=2 * k)
        slots.append((s.date().isoformat(), s.strftime("%H:00")))
    flights, ok_req, errs = [], 0, []
    window_start, window_end = base - timedelta(hours=2), base + timedelta(hours=6)
    for direction in ("departures", "arrivals"):
        for d, hh in slots:
            q = urllib.parse.urlencode({"direction": direction, "date": d, "time": hh, "locale": "hu"})
            try:
                res = get_json(f"{BUD_SEARCH}?{q}", headers={"X-Requested-With": "XMLHttpRequest"}, min_interval=10.0)
                if not isinstance(res, list):
                    raise RuntimeError("nem lista")
                ok_req += 1
                for fl in res:
                    fl["_direction"] = direction
                flights += res
            except Exception as e:  # noqa: BLE001
                errs.append(f"{direction} {d} {hh}: {e}")
    if ok_req < 4:
        raise RuntimeError("Budapest Airport járatlista nem érhető el: " + " | ".join(errs[:3]))
    seen, delayed, cancelled, counts = set(), [], [], {"Wizz Air": 0, "Ryanair": 0}
    for fl in flights:
        car = _carrier(fl)
        uid = fl.get("uniqueAutoId") or fl.get("url")
        if not car or uid in seen:
            continue
        seen.add(uid)
        try:
            d0 = datetime.strptime(fl["date"].strip("."), "%Y.%m.%d").date()
            ph, pm = map(int, fl["planned"].split(":"))
            planned = datetime(d0.year, d0.month, d0.day, ph, pm, tzinfo=TZ)
        except Exception:  # noqa: BLE001
            continue
        counts[car] += 1
        st = fl.get("status") or {}
        stype = (st.get("type") or "").lower()
        item = {"flight": fl.get("flightNumber"), "carrier": car,
                "direction": "indulás" if fl["_direction"] == "departures" else "érkezés",
                "route": ("Budapest → " + (fl.get("destination") or fl.get("city") or "?")) if fl["_direction"] == "departures"
                         else ((fl.get("destination") or fl.get("city") or "?") + " → Budapest"),
                "scheduled": iso(planned), "status": st.get("text") or stype, "status_type": stype,
                "source_updated": fl.get("lastUpdate"), "url": fl.get("url")}
        if "cancel" in stype or "töröl" in (st.get("text") or "").lower():
            cancelled.append(item)
            continue
        exp = fl.get("expected")
        if not exp or not re.match(r"^\d{1,2}:\d{2}$", exp):
            continue
        eh, em = map(int, exp.split(":"))
        expected = planned.replace(hour=eh, minute=em)
        diff = (expected - planned).total_seconds() / 60
        if diff < -12 * 60:
            expected += timedelta(days=1)
        elif diff > 12 * 60:
            expected -= timedelta(days=1)
        delay = int(round((expected - planned).total_seconds() / 60))
        actual = stype in ("departed", "landed")
        item.update({"time": iso(expected), "time_kind": "tényleges" if actual else "várható", "delay_min": delay})
        if delay >= 30:
            delayed.append(item)
    delayed.sort(key=lambda x: -x["delay_min"])
    return {"delayed": delayed, "cancelled": cancelled, "counts": counts, "threshold_min": 30,
            "window": {"from": iso(window_start), "to": iso(window_end)}, "requests_ok": ok_req, "partial_errors": errs,
            "note": "A Budapest Airport nyilvános járatinformációs oldalának adatai (bud.hu). Felszállt/leszállt járatnál a repülőtér által közölt tényleges, egyébként a várható időt mutatjuk. A késés = (tényleges vagy várható idő) − menetrendi idő."}, NOW


# ---- Hungária körút feletti repülés --------------------------------------- #
ADSB_SOURCES = [
    ("adsb.lol", "https://api.adsb.lol/v2/point/{lat}/{lon}/{r}", "ac", "https://adsb.lol/"),
    ("adsb.fi", "https://opendata.adsb.fi/api/v2/lat/{lat}/lon/{lon}/dist/{r}", "aircraft", "https://adsb.fi/"),
]
CENTER = (47.508, 19.103)
OVERFLIGHT_M = 300            # vízszintes távolság a körút tengelyétől
NACP_EPU = {11: 3, 10: 10, 9: 30, 8: 93, 7: 185, 6: 556, 5: 926, 4: 1852}


def load_geometry() -> list[list[tuple[float, float]]] | None:
    g = load_json(GEOMETRY, None)
    fetched = parse_iso(g.get("fetched")) if g else None
    if g and fetched and fetched > NOW - timedelta(days=30) and g.get("lines"):
        return [[tuple(p) for p in line] for line in g["lines"]]
    q = '[out:json][timeout:40];way["highway"]["name"="Hungária körút"](47.47,19.05,47.55,19.15);out geom;'
    try:
        j = json.loads(http_get("https://overpass-api.de/api/interpreter", data=urllib.parse.urlencode({"data": q}).encode(),
                                timeout=60, headers={"Content-Type": "application/x-www-form-urlencoded"}))
        lines = [[(round(p["lat"], 6), round(p["lon"], 6)) for p in el.get("geometry", [])] for el in j.get("elements", [])]
        lines = [ln for ln in lines if len(ln) >= 2]
        total = sum(_dist(a, b) for ln in lines for a, b in zip(ln, ln[1:]))
        if len(lines) < 2 or total < 4000:
            raise RuntimeError(f"gyanús geometria ({len(lines)} vonal, {total:.0f} m)")
        dump_json(GEOMETRY, {"fetched": iso(NOW), "source": "OpenStreetMap közreműködők (ODbL), Overpass API",
                             "query": q, "length_m_all_carriageways": round(total), "lines": lines})
        return lines
    except Exception as e:  # noqa: BLE001
        log(f"Hungária-geometria nem tölthető le: {e}")
        return [[tuple(p) for p in line] for line in g["lines"]] if g and g.get("lines") else None


def _dist(a, b) -> float:
    lat = math.radians((a[0] + b[0]) / 2)
    dx = (b[1] - a[1]) * 111320 * math.cos(lat)
    dy = (b[0] - a[0]) * 110540
    return math.hypot(dx, dy)


def _dist_to_lines(p, lines) -> float:
    best = float("inf")
    lat0 = math.radians(p[0])
    kx, ky = 111320 * math.cos(lat0), 110540
    px, py = p[1] * kx, p[0] * ky
    for ln in lines:
        for a, b in zip(ln, ln[1:]):
            ax, ay, bx, by = a[1] * kx, a[0] * ky, b[1] * kx, b[0] * ky
            dx, dy = bx - ax, by - ay
            L = dx * dx + dy * dy
            t = 0 if L == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
            best = min(best, math.hypot(px - (ax + t * dx), py - (ay + t * dy)))
    return best


def collect_overflights(prev: dict | None):
    lines = load_geometry()
    if not lines:
        raise RuntimeError("A Hungária körút geometriája nem érhető el, így az átrepülés nem ellenőrizhető.")
    resp, used, errs = None, None, []
    for name, tmpl, key, home in ADSB_SOURCES:
        try:
            j = get_json(tmpl.format(lat=CENTER[0], lon=CENTER[1], r=4), timeout=20)
            if key not in j:
                raise RuntimeError("váratlan válasz")
            resp, used = j, (name, home, key)
            break
        except Exception as e:  # noqa: BLE001
            errs.append(f"{name}: {e}")
    if resp is None:
        raise RuntimeError("Repüléskövető adat nem érhető el: " + " | ".join(errs))
    now_ts = resp.get("now")
    if isinstance(now_ts, (int, float)) and now_ts > 1e11:
        now_ts /= 1000
    snap_time = datetime.fromtimestamp(now_ts, TZ).replace(microsecond=0) if now_ts else NOW
    aircraft = resp.get(used[2]) or []
    hits = []
    for ac in aircraft:
        lat, lon, seen = ac.get("lat"), ac.get("lon"), ac.get("seen_pos")
        if lat is None or lon is None or seen is None or seen > 30:
            continue
        alt = ac.get("alt_baro")
        if alt == "ground":
            continue
        d = _dist_to_lines((lat, lon), lines)
        if d > OVERFLIGHT_M:
            continue
        nacp = ac.get("nac_p")
        hits.append({"hex": ac.get("hex"), "callsign": (ac.get("flight") or "").strip() or None, "reg": ac.get("r"),
                     "type": ac.get("t"), "lat": round(lat, 5), "lon": round(lon, 5),
                     "alt_ft": alt if isinstance(alt, (int, float)) else None,
                     "alt_m": round(alt * 0.3048) if isinstance(alt, (int, float)) else None,
                     "distance_m": round(d), "observed": iso(snap_time - timedelta(seconds=float(seen))),
                     "position_uncertainty_m": NACP_EPU.get(nacp) if isinstance(nacp, int) else None,
                     "mlat": bool(ac.get("mlat")), "source": used[0]})
    history = [h for h in ((prev or {}).get("history") or []) if parse_iso(h.get("observed")) and parse_iso(h["observed"]) > NOW - timedelta(hours=24)]
    for h in hits:
        dup = next((x for x in history if x["hex"] == h["hex"] and abs((parse_iso(x["observed"]) - parse_iso(h["observed"])).total_seconds()) < 900), None)
        if dup:
            if h["distance_m"] < dup["distance_m"]:
                history[history.index(dup)] = h
        else:
            history.append(h)
    history.sort(key=lambda x: x["observed"], reverse=True)
    return {"snapshot": {"time": iso(snap_time), "aircraft_in_radius": len(aircraft), "radius_nm": 4,
                         "hits": hits, "source": used[0], "source_url": used[1]},
            "history": history[:60], "threshold_m": OVERFLIGHT_M, "partial_errors": errs,
            "note": "Mintavételes megfigyelés: csak a 10 percenkénti lekérdezés pillanatában a körút tengelyétől legfeljebb 300 m-re jelzett, levegőben lévő gépeket rögzítjük. A két lekérdezés közötti átrepülések kimaradnak; a pozíció a gép által sugárzott ADS-B (vagy MLAT) adat, pontatlansága a megadott értékig terjedhet. A lefedettség a közösségi vevőktől függ, katonai és nem sugárzó gépek hiányozhatnak."}, snap_time


# ---- Forgalmi kamerák ------------------------------------------------------ #
WINDY_URL = "https://api.windy.com/webcams/api/v3/webcams"
CAMERA_BAND_M = 400


def collect_cameras():
    """Hivatalos/engedélyezett kameraforrások vizsgálata. A képekből nem vonunk le következtetést."""
    probes = []
    via = "GitHub Actions szerveréről" if os.environ.get("GITHUB_RUN_ID") else "helyi futtatásból"
    for name, url in (("utinform.hu (Magyar Közút)", "https://www.utinform.hu/"),):
        try:
            http_get(url, timeout=20, retries=0)
            probes.append({"name": name, "url": url, "result": "elérhető (HTTP 200)", "via": via})
        except Exception as e:  # noqa: BLE001
            probes.append({"name": name, "url": url, "result": short(str(e), 120), "via": via})
    key = os.environ.get("WINDY_API_KEY", "").strip()
    windy = {"configured": bool(key), "cameras": [], "error": None, "checked": iso(NOW)}
    if key:
        lines = load_geometry()
        try:
            q = urllib.parse.urlencode({"nearby": f"{CENTER[0]},{CENTER[1]},5", "include": "images,location,urls", "limit": 50})
            j = get_json(f"{WINDY_URL}?{q}", headers={"x-windy-api-key": key}, timeout=25)
            cams = j.get("webcams") or []
            windy["total_nearby"] = len(cams)
            for c in cams:
                loc = c.get("location") or {}
                lat, lon = loc.get("latitude"), loc.get("longitude")
                if lat is None or lon is None:
                    continue
                dist = round(_dist_to_lines((lat, lon), lines)) if lines else None
                if dist is None or dist > CAMERA_BAND_M:
                    continue
                img = ((c.get("images") or {}).get("current") or {})
                windy["cameras"].append({
                    "id": c.get("webcamId"), "title": c.get("title"), "status": c.get("status"),
                    "lat": lat, "lon": lon, "distance_m": dist, "last_updated": c.get("lastUpdatedOn"),
                    "preview": img.get("preview") or img.get("thumbnail"),
                    "detail_url": (c.get("urls") or {}).get("detail") or f"https://www.windy.com/webcams/{c.get('webcamId')}"})
        except Exception as e:  # noqa: BLE001
            windy["error"] = short(str(e), 200)
    return {"probes": probes, "windy": windy, "band_m": CAMERA_BAND_M,
            "note": "Csak a kamera képét és időbélyegét mutatjuk; a képből nem vonunk le következtetést (különösen nem sérülések súlyosságára). A Windy-képlinkek rövid ideig érvényesek, ezért a kamera Windy-oldalára is hivatkozunk."}, NOW


def collect_news():
    items = telex_items()[:8]
    newest = max(parse_iso(i["published"]) for i in items)
    return {"items": items, "note": "Automatikusan átvett legfrissebb címek a Telex RSS-csatornájából, időrendben – nem szerkesztői válogatás."}, newest


def collect_featured(editorial: dict):
    f = editorial.get("featured") or {}
    if not f.get("url"):
        raise RuntimeError("Nincs megadott kiemelt hír.")
    http_get(f["url"], timeout=25)   # hibát dob, ha a forrás nem érhető el
    return {**f, "link_ok": True}, parse_iso(f.get("published")) or NOW


# --------------------------------------------------------------------------- #
# Csoportok, összefésülés, események
# --------------------------------------------------------------------------- #
GROUPS = {
    "weather": {"title": "Időjárás – Budapest", "stale_after_min": 75,
                "sources": [{"name": "Open-Meteo", "url": "https://open-meteo.com/"}]},
    "hungaria": {"title": "Hungária körút – balesetek, korlátozások", "stale_after_min": 60,
                 "sources": [{"name": "police.hu", "url": "https://www.police.hu/hu/hirek-es-informaciok/utinfo/baleseti-hirek"},
                             {"name": "BKK", "url": BKK_LIST}, {"name": "Telex RSS", "url": TELEX_RSS}]},
    "closures": {"title": "Rendezvények miatti lezárások és BKK-változások", "stale_after_min": 120,
                 "sources": [{"name": "police.hu forgalmirend-változások", "url": POLICE_BASE + POLICE_LISTS["forgalmirend"]},
                             {"name": "BKK forgalmi hírek", "url": BKK_LIST}]},
    "danube": {"title": "Hajózás – PannonRIS hirdetmények", "stale_after_min": 180,
               "sources": [{"name": "PannonRIS HSZH", "url": PANNONRIS_LIST}, {"name": "PannonRIS Paks", "url": PANNONRIS_PAKS}]},
    "flights": {"title": "Wizz Air és Ryanair késések – Budapest", "stale_after_min": 60,
                "sources": [{"name": "Budapest Airport járatinformáció", "url": "https://www.bud.hu/jaratok-es-utazas/jaratinformacio/indulo-jaratok"}]},
    "overflights": {"title": "Repülők a Hungária körút felett", "stale_after_min": 60,
                    "sources": [{"name": "adsb.lol (ODbL)", "url": "https://adsb.lol/"}, {"name": "adsb.fi", "url": "https://adsb.fi/"},
                                {"name": "OpenStreetMap (útgeometria)", "url": "https://www.openstreetmap.org/copyright"}]},
    "cameras": {"title": "Forgalmi kamerák – Hungária körút", "stale_after_min": 120,
                "sources": [{"name": "Windy Webcams API", "url": "https://api.windy.com/webcams"}, {"name": "utinform.hu", "url": "https://www.utinform.hu/"}]},
    "news": {"title": "Friss címek", "stale_after_min": 120,
             "sources": [{"name": "Telex RSS", "url": TELEX_RSS}]},
    "featured": {"title": "Kiemelt hír", "stale_after_min": 1440, "sources": []},
}
# Ezeknek a csoportoknak a puszta adatváltozása önmagában nem indít commitot
# (a böngésző élőben is lekéri, illetve gyakran változik); a szívverés viszi.
LOW_PRIORITY = {"weather", "overflights", "cameras"}


def run_group(gid: str, fn, prev_group: dict | None) -> dict:
    meta = GROUPS[gid]
    g = {"id": gid, "title": meta["title"], "sources": meta["sources"], "stale_after_min": meta["stale_after_min"]}
    t0 = time.time()
    try:
        data, data_time = fn()
        g.update({"status": "ok", "data": data, "data_time": iso(data_time), "last_success": iso(NOW),
                  "last_attempt": iso(NOW), "error": None})
        log(f"OK   {gid} ({time.time() - t0:.1f} s)")
    except Exception as e:  # noqa: BLE001
        msg = short(str(e), 300)
        log(f"HIBA {gid}: {msg}")
        if os.environ.get("AGENT_DEBUG"):
            traceback.print_exc()
        prev_ok = prev_group and prev_group.get("data") is not None
        g.update({"status": "error", "error": msg, "last_attempt": iso(NOW),
                  "data": prev_group.get("data") if prev_ok else None,
                  "data_time": prev_group.get("data_time") if prev_ok else None,
                  "last_success": prev_group.get("last_success") if prev_ok else None})
    if gid == "featured":
        g["sources"] = [{"name": (g.get("data") or {}).get("source_name", "forrás"), "url": (g.get("data") or {}).get("url", "")}]
    return g


def diff_events(prev: dict, new: dict) -> list[dict]:
    ev = []

    def add(kind, gid, text, url=None, level="info"):
        ev.append({"time": iso(NOW), "group": gid, "kind": kind, "level": level, "text": text, "url": url})

    for gid, g in new["groups"].items():
        pg = (prev.get("groups") or {}).get(gid) or {}
        if pg and pg.get("status") != g["status"]:
            if g["status"] == "error":
                add("forrás", gid, f"{g['title']}: a forrás nem érhető el – a legutóbbi megbízható adat maradt kint. ({g['error']})", level="warn")
            else:
                add("forrás", gid, f"{g['title']}: a forrás ismét elérhető.")
        if g["status"] != "ok" or not pg.get("data"):
            continue
        d, pd = g["data"], pg["data"]
        if gid in ("hungaria", "closures"):
            old = {i["id"] for i in pd.get("items", [])}
            for i in d.get("items", []):
                if i["id"] not in old:
                    lvl = "alert" if i.get("severity") == "súlyos" else "info"
                    add("új tétel", gid, f"{i['source']}: {i['title']}", i["url"], lvl)
        elif gid == "danube":
            old = {i["number"] for i in pd.get("items", [])}
            for i in d.get("items", []):
                if i["number"] not in old:
                    add("új hirdetmény", gid, f"PannonRIS {i['number']} ({i['region']}): {i['title']}", i["url"],
                        "alert" if i["region"] == "budapest" else "info")
        elif gid == "flights":
            old = {i["flight"] + i["scheduled"] for i in pd.get("delayed", [])}
            for i in d.get("delayed", []):
                if i["flight"] + i["scheduled"] not in old:
                    add("késés", gid, f"{i['flight']} ({i['carrier']}, {i['route']}): {i['delay_min']} perc {i['time_kind']} késés", i.get("url"))
    return ev


def fingerprint(doc: dict) -> str:
    core = {}
    for gid, g in doc["groups"].items():
        core[gid] = {"status": g["status"], "error": g.get("error")}
        if gid not in LOW_PRIORITY:
            core[gid]["data"] = g.get("data")
    return stable_hash(core)


def main() -> int:
    force = "--force" in sys.argv
    if PAUSE_FILE.exists():
        log(f"Az ügynök szüneteltetve van ({PAUSE_FILE.relative_to(ROOT.parent)} létezik) – nincs teendő.")
        return 0
    DATA.mkdir(parents=True, exist_ok=True)
    prev = load_json(DASHBOARD, {})
    editorial = load_json(EDITORIAL, {})
    _article_cache.update(load_json(CACHE / "articles.json", {}))
    pg = prev.get("groups") or {}

    collectors = {
        "weather": collect_weather,
        "hungaria": collect_hungaria,
        "closures": collect_closures,
        "danube": collect_danube,
        "flights": collect_flights,
        "overflights": lambda: collect_overflights((pg.get("overflights") or {}).get("data")),
        "cameras": collect_cameras,
        "news": collect_news,
        "featured": lambda: collect_featured(editorial),
    }
    only = os.environ.get("AGENT_ONLY")
    groups = {}
    for gid, fn in collectors.items():
        if only and gid not in only.split(","):
            if gid in pg:
                groups[gid] = pg[gid]
            continue
        groups[gid] = run_group(gid, fn, pg.get(gid))

    run_url = None
    if os.environ.get("GITHUB_RUN_ID"):
        run_url = f"{os.environ.get('GITHUB_SERVER_URL', 'https://github.com')}/{os.environ.get('GITHUB_REPOSITORY')}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
    doc = {"schema": 1, "generated_at": iso(NOW), "heartbeat_at": iso(NOW),
           "agent": {"version": AGENT_VERSION, "runner": "GitHub Actions" if run_url else "helyi futtatás", "run_url": run_url,
                     "schedule": "*/10 – GitHub Actions cron (best effort)"},
           "groups": groups}

    new_events = diff_events(prev, doc) if prev else []
    changed = force or not prev or fingerprint(doc) != fingerprint(prev)
    hb = parse_iso(prev.get("heartbeat_at")) if prev else None
    heartbeat_due = not hb or NOW - hb >= timedelta(minutes=HEARTBEAT_MINUTES - 1)

    # cikk-gyorsítótár: 60 napnál régebbi bejegyzések törlése
    cutoff = NOW - timedelta(days=60)
    art = {u: v for u, v in _article_cache.items() if (parse_iso(v.get("fetched")) or NOW) > cutoff}
    if art != load_json(CACHE / "articles.json", {}):
        dump_json(CACHE / "articles.json", art)

    out = os.environ.get("NOTIFY_OUT")
    if out:
        Path(out).write_text(json.dumps([e for e in new_events if e["level"] == "alert"], ensure_ascii=False), encoding="utf-8")
    if not EVENTS.exists():
        dump_json(EVENTS, {"events": [], "updated_at": iso(NOW)})
    if changed or heartbeat_due or new_events:
        if new_events:
            evs = load_json(EVENTS, {"events": []})
            evs["events"] = (new_events + evs.get("events", []))[:80]
            evs["updated_at"] = iso(NOW)
            dump_json(EVENTS, evs)
        dump_json(DASHBOARD, doc)
        log(f"Kiírva: változás={changed}, szívverés={heartbeat_due}, új esemény={len(new_events)}")
    else:
        log("Nincs érdemi változás, a szívverés sem esedékes – nem írunk fájlt.")
    ok = sum(1 for g in groups.values() if g["status"] == "ok")
    log(f"Kész: {ok}/{len(groups)} csoport sikeres.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
