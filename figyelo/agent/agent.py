#!/usr/bin/env python3
"""Budapesti közlekedési figyelő – adatgyűjtő ügynök.

Kizárólag a figyelo/data/ könyvtárat írja. Python standard könyvtár; a pypdf opcionális
(PannonRIS PDF-ellenőrzés). Futtatás: python figyelo/agent/agent.py [--force]
Csak egyes csoportok: AGENT_ONLY=flights,danube
"""
from __future__ import annotations

import hashlib
import html
import io
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hu_dates import classify_timing, extract_dates, is_ranged, weekday_dates  # noqa: E402

TZ = ZoneInfo("Europe/Budapest")
ROOT = Path(__file__).resolve().parents[1]
DATA, CACHE = ROOT / "data", ROOT / "data" / "cache"
DASH, EVENTS, GEOM = DATA / "dashboard.json", DATA / "events.json", DATA / "hungaria.json"
ARTICLES, PDFS, STATE = CACHE / "articles.json", CACHE / "pannonris_pdf.json", CACHE / "state.json"
PAGE = "https://jtdevzero.github.io/oktatas/figyelo/"
UA = f"figyelo-oktatas/1.0 (+{PAGE})"
HEARTBEAT_MIN = 30
NOW = datetime.now(TZ)
TODAY = NOW.date()

POLICE = "https://www.police.hu"
POLICE_ACC = POLICE + "/hu/hirek-es-informaciok/utinfo/baleseti-hirek"
POLICE_CHG = POLICE + "/hu/hirek-es-informaciok/utinfo/forgalmirend-valtozasok"
BKK_NEWS = "https://bkk.hu/menetrend-utazastervezes/forgalmi-hirek/"
TELEX_RSS = "https://telex.hu/rss"
HSZH = "https://pannonris.hu/hszh"
PAKS_INFO = "https://pannonris.hu/paks_info"
BUD_PAGE = "https://www.bud.hu/jaratok-es-utazas/jaratinformacio/indulo-jaratok"
BUD_AJAX = "https://www.bud.hu/ajax/flight-search"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter"]


def iso(dt: datetime | None = None) -> str:
    return (dt or datetime.now(TZ)).isoformat(timespec="seconds")


