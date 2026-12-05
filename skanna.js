/* 🔍 Skanna – gratis coin-, wallet- och marknadsskanner. Bara läsning, inga nycklar, ingen server:
   allt hämtas direkt i webbläsaren från öppna API:er (DexScreener, RugCheck, GoPlus, Jupiter, publicnode, CoinGecko, Alternative.me).
   Bara riktiga värden visas – om en källa inte svarar står det så, och inget hittas på. */
'use strict';
const SK_B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SK_EVM = /^0x[0-9a-fA-F]{40}$/;
const SK_CHAIN_ID = { ethereum: 1, bsc: 56, base: 8453, arbitrum: 42161, polygon: 137, optimism: 10, avalanche: 43114, linea: 59144, blast: 81457, scroll: 534352, zksync: 324, mantle: 5000 };
const SK_CHAIN_NAME = { ethereum: 'Ethereum', bsc: 'BNB Chain', base: 'Base', arbitrum: 'Arbitrum', polygon: 'Polygon', optimism: 'Optimism', avalanche: 'Avalanche', solana: 'Solana' };
const SK_RPC = 'https://solana-rpc.publicnode.com';
const SK_RISK_SV = {
  'Mint Authority still enabled': 'Skaparen kan skapa fler tokens (kan späda ut ditt värde)',
  'Freeze Authority still enabled': 'Skaparen kan frysa din token så du inte kan sälja',
  'Permanent Control Enabled': 'Skaparen har permanent kontroll över tokenen',
  'Large Amount of LP Unlocked': 'Likviditeten är inte låst – ägaren kan ta ut pengarna ur handeln',
  'Low Liquidity': 'Väldigt lite pengar i handeln',
  'Single holder ownership': 'En enda plånbok äger en stor del',
  'High ownership': 'Få plånböcker äger det mesta',
  'Top 10 holders high ownership': 'De tio största plånböckerna äger det mesta',
  'Copycat token': 'Ser ut som en kopia av en annan token',
  'Low amount of LP Providers': 'Få personer bidrar med likviditet',
  'Creator history of rugged tokens': 'Skaparen har gjort bluff-tokens förut',
  'Transfer hook': 'Har en dold överföringsregel',
  'Mutable metadata': 'Namn och bild kan ändras av ägaren',
  'Freeze Authority not revoked': 'Skaparen kan frysa din token',
  'Mint Authority not revoked': 'Skaparen kan skapa fler tokens',
  'Low Liquidity Providers': 'Få personer bidrar med likviditet',
  'Insiders': 'Insiders (nära skaparen) äger en del',
  'Rugged': 'Coinen har redan blivit en bluff (rug pull)',
  'Large Amount of LP Unlocked ': 'Likviditeten är inte låst'
};
const SK = {
  tab: 'coin', in: '', scan: null, wIn: '', wScan: null, mk: null, mkBusy: false, mkErr: false, hist: LS.get('lk_skanna', []), busy: false, wBusy: false, seq: 0, wseq: 0
};
try { SK.wIn = (typeof G !== 'undefined' && G.wallet) || LS.get('lk_wallet', '') || ''; } catch (e) { /* ignorera */ }

const skShort = a => (a && a.length > 12) ? a.slice(0, 4) + '…' + a.slice(-4) : (a || '');
const skJget = async (u, ms = 20000) => {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(u, { signal: ac.signal }); if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return await r.json(); }
  finally { clearTimeout(t); }
};
const skNum = v => { const n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : null; };
const skUsd = v => (v == null ? '–' : money(v, S.cur));
const skUsdBoth = v => (v == null ? '–' : `${money(v, S.cur)} <span class="muted small">(${money(v, other())})</span>`);
function skBig(v) { return v == null ? '–' : v === 0 ? (S.cur === 'SEK' ? '0 kr' : '$0') : big(v, S.cur); }
function skAge(ms) {
  if (!ms) return '–';
  const m = Math.max(0, (Date.now() - ms) / 60000);
  if (m < 60) return Math.round(m) + ' min';
  const h = m / 60; if (h < 48) return Math.round(h) + ' tim';
  const d = h / 24; if (d < 60) return Math.round(d) + ' dagar';
  if (d < 730) return nf(d / 30.4, 0) + ' månader';
  return nf(d / 365, 1) + ' år';
}
function skClassify(s) { s = (s || '').trim(); if (SK_EVM.test(s)) return 'evm'; if (SK_B58.test(s)) return 'sol'; return null; }
function skSaveHist(entry) {
  const key = e => e.t + ':' + (e.addr || '').toLowerCase();
  SK.hist = [entry].concat(SK.hist.filter(e => key(e) !== key(entry))).slice(0, 5);
  LS.set('lk_skanna', SK.hist);
}

