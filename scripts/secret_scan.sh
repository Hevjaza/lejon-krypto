#!/usr/bin/env bash
# Hemlighetsskanning: inga nycklar/tokens får någonsin hamna i repot. Används av publish.sh och radar-workflowen.
# Användning: scripts/secret_scan.sh [mapp] [fil ...]  (utan filer: alla spårade + nya, ej ignorerade filer)
set -uo pipefail
cd "${1:-.}"; shift || true
PAT='(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|AIza[0-9A-Za-z_-]{35}|(api[_-]?key|secret|password|passwd|token)["'"'"' ]*[:=] *["'"'"'][A-Za-z0-9_\-]{16,})'
if [ "$#" -gt 0 ]; then files=("$@"); else mapfile -t files < <(git ls-files -co --exclude-standard | grep -vE '\.(png|jpg|ico)$'); fi
if printf '%s\0' "${files[@]}" | xargs -0 -r grep -nIE "$PAT"; then
  echo "STOPP: möjlig hemlighet hittad – inget pushas"; exit 2
fi
echo "Hemlighetsskanning: ren"
