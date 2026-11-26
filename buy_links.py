"""Lejon Krypto – "Var köper man?" Verifierade köplänkar för svenska användare.

Börser (alla med MiCA-licens passporterad till Sverige enligt ESMA:s register, nov 2026):
  Crypto.com (Foris DAX MT, Malta), Coinbase (Luxembourg), Kraken (Payward, Irland),
  Bybit EU (Österrike), Safello (Sverige).  ALDRIG Binance (saknar MiCA-licens).
Web3 (egen plånbok, ingen licens – du ansvarar själv):
  Phantom + Jupiter (Solana), 1inch / Phantom / Crypto.com Onchain (Ethereum, Base, Arbitrum, Polygon, BNB m.fl.)

Regler – inget gissas:
  * En coin räknas som "finns på börsen" bara om börsens publika API listar symbolen OCH
    börsens pris ligger inom ±25 % från CoinGecko-priset (så samma symbol ≠ fel coin).
  * Pris-sidor (crypto.com/price/…, coinbase.com/price/…, kraken.com/prices/…) testas med HTTP
    och används bara om de svarar 200 (Coinbase: får inte skicka vidare till /explore).
    Annars används börsens handelssida för paret, som alltid finns när paret är listat.
  * Safello: bara slugs som finns i Safellos egen sitemap.
  * Web3-länkar byggs från CoinGeckos kontraktsadress per blockkedja.
"""
import re, json, time, urllib.request, urllib.error, concurrent.futures as cf
from datetime import datetime, timedelta

UA = {"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1"}

CHAIN = {  # CoinGecko-plattform -> (visningsnamn, (1inch kedje-id, inbyggd betal-token) eller None)
    "solana": ("Solana", None), "ethereum": ("Ethereum", (1, "ETH")), "base": ("Base", (8453, "ETH")),
    "arbitrum-one": ("Arbitrum", (42161, "ETH")), "optimistic-ethereum": ("Optimism", (10, "ETH")),
    "polygon-pos": ("Polygon", (137, "POL")), "binance-smart-chain": ("BNB Chain", (56, "BNB")),
    "avalanche": ("Avalanche", (43114, "AVAX")), "unichain": ("Unichain", None),
    "hyperevm": ("HyperEVM", None), "hyperliquid": ("Hyperliquid", None), "sui": ("Sui", None),
    "tron": ("Tron", None), "the-open-network": ("TON", None), "near-protocol": ("NEAR", None),
    "aptos": ("Aptos", None), "sonic": ("Sonic", None), "berachain": ("Berachain", None),
}
NATIVE = {  # egna blockkedjor
    "bitcoin": "Bitcoin", "ethereum": "Ethereum", "solana": "Solana", "hyperliquid": "Hyperliquid L1",
    "bittensor": "Bittensor", "monero": "Monero", "cardano": "Cardano", "ripple": "XRP Ledger",
    "avalanche-2": "Avalanche", "sui": "Sui", "near": "NEAR", "polkadot": "Polkadot", "tron": "Tron",
    "the-open-network": "TON", "aptos": "Aptos", "litecoin": "Litecoin", "dogecoin": "Dogecoin",
    "thorchain": "THORChain", "monad": "Monad", "sei-network": "Sei", "berachain-bera": "Berachain",
}
EVM_PHANTOM = {"ethereum", "base", "polygon-pos"}  # kedjor Phantom stöder (utöver Solana)


def _get(url, timeout=25):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.status, r.geturl(), r.read()


def _json(url):
    return json.loads(_get(url)[2].decode("utf-8"))


_INCH = {}


def inch_tokens(chain_id):
    """1inch:s publika tokenlista för en kedja (samma lista som 1inch-appen använder)."""
    if chain_id not in _INCH:
        try:
            _INCH[chain_id] = {a.lower() for a in _json(f"https://tokens.1inch.io/v1.2/{chain_id}")}
        except Exception as e:  # noqa
            print(f"  ✗ 1inch tokenlista {chain_id}: {e}")
            _INCH[chain_id] = set()
    return _INCH[chain_id]


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")


def check_url(url, kind):
    """True = sidan finns, False = 404/omdirigerad bort, None = osäkert (rate-limit/timeout) -> cachas inte."""
    try:
        st, final, _ = _get(url)
        if st != 200:
            return None
        if kind in ("coinbase", "cdc") and "/price/" not in final:
            return False
        return True
    except urllib.error.HTTPError as e:
        return False if e.code in (404, 410) else None
    except Exception:  # noqa
        return None


