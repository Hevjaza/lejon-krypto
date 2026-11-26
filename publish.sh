#!/usr/bin/env bash
# Lejon Krypto – körs av Grok Bot-rutinen på boxen: hämtar färsk live-data, säkerhetsskannar och pushar.
set -euo pipefail
cd "$(dirname "$0")"
git pull --rebase -q -X theirs || true
python3 update_data.py
python3 -c "import json; json.load(open('data.json'))"   # giltig JSON, annars avbryt

# Hemlighetsskanning: inga nycklar/tokens får någonsin hamna i repot
if git ls-files -co --exclude-standard | grep -vE '\.(png|jpg|ico)$' | xargs -r grep -nIE \
  '(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|AIza[0-9A-Za-z_-]{35}|(api[_-]?key|secret|password|token)["'"'"' ]*[:=] *["'"'"'][A-Za-z0-9_\-]{16,})' ; then
  echo "STOPP: möjlig hemlighet hittad – inget pushas"; exit 2
fi
echo "Hemlighetsskanning: ren"

git add data.json
if git diff --cached --quiet; then echo "Ingen ändring"; exit 0; fi
git commit -q -m "Data: live-uppdatering $(TZ=Europe/Stockholm date '+%Y-%m-%d %H:%M')"
for i in 1 2 3; do git pull --rebase -q -X theirs && git push -q origin main && echo "Pushat" && exit 0; sleep 5; done
exit 1
