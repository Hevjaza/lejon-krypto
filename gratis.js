/* 🎁 Gratis – hitta riktig gratis crypto tryggt. Bara läsning: appen ber aldrig om seed phrase eller nyckel,
   signerar och skickar aldrig något och hämtar inget automatiskt. Wallet-adressen (publik) sparas bara på telefonen. */
'use strict';
const GRATIS_URLS = ['https://raw.githubusercontent.com/Hevjaza/lejon-krypto/gratis-data/gratis.json', 'gratis.json'];
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const HOLD_URL = 'https://lite-api.jup.ag/ultra/v1/holdings/';
const RPCS = ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'];
const TOKEN_PROGS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const KNOWN = { 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'USDC', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': 'USDT', 'So11111111111111111111111111111111111111112': 'wSOL' };
const G = { items: null, upd: null, f: 'aktiva', wallet: LS.get('lk_wallet', ''), scan: null, scanning: false, edit: false };

/* Länk med ?wallet=ADRESS sparar adressen på telefonen (bara publik adress godtas) och öppnar Gratis-fliken */
(function () {
  try {
    const q = new URLSearchParams(location.search).get('wallet');
    if (q && B58.test(q.trim())) { G.wallet = q.trim(); LS.set('lk_wallet', G.wallet); S.view = 'gratis'; LS.set('lk_view', 'gratis'); }
    if (q != null) history.replaceState(null, '', location.pathname + location.hash);
    if (location.hash === '#gratis') { S.view = 'gratis'; }
  } catch (e) { /* ignorera */ }
})();

async function loadGratis() {
  for (const u of GRATIS_URLS) {
    try {
      const r = await fetch(u + (u.startsWith('http') ? '' : '?t=' + Date.now()), { cache: 'no-store' });
      if (!r.ok) continue;
      const j = await r.json();
      if (j && j.app === 'Lejon Krypto Gratis' && Array.isArray(j.items) && (!G.upd || j.updated >= G.upd)) { G.items = j.items; G.upd = j.updated; }
    } catch (e) { /* prova nästa */ }
  }
  if (S.data && S.view === 'gratis') render(true);
}

/* ---------- plånboksläsning (publik Solana-RPC, bara läsning) ---------- */
async function rpc(method, params) {
  let last;
  for (const u of RPCS) {
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      const j = await r.json();
      if (j.error) { last = new Error(j.error.message); continue; }
      return j.result;
    } catch (e) { last = e; }
  }
  throw last || new Error('RPC');
}
const RISK_SV = { 'Mint Authority still enabled': 'skaparen kan göra fler tokens', 'Freeze Authority still enabled': 'skaparen kan frysa din token', 'Permanent Control Enabled': 'skaparen har permanent kontroll', 'Large Amount of LP Unlocked': 'likviditeten är inte låst', 'Low Liquidity': 'väldigt lite pengar i handeln', 'Single holder ownership': 'en enda plånbok äger det mesta', 'High ownership': 'få plånböcker äger det mesta', 'Top 10 holders high ownership': 'tio plånböcker äger det mesta', 'Copycat token': 'kopia av en annan token', 'Low amount of LP Providers': 'få som bidrar med likviditet', 'Creator history of rugged tokens': 'skaparen har gjort bluff-tokens förut', 'Transfer hook': 'har dold överföringsregel' };
const sv = a => a.map(n => RISK_SV[n] || n);
const jget = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };

async function inspectToken(t) {
  const [dx, rc] = await Promise.all([
    jget('https://api.dexscreener.com/tokens/v1/solana/' + t.mint).catch(() => null),
    jget('https://api.rugcheck.xyz/v1/tokens/' + t.mint + '/report/summary').catch(() => null)
  ]);
  const pair = Array.isArray(dx) && dx.length ? dx.slice().sort((a, b) => ((b.liquidity || {}).usd || 0) - ((a.liquidity || {}).usd || 0))[0] : null;
  const risks = (rc && rc.risks) || [];
  const danger = risks.filter(r => r.level === 'danger').map(r => r.name);
  const warn = risks.filter(r => r.level === 'warn').map(r => r.name);
  const liq = pair && pair.liquidity ? pair.liquidity.usd || 0 : 0;
  let verdict, why = [];
  if (danger.length) { verdict = 'rod'; why = sv(danger); }
  else if (!pair) { verdict = 'rod'; why = ['Hittar ingen handel med den – den går troligen inte att sälja']; }
  else if (!rc) { verdict = 'gul'; why = ['Bluff-koll gick inte att hämta just nu']; }
  else if (liq < 2000 || warn.length) { verdict = 'gul'; why = sv(warn).concat(liq < 2000 ? ['Väldigt lite pengar i handeln (' + big(liq, 'USD') + ')'] : []); }
  else verdict = 'gron';
  const usd = pair && pair.priceUsd ? t.amount * parseFloat(pair.priceUsd) : null;
  return Object.assign(t, { name: pair ? pair.baseToken.name : null, sym: pair ? pair.baseToken.symbol : null, usd, liq, verdict, why });
}

