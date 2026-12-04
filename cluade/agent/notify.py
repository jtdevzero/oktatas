#!/usr/bin/env python3
"""Értesítések küldése a cluade-figyelő kiemelt eseményeiről.

Csatornák:
  * GitHub-issue (alapértelmezett, a GITHUB_TOKEN-nel): a GitHub a repó tulajdonosát
    a saját értesítési beállításai szerint (e-mail, mobilalkalmazás) értesíti.
  * ntfy.sh push (opcionális): csak ha a NTFY_TOPIC titok be van állítva.

Próbaértesítés: ha a cluade/agent/notify-test.txt tartalma eltér a legutóbb elküldött
próbától, egy próbaüzenet megy ki minden beállított csatornán.
Az eredményt a cluade/data/cache/notify_state.json rögzíti (az oldal ezt mutatja).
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
PAGE = "https://jtdevzero.github.io/oktatas/cluade/"
LABEL = "cluade-ertesites"


def now() -> str:
    return datetime.now(TZ).isoformat(timespec="seconds")


def post(url: str, data: bytes, headers: dict) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.status, r.read()


def send_issue(title: str, body: str) -> str:
    token, repo = os.environ.get("GITHUB_TOKEN"), os.environ.get("GITHUB_REPOSITORY")
    if not token or not repo:
        raise RuntimeError("GITHUB_TOKEN / GITHUB_REPOSITORY nincs beállítva")
    st, raw = post(f"https://api.github.com/repos/{repo}/issues",
                   json.dumps({"title": title, "body": body, "labels": [LABEL]}).encode(),
                   {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json",
                    "Content-Type": "application/json", "User-Agent": "cluade-figyelo"})
    return json.loads(raw).get("html_url", f"HTTP {st}")


def send_ntfy(title: str, body: str, priority: str = "high") -> str:
    topic = os.environ.get("NTFY_TOPIC", "").strip()
    if not topic:
        return ""
    q = urllib.parse.urlencode({"title": title, "priority": priority, "click": PAGE, "tags": "rotating_light"})
    st, _ = post(f"https://ntfy.sh/{urllib.parse.quote(topic)}?{q}", body.encode("utf-8"), {"Content-Type": "text/plain; charset=utf-8"})
    return f"ntfy HTTP {st}"


def main() -> int:
    state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {"log": []}
    jobs = []
    src = os.environ.get("NOTIFY_OUT")
    alerts = json.loads(Path(src).read_text(encoding="utf-8")) if src and Path(src).exists() else []
    if alerts:
        lines = "\n".join(f"- {e['text']}" + (f" – {e['url']}" if e.get("url") else "") for e in alerts[:20])
        jobs.append(("alert", f"Közlekedési figyelő: {len(alerts)} kiemelt esemény",
                     f"{lines}\n\nRészletek: {PAGE}\n\n_Automatikus értesítés a cluade-figyelő ügynöktől._"))
    test_id = TEST_FILE.read_text(encoding="utf-8").strip() if TEST_FILE.exists() else ""
    if test_id and test_id != state.get("last_test_id"):
        jobs.append(("test", "Közlekedési figyelő: próbaértesítés",
                     f"Ez egy próbaértesítés ({test_id}). Ha megkaptad, az értesítési csatorna működik.\n\n{PAGE}"))
    if not jobs:
        print("Nincs küldendő értesítés.")
        return 0
    for kind, title, body in jobs:
        rec = {"time": now(), "kind": kind, "title": title, "channels": {}}
        try:
            rec["channels"]["github_issue"] = send_issue(title, body)
        except Exception as e:  # noqa: BLE001
            rec["channels"]["github_issue"] = f"HIBA: {e}"
        try:
            r = send_ntfy(title, body, "default" if kind == "test" else "high")
            rec["channels"]["ntfy"] = r or "nincs beállítva (NTFY_TOPIC titok hiányzik)"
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
