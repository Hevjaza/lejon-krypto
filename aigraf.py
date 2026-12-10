#!/usr/bin/env python3
"""Lejon Krypto – AI-Graf: deterministisk Smart Money Concepts-analys av guldpriset (körs var 15:e minut).

Ingen betald AI och inga API-nycklar. Data: Binance publika klines för PAXG/USDT (guldbackad token, handlas 24/7),
reserv: Kraken PAXG/USD. Priset kan avvika lite från en mäklares XAUUSD.

Per tidsram (5m, 15m, 1h) hittas:
  * swing-toppar/bottnar (fraktal, K ljus på varje sida)
  * marknadsstruktur: BOS (brott i trendens riktning) och MSS (brott mot trenden = skifte)
  * FVG (3-ljus-obalans) som ännu inte fyllts helt
  * likviditet: buyside (orörda toppar/lika toppar ovanför) och sellside (orörda bottnar/lika bottnar nedanför)
  * EN handelsidé: riktning från senaste strukturbrott, entry i FVG eller vid priset, SL bortom struktur,
    TP vid nästa likviditet, R:R minst 1,5. Annars "Ingen tydlig setup just nu".
Skriver AIGRAF_OUT (standard aigraf.json). Endast analys – inga order, ingen mäklarkoppling.
"""
import json, os, sys, time, urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Stockholm")
TFS = {"4h": 14400, "1h": 3600, "15m": 900, "5m": 300}   # 4h används bara som högre tidsram (likviditetsmål)
HTF = {"1h": "4h", "15m": "1h", "5m": "15m"}
LIMIT = 400
K = 3             # fraktal-bredd
MIN_RR = 1.5
UA = {"User-Agent": "lejon-krypto-aigraf/1.0"}


def jget(url, tries=3):
    last = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2 * (i + 1))
    raise last


