#!/usr/bin/env bash
# Reserv för GitHubs opålitliga cron: startar radar- och gratis-workflowen manuellt.
# Radar var 15:e minut, Gratis var 6:e timme. Kräver `gh` inloggad. Stoppa: kill "$(cat /workspace/lejon-jobs/krypto_kick.pid)"
set -uo pipefail
R=Hevjaza/lejon-krypto; STATE=/workspace/lejon-jobs; mkdir -p "$STATE"; echo $$ > "$STATE/krypto_kick.pid"
i=0
while true; do
  gh workflow run radar.yml -R "$R" >/dev/null 2>&1 && echo "$(date '+%F %T') radar startad" || echo "$(date '+%F %T') radar misslyckades"
  if [ $((i % 24)) -eq 0 ]; then gh workflow run gratis.yml -R "$R" >/dev/null 2>&1 && echo "$(date '+%F %T') gratis startad" || echo "$(date '+%F %T') gratis misslyckades"; fi
  i=$((i+1)); sleep 900
done
