/* Lejon Bot – PAPER ONLY. Ingen plånbok, inga nycklar, inga köp/sälj-knappar.
   Visar Hevars pappersbotar från bots.json på grenen bots-data (samma källa som fliken Botar i Lejon Krypto). */
'use strict';
const RAW = 'https://raw.githubusercontent.com/Hevjaza/lejon-krypto/bots-data/bots.json';
const API = 'https://api.github.com/repos/Hevjaza/lejon-krypto/contents/bots.json?ref=bots-data';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Europe/Stockholm';
const S = { d: null, at: 0, busy: false, err: null };

const num = (x, n) => (x == null || isNaN(x)) ? '–' : Number(x).toLocaleString('sv-SE', { minimumFractionDigits: n, maximumFractionDigits: n });
const sgn = (x, n) => (x == null || isNaN(x)) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x), n);
const cls = x => x > 0 ? 'up' : x < 0 ? 'dn' : '';
const int = x => (x == null || isNaN(x)) ? '–' : Number(x).toLocaleString('sv-SE');
const len = a => Array.isArray(a) ? a.length : (typeof a === 'number' ? a : null);
const dm = t => new Date(t).toLocaleString('sv-SE', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const hms = t => new Date(t).toLocaleTimeString('sv-SE', { timeZone: TZ });
function ago(ms) { const s = Math.max(0, Math.round(ms / 1000)); if (s < 90) return s + ' s sedan'; const m = Math.round(s / 60); if (m < 90) return m + ' min sedan'; const h = Math.round(m / 60); return h < 48 ? h + ' h sedan' : Math.round(h / 24) + ' dagar sedan'; }
function ageTxt(s) { if (s == null) return ''; if (s < 90) return s + ' s'; const m = Math.round(s / 60); return m < 90 ? m + ' min' : Math.round(m / 60) + ' h'; }

async function getJSON() {
  // GitHub API först (färsk), raw.githubusercontent som reserv (kan vara cachad några minuter)
  try {
    const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 9000);
    const r = await fetch(API, { cache: 'no-store', signal: ac.signal, headers: { Accept: 'application/vnd.github.raw' } }); clearTimeout(to);
    if (!r.ok) throw new Error(r.status); return await r.json();
  } catch (e) {
    const r = await fetch(RAW + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }); if (!r.ok) throw e; return r.json();
  }
}
async function refresh(manual) {
  if (S.busy || (document.hidden && !manual)) return; S.busy = true;
  try { const d = await getJSON(); if (!d || !d.base) throw new Error('fel format'); S.d = d; S.at = Date.now(); S.err = null; try { localStorage.setItem('lb2_cache', JSON.stringify({ d, at: S.at })); } catch (e) {} }
  catch (e) { S.err = e; }
  S.busy = false; render();
}

const BOTC = { 'A-3 v2': '#a855f7', 'fastwatch': '#ff8a1f', 'KOL Watch': '#ffd23f', 'Klan-bot': '#3b82f6', 'Predict': '#22d3ee' };
const robot = c => '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="5" stroke="' + c + '" stroke-width="1.6"/><circle cx="12" cy="2" r="1.6" fill="' + c + '"/><rect x="3" y="5" width="18" height="15" rx="6" fill="' + c + '"/><circle cx="8.6" cy="12" r="1.9" fill="#04060a"/><circle cx="15.4" cy="12" r="1.9" fill="#04060a"/><rect x="9" y="16" width="6" height="1.4" rx=".7" fill="#04060a" opacity=".7"/></svg>';

function statusOf(p) {
  if (!p) return ['stop', 'okänd'];
  if (!p.run) return ['stop', 'kör inte'];
  if (p.age != null && p.age > 900) return ['slow', 'aktiv · hjärtslag ' + ageTxt(p.age) + ' gammalt'];
  return ['on', 'aktiv'];
}
const stat = (v, label, c) => '<div><b class="' + (c || '') + '">' + v + '</b><span>' + esc(label) + '</span></div>';

function botCard(b) {
  return '<article class="bot" style="--bc:' + b.color + '"><div class="top"><div class="ic">' + robot(b.color) + '</div><div class="nm"><b>' + esc(b.name) + '</b><small>' + esc(b.desc) + '</small></div><span class="st ' + b.st[0] + '"><i></i>' + esc(b.st[1]) + '</span></div>' +
    (b.stats ? '<div class="stats">' + b.stats.join('') + '</div>' : '') + (b.note ? '<div class="note">' + b.note + '</div>' : '') + '</article>';
}

