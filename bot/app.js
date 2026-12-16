/* Lejon Bot Terminal – PAPER ONLY. Ingen plånbok, inga nycklar, inga köp/sälj-knappar.
   Visar Hevars pappersbotar från bots.json på grenen bots-data (samma källa som fliken Botar i Lejon Krypto).
   v11: terminal-layout med rörelse (live-flöde, skanning, logg som skrivs fram, popup vid nya stängda affärer). Alla siffror kommer från bots.json. */
'use strict';
const RAW = 'https://raw.githubusercontent.com/Hevjaza/lejon-krypto/bots-data/bots.json';
const API = 'https://api.github.com/repos/Hevjaza/lejon-krypto/contents/bots.json?ref=bots-data';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Europe/Stockholm';
const S = { d: null, at: 0, busy: false, err: null, fresh: false, nextAt: Date.now() + 60000, focus: 0 };
const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const POLL_MS = 60000;

const num = (x, n) => (x == null || isNaN(x)) ? '–' : Number(x).toLocaleString('sv-SE', { minimumFractionDigits: n, maximumFractionDigits: n });
const sgn = (x, n) => (x == null || isNaN(x)) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x), n);
const cls = x => x > 0 ? 'up' : x < 0 ? 'dn' : '';
/* ---------- v14: SOL-pris i dollar (publika API:er utan nyckel), uppdateras var 60 s ---------- */
const PX = { usd: null, at: 0, src: '' };
try { const c = JSON.parse(localStorage.getItem('lb_solpx')); if (c && c.usd > 0 && Date.now() - c.at < 30 * 60000) { PX.usd = c.usd; PX.at = c.at; PX.src = c.src; } } catch (e) {}
const PX_SRC = [
  ['CoinGecko', 'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd', j => j && j.solana && j.solana.usd],
  ['Coinbase', 'https://api.coinbase.com/v2/prices/SOL-USD/spot', j => j && j.data && +j.data.amount],
  ['Binance', 'https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT', j => j && +j.price],
];
async function fetchPx() {
  if (document.hidden) return;
  for (const [name, url, pick] of PX_SRC) {
    try {
      const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 8000);
      const r = await fetch(url, { cache: 'no-store', signal: ac.signal }); clearTimeout(to);
      if (!r.ok) continue; const v = +pick(await r.json());
      if (v > 0 && isFinite(v)) { PX.usd = v; PX.at = Date.now(); PX.src = name; try { localStorage.setItem('lb_solpx', JSON.stringify({ usd: v, at: PX.at, src: name })); } catch (e) {} break; }
    } catch (e) {}
  }
  if (PX.usd && Date.now() - PX.at > 30 * 60000) PX.usd = null;
  pxPill(); logRender(); render(); tagUsd(); tickerUsd();
}
function pxPill() {
  const el = $('solPx'); if (!el) return;
  el.textContent = PX.usd ? 'SOL $' + num(PX.usd, 2) : 'SOL $ –';
  el.classList.toggle('off', !PX.usd);
}
/* dollar-text: SOL × pris; USDC visas som $ direkt. Saknas pris: "$ –" */
const usdTxt = (x, unit, signed) => {
  if (x == null || isNaN(x)) return '$ –';
  const u = unit === 'USDC' ? x : (PX.usd ? x * PX.usd : null);
  if (u == null) return '$ –';
  const s = '$' + num(Math.abs(u), 2);
  return signed ? (u > 0 ? '+' : u < 0 ? '−' : '') + s : s;
};
const usdSpan = (x, unit, signed, pre) => '<span class="usd">' + (pre != null ? pre : (unit === 'USDC' ? '' : '≈ ')) + usdTxt(x, unit, signed) + '</span>';
const int = x => (x == null || isNaN(x)) ? '–' : Number(x).toLocaleString('sv-SE');
const len = a => Array.isArray(a) ? a.length : (typeof a === 'number' ? a : null);
const dm = t => new Date(t).toLocaleString('sv-SE', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const hms = t => new Date(t).toLocaleTimeString('sv-SE', { timeZone: TZ });
const hmOf = iso => { const t = Date.parse(iso); return isNaN(t) ? '' : hms(t).slice(0, 5); };
function ageTxt(s) { if (s == null) return ''; if (s < 90) return Math.round(s) + ' s'; const m = Math.round(s / 60); return m < 90 ? m + ' min' : Math.round(m / 60) + ' h'; }

const C = { a3: '#b26bff', fw: '#ff9a2e', kol: '#ffe14d', kl: '#22e0ff', pp: '#ff5fd2', lime: '#b6ff3b', teal: '#2dffc8', pink: '#ff7ab8', g: '#1dff8e', r: '#ff3b5c' };
const BOTS = [
  { id: 'a3', name: 'A-3 v2', proc: 'A-3 LOOP', c: C.a3, role: 'SCANNER', desc: 'köper coins som klarar säkerhetskollen' },
  { id: 'fw', name: 'fastwatch', proc: 'FASTWATCH', c: C.fw, role: 'VAKT', desc: 'bevakar öppna positioner (stop-loss / vinst)' },
  { id: 'kol', name: 'KOL Watch', proc: 'KOL WATCH', c: C.kol, role: 'KOL', desc: 'kopierar kända traders (KOL) på papperet' },
  { id: 'kl', name: 'Klan-bot', proc: 'KLAN-BOT', c: C.kl, role: 'KLAN', desc: 'följer en klan av plånböcker' },
  { id: 'pp', name: 'Predict', proc: 'PREDICT', c: C.pp, role: 'PREDICT', desc: 'prognosmarknader upp/ner med låtsas-USDC' },
];
const BOTC = { 'A-3 v2': C.a3, 'fastwatch': C.fw, 'KOL Watch': C.kol, 'Klan-bot': C.kl, 'Predict': C.pp };
const robot = (c, s = 22) => '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="5" stroke="' + c + '" stroke-width="1.6"/><circle cx="12" cy="2" r="1.6" fill="' + c + '"/><rect x="3" y="5" width="18" height="15" rx="6" fill="' + c + '"/><circle cx="8.6" cy="12" r="1.9" fill="#04060a"/><circle cx="15.4" cy="12" r="1.9" fill="#04060a"/><rect x="9" y="16" width="6" height="1.4" rx=".7" fill="#04060a" opacity=".7"/></svg>';

/* ---------- data ---------- */
async function getJSON() {
  // raw.githubusercontent först (ingen gräns per timme), cache-bustad; GitHub API som reserv
  try {
    const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 9000);
    const r = await fetch(RAW + '?t=' + Date.now(), { cache: 'no-store', signal: ac.signal }); clearTimeout(to);
    if (!r.ok) throw new Error(r.status); const d = await r.json(); if (d && d.base) return d; throw new Error('format');
  } catch (e) {
    const r = await fetch(API + '&t=' + Date.now(), { cache: 'no-store', headers: { Accept: 'application/vnd.github.raw' } }); if (!r.ok) throw e; return r.json();
  }
}
async function refresh(manual) {
  if (S.busy || (document.hidden && !manual)) return; S.busy = true;
  const prev = S.fresh ? S.d : null; let ok = false;
  try { const d = await getJSON(); if (!d || !d.base) throw new Error('fel format'); S.d = d; S.at = Date.now(); S.err = null; S.fresh = true; ok = true; try { localStorage.setItem('lb2_cache', JSON.stringify({ d, at: S.at })); } catch (e) {} }
  catch (e) { S.err = e; }
  S.busy = false; S.nextAt = Date.now() + POLL_MS; render();
  if (ok) { try { tradeToasts(S.d); } catch (e) { console.error(e); } }
}

/* ---------- hjälpare ---------- */
const pmap = d => { const m = {}; ((d && d.procs) || []).forEach(p => { m[p.name] = p; }); return m; };
function statusOf(p) {
  if (!p) return ['stop', 'okänd'];
  if (!p.run) return ['stop', 'kör inte'];
  if (p.age != null && p.age > 900) return ['slow', 'aktiv · puls ' + ageTxt(p.age)];
  return ['on', 'aktiv'];
}
const isOn = st => st[0] === 'on' || st[0] === 'slow';

