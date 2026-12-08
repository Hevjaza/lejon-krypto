/* Lejon Bot – PAPER ONLY. Ingen plånbok, inga nycklar, inga köp/sälj-knappar. Läser bara memecoin.json från grenen memecoin-data. */
'use strict';
const API = 'https://api.github.com/repos/Hevjaza/lejon-krypto/contents/memecoin.json?ref=memecoin-data';
const RAW = 'https://raw.githubusercontent.com/Hevjaza/lejon-krypto/memecoin-data/memecoin.json';
const LIVE = ['a3', 'blixt', 'sniper'];
const BNAME = { a3: 'PumpGrok A-3', blixt: 'Blixt', sniper: 'Sniper', alla: 'Alla tre' };
const Q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { d: null, sel: 'a3', usd: null, seen: null, tab: 'open', rwin: '24h', first: true, usdMode: false, polled: 0 };
const fmt = (x, n = 3) => (x == null || isNaN(x)) ? '–' : Number(x).toLocaleString('sv-SE', { minimumFractionDigits: n, maximumFractionDigits: n });
const sgn = (x, n = 3) => (x > 0 ? '+' : x < 0 ? '−' : '') + fmt(Math.abs(x), n);
const ts = s => Date.parse(s);
const TZ = 'Europe/Stockholm';
const hm = t => new Date(t).toLocaleTimeString('sv-SE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const dm = t => new Date(t).toLocaleString('sv-SE', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const hms = t => new Date(t).toLocaleTimeString('sv-SE', { timeZone: TZ });
const COLORS = ['#5b4bd6', '#f0a020', '#22b3a6', '#e2453c', '#3b7be8', '#e0559b', '#7a8b2c', '#8a5cf0'];
const colOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
const av = s => `<span class="av" style="background:${colOf(s)}">${esc(String(s || '?').replace(/^\$/, '').charAt(0).toUpperCase())}</span>`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const REASONS = [
  [/LP measurably removable\/unlocked/i, 'likviditeten kan dras tillbaka (olåst LP)'],
  [/launch factory/i, 'lanseringsfabrik (samma skapare, många coins)'],
  [/extreme (early|launch) bundle/i, 'misstänkt bundle (få plånböcker äger nästan allt)'],
  [/dev buy share/i, 'utvecklaren köpte för stor andel'],
  [/metadata missing/i, 'saknar metadata'],
  [/name\/symbol blacklist/i, 'svartlistat namn'],
  [/mint authority active/i, 'kan skapa fler tokens'],
  [/deployer has .* prior launches/i, 'skaparen har gamla döda lanseringar'],
  [/dangerous Token-2022/i, 'farlig token-funktion'],
  [/first-block bundle/i, 'bundle i första blocket'],
  [/top-# ex-pool/i, 'för få ägare håller nästan allt'],
  [/no traction after delay/i, 'ingen fart efter väntan'],
  [/already pumped/i, 'har redan rusat'],
  [/no slot: max (\d+) buys\/hour/i, 'max köp per timme nått'],
  [/no slot: daily loss limit/i, 'dagens förlustgräns nådd'],
  [/bundling not measurable/i, 'kunde inte mäta bundle'],
];
const sv = t => { for (const [re, s] of REASONS) if (re.test(t)) return s; return t; };
const tokLinks = p => `<a href="https://dexscreener.com/solana/${esc(p.pair || p.mint)}" target="_blank" rel="noopener">DexScreener ↗</a><a href="https://pump.fun/coin/${esc(p.mint)}" target="_blank" rel="noopener">pump.fun ↗</a>`;

/* ---------- robot-ikon ---------- */
const robot = (c, s = 22) => `<svg class="rob" width="${s}" height="${s}" viewBox="0 0 24 24"><line x1="12" y1="2" x2="12" y2="5" stroke="${c}" stroke-width="1.6"/><circle cx="12" cy="2" r="1.6" fill="${c}"/><rect x="3" y="5" width="18" height="15" rx="6" fill="${c}"/><circle cx="8.6" cy="12" r="1.9" fill="#fff"/><circle cx="15.4" cy="12" r="1.9" fill="#fff"/><rect x="9" y="16" width="6" height="1.4" rx=".7" fill="#fff" opacity=".7"/></svg>`;

/* ---------- toasts ---------- */
const toastQ = []; let toastBusy = false, toastReady = false;
function toast(title, sub, who) {
  toastQ.push({ title, sub, who }); if (!toastBusy && toastReady) runToasts();
}
async function runToasts() {
  toastBusy = true;
  while (toastQ.length) {
    const x = toastQ.shift(); const el = document.createElement('div'); el.className = 'toast';
    el.innerHTML = `<img src="icon-192.png" alt=""><div class="tx"><div class="tt">${esc(x.title)}</div><div class="ts">${esc(x.sub)}</div></div>${x.who ? av(x.who) : ''}`;
    $('toasts').appendChild(el); await sleep(30); el.classList.add('in'); if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) {}
    await sleep(toastQ.length > 2 ? 1500 : 3600); el.classList.add('out'); await sleep(450); el.remove();
  }
  toastBusy = false;
}

/* ---------- start: terminal + anslut ---------- */
const TERM = [['PumpGrok · Blixt · Sniper', '3 botar'], ['› PumpGrok A-3', 'paper'], ['› Blixt (momentum)', 'paper'], ['› Sniper (nya lanseringar)', 'paper'], ['› rug-filter (SAFETY)', 'filter']];
async function launch() {
  const term = $('term'); const fill = $('barfill'), pct = $('pct');
  const skip = Q.get('s') === 'dash' || Q.get('s') === 'recap' || Q.get('s') === 'roster' || sessionStorage.getItem('lb_ok');
  if (Q.get('s') === 'roster') { $('launch').classList.add('hidden'); showRoster(true); return; }
  if (skip) { $('launch').classList.add('hidden'); showMain(); return; }
  const quick = Q.get('s') === 'connect';
  for (let i = 0; i < TERM.length; i++) {
    const ln = document.createElement('div'); ln.className = 'ln'; ln.innerHTML = `<span class="cur"></span><b>${esc(TERM[i][1])}</b>`;
    term.appendChild(ln); const sp = ln.firstChild; const txt = TERM[i][0]; if (i === 0) sp.style.color = '#b0b0aa';
    if (quick) sp.textContent = txt; else for (let k = 1; k <= txt.length; k++) { sp.textContent = txt.slice(0, k); await sleep(16); }
    sp.classList.remove('cur'); const p = Math.round((i + 1) / TERM.length * 100); fill.style.width = p + '%'; pct.textContent = p + '%';
    if (!quick) await sleep(190);
  }
  await sleep(quick ? 50 : 400);
  document.querySelector('.launch-in').classList.add('dim'); $('connect').classList.add('rise');
  if (Q.get('s') === 'connect') return;
  if (Q.get('auto') === '1') { await sleep(1800); $('connectBtn').click(); }
}
async function showRoster(stay) {
  for (let i = 0; i < 40 && !S.d; i++) await sleep(100);
  const R = $('roster'); R.classList.remove('hidden'); R.classList.remove('out');
  const A = (S.d && S.d.agents) || {}; const live = id => { const a = A[id]; return a && ageS(a.heartbeat_utc || a.last_run_utc) < (id === 'a3' ? 780 : 180); };
  $('rmeta').textContent = '3 botar · 5 agenter · papper';
  const C = [['PumpGrok A-3', 'bot · paper', 'köper coins som klarar säkerhetskollen (lösa regler)', [['A-3', '#22b3a6', 'a3'], ['SAFETY', '#e2453c', 'sniper']], '#f0a020'],
    ['Blixt', 'bot · momentum', 'jagar coins som plötsligt rusar', [['JAKT/BLIXT', '#f0a020', 'blixt'], ['DATA', '#3b7be8', 'blixt']], '#f0a020'],
    ['Sniper', 'bot · sniper', 'köper helt nya coins sekunder efter lansering', [['SNIPER', '#5b4bd6', 'sniper']], '#5b4bd6']];
  $('rcards').innerHTML = C.map((c, i) => `<div class="rc" style="animation-delay:${i * .35}s"><div class="t1"><span><i style="background:${c[4]}"></i>${esc(c[0])}</span><span>${esc(c[1])}</span></div><div class="t2">${esc(c[2])}</div><div class="pills">${c[3].map(p => `<span class="pl" style="color:${p[1]};border-color:${p[1]}55">${robot(p[1], 12)} ${p[0]} <small>· ${live(p[2]) ? 'aktiv' : 'väntar'}</small></span>`).join('')}</div></div>`).join('');
  if (stay) return; await sleep(2600); R.classList.add('out'); showMain(); setTimeout(() => R.classList.add('hidden'), 600);
}
$('connectBtn').onclick = async () => {
  const b = $('connectBtn'); b.textContent = 'Ansluten ✓'; b.classList.add('done'); sessionStorage.setItem('lb_ok', '1');
  await sleep(700); $('connect').classList.remove('rise'); $('launch').classList.add('out'); setTimeout(() => $('launch').classList.add('hidden'), 600); showRoster(false);
};
function showMain() { toastReady = true; if (toastQ.length && !toastBusy) setTimeout(runToasts, 700); $('main').classList.remove('hidden'); requestAnimationFrame(() => $('main').classList.add('show')); }

/* ---------- data ---------- */
async function getJSON() {
  try {
    const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 9000); const r = await fetch(API, { cache: 'no-store', signal: ac.signal }); clearTimeout(to); if (!r.ok) throw new Error(r.status);
    const j = await r.json(); const bin = atob(j.content.replace(/\n/g, '')); const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) {
    const r = await fetch(RAW + '?t=' + Math.floor(Date.now() / 30000), { cache: 'no-store' }); if (!r.ok) throw e; return r.json();
  }
}
async function getUSD() {
  const tries = [async () => (await (await fetch('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd')).json()).solana.usd,
    async () => +(await (await fetch('https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT')).json()).price];
  for (const t of tries) { try { const v = await t(); if (v > 0) { S.usd = v; localStorage.setItem('lb_usd', JSON.stringify({ v, t: Date.now() })); return; } } catch (e) {} }
  if (!S.usd) { try { const c = JSON.parse(localStorage.getItem('lb_usd')); if (c) { S.usd = c.v; S.usdOld = c.t; } } catch (e) {} }
}
async function refresh(manual) {
  if (document.hidden && !manual) return;
  S.polled = Date.now();
  try {
    const d = await getJSON(); if (!S.usd || Date.now() - (S.usdT || 0) > 120000) { S.usdT = Date.now(); getUSD().then(() => S.d && render(false)); }
    const prev = S.d; S.d = d; try { render(!prev); } catch (err) { console.error(err); } $('liveTxt').textContent = 'Live'; $('liveBtn').firstChild.className = 'dot';
  } catch (e) { $('liveTxt').textContent = 'Offline'; $('liveBtn').firstChild.className = 'dot off'; }
}