/* ---------- coin-skanner ---------- */
function skPickPair(pairs, addr) {
  const a = addr.toLowerCase();
  const mine = (pairs || []).filter(p => p && p.baseToken && (p.baseToken.address || '').toLowerCase() === a);
  const list = mine.length ? mine : [];
  list.sort((x, y) => ((y.liquidity || {}).usd || 0) - ((x.liquidity || {}).usd || 0));
  return { best: list[0] || null, n: list.length, all: list };
}
function skBaseResult(addr, kind, pairInfo, dexErr) {
  const p = pairInfo && pairInfo.best;
  const oldest = pairInfo && pairInfo.all.length ? Math.min(...pairInfo.all.map(x => x.pairCreatedAt || Infinity)) : null;
  const liqTot = pairInfo ? pairInfo.all.reduce((s, x) => s + ((x.liquidity || {}).usd || 0), 0) : null;
  const volTot = pairInfo ? pairInfo.all.reduce((s, x) => s + ((x.volume || {}).h24 || 0), 0) : null;
  return {
    addr, kind, at: Date.now(), dexErr: !!dexErr, pair: p, nPairs: pairInfo ? pairInfo.n : 0,
    chain: p ? p.chainId : (kind === 'sol' ? 'solana' : null),
    name: p ? p.baseToken.name : null, sym: p ? p.baseToken.symbol : null, img: p && p.info ? p.info.imageUrl : null,
    price: p ? skNum(p.priceUsd) : null, mcap: p ? (skNum(p.marketCap) || null) : null, fdv: p ? skNum(p.fdv) : null,
    liq: p ? ((p.liquidity || {}).usd || 0) : null, liqTot, vol24: p ? ((p.volume || {}).h24 || 0) : null, volTot,
    chg24: p && p.priceChange ? skNum(p.priceChange.h24) : null, ageMs: oldest && isFinite(oldest) ? oldest : null,
    url: p ? p.url : null, dexId: p ? p.dexId : null, quote: p && p.quoteToken ? p.quoteToken.symbol : null,
    risk: null, riskErr: null, riskPending: true, rcFull: null, rcFullErr: null
  };
}
async function skScanCoin(addrIn) {
  const addr = (addrIn || '').trim(); const kind = skClassify(addr);
  SK.in = addr;
  if (!kind) { SK.scan = { bad: true }; return skRender(); }
  const my = ++SK.seq; SK.busy = true; SK.scan = null; skRender();
  const live = () => my === SK.seq;
  let res;
  if (kind === 'sol') {
    const [dx, sum] = await Promise.allSettled([skJget('https://api.dexscreener.com/tokens/v1/solana/' + addr), skJget('https://api.rugcheck.xyz/v1/tokens/' + addr + '/report/summary')]);
    if (!live()) return;
    const pairs = dx.status === 'fulfilled' && Array.isArray(dx.value) ? dx.value : [];
    res = skBaseResult(addr, 'sol', skPickPair(pairs, addr), dx.status === 'rejected');
    res.riskPending = false;
    if (sum.status === 'fulfilled') res.risk = { src: 'RugCheck', summary: sum.value }; else res.riskErr = sum.reason && sum.reason.status === 404 ? 'RugCheck har ingen data om den här coinen (ännu).' : 'RugCheck svarade inte just nu.';
    res.rcFullPending = sum.status === 'fulfilled';
  } else {
    const dx = await skJget('https://api.dexscreener.com/latest/dex/tokens/' + addr).then(j => (j && j.pairs) || []).catch(() => null);
    if (!live()) return;
    res = skBaseResult(addr, 'evm', skPickPair(dx || [], addr), dx === null);
    const cid = SK_CHAIN_ID[res.chain];
    if (!res.pair) { res.riskPending = false; res.riskErr = 'Coinen hittades inte på någon DEX, så ingen bluff-koll gjordes.'; }
    else if (!cid) { res.riskPending = false; res.riskErr = 'Gratis bluff-koll finns inte för nätverket ' + (SK_CHAIN_NAME[res.chain] || res.chain) + '.'; }
    else {
      try {
        const g = await skJget('https://api.gopluslabs.io/api/v1/token_security/' + cid + '?contract_addresses=' + addr.toLowerCase());
        const r = g && g.result && Object.values(g.result)[0];
        if (r && Object.keys(r).length) res.risk = { src: 'GoPlus', goplus: r }; else res.riskErr = 'GoPlus har ingen data om den här coinen (ännu).';
      } catch (e) { res.riskErr = 'GoPlus svarade inte just nu.'; }
      res.riskPending = false;
    }
  }
  if (!live()) return;
  SK.scan = res; SK.busy = false; skJudge(res);
  skSaveHist({ t: 'coin', addr, sym: res.sym || null, name: res.name || null, v: res.verdict, at: Date.now() });
  skRender();
  if (res.rcFullPending) {
    try {
      const full = await skJget('https://api.rugcheck.xyz/v1/tokens/' + addr + '/report', 40000);
      if (live()) { res.rcFull = full; }
    } catch (e) { if (live()) res.rcFullErr = true; }
    if (live()) { res.rcFullPending = false; skJudge(res); skSaveHist({ t: 'coin', addr, sym: res.sym || null, name: res.name || null, v: res.verdict, at: Date.now() }); skRender(true); }
  }
}