/* siffror räknar upp / tickar till nya värdet */
const shown = {};
function countUp(id, val, dec, pre) {
  const el = $(id); if (!el) return;
  if (val == null || isNaN(val)) { el.textContent = '–'; return; }
  const from = shown[id] == null ? (REDUCED ? val : 0) : shown[id];
  shown[id] = val;
  const fmt = v => (pre === 'sgn' ? sgn(v, dec) : num(v, dec));
  if (REDUCED || from === val) { el.textContent = fmt(val); return; }
  const t0 = performance.now(), dur = 900;
  const step = now => { const k = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (val - from) * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ---------- rendering ---------- */
function render() {
  const d = S.d;
  if (!d) {
    $('runTxt').textContent = S.err ? 'offline' : 'hämtar…';
    if (S.err) $('agents').innerHTML = '<div class="err">Kunde inte hämta botarnas data (bots.json) just nu. Kontrollera internet och tryck på rutan uppe till höger.</div>';
    renderPaused(); return;
  }
  const B = d.base || {}, a3 = B.a3 || {}, kol = B.kol || {}, pp = B.pp || {}, kl = B.klan || {}, fw = d.fw || {};
  const pm = pmap(d); const genT = Date.parse(d.generated_utc);
  const stale = !isNaN(genT) && Date.now() - genT > 3 * 3600e3;
  const sts = BOTS.map(b => statusOf(pm[b.proc])); const nOn = sts.filter(isOn).length;

  // topp
  $('runTxt').textContent = nOn + ' av ' + BOTS.length + ' botar kör · papper';
  $('runDot').className = 'gd' + (nOn ? '' : ' off');
  const bal = (a3.eq0 || 0) + (a3.real || 0) + (a3.unreal || 0) + (kol.equity != null ? kol.equity : (kol.eq0 || 0) + (kol.real || 0));
  if (shown.balPrev != null && Math.abs(shown.balPrev - bal) > 1e-9) glitch($('balV')); shown.balPrev = bal;
  countUp('balV', bal, 3);
  $('balUsd').textContent = '≈ ' + usdTxt(bal, 'SOL', false);
  { const b0 = (a3.eq0 || 0) + (kol.eq0 || 0); $('balV').classList.toggle('neg', b0 > 0 && bal < b0); }
  const pnl = (a3.real || 0) + (kol.real || 0);
  $('balPnl').innerHTML = '<div class="pr"><span class="pk">Realiserat</span><span><span class="' + cls(pnl) + '">' + sgn(pnl, 4) + ' SOL</span> ' + usdSpan(pnl, 'SOL', true) + '</span></div><div class="pr"><span class="pk">Predict</span><span><span class="' + cls(pp.real) + '">' + sgn(pp.real, 2) + ' USDC</span> ' + usdSpan(pp.real, 'USDC', true) + '</span></div>';
  const trades = (a3.closed || 0) + (kol.closed || 0) + (pp.closed || 0);
  const wins = (a3.wins || 0) + (kol.wins || 0) + (pp.wins || 0);
  countUp('kTrades', trades, 0); countUp('kWins', wins, 0); countUp('kLoss', trades - wins, 0);
  $('liveTxt').textContent = S.err ? 'Offline' : stale ? 'Gammal' : 'Live';
  $('updTxt').textContent = isNaN(genT) ? '' : 'data ' + hms(genT).slice(0, 5);

  renderChips(d, sts);
  try { renderChart(); renderTicker(d); renderWticks(d); } catch (e) { console.error(e); }
  try { renderWheel(d, sts); } catch (e) { console.error(e); }
  try { renderV8(d); } catch (e) { console.error(e); }
  renderStage(d);
  renderAgents(d, sts, pm);
  renderFocus(d);
  renderPaused();
  try { applyCards(); applyFocus(); } catch (e) { console.error(e); }
  logUpdate(d);
  $('fupd').textContent = 'Data exporterad ' + (isNaN(genT) ? (d.gen || '') : dm(genT)) + ' · hämtad ' + hms(S.at) + ' (Stockholm)';
}

function lastDec() { const a = (S.d && S.d.dec) || []; return a.length ? a[a.length - 1] : null; }
function renderChips(d, sts) {
  const dec = d.dec || []; const lastRun = (d.runs || [])[(d.runs || []).length - 1];
  const kl = (d.base || {}).klan || {};
  const sub = {
    a3: lastRun ? 'körning ' + lastRun[0] + ' · ' + int(lastRun[1]) + ' kandidater' : 'letar coins',
    fw: 'bevakar ' + int(len((d.fw || {}).open) || 0) + ' öppna',
    kol: 'senast: ' + (((d.base.kol || {}).last || [])[0] ? esc(d.base.kol.last[0][0]) : '–'),
    kl: 'cykel ' + int(kl.cycle) + ' · ' + int(kl.accepted) + ' köp',
    pp: 'senast: ' + (((d.base.pp || {}).last || [])[0] ? esc(d.base.pp.last[0][0]) : '–'),
  };
  $('chips').innerHTML = BOTS.map((b, i) => '<div class="chip' + (isOn(sts[i]) ? ' live' : '') + '" data-i="' + i + '" style="--bc:' + b.c + '"><div class="cn">' + esc(b.name) + (isOn(sts[i]) ? '<span class="eq"><b></b><b></b><b></b></span>' : '') + '<i></i></div><div class="cs">' + sub[b.id] + '</div></div>').join('');
  $('flowN').textContent = BOTS.filter((b, i) => isOn(sts[i])).length + ' aktiva · 2 pausade';
  const ld = dec.length ? dec[dec.length - 1] : null;
  $('flowStat').innerHTML = ld ? 'senast i A-3-loggen: <b>' + esc(ld.t) + '</b> · ' + esc(ld.k) + ' <b>$' + esc(ld.sym) + '</b>' + (ld.why ? ' · ' + esc(ld.why) : '') : '';
}

/* scenen: rug check – kurva – executor */
function curveSVG(pts, color) {
  if (!pts || pts.length < 2) return '<div class="empty">ingen kurva än</div>';
  const W = 300, H = 120, P = 8; const ys = pts.map(p => p[1]); const mn = Math.min(...ys), mx = Math.max(...ys); const rg = (mx - mn) || 1;
  const xy = pts.map((p, i) => [P + i / (pts.length - 1) * (W - 2 * P), P + (1 - (p[1] - mn) / rg) * (H - 2 * P)]);
  const path = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const last = xy[xy.length - 1];
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + C.kl + '"/><stop offset=".5" stop-color="' + C.a3 + '"/><stop offset="1" stop-color="' + color + '"/></linearGradient><linearGradient id="cf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.a3 + '" stop-opacity=".35"/><stop offset="1" stop-color="' + C.a3 + '" stop-opacity="0"/></linearGradient></defs>' +
    '<path d="' + path + ' L' + last[0].toFixed(1) + ' ' + H + ' L' + xy[0][0].toFixed(1) + ' ' + H + ' Z" fill="url(#cf)"/>' +
    '<path class="cl" pathLength="1" d="' + path + '" stroke="url(#cg)"/><circle class="cdot" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3.5" fill="' + color + '"/></svg>' +
    '<div class="wm mono" style="--wc:' + (pts[pts.length - 1][1] >= pts[0][1] ? C.g : C.r) + '">×' + num(pts[0][1] ? pts[pts.length - 1][1] / pts[0][1] : null, 2) + '</div><div class="cax mono"><span>' + esc(pts[0][0]) + '</span><span>' + num(mn, 2) + '–' + num(mx, 2) + ' SOL</span><span>' + esc(pts[pts.length - 1][0]) + '</span></div>';
}
function renderStage(d) {
  const B = d.base || {}, a3 = B.a3 || {}, tot = d.a3tot || {}, fw = d.fw || {};
  const pm = pmap(d); const s3 = statusOf(pm['A-3 LOOP']), sf = statusOf(pm['FASTWATCH']);
  $('stageLbl').textContent = 'A-3 v2 saldo-kurva · papper';
  $('stageSub').textContent = a3.curve && a3.curve.length ? num(a3.curve[a3.curve.length - 1][1], 3) + ' SOL · ' + usdTxt(a3.curve[a3.curve.length - 1][1], 'SOL') : '';
  $('nodeRug').innerHTML = '<div class="ring' + (isOn(s3) ? ' live' : '') + '" style="--bc:' + C.pink + '"><span>🛡</span></div><b style="color:' + C.pink + '">A-3 CHECK</b><small>' + (tot.kill != null ? int(tot.kill) + ' stoppade totalt' : 'stoppar osäkra coins') + '</small>';
  $('nodeExe').innerHTML = '<div class="ring' + (isOn(sf) ? ' live' : '') + '" style="--bc:' + C.fw + '"><span>⚡</span></div><b style="color:' + C.fw + '">FASTWATCH</b><small>bevakar ' + int(len(fw.open) || 0) + ' öppna</small>';
  $('chart').innerHTML = curveSVG(a3.curve, C.teal);
  const kl = B.klan || {}, kol = B.kol || {}, pp = B.pp || {};
  renderPbars(d);
  const lastRun = (d.runs || [])[(d.runs || []).length - 1];
  const dec = d.dec || []; const cnt = {}; dec.forEach(x => { cnt[x.k] = (cnt[x.k] || 0) + 1; });
  const M = [
    ['▲', 'FILTRERAD', C.pink, int(tot.gated), 'A-3 gallrade totalt'],
    ['◆', 'KÖP', C.lime, int(tot.buys), 'A-3 köpsignaler totalt'],
    ['●', 'SENASTE KÖRNING', C.a3, lastRun ? int(lastRun[1]) : '–', lastRun ? 'kandidater ' + lastRun[0] : 'kandidater'],
    ['◉', 'KOL WATCH', C.kol, sgn(kol.real, 3), 'realiserat SOL ' + usdSpan(kol.real, 'SOL', true)],
    ['⬢', 'KLAN-BOT', C.kl, int(kl.signals), 'signaler · ' + int(kl.accepted) + ' köp'],
    ['✦', 'PREDICT', C.pp, sgn(pp.real, 2), 'realiserat USDC ' + usdSpan(pp.real, 'USDC', true)],
  ];
  $('minis').innerHTML = M.map(m => '<div class="mini" style="--bc:' + m[2] + '"><div class="mh"><span class="mi">' + m[0] + '</span>' + m[1] + '</div><b class="mono ' + (/realiserat/.test(m[4]) ? cls(parseFloat(String(m[3]).replace('−', '-').replace(',', '.'))) : '') + '">' + m[3] + '</b><small>' + m[4] + '</small></div>').join('');
}

/* fokuskort: senaste stängda affären, byts var 6:e sekund (riktiga affärer ur bots.json) */
function renderFocus(d) {
  const tr = (d.trades || []).slice().sort((a, b) => Date.parse(b.ex) - Date.parse(a.ex));
  if (!tr.length) { $('focus').innerHTML = '<div class="empty">inga stängda affärer än</div>'; return; }
  const t = tr[S.focus % Math.min(tr.length, 12)]; const c = BOTC[t.bot] || '#9aa7b8';
  const u = t.unit === 'USDC' ? 2 : 4;
  $('focus').style.setProperty('--bc', c);
  $('focus').innerHTML = '<div class="fl"><div class="fh2 mono"><span>SENASTE STÄNGDA · ' + ((S.focus % Math.min(tr.length, 12)) + 1) + '/' + Math.min(tr.length, 12) + '</span><span class="dim">' + esc(t.bot) + '</span></div>' +
    '<div class="fsym"><b>$' + esc(t.sym) + '</b><span class="ftag mono" style="--tc:' + c + '">' + esc(t.bot) + '</span><span class="ftag mono">' + esc(t.why || '') + '</span></div>' +
    '<div class="fgrid mono"><div><span>köpt</span><b>' + esc(t.entL || '') + '</b></div><div><span>såld</span><b>' + esc(t.exL || '') + '</b></div><div><span>insats</span><b>' + num(t.stake, u === 2 ? 2 : 3) + ' ' + esc(t.unit || '') + ' ' + usdSpan(t.stake, t.unit, false) + '</b></div><div><span>höll</span><b>' + (t.hold_h != null ? (t.hold_h < 1 ? Math.round(t.hold_h * 60) + ' min' : num(t.hold_h, 1) + ' h') : '–') + '</b></div></div></div>' +
    '<div class="fr"><div class="fp mono ' + cls(t.pnl) + '">' + sgn(t.pnl, u) + ' <small>' + esc(t.unit || '') + '</small></div><div class="fusd mono ' + cls(t.pnl) + '">' + usdSpan(t.pnl, t.unit, true) + '</div><div class="fs mono ' + (t.pnl > 0 ? 'up' : 'dn') + '">' + (t.pnl > 0 ? 'VINST' : 'FÖRLUST') + ' · papper</div></div>';
  $('focus').classList.remove('swap'); void $('focus').offsetWidth; if (!REDUCED) $('focus').classList.add('swap');
}
setInterval(() => { if (!document.hidden && S.d && !OPEN.focus) { S.focus++; renderFocus(S.d); } }, 6000);

/* agentkort */
function renderAgents(d, sts, pm) {
  const B = d.base || {};
  const row = (k, v, c) => '<div><span>' + k + '</span><b class="mono ' + (c || '') + '">' + v + '</b></div>';
  const html = BOTS.map((b, i) => {
    const st = sts[i]; let rows = '', note = '';
    if (b.id === 'a3') { const a = B.a3 || {}; rows = row('stängda', int(a.closed)) + row('vinster', int(a.wins) + ' av ' + int(a.closed)) + row('realiserat', sgn(a.real, 4) + ' SOL ' + usdSpan(a.real, 'SOL', true), cls(a.real)) + row('saldo', num((a.eq0 || 0) + (a.real || 0) + (a.unreal || 0), 3) + ' SOL ' + usdSpan((a.eq0 || 0) + (a.real || 0) + (a.unreal || 0), 'SOL', false)) + row('öppna', int(len(a.open)));
      const l = (a.last || [])[0]; note = l ? 'senast stängd: <b>' + esc(l[0]) + '</b> ' + esc(l[2]) + ' · ' + esc(l[3]) + ' · <span class="' + cls(l[4]) + '">' + sgn(l[4], 4) + ' SOL ' + usdSpan(l[4], 'SOL', true) + '</span>' : ''; }
    if (b.id === 'fw') { const f = d.fw || {}; const k = Object.keys(f.last || {}); rows = row('bevakar öppna', int(len(f.open) || 0)) + row('puls vid export', pm['FASTWATCH'] && pm['FASTWATCH'].age != null ? ageTxt(pm['FASTWATCH'].age) : '–') + (k.length ? row('senaste', num(f.last[k[0]], 4) + '×') : ''); }
    if (b.id === 'kol') { const a = B.kol || {}; rows = row('stängda', int(a.closed)) + row('vinster', int(a.wins) + ' av ' + int(a.closed)) + row('realiserat', sgn(a.real, 4) + ' SOL ' + usdSpan(a.real, 'SOL', true), cls(a.real)) + row('saldo', num(a.equity, 3) + ' SOL ' + usdSpan(a.equity, 'SOL', false));
      const l = (a.last || [])[0]; note = l ? 'senast stängd: <b>' + esc(l[0]) + '</b> ' + esc(l[2]) + ' · ' + esc(l[3]) + ' · <span class="' + cls(l[4]) + '">' + sgn(l[4], 4) + ' SOL ' + usdSpan(l[4], 'SOL', true) + '</span>' : ''; }
    if (b.id === 'kl') { const a = B.klan || {}; rows = row('signaler', int(a.signals)) + row('godkända köp', int(a.accepted)) + row('cykel', int(a.cycle)) + row('plånböcker', int(a.wallets));
      note = a.hb ? 'senaste hjärtslag ' + esc(dm(Date.parse(a.hb))) : ''; }
    if (b.id === 'pp') { const a = B.pp || {}; rows = row('stängda', int(a.closed)) + row('vinster', int(a.wins) + ' av ' + int(a.closed)) + row('realiserat', sgn(a.real, 2) + ' USDC ' + usdSpan(a.real, 'USDC', true), cls(a.real)) + row('kassa', num(a.cash, 2) + ' USDC ' + usdSpan(a.cash, 'USDC', false));
      const l = (a.last || [])[0]; note = l ? 'senast stängd: <b>' + esc(l[0]) + '</b> ' + esc(l[2]) + ' · <span class="' + cls(l[4]) + '">' + sgn(l[4], 2) + ' USDC ' + usdSpan(l[4], 'USDC', true) + '</span>' : ''; }
    return '<article class="ag' + (isOn(st) ? ' live' : '') + '" style="--bc:' + b.c + '"><div class="ah"><span class="ai">' + robot(b.c, 20) + '</span><div class="an"><b>' + esc(b.name) + '</b><small>' + esc(b.desc) + '</small></div><span class="pill ' + st[0] + '"><i></i>' + esc(st[1]) + '</span></div>' + sparkHTML(b.id, b.c) + '<div class="ar">' + rows + '</div>' + (note ? '<div class="ano mono">' + note + '</div>' : '') + '</article>';
  }).join('');
  $('agents').innerHTML = (S.err ? '<div class="err">Kunde inte hämta ny data just nu – visar senast hämtade siffror.</div>' : '') + html;
}
function renderPaused() {
  const P = [['Blixt', 'momentum · jagade coins som plötsligt rusar'], ['Sniper', 'köpte helt nya coins sekunder efter lansering']];
  $('paused').innerHTML = P.map(p => '<article class="ag paused"><div class="ah"><span class="ai">' + robot('#5d6a7c', 20) + '</span><div class="an"><b>' + p[0] + '</b><small>' + esc(p[1]) + '</small></div><span class="pill pause"><i></i>pausad</span></div></article>').join('');
}

/* ---------- logg: riktiga händelser, skrivs fram rad för rad ---------- */
const DEC = { NEKAT: ['NEKAT', 'nekade köp av', C.r], HOPPA: ['HOPPADE', 'hoppade över', C.kol], STOPP: ['STOPP', 'stoppade', C.pink], 'GODKÄND': ['OK', 'godkände', C.lime], 'KÖP': ['KÖP', 'köpte (papper)', C.g] };
const LOG = { lines: [], i: 0, timer: null, shown: [], started: false };
function buildLog(d) {
  const ev = [];
  (d.dec || []).forEach(x => { const t = Date.parse(x.ts); if (isNaN(t)) return; const k = DEC[x.k] || [x.k, String(x.k).toLowerCase(), '#9aa7b8'];
    ev.push({ t, hm: x.t, time: x.t, tag: k[0], tc: k[2], bot: 'A-3 v2', txt: k[1] + ' $' + x.sym + (x.why ? ' · ' + x.why : ''), right: '', sym: x.sym, why: x.why, d: x.d }); });
  (d.trades || []).forEach(x => { const t = Date.parse(x.ex); if (isNaN(t)) return; const hm = (x.exL || '').split(' ')[1] || '';
    ev.push({ t, hm, time: hm, tag: 'STÄNGD', tc: BOTC[x.bot] || C.teal, bot: x.bot, txt: 'stängde $' + x.sym + (x.why ? ' · ' + x.why : ''), right: sgn(x.pnl, x.unit === 'USDC' ? 2 : 4) + ' ' + (x.unit || ''), rightUsd: x.pnl, unit: x.unit, rc: cls(x.pnl), sym: x.sym, why: x.why, d: (x.exL || '').split(' ')[0], extra: [['köpt', x.entL], ['såld', x.exL], ['insats', x.stake != null ? num(x.stake, x.unit === 'USDC' ? 2 : 3) + ' ' + (x.unit || '') : ''], ['höll', x.hold_h != null ? (x.hold_h < 1 ? Math.round(x.hold_h * 60) + ' min' : num(x.hold_h, 1) + ' h') : '']] }); });
  ev.sort((a, b) => a.t - b.t);
  const out = ev.slice(-30);
  (d.runs || []).slice(-6).forEach(r => { const line = { time: r[0], tag: 'KÖRNING', tc: C.a3, bot: 'A-3 v2', txt: int(r[1]) + ' kandidater · ' + int(r[3]) + ' godkända · ' + int(r[4]) + ' stoppade · ' + int(r[6]) + ' köp', right: '' };
    let idx = -1; out.forEach((e, i) => { if (e.hm === r[0]) idx = i; });
    if (idx >= 0) out.splice(idx + 1, 0, line); else if (!(out.length && r[0] < (out[0].hm || ''))) out.push(line); });
  const kl = (d.base || {}).klan;
  if (kl && kl.cycle != null) out.push({ time: kl.hb ? hmOf(kl.hb) : '', tag: 'CYKEL', tc: C.kl, bot: 'Klan-bot', txt: 'cykel ' + int(kl.cycle) + ' · ' + int(kl.signals) + ' signaler · ' + int(kl.accepted) + ' godkända köp', right: '' });
  const fw = d.fw || {}; const fk = Object.keys(fw.last || {});
  out.push({ time: '', tag: 'VAKT', tc: C.fw, bot: 'fastwatch', txt: 'bevakar ' + int(len(fw.open) || 0) + ' öppna positioner' + (fk.length ? ' · senast ' + fk[0] + ' ' + num(fw.last[fk[0]], 4) + '×' : ''), right: '' });
  $('logN').textContent = out.length + ' rader · spelas upp';
  return out;
}
function logStep() {
  if (PAUSE.on) { LOG.typing = false; LOG.timer = setTimeout(logStep, 800); return; }
  if (document.hidden || !LOG.lines.length) { LOG.timer = setTimeout(logStep, 1500); return; }
  const line = LOG.lines[LOG.i % LOG.lines.length]; LOG.i++;
  if (REDUCED) { LOG.shown.push(line); if (LOG.shown.length > 60) LOG.shown.shift(); logRender(); LOG.timer = setTimeout(logStep, 4000); return; }
  const cur = Object.assign({}, line, { typed: '' }); LOG.shown.push(cur); if (LOG.shown.length > 60) LOG.shown.shift();
  let k = 0; LOG.typing = true;
  const tick = () => {
    if (PAUSE.on) { cur.typed = null; LOG.typing = false; logRender(); LOG.timer = setTimeout(logStep, 800); return; }
    k++; cur.typed = line.txt.slice(0, k); logRender();
    if (k < line.txt.length) LOG.timer = setTimeout(tick, 20); else { cur.typed = null; LOG.typing = false; LOG.timer = setTimeout(logStep, 1600); } };
  tick();
}
function logUpdate(d) {
  LOG.lines = buildLog(d);
  if (!LOG.started) { LOG.started = true; LOG.i = Math.max(0, LOG.lines.length - 4); LOG.shown = LOG.lines.slice(-12); logRender(); logStep(); }
  const g = Date.parse(d.generated_utc); $('logUpd').textContent = 'senast uppdaterad ' + (isNaN(g) ? '–' : hms(g).slice(0, 5));
}

/* ---------- klockor, flödesmarkering ---------- */
let chipI = 0;
function clockTick() {
  $('clock').textContent = hms(Date.now());
  const left = Math.max(0, Math.ceil((S.nextAt - Date.now()) / 1000));
  $('logNext').textContent = 'nästa kontroll om ' + left + ' s';
}
setInterval(() => { if (document.hidden) return; clockTick(); }, 1000);
setInterval(() => {
  if (document.hidden || REDUCED) return;
  const chips = document.querySelectorAll('#chips .chip'); if (!chips.length) return;
  chips.forEach(c => c.classList.remove('hot')); chipI = (chipI + 1) % chips.length; chips[chipI].classList.add('hot');
  document.querySelectorAll('#orbit .nd').forEach(n => n.classList.toggle('hot', +n.dataset.i === chipI));
}, 1800);

/* popup vid ny stängd affär jämfört med förra hämtningen */
const tkey = t => [t.bot, t.sym, t.ent, t.ex, t.pnl].join('|');
function tradeToasts(d) {
  const keys = (d.trades || []).map(tkey);
  let prev = null; try { prev = JSON.parse(localStorage.getItem('lb2_trades')); } catch (e) {}
  try { localStorage.setItem('lb2_trades', JSON.stringify(keys)); } catch (e) {}
  if (!Array.isArray(prev)) return;
  const set = new Set(prev); const fresh = (d.trades || []).filter(t => !set.has(tkey(t)));
  fresh.slice(0, 3).forEach((t, i) => setTimeout(() => showToast(t), i * 4500));
}
function showToast(t) {
  const box = $('toasts'); const el = document.createElement('div'); const c = BOTC[t.bot] || '#7d8a9c';
  el.className = 'toast ' + (t.pnl > 0 ? 'win' : 'loss'); el.style.setProperty('--bc', c);
  el.innerHTML = '<div class="tic">' + robot(c, 24) + '</div><div class="tt"><b>' + esc(t.bot) + ' stängde $' + esc(t.sym) + '</b><span>' + esc(t.exL || '') + (t.why ? ' · ' + esc(t.why) : '') + ' · papper</span></div><div class="tp mono ' + cls(t.pnl) + '">' + sgn(t.pnl, t.unit === 'USDC' ? 2 : 4) + ' ' + esc(t.unit || '') + '<small class="usd">' + usdSpan(t.pnl, t.unit, true) + '</small></div>';
  box.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
  if (t.pnl > 0) confetti();
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 500); }, 4000);
}