/* ---------- härledda värden ---------- */
const pos = () => (S.d.positions || []).filter(p => LIVE.includes(p.bot) && (S.sel === 'alla' || p.bot === S.sel));
const botObj = id => (S.d.bots || []).find(b => b.id === id);
function agg() {
  const ids = S.sel === 'alla' ? LIVE : [S.sel]; const o = { start: 0, eq: 0, real: 0, unreal: 0, buys: 0, closed: 0, wins: 0, losses: 0, open: 0 };
  ids.forEach(i => { const b = botObj(i); if (!b) return; o.start += b.start_sol; o.eq += b.equity_sol; o.real += b.realised_sol; o.unreal += b.unrealised_sol; o.buys += b.buys; o.closed += b.closed; o.wins += b.wins; o.losses += b.losses; o.open += b.open; });
  o.pnl = o.eq - o.start; o.wr = (o.wins + o.losses) ? o.wins / (o.wins + o.losses) * 100 : null; return o;
}
function series() {
  const ids = S.sel === 'alla' ? LIVE : [S.sel]; const E = S.d.equity || {}; const now = ts(S.d.generated_utc) / 1000;
  const per = ids.map(i => (E[i] || []).slice()); const sa = agg();
  if (ids.length === 1) { const s = per[0]; if (!s.length) return []; return s.concat([[now, sa.eq]]); }
  const times = [...new Set(per.flat().map(p => p[0]))].sort((a, b) => a - b); const out = [];
  times.forEach(t => { let sum = 0, ok = true; per.forEach(s => { let v = null; for (const p of s) { if (p[0] <= t) v = p[1]; else break; } if (v == null) ok = false; else sum += v; }); if (ok) out.push([t, sum]); });
  out.push([now, sa.eq]); return out;
}
function trades() { // riktiga köp/sälj ur positionerna
  const out = [];
  pos().forEach(p => {
    out.push({ t: ts(p.entry_utc), type: 'buy', sym: p.symbol || p.name, mint: p.mint, bot: p.bot, cost: p.cost_sol, key: p.ticket + ':buy' });
    let ps = 0; (p.partials || []).forEach((q, i) => { ps += q.pnl_sol; out.push({ t: ts(q.utc), type: 'sell', sym: p.symbol || p.name, mint: p.mint, bot: p.bot, pnl: q.pnl_sol, why: q.label, key: p.ticket + ':p' + i }); });
    if (p.status === 'CLOSED' && p.exit_utc) out.push({ t: ts(p.exit_utc), type: 'sell', sym: p.symbol || p.name, mint: p.mint, bot: p.bot, pnl: p.pnl_sol - ps, why: p.exit_reason, key: p.ticket + ':x' });
  });
  return out.sort((a, b) => b.t - a.t);
}
const money = x => S.usd ? '$' + fmt(x * S.usd, 2) : null;