/* Samlar kontroller (checks) och en dom (verdict) av riktiga värden. lvl: gron/gul/rod/null (=okänt). */
function skJudge(r) {
  const checks = []; const add = (lvl, title, text) => checks.push({ lvl, title, text });
  // marknad
  if (r.dexErr) add('gul', 'Handel', 'Kunde inte hämta marknadsdata från DexScreener just nu.');
  else if (!r.pair) add('rod', 'Handel', 'Hittar ingen handel med den här coinen. Den går troligen inte att köpa eller sälja ännu (eller så är adressen fel).');
  else {
    const L = Math.max(r.liq || 0, r.liqTot || 0);
    if (L < 1000) add('rod', 'Likviditet', `Nästan inga pengar i handeln (${skBig(L)}). Det är mycket svårt att sälja.`);
    else if (L < 10000) add('gul', 'Likviditet', `Lite pengar i handeln (${skBig(L)}). Priset rör sig mycket när du köper eller säljer.`);
    else add('gron', 'Likviditet', `${skBig(L)} i handeln – det finns pengar att sälja mot.`);
    if (r.ageMs) {
      const h = (Date.now() - r.ageMs) / 3600000;
      if (h < 1) add('gul', 'Ålder', 'Helt ny – skapades för mindre än en timme sedan. Då finns det knappt någon historik.');
      else if (h < 24) add('gul', 'Ålder', `Väldigt ny (${skAge(r.ageMs)}). De flesta nya coins faller snabbt.`);
      else add('gron', 'Ålder', `${skAge(r.ageMs)} gammal.`);
    }
  }
  if (r.kind === 'sol') skJudgeSol(r, add); else skJudgeEvm(r, add);
  r.checks = checks;
  const reds = checks.filter(c => c.lvl === 'rod'), yel = checks.filter(c => c.lvl === 'gul');
  const unknownRisk = !r.risk;
  if (reds.length) r.verdict = 'rod'; else if (yel.length || unknownRisk) r.verdict = 'gul'; else r.verdict = 'gron';
  r.reasons = reds.concat(yel).map(c => c.text);
  if (!r.reasons.length && r.verdict === 'gron') r.reasons = ['Inga tydliga bluff-tecken hittades i kontrollerna nedan.'];
  if (unknownRisk && !reds.length) r.reasons.unshift(r.riskErr || 'Bluff-kollen kunde inte göras, så den kan inte bli grön.');
}
function skJudgeSol(r, add) {
  const sum = r.risk && r.risk.summary; const full = r.rcFull;
  if (!r.risk) { add(null, 'Bluff-koll', r.riskErr || 'Ingen bluff-data.'); return; }
  const rNames = (sum.risks || []).map(x => x.name);
  // mint / freeze
  const mintOn = full ? full.mintAuthority != null : (rNames.some(n => /mint authority/i.test(n)) ? true : null);
  const frzOn = full ? full.freezeAuthority != null : (rNames.some(n => /freeze authority/i.test(n)) ? true : null);
  if (mintOn === true) add('rod', 'Mint-behörighet', 'Skaparen kan fortfarande skapa nya tokens. Det kan göra din token värdelös.');
  else if (mintOn === false) add('gron', 'Mint-behörighet', 'Avstängd (revoked) – skaparen kan inte skapa fler tokens.');
  else add(null, 'Mint-behörighet', r.rcFullErr ? 'Kunde inte läsa detaljer just nu.' : 'Hämtar detaljer…');
  if (frzOn === true) add('rod', 'Frys-behörighet', 'Skaparen kan frysa din token så du inte kan sälja.');
  else if (frzOn === false) add('gron', 'Frys-behörighet', 'Avstängd (revoked) – ingen kan frysa din token.');
  else add(null, 'Frys-behörighet', r.rcFullErr ? 'Kunde inte läsa detaljer just nu.' : 'Hämtar detaljer…');
  // LP
  const lp = skNum(sum.lpLockedPct);
  if (lp == null) add(null, 'Låst likviditet', 'RugCheck ger inget värde för den här coinen.');
  else {
    const big_ = Math.max(r.liq || 0, r.liqTot || 0) >= 500000;
    if (lp >= 90) add('gron', 'Låst likviditet', `${nf(lp, 0)} % av likviditeten är låst eller bränd – ägaren kan inte dra ut pengarna.`);
    else if (lp >= 50) add('gul', 'Låst likviditet', `Bara ${nf(lp, 0)} % av likviditeten är låst eller bränd.`);
    else add(big_ ? null : 'gul', 'Låst likviditet', big_ ? `${nf(lp, 0)} % är låst, men poolen är stor och etablerad så det väger lätt.` : `Bara ${nf(lp, 0)} % av likviditeten är låst eller bränd – ägaren kan ta ut pengar ur handeln.`);
  }
  // holders
  if (full && full.topHolders) {
    const pools = new Set((full.markets || []).map(m => m.pubkey)); const ka = full.knownAccounts || {};
    const own = h => h.owner || h.address;
    const real = full.topHolders.filter(h => !pools.has(own(h)) && !pools.has(h.address) && !(ka[own(h)] && /amm|pool|lp/i.test(ka[own(h)].type || '')) && !(ka[h.address] && /amm|pool|lp/i.test(ka[h.address].type || '')));
    const top10 = real.slice(0, 10).reduce((s, h) => s + (h.pct || 0), 0); const top1 = real[0] ? real[0].pct : 0;
    r.top10 = top10; r.top1 = top1; r.holders = full.totalHolders;
    if (top10 <= 0) add(null, 'Största ägare', 'Ingen ägarlista att visa (alla tokens ligger i pooler eller ägarlistan är tom).');
    else if (top10 > 45) add('rod', 'Största ägare', `De 10 största plånböckerna (utan pooler) äger ${nf(top10, 0)} %. Några få kan sälja ner kursen.`);
    else if (top10 >= 25) add('gul', 'Största ägare', `De 10 största plånböckerna (utan pooler) äger ${nf(top10, 0)} %.`);
    else add('gron', 'Största ägare', `De 10 största plånböckerna (utan pooler) äger ${nf(top10, 0)} % – ganska utspritt.`);
  } else add(null, 'Största ägare', r.rcFullErr ? 'Kunde inte läsa ägarlistan just nu.' : 'Hämtar ägarlistan…');
  // creator
  if (full && full.token && full.token.supply) {
    const cp = (full.creatorBalance || 0) / full.token.supply * 100; r.creatorPct = cp;
    if (cp > 30) add('rod', 'Skaparen', `Skaparen äger ${nf(cp, 0)} % av alla tokens.`);
    else if (cp > 10) add('gul', 'Skaparen', `Skaparen äger ${nf(cp, 0)} % av alla tokens.`);
    else add('gron', 'Skaparen', `Skaparen äger ${nf(cp, 1)} % av alla tokens.`);
  }
  if (full && full.rugged) add('rod', 'Rug pull', 'RugCheck har märkt coinen som en redan genomförd bluff (rug pull).');
  // risklista
  for (const x of sum.risks || []) {
    if (/mint authority|freeze authority/i.test(x.name)) continue;
    const text = (SK_RISK_SV[x.name] || (x.name + (x.description ? ' – ' + x.description : ''))) + ' (RugCheck)';
    if (x.name === 'Mutable metadata') { add(null, 'Info', 'Namn och bild kan ändras av ägaren. Det är vanligt och ofta ofarligt.'); continue; }
    add(x.level === 'danger' ? 'rod' : x.level === 'warn' ? 'gul' : null, x.level === 'danger' ? 'Allvarlig varning' : 'Varning', text);
  }
  const sc = skNum(sum.score_normalised);
  if (sc != null) { r.score = sc; if (sc >= 40 && !(sum.risks || []).length) add('gul', 'Poäng', `RugCheck-poängen är ${nf(sc, 0)} (lägre är bättre).`); }
  if (full && full.graphInsidersDetected) r.insiders = full.graphInsidersDetected;
}
function skJudgeEvm(r, add) {
  if (!r.risk) { add(null, 'Bluff-koll', r.riskErr || 'Ingen bluff-data.'); return; }
  const g = r.risk.goplus; const n = k => skNum(g[k]);
  if (g.is_honeypot === '1') add('rod', 'Honeypot', 'Det går troligen INTE att sälja den här coinen (honeypot).');
  else if (g.is_honeypot === '0') add('gron', 'Honeypot', 'Inga tecken på att den inte går att sälja.');
  if (g.cannot_sell_all === '1') add('rod', 'Försäljning', 'Det går inte att sälja hela innehavet.');
  if (g.cannot_buy === '1') add('rod', 'Köp', 'Det går inte att köpa coinen.');
  const bt = n('buy_tax'), st = n('sell_tax');
  const tx = Math.max(bt || 0, st || 0);
  if (bt != null || st != null) {
    const txt = `Köpskatt ${bt != null ? nf(bt * 100, 1) : '?'} % · säljskatt ${st != null ? nf(st * 100, 1) : '?'} %.`;
    if (tx >= 0.10) add('rod', 'Skatt', txt + ' Hög skatt äter upp din affär.'); else if (tx >= 0.05) add('gul', 'Skatt', txt); else add('gron', 'Skatt', txt);
  }
  if (g.is_open_source === '0') add('gul', 'Kontraktskod', 'Kontraktets kod är inte öppen, så ingen kan granska den.');
  else if (g.is_open_source === '1') add('gron', 'Kontraktskod', 'Kontraktets kod är öppen och granskningsbar.');
  if (g.hidden_owner === '1') add('rod', 'Dold ägare', 'Kontraktet har en dold ägare.');
  if (g.can_take_back_ownership === '1') add('rod', 'Ägarkontroll', 'Ägaren kan ta tillbaka kontrollen över kontraktet.');
  const own = (g.owner_address || '').toLowerCase(); const renounced = !own || /^0x0+(dead)?$/.test(own) || own === '0x000000000000000000000000000000000000dead';
  if (renounced) add('gron', 'Ägare', 'Ägarskapet är avsagt – ingen ägare kan ändra reglerna längre.');
  const cap = renounced ? null : 'gul';
  if (g.is_mintable === '1') add(cap, 'Mint', renounced ? 'Kontraktet kan skapa fler tokens, men ägaren har avsagt sig kontrollen.' : 'Ägaren kan skapa fler tokens.'); else if (g.is_mintable === '0') add('gron', 'Mint', 'Ägaren kan inte skapa fler tokens.');
  if (g.is_proxy === '1') add('gul', 'Proxy', 'Kontraktet kan uppgraderas av ägaren.');
  if (g.transfer_pausable === '1') add(cap, 'Pausa', renounced ? 'Kontraktet har en paus-funktion, men ägaren har avsagt sig kontrollen.' : 'Ägaren kan pausa överföringar.');
  if (g.is_blacklisted === '1') add(cap, 'Svartlista', renounced ? 'Kontraktet har en svartlista, men ägaren har avsagt sig kontrollen.' : 'Kontraktet kan svartlista plånböcker.');
  if (Array.isArray(g.holders) && g.holders.length) {
    const real = g.holders.filter(h => !h.is_contract && !/dead|0x0000000000000000000000000000000000000000/i.test(h.address));
    const top10 = real.slice(0, 10).reduce((s, h) => s + (skNum(h.percent) || 0), 0) * 100; r.top10 = top10;
    if (top10 > 45) add('rod', 'Största ägare', `De största plånböckerna (utan kontrakt) äger ${nf(top10, 0)} %.`);
    else if (top10 >= 25) add('gul', 'Största ägare', `De största plånböckerna (utan kontrakt) äger ${nf(top10, 0)} %.`);
    else add('gron', 'Största ägare', `De största plånböckerna (utan kontrakt) äger ${nf(top10, 0)} % – ganska utspritt.`);
  }
  if (Array.isArray(g.lp_holders) && g.lp_holders.length) {
    const locked = g.lp_holders.filter(h => h.is_locked === 1 || /dead|burn/i.test(h.tag || '') || /0x0000000000000000000000000000000000000000|0x000000000000000000000000000000000000dead/i.test(h.address)).reduce((s, h) => s + (skNum(h.percent) || 0), 0) * 100;
    r.lpLocked = locked;
    if (locked >= 90) add('gron', 'Låst likviditet', `${nf(locked, 0)} % av likviditeten är låst eller bränd.`);
    else if (locked >= 50) add('gul', 'Låst likviditet', `Bara ${nf(locked, 0)} % av likviditeten är låst eller bränd.`);
    else add(Math.max(r.liq || 0, r.liqTot || 0) >= 500000 ? null : 'gul', 'Låst likviditet', Math.max(r.liq || 0, r.liqTot || 0) >= 500000 ? `${nf(locked, 0)} % låst, men poolen är stor och etablerad.` : `Bara ${nf(locked, 0)} % av likviditeten är låst eller bränd.`);
  }
  r.holders = n('holder_count');
}

