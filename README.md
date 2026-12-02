# Lejon Krypto 🦁🪙

Mobilapp (PWA) för iPhone: nya coins, börslistningar (Coinbase, Kraken, Bybit EU), DeFi-protokoll med riktiga intäkter, långsiktig bevakningslista och egen portfölj – med live-kurser i SEK och USD.

**Öppna:** https://hevjaza.github.io/lejon-krypto/ → Dela → *Lägg till på hemskärmen*.

## Data (allt publikt, inga nycklar)
- CoinGecko (kurser, börsvärde, volym, ATH, trender) – även live direkt i appen
- Alternative.me Fear & Greed Index
- DefiLlama (avgifter, intäkter, TVL)
- Coinbase Advanced (nya listningar), Kraken listningsblogg + ticker, Bybit EU-meddelanden + ticker
- open.er-api.com (USD/SEK)

`./publish.sh` kör `update_data.py`, hemlighetsskannar, committar `data.json` om den ändrats och pushar till `main`.

## 📡 Radar – var 15:e minut (gratis, GitHub Actions)
`scan_radar.py` körs var 15:e minut, antingen av GitHub Actions (`setup/radar.yml`, flyttas till `.github/workflows/` för att aktiveras) eller från Grok Bots box (`scripts/radar_loop.sh`), och skriver `radar.json` till grenen `radar-data` (en enda commit som skrivs över, så `main` inte fylls med data-commits). Appen läser den från `raw.githubusercontent.com`.

- **Officiella börsnyheter:** Coinbase produkt-API, Kraken-bloggen, Bybit EU:s meddelande-API (senaste 4 dagarna + kommande).
- **Nya DEX-coins:** DexScreener (nya profiler, boosts) och GeckoTerminal (trendande/nya pooler) på Solana, Ethereum, Base, BNB Chain och Arbitrum. Minst $15k likviditet, $25k volym, högst 30 dagar gammal.
- **Bluff-koll:** RugCheck (Solana: mint/freeze, ägare, låst likviditet, insiders), GoPlus (EVM: verifierat kontrakt, honeypot, skatt, ägarbehörigheter, ägarfördelning, låst LP) och Honeypot.is (köp/sälj-simulering). Likviditet som rasar mer än 60 % sedan första träffen flaggas som möjlig rug pull.
- **Dom:** 🔴 stopp vid allvarliga tecken, 🟡 varning om något är osäkert eller okänt, 🟢 bara när allt gick igenom. Okänd data ger aldrig grönt. Grönt betyder inte att coinen är säker eller kommer stiga.
- Inga API-nycklar. Workflowen kör `scripts/secret_scan.sh` före varje push.

*Endast information, ingen finansiell rådgivning – inga garantier, krypto kan falla 50–80 %.*
