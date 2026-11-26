#!/usr/bin/env python3
"""Lejon Krypto – hämtar riktig, publik live-data och skriver data.json. Inga API-nycklar.

Källor (alla publika):
  * CoinGecko        – kurser, börsvärde, volym, 24h/7d, ATH, trendande coins
  * Alternative.me   – Fear & Greed Index
  * DefiLlama        – protokoll med riktiga avgifter/intäkter + TVL
  * Coinbase         – nya listningar (Advanced Trade: new_at, pris, volym)
  * Kraken           – listningsblogg (RSS) + Kraken-ticker för pris
  * Bybit EU         – officiella listningsmeddelanden + Bybit EU-ticker
  * open.er-api.com  – valutakurs USD/SEK (+EUR)

Om en källa är nere/rate-limitar behålls senaste fungerande sektion från förra data.json,
med sin egen ärliga tidsstämpel. Skriptet kraschar aldrig på en enskild källa.
Inget hittas på: varje coin, listning, pris och volym kommer direkt från källorna ovan.
"""
import json, os, re, sys, time, traceback, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
import buy_links
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Stockholm")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "data.json")
UA = {"User-Agent": "Mozilla/5.0 (LejonKrypto data updater; +https://hevjaza.github.io/lejon-krypto/)",
      "Accept": "application/json, application/rss+xml, */*"}
CG = "https://api.coingecko.com/api/v3"

# Bevakningslistan (research 26 nov 2026). Texterna är våra egna förklaringar – siffrorna hämtas live.
WATCH = [
    {"id": "bitcoin", "sym": "BTC", "name": "Bitcoin", "tier": "bas",
     "why": "Den största och mest etablerade – \"digitalt guld\" som stora fonder och ETF:er köper.",
     "risk": "Lägst risk i krypto, men kan ändå falla 50–75 % i en björnmarknad."},
    {"id": "ethereum", "sym": "ETH", "name": "Ethereum", "tier": "bas",
     "why": "Största nätverket för appar, stablecoins och banker som bygger på blockkedja.",
     "risk": "Mer uppsida än BTC när marknaden vänder – men faller också hårdare."},
    {"id": "solana", "sym": "SOL", "name": "Solana", "tier": "tillvaxt",
     "why": "Snabbt och billigt nätverk med många användare, riktiga intäkter och ETF:er.",
     "risk": "Stora svängningar – långt under toppen och har haft driftstopp förr."},
    {"id": "chainlink", "sym": "LINK", "name": "Chainlink", "tier": "tillvaxt",
     "why": "Infrastruktur som banker och finansbolag (t.ex. Swift, DTCC) faktiskt använder.",
     "risk": "Bra teknik betyder inte alltid att token-priset stiger lika mycket."},
    {"id": "hyperliquid", "sym": "HYPE", "name": "Hyperliquid", "tier": "tillvaxt",
     "why": "Riktig handelsplattform med mycket stora intäkter som används till återköp av token.",
     "risk": "Redan stor, och nya tokens låses upp varje månad under 2027 – kan pressa priset.",
     "note": "🔓 Månatliga token-upplåsningar under 2027 – köp hellre i små steg."},
    {"id": "bittensor", "sym": "TAO", "name": "Bittensor", "tier": "tillvaxt",
     "why": "Störst inom decentraliserad AI – ett nätverk där AI-modeller tävlar och belönas.",
     "risk": "Spännande men svårt att värdera, och kursen är mycket skakig."},
    {"id": "jupiter-exchange-solana", "sym": "JUP", "name": "Jupiter", "tier": "liten",
     "why": "Solanas största handelsplattform med riktiga intäkter och återköp av egna tokens.",
     "risk": "Mindre coin – kan röra sig hårt åt båda hållen. Upplåsningar pausade just nu."},
    {"id": "pendle", "sym": "PENDLE", "name": "Pendle", "tier": "liten",
     "why": "Litet börsvärde jämfört med pengarna i protokollet, med återköp från avgifter.",
     "risk": "Hög risk – beroende av att DeFi-räntor och aktivitet håller i sig."},
    {"id": "ondo-finance", "sym": "ONDO", "name": "Ondo", "tier": "vanta",
     "why": "Ledande inom tokeniserade värdepapper (t.ex. amerikanska statsobligationer på kedjan).",
     "risk": "Stor upplåsning av nya tokens 17 januari 2027 – kan pressa priset kraftigt.",
     "note": "⏳ Vänta / se upp: stor token-upplåsning 17 jan 2027."},
]
MAJORS = ["bitcoin", "ethereum", "solana"]
COIN_PLAT = {}   # CoinGecko-id -> {blockkedja: kontraktsadress}
DEFI_TOP = []    # protokoll med störst intäkter (för Toppval)
TOPPVAL_STATIC = ["bitcoin", "ethereum", "solana", "chainlink", "jupiter-exchange-solana"]
HIDE = re.compile(r"uniswap", re.I)  # Hevar vill inte se Uniswap i appen (1inch används i stället)
MEME_WORDS = re.compile(r"meme|pepe|doge|inu|shib|bonk|wif|trump|pengu|cat|frog", re.I)
STABLE_HINT = re.compile(r"(USD|EUR|CHF|GBP|JPY|SGD|AUD|CAD)", re.I)