function render() {
  const d = S.d;
  const dot = $('liveDot'), lt = $('liveTxt');
  if (!d) {
    $('active').innerHTML = S.err ? '<div class="err">Kunde inte hämta botarnas data (bots.json) just nu. Kontrollera internet och tryck på knappen uppe till höger för att försöka igen.</div>' : '<div class="empty">Laddar…</div>';
    dot.className = 'ldot' + (S.err ? ' off' : ''); lt.textContent = S.err ? 'Offline' : '…';
    renderPaused(); return;
  }
  const B = d.base || {}, a3 = B.a3 || {}, kol = B.kol || {}, pp = B.pp || {}, kl = B.klan || {}, fw = d.fw || {};
  const pmap = {}; (d.procs || []).forEach(p => { pmap[p.name] = p; });
  const genT = Date.parse(d.generated_utc);
  const dataAge = isNaN(genT) ? null : Date.now() - genT;
  const stale = dataAge != null && dataAge > 3 * 3600e3;

  const bots = [];
  // A-3 v2
  { const st = statusOf(pmap['A-3 LOOP']); const op = len(a3.open);
    const last = (a3.last || [])[0];
    bots.push({ name: 'A-3 v2', color: BOTC['A-3 v2'], desc: 'köper coins som klarar säkerhetskollen', st, stats: [
      stat(int(a3.closed), 'stängda affärer'), stat(a3.closed ? int(a3.wins) + ' av ' + int(a3.closed) : '–', 'vinster'), stat(sgn(a3.real, 4) + '<small>SOL</small>', 'realiserat', cls(a3.real)),
      stat(int(op), 'öppna positioner'), stat(num(a3.eq0 + (a3.real || 0) + (a3.unreal || 0), 3) + '<small>SOL</small>', 'saldo (start ' + num(a3.eq0, 0) + ')'), stat(sgn(a3.unreal, 4) + '<small>SOL</small>', 'orealiserat', cls(a3.unreal))],
      note: (a3.start ? 'start ' + esc(a3.start) + ' · ' : '') + (last ? 'senast stängd: <b>' + esc(last[0]) + '</b> ' + esc(last[2]) + ' · ' + esc(last[3]) + ' · ' + sgn(last[4], 4) + '<small>SOL</small>' : '') }); }
  // fastwatch
  { const st = statusOf(pmap['FASTWATCH']); const op = len(fw.open); const lastK = Object.keys(fw.last || {});
    bots.push({ name: 'fastwatch', color: BOTC['fastwatch'], desc: 'bevakar öppna positioner (stop-loss / vinsthemtagning)', st, stats: [
      stat(int(op), 'bevakar öppna'), stat(pmap['FASTWATCH'] && pmap['FASTWATCH'].age != null ? ageTxt(pmap['FASTWATCH'].age) : '–', 'hjärtslag före export'), stat(lastK.length ? num(fw.last[lastK[0]], 2) + '×' : '–', 'senast observerad kurs')],
      note: lastK.length ? 'senast observerad position: <b>' + esc(lastK[0]) + '</b> · ' + num(fw.last[lastK[0]], 4) + '× insatsen' : '' }); }
  // KOL Watch
  { const st = statusOf(pmap['KOL WATCH']); const last = (kol.last || [])[0];
    bots.push({ name: 'KOL Watch', color: BOTC['KOL Watch'], desc: 'kopierar kända traders (KOL) på papperet', st, stats: [
      stat(int(kol.closed), 'stängda affärer'), stat(kol.closed ? int(kol.wins) + ' av ' + int(kol.closed) : '–', 'vinster'), stat(sgn(kol.real, 4) + '<small>SOL</small>', 'realiserat', cls(kol.real)),
      stat(int(len(kol.open)), 'öppna positioner'), stat(num(kol.equity, 3) + '<small>SOL</small>', 'saldo (start ' + num(kol.eq0, 0) + ')'), stat(kol.size != null ? num(kol.size, 2) + '<small>SOL</small>' : '–', 'insats per köp')],
      note: (kol.start ? 'start ' + esc(kol.start) + ' · ' : '') + (last ? 'senast stängd: <b>' + esc(last[0]) + '</b> ' + esc(last[2]) + ' · ' + esc(last[3]) + ' · ' + sgn(last[4], 4) + '<small>SOL</small>' : '') }); }
  // Klan-bot
  { const st = statusOf(pmap['KLAN-BOT']);
    bots.push({ name: 'Klan-bot', color: BOTC['Klan-bot'], desc: 'följer en klan av plånböcker som köper samma coin', st, stats: [
      stat(int(kl.signals), 'signaler'), stat(int(kl.accepted), 'godkända köp'), stat(int(len(kl.open)), 'öppna positioner'),
      stat(num(kl.cash, 3) + '<small>SOL</small>', 'kassa'), stat(int(kl.wallets), 'plånböcker'), stat(int(kl.cycle), 'varv')],
      note: kl.hb ? 'senaste hjärtslag ' + esc(dm(Date.parse(kl.hb))) : '' }); }
  // Predict
  { const st = statusOf(pmap['PREDICT']); const last = (pp.last || [])[0];
    bots.push({ name: 'Predict', color: BOTC['Predict'], desc: 'prognosmarknader (upp/ner) med låtsas-USDC', st, stats: [
      stat(int(pp.closed), 'stängda affärer'), stat(pp.closed ? int(pp.wins) + ' av ' + int(pp.closed) : '–', 'vinster'), stat(sgn(pp.real, 2) + '<small>USDC</small>', 'realiserat', cls(pp.real)),
      stat(int(len(pp.open)), 'öppna positioner'), stat(num(pp.cash, 2) + '<small>USDC</small>', 'kassa (start ' + num(pp.eq0, 0) + ')'), stat(int(pp.cycles), 'varv')],
      note: (pp.start ? 'start ' + esc(pp.start) + ' · ' : '') + (last ? 'senast stängd: <b>' + esc(last[0]) + '</b> ' + esc(last[2]) + ' · ' + sgn(last[4], 2) + '<small>USDC</small>' : '') }); }

  const nActive = bots.filter(b => b.st[0] !== 'stop').length;
  const nOpen = (len(a3.open) || 0) + (len(kol.open) || 0) + (len(kl.open) || 0) + (len(pp.open) || 0);
  $('nact').textContent = nActive + ' av ' + bots.length + ' kör';
  $('active').innerHTML = (S.err ? '<div class="err">Kunde inte hämta ny data just nu – visar senast hämtade siffror.</div>' : '') + bots.map(botCard).join('');
  $('sum').innerHTML = [
    '<div class="s"><b class="g">' + nActive + '/' + bots.length + '</b><span>aktiva botar kör</span></div>',
    '<div class="s"><b class="c">' + int(nOpen) + '</b><span>öppna positioner</span></div>',
    '<div class="s"><b class="' + (stale ? 'y' : '') + '">' + (isNaN(genT) ? '–' : esc(hms(genT).slice(0, 5))) + '</b><span>data uppdaterad' + (stale ? ' · gammal' : '') + '</span></div>',
    '<div class="s"><b class="' + cls(a3.real) + '">' + sgn(a3.real, 3) + '</b><span>A-3 v2 realiserat, SOL</span></div>',
    '<div class="s"><b class="' + cls(kol.real) + '">' + sgn(kol.real, 3) + '</b><span>KOL Watch realiserat, SOL</span></div>',
    '<div class="s"><b class="' + cls(pp.real) + '">' + sgn(pp.real, 2) + '</b><span>Predict realiserat, USDC</span></div>'].join('');
  $('hsub').textContent = nActive + ' aktiva · 2 pausade · papper';
  dot.className = 'ldot ' + (S.err ? 'off' : stale ? 'warn' : 'on'); lt.textContent = S.err ? 'Offline' : stale ? 'Gammal' : 'Live';

  const tr = (d.trades || []).slice().sort((a, b) => Date.parse(b.ex) - Date.parse(a.ex)).slice(0, 12);
  $('ntr').textContent = (d.trades || []).length + ' totalt';
  $('trades').innerHTML = tr.map(t => '<div class="tr" style="--bc:' + (BOTC[t.bot] || '#7d8a9c') + '"><span class="who">' + esc(t.bot) + '</span><span class="sy">' + esc(t.sym) + '<small> · ' + esc(t.exL || '') + (t.why ? ' · ' + esc(t.why) : '') + '</small></span><span class="pn ' + cls(t.pnl) + '">' + sgn(t.pnl, t.unit === 'USDC' ? 2 : 4) + ' ' + esc(t.unit || '') + '</span></div>').join('') || '<div class="empty">inga stängda affärer än</div>';

  $('fupd').textContent = 'Data exporterad ' + (isNaN(genT) ? (d.gen || '') : dm(genT)) + ' · hämtad ' + hms(S.at) + ' (Stockholm)';
  renderPaused();
}
function renderPaused() {
  const P = [['Blixt', 'momentum · jagade coins som plötsligt rusar'], ['Sniper', 'köpte helt nya coins sekunder efter lansering']];
  $('paused').innerHTML = P.map(p => '<article class="bot paused" style="--bc:#3a4658"><div class="top"><div class="ic">' + robot('#5d6a7c') + '</div><div class="nm"><b>' + p[0] + '</b><small>' + esc(p[1]) + '</small></div><span class="st pause"><i></i>pausad</span></div></article>').join('');
}

$('refresh').onclick = () => refresh(true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - S.at > 30000) refresh(); });
setInterval(() => refresh(), 120000);
try { const c = JSON.parse(localStorage.getItem('lb2_cache')); if (c && c.d) { S.d = c.d; S.at = c.at; } } catch (e) {}
render();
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
