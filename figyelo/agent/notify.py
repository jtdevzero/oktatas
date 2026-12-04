#!/usr/bin/env python3
"""Értesítések a figyelő kiemelt eseményeiről GitHub-issue-ban (opcionálisan ntfy push).

Naponta egy issue készül („figyelo-ertesites” címke); a nap további eseményei hozzászólásként
kerülnek rá, hogy ne keletkezzen sok issue. A GitHub a tulajdonost a saját beállításai szerint értesíti.
Próba: ha az agent/notify-test.txt tartalma megváltozik, próbaüzenet megy ki.
Az eredményt a data/cache/notify_state.json rögzíti (az oldal ezt mutatja).
"""
from __future__ import annotations

import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Budapest")
ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / "data" / "cache" / "notify_state.json"
TEST_FILE = ROOT / "agent" / "notify-test.txt"
PAGE = "https://jtdevzero.github.io/oktatas/figyelo/"
LABEL = "figyelo-ertesites"


def now() -> str:
    return datetime.now(TZ).isoformat(timespec="seconds")


def post(url: str, data: bytes, headers: dict) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.status, r.read()


def send_issue(state: dict, title: str, body: str) -> str:
    token, repo = os.environ.get("GITHUB_TOKEN"), os.environ.get("GITHUB_REPOSITORY")
    if not token or not repo:
        raise RuntimeError("GITHUB_TOKEN / GITHUB_REPOSITORY nincs beállítva")
    hdr = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json",
           "Content-Type": "application/json", "User-Agent": "figyelo-ugynok"}
    today = datetime.now(TZ).date().isoformat()
    daily = state.get("daily") or {}
    if daily.get("date") == today and daily.get("number"):
        _, raw = post(f"https://api.github.com/repos/{repo}/issues/{daily['number']}/comments",
                      json.dumps({"body": f"**{title}**\n\n{body}"}).encode(), hdr)
        return json.loads(raw).get("html_url", "")
    _, raw = post(f"https://api.github.com/repos/{repo}/issues",
                  json.dumps({"title": f"Közlekedési figyelő – értesítések, {today}", "body": f"**{title}**\n\n{body}", "labels": [LABEL]}).encode(), hdr)
    j = json.loads(raw)
    state["daily"] = {"date": today, "number": j.get("number")}
    return j.get("html_url", "")


def send_ntfy(title: str, body: str, priority: str) -> str:
    topic = os.environ.get("NTFY_TOPIC", "").strip()
    if not topic:
        return ""
    # ékezetes cím query-paraméterben, nem fejlécben
    q = urllib.parse.urlencode({"title": title, "priority": priority, "click": PAGE})
    st, _ = post(f"https://ntfy.sh/{urllib.parse.quote(topic)}?{q}", body.encode("utf-8"), {"Content-Type": "text/plain; charset=utf-8"})
    return f"ntfy HTTP {st}"


def main() -> int:
    state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {"log": []}
    jobs = []
    src = os.environ.get("NOTIFY_OUT")
    alerts = json.loads(Path(src).read_text(encoding="utf-8")) if src and Path(src).exists() else []
    if alerts:
        lines = "\n".join(f"- {e['text']}" + (f" – {e['url']}" if e.get("url") else "") for e in alerts[:20])
        jobs.append(("alert", f"{len(alerts)} kiemelt esemény ({datetime.now(TZ):%H:%M})",
                     f"{lines}\n\nRészletek: {PAGE}\n\n_Automatikus értesítés; az adathiány nem jelenti, hogy nincs esemény._"))
    test_id = TEST_FILE.read_text(encoding="utf-8").strip() if TEST_FILE.exists() else ""
    if test_id and test_id != state.get("last_test_id"):
        jobs.append(("test", f"Próbaértesítés ({test_id})",
                     f"Ez egy próbaértesítés. Ha megkaptad (e-mailben vagy a GitHub alkalmazásban), az értesítési csatorna működik.\n\n{PAGE}"))
    if not jobs:
        print("Nincs küldendő értesítés.")
        return 0
    for kind, title, body in jobs:
        rec = {"time": now(), "kind": kind, "title": title, "channels": {}}
        try:
            rec["channels"]["GitHub-issue"] = send_issue(state, title, body) or "elküldve"
        except Exception as e:  # noqa: BLE001
            rec["channels"]["GitHub-issue"] = f"HIBA: {e}"
        try:
            r = send_ntfy(title, body, "default" if kind == "test" else "high")
            if r:
                rec["channels"]["ntfy"] = r
        except Exception as e:  # noqa: BLE001
            rec["channels"]["ntfy"] = f"HIBA: {e}"
        print(json.dumps(rec, ensure_ascii=False))
        state["log"] = ([rec] + state.get("log", []))[:30]
        if kind == "test":
            state["last_test_id"] = test_id
    state["updated_at"] = now()
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