async function scanWallet() {
  if (!B58.test(G.wallet) || G.scanning) return;
  G.scanning = true; G.scan = null; render(true);
  try {
    /* Jupiters öppna, nyckelfria konto-API (bara läsning). Den Solana-RPC som finns gratis stoppar anrop från webbsidor
       när det gäller token-listor, så den används bara som reserv för SOL-saldot. */
    let j = null;
    for (let k = 0; k < 2 && !j; k++) {
      try { j = await jget(HOLD_URL + G.wallet); } catch (e) { await new Promise(r => setTimeout(r, 1500)); }
    }
    let sol, accs = [], tokensOk = !!j;
    if (j && j.tokens) {
      sol = parseFloat(j.uiAmountString || j.uiAmount || '0');
      for (const [mint, list] of Object.entries(j.tokens)) for (const a of list) accs.push({ mint, amt: parseFloat(a.uiAmountString || '0'), lam: parseInt(a.lamports || '0', 10) });
    } else {
      const bal = await rpc('getBalance', [G.wallet]); sol = bal.value / 1e9;
    }
    const byMint = {}; let emptyN = 0, emptyLam = 0;
    for (const a of accs) {
      if (!(a.amt > 0)) { emptyN++; emptyLam += a.lam; continue; }
      byMint[a.mint] = byMint[a.mint] || { mint: a.mint, amount: 0 }; byMint[a.mint].amount += a.amt;
    }
    const toks = Object.values(byMint); const known = toks.filter(t => KNOWN[t.mint]).map(t => Object.assign(t, { sym: KNOWN[t.mint], verdict: 'gron', known: true }));
    let unk = toks.filter(t => !KNOWN[t.mint]); const extra = Math.max(0, unk.length - 20); unk = unk.slice(0, 20);
    const done = [];
    for (let k = 0; k < unk.length; k += 5) done.push(...await Promise.all(unk.slice(k, k + 5).map(inspectToken)));
    G.scan = { sol, tokensOk, tokens: known.concat(done), emptyN, emptySol: emptyLam / 1e9, extra, at: new Date().toISOString() };
  } catch (e) {
    G.scan = { err: true };
  }
  G.scanning = false; if (S.view === 'gratis') render(true);
}

/* ---------- utseende ---------- */
const short = a => a.slice(0, 4) + '…' + a.slice(-4);
const solUsd = () => { const c = coin('solana'); return c && c.usd ? c.usd : null; };
const KIND = { gratis: ['Gratis', 'r-stor'], villkor: ['Gratis – om du uppfyller villkoret', 'r-stor'], van: ['Kräver en kompis', 'r-mellan'], pengar: ['Kräver pengar', 'r-tidig'], info: ['Verktyg / tips', 'c-ex'], slut: ['Slut', ''] };
const GST = { aktiv: ['🟢 Aktiv', 'r-stor'], kommande: ['🟡 Kommande', 'r-mellan'], slut: ['⚫ Slut', ''] };
const VERD2 = { rod: ['🔴 Rör inte', 'r-tidig'], gul: ['🟡 Var försiktig', 'r-mellan'], gron: ['🟢 Inga bluff-tecken', 'r-stor'] };

