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

/* v18: EN schemaläggare för allt som rör sig: ett requestAnimationFrame-loop (max ~30 fps) för tweens och en enda timer för periodiska jobb.
   Vilar helt när fliken är dold, och jobb kopplade till ett element körs bara när elementet syns (IntersectionObserver / display:none). */
const V10T = { jobs: [], anims: new Set(), raf: 0, tm: 0, last: 0 };
const V10F = { done: 0 };
const V10VIS = new WeakMap();
function v10seen(el) {
  if (typeof el === 'string') el = document.getElementById(el);
  if (!el || el.offsetParent === null) return false;
  for (let e = el; e; e = e.parentElement) { const v = V10VIS.get(e); if (v === false) return false; if (v === true) break; }
  return true;
}
function v10every(ms, fn, el) { V10T.jobs.push({ ms, fn, el, next: performance.now() + ms }); v10kick(); }
function v10anim(fn) { V10T.anims.add(fn); v10kick(); }
function v10kick() {
  if (V10T.raf || document.hidden) return;
  if (V10T.anims.size) { clearTimeout(V10T.tm); V10T.tm = 0; V10T.raf = requestAnimationFrame(v10frame); return; }
  let nx = Infinity; V10T.jobs.forEach(j => { if (j.next < nx) nx = j.next; });
  clearTimeout(V10T.tm); V10T.tm = nx < Infinity ? setTimeout(() => { V10T.tm = 0; v10frame(performance.now(), true); }, Math.max(16, nx - performance.now())) : 0;
}
function v10frame(now, timer) {
  V10T.raf = 0; if (document.hidden) return;
  if (!timer && now - V10T.last < 31) { V10T.raf = requestAnimationFrame(v10frame); return; }
  V10T.last = now;
  V10T.anims.forEach(f => { let k = false; try { k = f(now); } catch (e) { console.error(e); } if (!k) V10T.anims.delete(f); });
  V10T.jobs.forEach(j => { if (now >= j.next - 4) { j.next = now + j.ms; if (!j.el || v10seen(j.el)) { try { j.fn(now); } catch (e) { console.error(e); } } } });
  v10kick();
}
document.addEventListener('visibilitychange', () => {
  document.documentElement.classList.toggle('v10hid', document.hidden);
  if (!document.hidden) { const n = performance.now(); V10T.jobs.forEach(j => { if (j.next < n) j.next = n + 30; }); }
  v10kick();
});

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
  if (REDUCED || from === val || !v10seen(el)) { el.textContent = fmt(val); return; }
  const t0 = performance.now(), dur = 900;
  v10anim(now => { const k = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (val - from) * e); return k < 1; });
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

  try { renderV9(d); } catch (e) { console.error(e); }
  const v10rest = () => {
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
  };
  if (!V10F.done) { V10F.done = 1; requestAnimationFrame(() => setTimeout(v10rest, 0)); } else v10rest();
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
  $('flowN').textContent = BOTS.filter((b, i) => isOn(sts[i])).length + ' aktiva · Sniper, Blixt & Färsk-Traders nedan';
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
v10every(6000, () => { if (S.d && !OPEN.focus) { S.focus++; renderFocus(S.d); } }, 'focus');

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
  // v16 (2026-12-17): Sniper, Blixt och Färsk-Traders kör igen på papper – visas som aktiva kort med data ur bots.json 'extra'
  const d = S.d || {}, X = d.extra || {};
  const row = (k, v, c) => '<div><span>' + k + '</span><b class="mono ' + (c || '') + '">' + v + '</b></div>';
  const html = V16X.map(b => {
    const o = X[b.key];
    if (!o) return '<article class="ag paused"><div class="ah"><span class="ai">' + robot('#5d6a7c', 20) + '</span><div class="an"><b>' + esc(b.name) + '</b><small>' + esc(b.desc) + '</small></div><span class="pill pause"><i></i>ingen data än</span></div></article>';
    const on = o.run && !(o.age != null && o.age > 900);
    const rows = row('stängda', int(o.closed)) + row('vinster', int(o.wins) + ' av ' + int(o.closed)) + row('realiserat', sgn(o.realised, 4) + ' SOL ' + usdSpan(o.realised, 'SOL', true), cls(o.realised)) +
      row('saldo', num(o.equity, 3) + ' SOL ' + usdSpan(o.equity, 'SOL', false)) + row('kassa', num(o.cash, 3) + ' SOL') + row('öppna', int(o.n_open));
    const l = (o.trades || [])[0];
    const note = (o.age != null ? 'puls ' + ageTxt(o.age) + ' sedan' : '') + (l ? (o.age != null ? ' · ' : '') + 'senast stängd: <b>' + esc(l.sym) + '</b> ' + esc(l.ex) + ' · ' + esc(l.why || '') + ' · <span class="' + cls(l.pnl) + '">' + sgn(l.pnl, 4) + ' SOL ' + usdSpan(l.pnl, 'SOL', true) + '</span>' : '');
    return '<article class="ag' + (on ? ' live' : '') + '" style="--bc:' + b.c + '"><div class="ah"><span class="ai">' + robot(b.c, 20) + '</span><div class="an"><b>' + esc(b.name) + '</b><small>' + esc(o.desc || b.desc) + '</small></div><span class="pill ' + (on ? 'on' : 'stop') + '"><i></i>' + (on ? 'aktiv' : 'kör inte') + '</span></div><div class="ar">' + rows + '</div>' + (note ? '<div class="ano mono">' + note + '</div>' : '') + '</article>';
  }).join('');
  $('paused').innerHTML = html;
}
const V16X = [
  { key: 'sniper', name: 'Sniper', c: '#ff4fd8', desc: 'köper helt nya pump.fun-coins sekunder efter lansering' },
  { key: 'blixt', name: 'Blixt', c: '#ffe14d', desc: 'momentum · jagar coins som plötsligt rusar' },
  { key: 'fresh', name: 'Färsk-Traders', c: '#2dffc8', desc: 'nya och väldigt färska coins som Kimchi och de stora traderna skapar eller köper' },
];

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
  { LOG.shown.push(line); if (LOG.shown.length > 60) LOG.shown.shift(); if (v10seen('logLines')) logRender(); LOG.timer = setTimeout(logStep, REDUCED ? 4000 : 2400); return; }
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
v10every(1000, () => { clockTick(); v9Clock(); });
v10every(1800, () => {
  if (REDUCED) return;
  const chips = document.querySelectorAll('#chips .chip'); if (!chips.length) return;
  chips.forEach(c => c.classList.remove('hot')); chipI = (chipI + 1) % chips.length; chips[chipI].classList.add('hot');
  document.querySelectorAll('#orbit .nd').forEach(n => n.classList.toggle('hot', +n.dataset.i === chipI));
}, 'chips');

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
v10every(POLL_MS, () => refresh());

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
  const xb = V16X.find(b => b.name === name);
  if (xb) { const o = (d.extra || {})[xb.key];
    if (!o) return '<div class="xd mono">ingen data än</div>';
    li.push('bara papper · ' + num(o.size, 2) + ' SOL per köp · max ' + int(o.max_open) + ' öppna · ' + int(o.n_open) + ' öppna nu' + (o.traders != null ? ' · ' + int(o.traders) + ' plånböcker följs' : ''));
    const tl = (o.trades || []).slice(0, 6).map(t => '<div class="xl mono"><span>' + esc(t.sym) + '</span><span class="dim">' + esc(t.ex) + ' · ' + esc(t.why || '') + '</span><b class="' + cls(t.pnl) + '">' + sgn(t.pnl, 4) + ' SOL</b></div>').join('');
    return li.map(x => '<div class="xd mono">' + x + '</div>').join('') + (tl ? '<div class="xh mono">senast stängda</div>' + tl : ''); }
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
  { i: 5, ini: 'BX', name: 'Blixt', c: '#ffe14d' }, { i: 6, ini: 'SN', name: 'Sniper', c: '#ff4fd8' }, { i: 7, ini: 'FT', name: 'Färsk-Traders', c: '#2dffc8' },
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
v10every(4500, () => { if (REDUCED || !S.d) return; const v = $('verdict'); if (!v) return; v.classList.remove('flip'); void v.offsetWidth; v.classList.add('flip'); }, 'verdict');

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
function v8AimLoop(ms) { if (!v10seen('wheelcard')) return; v8aimUntil = Math.max(v8aimUntil, performance.now() + ms); if (v8raf) return; v8raf = 1;
  v10anim(now => { v8Aim(); if (now < v8aimUntil) return true; v8raf = 0; return false; }); }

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
v10every(4500, () => {
  if (REDUCED || !S.d) return;
  V8.step++; v8Spin(); v8AimLoop(1300);
}, 'wheelcard');
window.addEventListener('resize', () => v8AimLoop(300));