def load(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def save(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def http(url: str, data: bytes | None = None, headers: dict | None = None, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code} – {urllib.parse.urlsplit(url).netloc}") from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise RuntimeError(f"hálózati hiba – {urllib.parse.urlsplit(url).netloc}: {getattr(e, 'reason', e)}") from None


def text_of(fragment: str) -> str:
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", fragment, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


# ───────────────────────── közös listák (futásonként egyszer töltjük le) ─────────────────────────
_memo: dict = {}


def memo(key: str, fn):
    """Egy forrás eredménye vagy hibája futásonként egyszer; a hibát minden hívó megkapja."""
    if key not in _memo:
        try:
            _memo[key] = ("ok", fn())
        except Exception as e:  # noqa: BLE001
            _memo[key] = ("err", str(e))
    kind, val = _memo[key]
    if kind == "err":
        raise RuntimeError(val)
    return val


def police_list(base: str) -> list[dict]:
    out = []
    for page in (0, 1):
        raw = http(base + (f"?page={page}" if page else "")).decode("utf-8", "replace")
        arts = re.findall(r"<article>(.*?)</article>", raw, re.S)
        if page == 0 and len(arts) < 5:
            raise RuntimeError(f"police.hu: a lista szerkezete megváltozott ({len(arts)} tétel)")
        for a in arts:
            m = re.search(r'<h1><a href="([^"]+)"[^>]*>(.*?)</a>', a, re.S)
            tm = re.search(r'<time datetime="([^"]+)"', a)
            if not m or not tm:
                continue
            loc = re.search(r'class="location"[^>]*>(.*?)</span>', a, re.S)
            lead = re.search(r'class="lead-text">(.*?)</div>', a, re.S)
            out.append({"url": POLICE + m.group(1), "title": text_of(m.group(2)),
                        "published": tm.group(1).replace(" ", "T") + ":00",
                        "location": text_of(loc.group(1)) if loc else "", "lead": text_of(lead.group(1)) if lead else ""})
        time.sleep(1)
    return out


def bkk_list() -> list[dict]:
    raw = http(BKK_NEWS).decode("utf-8", "replace")
    out = []
    for m in re.finditer(r'<a aria-label="([^"]*)" class="tilefill boxfill" href="([^"]+)">(.*?)</a>', raw, re.S):
        d = re.search(r"(\d{4})\.(\d\d)\.(\d\d)\.\s*(\d\d):(\d\d)", text_of(m.group(3)))
        if d:
            out.append({"url": m.group(2), "title": html.unescape(m.group(1)).strip(),
                        "published": "%s-%s-%sT%s:%s:00" % d.groups()})
    if len(out) < 5:
        raise RuntimeError(f"bkk.hu: a hírlista szerkezete megváltozott ({len(out)} tétel)")
    return out


def telex_list() -> list[dict]:
    root = ET.fromstring(http(TELEX_RSS))
    out = []
    for it in root.iter("item"):
        try:
            pub = parsedate_to_datetime(it.findtext("pubDate") or "").astimezone(TZ)
        except (TypeError, ValueError):
            continue
        out.append({"url": it.findtext("link") or "", "title": (it.findtext("title") or "").strip(),
                    "published": iso(pub), "lead": text_of(it.findtext("description") or ""),
                    "category": it.findtext("category") or ""})
    if len(out) < 5:
        raise RuntimeError(f"telex.hu RSS: váratlanul kevés tétel ({len(out)})")
    return out


_articles = load(ARTICLES, {})


def article_text(url: str) -> str:
    """Cikktörzs gyorsítótárral. BKK: csak article.details-cnt; police.hu: az első content blokk."""
    if url in _articles:
        _articles[url]["used"] = TODAY.isoformat()
        return _articles[url]["text"]
    raw = http(url).decode("utf-8", "replace")
    if "bkk.hu" in url:
        m = re.search(r'<article class="details-cnt[^"]*"[^>]*>(.*?)</article>', raw, re.S)
        if not m:
            raise RuntimeError("bkk.hu: a cikk szerkezete megváltozott")
        body = re.sub(r'<h1 class="content-title".*?</h1>|<p class="content-date".*?</p>', " ", m.group(1), flags=re.S)
    else:
        m = re.search(r'<div class="content">(.*?)</article>', raw, re.S)
        if not m:
            raise RuntimeError("police.hu: a cikk szerkezete megváltozott")
        body = m.group(1)
    txt = text_of(body).split("A megjelenítéshez nyissa meg")[0].strip()[:6000]
    _articles[url] = {"text": txt, "used": TODAY.isoformat()}
    time.sleep(1)
    return txt


def pub_dt(s: str) -> datetime:
    d = datetime.fromisoformat(s)
    return d if d.tzinfo else d.replace(tzinfo=TZ)


BP_RE = re.compile(r"budapest|\b[IVX]{1,5}\.\s*kerület", re.I)
EVENT_RE = re.compile(r"rendezvény|futóverseny|futás|mérkőzés|delegáció|felvonulás|koncert|ünnep|megemlékezés|"
                      r"demonstráció|vásár|verseny|advent|mikulás|karácsony|szilveszter|fesztivál|maraton", re.I)
DAILY_RE = re.compile(r"^(hétfői|keddi|szerdai|csütörtöki|pénteki|szombati|vasárnapi|hétvégi) forgalomkorlátozások", re.I)


def is_budapest(it: dict) -> bool:
    return bool(BP_RE.search(it["title"] + " " + it.get("lead", "") + " " + it.get("location", "")))


def timing(title: str, lead: str, published: str, body_fn=None) -> dict:
    """Időszak kiolvasása: előbb cím (+lead), csak ha ott nincs dátum, akkor a cikktörzs, végül a hét napja."""
    ref = pub_dt(published).date()
    src, text = "cím", f"{title}. {lead}"
    dates = extract_dates(text, ref)
    if not dates and weekday_dates(title, ref):               # „szombaton” a címben: a közzétételhez viszonyítva
        dates, src = weekday_dates(title, ref), "a hét napja a közzétételhez viszonyítva"
    if body_fn and (not dates or "FRISSÍTVE" in title.upper()):
        try:
            body = body_fn()
            bd = extract_dates(body, ref)
            if not dates and bd:
                dates, text, src = bd, body, "cikkszöveg"
            elif dates and bd and max(bd) > max(dates):       # frissített cikk: hosszabbított záró dátum
                dates, src = sorted(set(dates) | {max(bd)}), "cím + frissített szöveg"
                text += " -ig"
        except RuntimeError:
            pass
    if not dates:
        return {"start": None, "end": None, "dates": [], "discrete": False, "date_source": None}
    ranged = is_ranged(text)
    until_only = len(dates) == 1 and bool(re.search(r"\d\s*-?\s*(?:ig|jéig|áig|éig)\b", text)) and not re.search(r"t[óő]l\b", text)
    c = classify_timing(dates, TODAY, until_only=until_only, published=ref, discrete=not ranged)
    return {"start": c["start"], "end": c["end"], "dates": c["dates"], "discrete": c["discrete"], "date_source": src}


def still_relevant(t: dict, published: str, keep_undated_days: int = 7) -> bool:
    if t["end"]:
        return date.fromisoformat(t["end"]) >= TODAY - timedelta(days=3)
    return pub_dt(published).date() >= TODAY - timedelta(days=keep_undated_days)


# ───────────────────────── gyűjtők ─────────────────────────
WMO = {0: "Derült", 1: "Többnyire derült", 2: "Változóan felhős", 3: "Borult", 45: "Köd", 48: "Zúzmarás köd",
       51: "Gyenge szitálás", 53: "Szitálás", 55: "Erős szitálás", 56: "Ónos szitálás", 57: "Erős ónos szitálás",
       61: "Gyenge eső", 63: "Eső", 65: "Erős eső", 66: "Ónos eső", 67: "Erős ónos eső", 71: "Gyenge havazás",
       73: "Havazás", 75: "Erős havazás", 77: "Hódara", 80: "Gyenge zápor", 81: "Zápor", 82: "Erős zápor",
       85: "Hózápor", 86: "Erős hózápor", 95: "Zivatar", 96: "Zivatar jégesővel", 99: "Erős zivatar jégesővel"}
WEATHER_URL = ("https://api.open-meteo.com/v1/forecast?latitude=47.4979&longitude=19.0402"
               "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day"
               "&hourly=temperature_2m,precipitation_probability&forecast_hours=14&timezone=Europe%2FBudapest")


def g_weather(prev):
    j = json.loads(http(WEATHER_URL))
    if j.get("error") or "current" not in j:
        raise RuntimeError("Open-Meteo: " + str(j.get("reason", "hiányos válasz")))
    c, h = j["current"], j["hourly"]
    hourly = [{"time": t, "temp": h["temperature_2m"][i], "pop": h["precipitation_probability"][i]}
              for i, t in enumerate(h["time"]) if t[:13] >= c["time"][:13]]
    return {"data_time": c["time"] + ":00", "data": {
        "current": {"time": c["time"], "temp": c["temperature_2m"], "apparent": c["apparent_temperature"],
                    "code": c["weather_code"], "text": WMO.get(c["weather_code"], f"WMO {c['weather_code']}"),
                    "wind": c["wind_speed_10m"], "wind_dir": c["wind_direction_10m"], "gust": c["wind_gusts_10m"]},
        "hourly": hourly}}


SEVERITY = [("halálos", r"halálos|életét vesztette|elhunyt|meghalt"), ("súlyos sérülés", r"súlyos(?:an)? (?:sérül|megsérül)|életveszély"),
            ("útlezárás", r"teljes útlezár|teljes szélességében|lezárták|teljes útzár")]


def g_hungaria(prev):
    errors, items, checked = [], [], []
    cutoff = NOW - timedelta(hours=72)

    def add(src, it, kind, body=""):
        blob = " ".join([it["title"], it.get("lead", ""), body])
        if "hungária" not in blob.lower():
            return
        t = timing(it["title"], it.get("lead", ""), it["published"]) if kind != "baleset" else \
            {"start": None, "end": None, "dates": [], "discrete": False, "date_source": None}
        recent = pub_dt(it["published"]) >= cutoff
        ongoing = bool(t["end"]) and date.fromisoformat(t["end"]) >= TODAY
        if not (recent or ongoing):
            return
        sev = next((name for name, rx in SEVERITY if re.search(rx, blob, re.I)), "nem ismert")
        i = blob.lower().find("hungária")
        items.append({"id": it["url"], "source": src, "kind": kind, "title": it["title"], "url": it["url"],
                      "published": it["published"], "severity": sev,
                      "snippet": ("…" + blob[max(0, i - 120): i + 180].strip() + "…") if body else it.get("lead", ""), **t})

    for name, key, fn, kind in (("police.hu – baleseti hírek", "pol_acc", lambda: police_list(POLICE_ACC), "baleset"),
                                ("police.hu – forgalmirend-változások", "pol_chg", lambda: police_list(POLICE_CHG), "forgalmi rend")):
        try:
            lst = memo(key, fn)
            n_body = 0
            for it in lst:
                body = ""
                if is_budapest(it) and pub_dt(it["published"]) >= cutoff:       # a cikkszövegben is keresünk
                    try:
                        body = article_text(it["url"])
                        n_body += 1
                    except RuntimeError as e:
                        errors.append(f"{name}: egy cikk szövege nem volt letölthető ({e})")
                add(name, it, kind, body)
            checked.append({"source": name, "items": len(lst), "bodies": n_body})
        except RuntimeError as e:
            errors.append(f"{name}: {e}")
    for name, key, fn, kind in (("BKK forgalmi hírek (tervezett változások)", "bkk", bkk_list, "közösségi közlekedés"),
                                ("Telex RSS", "telex", telex_list, "hír")):
        try:
            lst = memo(key, fn)
            for it in lst:
                add(name, it, kind)
            checked.append({"source": name, "items": len(lst), "bodies": 0})
        except RuntimeError as e:
            errors.append(f"{name}: {e}")
    if not checked:
        raise RuntimeError("egyik forrás sem volt elérhető: " + "; ".join(errors))
    items.sort(key=lambda x: x["published"], reverse=True)
    return {"data_time": max((i["published"] for i in items), default=None),
            "data": {"items": items, "window_h": 72, "checked": checked, "partial_errors": sorted(set(errors))}}


def g_closures(prev):
    errors, items, checked = [], [], []
    try:
        lst = memo("pol_chg", lambda: police_list(POLICE_CHG))
        n = 0
        for it in lst:
            if not is_budapest(it):
                continue
            t = timing(it["title"], it["lead"], it["published"], lambda u=it["url"]: article_text(u))
            if not still_relevant(t, it["published"]):
                continue
            kind = "napi útfelújítási lista" if DAILY_RE.search(it["title"]) else \
                "rendezvény" if EVENT_RE.search(it["title"] + " " + it["lead"]) else "forgalmi rend"
            items.append({"id": it["url"], "source": "police.hu", "kind": kind, "title": it["title"], "url": it["url"],
                          "published": it["published"], "lead": it["lead"], **t})
            n += 1
        checked.append({"source": "police.hu – forgalmirend-változások (budapesti tételek)", "items": n})
    except RuntimeError as e:
        errors.append(f"police.hu: {e}")
    try:
        lst = memo("bkk", bkk_list)
        n = 0
        for it in lst:
            t = timing(it["title"], "", it["published"], lambda u=it["url"]: article_text(u))
            if not still_relevant(t, it["published"]):
                continue
            items.append({"id": it["url"], "source": "BKK", "kind": "közösségi közlekedés", "title": it["title"],
                          "url": it["url"], "published": it["published"], "lead": "", **t})
            n += 1
        checked.append({"source": "BKK forgalmi hírek (előre tervezett változások)", "items": n})
    except RuntimeError as e:
        errors.append(f"BKK: {e}")
    if not checked:
        raise RuntimeError("egyik forrás sem volt elérhető: " + "; ".join(errors))
    items.sort(key=lambda x: (x["start"] or "9999", x["published"]))
    return {"data_time": max((i["published"] for i in items), default=None),
            "data": {"items": items, "checked": checked, "partial_errors": errors}}


BP_FKM, PAKS_FKM = (1630.0, 1660.0), (1516.0, 1545.0)
BP_KEYS = re.compile(r"óbudai-duna-ág|újpesti-öböl|kvassay|budapest|csepeli szabadkikötő|hajógyári-sziget|lágymányosi-öböl", re.I)
RESTRICT_RE = re.compile(r"zárlat|korlátoz|szűkít|lezár|alacsony vízállás|kotrás|hídépítés|felújítás|ideiglenes|munkavégzés", re.I)
NOISE_RE = re.compile(r"kikötőrend|üzemeltetési szabályzat|\bERI\b|utaslista", re.I)
FKM_RE = re.compile(r"\b(1[4-8]\d\d)(?:[,.](\d{1,3}))?(?:\s*\+\s*(\d{1,3}))?(?!\d)")


def fkms(text: str) -> list[float]:
    out = []
    for m in FKM_RE.finditer(text):
        v = float(m.group(1)) + (float("0." + m.group(2)) if m.group(2) else 0) + (int(m.group(3)) / 1000 if m.group(3) else 0)
        if 1433 <= v <= 1850 and "fkm" in text[m.end(): m.end() + 30]:   # irányítószám, telefonszám ne számítson
            out.append(round(v, 3))
    return out


def overlaps(vals: list[float], rng: tuple[float, float]) -> bool:
    return bool(vals) and min(vals) <= rng[1] and max(vals) >= rng[0]


def ris_dt(s: str) -> str:
    return datetime.strptime(s, "%Y.%m.%d %H:%M:%S").replace(tzinfo=TZ).isoformat(timespec="seconds")


def pdf_check(notice: dict, cache: dict, budget: list[int]) -> dict:
    key = f"{notice['id']}|{notice['published']}"
    if key in cache:
        return cache[key]
    if budget[0] <= 0:
        return {"result": "még nem ellenőrzött (futásonként legfeljebb 8 PDF)", "fkm": []}
    try:
        from pypdf import PdfReader
    except ImportError:
        return {"result": "a PDF-ellenőrzés ebben a futásban nem volt elérhető (pypdf hiányzik)", "fkm": []}
    budget[0] -= 1
    try:
        raw = http(notice["pdf"], timeout=60)
        txt = " ".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(raw)).pages[:8])
        found = sorted(set(fkms(txt)))
        title_f = notice["fkm"]
        if not found:
            res = "a PDF szövegében nem találtunk fkm-értéket"
        elif not title_f:
            res = "a hely csak a PDF szövegéből olvasható ki"
        elif all(any(abs(a - b) <= 1 for b in found) for a in title_f):
            res = "hely a PDF szövegében ellenőrizve"
        else:
            res = "a cím és a PDF szövege eltér"
        cache[key] = {"result": res, "fkm": found[:12], "checked_at": iso()}
    except Exception as e:  # noqa: BLE001
        return {"result": f"a PDF nem volt olvasható ({str(e)[:80]})", "fkm": []}
    time.sleep(1)
    return cache[key]


