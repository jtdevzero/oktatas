#!/usr/bin/env python3
"""Zene generálása futó ACE-Step 1.5 API-szerveren (alapból http://localhost:8001).

Beküldi a feladatot, megvárja az eredményt, letölti a hangfájlokat, és melléjük írja
a használt beállításokat. Csak a Python szabványos könyvtárát használja.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request


def call(url, payload=None, key=None, timeout=60):
    headers = {"Content-Type": "application/json"}
    if key:
        headers["Authorization"] = f"Bearer {key}"
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--prompt", required=True, help="a zene stílusának leírása")
    ap.add_argument("--lyrics", default="[Instrumental]", help="dalszöveg vagy szerkezeti címkék")
    ap.add_argument("--duration", type=float, default=60, help="hossz másodpercben (10-600)")
    ap.add_argument("--bpm", type=int)
    ap.add_argument("--key", help='hangnem, pl. "D Minor"')
    ap.add_argument("--batch", type=int, default=2, help="változatok száma (legfeljebb 8)")
    ap.add_argument("--steps", type=int, default=8, help="lépésszám (turbo modellnél 8)")
    ap.add_argument("--seed", type=int, help="rögzített seed a reprodukáláshoz")
    ap.add_argument("--format", default="mp3", choices=["mp3", "wav", "flac", "opus", "aac"])
    ap.add_argument("--thinking", action="store_true", help="az LM is tervezzen (lassabb)")
    ap.add_argument("--url", default="http://localhost:8001")
    ap.add_argument("--out", default="./zene", help="kimeneti mappa")
    ap.add_argument("--timeout", type=int, default=900, help="legfeljebb ennyi másodpercet vár")
    a = ap.parse_args()

    key = os.environ.get("ACESTEP_API_KEY")
    base = a.url.rstrip("/")
    payload = {
        "prompt": a.prompt, "lyrics": a.lyrics, "audio_duration": a.duration,
        "batch_size": a.batch, "inference_steps": a.steps, "audio_format": a.format,
        "thinking": a.thinking,
    }
    if a.bpm:
        payload["bpm"] = a.bpm
    if a.key:
        payload["key_scale"] = a.key
    if a.seed is not None:
        payload["use_random_seed"] = False
        payload["seed"] = a.seed

    try:
        resp = json.loads(call(f"{base}/release_task", payload, key))
    except urllib.error.URLError as e:
        sys.exit(f"Nem érem el a szervert ({base}): {e}. Fut az 'uv run acestep-api'?")
    if resp.get("code") != 200 or not resp.get("data"):
        sys.exit(f"A szerver elutasította a feladatot: {resp.get('error') or resp}")
    task_id = resp["data"]["task_id"]
    print(f"Feladat beküldve: {task_id}")

    start, items = time.time(), None
    while time.time() - start < a.timeout:
        time.sleep(3)
        q = json.loads(call(f"{base}/query_result", {"task_id_list": [task_id]}, key))
        rows = q.get("data") or []
        if not rows:
            continue
        status = rows[0].get("status")
        if status == 2:
            sys.exit(f"A generálás hibára futott: {rows[0].get('result') or q.get('error')}")
        if status == 1:
            result = rows[0].get("result")
            items = json.loads(result) if isinstance(result, str) else result
            break
        print(f"  még fut... ({int(time.time() - start)} mp)")
    if items is None:
        sys.exit(f"Időtúllépés {a.timeout} mp után; a feladat ({task_id}) még futhat a szerveren.")

    os.makedirs(a.out, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    saved = []
    for i, it in enumerate(items, 1):
        f = it.get("file")
        if not f:
            continue
        src = f if f.startswith("http") else base + f
        dst = os.path.join(a.out, f"{stamp}-{i}.{a.format}")
        with open(dst, "wb") as fh:
            fh.write(call(src, key=key, timeout=300))
        saved.append({"fajl": dst, "seed": it.get("seed_value"), "metas": it.get("metas")})
        print(f"Mentve: {dst}")
    if not saved:
        sys.exit("A feladat kész, de nem jött vissza hangfájl.")
    meta = os.path.join(a.out, f"{stamp}.json")
    with open(meta, "w", encoding="utf-8") as fh:
        json.dump({"keres": payload, "eredmeny": saved}, fh, ensure_ascii=False, indent=2)
    print(f"Beállítások: {meta}")


if __name__ == "__main__":
    main()