def now():
    return datetime.now(TZ)


def iso(dt=None):
    return (dt or now()).astimezone(TZ).isoformat(timespec="seconds")


def log(*a):
    print(*a, file=sys.stderr)


def fetch(url, tries=3, raw=False, timeout=40):
    err = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                b = r.read()
                return b.decode("utf-8", "replace") if raw else json.loads(b.decode("utf-8"))
        except urllib.error.HTTPError as e:
            err = e
            wait = 20 * (i + 1) if e.code == 429 else 2 * (i + 1)
            log(f"  HTTP {e.code} {url[:90]} – väntar {wait}s")
            time.sleep(wait)
        except Exception as e:  # noqa
            err = e
            time.sleep(2 * (i + 1))
    raise RuntimeError(f"{url[:120]}: {err}")


def fnum(x):
    try:
        if x is None or x == "":
            return None
        return float(x)
    except (TypeError, ValueError):
        return None


def cg_markets(ids):
    """CoinGecko /coins/markets för en lista id:n (i block om 200). Returnerar {id: dict}."""
    out = {}
    ids = [i for i in dict.fromkeys(ids) if i]
    for k in range(0, len(ids), 200):
        chunk = ids[k:k + 200]
        q = urllib.parse.urlencode({"vs_currency": "usd", "ids": ",".join(chunk), "per_page": 250,
                                    "price_change_percentage": "24h,7d", "sparkline": "false"})
        for c in fetch(f"{CG}/coins/markets?{q}"):
            out[c["id"]] = {
                "id": c["id"], "sym": (c.get("symbol") or "").upper(), "name": c.get("name"),
                "img": c.get("image"), "usd": fnum(c.get("current_price")),
                "chg24": fnum(c.get("price_change_percentage_24h_in_currency") or c.get("price_change_percentage_24h")),
                "chg7d": fnum(c.get("price_change_percentage_7d_in_currency")),
                "mcap": fnum(c.get("market_cap")), "rank": c.get("market_cap_rank"),
                "vol": fnum(c.get("total_volume")), "ath": fnum(c.get("ath")),
                "ath_chg": fnum(c.get("ath_change_percentage")), "ath_date": (c.get("ath_date") or "")[:10],
            }
        time.sleep(2.5)
    return out


def risk_of(mcap):
    if not mcap:
        return "tidig"
    if mcap >= 1e9:
        return "stor"
    if mcap >= 1e8:
        return "mellan"
    return "tidig"


# ---------------- Källor ----------------
def get_fx():
    d = fetch("https://open.er-api.com/v6/latest/USD")
    r = d["rates"]
    return {"usd_sek": r["SEK"], "usd_eur": r["EUR"], "source": "open.er-api.com",
            "source_time": d.get("time_last_update_utc"), "at": iso()}


