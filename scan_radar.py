#!/usr/bin/env python3
"""Lejon Krypto – Radar: snabb skanner för nya coins (körs var 15:e minut i GitHub Actions).

Skriver radar.json. Inga API-nycklar – bara publika, gratis källor:
  * Officiella börsmeddelanden: Coinbase (produkt-API), Kraken (listningsbloggen), Bybit EU (meddelande-API)
  * Nya DEX-lanseringar: DexScreener (token-profiler/boosts + par-data) och GeckoTerminal (trendande/nya pooler)
  * Säkerhetskoll: RugCheck (Solana), GoPlus Security (EVM + Solana), Honeypot.is (EVM-simulering)

Regler (stränga med flit – 'noggrann'):
  🔴 Stopp  = minst ett allvarligt bluff-tecken (honeypot, går inte att sälja, hög skatt, ägaren kan ändra saldon,
              mint/freeze på, ej verifierat kontrakt, för få/för koncentrerade ägare, olåst likviditet, likviditet rasat)
  🟡 Varning = inga allvarliga fel men något saknas eller är osäkert (ny, liten likviditet, betald reklam, okänd data)
  🟢 Klarar kollen = alla kontroller gick igenom. Det betyder INTE att den är säker eller kommer stiga.
Saknad data ger aldrig grönt. Endast information – ingen finansiell rådgivning.
"""
import json, os, re, sys, time, urllib.request, urllib.parse, urllib.error
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Stockholm")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("RADAR_OUT") or os.path.join(HERE, "radar.json")
PREV = os.environ.get("RADAR_PREV") or OUT
UA = {"User-Agent": "Mozilla/5.0 (LejonKrypto radar; +https://hevjaza.github.io/lejon-krypto/)",
      "Accept": "application/json, application/rss+xml, */*"}
NOW = datetime.now(timezone.utc)

# DexScreener-kedja -> (visningsnamn, GoPlus/1inch kedje-id eller None, GeckoTerminal-nätverk, 1inch-betaltoken)
CHAINS = {
    "solana":   ("Solana",    None,  "solana", None),
    "ethereum": ("Ethereum",  1,     "eth",    "ETH"),
    "base":     ("Base",      8453,  "base",   "ETH"),
    "bsc":      ("BNB Chain", 56,    "bsc",    "BNB"),
    "arbitrum": ("Arbitrum",  42161, "arbitrum", "ETH"),
}
GT2DS = {v[2]: k for k, v in CHAINS.items()}
DEAD = {"0x0000000000000000000000000000000000000000", "0x000000000000000000000000000000000000dead"}
STABLE = re.compile(r"^(W?ETH|WBTC|CBBTC|W?SOL|W?BNB|USDC|USDT|DAI|USDE|USD1|PYUSD|FDUSD|EURC|USDS|WSTETH|STETH)$", re.I)

MIN_LIQ = 15_000        # under detta: ignoreras helt (för litet)
MIN_VOL = 25_000        # volym 24 h
MAX_AGE_D = 30          # "ny" = par skapat senaste 30 dagarna
MAX_CHECK = 30          # max antal säkerhetskontroller per körning (snällt mot gratis-API:er)
CACHE_MIN = 60          # återanvänd säkerhetskoll i 60 min (marknadsdata hämtas alltid färskt)


def iso(dt=None):
    return (dt or datetime.now(timezone.utc)).astimezone(TZ).isoformat(timespec="seconds")


def log(*a):
    print(*a, file=sys.stderr)


def fetch(url, tries=2, raw=False, timeout=25):
    err = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                b = r.read()
                return b.decode("utf-8", "replace") if raw else json.loads(b.decode("utf-8"))
        except urllib.error.HTTPError as e:
            err = e
            time.sleep(8 * (i + 1) if e.code == 429 else 2)
        except Exception as e:  # noqa
            err = e
            time.sleep(2)
    raise RuntimeError(f"{url[:100]}: {err}")


def f(x):
    try:
        return None if x in (None, "") else float(x)
    except (TypeError, ValueError):
        return None


