#!/usr/bin/env bash
# Lejon Krypto Radar – reservkörning från Grok Bots box (tills GitHub Actions är aktiverat).
# Kör scan_radar.py var 15:e minut och publicerar radar.json på grenen radar-data.
# Stoppar sig själv när .github/workflows/radar.yml finns på main (då tar GitHub Actions över).
# Stoppa manuellt:  kill "$(cat /workspace/lejon-krypto-radar/loop.pid)"
set -uo pipefail
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
STATE=/workspace/lejon-krypto-radar
mkdir -p "$STATE"
echo $$ > "$STATE/loop.pid"
REMOTE="https://github.com/Hevjaza/lejon-krypto.git"
while true; do
  if gh api repos/Hevjaza/lejon-krypto/contents/.github/workflows/radar.yml >/dev/null 2>&1; then
    echo "$(date '+%F %T') GitHub Actions är aktivt – boxens radar stoppar."; rm -f "$STATE/loop.pid"; exit 0
  fi
  start=$(date +%s)
  curl -fsSL "https://raw.githubusercontent.com/Hevjaza/lejon-krypto/radar-data/radar.json" -o "$STATE/prev.json" 2>/dev/null \
    || cp -f "$STATE/radar.json" "$STATE/prev.json" 2>/dev/null || echo '{}' > "$STATE/prev.json"
  if RADAR_PREV="$STATE/prev.json" RADAR_OUT="$STATE/radar.json" timeout 600 python3 "$REPO_DIR/scan_radar.py" \
     && python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert d.get('app')=='Lejon Krypto Radar'" "$STATE/radar.json" \
     && bash "$REPO_DIR/scripts/secret_scan.sh" "$STATE" radar.json >/dev/null; then
    rm -rf "$STATE/pub" && mkdir -p "$STATE/pub" && cp "$STATE/radar.json" "$STATE/pub/" && (
      cd "$STATE/pub" && git init -q -b radar-data && git add radar.json \
      && git -c user.name="lejon-radar" -c user.email="Hevjaza@users.noreply.github.com" commit -q -m "Radar $(TZ=Europe/Stockholm date '+%Y-%m-%d %H:%M')" \
      && git push -q --force "$REMOTE" radar-data && echo "$(date '+%F %T') publicerad"
    ) || echo "$(date '+%F %T') push misslyckades"
  else
    echo "$(date '+%F %T') skanning misslyckades – försöker igen nästa runda"
  fi
  sleep $(( 900 - ( $(date +%s) - start ) % 900 ))
done