def get_fng():
    d = fetch("https://api.alternative.me/fng/?limit=8")["data"]
    sv = {"Extreme Fear": "Extrem rädsla", "Fear": "Rädsla", "Neutral": "Neutralt",
          "Greed": "Girighet", "Extreme Greed": "Extrem girighet"}
    t = lambda x: {"value": int(x["value"]), "label": sv.get(x["value_classification"], x["value_classification"]),
                   "date": datetime.fromtimestamp(int(x["timestamp"]), timezone.utc).astimezone(TZ).strftime("%Y-%m-%d")}
    return {"now": t(d[0]), "yesterday": t(d[1]) if len(d) > 1 else None,
            "week_ago": t(d[7]) if len(d) > 7 else None, "source": "alternative.me", "at": iso()}


def coinbase_listings(days=150, limit=8):
    d = fetch("https://api.coinbase.com/api/v3/brokerage/market/products?product_type=SPOT")
    seen, out = set(), []
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    prods = [p for p in d.get("products", []) if p.get("new_at") and p.get("quote_currency_id") in ("USD", "USDC")]
    prods.sort(key=lambda p: p["new_at"], reverse=True)
    for p in prods:
        b = p.get("base_currency_id") or p.get("base_display_symbol")
        if not b or b in seen:
            continue
        dt = datetime.fromisoformat(p["new_at"].replace("Z", "+00:00"))
        if dt < cutoff:
            break
        if p.get("trading_disabled") or p.get("is_disabled") or STABLE_HINT.fullmatch(b or ""):
            continue
        seen.add(b)
        out.append({"ex": "Coinbase", "sym": b, "name": p.get("base_name") or b, "date": iso(dt),
                    "url": f"https://www.coinbase.com/advanced-trade/spot/{p['product_id']}",
                    "ex_usd": fnum(p.get("price")), "ex_chg24": fnum(p.get("price_percentage_change_24h")),
                    "ex_vol_usd": fnum(p.get("approximate_quote_24h_volume")), "status": "listad"})
        if len(out) >= limit:
            break
    return out


def kraken_price(sym, fx):
    for quote, mult in (("USD", 1.0), ("USDT", 1.0), ("EUR", 1 / fx["usd_eur"] if fx else None)):
        if mult is None:
            continue
        try:
            d = fetch(f"https://api.kraken.com/0/public/Ticker?pair={sym}{quote}", tries=1)
            if d.get("error") or not d.get("result"):
                continue
            t = list(d["result"].values())[0]
            last, opn, vol = float(t["c"][0]), float(t["o"]), float(t["v"][1])
            return {"ex_usd": last * mult, "ex_chg24": (last / opn - 1) * 100 if opn else None,
                    "ex_vol_usd": vol * last * mult}
        except Exception:  # noqa
            continue
    return {}


def kraken_listings(fx, limit=8):
    x = fetch("https://blog.kraken.com/category/product/asset-listings/feed", raw=True)
    root = ET.fromstring(x)
    out = []
    for it in root.iter("item"):
        title = (it.findtext("title") or "").strip()
        m = re.match(r"^\$?([A-Z0-9]{2,12}) is available for trading", title)
        if not m:
            continue
        sym = m.group(1)
        if STABLE_HINT.search(sym) and len(sym) <= 6 and sym not in ("USUAL",):
            continue  # stablecoins (EURCV, ZCHF, ...) – inte intressanta som investering
        dt = parsedate_to_datetime(it.findtext("pubDate"))
        e = {"ex": "Kraken", "sym": sym, "name": sym, "date": iso(dt), "url": it.findtext("link"), "status": "listad"}
        e.update(kraken_price(sym, fx))
        out.append(e)
        if len(out) >= limit:
            break
    return out


def bybit_eu_listings(limit=8, days=200):
    d = fetch("https://api.bybit.eu/v5/announcements/index?locale=en-EU&type=new_crypto&limit=30")
    out, seen = [], set()
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    for a in d["result"]["list"]:
        title = a.get("title", "")
        if "Delisting" in " ".join(a.get("tags", [])) or not re.match(r"New Listing", title, re.I):
            continue
        m = re.search(r"\$([A-Z0-9]{2,12})", title)
        if not m:
            continue
        sym = m.group(1)
        if sym in seen:
            continue
        seen.add(sym)
        nm = re.match(r"New Listing:\s*(.+?)\s*\(\$", title)
        pub = datetime.fromtimestamp(a["publishTime"] / 1000, timezone.utc)
        start = datetime.fromtimestamp(a.get("startDateTimestamp", a["publishTime"]) / 1000, timezone.utc)
        if pub < cutoff:
            continue
        e = {"ex": "Bybit EU", "sym": sym, "name": nm.group(1) if nm else sym, "date": iso(pub),
             "url": a.get("url"), "status": "kommer" if start > datetime.now(timezone.utc) else "listad",
             "start": iso(start)}
        try:
            t = fetch(f"https://api.bybit.eu/v5/market/tickers?category=spot&symbol={sym}USDT", tries=1)
            tl = (t.get("result") or {}).get("list") or []
            if tl:
                t = tl[0]
                e.update({"ex_usd": fnum(t.get("lastPrice")),
                          "ex_chg24": (fnum(t.get("price24hPcnt")) or 0) * 100,
                          "ex_vol_usd": fnum(t.get("turnover24h"))})
        except Exception:  # noqa
            pass
        out.append(e)
        if len(out) >= limit:
            break
    return out