_pdfs = load(PDFS, {})


def g_danube(prev):
    raw = http(HSZH, timeout=60).decode("utf-8", "replace")
    cards = re.findall(r'<div class="card" id="([^"]+)">(.*?)(?=<div class="card" id="|</main>)', raw, re.S)
    if len(cards) < 10:
        raise RuntimeError(f"PannonRIS: a hirdetménylista szerkezete megváltozott ({len(cards)} kártya)")
    notices, revoked, revocations = [], set(), []
    for cid, body in cards:
        title = re.search(r'class="card-title">(.*?)</p>', body, re.S)
        meta = re.search(r"(Hirdetmény|Tájékoztató|Visszavonó)[^|<]*\|\s*([^|<]+?)\s*\|\s*Tárgy:\s*([^|<]+?)\s*\|\s*Publikálás ideje:\s*([\d. :]+)", text_of(body))
        valid = re.search(r"Érvényesség:\s*([\d.]+ [\d:]+)\s*-\s*([\d.]+ [\d:]+)?", text_of(body))
        pdf = re.search(r'href="(https://pannonris\.hu/pdf/[^"]+)"', body)
        if not (title and meta):
            continue
        ttl = text_of(title.group(1))
        ttl = ttl.split(" - ", 1)[1] if " - " in ttl else ttl
        n = {"id": cid, "title": ttl, "type": meta.group(1), "river": meta.group(2), "subject": meta.group(3),
             "published": ris_dt(meta.group(4).strip()), "pdf": pdf.group(1) if pdf else HSZH,
             "valid_from": ris_dt(valid.group(1)) if valid else None,
             "valid_to": ris_dt(valid.group(2)) if valid and valid.group(2) else None}
        rv = re.search(r"visszavonja a\(z\)\s*(.+?)\s*HSZH", text_of(body))
        if rv:
            ids = [x.strip() for x in rv.group(1).split(",") if x.strip()]
            revoked.update(ids)
            revocations.append({"id": cid, "revokes": ids, "published": n["published"], "pdf": n["pdf"], "title": ttl})
        notices.append(n)
    if len(notices) < 10:
        raise RuntimeError(f"PannonRIS: csak {len(notices)} hirdetményt sikerült értelmezni")
    budapest, paks, unknown, other = [], [], [], 0
    budget = [8]
    for n in notices:
        parts = [p.strip() for p in n["id"].split(",")]
        if any(p in revoked for p in parts) or n["type"] == "Visszavonó" or NOISE_RE.search(n["title"]):
            continue
        if n["valid_to"] and pub_dt(n["valid_to"]) < NOW:
            continue
        if not re.search(r"/DuM?/", n["id"]) and "Duna" not in n["river"]:
            other += 1
            continue
        n["fkm"] = fkms(n["title"]) if "fkm" in n["title"] else []
        if overlaps(n["fkm"], BP_FKM) or BP_KEYS.search(n["title"]):
            region = budapest
        elif overlaps(n["fkm"], PAKS_FKM) or "paks" in n["title"].lower():
            region = paks
        elif n["fkm"]:
            other += 1
            continue
        else:
            region = unknown
        n["category"] = "korlátozás / zavar" if (n["subject"] in ("Zárlat", "Esemény", "Munkavégzés", "Gázlók")
                                                 or RESTRICT_RE.search(n["title"])) else "tartós közlekedési szabály"
        n["wide"] = len(n["fkm"]) > 1 and max(n["fkm"]) - min(n["fkm"]) > 60     # országos szakasz, Budapestet is érinti
        region.append(n)
    for n in sorted(budapest, key=lambda x: x["wide"]) + paks + unknown:                      # a budapesti és paksi tételek PDF-je előre
        n["pdf_check"] = pdf_check(n, _pdfs, budget)
    for n in list(unknown):                                  # cím nélkül: a PDF fkm-értéke dönthet
        f = n["pdf_check"].get("fkm", [])
        if overlaps(f, BP_FKM):
            unknown.remove(n); budapest.append(n)
        elif overlaps(f, PAKS_FKM):
            unknown.remove(n); paks.append(n)
        elif f:
            unknown.remove(n); other += 1
    paks_extra = []
    try:
        praw = http(PAKS_INFO).decode("utf-8", "replace")
        for m in re.finditer(r"<p><b>(Kiegészítés[^<]*)</b>(.*?)</p>", praw, re.S):
            paks_extra.append(text_of(m.group(1) + m.group(2)))
    except RuntimeError as e:
        paks_extra = None
        paks_err = str(e)
    for lst in (budapest, paks, unknown):
        lst.sort(key=lambda x: x["published"], reverse=True)
    week = iso(NOW - timedelta(days=30))
    return {"data_time": max(n["published"] for n in notices),
            "data": {"budapest": budapest, "paks": paks, "unknown": unknown[:15], "other_count": other,
                     "total_cards": len(cards), "revocations": [r for r in revocations if r["published"] >= week],
                     "paks_extra": paks_extra, "paks_extra_error": None if paks_extra is not None else paks_err,
                     "ranges": {"budapest": BP_FKM, "paks": PAKS_FKM}}}