def universes(fx):
    """Hämtar vilka coins som går att handla på varje börs, med pris i USD för verifiering."""
    eur = 1 / fx["usd_eur"] if fx and fx.get("usd_eur") else 1.09
    U = {}

    def cdc():
        inst = _json("https://api.crypto.com/exchange/v1/public/get-instruments")["result"]["data"]
        tick = {t["i"]: t for t in _json("https://api.crypto.com/exchange/v1/public/get-tickers")["result"]["data"]}
        out = {}
        for x in inst:
            if x.get("inst_type") != "CCY_PAIR" or not x.get("tradable"):
                continue
            b, q = x["base_ccy"].upper(), x["quote_ccy"].upper()
            t = tick.get(x["symbol"])
            if q in ("USD", "USDT", "USDC") and t and t.get("a"):
                out.setdefault(b, {"usd": float(t["a"]), "pair": x["symbol"]})
            elif q == "EUR" and t and t.get("a"):
                out.setdefault(b, {"usd": float(t["a"]) * eur, "pair": x["symbol"]})
        return out

    def coinbase():
        d = _json("https://api.coinbase.com/api/v3/brokerage/market/products?product_type=SPOT")
        out = {}
        for p in d.get("products", []):
            if p.get("trading_disabled") or p.get("is_disabled") or p.get("view_only"):
                continue
            q = p.get("quote_currency_id")
            if q not in ("USD", "USDC", "EUR") or not p.get("price"):
                continue
            b = (p.get("base_currency_id") or "").upper()
            usd = float(p["price"]) * (eur if q == "EUR" else 1)
            if b not in out or q == "USD":
                out[b] = {"usd": usd, "pair": p["product_id"], "name": p.get("base_name")}
        return out

    def kraken():
        pairs = _json("https://api.kraken.com/0/public/AssetPairs")["result"]
        tick = _json("https://api.kraken.com/0/public/Ticker")["result"]
        out = {}
        for k, v in pairs.items():
            ws = v.get("wsname") or ""
            if "/" not in ws or v.get("status", "online") != "online":
                continue
            b, q = ws.split("/")
            b = {"XBT": "BTC", "XDG": "DOGE"}.get(b, b)
            t = tick.get(k)
            if not t or q not in ("USD", "USDT", "USDC", "EUR"):
                continue
            usd = float(t["c"][0]) * (eur if q == "EUR" else 1)
            if b not in out or q == "USD":
                out[b] = {"usd": usd, "pair": f"{b}-{q}"}
        return out

    def bybit():
        tick = _json("https://api.bybit.eu/v5/market/tickers?category=spot")["result"]["list"]
        out = {}
        for t in tick:
            s = t["symbol"]
            for q in ("USDT", "USDC", "EUR"):
                if s.endswith(q) and t.get("lastPrice"):
                    b = s[: -len(q)]
                    usd = float(t["lastPrice"]) * (eur if q == "EUR" else 1)
                    if b not in out or q == "USDT":
                        out[b] = {"usd": usd, "pair": f"{b}/{q}"}
        return out

    def safello():
        x = _get("https://safello.com/sitemap_sv-SE.xml")[2].decode("utf-8")
        return {s: {} for s in re.findall(r"safello\.com/sv/buy/([a-z0-9-]+)<", x)}

    with cf.ThreadPoolExecutor(5) as ex:
        futs = {n: ex.submit(f) for n, f in (("cdc", cdc), ("coinbase", coinbase), ("kraken", kraken),
                                              ("bybit", bybit), ("safello", safello))}
        for n, f in futs.items():
            try:
                U[n] = f.result()
            except Exception as e:  # noqa
                U[n] = None
                print(f"  ✗ köplänkar {n}: {e}")
    return U


def _price_ok(ex_usd, usd):
    if not usd or not ex_usd:
        return usd is None  # inget CoinGecko-pris (t.ex. ej matchad listning) -> lita på börsens egen listning
    r = ex_usd / usd
    return 0.75 <= r <= 1.33