function gItems() {
  const t = new Date().toISOString().slice(0, 10);
  return (G.items || []).map(i => (i.ends && i.ends < t && i.status !== 'slut') ? Object.assign({}, i, { status: 'slut', kind: 'slut' }) : i);
}
function solLine(sol) {
  const u = solUsd(); const val = u ? ` (≈ ${money(sol * u)})` : '';
  const msg = sol < 0.003
    ? 'Det räcker oftast till avgiften för att hämta något (några tusendels SOL), men inte till att ta emot flera nya coins: varje nytt coin du tar emot kostar ca 0,002 SOL i en sorts deposition.'
    : 'Det räcker till avgifter för att hämta saker. Varje nytt coin du tar emot kostar ca 0,002 SOL i deposition.';
  return `<b>${nf(sol, 4)} SOL</b>${val}<p class="muted small" style="margin:6px 0 0">⛽ Att hämta något kräver lite SOL för avgift. ${msg}</p>`;
}
function tokenRow(t) {
  const v = VERD2[t.verdict] || VERD2.gul;
  const nm = t.known ? t.sym : (t.name ? `${esc(t.name)} (${esc(t.sym || '')})` : 'Okänd token ' + short(t.mint));
  const amt = t.amount >= 1 ? nf(t.amount, 2) : nf(t.amount, 6);
  const warn = t.verdict === 'rod' ? `<div class="warn" style="margin:8px 0 0">🔴 <b>Rör inte – klicka inte på länkar, försök inte sälja.</b> ${t.why.length ? 'Varför: ' + esc(t.why.join(', ')) + '.' : ''} Sådana tokens kan vara bluff som vill få dig att godkänna något farligt.</div>`
    : t.verdict === 'gul' ? `<p class="muted small" style="margin:8px 0 0">${esc(t.why.join(', '))}. Har du inte köpt den själv: rör den inte och klicka inte på länkar kopplade till den.</p>` : '';
  return `<div class="card" style="margin-bottom:8px"><div class="row"><div style="min-width:0"><b>${nm}</b><div class="muted small">${amt} st${t.usd != null ? ' · värde ≈ ' + money(t.usd) : ''}</div></div><span class="chip ${v[1]}" style="flex:none">${v[0]}</span></div>${warn}</div>`;
}
function walletCard() {
  const w = G.wallet; const ok = B58.test(w);
  if (!ok || G.edit) {
    return `<div class="card"><h3>👛 Din Phantom-wallet (Solana)</h3>
      <p class="muted small" style="margin:6px 0 0">Klistra in din <b>publika adress</b> (lämna fältet tomt och spara för att ta bort den). Den är ofarlig att dela och sparas bara på din telefon. Appen kan bara <b>läsa</b> – den kan aldrig flytta pengar.</p>
      <div class="field"><label for="gwI">Publik Solana-adress</label><input id="gwI" type="text" inputmode="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="t.ex. 7xKX…" value="${esc(w)}"></div>
      <p class="muted small" id="gwErr" style="color:var(--red);margin:6px 0 0"></p>
      <button class="bigbtn" id="gwSave">Spara och kolla</button>
      ${ok ? '<button class="bigbtn ghost" id="gwCancel">Avbryt</button>' : ''}
      <div class="warn" style="margin:12px 0 0">🚫 Skriv <b>aldrig</b> in din seed phrase (12–24 ord) eller privata nyckel här eller på någon sajt. Den här appen frågar aldrig efter dem.</div></div>`;
  }
  let body;
  if (G.scanning) body = '<p class="muted" style="margin:10px 0 0">Läser din wallet och bluff-kollar tokens…</p>';
  else if (!G.scan) body = '<button class="bigbtn" id="gwScan">Kolla min wallet</button>';
  else if (G.scan.err) body = '<div class="empty" style="padding:14px 4px">Kunde inte läsa wallet just nu (publika Solana-servrar är ibland fulla). Försök igen om en stund.</div><button class="bigbtn" id="gwScan">Försök igen</button>';
  else {
    const s = G.scan; const unk = s.tokens.filter(t => !t.known); const kn = s.tokens.filter(t => t.known);
    const reds = unk.filter(t => t.verdict === 'rod').length;
    body = `<div class="sec" style="margin-top:14px">SOL</div>${solLine(s.sol)}
      <div class="sec">Tokens du äger</div>
      ${!s.tokensOk ? '<p class="muted small" style="margin:0">Det gick inte att läsa din token-lista just nu – bara SOL-saldot visas. Försök igen om en stund.</p>' : ''}
      ${s.tokens.length ? unk.concat(kn).sort((a, b) => ['rod', 'gul', 'gron'].indexOf(a.verdict) - ['rod', 'gul', 'gron'].indexOf(b.verdict)).map(tokenRow).join('') : (s.tokensOk ? '<p class="muted" style="margin:0">Inga tokens med saldo hittades – bara SOL.</p>' : '')}
      ${s.extra ? `<p class="muted small">Plus ${s.extra} till som inte kollades.</p>` : ''}
      ${reds ? `<div class="warn">🔴 ${reds} token${reds > 1 ? 's' : ''} ser ut som bluff. <b>Rör inte, klicka inte på länkar, försök inte sälja.</b></div>` : (unk.length ? '' : '<p class="txt up" style="margin:6px 0 0">Inga okända tokens – inget skräp i wallet. 👍</p>')}
      ${s.emptyN ? `<div class="info" style="margin-top:10px">💡 Du har <b>${s.emptyN} tomma token-konton</b> där ca <b>${nf(s.emptySol, 3)} SOL</b>${solUsd() ? ' (≈ ' + money(s.emptySol * solUsd()) + ')' : ''} ligger låst i deposition. Det är dina pengar. Phantom har ingen knapp för att få tillbaka dem, och verktyg som gör det kräver att du godkänner en transaktion. <b>Gör inget själv – fråga Lejon först.</b></div>` : ''}
      <p class="muted small" style="margin:10px 0 0">Kollat ${ago(s.at)} · Källor: Jupiter (wallet-läsning), DexScreener, RugCheck. Grönt betyder bara att inga bluff-tecken hittades – inte att den är värd något.</p>
      <button class="bigbtn ghost" id="gwScan">↻ Kolla igen</button>`;
  }
  return `<div class="card"><div class="row"><h3>👛 Din wallet</h3><span class="chip">${short(w)}</span></div>${body}
    <button class="bigbtn ghost" id="gwEdit" style="margin-top:8px">Byt adress / ta bort</button>
    <p class="muted small" style="margin:8px 0 0">Bara läsning – appen kan aldrig flytta pengar eller godkänna något åt dig.</p></div>`;
}
const BLUFF = [
  'Ingen riktig airdrop ber dig skriva din <b>seed phrase</b> eller privata nyckel. Aldrig.',
  'Du ska <b>aldrig betala</b> för att få gratis crypto. Ber de om pengar i förväg är det bluff.',
  'En token som dök upp i din wallet utan att du bett om den är nästan alltid bluff. <b>Klicka inte på länken, sälj inte, godkänn inget.</b>',
  '"Skriv din wallet-adress och dela inlägget så får du X" är ett klassiskt lockbete. Riktiga projekt gör inte så.',
  'Att <b>kolla</b> om du har något kräver aldrig en signatur. Ber en sida dig godkänna en transaktion för att kolla: stäng den.',
  'Gå bara till projektets egen officiella sida. Skriv adressen själv, eller använd länkarna här. Aldrig länkar från DM, mejl, kommentarer eller reklam.',
  'Läs alltid förhandsvisningen i Phantom. Hämtar du något ska du FÅ saker, och inget ska lämna din wallet.',
  'Om det låter för bra för att vara sant, är det bluff. Är du osäker: fråga Lejon innan du trycker.'
];
function gCard(i) {
  const k = KIND[i.kind] || KIND.info, s = GST[i.status] || GST.aktiv;
  const dead = i.link_ok === false;
  return `<div class="card"><div class="row" style="align-items:flex-start"><h3 style="min-width:0">${esc(i.name)}</h3></div>
    <div class="chips" style="margin:8px 0"><span class="chip ${s[1]}">${s[0]}</span><span class="chip ${k[1]}">${k[0]}</span><span class="chip c-chain">⛓ ${esc(i.chain)}</span>${i.ends ? `<span class="chip">⏰ till ${when(i.ends + 'T12:00:00')}</span>` : ''}</div>
    <p style="margin:0 0 8px;font-size:14px">${esc(i.summary)}</p>
    ${i.status !== 'slut' ? `<ol class="gsteps">${i.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
    <div class="stats"><div class="st"><small>Kostnad</small><b style="font-size:12.5px;white-space:normal">${esc(i.cost)}</b></div><div class="st"><small>Insats</small><b style="font-size:12.5px;white-space:normal">${esc(i.effort)}</b></div></div>`
    : `<ul class="gsteps nolist">${i.steps.map(t => `<li>⚠️ ${esc(t)}</li>`).join('')}</ul>`}
    ${dead ? '<div class="warn" style="margin:8px 0 0">⚠️ Länken svarar inte just nu. Använd den inte förrän listan uppdaterats.</div>' : ''}
    <div class="links2"><a class="lbtn gold" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">🔗 ${esc(i.link_label)}</a></div>
    <p class="muted small" style="margin:8px 0 0">Kollad ${when(i.verified + 'T12:00:00')} · Källa: <a href="${esc(i.source.url)}" target="_blank" rel="noopener noreferrer">${esc(i.source.label)}</a>${i.link_ok === null ? ' · Länken gick inte att testa automatiskt (sajten stoppar robotar).' : ''}</p></div>`;
}
function vGratis() {
  const items = gItems();
  const F = [['aktiva', '🟢 Aktiva'], ['gratis', 'Gratis'], ['pengar', 'Kräver pengar/vän'], ['slut', 'Slut / bluff']];
  const pass = { aktiva: i => i.status !== 'slut', gratis: i => i.status !== 'slut' && ['gratis', 'villkor', 'info'].includes(i.kind), pengar: i => i.status !== 'slut' && ['pengar', 'van'].includes(i.kind), slut: i => i.status === 'slut' }[G.f] || (() => true);
  const list = items.filter(pass);
  const stale = G.upd && (Date.now() - new Date(G.upd)) > 3 * 86400000;
  return `<h2>Gratis crypto 🎁</h2><p class="lead">Äkta chanser att få gratis crypto – kollade mot officiella sidor. Inget auto-hämtande, bara läsning.</p>
  <div class="info">💬 <b>Ärligt:</b> riktigt gratis crypto utan att äga något är sällsynt. De flesta "gratis"-erbjudanden kräver att du redan varit med, har en kompis eller sätter in pengar. Det står tydligt på varje kort. Kolla alltid "Kostnad".</div>
  ${walletCard()}
  <div class="sec">Lista</div>
  <div class="pills" id="gpills">${F.map(([k, t]) => `<button data-g="${k}" class="${G.f === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  ${G.items ? (list.length ? list.map(gCard).join('') : '<div class="empty">Inget här just nu.</div>') : '<div class="empty">Hämtar listan…</div>'}
  <p class="muted small" style="margin:0 2px 12px">${G.upd ? 'Länkarna kollades ' + ago(G.upd) + '. ' : ''}Listan görs för hand och kontrolleras mot källan. Inget är fabricerat, men saker ändras: kolla alltid datum på officiella sidan.${stale ? ' <b style="color:var(--org)">Listan har inte uppdaterats på några dagar. Dubbelkolla datum.</b>' : ''}</p>
  <div class="sec">🛡️ Hur man undviker bluff</div>
  <div class="card"><ul class="chk">${BLUFF.map(t => `<li><span style="color:var(--org)">!</span> ${t}</li>`).join('')}</ul></div>`;
}

document.addEventListener('click', e => {
  const t = e.target; if (S.view !== 'gratis') return;
  const gp = t.closest('#gpills button'); if (gp) { G.f = gp.dataset.g; return render(true); }
  if (t.closest('#gwScan')) return scanWallet();
  if (t.closest('#gwEdit')) { G.edit = true; return render(true); }
  if (t.closest('#gwCancel')) { G.edit = false; return render(true); }
  if (t.closest('#gwSave')) {
    const v = ($('#gwI').value || '').trim();
    if (v === '') { G.wallet = ''; LS.set('lk_wallet', ''); G.edit = false; G.scan = null; toast('Adressen är borttagen från telefonen'); return render(true); }
    if (!B58.test(v)) { $('#gwErr').textContent = v.split(/\s+/).length > 3 ? 'Det där ser ut som ord, kanske en seed phrase. Skriv ALDRIG in den. Radera och klistra in den publika adressen (32–44 tecken).' : 'Adressen ser inte rätt ut. En Solana-adress är 32–44 tecken långa, bara bokstäver och siffror.'; return; }
    G.wallet = v; LS.set('lk_wallet', v); G.edit = false; G.scan = null; render(true); return scanWallet();
  }
});
loadGratis();
if (B58.test(G.wallet)) { const iv = setInterval(() => { if (S.data) { clearInterval(iv); if (S.view === 'gratis') scanWallet(); } }, 300); }