AIRLINES = {"Wizz Air": ("W6", "W4", "W9", "5W"), "Ryanair": ("FR", "RK")}


def airline_of(f: dict) -> str | None:
    name, num = (f.get("airline") or {}).get("name", "").lower(), f.get("flightNumber", "").upper()
    for a, prefixes in AIRLINES.items():
        if a.lower() in name or num.split(" ")[0] in prefixes:
            return a
    return None


def g_flights(prev):
    if prev.get("last_success") and "--force" not in sys.argv and \
            NOW - pub_dt(prev["last_success"]) < timedelta(minutes=18):
        return None                                           # 20 percenként elég (bud.hu Crawl-delay: 10 s)
    start, end = NOW - timedelta(hours=4), NOW + timedelta(hours=6)
    t = start.replace(minute=0, second=0, microsecond=0)
    t -= timedelta(hours=t.hour % 2)
    seen, errors, requests, first = {}, [], 0, True
    while t < end:
        for direction in ("departures", "arrivals"):
            if not first:
                time.sleep(10.5)                              # robots.txt: Crawl-delay 10
            first = False
            requests += 1
            q = urllib.parse.urlencode({"direction": direction, "date": t.strftime("%Y-%m-%d"), "time": t.strftime("%H:00"), "locale": "hu"})
            try:
                arr = json.loads(http(f"{BUD_AJAX}?{q}", headers={"Accept": "application/json", "X-Requested-With": "XMLHttpRequest"}))
                if not isinstance(arr, list):
                    raise RuntimeError("bud.hu: váratlan válaszszerkezet")
                for f in arr:
                    seen[f.get("uniqueAutoId") or f.get("url")] = (direction, f)
            except (RuntimeError, ValueError) as e:
                errors.append(f"{direction} {t:%m.%d. %H:00}: {e}")
        t += timedelta(hours=2)
    if not seen or len(errors) > requests / 2:
        raise RuntimeError("bud.hu járatinformáció: " + ("; ".join(errors[:3]) or "üres válasz minden ablakra"))
    delayed, cancelled, counts, updates = [], [], {a: 0 for a in AIRLINES}, []
    for direction, f in seen.values():
        a = airline_of(f)
        try:
            planned = datetime.strptime(f"{f['date']} {f['planned']}", "%Y.%m.%d. %H:%M").replace(tzinfo=TZ)
        except (KeyError, ValueError):
            continue
        if not a or not (start <= planned <= end):
            continue
        counts[a] += 1
        st = f.get("status") or {}
        if f.get("lastUpdate"):
            updates.append(f["lastUpdate"])
        row = {"id": f.get("uniqueAutoId"), "flight": f.get("flightNumber"), "airline": a,
               "direction": "induló" if direction == "departures" else "érkező",
               "city": f.get("city") or f.get("destination") or "", "planned": iso(planned),
               "status": st.get("text") or st.get("type") or "", "url": f.get("url") or BUD_PAGE, "last_update": f.get("lastUpdate")}
        if st.get("type") == "cancelled":
            cancelled.append(row)
            continue
        if not f.get("expected"):
            continue
        h, m = map(int, f["expected"].split(":"))
        d = h * 60 + m - planned.hour * 60 - planned.minute
        d += 1440 if d < -720 else -1440 if d > 720 else 0
        if d >= 30:
            delayed.append({**row, "expected": f["expected"], "delay_min": d,
                            "basis": "tényleges" if st.get("type") in ("departed", "landed") else "várható"})
    delayed.sort(key=lambda r: -r["delay_min"])
    cancelled.sort(key=lambda r: r["planned"])
    return {"data_time": iso(), "data": {
        "delayed": delayed, "cancelled": cancelled, "checked_counts": counts, "threshold_min": 30,
        "window_from": iso(start), "window_to": iso(end), "source_last_update": max(updates) if updates else None,
        "partial_errors": errors}}