def match_coingecko(entries, coin_list):
    """Kopplar listningar till CoinGecko-id. Kräver att CoinGecko-priset stämmer med börsens pris (±25 %)
    – annars länkas bara en CoinGecko-sökning, så vi aldrig visar fel coin."""
    by_sym = {}
    for c in coin_list:
        by_sym.setdefault(c["symbol"].upper(), []).append(c)
    cand = {}
    for e in entries:
        cs = by_sym.get(e["sym"].upper(), [])
        named = [c for c in cs if c["name"].lower() == (e.get("name") or "").lower()]
        cand[e["sym"]] = [c["id"] for c in (named or cs)][:12]
    ids = [i for v in cand.values() for i in v]
    mk = cg_markets(ids) if ids else {}
    for e in entries:
        best = None
        for cid in cand.get(e["sym"], []):
            m = mk.get(cid)
            if not m or not m.get("usd"):
                continue
            if e.get("ex_usd"):
                ratio = m["usd"] / e["ex_usd"] if e["ex_usd"] else 0
                if not (0.75 <= ratio <= 1.33):
                    continue
            if best is None or (m.get("mcap") or 0) > (best.get("mcap") or 0):
                best = m
        if best and (e.get("ex_usd") or best.get("mcap")):
            e.update({"cg": best["id"], "name": best["name"] if e["name"] == e["sym"] else e["name"],
                      "img": best["img"], "usd": best["usd"], "chg24": best["chg24"], "mcap": best["mcap"],
                      "vol": best["vol"], "rank": best["rank"]})
        else:
            e.update({"cg": None, "usd": e.get("ex_usd"), "chg24": e.get("ex_chg24"), "mcap": None,
                      "vol": e.get("ex_vol_usd")})
        e["risk"] = risk_of(e.get("mcap"))
    return entries


def get_trending():
    d = fetch(f"{CG}/search/trending")
    return [c["item"]["id"] for c in d.get("coins", [])][:12]