/* ---------- v17: Lejon Bot Trading Desk – topp som i referensvideon. Bara riktig data: bots.json + offentliga SOL-candles (Binance → Coinbase → Kraken). ---------- */
const V9 = { ev: [], vi: 0, iv: '15m', cd: {}, busy: {}, built: false, lock: -1, hot: -1, lastTop: null };
const V9PAL = ['#ff3b6b', '#2dd4bf', '#a855f7', '#3b82f6', '#facc15', '#22c55e', '#f97316', '#ec4899', '#06b6d4', '#84cc16'];
const v9h = s => { let h = 0; s = String(s || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const v9col = s => V9PAL[v9h(String(s || '').toUpperCase()) % V9PAL.length];
const v9ini = s => { const t = String(s || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase(); return t ? t.slice(0, 2) : '?'; };
const v9coin = (s, px) => '<i class="v9coin" style="--cc:' + v9col(s) + (px ? ';--cs:' + px + 'px' : '') + '">' + esc(v9ini(s)) + '</i>';
const V9BOTS = [
  { name: 'A-3 v2', c: C.a3, ico: '<path d="M12 3l7 3v5.2c0 4.4-3 7.9-7 9.8-4-1.9-7-5.4-7-9.8V6z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>' },
  { name: 'fastwatch', c: C.fw, ico: '<path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8"/>' },
  { name: 'KOL Watch', c: C.kol, ico: '<circle cx="12" cy="8" r="3"/><path d="M6 19c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><circle cx="5" cy="10" r="2"/><circle cx="19" cy="10" r="2"/>' },
  { name: 'Klan-bot', c: C.kl, ico: '<circle cx="12" cy="5" r="2.2"/><circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="18" r="2.2"/><path d="M11 7l-5 9M13 7l5 9M7.2 18h9.6"/>' },
  { name: 'Predict', c: C.pp, ico: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 16v-3M12 16V8M16 16v-5"/>' },
  { name: 'Blixt', c: '#ffe14d', xb: 'blixt', ico: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>' },
  { name: 'Storcoin', c: '#ffb020', sc: 1, ico: '<circle cx="12" cy="12" r="8.5"/><path d="M9.3 9.6c0-1.3 1.2-2.1 2.7-2.1s2.7.8 2.7 2"/><path d="M14.7 14.4c0 1.3-1.2 2.1-2.7 2.1s-2.7-.8-2.7-2"/><path d="M12 5.8v12.4"/>' },
  { name: 'Sniper', c: '#ff4fd8', xb: 'sniper', ico: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>' },
  { name: 'Färsk-Traders', c: '#2dffc8', xb: 'fresh', ico: '<path d="M12 3c3.5 4 5.5 6.6 5.5 9.3A5.5 5.5 0 0 1 6.5 12.3C6.5 9.6 8.5 7 12 3z"/><path d="M9.5 13.5c.8-.2 1.6-.8 2.5-2 .9 1.2 1.7 1.8 2.5 2"/>' },
];
const V9W = 340, V9C = 170, V9RR = 126, V9RI = 84;
const v9pt = (r, a) => [V9C + r * Math.cos(a * Math.PI / 180), V9C + r * Math.sin(a * Math.PI / 180)];
const v9arc = (r, a0, a1) => { const p = v9pt(r, a0), q = v9pt(r, a1); return 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + q[0].toFixed(1) + ' ' + q[1].toFixed(1); };
function v9LocalT(s, d) { // "16/12 09:05" (Stockholm) -> ms
  const m = /^(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2})/.exec(String(s || '')); if (!m) return NaN;
  const y = (String(d && d.generated_utc || '').slice(0, 4)) || new Date().getFullYear(); const mo = +m[2];
  const off = (mo >= 4 && mo <= 10) ? '+02:00' : '+01:00';
  return Date.parse(y + '-' + String(mo).padStart(2, '0') + '-' + m[1].padStart(2, '0') + 'T' + m[3].padStart(2, '0') + ':' + m[4] + ':00' + off);
}
const v9usd = (x, unit, signed) => { const t = usdTxt(x, unit, signed); return t === '$ –' ? null : t; };
const v9solTr = d => (d.trades || []).filter(t => t.unit !== 'USDC' && t.pnl != null && (t.bot === 'A-3 v2' || t.bot === 'KOL Watch'));

/* händelser (nyast först): köp, sälj/stopp, A-3-beslut */
function v9Events(d) {
  const ev = [];
  (d.trades || []).forEach(t => {
    const u = t.unit || 'SOL', te = Date.parse(t.ent), tx = Date.parse(t.ex);
    if (!isNaN(te)) ev.push({ t: te, k: 'KÖP', bot: t.bot, sym: t.sym, why: 'papper · insats ' + num(t.stake, u === 'USDC' ? 2 : 3) + ' ' + u, size: t.stake, unit: u, tr: t });
    if (!isNaN(tx)) { const stop = t.pnl <= 0 && /SL|STOP/i.test(t.why || ''); ev.push({ t: tx, k: stop ? 'STOPP' : 'SÄLJ', bot: t.bot, sym: t.sym, why: (t.why || 'stängd') + (t.hold_h != null ? ' · höll ' + (t.hold_h < 1 ? Math.round(t.hold_h * 60) + ' min' : num(t.hold_h, 1) + ' h') : ''), pnl: t.pnl, unit: u, tr: t }); }
  });
  (((d.base || {}).a3 || {}).open || []).forEach(o => { const t = v9LocalT(o[1], d); if (!isNaN(t)) ev.push({ t, k: 'KÖP', bot: 'A-3 v2', sym: o[0], why: 'papper · öppen · nu ' + num(o[2], 2) + '×', size: o[4], unit: 'SOL', open: 1, op: o }); });
  (d.dec || []).forEach(x => { const t = Date.parse(x.ts); if (isNaN(t)) return; const k = x.k === 'GODKÄND' ? 'OK' : x.k; ev.push({ t, k, bot: 'A-3 v2', sym: x.sym, why: x.why || '', skip: k !== 'KÖP' && k !== 'OK', dec: x }); });
  ev.sort((a, b) => b.t - a.t);
  return ev;
}
const V9K = { 'KÖP': 'buy', 'SÄLJ': 'sell', 'STOPP': 'stop', 'HOPPA': 'block', 'NEKAT': 'block', 'OK': 'ok' };

/* ---- header ---- */
function v9Header(d) {
  const B = d.base || {}, a3 = B.a3 || {}, kol = B.kol || {};
  const bal = (a3.eq0 || 0) + (a3.real || 0) + (a3.unreal || 0) + (kol.equity != null ? kol.equity : (kol.eq0 || 0) + (kol.real || 0));
  const st = (a3.eq0 || 0) + (kol.eq0 || 0); const x = st > 0 ? bal / st : null;
  const tr = (a3.closed || 0) + (kol.closed || 0), w = (a3.wins || 0) + (kol.wins || 0);
  const up = x != null && x >= 1; const bv = $('v9bv');
  const usd = PX.usd ? '$' + num(bal * PX.usd, 2) : null;
  bv.textContent = usd || (num(bal, 3) + ' SOL'); bv.className = 'v9bv ' + (up ? 'v9g' : 'v9r');
  $('v9bs').textContent = usd ? num(bal, 3) + ' SOL · papper' : '$ – · papper';
  $('v9bx').innerHTML = '<span class="' + (up ? 'v9g' : 'v9r') + '">×' + num(x, 3) + '</span> från ' + num(st, 2) + ' SOL · ' + tr + ' affärer · <span class="v9g">' + w + 'V</span>/<span class="v9r">' + (tr - w) + 'F</span>';
  const nt = v9Terms(d).length;
  $('v9sess').textContent = (a3.start || '–') + ' → nu';
  $('v9sub2').textContent = V9BOTS.length + ' agenter · ' + nt + ' trender · bara papper';
}
function v9Clock() { const el = $('v9clock'); if (el) el.textContent = new Date().toLocaleTimeString('sv-SE', { timeZone: TZ }); }

/* ---- hjulet ---- */
const v9Terms = d => (Array.isArray(d.terms) ? d.terms : []).filter(t => t && t.term).slice(0, 8);
function v9Build(d) {
  const ts = v9Terms(d), n = ts.length; const key = ts.map(t => t.term).join('|') + '#' + v9solTr(d).length;
  if (V9.built === key) return; V9.built = key;
  // dekor: skiva, strålar
  let deco = '<svg class="v9svg" viewBox="0 0 340 340"><defs><radialGradient id="v9dg"><stop offset="0" stop-color="#14121f"/><stop offset=".55" stop-color="#0c0b13"/><stop offset="1" stop-color="#08080c"/></radialGradient></defs>';
  for (let i = 0; i < 40; i++) { const a = i * 9 + 3, l = i % 3 === 0 ? 14 : 7, p = v9pt(150, a), q = v9pt(150 + l, a); deco += '<line x1="' + p[0].toFixed(1) + '" y1="' + p[1].toFixed(1) + '" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) + '" stroke="#2a2836" stroke-width="1.2"/>'; }
  deco += '<circle cx="170" cy="170" r="146" fill="url(#v9dg)"/><circle cx="170" cy="170" r="' + V9RR + '" fill="none" stroke="#1a1922" stroke-width="13"/><circle cx="170" cy="170" r="104" fill="none" stroke="#1c1a28" stroke-width="1" stroke-dasharray="2 5"/></svg>';
  $('v9deco').innerHTML = deco;
  // ytterring: affärs-bågar (riktiga affärer), siktlinje, mynt (X-trender)
  const tr = v9solTr(d).slice().sort((a, b) => Date.parse(a.ex) - Date.parse(b.ex)).slice(-24);
  const mx = Math.max(...tr.map(t => Math.abs(t.pnl)), 1e-9), slot = 360 / 24;
  let o = '<svg class="v9svg v11spin" viewBox="0 0 340 340">'; // v19: bara detta lager (bågar + markeringar) snurrar, via CSS transform
  tr.forEach((t, i) => { const a0 = -90 + i * slot + 1.5, len = 3 + 10 * Math.abs(t.pnl) / mx; o += '<path class="v9seg" d="' + v9arc(V9RR, a0, a0 + len) + '" stroke="' + (t.pnl > 0 ? '#22d3a0' : '#ff2d55') + '"/>'; });
  for (let i = 0; i < 24; i += 6) { const p = v9pt(V9RR - 7, -90 + i * slot + 13.5), q = v9pt(V9RR + 7, -90 + i * slot + 13.5); o += '<line x1="' + p[0].toFixed(1) + '" y1="' + p[1].toFixed(1) + '" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) + '" stroke="#ffd60a" stroke-width="2.4" stroke-linecap="round"/>'; }
  o += '</svg><svg class="v9svg" viewBox="0 0 340 340"><line id="v9aim" class="v9aim" x1="170" y1="170" x2="170" y2="170"/><circle id="v9lockc" class="v9lockc" cx="-50" cy="-50" r="22"/></svg>';
  o += ts.map((t, k) => { const a = -90 + k * 360 / n, p = v9pt(V9RR, a); return '<div class="v9tok" data-k="' + k + '" style="left:' + p[0].toFixed(1) + 'px;top:' + p[1].toFixed(1) + 'px;--cc:' + v9col(t.term) + '"><button type="button" class="v9cu v10b" data-v10="term" data-k="' + k + '" aria-label="X-trend $' + esc(String(t.term).toUpperCase()) + ', poäng ' + int(t.score) + '"><b class="v9tb">' + esc(v9ini(t.term)) + '</b><span class="v9tl"><b>$' + esc(String(t.term).toUpperCase()) + '</b><small>poäng ' + int(t.score) + '</small></span></button></div>'; }).join('');
  $('v9outer').innerHTML = o;
  // inre ring: botarna som neon-ikoner
  let s = '<svg class="v9svg" viewBox="0 0 340 340">';
  V9BOTS.forEach((b, i) => { const a = -90 + i * 360 / V9BOTS.length + 25, p = v9pt(46, a), q = v9pt(V9RI - 17, a); s += '<line class="v9spk" id="v9spk' + i + '" x1="' + p[0].toFixed(1) + '" y1="' + p[1].toFixed(1) + '" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) + '" style="--bc:' + b.c + '"/>'; });
  s += '</svg>' + V9BOTS.map((b, i) => { const a = -90 + i * 360 / V9BOTS.length + 25, p = v9pt(V9RI, a); return '<div class="v9ag' + (b.off ? ' v9off' : '') + '" data-i="' + i + '" style="left:' + p[0].toFixed(1) + 'px;top:' + p[1].toFixed(1) + 'px;--bc:' + b.c + '"><button type="button" class="v9au v10b" data-v10="bot" data-i="' + i + '" aria-label="' + esc(b.name) + (b.off ? ' (pausad)' : '') + '"><svg viewBox="0 0 24 24"><g class="v10glow">' + b.ico + '</g>' + b.ico + '</svg><span class="v9an">' + esc(b.name) + (b.off ? ' · pausad' : '') + '</span></button></div>'; }).join('');
  $('v9inner').innerHTML = s;
  V9.lock = -1; V9.hot = -1;
}
function v9Aim(d, e) {
  const ts = v9Terms(d), n = ts.length; if (!n) return;
  let k = e ? ts.findIndex(t => String(t.term).toUpperCase() === String(e.sym || '').toUpperCase()) : -1;
  if (k < 0) { k = 0; ts.forEach((t, i) => { if ((t.score || 0) > (ts[k].score || 0)) k = i; }); }
  const a = -90 + k * 360 / n, p = v9pt(48, a), q = v9pt(V9RR - 24, a), c = v9col(ts[k].term), L = $('v9aim'), R = $('v9lockc');
  if (L) { L.setAttribute('x1', p[0].toFixed(1)); L.setAttribute('y1', p[1].toFixed(1)); L.setAttribute('x2', q[0].toFixed(1)); L.setAttribute('y2', q[1].toFixed(1)); L.style.stroke = c; }
  const cp = v9pt(V9RR, a); if (R) { R.setAttribute('cx', cp[0].toFixed(1)); R.setAttribute('cy', cp[1].toFixed(1)); R.style.stroke = c; }
  document.querySelectorAll('#v9outer .v9tok').forEach(el => el.classList.toggle('v9lk', +el.dataset.k === k));
  V9.lock = k;
}
function v9Hot(bot) {
  const i = Math.max(0, V9BOTS.findIndex(b => b.name === bot));
  document.querySelectorAll('#v9inner .v9ag').forEach(el => el.classList.toggle('v9hot', +el.dataset.i === i));
  document.querySelectorAll('#v9inner .v9spk').forEach(el => el.classList.toggle('v9hot', el.id === 'v9spk' + i));
  V9.hot = i;
}
function v9Stats(d) {
  const B = d.base || {}, a3 = B.a3 || {}, kol = B.kol || {}, tot = d.a3tot || {};
  const tr = (a3.closed || 0) + (kol.closed || 0), w = (a3.wins || 0) + (kol.wins || 0);
  const S5 = [['AFFÄRER', int(tr), ''], ['SIGNALER', int((B.klan || {}).signals), ''], ['VINSTER', int(w), 'v9g'], ['FÖRLUSTER', int(tr - w), 'v9r'], ['TRÄFF', tr ? num(w / tr * 100, 0) + '%' : '–', 'v9y']];
  $('v9stats').innerHTML = S5.map(s => '<div class="v9st v10b" role="button" tabindex="0" data-v10="stat" data-s="' + s[0] + '" aria-label="' + s[0] + ' ' + s[1] + ' – detaljer"><span>' + s[0] + '</span><b class="' + s[2] + '">' + s[1] + '</b></div>').join('');
  // höger: vinstrate, bästa affär, tillväxt
  const sol = v9solTr(d); const best = sol.length ? sol.reduce((m, t) => t.pnl > m.pnl ? t : m) : null;
  const st = (a3.eq0 || 0) + (kol.eq0 || 0), bal = (a3.eq0 || 0) + (a3.real || 0) + (a3.unreal || 0) + (kol.equity != null ? kol.equity : (kol.eq0 || 0) + (kol.real || 0));
  const x = st > 0 ? bal / st : null;
  $('v9kv').innerHTML = '<div><span>vinstrate</span><b class="v9g">' + (tr ? num(w / tr * 100, 1) + '%' : '–') + '</b></div>' +
    '<div><span>bästa affär</span><b class="v9g">' + (best ? (v9usd(best.pnl, 'SOL', true) || sgn(best.pnl, 3) + ' SOL') : '–') + '</b></div>' +
    '<div><span>tillväxt</span><b class="v9y">×' + num(x, 2) + '</b></div><div class="v9kn">A-3 v2 + KOL Watch · papper</div>';
  // senaste exit (orange ruta)
  const lx = sol.slice().sort((a, b) => Date.parse(b.ex) - Date.parse(a.ex))[0];
  const bx = $('v9tx');
  if (lx) { bx.style.setProperty('--bc', lx.pnl > 0 ? '#22d3a0' : '#ff9a2e'); bx.innerHTML = '<div class="v9l">SENASTE EXIT · ' + esc(hmOf(lx.ex)) + '</div><b>$' + esc(lx.sym) + '</b><div class="v9txs">' + esc(lx.bot) + ' · ' + esc(lx.why || '') + '</div><div class="' + (lx.pnl > 0 ? 'v9g' : 'v9r') + '">' + sgn(lx.pnl, 4) + ' SOL ' + (v9usd(lx.pnl, 'SOL', true) ? '≈ ' + v9usd(lx.pnl, 'SOL', true) : '') + '</div>'; }
  else bx.innerHTML = '<div class="v9l">SENASTE EXIT</div><b>–</b>';
  // position
  const op = Array.isArray(a3.open) ? a3.open : []; const pb = $('v9pos');
  if (!op.length) { pb.className = 'v9pos v9flat v10b'; pb.innerHTML = '<div class="v9l">POSITION · PAPPER</div><div class="v9fl">flat</div><div class="v9fs">väntar på nästa</div>'; }
  else { const p = op[0], m = p[2]; pb.className = 'v9pos v10b';
    pb.innerHTML = '<div class="v9l">POSITION · PAPPER</div><div class="v9ps">' + v9coin(p[0]) + '<b>$' + esc(p[0]) + '</b></div>' +
      '<div class="v9pr"><span>köpt</span><b>' + esc(String(p[1] || '').split(' ')[1] || '') + '</b></div><div class="v9pr"><span>insats</span><b>' + num(p[4], 3) + ' SOL</b></div>' +
      '<div class="v9pr"><span>nu</span><b class="' + (m >= 1 ? 'v9g' : 'v9r') + '">' + num(m, 2) + '× · ' + sgn(p[3], 4) + '</b></div>' +
      '<div class="v9pbar"><i style="width:' + Math.max(3, Math.min(100, m / 2 * 100)).toFixed(0) + '%"></i></div>' + (op.length > 1 ? '<div class="v9fs">+' + (op.length - 1) + ' öppen till</div>' : ''); }
}
function v9Verdict() {
  const d = S.d; if (!d) return; const ev = V9.ev.slice(0, 8); const b = $('v9btn');
  if (!ev.length) { b.textContent = '–'; return; }
  const e = ev[V9.vi % ev.length]; const k = V9K[e.k] || 'block';
  b.textContent = e.k; b.className = 'v9btn v10b v9k-' + k;
  if (!REDUCED) { b.classList.remove('v9flip'); void b.offsetWidth; b.classList.add('v9flip'); }
  $('v9vt').textContent = hms(e.t).slice(0, 5) + ' · ' + ((V9.vi % ev.length) + 1) + '/' + ev.length;
  $('v9vs').innerHTML = v9coin(e.sym) + '<b>$' + esc(e.sym) + '</b>';
  $('v9vw').textContent = e.bot + (e.why ? ' · ' + e.why : '');
  v9Hot(e.bot); v9Aim(d, e);
}
v10every(4000, () => { if (!S.d || V10S.open) return; V9.vi++; v9Verdict(); }, 'v9btn');

/* ---- logg som i videon ---- */
function v9Log() {
  const box = $('v9lb'); if (!box) return; const ev = V9.ev.slice(0, 40);
  const topT = ev.length ? ev[0].t : null; const fresh = V9.lastTop != null && topT > V9.lastTop; const first = V9.lastTop == null; V9.lastTop = topT;
  $('v9ln').textContent = V9.ev.length + ' rader';
  box.innerHTML = ev.map((e, i) => { const k = V9K[e.k] || 'block'; let r = '', rc = '';
    if (e.pnl != null) { r = e.unit === 'USDC' ? sgn(e.pnl, 2).replace(/^([+−]?)/, '$1$') : (v9usd(e.pnl, 'SOL', true) || sgn(e.pnl, 4) + ' SOL'); rc = e.pnl > 0 ? 'v9g' : 'v9r'; }
    else if (e.size != null) { r = 'insats ' + num(e.size, e.unit === 'USDC' ? 2 : 3) + (e.unit === 'USDC' ? ' $' : ' SOL'); rc = 'v9p'; }
    else { r = 'skip'; rc = 'v9d'; }
    return '<div class="v9lr v9lk-' + k + (i === 0 ? ' v9top1' : '') + (i === 0 && fresh ? ' v9new' : '') + (first && !REDUCED ? ' v9in' : '') + ' v10b" role="button" tabindex="0" data-v10="ev" data-i="' + i + '" style="--i:' + i + '"><span class="v9lt">' + esc(hms(e.t).slice(0, 5)) + '</span><span class="v9bd">' + esc(e.k) + '</span>' + v9coin(e.sym, 13) + '<b class="v9ls">$' + esc(e.sym) + '</b><span class="v9lp ' + rc + '">' + esc(r) + '</span>' +
      '<span class="v9lw">↳ ' + esc(e.bot) + (e.why ? ' · ' + esc(e.why) : '') + (i === 0 ? '<i class="v9cur"></i>' : '') + '</span></div>'; }).join('') || '<div class="v9lw">inga händelser än</div>';
}

/* ---- candles: riktig SOL-kurs ---- */
const V9IV = { '15m': { ms: 9e5, n: 64, bn: '15m', cb: 900, kr: 15 }, '1h': { ms: 36e5, n: 72, bn: '1h', cb: 3600, kr: 60 }, '4h': { ms: 144e5, n: 60, bn: '4h', cb: 21600, kr: 240 } };
async function v9Get(url) { const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 8000); try { const r = await fetch(url, { cache: 'no-store', signal: ac.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(to); } }
async function v9Candles(iv, force) {
  const I = V9IV[iv]; const c0 = V9.cd[iv]; if (V9.busy[iv] || (!force && c0 && Date.now() - c0.at < 55000)) return; V9.busy[iv] = true;
  const srcs = [
    ['Binance', 'SOL/USDT', iv, async () => (await v9Get('https://api.binance.com/api/v3/klines?symbol=SOLUSDT&interval=' + I.bn + '&limit=' + I.n)).map(k => ({ t: +k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }))],
    ['Binance', 'SOL/USDT', iv, async () => (await v9Get('https://data-api.binance.vision/api/v3/klines?symbol=SOLUSDT&interval=' + I.bn + '&limit=' + I.n)).map(k => ({ t: +k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }))],
    ['Coinbase', 'SOL/USD', iv === '4h' ? '6h' : iv, async () => (await v9Get('https://api.exchange.coinbase.com/products/SOL-USD/candles?granularity=' + I.cb)).map(k => ({ t: k[0] * 1000, l: +k[1], h: +k[2], o: +k[3], c: +k[4], v: +k[5] })).reverse().slice(-I.n)],
    ['Kraken', 'SOL/USD', iv, async () => { const j = await v9Get('https://api.kraken.com/0/public/OHLC?pair=SOLUSD&interval=' + I.kr); const a = Object.values(j.result || {}).find(Array.isArray) || []; return a.map(k => ({ t: k[0] * 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[6] })).slice(-I.n); }],
  ];
  let ok = null;
  for (const s of srcs) { try { const c = await s[3](); if (c.length > 5 && c.every(x => isFinite(x.o) && isFinite(x.c) && x.h >= x.l)) { ok = { c, src: s[0], pair: s[1], lbl: s[2], at: Date.now() }; break; } } catch (e) {} }
  V9.busy[iv] = false;
  if (ok) { V9.cd[iv] = ok; try { localStorage.setItem('lb_v10cd_' + iv, JSON.stringify(ok)); } catch (e) {} } else if (!c0) V9.cd[iv] = { err: 1, at: Date.now() };
  if (iv === V9.iv) v9Chart();
}
v10every(60000, () => v9Candles(V9.iv));
function v9Tabs() {
  $('v9ctabs').innerHTML = ['15m', '1h', '4h'].map(k => '<button class="v9tab' + (k === V9.iv ? ' v9sel' : '') + '" data-iv="' + k + '">' + k + '</button>').join('') + '<span class="v9tabn">SOL-kurs · riktig marknad</span>';
}
function v9Chart() {
  const box = $('v9cbox'); if (!box) return; const D = V9.cd[V9.iv];
  if (!D || D.err) { box.innerHTML = '<div class="v9cwait">' + (D && D.err ? 'kunde inte hämta SOL-kursen just nu – inga påhittade priser visas' : 'hämtar riktiga SOL-candles…') + '</div>'; $('v9clast').textContent = '–'; return; }
  const cs = D.c, n = cs.length, W = Math.max(300, Math.round(box.clientWidth || 346)), H = 292;
  const pL = 2, pR = 54, pT = 30, pB = 218, vT = 228, vB = 264;
  const lo0 = Math.min(...cs.map(c => c.l)), hi0 = Math.max(...cs.map(c => c.h)), pad = (hi0 - lo0) * 0.08 || 1, lo = lo0 - pad, hi = hi0 + pad;
  const cw = (W - pL - pR) / n, X = i => pL + cw * (i + .5), Y = v => pT + (1 - (v - lo) / (hi - lo)) * (pB - pT);
  const last = cs[n - 1], chg = (last.c - cs[0].o) / cs[0].o * 100, dn = last.c < last.o;
  $('v9cpair').textContent = D.pair; $('v9civ').textContent = D.lbl; $('v9clast').textContent = num(last.c, 2);
  $('v9cchg').textContent = sgn(chg, 2) + '%'; $('v9cchg').className = chg >= 0 ? 'v9g' : 'v9r';
  const pd = last.c < 10 ? 3 : 2;
  let g = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" class="v9csvg">';
  for (let k = 0; k <= 5; k++) { const y = pT + k / 5 * (pB - pT); g += '<line x1="' + pL + '" x2="' + (W - pR) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="v9grid"/><text x="' + (W - pR + 6) + '" y="' + (y + 3).toFixed(1) + '" class="v9ax">' + num(hi - k / 5 * (hi - lo), pd) + '</text>'; }
  const mv = Math.max(...cs.map(c => c.v), 1e-9);
  cs.forEach((c, i) => { const h = Math.max(1, c.v / mv * (vB - vT)); g += '<rect x="' + (X(i) - cw * .32).toFixed(1) + '" y="' + (vB - h).toFixed(1) + '" width="' + Math.max(1, cw * .64).toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + (c.c >= c.o ? '#1fb985' : '#e5294f') + '" opacity=".45"/>'; });
  const ems = (p, col) => { const e = ema(cs.map(c => c.c), p); return '<path d="' + e.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ') + '" fill="none" stroke="' + col + '" stroke-width="1.5" opacity=".9"/>'; };
  g += ems(21, '#8f86f0') + ems(9, '#e9d758');
  cs.forEach((c, i) => { const up = c.c >= c.o, col = up ? '#1fb985' : '#e5294f', x = X(i), y1 = Y(Math.max(c.o, c.c)), y2 = Y(Math.min(c.o, c.c));
    g += '<g class="v9cdl" style="--i:' + i + '"><line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + Y(c.h).toFixed(1) + '" y2="' + Y(c.l).toFixed(1) + '" stroke="' + col + '" stroke-width="1"/><rect x="' + (x - cw * .34).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + Math.max(1.2, cw * .68).toFixed(1) + '" height="' + Math.max(1, y2 - y1).toFixed(1) + '" fill="' + col + '"/></g>'; });
  // bottarnas affärer som markörer (memecoins – placerade vid SOL-kursen vid samma tid)
  const t0 = cs[0].t, ms = n > 1 ? cs[1].t - cs[0].t : V9IV[V9.iv].ms, idx = t => { const i = Math.floor((t - t0) / ms); return i >= 0 && i < n + 0 && t <= last.t + ms ? Math.min(n - 1, i) : -1; };
  const d = S.d || {}; const trs = v9solTr(d).map(t => ({ sym: t.sym, te: Date.parse(t.ent), tx: Date.parse(t.ex), pnl: t.pnl, ref: t }));
  (((d.base || {}).a3 || {}).open || []).forEach(o => trs.push({ sym: o[0], te: v9LocalT(o[1], d), tx: NaN, pnl: null, open: 1, op: o }));
  trs.sort((a, b) => (isNaN(b.tx) ? b.te : b.tx) - (isNaN(a.tx) ? a.te : a.tx));
  const placed = [], fits = (x, y, w, h) => !placed.some(q => x < q[0] + q[2] + 2 && x + w + 2 > q[0] && y < q[1] + q[3] + 1 && y + h + 1 > q[1]);
  const box2 = (x, y, w, h, fill, txt, tc) => '<g class="v9mk"><rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h + '" rx="2.5" fill="' + fill + '"/><text x="' + (x + w / 2).toFixed(1) + '" y="' + (y + h - 3.2).toFixed(1) + '" text-anchor="middle" fill="' + tc + '" class="v9mt">' + esc(txt) + '</text></g>';
  const place = (cx, y, w, h, dir) => { let x = Math.max(pL, Math.min(W - pR - w - 2, cx - w / 2)); for (let s = 0; s < 4; s++) { const yy = Math.max(pT - 8, Math.min(pB - h, y + dir * s * (h + 2))); if (fits(x, yy, w, h)) { placed.push([x, yy, w, h]); return [x, yy]; } } return null; };
  let shown = 0, dots = '', labels = ''; V9.mk = [];
  trs.forEach(t => { const ie = isNaN(t.te) ? -1 : idx(t.te), ix = isNaN(t.tx) ? -1 : idx(t.tx); if (ie < 0 && ix < 0) return;
    const lab = shown < 6; if (lab) shown++;
    if (ix >= 0) { const c = cs[ix], win = t.pnl > 0, usd = t.pnl * c.c, txt = '$' + String(t.sym).slice(0, 7) + ' ' + (usd >= 0 ? '+' : '−') + '$' + num(Math.abs(usd), 2);
      V9.mk.push([X(ix), Y(c.h) - 3, t]); dots += '<circle cx="' + X(ix).toFixed(1) + '" cy="' + (Y(c.h) - 3).toFixed(1) + '" r="2.2" fill="' + (win ? '#1fb985' : '#ff2d55') + '" stroke="#07070b" stroke-width=".8"/>';
      if (lab) { const w1 = 24, w2 = txt.length * 5.3 + 8;
        for (let st = 0; st < 4; st++) { const y1 = Math.max(pT + 8, Y(c.h) - 17 - st * 30), y2 = y1 - 15;
          const x1 = Math.max(pL, Math.min(W - pR - w1 - 2, X(ix) - w1 / 2)), x2 = Math.max(pL, Math.min(W - pR - w2 - 2, X(ix) - w2 / 2));
          if (fits(x1, y1, w1, 11) && fits(x2, y2, w2, 13)) { placed.push([x1, y1, w1, 11], [x2, y2, w2, 13]); V9.mk.push([x1 + w1 / 2, y1 + 5.5, t], [x2 + w2 / 2, y2 + 6.5, t]);
            labels += '<line x1="' + X(ix).toFixed(1) + '" x2="' + X(ix).toFixed(1) + '" y1="' + (y1 + 11).toFixed(1) + '" y2="' + (Y(c.h) - 4).toFixed(1) + '" stroke="#4b3df0" stroke-width=".8" opacity=".7"/>' + box2(x1, y1, w1, 11, '#4b3df0', 'Sälj', '#fff') + box2(x2, y2, w2, 13, win ? '#18b37e' : '#e0123f', txt, '#fff'); break; } } } }
    if (ie >= 0) { const c = cs[ie]; V9.mk.push([X(ie), Y(c.l) + 3, t]); dots += '<circle cx="' + X(ie).toFixed(1) + '" cy="' + (Y(c.l) + 3).toFixed(1) + '" r="2.2" fill="#22d3a0" stroke="#07070b" stroke-width=".8"/>';
      if (lab) { const txt = t.open ? 'Köp $' + String(t.sym).slice(0, 6) : 'Köp', w = txt.length * 5.3 + 8, p = place(X(ie), Y(c.l) + 7, w, 11, 1); if (p) { V9.mk.push([p[0] + w / 2, p[1] + 5.5, t]); labels += box2(p[0], p[1], w, 11, '#18b37e', txt, '#04130d'); } } } });
  g += dots + labels;
  // senaste pris
  const ly = Y(last.c), pc = dn ? '#e5294f' : '#1fb985';
  g += '<line x1="' + pL + '" x2="' + (W - pR) + '" y1="' + ly.toFixed(1) + '" y2="' + ly.toFixed(1) + '" stroke="' + pc + '" stroke-dasharray="2 3" opacity=".7"/>';
  g += '<circle cx="' + (X(n - 1) + 7).toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="4" fill="none" stroke="#cfd3dc" stroke-width="1.2"/><circle cx="' + (X(n - 1) + 7).toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="1.4" fill="#cfd3dc"/>';
  g += '<rect x="' + (W - pR + 2) + '" y="' + (ly - 8).toFixed(1) + '" width="' + (pR - 3) + '" height="16" rx="2" fill="' + pc + '"/><text x="' + (W - pR / 2 + .5).toFixed(1) + '" y="' + (ly + 3.6).toFixed(1) + '" text-anchor="middle" class="v9pt">' + num(last.c, pd) + '</text>';
  [0, Math.round(n / 3), Math.round(2 * n / 3), n - 1].forEach((i, j) => { const t = cs[i].t; const lb = V9.iv === '4h' ? new Date(t).toLocaleDateString('sv-SE', { timeZone: TZ, day: 'numeric', month: 'numeric' }) : hms(t).slice(0, 5); g += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="' + (j === 0 ? 'start' : j === 3 ? 'end' : 'middle') + '" class="v9ax">' + lb + '</text>'; });
  g += '</svg>';
  V9.geo = { cs, n, cw, pL, pR, pT, pB, W, H, lo, hi, pd, pair: D.pair };
  box.innerHTML = g + '<i class="v10xv"></i><i class="v10xh"></i><i class="v10xp"></i><div class="v10tip"></div>';
  $('v9cf').textContent = 'Källa: ' + D.src + ' (offentlig, ' + D.pair + ', ' + D.lbl + ') · hämtad ' + hms(D.at).slice(0, 5) + ' · markörerna = A-3 v2/KOL Watch pappersaffärer i memecoins, placerade på SOL-kursen vid samma tid · $ = SOL-resultat × SOL-kursen då';
}

function renderV9(d) {
  if (!$('v9top')) return;
  v9Header(d); v9Build(d); v9Stats(d);
  V9.ev = v9Events(d); v9Verdict(); v9Log();
  $('v9nt').textContent = v9Terms(d).length;
  if (V9.cd[V9.iv]) v9Chart();
}
function initV9() {
  if (!$('v9top')) return;
  v9Clock(); v9Tabs();
  $('v9ctabs').addEventListener('click', e => { const b = e.target.closest('.v9tab'); if (!b) return; V9.iv = b.dataset.iv; v9Tabs(); v9Chart(); v9Candles(V9.iv); });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(v9Chart, 200); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) v9Candles(V9.iv); });
  try { const c = JSON.parse(localStorage.getItem('lb_v10cd_' + V9.iv)); if (c && Array.isArray(c.c) && c.c.length > 5) V9.cd[V9.iv] = c; } catch (e) {}
  v9Candles(V9.iv, true);
}


/* ---------- v18 (v10): allt i terminalen är tryckbart – bottenark med riktiga detaljer från bots.json ---------- */
const V10S = { open: false, stack: [], cur: null, xt: 0, last: null };
const v10pnl = (x, u) => u === 'USDC' ? sgn(x, 2) + ' USDC' : sgn(x, 4) + ' SOL';
const v10usd = (x, u, signed) => u === 'USDC' ? null : v9usd(x, 'SOL', signed);
const V10WHY = { 'SL': 'stop-loss – förlustgränsen nåddes', 'STOP-LOSS': 'stop-loss – förlustgränsen nåddes', 'STOP-LOSS-GAP': 'stop-loss – priset gapade förbi gränsen', 'TP': 'take profit – vinstmålet nåddes', 'TP-GAP': 'take profit – priset gapade förbi målet', 'VINST': 'stängd med vinst', 'TOP10-SELL': 'sålde när en topp-10-plånbok sålde' };
const v10why = w => { if (!w) return '–'; const x = V10WHY[String(w).toUpperCase()]; return esc(w) + (x ? ' <small style="color:#8a8899;font-weight:400">(' + x + ')</small>' : ''); };
const v10hold = h => h == null ? null : h < 1 ? Math.round(h * 60) + ' min' : num(h, 1) + ' h';
const v10kv = rows => '<div class="v10kv">' + rows.filter(r => r && r[1] != null && r[1] !== '').map(r => '<span>' + r[0] + '</span><b' + (r[2] ? ' class="' + r[2] + '"' : '') + '>' + r[1] + '</b>').join('') + '</div>';
const v10hd = (coin, title, sub) => '<div class="v10hd">' + (coin || '') + '<div style="min-width:0"><div class="v10ti">' + title + '</div>' + (sub ? '<div class="v10st">' + sub + '</div>' : '') + '</div></div>';
const v10h = t => '<div class="v10h">' + t + '</div>';
const v10note = d => '<div class="v10note">Bara papper – inga riktiga pengar. Källa: bots.json (genererad ' + esc(d.gen || '–') + ')' + (PX.usd ? ' · $ = SOL × ' + num(PX.usd, 2) + ' $ (' + esc(PX.src || 'SOL-kurs') + ', nu)' : ' · SOL-kursen saknas just nu, därför inga $') + '.</div>';
const v10norm = s => String(s || '').replace(/^\$/, '').toUpperCase();
function v10bal(d) { const B = d.base || {}, a3 = B.a3 || {}, kol = B.kol || {}; const ba = (a3.eq0 || 0) + (a3.real || 0) + (a3.unreal || 0), bk = kol.equity != null ? kol.equity : (kol.eq0 || 0) + (kol.real || 0); return { a3: ba, kol: bk, tot: ba + bk, st: (a3.eq0 || 0) + (kol.eq0 || 0) }; }
const v10trs = (d, f) => (d.trades || []).map((t, i) => [t, i]).filter(x => f(x[0])).sort((a, b) => Date.parse(b[0].ex) - Date.parse(a[0].ex));
function v10trRow(t, i) { const u = t.unit || 'SOL';
  return '<button type="button" class="v10tr v10b" data-v10="tr" data-t="' + i + '">' + v9coin(t.sym, 22) + '<b class="v10el">$' + esc(t.sym) + '</b><span class="' + (t.pnl > 0 ? 'v9g' : 'v9r') + '">' + esc(v10pnl(t.pnl, u)) + '</span><small>' + esc(t.bot) + ' · ' + esc(t.exL || '') + ' · ' + esc(t.why || '') + ' ›</small></button>'; }
const V10DC = { 'STOPP': '#e0123f', 'NEKAT': '#5a2a36', 'HOPPA': '#3a3946', 'KÖP': '#3b2cf0', 'GODKÄND': '#5d8a1c', 'OK': '#5d8a1c' };
function v10decRow(x) { const j = (S.d.dec || []).indexOf(x);
  return '<button type="button" class="v10tr v10b" data-v10="decat" data-j="' + j + '"><span class="v10badge v10sm" style="background:' + (V10DC[x.k] || '#3a3946') + '">' + esc(x.k) + '</span><b class="v10el">$' + esc(x.sym) + '</b><span class="v9d">' + esc((x.d || '') + ' ' + (x.t || '')) + '</span><small>' + esc(x.why || '') + ' ›</small></button>'; }
function v10curve(pts, c, unit) {
  pts = (pts || []).filter(p => p && isFinite(+p[1])); if (pts.length < 2) return '<p class="v10p">Ingen kurva i datan än.</p>';
  const W = 320, H = 72, P = 4, ys = pts.map(p => +p[1]), mn = Math.min(...ys), mx = Math.max(...ys), rg = mx - mn || 1;
  const xy = pts.map((p, i) => [P + i / (pts.length - 1) * (W - 2 * P), P + (1 - (p[1] - mn) / rg) * (H - 2 * P)]);
  const path = 'M' + xy.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L'), up = ys[ys.length - 1] >= ys[0];
  return '<svg class="v10mini" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + path + ' L' + (W - P) + ' ' + H + ' L' + P + ' ' + H + ' Z" fill="' + c + '" opacity=".13"/><path d="' + path + '" fill="none" stroke="' + c + '" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>' +
    '<div class="v10st v10ca"><span>' + esc(pts[0][0]) + ' · ' + num(ys[0], 3) + ' ' + unit + '</span><span class="' + (up ? 'v9g' : 'v9r') + '">' + esc(pts[pts.length - 1][0]) + ' · ' + num(ys[ys.length - 1], 3) + ' ' + unit + '</span></div>';
}

/* --- arken --- */
function v10Trade(i) {
  const d = S.d, t = (d.trades || [])[i]; if (!t) return '<p class="v10p">Affären finns inte längre i datan.</p>';
  const u = t.unit || 'SOL', us = v10usd(t.pnl, u, true), pc = t.stake ? t.pnl / t.stake * 100 : null, m = mintFor(t.sym), c = t.pnl > 0 ? 'v9g' : 'v9r';
  return v10hd(v9coin(t.sym, 34), '$' + esc(t.sym), esc(t.bot) + ' · stängd pappersaffär') +
    '<div class="v10big ' + c + '">' + esc(v10pnl(t.pnl, u)) + (us ? ' <small>≈ ' + esc(us) + '</small>' : '') + '</div>' +
    v10kv([['Bot', esc(t.bot)], ['Köpt', esc(t.entL || dm(Date.parse(t.ent)))], ['Såld', esc(t.exL || dm(Date.parse(t.ex)))], ['Höll', v10hold(t.hold_h)],
      ['Insats', num(t.stake, u === 'USDC' ? 2 : 3) + ' ' + u], ['Resultat', esc(v10pnl(t.pnl, u)), c], ['Resultat %', pc == null ? null : sgn(pc, 1) + ' %', c],
      ['≈ dollar', us ? esc(us) : (u === 'USDC' ? 'redan i USDC' : 'SOL-kurs saknas')], ['Anledning', v10why(t.why)], ['Mint', m ? esc(m.slice(0, 6) + '…' + m.slice(-4)) : null]]) + v10note(d);
}
function v10Term(k) {
  const d = S.d, t = v9Terms(d)[k]; if (!t) return '<p class="v10p">Trenden finns inte längre i datan.</p>';
  const T = v10norm(t.term);
  const tr = v10trs(d, x => v10norm(x.sym) === T);
  const op = (((d.base || {}).a3 || {}).open || []).filter(o => v10norm(o[0]) === T);
  const dc = (d.dec || []).filter(x => v10norm(x.xt) === T || v10norm(x.sym) === T).slice(-8).reverse();
  return v10hd(v9coin(t.term, 34), '$' + esc(T), 'X-trend · ' + esc(t.kind || 'term')) +
    '<div class="v10big v9g">' + int(t.score) + ' <small>poäng av 100</small></div>' +
    v10kv([['Poäng', int(t.score)], ['Omnämnanden', t.men != null ? int(t.men) : null], ['Nyliga omnämnanden', t.rec != null ? int(t.rec) : null], ['Tidigare nivå', t.prior != null ? num(t.prior, 2) : null],
      ['Tillväxt', t.growth != null ? '×' + num(t.growth, 2) : null], ['Unika konton', t.authors != null ? int(t.authors) : null], ['Trenddata från', esc(d.xgen || ((d.base || {}).x || {}).gen || '–') + ' (Stockholm)']]) +
    v10h('Har någon bot handlat $' + esc(T) + '?') +
    (op.length || tr.length ? op.map(o => '<button type="button" class="v10tr v10b" data-v10="pos">' + v9coin(o[0], 22) + '<b class="v10el">$' + esc(o[0]) + '</b><span class="v9p">öppen</span><small>A-3 v2 · köpt ' + esc(o[1]) + ' · ' + num(o[2], 2) + '× ›</small></button>').join('') + tr.slice(0, 10).map(x => v10trRow(x[0], x[1])).join('')
      : '<p class="v10p">Nej – ingen bot har köpt eller sålt $' + esc(T) + ' i datan.</p>') +
    (dc.length ? v10h('A-3-beslut om $' + esc(T)) + dc.map(v10decRow).join('') : '') + v10note(d);
}
function v10Bot(i) {
  const b = V9BOTS[i], d = S.d, B = d.base || {}; if (!b) return '';
  const bo = BOTS.find(x => x.name === b.name), p = bo ? pmap(d)[bo.proc] : null, st = bo ? statusOf(p) : null;
  const on = !b.off && st && isOn(st);
  let h = v10hd('<span class="v10bi" style="--bc:' + b.c + '"><svg viewBox="0 0 24 24">' + b.ico + '</svg></span>', esc(b.name), bo ? esc(bo.desc) : 'reservplats i hjulet') +
    '<div class="v10big ' + (on ? 'v9g' : 'v9d') + '">' + (on ? 'aktiv' : 'pausad') + (st && on && st[0] === 'slow' ? ' <small>långsam puls</small>' : '') + '</div>';
  if (b.sc) return v12Storcoin(b, d);
  if (b.xb) return v16Extra(b, d);
  if (!bo) return h + '<p class="v10p">Den här boten kör inte och har ingen data i bots.json – därför visas inga siffror.</p>' + v10note(d);
  const rows = [['Status', on ? 'aktiv' : 'pausad (' + esc(st[1]) + ')', on ? 'v9g' : 'v9r'], ['Process', esc(bo.proc)], ['Senaste puls', p && p.age != null ? ageTxt(p.age) + ' sedan' : null]];
  const tradesOf = name => v10trs(d, x => x.bot === name);
  const hit = (w, c) => c ? num(w / c * 100, 1) + ' %' : '–';
  let curve = '', list = '', extra = '';
  if (b.name === 'A-3 v2' || b.name === 'KOL Watch') {
    const o = b.name === 'A-3 v2' ? (B.a3 || {}) : (B.kol || {}), bal = v10bal(d)[b.name === 'A-3 v2' ? 'a3' : 'kol'];
    const us = v9usd(bal, 'SOL'); rows.push(['Saldo', num(bal, 4) + ' SOL' + (us ? ' ≈ ' + esc(us) : '')], ['Start', num(o.eq0, 2) + ' SOL · ' + esc(o.start || '–')], ['Realiserat', sgn(o.real, 4) + ' SOL', (o.real || 0) >= 0 ? 'v9g' : 'v9r']);
    if (o.unreal != null) rows.push(['Orealiserat', sgn(o.unreal, 4) + ' SOL', o.unreal >= 0 ? 'v9g' : 'v9r']);
    rows.push(['Vinster / förluster', '<span class="v9g">' + int(o.wins) + '</span> / <span class="v9r">' + int((o.closed || 0) - (o.wins || 0)) + '</span>'], ['Träff', hit(o.wins || 0, o.closed || 0)], ['Insats per köp', o.size != null ? num(o.size, 3) + ' SOL' : null]);
    curve = v10curve(o.curve, b.c, 'SOL');
    if (b.name === 'A-3 v2') { const t = d.a3tot || {}; extra = v10h('A-3 tratt sedan start') + v10kv([['Kandidater', int(t.candidates)], ['Gick vidare (gated)', int(t.gated)], ['Klara (clear)', int(t.clear)], ['Stoppade (kill)', int(t.kill)], ['Hoppade över (skip)', int(t.skip)], ['Köp', int(t.buys)], ['Körningar', int(t.runs)]]); }
  } else if (b.name === 'Predict') {
    const o = B.pp || {}; rows.push(['Saldo', num(o.cash, 2) + ' USDC (låtsas)'], ['Start', num(o.eq0, 2) + ' USDC · ' + esc(o.start || '–')], ['Realiserat', sgn(o.real, 2) + ' USDC', (o.real || 0) >= 0 ? 'v9g' : 'v9r'],
      ['Vinster / förluster', '<span class="v9g">' + int(o.wins) + '</span> / <span class="v9r">' + int((o.closed || 0) - (o.wins || 0)) + '</span>'], ['Träff', hit(o.wins || 0, o.closed || 0)], ['Cykler', int(o.cycles)]);
    curve = v10curve(o.curve, b.c, 'USDC');
  } else if (b.name === 'Klan-bot') {
    const o = B.klan || {}; rows.push(['Kassa', num(o.cash, 2) + ' SOL (papper)'], ['Plånböcker', int(o.wallets)], ['Signaler', int(o.signals)], ['Godkända köp', int(o.accepted)], ['Öppna', int(o.open)], ['Cykel', int(o.cycle)], ['Första signal', esc(o.first_signal || '–')],
      ['Senaste puls', o.hb ? dm(Date.parse(o.hb)) : null], ['Vinster / förluster', '0 / 0 – inga affärer än']);
    if (Array.isArray(o.near) && o.near.length) extra = v10h('Nära köp – men nekade') + o.near.slice(0, 6).map(n => '<div class="v10tr">' + v9coin(n[0], 22) + '<b class="v10el">$' + esc(n[0]) + '</b><span class="v9d">' + int(n[1]) + ' signaler</span><small>' + esc(n[3] || '') + '</small></div>').join('');
    curve = '<p class="v10p">Ingen saldokurva – Klan-boten har inte gjort några affärer än.</p>';
  } else if (b.name === 'fastwatch') {
    const f = d.fw || {}, op = Array.isArray(f.open) ? f.open : [], ls = Object.entries(f.last || {});
    rows.push(['Bevakar nu', int(op.length) + ' position' + (op.length === 1 ? '' : 'er')], ['Vinster / förluster', 'vakt – gör inga egna affärer']);
    extra = (op.length ? v10h('Öppna') + v10kv(op.map(x => [esc(x), 'bevakas'])) : '') + (ls.length ? v10h('Senaste värden') + v10kv(ls.slice(-8).reverse().map(e => [esc(e[0]), num(e[1], 4) + '×', e[1] >= 1 ? 'v9g' : 'v9r'])) : '');
    curve = '<p class="v10p">Ingen saldokurva – fastwatch har inget eget saldo.</p>';
  }
  const tl = tradesOf(b.name); list = v10h('Senaste 5 affärerna') + (tl.length ? tl.slice(0, 5).map(x => v10trRow(x[0], x[1])).join('') : '<p class="v10p">Inga stängda affärer i datan.</p>');
  return h + v10kv(rows) + v10h('Kurva') + curve + list + extra + v10Set(b.name, d) + v10note(d);
}

// v16 (2026-12-17): Sniper, Blixt, Färsk-Traders – data ur bots.json 'extra' (papper)
function v16Extra(b, d) {
  const o = ((d && d.extra) || {})[b.xb];
  const hd = v10hd('<span class="v10bi" style="--bc:' + b.c + '"><svg viewBox="0 0 24 24">' + b.ico + '</svg></span>', esc(b.name), esc((o && o.desc) || ''));
  if (!o) return hd + '<p class="v10p">Ingen data från ' + esc(b.name) + ' i bots.json än.</p>' + v10note(d);
  const on = o.run && !(o.age != null && o.age > 900);
  const st0 = o.start_sol, pnl = (o.equity != null ? o.equity : o.cash) - st0;
  const hit = o.closed ? num(o.wins / o.closed * 100, 1) + ' %' : '–';
  let h = hd + '<div class="v10big ' + (on ? 'v9g' : 'v9d') + '">' + (on ? 'aktiv' : 'kör inte') + (on && o.age != null && o.age > 300 ? ' <small>långsam puls</small>' : '') + '</div>' +
    '<div class="v10st">' + esc(o.desc || '') + ' · bara papper, SOL</div>';
  const rows = [['Status', on ? 'aktiv' : 'kör inte', on ? 'v9g' : 'v9r'], ['Senaste puls', o.age != null ? ageTxt(o.age) + ' sedan' + (o.hb ? ' (' + esc(o.hb) + ')' : '') : null],
    ['Saldo', num(o.equity, 4) + ' SOL', pnl >= 0 ? 'v9g' : 'v9r'], ['Kassa', num(o.cash, 4) + ' SOL'], ['Start', num(st0, 1) + ' SOL' + (o.start ? ' · ' + esc(o.start) : '')],
    ['Resultat', sgn(pnl, 4) + ' SOL (' + sgn(st0 ? pnl / st0 * 100 : 0, 1) + ' %)', pnl >= 0 ? 'v9g' : 'v9r'],
    ['Realiserat', sgn(o.realised, 4) + ' SOL', (o.realised || 0) >= 0 ? 'v9g' : 'v9r']];
  if (o.unreal != null) rows.push(['Orealiserat', sgn(o.unreal, 4) + ' SOL', o.unreal >= 0 ? 'v9g' : 'v9r']);
  rows.push(['Vinster / förluster', '<span class="v9g">' + int(o.wins) + '</span> / <span class="v9r">' + int(o.losses != null ? o.losses : (o.closed || 0) - (o.wins || 0)) + '</span>'], ['Träff', hit],
    ['Stängda affärer', int(o.closed)], ['Öppna positioner', int(o.n_open)], ['Insats per köp', o.size != null ? num(o.size, 2) + ' SOL' : null], ['Max öppna', o.max_open != null ? int(o.max_open) : null],
    ['Idag realiserat', o.day_real != null ? sgn(o.day_real, 4) + ' SOL' + (o.day_halted ? ' · dagsstopp nått' : '') : null, (o.day_real || 0) >= 0 ? 'v9g' : 'v9r']);
  if (b.xb === 'fresh') rows.push(['Följda plånböcker', o.traders != null ? int(o.traders) + (o.kimchi ? ' (inkl. Kimchi)' : '') : null], ['PumpPortal-ström', o.ws ? 'ansluten' : 'ej ansluten', o.ws ? 'v9g' : 'v9r'],
    ['Nya mynt sedda', o.creates_seen != null ? int(o.creates_seen) : null], ['Signaler: skapade / färska köp', o.create_signals != null ? int(o.create_signals) + ' / ' + int(o.fresh_buy_signals) : null]);
  h += v10kv(rows);
  h += v10h('Kurva') + v10curve(o.curve, b.c, 'SOL');
  h += v10h('Öppna positioner') + ((o.open || []).length ? o.open.map(p => '<div class="v10tr">' + v9coin(p.sym, 22) + '<b class="v10el">$' + esc(p.sym) + '</b><span class="' + ((p.upnl || 0) >= 0 ? 'v9g' : 'v9r') + '">' + (p.upnl != null ? sgn(p.upnl, 4) + ' SOL' : (p.mult != null ? num(p.mult, 2) + '×' : 'öppen')) + '</span><small>köpt ' + esc(p.ent) + (p.mult != null ? ' · nu ' + num(p.mult, 2) + '×' : '') + (p.peak ? ' · topp ' + num(p.peak, 2) + '×' : '') + (p.tp_done ? ' · TP tagen, resten löper' : '') + (p.trader ? ' · signal från ' + esc(p.trader) : '') + '</small></div>').join('') : '<p class="v10p">Inga öppna positioner just nu.</p>');
  h += v10h('Senaste 5 affärerna') + ((o.trades || []).length ? o.trades.slice(0, 5).map(t => '<div class="v10tr">' + v9coin(t.sym, 22) + '<b class="v10el">$' + esc(t.sym) + '</b><span class="' + (t.pnl > 0 ? 'v9g' : 'v9r') + '">' + sgn(t.pnl, 4) + ' SOL</span><small>köpt ' + esc(t.ent) + ' · såld ' + esc(t.ex) + ' · ' + esc(t.why || '') + (t.pct != null ? ' · ' + sgn(t.pct, 1) + ' %' : '') + (t.trader ? ' · ' + esc(t.trader) : '') + '</small></div>').join('') : '<p class="v10p">Inga stängda affärer än.</p>');
  const s = o.settings;
  if (s) {
    const ul = (t, a) => Array.isArray(a) && a.length ? '<div class="v12st">' + t + '</div><ul class="v12ul">' + a.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '';
    const tr = o.trades || [];
    h += v10h('Inställningar') + '<div class="v12set"><div class="v12hd"><b>' + esc(s.bot || b.name) + '</b> <small>' + esc(s.version || '') + ' · ' + esc(s.status || '') + '</small></div>' +
      ul('Köp', s.kop) + ul('Behåll', s.behall) + ul('Sälj', s.salj) + ul('Aktivitet', s.aktivitet) + '</div><p class="v10p v12ev">Allt är papper (låtsaspengar). Riktiga pengar först efter plus på papper och ditt ja.</p>';
  }
  return h + v10note(d);
}
// v13: Storcoin-bot (stora coins BTC/ETH/SOL/DOGE/SHIB/PEPE, papper i USD) – strategi "Turtle + Tudor Jones"
function v12Storcoin(b, d) {
  const o = d.storcoin;
  const hd = v10hd('<span class="v10bi" style="--bc:' + b.c + '"><svg viewBox="0 0 24 24">' + b.ico + '</svg></span>', 'Storcoin', 'stora coins: BTC, ETH, SOL, DOGE, SHIB, PEPE · strategi Turtle + Tudor Jones');
  if (!o) return hd + '<p class="v10p">Ingen data från Storcoin-boten i bots.json än.</p>' + v10note(d);
  const on = o.run && !(o.age != null && o.age > 1800);
  const eq = o.equity != null ? o.equity : o.cash, st0 = o.start_usd || 100, pnl = eq - st0;
  const hit = o.closed ? num(o.wins / o.closed * 100, 1) + ' %' : '–';
  const fp = x => x == null ? '–' : (x >= 1 ? num(x, 2) : x >= 0.001 ? num(x, 5) : Number(x).toPrecision(3));
  let h = hd + '<div class="v10big ' + (on ? 'v9g' : 'v9d') + '">' + (on ? 'aktiv' : 'pausad') + '</div>' +
    '<div class="v10st">Strategi: <b>Turtle + Tudor Jones</b> · bara papper, USD</div>';
  h += v10kv([['Status', on ? 'aktiv' : 'pausad', on ? 'v9g' : 'v9r'], ['Senaste puls', o.age != null ? ageTxt(o.age) + ' sedan' : null],
    ['Saldo', num(eq, 2) + ' USD', pnl >= 0 ? 'v9g' : 'v9r'], ['Start', num(st0, 0) + ' USD · ' + esc(o.start || '–')],
    ['Resultat', sgn(pnl, 2) + ' USD (' + sgn(st0 ? pnl / st0 * 100 : 0, 1) + ' %)', pnl >= 0 ? 'v9g' : 'v9r'],
    ['Kassa (USD)', num(o.cash, 2) + ' USD'], ['Affärer', int(o.closed)],
    ['Vinster / förluster', '<span class="v9g">' + int(o.wins) + '</span> / <span class="v9r">' + int((o.closed || 0) - (o.wins || 0)) + '</span>'], ['Träff', hit],
    ['Öppna positioner', int((o.open || []).length)], ['Kontroller', int(o.cycles)]]);
  h += v10h('Kurva') + ((o.curve || []).length >= 2 ? v10curve(o.curve, b.c, 'USD') : '<p class="v10p">Kurvan visas när det finns fler mätpunkter.</p>');
  h += v10h('Öppna positioner') + ((o.open || []).length ? o.open.map(p => '<div class="v10tr">' + v9coin(p.sym, 22) + '<b class="v10el">$' + esc(p.sym) + '</b><span class="' + (p.upnl >= 0 ? 'v9g' : 'v9r') + '">' + sgn(p.upnl, 2) + ' $</span><small>köpt ' + esc(p.ent) + ' @ ' + fp(p.entry) + ' · nu ' + fp(p.now) + ' · ' + num(p.usd, 2) + ' $ · stopp ' + fp(p.stop) + ' · system ' + esc(p.system) + '</small></div>').join('') : '<p class="v10p">Inga öppna positioner just nu.</p>');
  h += v10h('Senaste 5 affärerna') + ((o.trades || []).length ? o.trades.slice(0, 5).map(t => '<div class="v10tr">' + v9coin(t.sym, 22) + '<b class="v10el">$' + esc(t.sym) + '</b><span class="' + (t.pnl > 0 ? 'v9g' : 'v9r') + '">' + sgn(t.pnl, 2) + ' $</span><small>köpt ' + esc(t.ent) + ' · såld ' + esc(t.ex) + ' · ' + esc(t.why || '') + '</small></div>').join('') : '<p class="v10p">Inga stängda affärer än.</p>');
  h += v10h('Coins just nu') + v10kv((o.coins || []).map(c => ['$' + esc(c.sym) + ' · ' + fp(c.px), c.trend_ok ? 'över 200-dagars snittet' : 'under 200-dagars snittet – köper inte', c.trend_ok ? 'v9g' : 'v9d']));
  h += v10h('Regler (Turtle + Tudor Jones)') + '<ul class="v12ul"><li>Köper när priset bryter över 20- eller 55-dagarstoppen</li><li>Bara köp när gårdagens stängning är över 200-dagars snittet (Tudor Jones)</li><li>Stopp 2N under köpet (N = 20-dagars ATR)</li><li>Säljer vid brott under 10-dagars (system 20) eller 20-dagars (system 55) botten</li><li>Risk 1 % av saldot per affär, max 35 % per coin, ingen belåning</li></ul>';
  if (o.bt) h += '<p class="v10p v12ev">' + esc(o.bt) + '</p>';
  return h + v10note(d);
}
// v12: "Inställningar" per bot (köp/behåll/sälj/aktivitet) från bots.json settings (trading-desk/settings/*.json)
const V12SET = { 'A-3 v2': ['a3-v2', 'a3-v3', 'a3-v3f'], 'fastwatch': ['fastwatch'], 'KOL Watch': ['kol-v1', 'kol-v2'], 'Klan-bot': ['klan-v1', 'klan-v2'] };
const V12NEW = { 'a3-v2': 'A-3 v2', 'a3-v3': 'A-3 v3', 'a3-v3f': 'A-3 v3F', 'kol-v1': 'KOL Watch', 'kol-v2': 'KOL v2', 'klan-v1': 'Klan-bot', 'klan-v2': 'Klan v2' };
function v12wl(tr) { // snittvinst vs snittförlust (SOL och %) ur stängda affärer
  const w = tr.filter(x => x.pnl > 0), l = tr.filter(x => x.pnl <= 0), av = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length, pc = x => x.stake ? x.pnl / x.stake * 100 : 0;
  const wrt = tr.length ? '<p class="v10p">Träffsäkerhet: <b class="' + (w.length / tr.length >= 0.35 ? 'v9g' : 'v9r') + '">' + Math.round(w.length / tr.length * 100) + ' %</b> vinnare (' + w.length + ' av ' + tr.length + ' affärer)</p>' : '<p class="v10p">Träffsäkerhet: inte mätbart än (0 stängda affärer).</p>';
  if (!w.length || !l.length) return wrt + '<p class="v10p">Snittvinst mot snittförlust: inte mätbart än (' + w.length + ' vinster, ' + l.length + ' förluster).</p>';
  const aw = av(w, x => x.pnl), al = av(l, x => x.pnl), ok = aw > -al;
  return wrt + '<p class="v10p">Snittvinst <b class="v9g">+' + aw.toFixed(4) + ' SOL (+' + av(w, pc).toFixed(0) + ' %)</b> · snittförlust <b class="v9r">' + al.toFixed(4) + ' SOL (' + av(l, pc).toFixed(0) + ' %)</b> · <b class="' + (ok ? 'v9g' : 'v9r') + '">' + (aw / -al).toFixed(1) + '×</b>' + (ok ? ' (vinsterna större)' : ' (förlusterna större)') + '</p>';
}
function v10Set(name, d) {
  const S2 = d.settings || {}, keys = (V12SET[name] || []).filter(k => S2[k]); if (!keys.length) return '';
  const ul = (t, a) => Array.isArray(a) && a.length ? '<div class="v12st">' + t + '</div><ul class="v12ul">' + a.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '';
  return v10h('Inställningar') + keys.map(k => {
    const o = S2[k], nb = V12NEW[k], tr = nb ? (d.trades || []).filter(x => x.bot === nb) : null;
    const res = tr ? (tr.length ? tr.length + ' affärer · ' + tr.filter(x => x.pnl > 0).length + ' vinster · ' + (tr.reduce((a, x) => a + x.pnl, 0) >= 0 ? '+' : '') + tr.reduce((a, x) => a + x.pnl, 0).toFixed(4) + ' SOL' : 'inga stängda affärer än') : '';
    return '<div class="v12set"><div class="v12hd"><b>' + esc(o.bot || k) + '</b> <small>' + esc(o.version || '') + ' · ' + esc(o.status || '') + '</small></div>' +
      (res ? '<p class="v10p">Resultat: ' + esc(res) + '</p>' : '') + (tr ? v12wl(tr) : '') +
      ul('Köp', o.kop) + ul('Behåll', o.behall) + ul('Sälj', o.salj) + ul('Aktivitet', o.aktivitet) + (o.evidens ? '<p class="v10p v12ev">' + esc(o.evidens) + '</p>' : '') + '</div>';
  }).join('') + '<p class="v10p v12ev">Allt är papper (låtsaspengar). Riktiga pengar först efter plus på papper och ditt ja.</p>';
}
const v10DecL = () => (S.d.dec || []).slice().reverse();
function v10Dec(j) {
  const d = S.d, L = v10DecL(); if (!L.length) return v10hd('', 'Beslut', 'A-3 v2') + '<p class="v10p">Inga A-3-beslut i datan.</p>';
  const x = L[j], tT = Date.parse(x.ts), t = d.a3tot || {}, ex = DEC[x.k];
  return v10hd(v9coin(x.sym, 34), '$' + esc(x.sym), 'A-3 v2 · beslut ' + (j + 1) + ' av ' + L.length) +
    '<div class="v10nav"><button type="button" class="v10b" data-v10="decnav" data-j="' + (j - 1) + '"' + (j <= 0 ? ' disabled' : '') + ' aria-label="Nyare beslut">‹</button>' +
    '<div class="v10c"><span class="v10badge" style="background:' + (V10DC[x.k] || '#3a3946') + '">' + esc(x.k) + '</span><div class="v10st">' + (j === 0 ? 'senaste · ' : '') + 'svep ← → för fler</div></div>' +
    '<button type="button" class="v10b" data-v10="decnav" data-j="' + (j + 1) + '"' + (j >= L.length - 1 ? ' disabled' : '') + ' aria-label="Äldre beslut">›</button></div>' +
    v10kv([['Beslut', esc(x.k) + (ex ? ' – ' + esc(ex[1]) + ' $' + esc(x.sym) : '')], ['Tid', isNaN(tT) ? esc((x.d || '') + ' ' + (x.t || '')) : esc(dm(tT))], ['Token', '$' + esc(x.sym)], ['Anledning', esc(x.why || '–')],
      ['X-trend', x.xt ? '$' + esc(x.xt) + ' (matchar en X-trend)' : 'ingen matchande X-trend'], ['Bot', 'A-3 v2 · papper']]) +
    v10h('A-3 sedan start') + v10kv([['Kandidater', int(t.candidates)], ['Stoppade', int(t.kill)], ['Hoppade över', int(t.skip)], ['Köp', int(t.buys)]]) + v10note(d);
}
function v10Pos() {
  const d = S.d, B = d.base || {}, a3 = B.a3 || {}, kol = B.kol || {}, op = Array.isArray(a3.open) ? a3.open : [], f = d.fw || {};
  let h = v10hd('', 'Position', 'öppna pappersaffärer');
  if (!op.length) h += '<div class="v10big v9d">flat</div><p class="v10p">Ingen öppen A-3-position just nu – boten väntar på nästa köp.</p>';
  else op.forEach(o => { const m = o[2], us = v9usd(o[3], 'SOL', true);
    h += '<div class="v10hd v10sub">' + v9coin(o[0], 28) + '<div><div class="v10ti v10t2">$' + esc(o[0]) + '</div><div class="v10st">A-3 v2 · öppen</div></div></div>' +
      '<div class="v10big ' + (m >= 1 ? 'v9g' : 'v9r') + '">' + num(m, 3) + '× <small>' + sgn(o[3], 4) + ' SOL' + (us ? ' ≈ ' + esc(us) : '') + '</small></div>' +
      v10kv([['Köpt', esc(o[1])], ['Insats', num(o[4], 3) + ' SOL'], ['Värde nu', o[4] != null && m != null ? num(o[4] * m, 4) + ' SOL' : null], ['Orealiserat', sgn(o[3], 4) + ' SOL', o[3] >= 0 ? 'v9g' : 'v9r'], ['Multipel', num(m, 3) + '× insatsen']]); });
  h += v10h('Övriga botar') + v10kv([['KOL Watch', int(typeof kol.open === 'number' ? kol.open : len(kol.open) || 0) + ' öppna'], ['Predict', int(len((B.pp || {}).open) || 0) + ' öppna'], ['fastwatch bevakar', (Array.isArray(f.open) && f.open.length ? f.open.map(esc).join(', ') : 'inget')]]);
  return h + v10note(d);
}
function v10Stat(s) {
  const d = S.d, B = d.base || {}, a3 = B.a3 || {}, kol = B.kol || {}, pp = B.pp || {}, kl = B.klan || {}, t = d.a3tot || {}, bl = v10bal(d);
  const per = [['A-3 v2', a3, C.a3], ['KOL Watch', kol, C.kol]];
  const tr = (a3.closed || 0) + (kol.closed || 0), w = (a3.wins || 0) + (kol.wins || 0);
  const dot = c => '<i class="v10dt" style="background:' + c + '"></i>';
  const pp1 = (lbl, v) => [dot(C.pp) + 'Predict <small>(USDC, räknas separat)</small>', v];
  const sol = v9solTr(d), best = sol.length ? sol.reduce((m, x) => x.pnl > m.pnl ? x : m) : null;
  let big, cls0 = '', expl, rows;
  if (s === 'AFFÄRER') { big = int(tr); expl = 'Stängda pappersaffärer i SOL för A-3 v2 (sedan ' + esc(a3.start || '–') + ') och KOL Watch (sedan ' + esc(kol.start || '–') + '). Öppna positioner räknas inte.'; rows = per.map(p => [dot(p[2]) + p[0], int(p[1].closed)]).concat([pp1('', int(pp.closed))]); }
  else if (s === 'SIGNALER') { big = int(kl.signals); expl = 'Köpsignaler som Klan-boten har sett från ' + int(kl.wallets) + ' bevakade plånböcker sedan ' + esc(kl.first_signal || '–') + '. ' + int(kl.accepted) + ' av dem blev godkända köp.'; rows = [[dot(C.kl) + 'Klan-bot signaler', int(kl.signals)], [dot(C.kl) + 'Klan-bot godkända', int(kl.accepted)], [dot(C.a3) + 'A-3 kandidater', int(t.candidates)], [dot(C.a3) + 'A-3 köp', int(t.buys)], [dot('#22d3a0') + 'X-trender nu', int(v9Terms(d).length)]]; }
  else if (s === 'VINSTER') { big = int(w); cls0 = 'v9g'; expl = 'Stängda affärer som gick med plus (A-3 v2 + KOL Watch, SOL).'; rows = per.map(p => [dot(p[2]) + p[0], int(p[1].wins), 'v9g']).concat([pp1('', int(pp.wins))]); }
  else if (s === 'FÖRLUSTER') { big = int(tr - w); cls0 = 'v9r'; expl = 'Stängda affärer som gick med minus eller noll (A-3 v2 + KOL Watch, SOL).'; rows = per.map(p => [dot(p[2]) + p[0], int((p[1].closed || 0) - (p[1].wins || 0)), 'v9r']).concat([pp1('', int((pp.closed || 0) - (pp.wins || 0)))]); }
  else if (s === 'TRÄFF') { big = tr ? num(w / tr * 100, 1) + ' %' : '–'; cls0 = 'v9y'; expl = 'Träff = vinster ÷ stängda affärer: ' + int(w) + ' ÷ ' + int(tr) + '.'; rows = per.map(p => [dot(p[2]) + p[0], p[1].closed ? num(p[1].wins / p[1].closed * 100, 1) + ' % <small>(' + int(p[1].wins) + '/' + int(p[1].closed) + ')</small>' : '–']).concat([pp1('', pp.closed ? num(pp.wins / pp.closed * 100, 1) + ' %' : '–')]); }
  else { const x = bl.st > 0 ? bl.tot / bl.st : null, us = v9usd(bl.tot, 'SOL'); s = 'SALDO';
    big = us || num(bl.tot, 3) + ' SOL'; cls0 = x != null && x >= 1 ? 'v9g' : 'v9r';
    expl = 'Saldo = startkapital + realiserat + orealiserat för A-3 v2 och KOL Watch. Start ' + num(bl.st, 2) + ' SOL, nu ' + num(bl.tot, 4) + ' SOL = ×' + num(x, 3) + '.';
    rows = [[dot(C.a3) + 'A-3 v2', num(bl.a3, 4) + ' SOL' + (v9usd(bl.a3, 'SOL') ? ' <small>≈ ' + esc(v9usd(bl.a3, 'SOL')) + '</small>' : '')], [dot(C.kol) + 'KOL Watch', num(bl.kol, 4) + ' SOL' + (v9usd(bl.kol, 'SOL') ? ' <small>≈ ' + esc(v9usd(bl.kol, 'SOL')) + '</small>' : '')],
      ['Totalt', num(bl.tot, 4) + ' SOL', cls0], ['Tillväxt', '×' + num(x, 3), cls0], ['Vinstrate', tr ? num(w / tr * 100, 1) + ' %' : '–'], pp1('', num(pp.cash, 2) + ' USDC'), ['SOL-kurs', PX.usd ? num(PX.usd, 2) + ' $ <small>(' + esc(PX.src || '') + ')</small>' : 'saknas']]; }
  const T = { AFFÄRER: 'Affärer', SIGNALER: 'Signaler', VINSTER: 'Vinster', FÖRLUSTER: 'Förluster', TRÄFF: 'Träff', SALDO: 'Saldo' }[s] || s;
  return v10hd('', T, 'förklaring och per bot') + '<div class="v10big ' + cls0 + '">' + big + (s === 'SALDO' && PX.usd ? ' <small>' + num(bl.tot, 3) + ' SOL</small>' : '') + '</div><p class="v10p">' + expl + '</p>' + v10h('Per bot') + v10kv(rows) +
    (best && (s === 'SALDO' || s === 'VINSTER' || s === 'TRÄFF') ? v10h('Bästa affär') + v10trRow(best, d.trades.indexOf(best)) : '') + v10note(d);
}
const V10H = { tr: v10Trade, term: v10Term, bot: v10Bot, dec: v10Dec, pos: v10Pos, stat: v10Stat };
function v10Html(kind, arg) { try { return V10H[kind](arg); } catch (e) { console.error(e); return '<p class="v10p">Kunde inte visa detaljerna.</p>'; } }
function v10Paint() { const c = V10S.cur; $('v10body').innerHTML = (V10S.stack.length ? '<button type="button" class="v10back v10b" data-v10="back">‹ tillbaka</button>' : '') + v10Html(c[0], c[1]); $('v10body').scrollTop = 0; }
function v10Show(kind, arg, replace) {
  if (!S.d) return;
  if (kind === 'dec') { const n = (S.d.dec || []).length; arg = Math.max(0, Math.min(Math.max(0, n - 1), arg | 0)); }
  if (!V10S.open) V10S.stack = []; else if (!replace && V10S.cur) V10S.stack.push(V10S.cur);
  V10S.cur = [kind, arg]; v10Paint(); v10Open();
}
function v10Open() {
  if (V10S.open) return; V10S.open = true; V10S.at = performance.now(); V10S.last = document.activeElement;
  const sh = $('v10sh'); sh.classList.add('v10open'); sh.setAttribute('aria-hidden', 'false'); document.documentElement.classList.add('v10lock');
  setTimeout(() => { try { $('v10x').focus({ preventScroll: true }); } catch (e) {} }, 80);
}
function v10Close() {
  if (!V10S.open) return; V10S.open = false; const sh = $('v10sh');
  sh.classList.remove('v10open'); $('v10pn').style.transform = ''; sh.setAttribute('aria-hidden', 'true'); document.documentElement.classList.remove('v10lock');
  V10S.stack = []; V10S.cur = null; try { V10S.last && V10S.last.focus && V10S.last.focus({ preventScroll: true }); } catch (e) {}
}
function v10Act(el) {
  const a = el.dataset.v10, d = S.d; if (!d) return;
  if (a === 'term') v10Show('term', +el.dataset.k);
  else if (a === 'bot') v10Show('bot', +el.dataset.i);
  else if (a === 'dec') { const ev = V9.ev.slice(0, 8), e = ev.length ? ev[V9.vi % ev.length] : null; v10Show('dec', e && e.dec ? Math.max(0, v10DecL().indexOf(e.dec)) : 0); }
  else if (a === 'decnav') v10Show('dec', +el.dataset.j, true);
  else if (a === 'decat') { const x = (d.dec || [])[+el.dataset.j]; v10Show('dec', Math.max(0, v10DecL().indexOf(x))); }
  else if (a === 'pos') v10Show('pos');
  else if (a === 'exit') { const lx = v9solTr(d).slice().sort((p, q) => Date.parse(q.ex) - Date.parse(p.ex))[0]; if (lx) v10Show('tr', d.trades.indexOf(lx)); }
  else if (a === 'stat') v10Show('stat', el.dataset.s);
  else if (a === 'tr') v10Show('tr', +el.dataset.t);
  else if (a === 'back') { const p = V10S.stack.pop(); if (p) { V10S.cur = p; v10Paint(); } }
  else if (a === 'ev') { const e = V9.ev[+el.dataset.i]; if (!e) return;
    if (e.tr) v10Show('tr', d.trades.indexOf(e.tr)); else if (e.op) v10Show('pos'); else if (e.dec) v10Show('dec', Math.max(0, v10DecL().indexOf(e.dec))); }
}
function v10Rip(x, y) { if (REDUCED) return; const r = document.createElement('i'); r.className = 'v10rip'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 560); }

/* graf: hårkors + markörer */
function v10Xh(cx, on) {
  const cb = $('v9cbox'), g = V9.geo; if (!cb || !g || !on || !cb.querySelector('.v10tip')) { if (cb) cb.classList.remove('v10xon'); return; }
  const r = cb.getBoundingClientRect(), k = r.width / g.W, i = Math.max(0, Math.min(g.n - 1, Math.floor(((cx - r.left) / k - g.pL) / g.cw))), c = g.cs[i];
  const x = (g.pL + g.cw * (i + .5)) * k, y = (g.pT + (1 - (c.c - g.lo) / (g.hi - g.lo)) * (g.pB - g.pT)) * k, q = s => cb.querySelector(s);
  q('.v10xv').style.transform = 'translateX(' + x.toFixed(1) + 'px)'; q('.v10xh').style.transform = 'translateY(' + y.toFixed(1) + 'px)';
  const xp = q('.v10xp'); xp.style.transform = 'translateY(' + y.toFixed(1) + 'px)'; xp.textContent = num(c.c, g.pd);
  const tip = q('.v10tip'), up = c.c >= c.o, chg = (c.c - c.o) / c.o * 100;
  tip.innerHTML = '<b>' + esc(dm(c.t)) + '</b> · ' + esc(g.pair) + ' ' + esc(V9.iv) + '<br>Ö ' + num(c.o, g.pd) + ' · H ' + num(c.h, g.pd) + '<br>L ' + num(c.l, g.pd) + ' · S <span class="' + (up ? 'v9g' : 'v9r') + '">' + num(c.c, g.pd) + '</span> (' + sgn(chg, 2) + '%)<br>Volym ' + num(c.v, 0) + ' SOL';
  tip.style.left = (x > r.width / 2 ? 4 : Math.max(4, r.width - 58 - tip.offsetWidth)) + 'px';
  cb.classList.add('v10xon'); clearTimeout(V10S.xt); V10S.xt = setTimeout(() => cb.classList.remove('v10xon'), 6000);
}
function v10Mk(cx, cy) {
  const cb = $('v9cbox'), g = V9.geo; if (!cb || !g || !V9.mk) return null; const r = cb.getBoundingClientRect(), k = r.width / g.W;
  const x = (cx - r.left) / k, y = (cy - r.top) / k; let best = null, bd = 22 / k;
  V9.mk.forEach(m => { const dd = Math.hypot(m[0] - x, m[1] - y); if (dd < bd) { bd = dd; best = m[2]; } });
  return best;
}

function initV10() {
  if (!$('v9top')) return;
  const sh = document.createElement('div'); sh.id = 'v10sh'; sh.className = 'v10sh'; sh.setAttribute('aria-hidden', 'true');
  sh.innerHTML = '<div class="v10bk" id="v10bk"></div><div class="v10pn" id="v10pn" role="dialog" aria-modal="true" aria-label="Detaljer"><div class="v10grab"></div><button type="button" class="v10x v10b" id="v10x" aria-label="Stäng">✕</button><div class="v10body" id="v10body"></div></div>';
  document.body.appendChild(sh);
  $('v10bk').addEventListener('click', () => { if (performance.now() - (V10S.at || 0) > 350) v10Close(); }); $('v10x').addEventListener('click', v10Close);
  const onClick = e => { const el = e.target.closest('[data-v10]'); if (!el || el.disabled) return; if (V10S.open && el.closest('#v10body') && performance.now() - (V10S.at || 0) < 350) return; v10Act(el); };
  $('v9top').addEventListener('click', onClick); $('v10body').addEventListener('click', onClick);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { v10Close(); return; }
    if (V10S.open && V10S.cur && V10S.cur[0] === 'dec' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { v10Show('dec', V10S.cur[1] + (e.key === 'ArrowRight' ? 1 : -1), true); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('[data-v10][role="button"]')) { e.preventDefault(); v10Act(e.target); }
  });
  // tryck-feedback (skala + glöd) och en ring där fingret landar
  let pe = null, pt = 0, wt = 0;
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('[data-v10], .v9tab, .v10x, .v10nav button'); const w = e.target.closest('#v9wheel');
    if (w) { clearTimeout(wt); w.classList.add('v10hold'); }
    if (!el) return; pe = el; pt = performance.now(); el.classList.add('v10on'); v10Rip(e.clientX, e.clientY);
  }, { passive: true });
  const up = () => { const w = $('v9wheel'); clearTimeout(wt); wt = setTimeout(() => w && w.classList.remove('v10hold'), 900);
    const el = pe; pe = null; if (el) setTimeout(() => el.classList.remove('v10on'), Math.max(0, 140 - (performance.now() - pt))); };
  document.addEventListener('pointerup', up, { passive: true }); document.addEventListener('pointercancel', up, { passive: true });
  document.addEventListener('touchstart', () => {}, { passive: true }); // iOS Safari: aktiverar :active på knappar
  // svep ned för att stänga, svep i sidled mellan beslut
  const pn = $('v10pn'), bd = $('v10body'); let sy = null, sx = 0, dy = 0, dx = 0, drag = false;
  pn.addEventListener('touchstart', e => { const t = e.touches[0]; sy = t.clientY; sx = t.clientX; dy = 0; dx = 0; drag = bd.scrollTop <= 0; }, { passive: true });
  pn.addEventListener('touchmove', e => { if (sy == null) return; const t = e.touches[0]; dy = t.clientY - sy; dx = t.clientX - sx;
    if (drag && dy > 0 && dy > Math.abs(dx)) { if (e.cancelable) e.preventDefault(); pn.classList.add('v10drag'); pn.style.transform = 'translateY(' + dy.toFixed(0) + 'px)'; }
    else if (Math.abs(dx) > Math.abs(dy) && e.cancelable) e.preventDefault(); /* sidled = byt beslut, inte webbläsarens bakåt */ }, { passive: false });
  pn.addEventListener('touchend', () => { if (sy == null) return; sy = null; pn.classList.remove('v10drag');
    if (drag && dy > 90 && dy > Math.abs(dx)) { v10Close(); return; }
    pn.style.transform = '';
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3 && V10S.cur && V10S.cur[0] === 'dec') v10Show('dec', V10S.cur[1] + (dx < 0 ? 1 : -1), true); }, { passive: true });
  // graf: tryck/dra = hårkors med OHLC; tryck på Köp/Sälj = affärens ark
  const cb = $('v9cbox'); let cd = null;
  cb.addEventListener('pointerdown', e => { cd = { x: e.clientX, y: e.clientY, m: false }; if (e.pointerType !== 'mouse' && !v10Mk(e.clientX, e.clientY)) v10Xh(e.clientX, true); }, { passive: true });
  cb.addEventListener('pointermove', e => { if (cd) { if (Math.abs(e.clientX - cd.x) > 8 || Math.abs(e.clientY - cd.y) > 8) cd.m = true; v10Xh(e.clientX, true); } else if (e.pointerType === 'mouse') v10Xh(e.clientX, true); }, { passive: true });
  // markören öppnas direkt på pointerup; arket ignorerar sedan det efterföljande click-eventet (se V10S.at) så att det inte stängs direkt
  cb.addEventListener('pointerup', e => { const c = cd; cd = null; if (!c || c.m) return; const t = v10Mk(e.clientX, e.clientY);
    if (t) { cb.classList.remove('v10xon'); if (t.ref) v10Show('tr', S.d.trades.indexOf(t.ref)); else if (t.op) v10Show('pos'); } else v10Xh(e.clientX, true); }, { passive: true });
  cb.addEventListener('pointercancel', () => { cd = null; cb.classList.remove('v10xon'); }, { passive: true });
  cb.addEventListener('mouseleave', () => cb.classList.remove('v10xon'));
  // pausa allt som inte syns
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(en => { V10VIS.set(en.target, en.isIntersecting); en.target.classList.toggle('v10zz', !en.isIntersecting); }), { rootMargin: '60px 0px' });
    document.querySelectorAll('#v9top > header, #v9top > section, main > *, header.top').forEach(el => io.observe(el));
  }
}

initChart();
initTouch();
initV9();
initV10();
try { const c = JSON.parse(localStorage.getItem('lb2_cache')); if (c && c.d) { S.d = c.d; S.at = c.at; } } catch (e) {}
clockTick();
pxPill();
render();
fetchPx();
v10every(60000, fetchPx);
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