/* ---------- rendering ---------- */
function render(first) {
  const d = S.d; if (!d) return; const a = agg(); const tr = trades();
  $('sess').textContent = `papper · start ${fmt(a.start, 0)} SOL`;
  $('meta').textContent = `pump.fun · ${a.open} öppna · ${a.buys} köp · ${S.sel === 'alla' ? '3 botar' : BNAME[S.sel]} · uppd. ${hms(ts(d.generated_utc))}`;
  // saldo – stor siffra som i videon: USD med bleka decimaler (tryck för SOL), annars SOL
  const useUsd = !!S.usd && !S.solMode; const v = useUsd ? a.eq * S.usd : a.eq; const s = useUsd ? fmt(v, 2) : fmt(v, 4); const cut = s.length - 2;
  $('big').innerHTML = `${useUsd ? '$' : ''}${esc(s.slice(0, cut))}<span class="f">${esc(s.slice(cut))}</span>${useUsd ? '' : '<span class="u">SOL</span>'}`;
  const m = a.eq / a.start; $('mult').textContent = fmt(m, 2) + '×';
  $('inline').textContent = `i ${fmt(a.start, 2)} SOL · ${a.buys} affärer`;
  const pc = $('pnlchip'); pc.textContent = (useUsd ? sgn(a.pnl) + ' SOL' : (S.usd ? (a.pnl < 0 ? '−' : '+') + '$' + fmt(Math.abs(a.pnl) * S.usd, 2) : '')); pc.className = 'gchip mono ' + (a.pnl >= 0 ? 'up' : 'dn');
  $('row3').textContent = `${useUsd ? '≈ ' + fmt(a.eq, 4) + ' SOL' : (S.usd ? '≈ $' + fmt(a.eq * S.usd, 2) : '')} · ${a.wins}V ${a.losses}F · realiserat ${sgn(a.real)} SOL`;
  drawChart(series(), a.pnl >= 0, first);
  // senaste affärer
  $('recent').innerHTML = trades0('alla').slice(0, 3).map((t, i) => `<div class="r"><span class="t">${hm(t.t)}</span><span class="k ${t.type === 'buy' ? 'b' : t.pnl >= 0 ? 's' : 'l'}">${t.type === 'buy' ? 'KÖP' : 'SÅLD'}</span><span class="n">${av(t.sym)} $${esc(t.sym)} <span class="via">${t.type === 'buy' ? 'via pump.fun' : 'via ' + BNAME[t.bot]}</span></span><span class="p ${t.type === 'buy' ? '' : t.pnl >= 0 ? 'up' : 'dn'}">${t.type === 'buy' ? fmt(t.cost, 3) + ' SOL' : sgn(t.pnl, 3) + ' SOL'}</span></div>`).join('') || '<div class="r">inga affärer än</div>';
  $('counters').innerHTML = [['affärer', a.buys], ['vinster', a.wins], ['förluster', a.losses], ['öppna', a.open], ['träff', a.wr == null ? '–' : Math.round(a.wr) + '%']].map(x => `<div><b>${x[1]}</b><span>${x[0]}</span></div>`).join('');
  $('ticker').firstChild.innerHTML = (() => { const it = tr.slice(0, 10).map(t => `<span>${av(t.sym)}$${esc(t.sym)} <b class="${t.type === 'buy' ? '' : t.pnl >= 0 ? 'up' : 'dn'}">${t.type === 'buy' ? 'köp' : sgn(t.pnl, 3)}</b></span>`).join(''); return it + it; })();
  renderAgents(); renderFeed(trades0("alla")); renderPositions(); events(tr, first);
  $('fupd').textContent = `Data hämtad ${hms(Date.now())} · exporterad ${hms(ts(d.generated_utc))} (Stockholm) · SOL-kurs ${S.usd ? '$' + fmt(S.usd, 2) + (S.usdOld ? ' (sparad)' : '') : 'ej tillgänglig'}`;
}
function drawChart(pts, up, first) {
  const el = $('chart'); if (pts.length < 2) { el.innerHTML = '<div class="empty mono">kurvan startar när fler mätpunkter finns</div>'; return; }
  const W = 340, H = 110, p = 6; const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]); const x0 = xs[0], x1 = xs[xs.length - 1];
  let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 0.02) { lo -= 0.01; hi += 0.01; } const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const X = t => p + (t - x0) / ((x1 - x0) || 1) * (W - 2 * p), Y = v => H - p - (v - lo) / (hi - lo) * (H - 2 * p);
  let path = ''; const P = pts.map(q => [X(q[0]), Y(q[1])]); P.forEach((q, i) => { path += (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); });
  const c = up ? '#2fb457' : '#e2453c'; const last = P[P.length - 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".22"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>
  <path d="${path}L${last[0]} ${H}L${P[0][0]} ${H}Z" fill="url(#gf)"/><path class="ln ${first ? 'draw' : ''}" pathLength="1" d="${path}" stroke="${c}" vector-effect="non-scaling-stroke"/><circle class="end" cx="${last[0]}" cy="${last[1]}" r="4" fill="#fff" stroke="${c}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  const dd = t => new Date(t * 1000).toLocaleString('sv-SE', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  $('ax0').textContent = dd(x0); $('axm').textContent = 'saldo över tid'; $('ax1').textContent = 'nu ' + hm(x1 * 1000);
}