def build(coins, coin_plat, fx, url_cache, old_buy=None):
    """coins: {key: {id, sym, name, usd}}  ->  ({key: {chains, cex, web3}}, url_cache)"""
    U = universes(fx)
    today = datetime.now().strftime("%Y-%m-%d")
    stale = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d")
    cache = {u: v for u, v in (url_cache or {}).items() if v.get("at", "") >= stale}
    plan = {}  # key -> list of (exchange, candidates[(url, kind)], fallback_url)
    for key, c in coins.items():
        sym = (c.get("sym") or "").upper()
        cid, name = c.get("id"), c.get("name")
        slugs = [s for s in dict.fromkeys([cid, slugify(name), sym.lower()]) if s]
        p = []
        if U.get("cdc") and sym in U["cdc"] and _price_ok(U["cdc"][sym]["usd"], c.get("usd")):
            cands = [(f"https://crypto.com/price/{s}", "cdc") for s in slugs]
            p.append(("Crypto.com", cands, f"https://crypto.com/exchange/trade/{U['cdc'][sym]['pair']}"))
        if U.get("coinbase") and sym in U["coinbase"] and _price_ok(U["coinbase"][sym]["usd"], c.get("usd")):
            s2 = list(dict.fromkeys(slugs + [slugify(U["coinbase"][sym].get("name"))]))
            cands = [(f"https://www.coinbase.com/price/{s}", "coinbase") for s in s2 if s]
            p.append(("Coinbase", cands, f"https://www.coinbase.com/advanced-trade/spot/{U['coinbase'][sym]['pair']}"))
        if U.get("kraken") and sym in U["kraken"] and _price_ok(U["kraken"][sym]["usd"], c.get("usd")):
            cands = [(f"https://www.kraken.com/prices/{s}", "kraken") for s in slugs]
            p.append(("Kraken", cands, f"https://pro.kraken.com/app/trade/{U['kraken'][sym]['pair'].lower()}"))
        if U.get("bybit") and sym in U["bybit"] and _price_ok(U["bybit"][sym]["usd"], c.get("usd")):
            p.append(("Bybit EU", [], f"https://www.bybit.eu/en-EU/trade/spot/{U['bybit'][sym]['pair']}"))
        if U.get("safello"):
            ss = [s for s in (cid, slugify(name)) if s and s in U["safello"]]
            if not ss and sym.lower() in U["safello"] and (c.get("rank") or 9999) <= 300:
                ss = [sym.lower()]
            if ss:
                p.append(("Safello", [], f"https://safello.com/sv/buy/{ss[0]}"))
        plan[key] = p
    # testa kandidat-URL:er – en tråd per sajt, i lugn takt (Kraken/Coinbase rate-limitar)
    jobs = {}
    for p in plan.values():
        for _, cands, _ in p:
            if cands:
                jobs.setdefault(cands[0][1], []).append(cands)

    def run(kind):
        for cands in jobs[kind]:
            for u, k in cands:
                if u in cache:
                    if cache[u]["ok"]:
                        break
                    continue
                ok = check_url(u, k)
                time.sleep(0.8)
                if ok is None:
                    break  # osäkert: försök igen nästa körning
                cache[u] = {"ok": ok, "at": today}
                if ok:
                    break
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(run, list(jobs)))

    out = {}
    for key, c in coins.items():
        cex = []
        for exn, cands, fb in plan[key]:
            url = next((u for u, _ in cands if cache.get(u, {}).get("ok")), None)
            cex.append({"ex": exn, "url": url or fb})
        # Web3 / blockkedja
        cid = c.get("id")
        plats = {k: v for k, v in (coin_plat.get(cid) or {}).items() if v} if cid else {}
        chains = []
        if cid in NATIVE:
            chains.append(NATIVE[cid])
        for k in plats:  # bara kända kedjor, i CoinGeckos ordning (huvudkedjan först)
            if k in CHAIN and k != "unichain" and not any(CHAIN[k][0].split()[0] in x for x in chains):
                chains.append(CHAIN[k][0])
        web3 = []
        sol = plats.get("solana") or ("So11111111111111111111111111111111111111112" if cid == "solana" else None)
        if sol:
            url = "https://jup.ag/swap/USDC-SOL" if cid == "solana" else f"https://jup.ag/swap/SOL-{sol}"
            web3.append({"ex": "Phantom / Jupiter", "chain": "Solana", "url": url})
        # 1inch: bara om kontraktet finns i 1inch:s egen tokenlista för kedjan (annars blir swap-rutan tom)
        evm = None
        for k in ("ethereum", "base", "arbitrum-one", "optimistic-ethereum", "polygon-pos", "binance-smart-chain", "avalanche"):
            if k in plats and plats[k].lower() in inch_tokens(CHAIN[k][1][0]):
                evm = (k, plats[k].lower())
                break
        if cid == "ethereum":
            evm = ("ethereum", "ETH")
        if evm:
            k, addr = evm
            chain_id, native = CHAIN[k][1]
            url = ("https://1inch.com/swap?src=1:USDC&dst=1:ETH" if cid == "ethereum"
                   else f"https://1inch.com/swap?src={chain_id}:{native}&dst={chain_id}:{addr}")
            web3.append({"ex": "1inch", "chain": CHAIN[k][0], "url": url,
                         "also": "Phantom" if k in EVM_PHANTOM else "", "cdc_onchain": True})
        out[key] = {"chains": chains[:3], "cex": cex, "web3": web3}
    return out, cache
