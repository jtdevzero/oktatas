#!/usr/bin/env bash
# A figyelo/data/ változásait commitolja és pusholja – kizárólag ezt a könyvtárat.
# Ütközés (párhuzamos push) esetén a friss main-re teszi rá az új adatfájlokat és újrapróbálja.
set -euo pipefail

BRANCH="${PUBLISH_BRANCH:-main}"
DATA_DIR="figyelo/data"

git config user.name "figyelo-ugynok[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

if [ -z "$(git status --porcelain -- "$DATA_DIR")" ]; then
  echo "Nincs változás a $DATA_DIR könyvtárban – nem készül commit."
  exit 0
fi

SNAP="$(mktemp -d)"
cp -a "$DATA_DIR/." "$SNAP/"
MSG="figyelo: adatfrissítés $(TZ=Europe/Budapest date '+%Y-%m-%d %H:%M')"

for attempt in 1 2 3 4; do
  git add -- "$DATA_DIR"
  if git diff --cached --quiet; then
    echo "A friss main már tartalmazza ezeket az adatokat."
    exit 0
  fi
  git commit -q -m "$MSG"
  if git push origin "HEAD:$BRANCH"; then
    echo "Közzétéve ($attempt. próbálkozás)."
    exit 0
  fi
  echo "A push nem sikerült (valószínűleg közben más is pusholt) – újrapróbálás a friss main-nel…"
  sleep $((attempt * 5))
  git fetch -q origin "$BRANCH"
  git reset -q --hard "origin/$BRANCH"
  # csak a saját adatkönyvtárunkat írjuk felül, minden más a main szerinti marad
  mkdir -p "$DATA_DIR"
  cp -a "$SNAP/." "$DATA_DIR/"
done
echo "A közzététel 4 próbálkozás után sem sikerült." >&2
exit 1