/* ---------- agenter med "skrivna" rader ---------- */
const typers = {};
function ageS(t) { return t ? (Date.now() - ts(t)) / 1000 : 1e9; }
function lastBy(bot, re) { const e = (S.d.events || []).find(e => e.bot === bot && re.test(e.text)); return e; }
function agentModel() {
  const d = S.d, A = d.agents || {}, sn = A.sniper || {}, bl = A.blixt || {}, a3 = A.a3 || {}; const ev = d.events || [];
  const k = ev.find(e => /^KILL/.test(e.text)); const kSym = k ? (k.text.replace(/^KILL\s+/, '').split(/[\s:]/)[0]) : null;
  const sKills = (sn.lifetime && sn.lifetime.kills || 0) + (bl.lifetime && bl.lifetime.kills || 0);
  const lastTrade = (bot) => trades0(bot)[0];
  const cand = ev.find(e => e.bot === 'blixt' && /kandidat/.test(e.text));
  const mk = (S.d.positions || []).filter(p => p.mark_utc).map(p => ts(p.mark_utc)); const lastMark = mk.length ? Math.max(...mk) : null;
  const sl = lastTrade('sniper'), a3t = lastTrade('a3');
  const L = [];
  L.push({ id: 'sniper', n: 'SNIPER', c: '#5b4bd6', tag: 'sniper-bot', live: ageS(sn.heartbeat_utc) < 180, hb: sn.heartbeat_utc,
    lines: ['skannar nya pump.fun-lanseringar…', sn.lifetime ? `${fmt(sn.lifetime.events_pump, 0)} lanseringar sedda · ${fmt(sn.lifetime.candidates, 0)} kandidater` : null, sl ? `senast: ${sl.type === 'buy' ? 'köpte' : 'sålde'} $${sl.sym} ${hm(sl.t)}` : null].filter(Boolean),
    fx: sn.per_minute ? `${fmt(sn.per_minute.events_pump, 1)} lanseringar/min` : '' });
  L.push({ id: 'blixt', n: 'JAKT/BLIXT', c: '#f0a020', tag: 'momentum', live: ageS(bl.heartbeat_utc) < 180, hb: bl.heartbeat_utc,
    lines: ['jagar coins som plötsligt rusar…', bl.watchlist ? `bevakar ${bl.watchlist} coins` : null, cand ? cand.text.replace(/^kandidat/, 'kandidat:') : null, bl.lifetime ? `${bl.lifetime.gate_pass} godkända · ${bl.lifetime.kills} blockerade totalt` : null].filter(Boolean), fx: '' });
  L.push({ id: 'a3', n: 'PUMPGROK A-3', c: '#22b3a6', tag: 'paper', live: ageS(a3.last_run_utc) < 780, hb: a3.last_run_utc,
    lines: ['letar coins som klarar säkerhetskollen…', a3.candidates != null ? `senaste körning ${hm(ts(a3.last_run_utc))}: ${a3.candidates} kandidater, ${a3.kill} blockerade, ${a3.buys} köp` : null, a3t ? `senast: ${a3t.type === 'buy' ? 'köpte' : 'sålde'} $${a3t.sym} ${hm(a3t.t)}` : null].filter(Boolean), fx: '' });
  L.push({ id: 'safety', n: 'SAFETY', c: '#e2453c', tag: 'rug-filter', live: ageS(sn.heartbeat_utc) < 180 || ageS(bl.heartbeat_utc) < 180, hb: sn.heartbeat_utc,
    lines: [kSym ? `kollar rug-risk på $${kSym}…` : 'kollar rug-risk på nya coins…', `${fmt(sKills, 0)} coins blockerade (Sniper + Blixt)`, k ? `senast blockerad: ${sv(k.text.replace(/^KILL\s+\S+:?\s*/, ''))}` : null, sn.kills_by_reason ? topReason(sn.kills_by_reason) : null].filter(Boolean), fx: '' });
  L.push({ id: 'data', n: 'DATA', c: '#3b7be8', tag: 'export 1 min', live: ageS(d.generated_utc) < 240, hb: d.generated_utc,
    lines: ['synkar data från boten…', `senast uppdaterad ${hms(ts(d.generated_utc))}`, lastMark ? `kurser markerade ${hms(lastMark)}` : null].filter(Boolean), fx: '' });
  return L;
}
function topReason(o) { const e = Object.entries(o).sort((a, b) => b[1] - a[1])[0]; return e ? `vanligast: ${sv(e[0])} (${fmt(e[1], 0)})` : null; }
function trades0(bot) { const sel = S.sel; S.sel = bot; const t = trades(); S.sel = sel; return t; }
function renderAgents() {
  const L = agentModel(); const box = $('agents');
  if (!box.children.length) box.innerHTML = L.map(a => `<div class="ag" id="ag_${a.id}">${robot(a.c)}<div class="nm" style="color:${a.c}"><i class="dot"></i><span></span></div><div class="ty cur"></div><div class="st"></div><div class="fx"></div></div>`).join('');
  let live = 0;
  L.forEach(a => {
    const el = $('ag_' + a.id); el.querySelector('.nm span').textContent = a.n; const dot = el.querySelector('.dot'); dot.className = 'dot' + (a.live ? '' : ' off'); if (a.live) live++;
    el.querySelector('.st').textContent = a.tag; el.querySelector('.fx').textContent = a.fx || '';
    const T = typers[a.id] || (typers[a.id] = { i: 0, pos: 0, wait: 0 }); T.lines = a.lines; T.el = el.querySelector('.ty');
  });
  $('runs').innerHTML = `<i class="dot ${live ? '' : 'off'}"></i>${live} kör`;
  // rådet
  const ids = ['sniper', 'blixt', 'a3', 'safety', 'data']; const cl = Object.fromEntries(L.map(a => [a.id, a]));
  $('orbit').innerHTML = `<div class="core"></div><img src="icon-192.png" alt="">` + ids.map((id, i) => { const ang = i / 5 * 6.2832 - 1.2; const x = 95 + Math.cos(ang) * 78, y = 65 + Math.sin(ang) * 48; return `<div class="bot ${cl[id].live ? '' : 'off'}" style="left:${x}px;top:${y}px;animation-delay:${i * .5}s">${robot(cl[id].c, 24)}${cl[id].live ? '<div class="ck">✓</div>' : ''}</div>`; }).join('');
  $('consN').textContent = `${live}/5`; $('consSub').innerHTML = (live === 5 ? 'alla agenter svarar' : 'väntar på resten') + ((S.d.positions || []).some(p => p.status === 'OPEN' && p.bot === 'sniper') ? '' : ''); $('cnote').textContent = 'riktiga hjärtslag';
}
setInterval(() => {
  Object.values(typers).forEach(T => {
    if (!T.lines || !T.lines.length || !T.el) return; const line = T.lines[T.i % T.lines.length];
    if (T.wait > 0) { T.wait--; return; }
    if (T.pos < line.length) { T.pos++; T.el.textContent = line.slice(0, T.pos); T.el.classList.add('cur'); }
    else { T.wait = 55; T.pos = 0; T.i++; if (T.i >= T.lines.length) T.i = 0; T.el.classList.remove('cur'); T.el.classList.add('cur'); }
    if (T.pos === 0 && T.wait === 55) { /* hålls kvar tills nästa rad börjar */ }
  });
}, 40);

