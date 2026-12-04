#!/usr/bin/env python3
"""Lejon Krypto Gratis – bygger gratis.json från den handkurerade gratis/items.json.
- Kollar att varje officiell länk fortfarande svarar (ingen nyckel behövs).
- Sätter automatiskt status 'slut' när slutdatumet passerat.
- Släpper bara igenom https-länkar vars värdnamn stämmer med postens 'host' (inga okända länkar).
Hittar eller hittar på ALDRIG nya airdrops själv – listan ändras bara av en människa som kollat källan."""
import json, sys, os, urllib.request, urllib.error, urllib.parse, datetime

SRC = sys.argv[1] if len(sys.argv) > 1 else 'gratis/items.json'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'gratis.json'
UA = {'User-Agent': 'Mozilla/5.0'}
now = datetime.datetime.now(datetime.timezone.utc)
today = now.date()

def check(url):
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=20) as r:
            return True if r.status < 400 else False
    except urllib.error.HTTPError as e:
        # 401/403/429 = sajten blockerar robotar, det betyder inte att länken är död
        return None if e.code in (401, 403, 429, 503) else False
    except Exception:
        return None

d = json.load(open(SRC, encoding='utf-8'))
out = []
for it in d['items']:
    u = urllib.parse.urlparse(it['link'])
    if u.scheme != 'https' or u.hostname != it['host']:
        print('HOPPAR ÖVER (länk matchar inte host):', it['id']); continue
    su = urllib.parse.urlparse(it['source']['url'])
    if su.scheme != 'https':
        print('HOPPAR ÖVER (källa ej https):', it['id']); continue
    it = dict(it)
    it['link_ok'] = check(it['link'])
    ends = it.get('ends')
    if ends and datetime.date.fromisoformat(ends) < today and it['status'] != 'slut':
        it['status'] = 'slut'; it['kind'] = 'slut'
    out.append(it)
    print(it['id'], it['status'], 'länk:', it['link_ok'])
res = {'app': 'Lejon Krypto Gratis', 'updated': now.isoformat(timespec='seconds'), 'items': out}
json.dump(res, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