# ---------------- Officiella börslistningar ----------------
def official_coinbase(days=4):
    d = fetch("https://api.coinbase.com/api/v3/brokerage/market/products?product_type=SPOT")
    out, seen = [], set()
    for p in d.get("products", []):
        b = p.get("base_currency_id")
        if not b or b in seen or p.get("quote_currency_id") not in ("USD", "USDC") or STABLE.match(b):
            continue
        new_at = p.get("new_at")
        upcoming = bool(p.get("auction_mode") or p.get("view_only") or (p.get("trading_disabled") and p.get("new")))
        if not new_at and not upcoming:
            continue
        dt = datetime.fromisoformat(new_at.replace("Z", "+00:00")) if new_at else NOW
        if not upcoming and dt < NOW - timedelta(days=days):
            continue
        seen.add(b)
        out.append({"ex": "Coinbase", "sym": b, "name": p.get("base_name") or b, "date": iso(dt),
                    "status": "kommer" if upcoming or dt > NOW else "listad",
                    "url": f"https://www.coinbase.com/advanced-trade/spot/{p['product_id']}",
                    "usd": f(p.get("price")), "vol": f(p.get("approximate_quote_24h_volume"))})
    return out


def official_kraken(days=4):
    # Kategoriflödet för listningar finns inte längre (404) – vi läser hela bloggflödet och filtrerar
    root = ET.fromstring(fetch("https://blog.kraken.com/feed", raw=True))
    out = []
    for it in root.iter("item"):
        title = (it.findtext("title") or "").strip()
        cats = " ".join((c.text or "") for c in it.findall("category"))
        if not re.search(r"available for trading|listing", title + " " + cats, re.I):
            continue
        dt = parsedate_to_datetime(it.findtext("pubDate"))
        if dt < NOW - timedelta(days=days):
            continue
        m = re.match(r"^\$?([A-Z0-9]{2,12}) is available for trading", title)
        m2 = re.search(r"\(\$?([A-Z0-9]{2,12})\)", title)
        sym = (m or m2).group(1) if (m or m2) else None
        if not sym or STABLE.match(sym):
            continue
        out.append({"ex": "Kraken", "sym": sym, "name": sym, "date": iso(dt),
                    "status": "listad" if m else "kommer", "url": it.findtext("link"), "title": title[:140]})
    return out


def official_bybit_eu(days=4):
    d = fetch("https://api.bybit.eu/v5/announcements/index?locale=en-EU&type=new_crypto&limit=30")
    out, seen = [], set()
    for a in d["result"]["list"]:
        title = a.get("title", "")
        if "Delisting" in " ".join(a.get("tags", [])) or not re.match(r"New Listing", title, re.I):
            continue
        m = re.search(r"\$([A-Z0-9]{2,12})", title)
        if not m or m.group(1) in seen:
            continue
        pub = datetime.fromtimestamp(a["publishTime"] / 1000, timezone.utc)
        start = datetime.fromtimestamp(a.get("startDateTimestamp", a["publishTime"]) / 1000, timezone.utc)
        if pub < NOW - timedelta(days=days) and start < NOW:
            continue
        seen.add(m.group(1))
        nm = re.match(r"New Listing:\s*(.+?)\s*\(\$", title)
        out.append({"ex": "Bybit EU", "sym": m.group(1), "name": nm.group(1) if nm else m.group(1), "date": iso(pub),
                    "start": iso(start), "status": "kommer" if start > NOW else "listad", "url": a.get("url"),
                    "title": title[:140]})
    return out