/* ---------- livefeed ---------- */
function feedItems(tr) {
  const items = tr.slice(0, 40).map(t => ({ t: t.t, k: t.type === 'buy' ? 'KÖP' : 'SÅLD', c: t.type === 'buy' ? 'b' : t.pnl >= 0 ? 's' : 'l', x: t.type === 'buy' ? `${BNAME[t.bot]} köpte $${t.sym} · ${fmt(t.cost, 3)} SOL (papper)` : `${BNAME[t.bot]} sålde $${t.sym} ${sgn(t.pnl, 3)} SOL${t.why ? ' · ' + sv(t.why) : ''}`, key: t.key }));
  (S.d.events || []).forEach(e => {
    if (/^PAPER /.test(e.text)) return; // köp/sälj kommer redan från positionerna
    let k = 'INFO', c = 'm', x = e.text;
    if (/^KILL/.test(e.text)) { k = 'BLOCKERAD'; c = 'l'; const m = e.text.replace(/^KILL\s+/, '').match(/^(\S+?):?\s+(?:\([\d.]+ s\):?\s*)?(.*)$/); x = m ? `$${m[1].replace(/:$/, '')} – ${sv(m[2])}` : e.text; }
    else if (/^SKIP/.test(e.text)) { k = 'HOPPAR'; c = 'm'; x = sv(e.text.replace(/^SKIP\s+/, '')); }
    else if (/kandidat/i.test(e.text)) { k = 'KANDIDAT'; c = 'c'; x = e.text.replace(/^kandidat\s*/i, '$'); }
    items.push({ t: ts(e.t), k, c, x: `${BNAME[e.bot] || e.bot}: ${x}`, key: 'e:' + e.t + e.text.slice(0, 40) });
  });
  return items.sort((a, b) => b.t - a.t).slice(0, 28);
}
let feedKeys = new Set();
function renderFeed(tr) {
  const it = feedItems(tr); $('feedn').textContent = it.length + ' senaste';
  $('feed').innerHTML = it.map(i => `<div class="fe ${feedKeys.size && !feedKeys.has(i.key) ? 'new' : ''}"><span class="t">${hm(i.t)}</span><span class="k ${i.c}">${i.k}</span><span class="fxt">${esc(i.x)}</span></div>`).join('');
  feedKeys = new Set(it.map(i => i.key));
}