def geometry() -> dict:
    g = load(GEOM, None)
    if g and pub_dt(g["fetched_at"]) > NOW - timedelta(days=30):
        return g
    q = '[out:json][timeout:40];way["highway"]["name"="Hungária körút"](47.47,19.05,47.55,19.15);out geom;'
    last = []
    for url in OVERPASS:
        host = urllib.parse.urlsplit(url).netloc
        try:
            raw = http(url, data=urllib.parse.urlencode({"data": q}).encode(), timeout=60,
                       headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"})
            try:
                j = json.loads(raw)
            except ValueError:
                raise RuntimeError("nem JSON válasz: " + text_of(raw.decode("utf-8", "replace")).replace("The data included in this document is from www.openstreetmap.org. The data is made available under ODbL.", "")[:260]) from None
            lines = [[[round(p["lat"], 6), round(p["lon"], 6)] for p in w["geometry"]] for w in j.get("elements", []) if w.get("geometry")]
            km = sum(dist_m(a, b) for ln in lines for a, b in zip(ln, ln[1:])) / 1000
            if len(lines) < 2 or not 2 <= km <= 30:
                raise RuntimeError(f"érvénytelen geometria ({len(lines)} vonal, {km:.1f} km)")
            g = {"fetched_at": iso(), "source": "OpenStreetMap (Overpass API)", "length_km": round(km, 2), "lines": lines}
            save(GEOM, g)
            return g
        except (RuntimeError, ValueError) as e:
            last.append(f"{host}: {e}")
            print(f"  overpass {host}: {e}")
    if g:
        return g
    raise RuntimeError("a Hungária körút útgeometriája (OpenStreetMap/Overpass) még nem tölthető le – " + "; ".join(last)[:280])


def dist_m(a, b) -> float:
    kx = 111320 * math.cos(math.radians((a[0] + b[0]) / 2))
    return math.hypot((a[1] - b[1]) * kx, (a[0] - b[0]) * 110540)


def dist_to_line(p, line) -> float:
    kx, best = 111320 * math.cos(math.radians(p[0])), 1e12
    for a, b in zip(line, line[1:]):
        ax, ay, bx, by = (a[1] - p[1]) * kx, (a[0] - p[0]) * 110540, (b[1] - p[1]) * kx, (b[0] - p[0]) * 110540
        dx, dy = bx - ax, by - ay
        t = 0 if dx == dy == 0 else max(0, min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)))
        best = min(best, math.hypot(ax + t * dx, ay + t * dy))
    return best