/* ---------- wallet-skanner ---------- */
async function skScanWallet(addrIn) {
  const addr = (addrIn || '').trim(); SK.wIn = addr;
  if (!SK_B58.test(addr)) { SK.wScan = { bad: true }; return skRender(); }
  const my = ++SK.wseq; SK.wBusy = true; SK.wScan = null; skRender();
  const live = () => my === SK.wseq;
  const rpcSigs = fetch(SK_RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSignaturesForAddress', params: [addr, { limit: 10 }] }) })
    .then(r => r.json()).then(j => { if (j.error) throw new Error(j.error.message); return j.result; }).catch(() => null);
  let hold = null;
  for (let k = 0; k < 2 && !hold; k++) { try { hold = await skJget('https://lite-api.jup.ag/ultra/v1/holdings/' + addr); } catch (e) { await new Promise(r => setTimeout(r, 1200)); } }
  if (!live()) return;
  const out = { addr, at: Date.now(), ok: !!hold, tokens: [], sol: null, solUsd: null, totalUsd: null, emptyN: 0, emptySol: 0, sigs: null };
  if (!hold) { out.sigs = await rpcSigs; if (!live()) return; SK.wScan = out; SK.wBusy = false; return skRender(); }
  out.sol = skNum(hold.uiAmountString || hold.uiAmount) || 0;
  const accs = {};
  for (const [mint, list] of Object.entries(hold.tokens || {})) for (const a of list) {
    const amt = skNum(a.uiAmountString) || 0;
    if (amt > 0) accs[mint] = (accs[mint] || 0) + amt; else { out.emptyN++; out.emptySol += (skNum(a.lamports) || 0) / 1e9; }
  }
  const mints = Object.keys(accs).slice(0, 60); out.cut = Object.keys(accs).length - mints.length;
  const meta = {};
  const SOLM = 'So11111111111111111111111111111111111111112';
  try {
    for (let i = 0; i < mints.length; i += 20) {
      const j = await skJget('https://lite-api.jup.ag/tokens/v2/search?query=' + mints.slice(i, i + 20).join(','));
      for (const t of j || []) meta[t.id] = t;
    }
  } catch (e) { out.metaErr = true; }
  // pris på SOL
  try { const p = await skJget('https://lite-api.jup.ag/price/v3?ids=' + SOLM); if (p[SOLM]) out.solUsd = skNum(p[SOLM].usdPrice); } catch (e) { /* ignorera */ }
  // reserv: DexScreener för tokens utan pris
  const noPrice = mints.filter(m => !(meta[m] && skNum(meta[m].usdPrice) != null));
  const dexMeta = {};
  try {
    for (let i = 0; i < noPrice.length; i += 30) {
      const arr = await skJget('https://api.dexscreener.com/tokens/v1/solana/' + noPrice.slice(i, i + 30).join(','));
      for (const p of arr || []) { const m = p.baseToken.address; if (!dexMeta[m] || ((p.liquidity || {}).usd || 0) > ((dexMeta[m].liquidity || {}).usd || 0)) dexMeta[m] = p; }
    }
  } catch (e) { /* ignorera */ }
  out.tokens = mints.map(m => {
    const j = meta[m]; const d = dexMeta[m]; let price = j ? skNum(j.usdPrice) : null; let name = j ? j.name : null, sym = j ? j.symbol : null;
    if (price == null && d) price = skNum(d.priceUsd);
    if (!name && d) { name = d.baseToken.name; sym = d.baseToken.symbol; }
    return { mint: m, amount: accs[m], price, usd: price != null ? price * accs[m] : null, name, sym, img: j ? j.icon : null, verified: !!(j && j.isVerified) };
  }).sort((a, b) => (b.usd || -1) - (a.usd || -1));
  out.solValUsd = out.solUsd != null ? out.sol * out.solUsd : null;
  out.totalUsd = (out.solValUsd || 0) + out.tokens.reduce((s, t) => s + (t.usd || 0), 0);
  out.unpriced = out.tokens.filter(t => t.usd == null).length;
  out.sigs = await rpcSigs;
  if (!live()) return;
  SK.wScan = out; SK.wBusy = false;
  skSaveHist({ t: 'wallet', addr, at: Date.now(), usd: out.totalUsd });
  skRender(true);
}

/* ---------- marknad ---------- */
async function skLoadMarket() {
  if (SK.mkBusy) return; SK.mkBusy = true; SK.mkErr = false;
  const [f, g] = await Promise.allSettled([skJget('https://api.alternative.me/fng/?limit=8'), skJget('https://api.coingecko.com/api/v3/global')]);
  const mk = { at: Date.now(), fng: null, gl: null, fngErr: f.status === 'rejected', glErr: g.status === 'rejected' };
  if (f.status === 'fulfilled' && f.value && f.value.data && f.value.data.length) mk.fng = f.value.data.map(x => ({ v: parseInt(x.value, 10), c: x.value_classification, t: parseInt(x.timestamp, 10) * 1000 }));
  else mk.fngErr = true;
  if (g.status === 'fulfilled' && g.value && g.value.data) {
    const d = g.value.data;
    mk.gl = { btc: d.market_cap_percentage && d.market_cap_percentage.btc, eth: d.market_cap_percentage && d.market_cap_percentage.eth, mcap: d.total_market_cap && d.total_market_cap.usd, vol: d.total_volume && d.total_volume.usd, chg: d.market_cap_change_percentage_24h_usd, coins: d.active_cryptocurrencies };
  } else mk.glErr = true;
  SK.mk = mk; SK.mkBusy = false; if (S.view === 'skanna') skRender(true);
}

/* ---------- utseende ---------- */
const SK_V = { gron: ['GRÖN', 'Inga tydliga bluff-tecken', '#3ccf8e'], gul: ['GUL', 'Var försiktig', '#ffc400'], rod: ['RÖD', 'Rör inte – hög risk', '#ff4d3d'] };
const SK_ICON = { gron: '✅', gul: '⚠️', rod: '⛔', null: '❔', undefined: '❔' };
const SK_FNG_SV = { 'Extreme Fear': 'Extrem rädsla', 'Fear': 'Rädsla', 'Neutral': 'Neutralt', 'Greed': 'Girighet', 'Extreme Greed': 'Extrem girighet' };

function skLight(v) {
  const x = SK_V[v]; if (!x) return '';
  const lamp = k => `<i class="sklamp ${k}${v === k ? ' on' : ''}"></i>`;
  return `<div class="skverd v-${v}"><div class="sklights">${lamp('rod')}${lamp('gul')}${lamp('gron')}</div><div class="skvtxt"><b style="color:${x[2]};text-shadow:0 0 14px ${x[2]}88">${x[0]}</b><span>${x[1]}</span></div></div>`;
}
function skFacts(r) {
  const cell = (l, v) => `<div class="st"><small>${l}</small><b>${v}</b></div>`;
  const mc = r.mcap || r.fdv;
  return `<div class="stats skfacts">${cell('Pris', r.price != null ? skUsd(r.price * 1) : '–')}${cell(r.mcap ? 'Börsvärde' : 'Värde (FDV)', skBig(mc))}${cell('Likviditet', skBig(Math.max(r.liq || 0, r.liqTot || 0)))}${cell('Volym 24 h', skBig(Math.max(r.vol24 || 0, r.volTot || 0)))}${cell('Ålder', skAge(r.ageMs))}${cell('24 h', r.chg24 == null ? '–' : pct(r.chg24))}</div>`;
}
function skCheckRow(c) {
  const col = c.lvl === 'gron' ? '#3ccf8e' : c.lvl === 'gul' ? '#ffc400' : c.lvl === 'rod' ? '#ff4d3d' : '#9a7b60';
  return `<div class="skchk"><span class="skic" style="color:${col}">${SK_ICON[c.lvl]}</span><div><b>${esc(c.title)}</b><div class="small">${esc(c.text)}</div></div></div>`;
}
function skCoinResult(r) {
  if (!r.bad) skJudge(r);
  if (r.bad) return '<div class="warn" style="margin-top:12px">Det där ser inte ut som en coin-adress. En Solana-adress är 32–44 tecken (t.ex. slutar ofta på <b>pump</b>), en EVM-adress börjar med <b>0x</b>. Klistra in hela adressen.</div>';
  const links = [];
  if (r.url) links.push(`<a class="lbtn gold" href="${esc(r.url)}" target="_blank" rel="noopener">📊 DexScreener</a>`);
  if (r.kind === 'sol') { links.push(`<a class="lbtn" href="https://rugcheck.xyz/tokens/${esc(r.addr)}" target="_blank" rel="noopener">🛡️ RugCheck</a>`); links.push(`<a class="lbtn" href="https://solscan.io/token/${esc(r.addr)}" target="_blank" rel="noopener">🔎 Solscan</a>`); }
  const title = r.name ? `${esc(r.name)} <span class="muted">(${esc(r.sym || '')})</span>` : 'Okänd coin';
  const net = r.chain ? (SK_CHAIN_NAME[r.chain] || r.chain) : '';
  const pend = r.rcFullPending ? '<p class="muted small" style="margin:8px 0 0">⏳ Hämtar ägarlista och behörigheter från RugCheck… (kan ta några sekunder)</p>' : '';
  const errs = [r.dexErr ? 'DexScreener svarade inte – pris och marknadsdata saknas.' : '', r.riskErr || '', r.rcFullErr ? 'RugCheck-detaljerna (ägarlista, behörigheter) gick inte att hämta just nu.' : ''].filter(Boolean);
  const mini = [];
  if (r.holders) mini.push(`<span class="chip">👥 ${nf(r.holders, 0)} ägare</span>`);
  if (r.score != null) mini.push(`<span class="chip">RugCheck-poäng ${nf(r.score, 0)} (lägre = bättre)</span>`);
  if (r.insiders) mini.push(`<span class="chip">🕸️ ${r.insiders} insider-konton</span>`);
  if (r.nPairs > 1) mini.push(`<span class="chip">${r.nPairs} handelspar</span>`);
  return `<div class="npanel" style="margin-top:14px"><div class="nhead">SKANNING · ${esc(net || 'OKÄNT NÄTVERK').toUpperCase()}</div><div class="nbody">
    <div class="skhead">${r.img ? `<img src="${esc(r.img)}" alt="" class="skimg" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<div style="min-width:0"><h3 style="font-size:19px;margin:0">${title}</h3><div class="muted small skaddr">${esc(skShort(r.addr))}${r.dexId ? ' · ' + esc(r.dexId) : ''}</div></div></div>
    ${skLight(r.verdict)}
    <ul class="skwhy">${r.reasons.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    ${pend}
    ${errs.map(e => `<div class="warn" style="margin:10px 0 0">⚠️ ${esc(e)}</div>`).join('')}
    ${skFacts(r)}
    ${mini.length ? `<div class="chips" style="margin-top:8px">${mini.join('')}</div>` : ''}
    <div class="sec">Kontroller</div>${r.checks.map(skCheckRow).join('')}
    ${links.length ? `<div class="links2">${links.join('')}</div>` : ''}
    <p class="muted small" style="margin:12px 0 0">Källor: DexScreener (marknad)${r.risk ? ' och ' + esc(r.risk.src) + ' (risk)' : ''}. 🟢 betyder bara att inga tydliga bluff-tecken hittades – det är <b>aldrig</b> en garanti och säger inget om coinen kommer stiga.</p>
  </div></div>`;
}
function skHistBlock() {
  if (!SK.hist.length) return '';
  const items = SK.hist.map((h, i) => {
    const dot = h.t === 'coin' ? `<i class="skdot" style="background:${(SK_V[h.v] || [0, 0, '#9a7b60'])[2]}"></i>` : '<span class="skw">👛</span>';
    const nm = h.t === 'coin' ? (h.sym || skShort(h.addr)) : skShort(h.addr);
    return `<button class="skh" data-skh="${i}">${dot}<span>${esc(nm)}</span></button>`;
  }).join('');
  return `<div class="sec">Senaste skanningar</div><div class="skhist">${items}<button class="skh skclr" id="skClr" aria-label="Rensa">✕</button></div>`;
}
function skCoinTab() {
  const r = SK.scan;
  return `<div class="card">
    <h3>🔍 Coin-skanner</h3>
    <p class="muted small" style="margin:6px 0 0">Klistra in en coins adress (<b>Solana</b>, eller <b>EVM</b> som Ethereum, Base och BNB) så får du marknadsdata och en bluff-koll med trafikljus.</p>
    <div class="field"><label for="skIn">Coin-adress</label><input id="skIn" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Klistra in adress här" value="${esc(SK.in)}"></div>
    <button class="bigbtn" id="skGo"${SK.busy ? ' disabled' : ''}>${SK.busy ? 'Skannar…' : 'Skanna coin'}</button>
  </div>
  ${SK.busy ? '<div class="skbusy"><i></i><i></i><i></i> Hämtar riktiga data…</div>' : ''}
  ${r ? skCoinResult(r) : ''}${skHistBlock()}`;
}
function skTokenRow(t) {
  const nm = t.name ? `${esc(t.name)} <span class="muted">(${esc(t.sym || '')})</span>` : 'Okänd token ' + skShort(t.mint);
  const amt = t.amount >= 1 ? nf(t.amount, 2) : nf(t.amount, 6);
  return `<div class="skrow"><div style="min-width:0"><b>${nm}</b><div class="muted small">${amt} st${t.price != null ? ' · ' + skUsd(t.price) + ' st' : ' · pris saknas'}</div></div><div class="skrr"><b>${t.usd != null ? skUsd(t.usd) : '–'}</b><button class="skmini" data-sks="${esc(t.mint)}">🔍 Skanna</button></div></div>`;
}
function skWalletResult(w) {
  if (w.bad) return '<div class="warn" style="margin-top:12px">Det där ser inte ut som en Solana-adress (32–44 tecken). Klistra in den <b>publika</b> adressen.</div>';
  if (!w.ok) return '<div class="warn" style="margin-top:12px">Kunde inte läsa wallet just nu (Jupiters gratis-tjänst svarade inte). Försök igen om en stund – inga värden hittas på.</div>';
  const dust = w.tokens.filter(t => t.usd != null && t.usd < 0.01), main = w.tokens.filter(t => !(t.usd != null && t.usd < 0.01));
  const sigs = w.sigs === null ? '<p class="muted small" style="margin:0">Kunde inte hämta transaktioner just nu.</p>'
    : !w.sigs.length ? '<p class="muted small" style="margin:0">Inga transaktioner hittades hos den gratis-server vi använder (den kan sakna äldre historik). Hela listan finns på Solscan nedan.</p>'
      : w.sigs.map(s => `<div class="skrow"><div style="min-width:0"><b>${s.err ? '❌ Misslyckades' : '✅ Lyckades'}</b><div class="muted small">${s.blockTime ? new Date(s.blockTime * 1000).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–'}</div></div><a class="skmini" href="https://solscan.io/tx/${esc(s.signature)}" target="_blank" rel="noopener">${esc(s.signature.slice(0, 6))}…</a></div>`).join('');
  return `<div class="npanel" style="margin-top:14px"><div class="nhead">WALLET · ${esc(skShort(w.addr))}</div><div class="nbody">
    <div class="nout"><div class="noutm">Totalt värde</div><div class="noutv" style="font-size:34px">${skUsd(w.totalUsd)}</div><div class="muted small" style="margin-top:6px">${money(w.totalUsd, other())}${w.unpriced ? ` · ${w.unpriced} token(s) saknar pris och räknas inte in` : ''}</div></div>
    <div class="sec">SOL</div>
    <div class="skrow"><div><b>${nf(w.sol, 4)} SOL</b><div class="muted small">${w.solUsd != null ? skUsd(w.solUsd) + ' st' : 'pris saknas'}</div></div><div class="skrr"><b>${w.solValUsd != null ? skUsd(w.solValUsd) : '–'}</b></div></div>
    <div class="sec">Tokens (${w.tokens.length})</div>
    ${w.metaErr ? '<p class="muted small" style="margin:0 0 6px">Namn kunde inte hämtas för alla tokens just nu.</p>' : ''}
    ${main.length ? main.map(skTokenRow).join('') : '<p class="muted small" style="margin:0">Inga tokens med värde hittades.</p>'}
    ${dust.length ? `<details class="chkd"><summary>${dust.length} småposter (under 0,01 USD)</summary>${dust.map(skTokenRow).join('')}</details>` : ''}
    ${w.cut > 0 ? `<p class="muted small">${w.cut} tokens till visas inte.</p>` : ''}
    ${w.emptyN ? `<p class="muted small" style="margin:8px 0 0">🧹 ${w.emptyN} tomma token-konton binder ≈ ${nf(w.emptySol, 3)} SOL som kan fås tillbaka om de stängs (görs i din wallet-app).</p>` : ''}
    <div class="sec">Senaste transaktioner</div>${sigs}
    <div class="links2"><a class="lbtn" href="https://solscan.io/account/${esc(w.addr)}" target="_blank" rel="noopener">🔎 Alla på Solscan</a></div>
    <div class="sec">Vinst/förlust och träffsäkerhet</div>
    <div class="info" style="margin:0">📉 <b>Finns inte gratis.</b> Att räkna ut en wallets vinst och andel vinstaffärer kräver betald data. Vi visar hellre ingenting än något påhittat.</div>
    <p class="muted small" style="margin:12px 0 0">Bara läsning – appen kan aldrig flytta pengar. Källor: Jupiter (saldon och priser), publicnode (transaktioner).</p>
  </div></div>`;
}
function skWalletTab() {
  const saved = (typeof G !== 'undefined' && G.wallet) || LS.get('lk_wallet', '');
  return `<div class="card"><h3>👛 Wallet-skanner (Solana)</h3>
    <p class="muted small" style="margin:6px 0 0">Klistra in en <b>publik</b> adress så ser du SOL, tokens och värdet i kronor. Du kan skanna vilken wallet som helst – även andras.</p>
    <div class="field"><label for="skW">Publik Solana-adress</label><input id="skW" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Klistra in adress här" value="${esc(SK.wIn)}"></div>
    <button class="bigbtn" id="skWGo"${SK.wBusy ? ' disabled' : ''}>${SK.wBusy ? 'Skannar…' : 'Skanna wallet'}</button>
    ${saved && SK.wIn !== saved ? '<button class="bigbtn ghost" id="skWMine">Använd min sparade wallet</button>' : ''}
    <div class="warn" style="margin:12px 0 0">🚫 Skriv <b>aldrig</b> in din seed phrase (12–24 ord) eller privata nyckel. Bara den publika adressen behövs.</div></div>
  ${SK.wBusy ? '<div class="skbusy"><i></i><i></i><i></i> Läser wallet…</div>' : ''}
  ${SK.wScan ? skWalletResult(SK.wScan) : ''}`;
}
/* ---- marknad ---- */
function skGauge(v) {
  const a = Math.PI * (1 - v / 100); const cx = 110, cy = 100, R = 84;
  const nx = cx + (R - 14) * Math.cos(a), ny = cy - (R - 14) * Math.sin(a);
  const seg = [[0, 25, '#ff4d3d'], [25, 45, '#ff9f43'], [45, 55, '#ffc400'], [55, 75, '#9bd36a'], [75, 100, '#3ccf8e']];
  const arc = (p0, p1) => { const a0 = Math.PI * (1 - p0 / 100), a1 = Math.PI * (1 - p1 / 100); return `M${cx + R * Math.cos(a0)} ${cy - R * Math.sin(a0)} A${R} ${R} 0 0 1 ${cx + R * Math.cos(a1)} ${cy - R * Math.sin(a1)}`; };
  return `<svg viewBox="0 0 220 120" class="skgauge" role="img" aria-label="Fear and Greed ${v} av 100">${seg.map(s => `<path d="${arc(s[0], s[1])}" stroke="${s[2]}" stroke-width="12" fill="none" opacity=".85"/>`).join('')}<line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="6" fill="#ff8c3a"/><text x="${cx}" y="${cy - 30}" text-anchor="middle" fill="#ffb066" font-size="30" font-weight="800" font-family="ui-monospace,Menlo,monospace">${v}</text></svg>`;
}
function skMarketTab() {
  const m = SK.mk;
  if (!m) return `<div class="skbusy"><i></i><i></i><i></i> Hämtar marknaden…</div>`;
  let fng = '';
  if (m.fng) {
    const n = m.fng[0]; const hist = m.fng.slice().reverse();
    const bars = hist.map(h => { const col = h.v < 25 ? '#ff4d3d' : h.v < 45 ? '#ff9f43' : h.v < 55 ? '#ffc400' : h.v < 75 ? '#9bd36a' : '#3ccf8e'; return `<div class="skbar"><i style="height:${Math.max(4, h.v)}%;background:${col}"></i><small>${new Date(h.t).toLocaleDateString('sv-SE', { weekday: 'short', timeZone: 'UTC' }).slice(0, 2)}</small></div>`; }).join('');
    fng = `<div class="npanel"><div class="nhead">FEAR &amp; GREED</div><div class="nbody" style="text-align:center">${skGauge(n.v)}<div class="skfng"><b>${esc(SK_FNG_SV[n.c] || n.c)}</b></div><p class="muted small" style="margin:4px 0 0">0 = extrem rädsla, 100 = extrem girighet. Igår: ${m.fng[1] ? m.fng[1].v : '–'} · för en vecka sedan: ${m.fng[7] ? m.fng[7].v : '–'}</p><div class="skbars">${bars}</div></div></div>`;
  } else fng = `<div class="warn">Fear &amp; Greed gick inte att hämta just nu (Alternative.me svarade inte).</div>`;
  let gl = '';
  if (m.gl && m.gl.mcap) {
    const g = m.gl; const btc = g.btc || 0, eth = g.eth || 0, oth = Math.max(0, 100 - btc - eth);
    gl = `<div class="npanel"><div class="nhead">HELA KRYPTOMARKNADEN</div><div class="nbody">
      <div class="stats"><div class="st"><small>Börsvärde</small><b>${skBig(g.mcap)}</b></div><div class="st"><small>Volym 24 h</small><b>${skBig(g.vol)}</b></div><div class="st"><small>Marknad 24 h</small><b>${g.chg == null ? '–' : pct(g.chg)}</b></div></div>
      <div class="sec">Dominans</div>
      <div class="skdom"><i style="width:${btc}%;background:#ff8c3a"></i><i style="width:${eth}%;background:#5aa9ff"></i><i style="width:${oth}%;background:#6b5a4a"></i></div>
      <div class="skleg"><span><i style="background:#ff8c3a"></i>BTC ${nf(btc, 1)} %</span><span><i style="background:#5aa9ff"></i>ETH ${nf(eth, 1)} %</span><span><i style="background:#6b5a4a"></i>Övriga ${nf(oth, 1)} %</span></div>
      <p class="muted small" style="margin:10px 0 0">Dominans = hur stor del av hela marknadens värde som är Bitcoin respektive Ethereum. Hög BTC-dominans betyder ofta att folk vågar mindre på små coins.</p>
      ${g.coins ? `<div class="chips" style="margin-top:8px"><span class="chip">${nf(g.coins, 0)} aktiva coins</span></div>` : ''}
    </div></div>`;
  } else gl = `<div class="warn">Marknadsdata (dominans, börsvärde, volym) gick inte att hämta just nu – CoinGecko svarade inte. Försök igen om en stund.</div>`;
  return `${fng}${gl}<button class="bigbtn ghost" id="skMk"${SK.mkBusy ? ' disabled' : ''}>${SK.mkBusy ? 'Hämtar…' : '↻ Uppdatera'}</button><p class="muted small" style="margin:10px 2px 0">Hämtat ${new Date(m.at).toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' })}. Källor: Alternative.me och CoinGecko.</p>`;
}
function skGrafTab() {
  return `<div class="card"><h3>📈 Graf-analys</h3>
    <p style="margin:10px 0 0;font-size:16px;line-height:1.5">📸 <b>Ta en skärmdump på grafen och skicka den till Chief i chatten.</b></p>
    <p class="muted small" style="margin:10px 0 0">Chief tittar på grafen och berättar vad han ser: trend, nivåer där priset ofta vänder och vad som är värt att vara försiktig med. Skriv gärna vilken coin det är och hur lång tid grafen visar (t.ex. 1 timme eller 1 dag).</p>
    <div class="info" style="margin:12px 0 0">Ingen AI är inbyggd i appen – därför kostar det ingenting extra och inget skickas till någon utomstående tjänst.</div>
    <div class="skstep"><b>1.</b> Öppna grafen i DexScreener (tryck på "📊 DexScreener" i Coin-skannern).</div>
    <div class="skstep"><b>2.</b> Ta en skärmdump (sidoknapp + volym upp).</div>
    <div class="skstep"><b>3.</b> Skicka bilden till Chief i chatten.</div>
    <p class="muted small" style="margin:12px 0 0">En graf visar bara det som har hänt. Ingen kan förutsäga vad som händer härnäst.</p></div>`;
}
function vSkanna() {
  const tabs = [['coin', '🔍 Coin'], ['wallet', '👛 Wallet'], ['marknad', '🌡️ Marknad'], ['graf', '📈 Graf']];
  const body = SK.tab === 'wallet' ? skWalletTab() : SK.tab === 'marknad' ? skMarketTab() : SK.tab === 'graf' ? skGrafTab() : skCoinTab();
  return `<div class="neon skanna"><div class="nstrip"><div class="nstrip-l"><span class="nstrip-k">LEJON SKANNER</span><span class="ndot">·</span><span>4 VERKTYG</span></div><div class="nstrip-r"><span class="nstrip-paper">GRATIS</span><span class="ndot">·</span><span>INGA NYCKLAR</span></div></div><h2>Skanna</h2>
    <div class="pills" id="skpills">${tabs.map(t => `<button data-skt="${t[0]}" class="${SK.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
    ${body}
    <div class="info" style="margin-top:14px">ℹ️ Endast information, ingen finansiell rådgivning. Skannern kan missa bluffar och nya coins kan ändra sig på minuter. Den ber aldrig om nycklar och kan aldrig flytta dina pengar.</div></div>`;
}
function skRender() {
  if (S.view !== 'skanna') return;
  const a = document.activeElement; const id = a && a.id; const val = a && a.value;
  render(true);
  if (id && (id === 'skIn' || id === 'skW')) { const el = document.getElementById(id); if (el && val != null) { el.value = val; } }
}
function skSwitch(tab) {
  SK.tab = tab; LS.set('lk_sktab', tab);
  if (tab === 'marknad' && (!SK.mk || Date.now() - SK.mk.at > 300000)) skLoadMarket();
  skRender(false);
}
/* Länk: #skanna/ADRESS (t.ex. från Memecoin-fliken) öppnar skannern och skannar direkt */
function skOpenMint(mint) { SK.tab = 'coin'; SK.in = mint; if (S.view !== 'skanna') { S.view = 'skanna'; LS.set('lk_view', 'skanna'); } try { history.replaceState(null, '', location.pathname + location.search + '#skanna'); } catch (e) { /* ignorera */ } window.scrollTo(0, 0); skScanCoin(mint); }
function skHash() {
  const m = /^#skanna\/([A-Za-z0-9]{20,64})$/.exec(location.hash || '');
  if (m) skOpenMint(m[1]);
}
skHash();
window.addEventListener('hashchange', skHash);
if (SK.tab === 'coin') { const t = LS.get('lk_sktab', 'coin'); if (t === 'wallet' || t === 'marknad' || t === 'graf') SK.tab = t; }
if (SK.tab === 'marknad') skLoadMarket();

document.addEventListener('click', e => {
  if (S.view !== 'skanna') return;
  const t = e.target;
  const pill = t.closest('#skpills button'); if (pill) return skSwitch(pill.dataset.skt);
  if (t.closest('#skGo')) { const v = $('#skIn').value; return skScanCoin(v); }
  if (t.closest('#skWGo')) { return skScanWallet($('#skW').value); }
  if (t.closest('#skWMine')) { const s = (typeof G !== 'undefined' && G.wallet) || LS.get('lk_wallet', ''); SK.wIn = s; return skScanWallet(s); }
  if (t.closest('#skMk')) { SK.mk = null; skLoadMarket(); return skRender(true); }
  if (t.closest('#skClr')) { SK.hist = []; LS.set('lk_skanna', []); return skRender(true); }
  const h = t.closest('[data-skh]'); if (h) { const it = SK.hist[+h.dataset.skh]; if (!it) return; if (it.t === 'wallet') { SK.tab = 'wallet'; return skScanWallet(it.addr); } SK.tab = 'coin'; return skScanCoin(it.addr); }
  const s = t.closest('[data-sks]'); if (s) { SK.tab = 'coin'; window.scrollTo(0, 0); return skScanCoin(s.dataset.sks); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || S.view !== 'skanna') return;
  if (e.target.id === 'skIn') skScanCoin(e.target.value); else if (e.target.id === 'skW') skScanWallet(e.target.value);
});
document.addEventListener('input', e => { if (e.target.id === 'skIn') SK.in = e.target.value; if (e.target.id === 'skW') SK.wIn = e.target.value; });