/* ---------- positioner ---------- */
function renderPositions() {
  const P = pos(); let h = '';
  if (S.tab === 'open') {
    const o = P.filter(p => p.status === 'OPEN').sort((a, b) => ts(b.entry_utc) - ts(a.entry_utc));
    h = o.map(p => `<div class="pos"><div class="n">$${esc(p.symbol || p.name)} <span class="tag mono">${BNAME[p.bot]}</span></div><div class="v ${p.pnl_sol >= 0 ? 'up' : 'dn'} mono">${sgn(p.pnl_sol, 4)} SOL</div><div class="s mono">insats ${fmt(p.cost_sol, 3)} · värde ${fmt(p.value_sol, 4)} · ${p.multiple != null ? fmt(p.multiple, 2) + '×' : ''}</div><div class="s mono" style="text-align:right">${p.pnl_pct != null ? sgn(p.pnl_pct, 1) + '%' : ''}</div><div class="s mono" style="grid-column:1/3">${esc(p.stop_sv || '')} · ${esc(p.target_sv || '')} · ${fmt(p.age_h, 1)} h</div><div class="l mono">${tokLinks(p)}</div></div>`).join('') || '<div class="empty">Inga öppna positioner just nu.</div>';
  } else {
    const c = P.filter(p => p.status === 'CLOSED').sort((a, b) => ts(b.exit_utc) - ts(a.exit_utc)).slice(0, 40);
    h = c.map(p => `<div class="pos"><div class="n">$${esc(p.symbol || p.name)} <span class="tag mono">${BNAME[p.bot]}</span></div><div class="v ${p.pnl_sol >= 0 ? 'up' : 'dn'} mono">${sgn(p.pnl_sol, 4)} SOL</div><div class="s mono">${hm(ts(p.exit_utc))} · ${esc(sv(p.exit_reason || ''))}</div><div class="s mono" style="text-align:right">${p.pnl_pct != null ? sgn(p.pnl_pct, 1) + '%' : ''}</div><div class="l mono">${tokLinks(p)}</div></div>`).join('') || '<div class="empty">Inga stängda affärer än.</div>';
  }
  $('plist').innerHTML = h;
}