def get_defi(limit=8):
    rev = fetch("https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyRevenue")["protocols"]
    fees = fetch("https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true")["protocols"]
    lite = fetch("https://api.llama.fi/lite/protocols2?b=2")
    fee_by = {}
    for f in fees:
        key = f.get("parentProtocol") or f.get("defillamaId")
        fee_by[key] = fee_by.get(key, 0) + (f.get("total24h") or 0)
    agg = {}
    for r in rev:
        if str(r.get("defillamaId", "")).startswith("chain#") or r.get("category") in ("Chain", "CEX", "Stablecoin Issuer"):
            continue
        key = r.get("parentProtocol") or r.get("defillamaId")
        a = agg.setdefault(key, {"r30": 0, "p30": 0, "r24": 0, "name": r.get("name"), "slug": r.get("slug"),
                                 "cat": r.get("category"), "chains": set()})
        a["r30"] += r.get("total30d") or 0
        a["p30"] += r.get("total60dto30d") or 0
        a["r24"] += r.get("total24h") or 0
        a["chains"].update(r.get("chains") or [])
    tvl, meta = {}, {}
    for p in lite["protocols"]:
        for key in (p.get("defillamaId"), p.get("parentProtocol")):
            if key:
                t = tvl.setdefault(key, [0, 0])
                t[0] += p.get("tvl") or 0
                t[1] += p.get("tvlPrevWeek") or 0
        if p.get("defillamaId"):
            meta[p["defillamaId"]] = {"gecko": p.get("geckoId"), "sym": p.get("symbol"), "url": p.get("url"),
                                      "logo": p.get("logo"), "name": p.get("name")}
    for pp in lite.get("parentProtocols", []):
        meta[pp["id"]] = {"gecko": pp.get("gecko_id"), "sym": pp.get("symbol"), "url": pp.get("url"),
                          "logo": pp.get("logo"), "name": pp.get("name")}
    rows = []
    for key, a in agg.items():
        m = meta.get(key, {})
        if a["r30"] < 1.5e6 or a["p30"] < 3e5 or not m.get("gecko"):
            continue  # bara protokoll med riktiga intäkter OCH en handlad token
        t = tvl.get(key, [0, 0])
        slug = key.split("#", 1)[1] if str(key).startswith("parent#") else a["slug"]
        rows.append({"key": key, "name": m.get("name") or a["name"], "slug": slug, "cat": a["cat"],
                     "chains": sorted(a["chains"])[:4], "gecko": m["gecko"], "logo": m.get("logo"),
                     "rev30": a["r30"], "rev_growth": (a["r30"] / a["p30"] - 1) * 100, "rev24": a["r24"],
                     "fees24": fee_by.get(key), "tvl": t[0] or None,
                     "tvl_chg7d": ((t[0] / t[1] - 1) * 100) if t[1] else None})
    by_rev = sorted(rows, key=lambda r: r["rev30"], reverse=True)[:12]
    rows.sort(key=lambda r: r["rev_growth"], reverse=True)
    rows = rows[:limit]
    mk = cg_markets([r["gecko"] for r in rows] + [r["gecko"] for r in by_rev])
    DEFI_TOP[:] = []
    for r in by_rev:
        c = mk.get(r["gecko"], {})
        if c:
            DEFI_TOP.append({**r, "sym": c.get("sym"), "usd": c.get("usd"), "chg24": c.get("chg24"), "mcap": c.get("mcap"),
                             "vol": c.get("vol"), "img": c.get("img") or r.get("logo"), "cg": r["gecko"], "risk": risk_of(c.get("mcap"))})
    for r in rows:
        c = mk.get(r["gecko"], {})
        r.update({"sym": c.get("sym") or "", "usd": c.get("usd"), "chg24": c.get("chg24"), "mcap": c.get("mcap"),
                  "vol": c.get("vol"), "img": c.get("img") or r.get("logo"), "cg": r["gecko"] if c else None,
                  "risk": risk_of(c.get("mcap"))})
    return rows


