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
  pxPill(); logRender(); render();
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
  try { renderWheel(d, sts); } catch (e) { console.error(e); }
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
  $('chips').innerHTML = BOTS.map((b, i) => '<div class="chip' + (isOn(sts[i]) ? ' live' : '') + '" data-i="' + i + '" style="--bc:' + b.c + '"><div class="cn">' + esc(b.name) + '<i></i></div><div class="cs">' + sub[b.id] + '</div></div>').join('');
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
    return '<article class="ag' + (isOn(st) ? ' live' : '') + '" style="--bc:' + b.c + '"><div class="ah"><span class="ai">' + robot(b.c, 20) + '</span><div class="an"><b>' + esc(b.name) + '</b><small>' + esc(b.desc) + '</small></div><span class="pill ' + st[0] + '"><i></i>' + esc(st[1]) + '</span></div><div class="ar">' + rows + '</div>' + (note ? '<div class="ano mono">' + note + '</div>' : '') + '</article>';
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
setInterval(() => { if (document.hidden || !S.d) return; vIdx++; verdictShow(true); }, 3200);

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