/* ---------- nya händelser => toasts ---------- */
function events(tr, first) {
  const all = trades0('alla'); const lastT = S.lastT || 0;
  if (S.first) { // vid start: spela upp de 2 senaste riktiga affärerna med sin riktiga tid
    S.first = false; if (Q.get('s') !== 'recap' && Q.get('notoast') !== '1') all.slice(0, 2).reverse().forEach(t => toastFor(t));
  } else all.filter(t => t.t > lastT && Date.now() - t.t < 15 * 60000).reverse().slice(-5).forEach(t => toastFor(t));
  if (all.length) S.lastT = Math.max(lastT, all[0].t);
}
function toastFor(t) {
  if (t.type === 'buy') toast(`Köpte $${t.sym} · ${fmt(t.cost, 3)} SOL`, `${BNAME[t.bot]} · papper · ${hm(t.t)}`, t.sym);
  else toast(`Sålde $${t.sym} ${sgn(t.pnl, 3)} SOL`, `${BNAME[t.bot]} · papper · ${hm(t.t)}${t.why ? ' · ' + sv(t.why) : ''}`, t.sym);
}

/* ---------- nattsammanfattning ---------- */
function stoOffsetMin(t) { const f = new Date(t).toLocaleString('sv-SE', { timeZone: TZ, hour12: false }).replace(' ', 'T'); return (Date.parse(f + 'Z') - t) / 60000; }
function stoWall(y, m, d, h) { const guess = Date.UTC(y, m, d, h); return guess - stoOffsetMin(guess) * 60000; }
function window_() {
  const now = ts(S.d.generated_utc);
  if (S.rwin === '24h') return [now - 864e5, now, 'senaste 24 timmarna'];
  const p = new Date(now).toLocaleDateString('sv-SE', { timeZone: TZ }).split('-').map(Number); const hr = +new Date(now).toLocaleTimeString('sv-SE', { timeZone: TZ, hour: '2-digit', hour12: false });
  let end, start;
  if (hr >= 22) { start = stoWall(p[0], p[1] - 1, p[2], 22); end = now; } else if (hr < 8) { start = stoWall(p[0], p[1] - 1, p[2] - 1, 22); end = now; } else { start = stoWall(p[0], p[1] - 1, p[2] - 1, 22); end = stoWall(p[0], p[1] - 1, p[2], 8); }
  return [start, end, 'natten 22:00–08:00'];
}
function openRecap() {
  const [t0, t1, lab] = window_(); const a = agg(); const s = series(); const at = t => { let v = s.length ? s[0][1] : a.start; for (const q of s) { if (q[0] * 1000 <= t) v = q[1]; else break; } return v; };
  const v0 = at(t0), v1 = t1 >= ts(S.d.generated_utc) - 1000 ? a.eq : at(t1);
  const P = pos(); const sells = trades().filter(t => t.type === 'sell' && t.t >= t0 && t.t <= t1);
  const closedP = P.filter(p => p.status === 'CLOSED' && ts(p.exit_utc) >= t0 && ts(p.exit_utc) <= t1);
  const wins = closedP.filter(p => p.pnl_sol > 0).length, losses = closedP.filter(p => p.pnl_sol <= 0).length;
  const buys = P.filter(p => ts(p.entry_utc) >= t0 && ts(p.entry_utc) <= t1).length;
  const best = closedP.slice().sort((x, y) => y.pnl_sol - x.pnl_sol)[0], worst = closedP.slice().sort((x, y) => x.pnl_sol - y.pnl_sol)[0];
  const m = v1 / v0;
  $('rsub').textContent = `${BNAME[S.sel]} · ${lab} · ${dm(t0)}→${dm(t1)}`;
  $('rstart').textContent = fmt(v0, 3) + ' SOL' + (S.usd ? `  ≈ $${fmt(v0 * S.usd, 0)}` : '');
  const rn = $('rnow'); rn.textContent = fmt(v1, 3) + ' SOL' + (S.usd ? `  ≈ $${fmt(v1 * S.usd, 0)}` : ''); rn.className = 'rbig ' + (v1 >= v0 ? 'g' : 'r');
  $('rmult').textContent = fmt(m, 2) + '×';
  $('rgrid').innerHTML = [['köp', buys], ['vinster', wins], ['förluster', losses], ['öppna', a.open]].map(x => `<div><b>${x[1]}</b><span>${x[0]}</span></div>`).join('');
  const wr = (wins + losses) ? Math.round(wins / (wins + losses) * 100) + '%' : '–';
  $('rbw').innerHTML = `bäst &nbsp; ${best ? `<span class="${best.pnl_sol >= 0 ? 'a' : 'b'}">$${esc(best.symbol)} ${sgn(best.pnl_sol, 3)} SOL</span>` : '–'}<br>sämst ${worst ? `<span class="b">$${esc(worst.symbol)} ${sgn(worst.pnl_sol, 3)} SOL</span>` : '–'}<br>realiserat ${sgn(sells.reduce((q, t) => q + t.pnl, 0), 3)} SOL i fönstret (delförsäljningar inräknade)<br>träffsäkerhet ${wr} (stängda affärer) · papperspengar, inga riktiga`;
  $('recap').classList.remove('hidden');
}