# ---------------- DEX-kandidater ----------------
def dex_candidates():
    cands = {}   # (chain, addr) -> {"src": set, "boosted": bool}

    def add(chain, addr, src, boosted=False):
        if chain not in CHAINS or not addr:
            return
        key = (chain, addr if chain == "solana" else addr.lower())
        c = cands.setdefault(key, {"src": set(), "boosted": False})
        c["src"].add(src)
        c["boosted"] = c["boosted"] or boosted

    errs = []
    for url, src, boosted in (("https://api.dexscreener.com/token-profiles/latest/v1", "DexScreener nya profiler", False),
                              ("https://api.dexscreener.com/token-boosts/latest/v1", "DexScreener boost (betald reklam)", True),
                              ("https://api.dexscreener.com/token-boosts/top/v1", "DexScreener boost (betald reklam)", True)):
        try:
            for t in fetch(url):
                add(t.get("chainId"), t.get("tokenAddress"), src, boosted)
        except Exception as e:  # noqa
            errs.append(str(e)[:120])
    for net, chain in GT2DS.items():
        for kind in ("trending_pools", "new_pools"):
            try:
                d = fetch(f"https://api.geckoterminal.com/api/v2/networks/{net}/{kind}?page=1")
                for p in d.get("data", []):
                    bt = (((p.get("relationships") or {}).get("base_token") or {}).get("data") or {}).get("id", "")
                    addr = bt.split("_", 1)[1] if "_" in bt else None
                    if (f((p.get("attributes") or {}).get("reserve_in_usd")) or 0) >= MIN_LIQ:
                        add(chain, addr, "GeckoTerminal " + ("trendar" if kind == "trending_pools" else "ny pool"))
            except Exception as e:  # noqa
                errs.append(str(e)[:120])
            time.sleep(2.1)   # GeckoTerminal: max ~30 anrop/min
    return cands, errs


def dex_pairs(cands):
    """Hämtar par-data (bästa paret per token) från DexScreener, 30 adresser per anrop."""
    by_chain = {}
    for (chain, addr) in cands:
        by_chain.setdefault(chain, []).append(addr)
    best = {}
    for chain, addrs in by_chain.items():
        for k in range(0, len(addrs), 30):
            chunk = addrs[k:k + 30]
            try:
                pairs = fetch(f"https://api.dexscreener.com/tokens/v1/{chain}/{','.join(chunk)}")
            except Exception as e:  # noqa
                log("  ✗ dexscreener tokens", e)
                continue
            for p in pairs or []:
                ba = ((p.get("baseToken") or {}).get("address") or "")
                key = (chain, ba if chain == "solana" else ba.lower())
                if key not in cands:
                    continue
                liq = f((p.get("liquidity") or {}).get("usd")) or 0
                if key not in best or liq > (f((best[key].get("liquidity") or {}).get("usd")) or 0):
                    best[key] = p
            time.sleep(0.5)
    return best


# ---------------- Säkerhetskontroller ----------------
def check_solana(mint):
    s = {"src": []}
    try:
        r = fetch(f"https://api.rugcheck.xyz/v1/tokens/{mint}/report", timeout=30)
        if not r.get("topHolders"):   # första rapporten för en ny token kan sakna ägarlistan – försök igen
            time.sleep(3)
            r = fetch(f"https://api.rugcheck.xyz/v1/tokens/{mint}/report", timeout=30)
        s["src"].append("RugCheck")
        s["mint_auth"] = bool(r.get("mintAuthority"))
        s["freeze_auth"] = bool(r.get("freezeAuthority"))
        s["rugged"] = bool(r.get("rugged"))
        s["holders"] = r.get("totalHolders")
        top = [h for h in (r.get("topHolders") or [])]
        # räkna bort kända pooler/lås (RugCheck märker inte alltid; marknadernas LP-konton tas bort)
        lp_accts = set()
        tot_usd = locked_usd = 0.0
        for m in r.get("markets") or []:
            for k in ("liquidityA", "liquidityB", "liquidityAAccount", "liquidityBAccount"):
                v = m.get(k)
                if isinstance(v, dict):
                    v = v.get("owner") or v.get("pubkey")
                if isinstance(v, str) and v:
                    lp_accts.add(v)
            lp = (m.get("lp") or {})
            tot_usd += (f(lp.get("quoteUSD")) or 0) + (f(lp.get("baseUSD")) or 0)
            locked_usd += f(lp.get("lpLockedUSD")) or 0
        known = set((r.get("knownAccounts") or {}).keys())
        real = [h for h in top if h.get("owner") not in known and h.get("address") not in lp_accts and h.get("owner") not in lp_accts]
        s["top10"] = min(100.0, sum(f(h.get("pct")) or 0 for h in real[:10])) if top else None
        s["insiders"] = bool(r.get("graphInsidersDetected"))
        s["lp_locked"] = min(100.0, locked_usd / tot_usd * 100) if tot_usd > 0 else None   # vägt efter pengar i poolerna
        s["danger"] = [x.get("name") for x in (r.get("risks") or []) if x.get("level") == "danger"][:4]
        s["warn"] = [x.get("name") for x in (r.get("risks") or []) if x.get("level") == "warn"][:4]
        tf = (r.get("transferFee") or {}).get("pct")
        s["sell_tax"] = f(tf)
    except Exception as e:  # noqa
        s["err_rc"] = str(e)[:100]
    time.sleep(1.0)
    return s