NACP = {11: 3, 10: 10, 9: 30, 8: 93, 7: 185, 6: 556}


def g_overflights(prev):
    g = geometry()
    pts = [p for ln in g["lines"] for p in ln]
    lat, lon = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    errs = []
    for name, url, key, div in (("adsb.lol", f"https://api.adsb.lol/v2/point/{lat:.4f}/{lon:.4f}/5", "ac", 1000),
                                ("adsb.fi", f"https://opendata.adsb.fi/api/v2/lat/{lat:.4f}/lon/{lon:.4f}/dist/5", "aircraft", 1)):
        try:
            j = json.loads(http(url))
            ac, snap = j[key], datetime.fromtimestamp(j["now"] / div, TZ)
            break
        except (RuntimeError, ValueError, KeyError) as e:
            errs.append(f"{name}: {e}")
    else:
        raise RuntimeError("; ".join(errs))
    hits, airborne = [], 0
    for a in ac or []:
        if a.get("lat") is None or a.get("alt_baro") in (None, "ground") or (a.get("seen_pos") or 99) > 30:
            continue
        airborne += 1
        d = min(dist_to_line((a["lat"], a["lon"]), ln) for ln in g["lines"])
        if d <= 300:
            unc = NACP.get(a.get("nac_p"))
            hits.append({"time": iso(snap), "flight": (a.get("flight") or "").strip() or None, "reg": a.get("r"),
                         "type": a.get("t"), "alt_ft": a.get("alt_baro"), "dist_m": round(d),
                         "uncertainty": f"< {unc} m (NACp {a['nac_p']})" if unc else "nem ismert"})
    cut = iso(NOW - timedelta(hours=24))
    recent = (hits + [h for h in (prev.get("data") or {}).get("recent", []) if h["time"] >= cut])[:20]
    return {"data_time": iso(snap), "data": {"snapshot_time": iso(snap), "source": name, "airborne_checked": airborne,
                                              "hits": hits, "recent": recent, "max_dist_m": 300,
                                              "geometry": {"fetched_at": g["fetched_at"], "length_km": g["length_km"]}}}