/* ---------- händelser ---------- */
$('seg').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.sel = b.dataset.b; [...$('seg').children].forEach(x => x.classList.toggle('on', x === b)); feedKeys = new Set(); render(true); };
$('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.tab = b.dataset.t; [...$('tabs').children].forEach(x => x.classList.toggle('on', x === b)); renderPositions(); };
$('big').onclick = () => { S.solMode = !S.solMode; render(false); };
$('liveBtn').onclick = () => refresh(true);
$('recapBtn').onclick = openRecap; $('rclose').onclick = $('rok').onclick = () => $('recap').classList.add('hidden');
$('rseg').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.rwin = b.dataset.w; [...$('rseg').children].forEach(x => x.classList.toggle('on', x === b)); openRecap(); };
$('recap').onclick = e => { if (e.target.id === 'recap') $('recap').classList.add('hidden'); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - S.polled > 20000) refresh(); });
setInterval(() => refresh(), 70000); // ~60 s (GitHub API tillåter 60 anrop/h utan nyckel)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

(async () => {
  launch();
  await refresh(true);
  if (Q.get('s') === 'recap') openRecap();
  if (Q.get('tab')) { S.tab = Q.get('tab'); [...$('tabs').children].forEach(x => x.classList.toggle('on', x.dataset.t === S.tab)); renderPositions(); }
  if (Q.get('y')) setTimeout(() => window.scrollTo(0, +Q.get('y')), 1200);
})();