# ---------------- Huvudprogram ----------------
def main():
    try:
        old = json.load(open(OUT, encoding="utf-8"))
    except Exception:  # noqa
        old = {}
    data = {"app": "Lejon Krypto", "updated": iso(), "status": {}}

    def section(name, fn, *a):
        try:
            v = fn(*a)
            if v in (None, [], {}):
                raise RuntimeError("tomt svar")
            data[name] = v
            data["status"][name] = {"ok": True, "at": iso()}
            log(f"✓ {name}")
        except Exception as e:  # noqa
            log(f"✗ {name}: {e}")
            traceback.print_exc(limit=1, file=sys.stderr)
            if old.get(name):
                data[name] = old[name]
                prev = (old.get("status") or {}).get(name, {})
                data["status"][name] = {"ok": False, "at": prev.get("at") or old.get("updated"),
                                        "error": str(e)[:160], "kept": True}
            else:
                data[name] = None
                data["status"][name] = {"ok": False, "at": None, "error": str(e)[:160]}

    section("fx", get_fx)
    fx = data.get("fx")
    section("fng", get_fng)

    def watch():
        mk = cg_markets([w["id"] for w in WATCH])
        rows = []
        for w in WATCH:
            m = mk.get(w["id"])
            if not m:
                raise RuntimeError(f"saknar {w['id']}")
            rows.append({**w, **{k: v for k, v in m.items() if k not in ("name", "sym")}})
        return rows
    section("watch", watch)

    def listings():
        coin_list = fetch(f"{CG}/coins/list?include_platform=true")
        COIN_PLAT.update({c["id"]: c.get("platforms") or {} for c in coin_list})
        time.sleep(2)
        out = []
        for name, fn, args in (("Coinbase", coinbase_listings, ()), ("Kraken", kraken_listings, (fx,)),
                               ("Bybit EU", bybit_eu_listings, ())):
            try:
                out += fn(*args)
            except Exception as e:  # noqa
                log(f"  ✗ {name}: {e}")
                for m in (old.get("listings") or []):  # behåll senaste kända listningar från just den börsen
                    for x in m.get("exs", []):
                        if x.get("ex") == name:
                            out.append({"ex": name, "sym": m["sym"], "name": m.get("name") or m["sym"], "date": x["date"],
                                        "url": x["url"], "status": x.get("status", "listad"), "ex_usd": m.get("usd"),
                                        "ex_chg24": m.get("chg24"), "ex_vol_usd": m.get("vol")})
        match_coingecko(out, coin_list)
        # Slå ihop samma coin från flera börser till ett kort (med alla börser som källa)
        merged = {}
        for e in sorted(out, key=lambda e: e["date"], reverse=True):
            key = e.get("cg") or e["sym"].upper()
            src = {"ex": e["ex"], "date": e["date"], "url": e["url"], "status": e.get("status", "listad")}
            if key in merged:
                m = merged[key]
                m["exs"].append(src)
                if not m.get("cg") and e.get("cg"):
                    m.update({k: e.get(k) for k in ("cg", "img", "usd", "chg24", "mcap", "vol", "rank", "risk", "name")})
                continue
            merged[key] = {k: e.get(k) for k in ("sym", "name", "cg", "img", "usd", "chg24", "mcap", "vol", "rank", "risk")}
            merged[key].update({"date": e["date"], "exs": [src]})
        # samma symbol utan CoinGecko-träff: låna data från kortet med verifierad träff
        bysym = {m["sym"].upper(): m for m in merged.values() if m.get("cg")}
        rows = []
        for key, m in merged.items():
            if not m.get("cg") and m["sym"].upper() in bysym and bysym[m["sym"].upper()] is not m:
                bysym[m["sym"].upper()]["exs"] += m["exs"]
                continue
            rows.append(m)
        for m in rows:
            m["exs"].sort(key=lambda x: x["date"])
            if not m.get("mcap"):
                m["mcap"] = None
            m["risk"] = risk_of(m.get("mcap"))
        rows.sort(key=lambda e: e["date"], reverse=True)
        return rows
    section("listings", listings)

    def trending():
        ids = get_trending()
        mk = cg_markets(ids)
        rows = []
        for i, cid in enumerate(ids):
            m = mk.get(cid)
            if m:
                rows.append({**m, "pos": i + 1, "risk": risk_of(m.get("mcap")), "cg": cid})
        return rows
    section("trending", trending)
    section("defi", get_defi)

    # 🔥 Nytt & hett: 2 senaste riktiga börslistningar + 2 hetaste trendande med verklig volym
    hot = []
    for e in [e for e in (data.get("listings") or []) if e.get("cg") and e.get("mcap") and (e.get("vol") or 0) >= 1e6][:2]:
        hot.append({"kind": "listing", "ref": e})
    for t in [t for t in (data.get("trending") or []) if (t.get("vol") or 0) >= 5e6][:2]:
        hot.append({"kind": "trending", "ref": t})
    data["hot"] = hot

    # ⭐ Toppval – dynamiska seriösa val (strikta filter, aldrig memecoins)
    def toppval():
        cands = []
        for r in [r for r in (DEFI_TOP or (old.get("toppval") or {}).get("_defi_pool", [])) if not HIDE.search(str(r.get("gecko")) + str(r.get("name")))]:
            if r["rev30"] >= 1.5e6 and (r.get("mcap") or 0) >= 1e8 and (r.get("vol") or 0) >= 1e6 and r["cg"] not in TOPPVAL_STATIC:
                cands.append({**r, "why_kind": "intakter", "score": r["rev30"]})
        for e in data.get("listings") or []:
            if e.get("cg") and (e.get("mcap") or 0) >= 1e8 and (e.get("vol") or 0) >= 2e6 and e["cg"] not in TOPPVAL_STATIC \
                    and not MEME_WORDS.search(e.get("name", "") + " " + e.get("sym", "")):
                cands.append({**e, "why_kind": "listning", "score": e["mcap"]})
        # kolla CoinGecko-kategorier: släng memecoins
        ok = []
        for c in sorted([c for c in cands if c["why_kind"] == "intakter"], key=lambda c: -c["score"])[:4] + \
                 sorted([c for c in cands if c["why_kind"] == "listning"], key=lambda c: -c["score"])[:2]:
            try:
                info = fetch(f"{CG}/coins/{c['cg']}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false", tries=2)
                cats = " ".join(info.get("categories") or [])
                if re.search(r"meme|launchpad|gambling|fan token", cats, re.I):
                    continue
                c["cats"] = [x for x in (info.get("categories") or []) if x][:3]
            except Exception:  # noqa
                continue
            ok.append(c)
            time.sleep(2.5)
        rev = [c for c in ok if c["why_kind"] == "intakter"][:2]
        lst = [c for c in ok if c["why_kind"] == "listning"][:1]
        picks = (rev + lst) if lst else [c for c in ok if c["why_kind"] == "intakter"][:3]
        for c in picks:
            c.pop("score", None)
        return {"dynamic": picks, "static": TOPPVAL_STATIC, "_defi_pool": DEFI_TOP[:8]}
    section("toppval", toppval)

    # 🛒 Var köper man? – verifierade köplänkar + Web3-väg för varje coin som visas
    def buy():
        if not COIN_PLAT:
            COIN_PLAT.update({c["id"]: c.get("platforms") or {} for c in fetch(f"{CG}/coins/list?include_platform=true")})
        coins = {}
        def add(c):
            key = c.get("cg") or c.get("id") or ("sym:" + (c.get("sym") or "").upper())
            if key and key not in coins:
                coins[key] = {"id": c.get("cg") or c.get("id"), "sym": c.get("sym"), "name": c.get("name"),
                              "usd": c.get("usd"), "rank": c.get("rank")}
        for sec in ("watch", "listings", "trending", "defi"):
            for c in data.get(sec) or []:
                add(c)
        for c in (data.get("toppval") or {}).get("dynamic", []):
            add(c)
        out, cache = buy_links.build(coins, COIN_PLAT, data.get("fx"), old.get("url_cache"))
        data["url_cache"] = cache
        # unmatchade listningar: lita på börsen de listades på
        for e in data.get("listings") or []:
            if not e.get("cg"):
                b = out.get("sym:" + e["sym"].upper()) or {"chains": [], "cex": [], "web3": []}
                have = {x["ex"] for x in b["cex"]}
                for x in e.get("exs", []):
                    if x["ex"] not in have:
                        b["cex"].append({"ex": x["ex"], "url": x["url"]})
                out["sym:" + e["sym"].upper()] = b
        return out
    section("buy", buy)
    if "url_cache" not in data and old.get("url_cache"):
        data["url_cache"] = old["url_cache"]

    # dölj Uniswap överallt (protokoll, token och köpväg)
    def hidden(x):
        return isinstance(x, dict) and bool(HIDE.search(" ".join(str(x.get(k) or "") for k in ("id", "cg", "gecko", "name", "slug", "key", "logo", "img", "url"))))
    for k in ("watch", "listings", "trending", "defi"):
        if isinstance(data.get(k), list):
            data[k] = [x for x in data[k] if not hidden(x)]
    tp = data.get("toppval") or {}
    for k in ("dynamic", "_defi_pool"):
        if isinstance(tp.get(k), list):
            tp[k] = [x for x in tp[k] if not hidden(x)]
    data["hot"] = [h for h in data.get("hot") or [] if not hidden(h.get("ref"))]
    if isinstance(data.get("buy"), dict):
        data["buy"] = {k: v for k, v in data["buy"].items() if not HIDE.search(k)}
    if isinstance(data.get("url_cache"), dict):
        data["url_cache"] = {k: v for k, v in data["url_cache"].items() if not HIDE.search(k)}

    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1, default=list)
    os.replace(tmp, OUT)
    ok = sum(1 for s in data["status"].values() if s.get("ok"))
    log(f"Klart {data['updated']}: {ok}/{len(data['status'])} källor ok")


if __name__ == "__main__":
    main()