def g_cameras(prev):
    if prev.get("last_success") and "--force" not in sys.argv and NOW - pub_dt(prev["last_success"]) < timedelta(hours=24):
        return None
    probes = []
    for name, url in (("Útinform (Magyar Közút) kameraoldal", "https://www.utinform.hu/hu/map?v=webcam"),):
        try:
            http(url, timeout=20)
            res = "az oldal letölthető, de gépileg olvasható, engedélyezett kameraképet nem kínál"
        except RuntimeError as e:
            res = f"automatizált kérésre nem érhető el ({e})"
        probes.append({"name": name, "url": url, "result": res})
    return {"data_time": iso(), "data": {"available": False, "probes": probes,
                                          "windy_key": bool(os.environ.get("WINDY_API_KEY"))}}


def g_news(prev):
    lst = memo("telex", telex_list)
    return {"data_time": lst[0]["published"],
            "data": {"items": [{k: i[k] for k in ("title", "url", "published", "category")} for i in lst[:10]]}}


GROUPS = [  # név, függvény, elavulási küszöb (perc), források
    ("weather", g_weather, 60, [["Open-Meteo (modelladat, CC BY 4.0)", "https://open-meteo.com/"]]),
    ("hungaria", g_hungaria, 50, [["police.hu – Útinfo", POLICE_ACC], ["BKK forgalmi hírek", BKK_NEWS], ["Telex RSS", TELEX_RSS]]),
    ("closures", g_closures, 50, [["police.hu – forgalmirend-változások", POLICE_CHG], ["BKK forgalmi hírek", BKK_NEWS]]),
    ("danube", g_danube, 60, [["PannonRIS – hajósoknak szóló hirdetmények", HSZH], ["PannonRIS – Paks információk", PAKS_INFO]]),
    ("flights", g_flights, 50, [["Budapest Airport – járatinformáció", BUD_PAGE]]),
    ("overflights", g_overflights, 50, [["adsb.lol (ODbL)", "https://www.adsb.lol/"], ["adsb.fi", "https://adsb.fi/"],
                                        ["© OpenStreetMap közreműködők (ODbL)", "https://www.openstreetmap.org/copyright"]]),
    ("cameras", g_cameras, 2880, [["Útinform", "https://www.utinform.hu/"]]),
    ("news", g_news, 60, [["Telex RSS (automatikus címlista)", TELEX_RSS]]),
]
LABELS = {"weather": "Időjárás", "hungaria": "Hungária körút", "closures": "Lezárások és BKK-változások", "danube": "Hajózás",
          "flights": "Légi késések", "overflights": "Átrepülések", "cameras": "Kamerák", "news": "Hírek"}
VOLATILE = {"last_update", "source_last_update", "checked_at", "snapshot_time", "window_from", "window_to", "data_time"}


def strip_volatile(o):
    if isinstance(o, dict):
        return {k: strip_volatile(v) for k, v in sorted(o.items()) if k not in VOLATILE}
    return [strip_volatile(x) for x in o] if isinstance(o, list) else o


