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

## 🎁 Gratis – äkta gratis crypto, tryggt (flik "Gratis")
- **Bara läsning.** Appen ber aldrig om seed phrase/privat nyckel, signerar eller skickar aldrig något, hämtar inget automatiskt och länkar bara till projektens/börsernas egna officiella sidor.
- **Wallet:** användaren klistrar in sin *publika* Solana-adress (valideras som base58, 32–44 tecken). Den sparas bara i `localStorage` på telefonen. En länk med `?wallet=ADRESS` sparar den åt användaren första gången (adressen tas sedan bort ur webbadressen). Ingen adress finns i repot.
- **Läsning av wallet:** Jupiters öppna, nyckelfria `lite-api.jup.ag/ultra/v1/holdings/{adress}` (SOL, tokens, tomma token-konton). Solana Foundations gratis-RPC stoppar anrop från webbsidor och andra gratis-RPC:er kräver nyckel för token-listor, så `solana-rpc.publicnode.com` används bara som reserv för SOL-saldot.
- **Bluff-koll av okända tokens:** RugCheck + DexScreener (båda öppna, utan nyckel). Röd = "Rör inte – klicka inte på länkar, försök inte sälja".
- **Listan** är handkurerad i `gratis/items.json` (varje post: officiell länk, källa, verifierat-datum, kostnad, status). `.github/workflows/gratis.yml` (var 6:e timme + manuellt) kör `scripts/gratis_check.py`, som kollar att länkarna lever, sätter status *slut* när slutdatum passerat, bara släpper igenom https-länkar vars värdnamn stämmer med postens `host`, hemlighetsskannar och publicerar `gratis.json` på grenen `gratis-data`. Appen läser därifrån (reserv: `gratis.json` på sidan). Skriptet hittar aldrig på nya airdrops – nya poster läggs bara till av en människa som kollat källan.
- GitHubs cron-schema har visat sig köras bara ibland, så en reservslinga på Grok Bots box startar workflowerna med `workflow_dispatch` (`scripts/kick_workflows.sh`).

## 🔍 Skanna – gratis coin-, wallet- och marknadsskanner (flik "Skanna")
Allt körs i webbläsaren (`skanna.js`), inga nycklar, ingen server. Bara läsning – appen kan aldrig flytta pengar. Fyra delflikar:
- **Coin:** klistra in en Solana- eller EVM-adress. Marknadsdata från DexScreener (pris, börsvärde, likviditet, volym, ålder, länk). Solana: bluff-koll från RugCheck (mint-/freeze-behörighet, låst LP, de 10 största ägarna utan pooler, risklista, poäng). EVM: GoPlus (honeypot, skatt, öppen kod, ägarbehörigheter, ägare, låst LP). Trafikljus Grön/Gul/Röd med förklaring på svenska. Om ett API inte svarar står det så – inga värden hittas på, och bluff-koll som saknas kan aldrig ge grönt.
- **Wallet:** publik Solana-adress → SOL och tokens med värde via Jupiters öppna API (samma som Gratis-fliken), senaste transaktioner via publicnode (bara tid/status/länk). Vinst/förlust och win rate: "finns inte gratis".
- **Marknad:** Fear & Greed (Alternative.me), BTC/ETH-dominans, totalt börsvärde och volym (CoinGecko).
- **Graf:** instruktion att skicka en skärmdump till Chief – ingen AI inbyggd.
Senaste 5 skanningarna sparas i `localStorage` (`lk_skanna`). Länk `#skanna/ADRESS` (genväg "🔍 Skanna" i Memecoin-fliken) öppnar skannern och skannar direkt. Flikfältet kan skrollas i sidled (8 flikar).
