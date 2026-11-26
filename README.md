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

*Endast information, ingen finansiell rådgivning – inga garantier, krypto kan falla 50–80 %.*