$('refresh').onclick = () => refresh(true);
document.addEventListener('visibilitychange', () => { document.body.classList.toggle('hid', document.hidden); if (!document.hidden) { if (Date.now() - S.at > 30000) refresh(); if (Date.now() - PX.at > 60000) fetchPx(); clockTick(); } });
setInterval(() => refresh(), POLL_MS);

/* ---------- v12: pekskärm – loggen går att skrolla och trycka på, kort går att fälla ut ---------- */
const OPEN = { log: new Set(), cards: new Set(), focus: false };
const PAUSE = { on: false, timer: null, touching: false };
const keyOf = l => [l.time, l.tag, l.bot, l.txt, l.right].join('|');

function mintFor(sym) {
  if (!sym || !S.d || !S.d.klan || !S.d.klan.tokens) return null;
  const s = String(sym).replace(/^\$/, '').toUpperCase();
  const hit = Object.entries(S.d.klan.tokens).find(e => String(e[1]).toUpperCase() === s && s !== 'UNKNOWN');
  return hit ? hit[0] : null;
}
function detailHTML(l) {
  const rows = [];
  const add = (k, v) => { if (v != null && v !== '') rows.push('<div><span>' + esc(k) + '</span><b>' + v + '</b></div>'); };
  add('tid', esc((l.d ? l.d + ' ' : '') + (l.time || '')));
  add('bot', '<span style="color:' + (BOTC[l.bot] || '#c7d2e0') + '">' + esc(l.bot) + '</span>');
  add('typ', esc(l.tag));
  if (l.sym) add('token', '$' + esc(l.sym));
  if (l.why) add('orsak', esc(l.why));
  if (l.right) add('resultat', '<span class="' + (l.rc || '') + '">' + esc(l.right) + '</span>');
  if (!l.sym) add('detalj', esc(l.txt));
  if (l.extra) l.extra.forEach(e => add(e[0], esc(e[1])));
  const m = mintFor(l.sym);
  const links = m ? '<div class="dl"><a href="https://dexscreener.com/solana/' + esc(m) + '" target="_blank" rel="noopener">DexScreener ↗</a><a href="https://solscan.io/token/' + esc(m) + '" target="_blank" rel="noopener">Solscan ↗</a></div>' : '';
  return '<div class="det mono">' + rows.join('') + links + '</div>';
}
function logRender() {
  const box = $('logLines'); if (!box) return;
  const stick = !PAUSE.on && box.scrollHeight - box.scrollTop - box.clientHeight < 30;
  const top = box.scrollTop;
  box.innerHTML = LOG.shown.length ? LOG.shown.map((l, i) => {
    const k = keyOf(l); const open = OPEN.log.has(k);
    return '<div class="lr' + (i === LOG.shown.length - 1 && !PAUSE.on ? ' cur' : '') + (open ? ' open' : '') + '" data-k="' + esc(k) + '" data-i="' + i + '"><span class="lt mono">' + esc(l.time || '') + '</span><span class="lg mono" style="--tc:' + l.tc + '">' + esc(l.tag) + '</span><span class="lx"><b style="color:' + (BOTC[l.bot] || '#c7d2e0') + '">' + esc(l.bot) + '</b> ' + esc(l.typed != null ? l.typed : l.txt) + '</span><span class="lp mono ' + (l.rc || '') + '">' + esc(l.right || '') + (l.rightUsd != null ? '<small class="usd">' + usdSpan(l.rightUsd, l.unit, true) + '</small>' : '') + '</span>' + (open ? detailHTML(l) : '') + '</div>';
  }).join('') : '<div class="lr"><span class="mono dim">läser loggen…</span></div>';
  box.scrollTop = stick ? box.scrollHeight : top;
}
function pauseLog() {
  PAUSE.on = true; clearTimeout(PAUSE.timer);
  const b = $('logLive'); if (b) b.hidden = false;
  $('logN').textContent = LOG.lines.length + ' rader · pausad';
}
function scheduleResume() { clearTimeout(PAUSE.timer); PAUSE.timer = setTimeout(resumeLog, 8000); }
function resumeLog() {
  clearTimeout(PAUSE.timer); PAUSE.on = false;
  const b = $('logLive'); if (b) b.hidden = true;
  $('logN').textContent = LOG.lines.length + ' rader · spelas upp';
  const box = $('logLines'); if (box) box.scrollTop = box.scrollHeight;
  if (!LOG.typing) { clearTimeout(LOG.timer); logStep(); }
}