def check_evm(chain_id, addr):
    s = {"src": []}
    try:
        d = fetch(f"https://api.gopluslabs.io/api/v1/token_security/{chain_id}?contract_addresses={addr}", timeout=30)
        r = (d.get("result") or {}).get(addr.lower()) or {}
        if r:
            s["src"].append("GoPlus")
            one = lambda k: r.get(k) == "1"
            s["verified"] = r.get("is_open_source") == "1" if r.get("is_open_source") in ("0", "1") else None
            s["honeypot"] = one("is_honeypot") or one("cannot_sell_all") or one("cannot_buy")
            s["sell_tax"] = (f(r.get("sell_tax")) or 0) * 100 if r.get("sell_tax") not in (None, "") else None
            s["buy_tax"] = (f(r.get("buy_tax")) or 0) * 100 if r.get("buy_tax") not in (None, "") else None
            s["owner_evil"] = one("owner_change_balance") or one("hidden_owner") or one("can_take_back_ownership") or one("selfdestruct")
            s["mintable"] = one("is_mintable")
            s["proxy"] = one("is_proxy")
            s["pausable"] = one("transfer_pausable") or one("is_blacklisted") or one("slippage_modifiable") or one("personal_slippage_modifiable")
            s["same_creator_honeypot"] = one("honeypot_with_same_creator")
            s["holders"] = int(r["holder_count"]) if str(r.get("holder_count") or "").isdigit() else None
            hs = r.get("holders") or []
            real = [h for h in hs if h.get("is_locked") != 1 and h.get("is_contract") != 1 and (h.get("address") or "").lower() not in DEAD]
            s["top10"] = min(100.0, sum((f(h.get("percent")) or 0) for h in real[:10]) * 100) if hs else None
            lps = r.get("lp_holders") or []
            if lps:
                s["lp_locked"] = sum((f(h.get("percent")) or 0) for h in lps
                                     if h.get("is_locked") == 1 or (h.get("address") or "").lower() in DEAD) * 100
            s["in_cex"] = bool((r.get("is_in_cex") or {}).get("listed") == "1") if isinstance(r.get("is_in_cex"), dict) else None
    except Exception as e:  # noqa
        s["err_gp"] = str(e)[:100]
    time.sleep(1.0)
    if chain_id in (1, 56, 8453):
        try:
            h = fetch(f"https://api.honeypot.is/v2/IsHoneypot?address={addr}&chainID={chain_id}", timeout=30)
            s["src"].append("Honeypot.is")
            hr = h.get("honeypotResult") or {}
            if h.get("simulationSuccess"):
                s["sim_ok"] = True
                if hr.get("isHoneypot"):
                    s["honeypot"] = True
                st = (h.get("simulationResult") or {}).get("sellTax")
                if st is not None:
                    s["sell_tax"] = max(s.get("sell_tax") or 0, f(st) or 0)
            else:
                s["sim_ok"] = False
        except Exception as e:  # noqa
            s["err_hp"] = str(e)[:100]
        time.sleep(0.6)
    return s