def main() -> int:
    force = "--force" in sys.argv
    only = {x for x in os.environ.get("AGENT_ONLY", "").split(",") if x}
    dash = load(DASH, {"groups": {}})
    state = load(STATE, {"seen": {}})
    events, alerts = [], []

    def event(kind, text, url=None, alert=False):
        events.append({"time": iso(), "type": kind, "text": text, "url": url})
        if alert:
            alerts.append({"text": text, "url": url})

    groups = dash.setdefault("groups", {})
    for name, fn, stale, sources in GROUPS:
        prev = groups.get(name) or {"status": "unavailable", "data": None, "data_time": None, "last_success": None, "fail_count": 0}
        prev.update({"stale_after_min": stale, "sources": sources, "label": LABELS[name]})
        groups[name] = prev
        if only and name not in only:
            continue
        t0 = time.time()
        try:
            res = fn(prev)
            if res is None:
                print(f"KIHAGYVA {name} (nem esedékes)")
                continue
            if prev.get("status") == "error" and prev.get("fail_count", 0) >= 2:
                event("helyreállt", f"{LABELS[name]}: a forrás ismét elérhető.")
            prev.update({"status": "ok", "data": res["data"], "data_time": res["data_time"], "last_success": iso(),
                         "last_attempt": iso(), "error": None, "fail_count": 0})
            print(f"OK {name} ({time.time() - t0:.0f} s)")
        except Exception as e:  # noqa: BLE001 – egy csoport hibája nem állíthatja meg a többit
            msg = str(e)[:300] or e.__class__.__name__
            prev.update({"status": "error", "last_attempt": iso(), "error": msg, "fail_count": prev.get("fail_count", 0) + 1})
            print(f"HIBA {name}: {msg}")
            if name == "weather":                             # a böngésző élőben kéri le; a pillanatkép csak tartalék
                continue
            if prev["fail_count"] == 2:
                event("forráshiba", f"{LABELS[name]}: {msg}")
            if prev["fail_count"] == 6:
                event("tartós hiba", f"{LABELS[name]}: a forrás 6 egymást követő ellenőrzésen hibás ({msg}).", PAGE + "#allapot", alert=True)

    # új tételek és kiemelt események (az első futás csak rögzít, nem értesít)
    def news_of(group, key, items, describe, alert_if):
        if groups[group].get("status") != "ok" or (only and group not in only):
            return
        seen, first = set(state["seen"].get(key, [])), key not in state["seen"]
        for it in items:
            if it["id"] in seen:
                continue
            seen.add(it["id"])
            if not first:
                kind, text = describe(it)
                event(kind, text, it.get("url") or it.get("pdf"), alert=alert_if(it))
        state["seen"][key] = sorted(seen)[-400:]

    gd = lambda n: groups[n].get("data") or {}  # noqa: E731
    news_of("hungaria", "hungaria", gd("hungaria").get("items", []),
            lambda i: ("Hungária körút" + (" – SÚLYOS" if i["severity"] != "nem ismert" else ""), f"{i['title']} ({i['source']}; súlyosság a szöveg alapján: {i['severity']})"),
            lambda i: i["severity"] != "nem ismert")
    fresh = iso(NOW - timedelta(hours=48))                   # régi tétel PDF alapján történő átsorolása nem „új hirdetmény”
    news_of("danube", "danube_bp", [n for n in gd("danube").get("budapest", []) if n["published"] >= fresh],
            lambda i: ("hajózás – Budapest", f"Új budapesti hajózási hirdetmény: {i['id']} – {i['title']}"), lambda i: True)
    news_of("danube", "danube_paks", [n for n in gd("danube").get("paks", []) if n["published"] >= fresh],
            lambda i: ("hajózás – Paks", f"Új paksi hajózási hirdetmény: {i['id']} – {i['title']}"), lambda i: False)
    news_of("flights", "flights60", [f for f in gd("flights").get("delayed", []) if f["delay_min"] >= 60],
            lambda f: ("légi késés ≥60 perc", f"{f['flight']} ({f['airline']}, {f['direction']}, {f['city']}): {f['delay_min']} perc {f['basis']} késés"),
            lambda f: True)
    news_of("flights", "cancelled", gd("flights").get("cancelled", []),
            lambda f: ("törölt járat", f"{f['flight']} ({f['airline']}, {f['direction']}, {f['city']}) törölve"), lambda f: False)

    fp = hashlib.sha256(json.dumps(strip_volatile({k: [v.get("status"), v.get("error"), min(v.get("fail_count", 0), 6), v.get("data")] for k, v in groups.items()
                                                    if k not in ("weather", "overflights")}), ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]
    last_write = dash.get("generated_at")
    age = (NOW - pub_dt(last_write)).total_seconds() / 60 if last_write else 1e9
    reason = "kényszerített" if force else "érdemi változás" if fp != dash.get("fingerprint") else "szívverés" if age >= HEARTBEAT_MIN - 1 else None
    if os.environ.get("NOTIFY_OUT"):
        Path(os.environ["NOTIFY_OUT"]).write_text(json.dumps(alerts, ensure_ascii=False), encoding="utf-8")
    if not reason:
        print(f"Nincs érdemi változás, az utolsó írás {age:.0f} perce történt – nem írunk fájlt.")
        if alerts or events:
            print("FIGYELEM: esemény keletkezett írás nélkül – ez nem várt.")
        return 0
    run = os.environ.get("GITHUB_RUN_ID")
    dash.update({"schema": 1, "generated_at": iso(), "fingerprint": fp, "write_reason": reason,
                 "agent": {"interval_min": 10, "heartbeat_min": HEARTBEAT_MIN, "page": PAGE,
                           "run_url": f"https://github.com/{os.environ.get('GITHUB_REPOSITORY')}/actions/runs/{run}" if run else None}})
    save(DASH, dash)
    save(EVENTS, {"events": (events[::-1] + load(EVENTS, {"events": []})["events"])[:100]})
    old = (TODAY - timedelta(days=14)).isoformat()
    save(ARTICLES, {u: a for u, a in _articles.items() if a.get("used", "") >= old})
    save(PDFS, _pdfs)
    save(STATE, state)
    print(f"Kiírva ({reason}); {len(events)} új esemény, {len(alerts)} értesítendő.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