function initTouch() {
  const box = $('logLines');
  // pausa när fingret rör loggen
  const start = () => { PAUSE.touching = true; pauseLog(); };
  const end = () => { PAUSE.touching = false; if (PAUSE.on) scheduleResume(); };
  box.addEventListener('touchstart', start, { passive: true });
  box.addEventListener('touchend', end, { passive: true });
  box.addEventListener('touchcancel', end, { passive: true });
  box.addEventListener('wheel', () => { pauseLog(); scheduleResume(); }, { passive: true });
  box.addEventListener('mousedown', start);
  box.addEventListener('mouseup', end);
  // tryck = liten rörelse; skilj från skroll
  let sx = 0, sy = 0, st = 0, moved = false;
  box.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = Date.now(); moved = false; }, { passive: true });
  box.addEventListener('pointermove', e => { if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) moved = true; }, { passive: true });
  box.addEventListener('click', e => {
    if (e.target.closest('a')) return;
    const lr = e.target.closest('.lr'); if (!lr || lr.dataset.i == null || moved) return;
    const l = LOG.shown[+lr.dataset.i]; if (!l) return;
    const k = keyOf(l); if (OPEN.log.has(k)) OPEN.log.delete(k); else OPEN.log.add(k);
    pauseLog(); scheduleResume();
    const top = box.scrollTop; logRender(); box.scrollTop = top;
  });
  $('logLive').onclick = e => { e.stopPropagation(); resumeLog(); };
  // tryck på logg-rubriken: högre / helskärm
  $('logHead').addEventListener('click', e => {
    if (e.target.closest('#logLive')) return;
    const p = $('logPanel'); p.classList.toggle('tall');
    document.body.classList.toggle('logtall', p.classList.contains('tall'));
    $('logExpand').textContent = p.classList.contains('tall') ? '✕ stäng stor vy' : '⤢ större';
    box.scrollTop = box.scrollHeight;
  });
  // botkort: tryck för mer detaljer
  document.addEventListener('click', e => {
    if (e.target.closest('a')) return;
    const ag = e.target.closest('#agents .ag, #paused .ag');
    if (ag) { const n = ag.querySelector('.an b').textContent; if (OPEN.cards.has(n)) OPEN.cards.delete(n); else OPEN.cards.add(n); applyCards(); return; }
    const f = e.target.closest('#focus');
    if (f) { OPEN.focus = !OPEN.focus; applyFocus(); }
  });
}
function botExtra(name) {
  const d = S.d; if (!d) return '';
  const B = d.base || {}; const li = [];
  const lastList = (arr, u) => (arr || []).slice(0, 6).map(l => '<div class="xl mono"><span>' + esc(l[0]) + '</span><span class="dim">' + esc(l[2]) + (l[3] != null && u !== 'pp' ? ' · ' + esc(l[3]) : '') + '</span><b class="' + cls(l[4]) + '">' + sgn(l[4], u === 'pp' ? 2 : 4) + ' ' + (u === 'pp' ? 'USDC' : 'SOL') + ' ' + usdSpan(l[4], u === 'pp' ? 'USDC' : 'SOL', true) + '</b></div>').join('');
  if (name === 'A-3 v2') { const a = B.a3 || {}, t = d.a3tot || {};
    li.push('start ' + esc(a.start || '–') + ' · insats ' + num(a.size, 2) + ' SOL ' + usdSpan(a.size, 'SOL', false) + ' · max ' + int(a.maxopen) + ' öppna');
    if (d.a3tot) li.push('totalt: ' + int(t.runs) + ' körningar · ' + int(t.candidates) + ' kandidater · ' + int(t.kill) + ' stoppade · ' + int(t.skip) + ' hoppade · ' + int(t.buys) + ' köpsignaler');
    return li.map(x => '<div class="xd mono">' + x + '</div>').join('') + '<div class="xh mono">senast stängda</div>' + lastList(a.last); }
  if (name === 'KOL Watch') { const a = B.kol || {}; li.push('start ' + esc(a.start || '–') + ' · insats ' + num(a.size, 2) + ' SOL ' + usdSpan(a.size, 'SOL', false) + ' per köp');
    return li.map(x => '<div class="xd mono">' + x + '</div>').join('') + '<div class="xh mono">senast stängda</div>' + lastList(a.last); }
  if (name === 'Predict') { const a = B.pp || {}; li.push('start ' + esc(a.start || '–') + ' · ' + int(a.cycles) + ' varv · startkapital ' + num(a.eq0, 0) + ' USDC ' + usdSpan(a.eq0, 'USDC', false));
    return li.map(x => '<div class="xd mono">' + x + '</div>').join('') + '<div class="xh mono">senast stängda</div>' + lastList(a.last, 'pp'); }
  if (name === 'Klan-bot') { const a = B.klan || {}; li.push('första signal ' + esc(a.first_signal || '–') + ' · ' + int(a.wallets) + ' plånböcker följs');
    (a.near || []).slice(0, 4).forEach(n => li.push('nära: ' + esc(n[0]) + ' · ' + int(n[1]) + ' plånböcker · ' + esc(/mcap/.test(n[3] || '') ? 'marknadsvärde utanför gräns' : /entry prices/.test(n[3] || '') ? 'inga kända inköpspriser' : (n[3] || ''))));
    return li.map(x => '<div class="xd mono">' + x + '</div>').join(''); }
  if (name === 'fastwatch') { const f = d.fw || {}; li.push('snabb stop-loss/vinst-vakt för A-3:s öppna pappersaffärer · bevakar ' + int(len(f.open) || 0) + ' öppna');
    return li.map(x => '<div class="xd mono">' + x + '</div>').join(''); }
  return '<div class="xd mono">pausad – handlar inte just nu</div>';
}
function applyCards() {
  document.querySelectorAll('#agents .ag, #paused .ag').forEach(ag => {
    const n = ag.querySelector('.an b').textContent; const open = OPEN.cards.has(n);
    ag.classList.toggle('exp', open);
    let x = ag.querySelector('.extra');
    if (open && !x) { x = document.createElement('div'); x.className = 'extra'; ag.appendChild(x); }
    if (open) x.innerHTML = botExtra(n) + '<div class="xtip mono">tryck igen för att fälla ihop</div>';
    if (!open && x) x.remove();
  });
}
function applyFocus() {
  const f = $('focus'); let x = f.querySelector('.extra');
  f.classList.toggle('exp', OPEN.focus);
  if (!OPEN.focus) { if (x) x.remove(); return; }
  if (!x) { x = document.createElement('div'); x.className = 'extra'; f.appendChild(x); }
  const tr = ((S.d && S.d.trades) || []).slice().sort((a, b) => Date.parse(b.ex) - Date.parse(a.ex)).slice(0, 12);
  x.innerHTML = '<div class="xh mono">senaste 12 stängda · papper</div>' + tr.map(t => '<div class="xl mono"><span style="color:' + (BOTC[t.bot] || '#c7d2e0') + '">' + esc(t.bot) + '</span><span>$' + esc(t.sym) + ' <span class="dim">' + esc(t.exL || '') + '</span></span><b class="' + cls(t.pnl) + '">' + sgn(t.pnl, t.unit === 'USDC' ? 2 : 4) + ' ' + esc(t.unit || '') + ' ' + usdSpan(t.pnl, t.unit, true) + '</b></div>').join('') + '<div class="xtip mono">tryck igen för att fälla ihop</div>';
}