def judge(item, s):
    """Bygger kontrollista och dom. ok=True klarar, False = fel, None = okänt (okänt ger aldrig grönt)."""
    checks, red, yellow = [], [], []

    def chk(ok, good, bad, unknown=None, severe=True):
        txt = good if ok else (bad if ok is False else (unknown or "Okänt: " + good[0].lower() + good[1:]))
        checks.append({"ok": ok, "txt": txt})
        if ok is False:
            (red if severe else yellow).append(txt)
        elif ok is None:
            yellow.append(txt)

    liq, age_h = item["liq"], item["age_h"]
    chk(liq >= 50_000, f"Likviditet {fmt_usd(liq)}", f"Liten likviditet {fmt_usd(liq)} (bör vara minst $50k)", severe=liq < 10_000)
    if liq > 20_000_000 and age_h < 7 * 24 and (item.get("vol24") or 0) < liq * 0.01:
        chk(False, "", "Orimligt hög likviditet för en så ny token med nästan ingen handel – troligen falsk siffra")
    if item.get("liq_drop"):
        chk(False, "", f"Likviditeten har rasat {item['liq_drop']:.0f} % sedan vi först såg den – möjlig rug pull")
    chk(age_h >= 6, f"Ålder {fmt_age(age_h)}", f"Bara {fmt_age(age_h)} gammal – extra riskabelt de första timmarna", severe=False)
    if (item.get("chg24") or 0) > 300:
        chk(False, "", f"Har stigit {item['chg24']:.0f} % på 24 h – stor risk att den rasar lika snabbt", severe=False)
    if item.get("boosted"):
        chk(False, "", "Betald reklam på DexScreener (boost) – säger inget om kvalitet", severe=False)
    if s.get("rugged"):
        chk(False, "", "RugCheck: markerad som rug pull")

    if item["chain"] == "solana":
        chk(None if "mint_auth" not in s else not s["mint_auth"], "Ingen kan skapa fler tokens (mint av)",
            "Skaparen kan skapa fler tokens (mint på)")
        chk(None if "freeze_auth" not in s else not s["freeze_auth"], "Ingen kan frysa din plånbok (freeze av)",
            "Skaparen kan frysa plånböcker (freeze på)")
        for d in s.get("danger") or []:
            chk(False, "", f"RugCheck fara: {d}")
        if s.get("warn"):
            chk(False, "", "RugCheck varning: " + ", ".join(s["warn"][:2]), severe=False)
        if s.get("insiders"):
            chk(False, "", "Insider-nätverk (samma ägare i många plånböcker)", severe=False)
    else:
        chk(s.get("verified"), "Kontraktet är verifierat (öppen källkod)", "Kontraktet är INTE verifierat – dold kod")
        chk(None if "honeypot" not in s else not s["honeypot"], "Går att sälja (ingen honeypot)",
            "HONEYPOT – går inte att sälja")
        if s.get("owner_evil"):
            chk(False, "", "Ägaren kan ändra saldon eller är dold")
        if s.get("pausable"):
            chk(False, "", "Ägaren kan pausa, svartlista eller ändra avgifter", severe=False)
        if s.get("mintable"):
            chk(False, "", "Fler tokens kan skapas (mintable)", severe=False)
        if s.get("proxy"):
            chk(False, "", "Kontraktet kan bytas ut (proxy)", severe=False)
        if s.get("same_creator_honeypot"):
            chk(False, "", "Skaparen har gjort honeypots förut")
    tax = s.get("sell_tax")
    if tax is None and item["chain"] != "solana":
        chk(None, "Säljskatt", "", "Säljskatt okänd")
    elif tax is not None:
        chk(tax <= 5, f"Säljskatt {tax:.1f} %", f"Hög säljskatt {tax:.1f} % (bör vara högst 5 %)", severe=tax > 10)
    t10 = s.get("top10")
    chk(None if t10 is None else t10 <= 25, f"Topp 10 ägare har {t10 or 0:.0f} %",
        f"Topp 10 ägare har {t10 or 0:.0f} % (bör vara under 25 %)", "Ägarfördelning okänd", severe=(t10 or 0) > 50)
    hold = s.get("holders")
    if hold is not None:
        chk(hold >= 300, f"{hold} ägare", f"Bara {hold} ägare (bör vara minst 300)", severe=hold < 50)
    lp = s.get("lp_locked")
    chk(None if lp is None else lp >= 90, f"Likviditet låst/bränd {lp or 0:.0f} %",
        f"Bara {lp or 0:.0f} % av likviditeten är låst (bör vara minst 90 %)", "Okänt om likviditeten är låst",
        severe=(lp or 0) < 50)
    if not s.get("src"):
        chk(None, "", "", "Säkerhetstjänsterna svarade inte – kolla själv")

    verdict = "rod" if red else ("gul" if yellow else "gron")
    return verdict, checks, (red + yellow)[:3]