def candles_binance(tf):
    for host in ("https://data-api.binance.vision", "https://api.binance.com"):
        try:
            raw = jget(f"{host}/api/v3/klines?symbol=PAXGUSDT&interval={tf}&limit={LIMIT}")
            c = [{"t": int(k[0]) // 1000, "o": float(k[1]), "h": float(k[2]), "l": float(k[3]), "c": float(k[4])} for k in raw]
            if len(c) > 50:
                return c, "Binance PAXG/USDT"
        except Exception as e:  # noqa: BLE001
            print(f"[{tf}] {host} misslyckades: {e}", file=sys.stderr)
    return None, None


def candles_kraken(tf):
    iv = {"5m": 5, "15m": 15, "1h": 60, "4h": 240}[tf]
    d = jget(f"https://api.kraken.com/0/public/OHLC?pair=PAXGUSD&interval={iv}")
    rows = next(v for k, v in d["result"].items() if k != "last")
    c = [{"t": int(r[0]), "o": float(r[1]), "h": float(r[2]), "l": float(r[3]), "c": float(r[4])} for r in rows][-LIMIT:]
    return c, "Kraken PAXG/USD"


def atr(c, n=14):
    trs = [max(c[i]["h"] - c[i]["l"], abs(c[i]["h"] - c[i - 1]["c"]), abs(c[i]["l"] - c[i - 1]["c"])) for i in range(1, len(c))]
    tail = trs[-n * 5:]
    return sum(tail) / len(tail)


def swings(c, k=K):
    hi, lo = [], []
    for i in range(k, len(c) - k):
        w = c[i - k:i + k + 1]
        if c[i]["h"] == max(x["h"] for x in w) and all(c[i]["h"] > c[j]["h"] for j in range(i - k, i)):
            hi.append(i)
        if c[i]["l"] == min(x["l"] for x in w) and all(c[i]["l"] < c[j]["l"] for j in range(i - k, i)):
            lo.append(i)
    return hi, lo


def structure(c, hi, lo):
    """Gå igenom ljusen; en swing räknas först när den bekräftats (K ljus senare)."""
    ev, trend = [], 0
    last_h = last_l = None
    hi_q, lo_q = list(hi), list(lo)
    for i in range(len(c)):
        while hi_q and hi_q[0] + K <= i:
            last_h = hi_q.pop(0)
        while lo_q and lo_q[0] + K <= i:
            last_l = lo_q.pop(0)
        if last_h is not None and c[i]["c"] > c[last_h]["h"]:
            ev.append({"type": "MSS" if trend == -1 else "BOS", "dir": "up", "i": i, "from": last_h, "price": c[last_h]["h"]})
            trend, last_h = 1, None
        elif last_l is not None and c[i]["c"] < c[last_l]["l"]:
            ev.append({"type": "MSS" if trend == 1 else "BOS", "dir": "down", "i": i, "from": last_l, "price": c[last_l]["l"]})
            trend, last_l = -1, None
    return ev, trend


def fvgs(c, a):
    out = []
    for i in range(2, len(c)):
        if c[i]["l"] > c[i - 2]["h"] and c[i]["l"] - c[i - 2]["h"] >= 0.15 * a:
            out.append({"dir": "up", "i": i - 1, "top": c[i]["l"], "bot": c[i - 2]["h"]})
        if c[i]["h"] < c[i - 2]["l"] and c[i - 2]["l"] - c[i]["h"] >= 0.15 * a:
            out.append({"dir": "down", "i": i - 1, "top": c[i - 2]["l"], "bot": c[i]["h"]})
    alive = []
    for f in out:
        later = c[f["i"] + 2:]
        if f["dir"] == "up":
            if any(x["l"] <= f["bot"] for x in later):
                continue
            lowest = min((x["l"] for x in later), default=f["top"])
            f["top"] = min(f["top"], lowest)  # delvis fylld del tas bort
        else:
            if any(x["h"] >= f["top"] for x in later):
                continue
            highest = max((x["h"] for x in later), default=f["bot"])
            f["bot"] = max(f["bot"], highest)
        if f["top"] - f["bot"] > 0.05 * a:
            alive.append(f)
    return alive


def liquidity(c, hi, lo, a, price):
    n = len(c)
    pools = []
    for side, idx, key, cmp in (("buy", hi, "h", lambda later, p: any(x["h"] > p for x in later)),
                                ("sell", lo, "l", lambda later, p: any(x["l"] < p for x in later))):
        for i in idx:
            p = c[i][key]
            if cmp(c[i + 1:], p):
                continue  # redan tagen (svept)
            pools.append({"side": side, "i": i, "price": p, "n": 1})
    # lika toppar/bottnar: slå ihop nivåer inom 0,15 ATR
    merged = []
    for p in sorted(pools, key=lambda x: (x["side"], x["price"])):
        m = merged[-1] if merged else None
        if m and m["side"] == p["side"] and abs(m["price"] - p["price"]) <= 0.15 * a:
            m["n"] += 1
            m["i"] = min(m["i"], p["i"])
            m["price"] = max(m["price"], p["price"]) if p["side"] == "buy" else min(m["price"], p["price"])
        else:
            merged.append(dict(p))
    buy = sorted([m for m in merged if m["side"] == "buy" and m["price"] > price], key=lambda m: m["price"])
    sell = sorted([m for m in merged if m["side"] == "sell" and m["price"] < price], key=lambda m: -m["price"])
    return buy, sell


def fmt(x):
    return f"{x:,.2f}".replace(",", " ").replace(".", ",")


def idea(c, a, ev, trend, fv, buy, sell, hi, lo, htf=None):
    price = c[-1]["c"]
    n = len(c)
    hi, lo = swings(c, 2)  # intern struktur (mindre swingar) för stoppet
    if not ev or ev[-1]["i"] < n - 120:
        return None, "Ingen färsk strukturbrytning – marknaden går sidledes."
    last = ev[-1]
    up = last["dir"] == "up"
    # Entry: närmaste ofyllda FVG i idéns riktning, bildad efter brottets start, inom 2 ATR från priset
    cand = [f for f in fv if f["dir"] == ("up" if up else "down") and f["i"] >= n - 60]
    if up:
        cand = [f for f in cand if f["top"] <= price and price - f["top"] <= 2 * a]
        fvg = max(cand, key=lambda f: f["top"]) if cand else None
        entry = fvg["top"] if fvg else price
        lows = [i for i in lo if i + 2 < n and c[i]["l"] < entry and i >= last["from"] - 20]
        if not lows:
            return None, "Hittar ingen tydlig botten att lägga stoppet under."
        s_i = max(lows)
        sl = c[s_i]["l"] - 0.15 * a
        risk = entry - sl
        targets = sorted([m for m in buy if m["price"] > entry] + [dict(m, htf=1) for m in (htf or {}).get("buy", []) if m["price"] > entry], key=lambda m: m["price"])
    else:
        cand = [f for f in cand if f["bot"] >= price and f["bot"] - price <= 2 * a]
        fvg = min(cand, key=lambda f: f["bot"]) if cand else None
        entry = fvg["bot"] if fvg else price
        highs = [i for i in hi if i + 2 < n and c[i]["h"] > entry and i >= last["from"] - 20]
        if not highs:
            return None, "Hittar ingen tydlig topp att lägga stoppet över."
        s_i = max(highs)
        sl = c[s_i]["h"] + 0.15 * a
        risk = sl - entry
        targets = sorted([m for m in sell if m["price"] < entry] + [dict(m, htf=1) for m in (htf or {}).get("sell", []) if m["price"] < entry], key=lambda m: -m["price"])
    if risk < 0.5 * a or risk > 5 * a:
        return None, "Stoppet hamnar för nära eller för långt bort – ingen bra risk just nu."
    tp_pool = None
    for m in targets:
        rr = abs(m["price"] - entry) / risk
        if rr >= MIN_RR and abs(m["price"] - entry) <= 12 * a:
            tp_pool = m
            break
    if not tp_pool:
        return None, f"Ingen likviditet som ger minst {str(MIN_RR).replace('.', ',')}:1 i vinst mot risk."
    tp = tp_pool["price"]
    rr = abs(tp - entry) / risk
    kind = "Long" if up else "Short"
    why = [
        f"{'MSS (marknaden har vänt upp)' if last['type'] == 'MSS' and up else 'MSS (marknaden har vänt ned)' if last['type'] == 'MSS' else 'BOS (trenden fortsätter ' + ('upp' if up else 'ned') + ')'}: priset stängde {'över toppen' if up else 'under botten'} {fmt(last['price'])}.",
        (f"Entry {fmt(entry)} vid kanten av en ofylld {'köp' if up else 'sälj'}-FVG ({fmt(fvg['bot'])}–{fmt(fvg['top'])}) – där brukar priset studsa."
         if fvg else f"Entry vid nuvarande pris {fmt(entry)} (ingen ofylld FVG nära)."),
        f"SL {fmt(sl)} {'under senaste botten' if up else 'över senaste toppen'} – bryts den är idén fel.",
        f"TP {fmt(tp)} vid {'buyside' if up else 'sellside'}-likviditet{' från högre tidsram' if tp_pool.get('htf') else ''} ({'lika toppar' if up and tp_pool['n'] > 1 else 'lika bottnar' if tp_pool['n'] > 1 else 'orörd topp' if up else 'orörd botten'}) där många har stopp.",
        f"Risk/vinst {fmt(rr)}:1.",
    ]
    return {
        "dir": "long" if up else "short", "label": f"{kind}-position", "entry": round(entry, 2), "sl": round(sl, 2),
        "tp": round(tp, 2), "rr": round(rr, 2), "tp_htf": bool(tp_pool.get("htf")),
        "tp_t": tp_pool["t"] if "t" in tp_pool else c[tp_pool["i"]]["t"], "tp_equal": tp_pool["n"] > 1, "limit": bool(fvg), "t": c[-1]["t"], "sig_t": c[last["i"]]["t"],
        "why": why,
    }, None


def analyse(tf, htf=None):
    c, src = candles_binance(tf)
    if not c:
        c, src = candles_kraken(tf)
    # ta bort det pågående (ej stängda) ljuset för analysen
    sec = TFS[tf]
    if c and c[-1]["t"] + sec > time.time():
        live = c[-1]
        c = c[:-1]
    else:
        live = c[-1]
    a = atr(c)
    hi, lo = swings(c)
    ev, trend = structure(c, hi, lo)
    fv = fvgs(c, a)
    price = live["c"]
    buy, sell = liquidity(c, hi, lo, a, price)
    T = lambda i: c[i]["t"]
    tr, reason = idea(c, a, ev, trend, fv, buy, sell, hi, lo, htf)
    pools = {"buy": [{"price": m["price"], "n": m["n"], "t": T(m["i"])} for m in buy[:4]], "sell": [{"price": m["price"], "n": m["n"], "t": T(m["i"])} for m in sell[:4]]}
    near_fvg = sorted(fv, key=lambda f: abs((f["top"] + f["bot"]) / 2 - price))[:4]
    return {
        "source": src, "price": round(price, 2), "atr": round(a, 2), "last_t": c[-1]["t"],
        "trend": {1: "upp", -1: "ned", 0: "oklar"}[trend],
        "structure": [{"type": e["type"], "dir": e["dir"], "t": T(e["i"]), "from_t": T(e["from"]), "price": round(e["price"], 2)} for e in ev[-6:]],
        "fvg": [{"dir": f["dir"], "t": T(f["i"]), "top": round(f["top"], 2), "bot": round(f["bot"], 2)} for f in near_fvg],
        "liquidity": [{"side": m["side"], "t": T(m["i"]), "price": round(m["price"], 2), "equal": m["n"] > 1} for m in buy[:2] + sell[:2]],
        "swings": {"high": [{"t": T(i), "p": c[i]["h"]} for i in hi[-8:]], "low": [{"t": T(i), "p": c[i]["l"]} for i in lo[-8:]]},
        "_pools": pools,
        "idea": tr, "no_setup": None if tr else "Ingen tydlig setup just nu", "reason": reason,
    }


def main():
    out = {"app": "Lejon AI-Graf", "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
           "updated_local": datetime.now(TZ).strftime("%Y-%m-%d %H:%M"), "symbol": "PAXGUSDT",
           "note": "Guldpris via PAXG/USDT, kan avvika lite från Fusion XAUUSD", "tf": {}}
    res = {}
    for tf in TFS:
        try:
            h = res.get(HTF.get(tf))
            res[tf] = analyse(tf, h["_pools"] if h else None)
        except Exception as e:  # noqa: BLE001
            print(f"[{tf}] analys misslyckades: {e}", file=sys.stderr)
    for tf in ("5m", "15m", "1h"):
        if tf in res:
            d = dict(res[tf]); d.pop("_pools", None); out["tf"][tf] = d
    if "15m" not in out["tf"]:
        sys.exit("Ingen 15m-analys – avbryter")
    path = os.environ.get("AIGRAF_OUT", "aigraf.json")
    with open(path, "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    for tf, d in out["tf"].items():
        i = d["idea"]
        print(tf, d["price"], d["trend"], (f"{i['label']} E{i['entry']} SL{i['sl']} TP{i['tp']} RR{i['rr']}" if i else d["reason"]))


if __name__ == "__main__":
    main()
