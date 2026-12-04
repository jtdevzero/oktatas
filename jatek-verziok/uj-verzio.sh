#!/bin/sh
# Pillanatkép a játék egy verziójáról: ./uj-verzio.sh <szám> [forrásmappa]
# Saját mentéskulcsot kap, és nincs benne service worker, hogy a verziók ne zavarják egymást.
set -e
cd "$(dirname "$0")"
N="$1"; SRC="${2:-../jatek}"
[ -n "$N" ] || { echo "Használat: $0 <verziószám> [forrásmappa]"; exit 1; }
if [ "$SRC" != "v$N" ]; then rm -rf "v$N"; cp -r "$SRC" "v$N"; fi
rm -f "v$N/sw.js" "v$N/manifest.webmanifest" "v$N/FEJLESZTESI_TERV.md"
sed -i "s/const SAVE_KEY = 'nema-allomas-mentes[^']*'/const SAVE_KEY = 'nema-allomas-mentes-v$N'/" "v$N"/js/*.js
sed -i "s/navigator.serviceWorker.register('sw.js')/Promise.resolve()/" "v$N"/js/*.js
sed -i '/rel="manifest"/d' "v$N/index.html"
sed -i "s#href=\"../jatek-verziok/\"#href=\"../\"#" "v$N/index.html"
sed -i "s#<title>\([^<]*\)</title>#<title>Néma Állomás – v$N</title>#" "v$N/index.html"
echo "v$N kész"
