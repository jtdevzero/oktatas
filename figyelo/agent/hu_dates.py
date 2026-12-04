#!/usr/bin/env python3
"""Magyar dátumok és időszakok kiolvasása közleményszövegből, és fázis-besorolás.

Használat modulként:
    from hu_dates import extract_dates, weekday_dates, is_ranged, classify_timing
Parancssorból (önteszt): python hu_dates.py
"""
from __future__ import annotations

import re
from datetime import date, timedelta

HU_MONTHS = {"január": 1, "február": 2, "március": 3, "április": 4, "május": 5, "június": 6, "július": 7,
             "augusztus": 8, "szeptember": 9, "október": 10, "november": 11, "december": 12}
HU_WEEKDAYS = {"hétfő": 0, "kedd": 1, "szerd": 2, "csütörtök": 3, "péntek": 4, "szombat": 5, "vasárnap": 6}
_M = "|".join(HU_MONTHS)
_DATE_RE = re.compile(
    rf"(?:(20\d\d)\.\s*)?({_M})\s+(\d{{1,2}})(?:\.|-?\s*(?:á|é|i|t|a|e|j)[a-zéáí]*)?"
    rf"((?:\s*(?:,|és|–|-|valamint)\s*(?:{_M}\s+)?\d{{1,2}}(?:\.|-?\s*(?:á|é|i|t|a|e|j)[a-zéáí]*)?)*)", re.I)
# „Március 15. tér” és társai: utcanév, nem dátum
_STREET_AFTER = re.compile(r"\.?\s*(tér|terét|teret|téri|utca|utcá|út|útja|körút|park|híd|hidat|rakpart|sétány|lakótelep)", re.I)
_NUMDATE_RE = re.compile(r"\b(20\d\d)\.\s*(\d{1,2})\.\s*(\d{1,2})\.")


def _infer_year(month: int, day: int, ref: date, explicit: str | None) -> date | None:
    try:
        if explicit:
            return date(int(explicit), month, day)
        d = date(ref.year, month, day)
    except ValueError:
        return None
    if d < ref - timedelta(days=150):      # decemberben írt „január 6.” → jövő év
        d = d.replace(year=ref.year + 1)
    elif d > ref + timedelta(days=215):
        d = d.replace(year=ref.year - 1)
    return d


def extract_dates(text: str, ref: date) -> list[date]:
    """Minden felismert naptári nap; ref = a közlemény közzétételének napja."""
    out: set[date] = set()
    for m in _DATE_RE.finditer(text):
        if _STREET_AFTER.match(text, m.end()):
            continue
        year, month = m.group(1), HU_MONTHS[m.group(2).lower()]
        d = _infer_year(month, int(m.group(3)), ref, year)
        if d:
            out.add(d)
        for t in re.finditer(rf"(?:({_M})\s+)?(\d{{1,2}})", m.group(4) or "", re.I):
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
    """„szombaton”, „ezen a hétvégén” → konkrét napok a közzététel napjától számítva."""
    t, out = text.lower(), []
    if "hétvég" in t:
        sat = ref + timedelta(days=(5 - ref.weekday()) % 7)
        out += [sat, sat + timedelta(days=1)]
    for name, wd in HU_WEEKDAYS.items():
        if re.search(rf"\b{name}(?:en|n|on|ön|i)?\b", t):
            out.append(ref + timedelta(days=(wd - ref.weekday()) % 7))
    return sorted(set(out))


def is_ranged(text: str) -> bool:
    """Időszakot (-tól … -ig, további értesítésig) ír-e le a szöveg, vagy különálló napokat."""
    return bool(re.search(r"\d\s*-?\s*(?:t[óő]l|[aáeé]?t[óő]l|ig|jéig|áig|éig)\b|\bóta\b|további értesítésig|\bfolyamatos", text, re.I))


def classify_timing(dates: list[date], today: date, *, until_only: bool = False,
                    published: date | None = None, discrete: bool = False) -> dict:
    """Fázis: aktuális / tervezett / lejárt / ismeretlen."""
    if not dates:
        return {"phase": "ismeretlen", "start": None, "end": None, "dates": []}
    start, end = min(dates), max(dates)
    if until_only and published and published < start:
        start = published                      # „december 5-ig” → a közzétételtől
    if end < today:
        phase = "lejárt"
    elif start <= today:
        phase = "aktuális"
        if discrete and len(dates) > 1 and today not in dates:
            phase = "tervezett"                # különálló napok, ma nincs érintett nap
    else:
        phase = "tervezett"
    return {"phase": phase, "start": start.isoformat(), "end": end.isoformat(),
            "dates": [d.isoformat() for d in dates], "discrete": bool(discrete and len(dates) > 1)}


if __name__ == "__main__":
    ref = date(2026, 12, 4)
    cases = {
        "2026. december 6-án 12 órától – Március 15. tér – Petőfi tér": [date(2026, 12, 6)],
        "november 30-tól december 18-ig nem jár": [date(2026, 11, 30), date(2026, 12, 18)],
        "november 28-án, illetve december 4-én és 5-én": [date(2026, 11, 28), date(2026, 12, 4), date(2026, 12, 5)],
        "január 6-ig": [date(2027, 1, 6)],
    }
    for text, want in cases.items():
        got = extract_dates(text, ref)
        print("OK " if got == want else "HIBA", text, "->", got)
    print("szombaton ->", weekday_dates("Pótlóbusz jár szombaton", ref))
    print(classify_timing([date(2026, 11, 28), date(2026, 12, 5)], date(2026, 12, 1), discrete=True))