/* ---------- v13: Astra-stil – hjul med botar, beslut, radar, staplar ---------- */
const NODES = [
  { i: 0, ini: 'A3', name: 'A-3 v2', c: C.a3 }, { i: 1, ini: 'FW', name: 'fastwatch', c: C.fw }, { i: 2, ini: 'KO', name: 'KOL Watch', c: C.kol },
  { i: 3, ini: 'KL', name: 'Klan-bot', c: C.kl }, { i: 4, ini: 'PR', name: 'Predict', c: C.pp },
  { i: 5, ini: 'BX', name: 'Blixt · pausad', c: '#8a86a0', off: 1 }, { i: 6, ini: 'SN', name: 'Sniper · pausad', c: '#8a86a0', off: 1 },
];
let orbitBuilt = false;
function buildOrbit() {
  const n = NODES.length;
  $('orbit').innerHTML = NODES.map((o, k) => '<div class="nd' + (o.off ? ' off' : '') + '" data-i="' + o.i + '" style="--a:' + (k * 360 / n - 90) + 'deg;--r:73px;--bc:' + o.c + '"><div class="oi"><div class="oj"><div class="ob">' + o.ini + '</div><span class="olb">' + esc(o.name) + '</span></div></div></div>').join('');
  orbitBuilt = true;
}
const VERD = { 'KÖP': ['KÖP', 'buy'], NEKAT: ['NEKAT', 'deny'], HOPPA: ['HOPPA', 'skip'], STOPP: ['STOPP', 'stop'], 'GODKÄND': ['OK', 'ok'] };
function renderWheel(d, sts) {
  if (!orbitBuilt) buildOrbit();
  document.querySelectorAll('#orbit .nd').forEach(n => { const i = +n.dataset.i; if (i < 5) n.classList.toggle('live', isOn(sts[i])); });
  const tot = d.a3tot || {}; const lastRun = (d.runs || [])[(d.runs || []).length - 1];
  // a3tot saknas ibland i bots.json: då summeras senaste körningarna (riktiga rader) och det står vad som visas
  const rs = d.runs || []; const fb = !d.a3tot && rs.length; const sm = k => rs.reduce((s, r) => s + (+r[k] || 0), 0);
  const S4 = fb ? [['kandidater', int(sm(1)), C.kl], ['gallrade', '–', C.pink], ['stoppade', int(sm(4)), C.kol], ['köpsignaler', int(sm(6)), C.lime]]
    : [['kandidater', int(tot.candidates), C.kl], ['gallrade', int(tot.gated), C.pink], ['stoppade', int(tot.kill), C.kol], ['köpsignaler', int(tot.buys), C.lime]];
  $('wstats').innerHTML = S4.map(s => '<div class="ws" style="--bc:' + s[2] + '"><b>' + s[1] + '</b><span>' + s[0] + '</span></div>').join('');
  $('wcSpin').textContent = isOn(sts[0]) ? 'SKANNAR' + (lastRun ? ' · ' + int(lastRun[1]) + ' nu' : '') : 'VILAR';
  verdictShow();
  const fw = d.fw || {}; const nOpen = len(fw.open) || 0; const fk = Object.keys(fw.last || {});
  $('radN').textContent = int(nOpen);
  $('posTxt').textContent = nOpen + ' öppna';
  $('posSub').textContent = fk.length ? 'senast ' + num(fw.last[fk[0]], 2) + '×' : 'fastwatch vaktar';
  const B = d.base || {}; const a3 = B.a3 || {}, kol = B.kol || {}, pp = B.pp || {};
  const cl = (a3.closed || 0) + (kol.closed || 0) + (pp.closed || 0), wn = (a3.wins || 0) + (kol.wins || 0) + (pp.wins || 0);
  const sol = (d.trades || []).filter(t => t.unit !== 'USDC' && t.pnl != null);
  const best = sol.length ? sol.reduce((m, t) => t.pnl > m.pnl ? t : m) : null, worst = sol.length ? sol.reduce((m, t) => t.pnl < m.pnl ? t : m) : null;
  const mx = Math.max(Math.abs(best ? best.pnl : 0), Math.abs(worst ? worst.pnl : 0)) || 1;
  const bar = (k, v, w, c) => '<div class="wb" style="--bc:' + c + '"><span>' + k + '</span><div class="bar"><i style="--w:' + (w == null ? 0 : Math.max(2, Math.min(100, w))) + '%"></i></div><b>' + v + '</b></div>';
  $('wbars').innerHTML = bar('träffar', cl ? num(wn / cl * 100, 0) + ' %' : '–', cl ? wn / cl * 100 : null, C.g) +
    bar('bästa', best ? sgn(best.pnl, 3) : '–', best ? Math.abs(best.pnl) / mx * 100 : null, C.lime) +
    bar('sämsta', worst ? sgn(worst.pnl, 3) : '–', worst ? Math.abs(worst.pnl) / mx * 100 : null, C.r) +
    '<div class="vsym dim" style="font-size:7.5px;font-weight:400;margin:0">träffar = alla botar · bästa/sämsta = SOL, senaste ' + sol.length + ' affärer' + (fb ? ' · vänstra siffrorna = summa av senaste ' + rs.length + ' A-3-körningar' : '') + '</div>';
}
let vIdx = 0;
function verdictShow(flip) {
  const d = S.d; const dec = ((d && d.dec) || []).slice(-8); const v = $('verdict');
  if (!dec.length) { v.textContent = '–'; $('vsym').textContent = ''; $('vwhy').textContent = ''; return; }
  const x = dec[(dec.length - 1 - (vIdx % dec.length))]; const m = VERD[x.k] || [String(x.k).toUpperCase(), 'skip'];
  v.textContent = m[0]; $('vsym').textContent = '$' + (x.sym || '–'); $('vwhy').textContent = (x.t || '') + (x.why ? ' · ' + x.why : '');
  [$('wheel'), document.querySelector('.wright')].forEach(el => { el.className = el.className.replace(/\bv-\w+/g, '').trim() + ' v-' + m[1]; });
  if (flip && !REDUCED) { v.classList.remove('flip'); void v.offsetWidth; v.classList.add('flip'); }
}
setInterval(() => { if (document.hidden || REDUCED || !S.d) return; const v = $('verdict'); if (!v) return; v.classList.remove('flip'); void v.offsetWidth; v.classList.add('flip'); }, 4500);

function renderPbars(d) {
  const tr = (d.trades || []).slice().sort((a, b) => Date.parse(a.ex) - Date.parse(b.ex)).filter(t => t.unit !== 'USDC' && t.pnl != null).slice(-28);
  if (!tr.length) { $('pbars').innerHTML = ''; return; }
  const mx = Math.max(...tr.map(t => Math.abs(t.pnl))) || 1;
  $('pbars').innerHTML = tr.map((t, i) => '<i class="' + (t.pnl >= 0 ? 'w' : 'l') + '" style="--i:' + i + ';height:' + Math.max(8, Math.abs(t.pnl) / mx * 100) + '%" title="' + esc(t.sym) + '"></i>').join('') + '<span class="lb mono">resultat/affär · SOL' + (PX.usd ? ' · ' + usdTxt(mx, 'SOL') + ' ≈ högst' : '') + '</span>';
}
function confetti() {
  if (REDUCED || document.hidden) return;
  const cols = [C.pp, C.fw, C.kol, C.lime, C.teal, C.kl, C.a3];
  for (let i = 0; i < 26; i++) {
    const e = document.createElement('i'); e.className = 'cf';
    const a = Math.random() * Math.PI * 2, s = 90 + Math.random() * 150;
    e.style.cssText = 'left:' + (innerWidth / 2) + 'px;top:90px;background:' + cols[i % cols.length] + ';--dx:' + Math.cos(a) * s + 'px;--dy:' + (Math.sin(a) * s + 120) + 'px;--rot:' + (Math.random() * 720 - 360) + 'deg';
    document.body.appendChild(e); setTimeout(() => e.remove(), 1700);
  }
}