def fmt_usd(v):
    v = v or 0
    return f"${v / 1e6:.1f}M" if v >= 1e6 else f"${v / 1e3:.0f}k"


def fmt_age(h):
    return f"{h:.0f} h" if h < 48 else f"{h / 24:.0f} dagar"


def buy_link(chain, addr):
    if chain == "solana":
        return {"ex": "Phantom / Jupiter", "url": f"https://jup.ag/swap/SOL-{addr}"}
    cid, native = CHAINS[chain][1], CHAINS[chain][3]
    return {"ex": "1inch", "url": f"https://1inch.com/swap?src={cid}:{native}&dst={cid}:{addr}"}


# ---------------- Huvudprogram ----------------
def main():
    try:
        old = json.load(open(PREV, encoding="utf-8"))
    except Exception:  # noqa
        old = {}
    data = {"app": "Lejon Krypto Radar", "updated": iso(), "every_min": 15, "status": {}}

    # 1) Officiella börsmeddelanden
    official = []
    for name, fn in (("Coinbase", official_coinbase), ("Kraken", official_kraken), ("Bybit EU", official_bybit_eu)):
        try:
            rows = fn()
            official += rows
            data["status"][name] = {"ok": True, "at": iso()}
        except Exception as e:  # noqa
            log(f"✗ {name}: {e}")
            data["status"][name] = {"ok": False, "error": str(e)[:140]}
            official += [o for o in old.get("official") or [] if o.get("ex") == name]
    first = (old.get("official_first") or {})
    for o in official:
        k = o["ex"] + ":" + o["sym"]
        first.setdefault(k, iso())
        o["first_seen"] = first[k]
    data["official_first"] = {k: v for k, v in first.items()
                              if datetime.fromisoformat(v) > NOW - timedelta(days=10)}
    official.sort(key=lambda o: (o["status"] != "kommer", o.get("start") or o["date"]), reverse=False)
    official.sort(key=lambda o: o["date"], reverse=True)
    data["official"] = official[:20]

    # 2) DEX-lanseringar
    cands, errs = dex_candidates()
    data["status"]["DEX-källor"] = {"ok": bool(cands), "at": iso(), "errors": errs[:3]} if cands else {"ok": False, "errors": errs[:3]}
    pairs = dex_pairs(cands)
    seen = old.get("seen") or {}
    prev_items = {f"{x['chain']}:{x['addr']}": x for x in old.get("dex") or []}
    items = []
    for (chain, addr), p in pairs.items():
        bt = p.get("baseToken") or {}
        if STABLE.match(bt.get("symbol") or ""):
            continue
        liq = f((p.get("liquidity") or {}).get("usd")) or 0
        vol = f((p.get("volume") or {}).get("h24")) or 0
        created = p.get("pairCreatedAt")
        if not created:
            continue
        age_h = (NOW.timestamp() * 1000 - created) / 3.6e6
        key = f"{chain}:{addr}"
        sk = seen.get(key) or {}
        max_liq = max(liq, sk.get("max_liq") or 0)
        seen[key] = {"t": sk.get("t") or iso(), "max_liq": max_liq, "last": iso()}
        if liq < MIN_LIQ and not (key in prev_items and max_liq >= MIN_LIQ):
            continue
        if vol < MIN_VOL or age_h > MAX_AGE_D * 24 or age_h < 0:
            continue
        tx = (p.get("txns") or {}).get("h24") or {}
        info = p.get("info") or {}
        item = {"chain": chain, "chain_name": CHAINS[chain][0], "addr": addr, "sym": bt.get("symbol"), "name": bt.get("name"),
                "img": info.get("imageUrl"), "url": p.get("url"), "dex": p.get("dexId"), "pair": p.get("pairAddress"),
                "created": iso(datetime.fromtimestamp(created / 1000, timezone.utc)), "age_h": round(age_h, 1),
                "liq": liq, "vol24": vol, "usd": f(p.get("priceUsd")), "chg1h": f((p.get("priceChange") or {}).get("h1")),
                "chg24": f((p.get("priceChange") or {}).get("h24")), "mcap": f(p.get("marketCap")), "fdv": f(p.get("fdv")),
                "buys24": tx.get("buys"), "sells24": tx.get("sells"), "boosted": cands[(chain, addr)]["boosted"],
                "sources": sorted(cands[(chain, addr)]["src"]), "first_seen": seen[key]["t"],
                "has_site": bool(info.get("websites")), "has_socials": bool(info.get("socials"))}
        if max_liq > 0 and liq < 0.4 * max_liq:
            item["liq_drop"] = (1 - liq / max_liq) * 100
        items.append(item)
    # stoppa döda/rasade tokens som vi visat förut men som inte längre finns i källorna
    items.sort(key=lambda x: x["vol24"], reverse=True)
    items = items[:MAX_CHECK]

    checked = 0
    for it in items:
        key = f"{it['chain']}:{it['addr']}"
        prev = prev_items.get(key) or {}
        s = prev.get("_s") if prev.get("_s_at") and \
            datetime.fromisoformat(prev["_s_at"]) > NOW - timedelta(minutes=CACHE_MIN) else None
        if s is None:
            s = check_solana(it["addr"]) if it["chain"] == "solana" else check_evm(CHAINS[it["chain"]][1], it["addr"])
            it["_s_at"] = iso()
            checked += 1
        else:
            it["_s_at"] = prev["_s_at"]
        it["_s"] = s
        it["verdict"], it["checks"], it["why"] = judge(it, s)
        it["safety_src"] = s.get("src") or []
        it["buy"] = buy_link(it["chain"], it["addr"]) if it["verdict"] != "rod" else None
        it["check_links"] = ([{"ex": "RugCheck", "url": f"https://rugcheck.xyz/tokens/{it['addr']}"}] if it["chain"] == "solana" else
                             [{"ex": "GoPlus", "url": f"https://gopluslabs.io/token-security/{CHAINS[it['chain']][1]}/{it['addr']}"},
                              {"ex": "Honeypot.is", "url": f"https://honeypot.is/?address={it['addr']}"}])
    order = {"gron": 0, "gul": 1, "rod": 2}
    items.sort(key=lambda x: (order[x["verdict"]], -x["vol24"]))
    data["dex"] = items
    data["counts"] = {k: sum(1 for x in items if x["verdict"] == k) for k in order}
    data["status"]["Säkerhetskoll"] = {"ok": True, "at": iso(), "new_checks": checked}
    data["seen"] = {k: v for k, v in seen.items() if datetime.fromisoformat(v["last"]) > NOW - timedelta(days=7)}

    if not data["official"] and not data["dex"] and (old.get("official") or old.get("dex")):
        log("Allt tomt – behåller förra radar.json")
        return 1
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, OUT)
    log(f"Klart {data['updated']}: {len(data['official'])} officiella, {len(items)} DEX "
        f"({data['counts']}), {checked} nya säkerhetskontroller")
    return 0


if __name__ == "__main__":
    sys.exit(main())
