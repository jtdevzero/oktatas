#!/usr/bin/env bash
# GitHub Pages közzététel-ellenőrzés és „más fájlja változatlan” ellenőrzés.
# Használat: scripts/pages_check.sh <pages_url> [védett_fájl ...]
#   pl. scripts/pages_check.sh https://jtdevzero.github.io/oktatas/cluade/ index.html
set -u
url="${1:?Használat: pages_check.sh <pages_url> [védett_fájl ...]}"; shift || true
fail=0
code=$(curl -s -o /dev/null -w '%{http_code}' "$url")
echo "Oldal: $url → HTTP $code"; [ "$code" = 200 ] || fail=1
for f in data/dashboard.json; do
  c=$(curl -s "${url%/}/$f?t=$(date +%s)")
  ga=$(printf '%s' "$c" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("generated_at","?"))' 2>/dev/null || echo "nem JSON")
  echo "$f generated_at: $ga"
done
echo "Utolsó Pages-buildek:"
repo=$(git config --get remote.origin.url | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#')
gh api "repos/$repo/actions/runs?per_page=20" --jq '[.workflow_runs[]|select(.name|test("pages"))][:3][]|"  \(.status)/\(.conclusion)  \(.created_at)  \(.head_sha[0:7])"' 2>/dev/null || echo "  (gh api nem érhető el)"
git fetch -q origin main 2>/dev/null
for p in "$@"; do
  # A saját munkánk (elágazási pont → munkakönyvtár) nem nyúlhat a védett fájlhoz; a main-en más módosíthatja.
  base=$(git merge-base HEAD origin/main)
  if git diff --quiet "$base" -- "$p"; then echo "Védett fájl a saját változtatásainkban érintetlen: $p"; else echo "FIGYELEM: a saját változtatásaink érintik: $p"; fail=1; fi
done
exit $fail