/* ---------- v15: levande graf (som panelen i videon): saldo-kurva byggd av riktiga affärer, markörer, glöd, live-pris ---------- */
const CH = { sel: 'tot', key: '', geo: null, tipT: null };
const SERS = [
  { id: 'tot', name: 'Totalt', lbl: 'SALDO · TOTALT', c: C.teal, unit: 'SOL' },
  { id: 'a3', name: 'A-3 v2', lbl: 'SALDO · A-3 v2', bot: 'A-3 v2', c: C.a3, unit: 'SOL' },
  { id: 'kol', name: 'KOL Watch', lbl: 'SALDO · KOL WATCH', bot: 'KOL Watch', c: C.kol, unit: 'SOL' },
  { id: 'pp', name: 'Predict', lbl: 'SALDO · PREDICT', bot: 'Predict', c: C.pp, unit: 'USDC' },
];
function seriesOf(d, s) {
  const B = d.base || {};
  const eq0 = { a3: (B.a3 || {}).eq0, kol: (B.kol || {}).eq0, pp: (B.pp || {}).eq0 };
  const start = s.id === 'tot' ? ((eq0.a3 || 0) + (eq0.kol || 0)) : eq0[s.id];
  if (!(start > 0)) return null;
  const tr = (d.trades || []).filter(t => t.pnl != null && (s.id === 'tot' ? t.unit !== 'USDC' : t.bot === s.bot)).slice().sort((a, b) => Date.parse(a.ex) - Date.parse(b.ex));
  let v = start; const pts = [{ v: start }];
  tr.forEach(t => { v += t.pnl; pts.push({ v, t }); });
  return { s, start, pts, tr };
}
function ema(vals, p) { const k = 2 / (p + 1); const o = []; vals.forEach((x, i) => o.push(i ? o[i - 1] + k * (x - o[i - 1]) : x)); return o; }
const dec = s => s.unit === 'USDC' ? 2 : 3;
function chartTabs() {
  $('lcTabs').innerHTML = SERS.map(s => '<button class="lct' + (s.id === CH.sel ? ' on' : '') + '" data-id="' + s.id + '" style="--bc:' + s.c + '">' + esc(s.name) + '</button>').join('');
}
function renderChart() {
  const d = S.d; if (!d) return;
  const s = SERS.find(x => x.id === CH.sel) || SERS[0];
  const ser = seriesOf(d, s); const box = $('lcSvg');
  $('lcLbl').textContent = s.lbl; $('lcUnit').textContent = s.unit;
  if (!ser || ser.pts.length < 2) {
    CH.key = ''; CH.geo = null; box.innerHTML = '<div class="empty" style="padding:50px 0">ingen kurva än – väntar på första stängda affären</div>';
    $('lcVal').textContent = '–'; $('lcUsd').textContent = '≈ $ –'; $('lcChg').textContent = '–'; $('lcChg2').textContent = ''; $('lcWl').textContent = ''; return;
  }
  const n = ser.pts.length, last = ser.pts[n - 1].v, dd = dec(s), up = last >= ser.start;
  const wins = ser.tr.filter(t => t.pnl > 0).length, loss = ser.tr.length - wins;
  countUp('lcVal', last, dd);
  $('lcUsd').textContent = s.unit === 'USDC' ? '= ' + usdTxt(last, 'USDC') : '≈ ' + usdTxt(last, 'SOL');
  const diff = last - ser.start, pct = diff / ser.start * 100;
  $('lcChg').textContent = sgn(pct, 2) + ' %'; $('lcChg').className = 'lc-chg mono ' + cls(diff);
  $('lcChg2').innerHTML = '<span class="' + cls(diff) + '">' + sgn(diff, dd + 1) + ' ' + s.unit + '</span> ' + usdSpan(diff, s.unit, true) + ' sedan start';
  $('lcWl').innerHTML = '<span class="g">' + wins + ' vinst</span> · <span class="r">' + loss + ' förlust</span> · träff ' + (ser.tr.length ? num(wins / ser.tr.length * 100, 0) + ' %' : '–');
  const lt = ser.tr[ser.tr.length - 1];
  $('lcFoot').textContent = 'tryck eller dra på grafen för detaljer · ' + ser.tr.length + ' affärer' + (lt ? ' · senast ' + (lt.exL || '') : '') + ' · realiserat';
  tagUsd();
  const Wd = Math.max(280, Math.round(box.clientWidth || 346)), H = 200;
  const key = s.id + '|' + n + '|' + last.toFixed(5) + '|' + Wd;
  if (key === CH.key) return; CH.key = key;
  const pL = 6, pR = 56, pT = 16, pB = 140, vT = 150, vB = 176, pW = Wd - pL - pR;
  const vals = ser.pts.map(p => p.v); const lo = Math.min(...vals, ser.start), hi = Math.max(...vals, ser.start); const pad = (hi - lo) * 0.14 || 0.01 * ser.start;
  const a = lo - pad, b = hi + pad;
  const X = i => pL + i / (n - 1) * pW, Y = v => pT + (1 - (v - a) / (b - a)) * (pB - pT);
  const xs = vals.map((v, i) => X(i)), ys = vals.map(Y);
  const line = ys.map((y, i) => (i ? 'L' : 'M') + xs[i].toFixed(1) + ' ' + y.toFixed(1)).join(' ');
  const mkEma = (p, col, op) => { const e = ema(vals, p); return '<path class="lc-ema" d="' + e.map((v, i) => (i ? 'L' : 'M') + xs[i].toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ') + '" stroke="' + col + '" opacity="' + op + '" pathLength="1"/>'; };
  let g = '<svg viewBox="0 0 ' + Wd + ' ' + H + '" width="' + Wd + '" height="' + H + '" role="img" aria-label="Saldo-kurva">';
  g += '<defs><linearGradient id="lcg" gradientUnits="userSpaceOnUse" x1="' + pL + '" y1="0" x2="' + (Wd - pR) + '" y2="0"><stop offset="0" stop-color="' + C.a3 + '"/><stop offset=".5" stop-color="' + C.kl + '"/><stop offset="1" stop-color="' + (up ? C.lime : C.pink) + '"/></linearGradient>' +
    '<linearGradient id="lcf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + (up ? C.teal : C.pink) + '" stop-opacity=".34"/><stop offset="1" stop-color="' + C.a3 + '" stop-opacity="0"/></linearGradient>' +
    '<filter id="lcb" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>';
  for (let k = 0; k < 5; k++) { const y = pT + k / 4 * (pB - pT), v = b - k / 4 * (b - a); g += '<line class="lc-grid" x1="' + pL + '" x2="' + (Wd - pR) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/><text class="lc-ax" x="' + (Wd - pR + 5) + '" y="' + (y + 3).toFixed(1) + '">' + num(v, s.unit === 'USDC' ? 1 : 2) + '</text>'; }
  g += '<path class="lc-area" d="' + line + ' L' + xs[n - 1].toFixed(1) + ' ' + pB + ' L' + xs[0].toFixed(1) + ' ' + pB + ' Z" fill="url(#lcf)"/>';
  const mxv = Math.max(...ser.tr.map(t => Math.abs(t.pnl)), 1e-9);
  ser.tr.forEach((t, i) => { const h = Math.max(2, Math.abs(t.pnl) / mxv * (vB - vT)), bw = Math.max(2, Math.min(9, pW / n * 0.6)); g += '<rect class="lc-vol" style="--i:' + i + '" x="' + (xs[i + 1] - bw / 2).toFixed(1) + '" y="' + (vB - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="1" fill="' + (t.pnl > 0 ? C.g : C.r) + '"/>'; });
  g += '<text class="lc-ax" x="' + pL + '" y="' + (vT - 3) + '" fill="#6f6890">resultat per affär</text>';
  const ys0 = Y(ser.start); g += '<line class="lc-start" x1="' + pL + '" x2="' + (Wd - pR) + '" y1="' + ys0.toFixed(1) + '" y2="' + ys0.toFixed(1) + '"/><rect x="' + pL + '" y="' + (ys0 - 12).toFixed(1) + '" width="62" height="10" rx="3" fill="#04060a" opacity=".8"/><text class="lc-ax" x="' + (pL + 3) + '" y="' + (ys0 - 4).toFixed(1) + '" fill="' + C.kol + '">START ' + num(ser.start, s.unit === 'USDC' ? 0 : 2) + '</text>';
  g += mkEma(8, C.kl, .75) + mkEma(3, C.kol, .85);
  g += '<path class="lc-glow" d="' + line + '" stroke="' + (up ? C.teal : C.pink) + '" filter="url(#lcb)"/><path class="lc-line" id="lcLine" d="' + line + '" stroke="url(#lcg)" pathLength="1"/>';
  // markörer
  const tagIdx = new Set(); tagIdx.add(n - 1);
  let bi = 0, wi = 0; ser.tr.forEach((t, i) => { if (t.pnl > ser.tr[bi].pnl) bi = i; if (t.pnl < ser.tr[wi].pnl) wi = i; }); if (ser.tr.length) { tagIdx.add(bi + 1); tagIdx.add(wi + 1); }
  ser.tr.forEach((t, i) => { const x = xs[i + 1], y = ys[i + 1], w = t.pnl > 0, c = w ? C.g : C.r;
    const big = tagIdx.has(i + 1); g += '<g class="lc-mk" style="--i:' + i + '">' + (big ? '<path d="' + (w ? 'M' + (x - 3.5) + ' ' + (y + 9) + ' L' + x + ' ' + (y + 4) + ' L' + (x + 3.5) + ' ' + (y + 9) + ' Z' : 'M' + (x - 3.5) + ' ' + (y - 9) + ' L' + x + ' ' + (y - 4) + ' L' + (x + 3.5) + ' ' + (y - 9) + ' Z') + '" fill="' + c + '"/>' : '') + '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (big ? 3 : 1.7) + '" fill="' + c + '" stroke="#04060a" stroke-width="' + (big ? 1.2 : .6) + '"/></g>'; });
  const placed = [];
  [...tagIdx].sort((p, q) => q - p).forEach(k => { const t = ser.pts[k].t; if (!t) return; const w = t.pnl > 0, txt = (w ? 'Sälj ' : 'Stopp ') + sgn(t.pnl, s.unit === 'USDC' ? 2 : 3), tw = txt.length * 5.1 + 10;
    const tx = Math.max(pL, Math.min(Wd - pR - tw - 6, xs[k] - tw / 2)), ty = w ? Math.max(pT - 6, ys[k] - 22) : Math.min(pB - 12, ys[k] + 11);
    if (placed.some(q => tx < q[0] + q[2] + 3 && tx + tw + 3 > q[0] && ty < q[1] + 15 && ty + 15 > q[1])) return; placed.push([tx, ty, tw]);
    g += '<g class="lc-tag" style="--i:' + k + '"><rect x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" width="' + tw.toFixed(1) + '" height="13" rx="4" fill="' + (w ? '#07381f' : '#3a0a16') + '" stroke="' + (w ? C.g : C.r) + '" stroke-width=".8"/><text x="' + (tx + tw / 2).toFixed(1) + '" y="' + (ty + 9.4).toFixed(1) + '" text-anchor="middle" fill="' + (w ? C.g : '#ff6b86') + '">' + esc(txt) + '</text></g>'; });
  // x-axel
  [0, Math.round((n - 1) / 3), Math.round(2 * (n - 1) / 3), n - 1].filter((v, i, arr) => arr.indexOf(v) === i).forEach((k, j, arr) => { const t = ser.pts[k].t; const lb = k === 0 ? 'start' : ((t && t.exL) || '').split(' ')[0]; g += '<text class="lc-ax" x="' + xs[k].toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle') + '">' + esc(lb) + '</text>'; });
  // nuvarande värde
  const ly = ys[n - 1], tc = up ? C.g : C.r, ty2 = Math.max(pT + 2, Math.min(pB - 30, ly - 8));
  g += '<line class="lc-now" x1="' + xs[n - 1].toFixed(1) + '" x2="' + (Wd - pR + 2) + '" y1="' + ly.toFixed(1) + '" y2="' + ly.toFixed(1) + '" stroke="' + tc + '"/>';
  g += '<g class="lc-ptag"><rect x="' + (Wd - pR + 6) + '" y="' + ty2.toFixed(1) + '" width="' + (pR - 8) + '" height="16" rx="4" fill="' + tc + '"/><text x="' + (Wd - pR / 2 + 2).toFixed(1) + '" y="' + (ty2 + 11.2).toFixed(1) + '" text-anchor="middle" fill="#04060a" font-weight="700">' + num(last, dd) + '</text>' +
    '<rect x="' + (Wd - pR + 6) + '" y="' + (ty2 + 18).toFixed(1) + '" width="' + (pR - 8) + '" height="14" rx="4" fill="#2a2306" stroke="' + C.kol + '" stroke-width=".8"/><text id="lcTagUsd" x="' + (Wd - pR / 2 + 2).toFixed(1) + '" y="' + (ty2 + 28).toFixed(1) + '" text-anchor="middle" fill="' + C.kol + '"></text></g>';
  g += '<circle class="lc-ping" cx="' + xs[n - 1].toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="4" stroke="' + tc + '"/><circle class="lc-dot" cx="' + xs[n - 1].toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="3.6" fill="' + tc + '" stroke="#fff" stroke-width="1.2"/>';
  g += '<line id="lcCross" class="lc-cross" y1="' + pT + '" y2="' + vB + '" x1="0" x2="0" hidden/><circle id="lcCdot" r="4.5" fill="none" stroke="#fff" stroke-width="1.5" hidden/>';
  g += '</svg>';
  box.innerHTML = g;
  CH.geo = { xs, ys, pL, pR, pW, Wd, ser, s, pT, vB };
  tagUsd();
}
function tagUsd() { try { if (typeof renderV8Gauge === 'function') renderV8Gauge(); } catch (e) {}
 const t = $('lcTagUsd'); if (!t || !CH.geo) return; const ser = CH.geo.ser; t.textContent = CH.geo.s.unit === 'USDC' ? '$' + num(ser.pts[ser.pts.length - 1].v, 0) : (PX.usd ? '$' + num(ser.pts[ser.pts.length - 1].v * PX.usd, 0) : '$ –'); }
function chartHover(clientX, show) {
  const G = CH.geo, tip = $('lcTip'); if (!G) return;
  const r = $('lcSvg').getBoundingClientRect(); const px = clientX - r.left;
  const cross = $('lcCross'), cd = $('lcCdot'); if (!cross) return;
  if (!show) { cross.setAttribute('hidden', ''); cd.setAttribute('hidden', ''); tip.hidden = true; return; }
  let i = Math.round((px - G.pL) / G.pW * (G.xs.length - 1)); i = Math.max(0, Math.min(G.xs.length - 1, i));
  const x = G.xs[i], y = G.ys[i], p = G.ser.pts[i], t = p.t, u = G.s.unit, dd = dec(G.s);
  cross.removeAttribute('hidden'); cd.removeAttribute('hidden'); cross.setAttribute('x1', x); cross.setAttribute('x2', x); cd.setAttribute('cx', x); cd.setAttribute('cy', y);
  tip.innerHTML = i === 0 ? '<b>START</b><br>saldo ' + num(p.v, dd) + ' ' + u + (u === 'SOL' ? ' ' + usdSpan(p.v, 'SOL', false) : '')
    : '<b style="color:' + (BOTC[t.bot] || '#fff') + '">' + esc(t.bot) + '</b> $' + esc(t.sym) + ' <span class="dim">' + esc(t.exL || '') + (t.why ? ' · ' + esc(t.why) : '') + '</span><br><span class="' + cls(t.pnl) + '">' + sgn(t.pnl, dd + 1) + ' ' + u + '</span> ' + usdSpan(t.pnl, u, true) + ' · saldo ' + num(p.v, dd) + ' ' + usdSpan(p.v, u, false);
  tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(2, Math.min(r.width - tw - 2, x - tw / 2)) + 'px';
  clearTimeout(CH.tipT); if (!show.hold) CH.tipT = setTimeout(() => chartHover(0, false), 5000);
}
function initChart() {
  chartTabs();
  $('lcTabs').addEventListener('click', e => { const b = e.target.closest('.lct'); if (!b) return; CH.sel = b.dataset.id; CH.key = ''; chartTabs(); renderChart(); });
  const box = $('lcSvg'); let drag = false;
  box.addEventListener('pointerdown', e => { drag = true; chartHover(e.clientX, { hold: true }); }, { passive: true });
  box.addEventListener('pointermove', e => { if (drag || e.pointerType === 'mouse') chartHover(e.clientX, { hold: drag }); }, { passive: true });
  const end = () => { if (drag) { drag = false; clearTimeout(CH.tipT); CH.tipT = setTimeout(() => chartHover(0, false), 4000); } };
  box.addEventListener('pointerup', end, { passive: true }); box.addEventListener('pointercancel', () => { drag = false; chartHover(0, false); }, { passive: true });
  box.addEventListener('mouseleave', () => chartHover(0, false));
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { CH.key = ''; renderChart(); }, 200); });
}

/* ticker med senaste stängda affärer (riktiga) */
let tkKey = '';
function renderTicker(d) {
  const tr = (d.trades || []).slice().sort((a, b) => Date.parse(b.ex) - Date.parse(a.ex)).slice(0, 14);
  const key = tr.map(tkey).join(','); if (key === tkKey) { tickerUsd(); return; } tkKey = key;
  const one = tr.map(t => '<span class="tki"><b style="color:' + (BOTC[t.bot] || '#c7d2e0') + '">' + esc(t.bot) + '</b> $' + esc(t.sym) + ' <em class="' + cls(t.pnl) + '">' + sgn(t.pnl, t.unit === 'USDC' ? 2 : 4) + ' ' + esc(t.unit || '') + '</em> <span class="usd tku" data-p="' + t.pnl + '" data-u="' + esc(t.unit || '') + '"></span></span>').join('<i class="tks">◆</i>');
  $('ticker').innerHTML = one ? '<span class="tkr">' + one + '<i class="tks">◆</i></span><span class="tkr" aria-hidden="true">' + one + '<i class="tks">◆</i></span>' : '';
  tickerUsd();
}
function tickerUsd() { document.querySelectorAll('#ticker .tku').forEach(el => { el.textContent = (el.dataset.u === 'USDC' ? '' : '≈ ') + usdTxt(+el.dataset.p, el.dataset.u, true); }); }

/* små kurvor och puls i botkorten */
function sparkHTML(id, c) {
  const d = S.d; const sid = { a3: 'a3', kol: 'kol', pp: 'pp' }[id];
  const ser = sid ? seriesOf(d, SERS.find(x => x.id === sid)) : null;
  if (!ser || ser.pts.length < 2) return '<div class="spk ecg" style="--bc:' + c + '"><svg viewBox="0 0 300 30" preserveAspectRatio="none"><path class="ecgb" d="M0 15 H70 l5 -3 l5 3 H110 l6 -13 l8 26 l6 -18 l5 5 H190 l5 -3 l5 3 H300" pathLength="1"/><path class="ecgl" d="M0 15 H70 l5 -3 l5 3 H110 l6 -13 l8 26 l6 -18 l5 5 H190 l5 -3 l5 3 H300" pathLength="1"/></svg><span class="spl mono">puls · lever</span></div>';
  const vals = ser.pts.map(p => p.v), lo = Math.min(...vals), hi = Math.max(...vals), rg = (hi - lo) || 1, n = vals.length;
  const xy = vals.map((v, i) => [i / (n - 1) * 300, 4 + (1 - (v - lo) / rg) * 22]);
  const path = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const l = xy[n - 1], up = vals[n - 1] >= vals[0];
  return '<div class="spk" style="--bc:' + c + '"><svg viewBox="0 0 300 30" preserveAspectRatio="none"><path class="spa" d="' + path + ' L300 30 L0 30 Z" fill="' + c + '"/><path class="spg" d="' + path + '" pathLength="1" stroke="' + c + '"/></svg><i class="spd" style="top:' + (l[1] / 30 * 100).toFixed(1) + '%;background:' + (up ? C.g : C.r) + '"></i><span class="spl mono">' + (n - 1) + ' affärer · ' + (up ? '▲' : '▼') + ' ' + num(vals[n - 1], ser.s.unit === 'USDC' ? 2 : 3) + '</span></div>';
}
function glitch(el) { if (REDUCED || !el) return; el.classList.remove('gl'); void el.offsetWidth; el.classList.add('gl'); }
function renderWticks(d) {
  const tr = (d.trades || []).slice().sort((a, b) => Date.parse(a.ex) - Date.parse(b.ex)).filter(t => t.pnl != null).slice(-36);
  const mxS = Math.max(...tr.filter(t => t.unit !== 'USDC').map(t => Math.abs(t.pnl)), 1e-9), mxU = Math.max(...tr.filter(t => t.unit === 'USDC').map(t => Math.abs(t.pnl)), 1e-9);
  $('wticks').innerHTML = tr.map((t, i) => { const k = Math.abs(t.pnl) / (t.unit === 'USDC' ? mxU : mxS); return '<i style="--a:' + (i * 360 / tr.length).toFixed(1) + 'deg;--h:' + (5 + 8 * k).toFixed(1) + 'px;--c:' + (t.pnl > 0 ? C.g : C.r) + '"></i>'; }).join('');
}

/* ---------- v16: Grok Bot Trading Desk-stil – allt från bots.json, '–' när data saknas ---------- */
const V8 = { step: 0, lock: null, built: '', feedTop: null };
const V8C = [C.kol, C.kl, C.pp, C.lime, C.fw, C.a3, C.teal, C.pink];
const v8terms = d => (Array.isArray(d.terms) ? d.terms : ((d.base || {}).x || {}).terms || []).filter(t => t && t.term).slice(0, 8);
const v8short = s => { s = String(s || '').replace(/^\$/, ''); return s.length > 4 ? s.slice(0, 3) : s.toUpperCase(); };
const v8norm = s => String(s || '').replace(/^\$/, '').toUpperCase();

/* yttre ring: X-trenderna med poängbåge (poäng 0–100) */
function renderV8Ring(d) {
  const ring = $('v8ring'); if (!ring) return;
  const ts = v8terms(d); const n = ts.length;
  $('v8xcnt').textContent = n ? n + ' st' + (d.xgen ? ' · ' + d.xgen : '') : '–';
  const key = ts.map(t => t.term).join('|');
  if (key !== V8.built) {
    V8.built = key;
    ring.innerHTML = ts.map((t, k) => { const c = V8C[k % V8C.length];
      return '<div class="v8o" data-k="' + k + '" data-sym="' + esc(v8norm(t.term)) + '" style="--a:' + (k * 360 / n - 90).toFixed(2) + 'deg;--bc:' + c + '"><div class="v8k">' +
        '<svg class="v8arc" viewBox="0 0 48 48"><circle class="v8bg" cx="24" cy="24" r="21"/><circle class="v8fg" cx="24" cy="24" r="21" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>' +
        '<div class="v8b">' + esc(v8short(t.term)) + '</div><div class="v8lb"><b>$' + esc(t.term) + '</b><small></small></div></div></div>'; }).join('');
  }
  ts.forEach((t, k) => { const o = ring.querySelector('.v8o[data-k="' + k + '"]'); if (!o) return;
    o.dataset.ab = (k * 360 / n - 90).toFixed(2);
    const sc = (t.score != null && !isNaN(t.score)) ? Math.max(0, Math.min(100, +t.score)) : null;
    o.querySelector('.v8fg').style.strokeDashoffset = sc == null ? 100 : (100 - sc);
    o.querySelector('.v8lb small').textContent = sc == null ? 'poäng –' : 'poäng ' + int(sc); });
  v8Spin();
}
/* etiketten läggs utåt från ringen så den inte hamnar över botarna */
function v8Labels() {
  const os = document.querySelectorAll('#v8ring .v8o'); const n = os.length; if (!n) return;
  os.forEach(o => { const ang = ((+o.dataset.ab - (V8.step % n) * 360 / n) % 360 + 360) % 360; const lb = o.querySelector('.v8lb');
    lb.classList.remove('v8up', 'v8lt', 'v8rt');
    if (ang > 240 && ang < 300) lb.classList.add('v8up');
    });
}
function v8Spin() {
  const os = document.querySelectorAll('#v8ring .v8o'); const n = os.length; if (!n) return;
  const deg = -(V8.step % n) * 360 / n;
  os.forEach(o => o.style.setProperty('--spin', deg.toFixed(2) + 'deg'));
  v8Labels();
}

/* beslutsknappen visar alltid senaste A-3-beslutet (som BUY/SELL/STOP i videon) */
function v8Latest() { const dec = (S.d && S.d.dec) || []; return dec.length ? dec[dec.length - 1] : null; }

/* siktlinje från lejonet till den X-trend som matchar senaste A-3-beslutet – annars till den med högst poäng */
function v8PickLock() {
  const os = [...document.querySelectorAll('#v8ring .v8o')]; if (!os.length) { V8.lock = null; return; }
  const ld = v8Latest(); const sym = ld ? v8norm(ld.sym) : '';
  const hit = sym ? os.find(o => o.dataset.sym === sym) : null;
  V8.lock = hit ? +hit.dataset.k : 0; V8.lockMatch = !!hit;
  os.forEach(o => { const on = +o.dataset.k === V8.lock; o.classList.toggle('v8lock', on); o.classList.toggle('v8dim', !on); });
}
function v8Aim() {
  const svg = $('v8aim'), arena = document.querySelector('.v8main'); if (!svg || !arena || !S.d) return;
  const core = $('wcore'); const o = V8.lock == null ? null : document.querySelector('#v8ring .v8o[data-k="' + V8.lock + '"] .v8b');
  if (!core || !o) { svg.innerHTML = ''; return; }
  const A = arena.getBoundingClientRect(), c = core.getBoundingClientRect(), t = o.getBoundingClientRect();
  if (!A.width) return;
  svg.setAttribute('viewBox', '0 0 ' + A.width.toFixed(0) + ' ' + A.height.toFixed(0));
  const cx = c.left + c.width / 2 - A.left, cy = c.top + c.height / 2 - A.top, tx = t.left + t.width / 2 - A.left, ty = t.top + t.height / 2 - A.top;
  const dx = tx - cx, dy = ty - cy, L = Math.hypot(dx, dy) || 1, r0 = c.width / 2 + 6, r1 = t.width / 2 + 9;
  if (L < r0 + r1) { svg.innerHTML = ''; return; }
  const col = getComputedStyle(o).borderTopColor || '#ffe14d';
  const x1 = cx + dx / L * r0, y1 = cy + dy / L * r0, x2 = cx + dx / L * (L - r1), y2 = cy + dy / L * (L - r1);
  svg.innerHTML = '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + col + '" style="color:' + col + '"/>' +
    '<circle cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="' + (t.width / 2 + 9).toFixed(1) + '" fill="none" stroke="' + col + '" stroke-width="1.2"/>';
}
let v8raf = 0, v8aimUntil = 0;
function v8AimLoop(ms) { v8aimUntil = Math.max(v8aimUntil, performance.now() + ms); if (v8raf) return;
  const f = () => { v8Aim(); if (performance.now() < v8aimUntil && !document.hidden) v8raf = requestAnimationFrame(f); else { v8raf = 0; v8Aim(); } };
  v8raf = requestAnimationFrame(f); }

/* positionskort: A-3 v2:s öppna pappersaffärer med senaste multipel */
function renderV8Pos(d) {
  const box = $('v8pos'); if (!box) return;
  const a3 = (d.base || {}).a3 || {}; const op = Array.isArray(a3.open) ? a3.open : null;
  let h = '<div class="v8ph mono">POSITION · A-3 v2 · PAPPER</div>';
  if (!op) h += '<div class="v8flat mono">–</div><div class="v8pf mono">öppna affärer saknas i datan</div>';
  else if (!op.length) h += '<div class="v8flat mono">INGA ÖPPNA</div><div class="v8pf mono">väntar på nästa köp · papper</div>';
  else h += op.slice(0, 3).map(p => { const m = p[2], u = p[3]; const w = m != null ? Math.max(2, Math.min(100, m / 2 * 100)) : 0; const mc = m == null ? '#6f6890' : m >= 1 ? C.g : C.r;
      return '<div class="v8pr mono"><b>$' + esc(p[0]) + '</b><span class="v8mx" style="color:' + mc + '">' + (m != null ? num(m, 2) + '×' : '–') + '</span>' +
        '<small><span>' + esc(p[1] || '') + '</span><span class="' + cls(u) + '">' + sgn(u, 4) + ' SOL ' + usdSpan(u, 'SOL', true) + '</span></small>' +
        '<span class="v8mxb"><i style="--w:' + w.toFixed(1) + '%;--mc:' + mc + '"></i><u></u></span></div>'; }).join('') +
    '<div class="v8pf mono">' + op.length + ' öppna · strecket = 1,00× (inköp) · senaste markering</div>';
  box.innerHTML = h;
}

/* ×-mätare: saldo delat med startsaldo för vald graf */
function renderV8Gauge() {
  const el = $('v8side'); if (!el) return;
  const G = CH.geo; if (!S.d || !G) { el.innerHTML = '<div class="v8gt mono">× SEDAN START</div><div class="v8gx mono">–</div>'; return; }
  const ser = G.ser, s = G.s, last = ser.pts[ser.pts.length - 1].v, x = last / ser.start;
  const lo = 0.5, hi = 1.5, pos = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
  const p = pos(x), mid = pos(1), mc = x >= 1 ? C.g : C.r;
  const left = Math.min(p, mid), w = Math.abs(p - mid);
  const dd = dec(s);
  el.innerHTML = '<div class="v8gx mono" style="color:' + mc + '">×' + num(x, 3) + '</div>' +
    '<div class="v8gc"><div class="v8gt mono">× sedan start · ' + esc(s.name) + '</div><div class="v8gb"><i style="left:' + left.toFixed(1) + '%;width:' + w.toFixed(1) + '%;--mc:' + mc + '"></i><u style="left:' + mid + '%"></u></div>' +
    '<div class="v8gs mono"><span>×' + num(lo, 1) + '</span><span>start ×1,0</span><span>×' + num(hi, 1) + '</span></div></div>' +
    '<div class="v8gr mono"><span class="dim">start ' + num(ser.start, dd) + '</span><b>' + num(last, dd) + ' ' + esc(s.unit) + '</b><span class="usd">' + (s.unit === 'USDC' ? '' : '≈ ') + usdTxt(last, s.unit, false) + '</span></div>';
}

/* affärsflöde: senaste händelserna med färgade märken */
const V8WHY = { 'SL': 'STOPP', 'STOP-LOSS': 'STOPP', 'STOP-LOSS-GAP': 'STOPP', 'TP': 'SÄLJ', 'TP-GAP': 'SÄLJ', 'VINST': 'SÄLJ', 'TOP10-SELL': 'SÄLJ', 'TIME': 'SÄLJ', 'FÖRLUST': 'SÄLJ' };
function renderV8Feed(d) {
  const box = $('v8fl'); if (!box) return;
  const ev = [];
  (d.trades || []).forEach(t => { const tt = Date.parse(t.ent); if (!isNaN(tt)) ev.push({ t: tt, hm: (t.entL || '').split(' ')[1] || '', bd: 'KÖP', c: C.kl, bot: t.bot, sym: t.sym, note: 'papper · insats ' + num(t.stake, t.unit === 'USDC' ? 2 : 3) + ' ' + (t.unit || ''), pnl: null, stake: t.stake, unit: t.unit });
    const tx = Date.parse(t.ex); if (!isNaN(tx)) ev.push({ t: tx, hm: (t.exL || '').split(' ')[1] || '', bd: V8WHY[t.why] || 'STÄNGD', c: V8WHY[t.why] === 'STOPP' ? C.r : (t.pnl > 0 ? C.g : C.pink), bot: t.bot, sym: t.sym, note: t.why || '', pnl: t.pnl, unit: t.unit }); });
  (d.dec || []).forEach(x => { if (x.k === 'KÖP' || x.k === 'GODKÄND') return; const tt = Date.parse(x.ts); if (isNaN(tt)) return;
    const m = { NEKAT: ['NEKAT', C.r], HOPPA: ['HOPPA', C.kol], STOPP: ['STOPP', C.pink] }[x.k] || [String(x.k), '#9aa7b8'];
    ev.push({ t: tt, hm: x.t || '', bd: m[0], c: m[1], bot: 'A-3 v2', sym: x.sym, note: x.why || '', pnl: null }); });
  ev.sort((a, b) => b.t - a.t);
  const top = ev.slice(0, 12);
  const newest = top.length ? top[0].t : null; const isNew = V8.feedTop != null && newest > V8.feedTop;
  V8.feedTop = newest;
  $('v8fn').textContent = top.length + ' senaste · papper';
  box.innerHTML = top.length ? top.map((e, i) => '<div class="v8fr' + (i === 0 && isNew ? ' v8new' : '') + '" style="--fc:' + e.c + ';--bc:' + (BOTC[e.bot] || '#c7d2e0') + '"><span class="v8ft">' + esc(e.hm) + '</span><span class="v8bd">' + esc(e.bd) + '</span>' +
    '<span class="v8fs"><i>' + esc(e.bot) + '</i>$' + esc(e.sym) + (e.note ? ' <small>· ' + esc(e.note) + '</small>' : '') + '</span>' +
    '<span class="v8fp ' + (e.pnl != null ? cls(e.pnl) : 'dim') + '">' + (e.pnl != null ? sgn(e.pnl, e.unit === 'USDC' ? 2 : 4) + ' ' + esc(e.unit || '') + '<small class="usd">' + usdSpan(e.pnl, e.unit, true) + '</small>' : e.stake != null ? '<span class="dim">' + num(e.stake, e.unit === 'USDC' ? 2 : 3) + ' ' + esc(e.unit || '') + '</span><small class="usd">' + usdSpan(e.stake, e.unit, false) + '</small>' : '–') + '</span></div>').join('') : '<div class="mono dim">inga händelser än</div>';
}

function renderV8(d) {
  renderV8Ring(d);
  renderV8Pos(d);
  renderV8Gauge();
  renderV8Feed(d);
  // beslut: visa senaste
  const ld = v8Latest(); const v = $('verdict');
  if (ld) { const m = VERD[ld.k] || [String(ld.k).toUpperCase(), 'skip'];
    if (v.textContent !== m[0]) { v.textContent = m[0]; if (!REDUCED) { v.classList.remove('flip'); void v.offsetWidth; v.classList.add('flip'); } }
    $('vsym').textContent = '$' + (ld.sym || '–'); $('vwhy').textContent = (ld.d ? ld.d + ' ' : '') + (ld.t || '') + (ld.why ? ' · ' + ld.why : '');
    [$('wheel'), $('v8act')].forEach(el => { if (el) el.className = el.className.replace(/\bv-\w+/g, '').trim() + ' v-' + m[1]; }); }
  v8PickLock();
  const ts = v8terms(d); const lo = V8.lock != null ? ts[V8.lock] : null;
  $('v8hunt').innerHTML = !ts.length ? 'inga X-trender i datan just nu' : V8.lockMatch && ld ? 'siktar på <b>$' + esc(ts[V8.lock].term) + '</b> – samma token som senaste A-3-beslutet (' + esc(ld.k) + ')'
    : 'siktar på <b>$' + esc(lo ? lo.term : '–') + '</b> – högst poäng bland X-trenderna' + (ld ? ' · senaste A-3-beslut: $' + esc(ld.sym) : '') + ' · bågen = X-poäng 0–100';
  v8AimLoop(1300);
}
setInterval(() => {
  if (document.hidden || REDUCED || !S.d) return;
  V8.step++; v8Spin(); v8AimLoop(1300);
}, 4500);
window.addEventListener('resize', () => v8AimLoop(300));

initChart();
initTouch();
try { const c = JSON.parse(localStorage.getItem('lb2_cache')); if (c && c.d) { S.d = c.d; S.at = c.at; } } catch (e) {}
clockTick();
pxPill();
render();
fetchPx();
setInterval(fetchPx, 60000);
refresh(true);

/* service worker: ny version tar över direkt och sidan laddas om en gång */
if ('serviceWorker' in navigator) window.addEventListener('load', () => {
  const hadController = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return; reloaded = true;
    try { if (sessionStorage.getItem('lb_sw_reload') === '1') return; sessionStorage.setItem('lb_sw_reload', '1'); } catch (e) {}
    location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const check = () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', check); setInterval(check, 15 * 60000);
  }).catch(() => {});
});
