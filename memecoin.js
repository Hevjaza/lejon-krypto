/* 🪙 Memecoin – följ låtsas-botarna (PumpGrok A-3, Blixt, Sniper). BARA LÄSNING och LÅTSASPENGAR:
   appen har ingen plånbok, inga nycklar och skickar aldrig något. Data: memecoin.json på grenen memecoin-data
   (skrivs var 5:e minut från Grok Bots box). Inget hittas på – saknas data visas tomt läge. */
'use strict';
const MC_URLS = ['https://raw.githubusercontent.com/Hevjaza/lejon-krypto/memecoin-data/memecoin.json'];
const M = { d: null, at: 0, tryAt: 0, bot: 'alla', dayBot: 'alla', more: 30, err: false, loading: false };
const MC_COL = { a3: '#ffc400', blixt: '#22d3ee', sniper: '#ff6b5b', a1: '#8b96aa' };
(function () { try { if (location.hash === '#memecoin') { S.view = 'memecoin'; } } catch (e) { /* ignorera */ } })();
try { if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) document.body.classList.add('mc-slow'); } catch (e) { /* ignorera */ }
function mSlow() { return document.body.classList.contains('mc-slow'); }
function mMotionOn() { return document.visibilityState === 'visible' && S.view === 'memecoin'; }


async function loadMemecoin(force) {
  if (M.loading) return; M.loading = true; M.tryAt = Date.now();
  try {
    for (const u of MC_URLS) {
      try {
        const r = await fetch(u + '?t=' + Math.floor(Date.now() / (force ? 1000 : 60000)), { cache: 'no-store' });
        if (!r.ok) continue;
        const j = await r.json();
        if (j && j.app === 'Lejon Krypto Memecoin' && Array.isArray(j.bots)) { M.d = j; M.at = Date.now(); M.err = false; break; }
      } catch (e) { M.err = true; }
    }
  } finally { M.loading = false; }
  if (S.data && S.view === 'memecoin') { if (document.querySelector('#mc-swarm-svg')) mSoftRender(); else render(true); }
}

/* ---------- små hjälpare ---------- */
const mSol = (v, d) => v == null ? '–' : nf(v, d == null ? 3 : d) + ' SOL';
const mSgn = (v, d) => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), d == null ? 3 : d);
const mCls = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
const mPct = v => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), 1) + ' %';
function mTime(isoStr) {
  if (!isoStr) return '–';
  const d = new Date(isoStr); if (isNaN(d)) return '–';
  const p = { timeZone: 'Europe/Stockholm' };
  const t = d.toLocaleTimeString('sv-SE', { ...p, hour: '2-digit', minute: '2-digit' });
  const day = d.toLocaleDateString('sv-SE', { ...p, day: 'numeric', month: 'short' });
  const today = new Date().toLocaleDateString('sv-SE', { ...p, day: 'numeric', month: 'short' });
  return day === today ? 'idag ' + t : day + ' ' + t;
}
function mAgeTxt(h) {
  if (h == null) return '';
  const m = Math.round(h * 60);
  return m < 60 ? m + ' min' : nf(h, 1) + ' h';
}
const mBot = id => (M.d.bots || []).find(b => b.id === id) || { name: id, emoji: '🪙' };
const mSkan = p => (p.mint ? `<a class="skmini" href="#skanna/${esc(p.mint)}" aria-label="Skanna ${esc(mName(p))}">🔍 Skanna</a>` : '');
const mName = p => p.symbol || (p.mint ? p.mint.slice(0, 4) + '…' + p.mint.slice(-4) : '?');

/* ---------- SVG-grafer (egna, inga bibliotek) ---------- */
function lineChart(id, series, opt) {
  /* series: [{name,color,pts:[[t,v]...]}] */
  opt = opt || {};
  const W = 340, H = opt.h || 170, L = 40, R = 8, T = 10, B = 22;
  const all = series.flatMap(s => s.pts).filter(p => p && isFinite(p[1]));
  if (all.length < 2) return '<div class="empty" style="padding:18px 6px">Kurvan fylls på när boten har gjort några affärer och uppdateringar.</div>';
  let t0 = Math.min(...all.map(p => p[0])), t1 = Math.max(...all.map(p => p[0]));
  if (t1 === t0) t1 = t0 + 1;
  let lo = Math.min(...all.map(p => p[1])), hi = Math.max(...all.map(p => p[1]));
  if (opt.ref != null) { lo = Math.min(lo, opt.ref); hi = Math.max(hi, opt.ref); }
  const pad = (hi - lo) * 0.12 || Math.max(Math.abs(hi) * 0.01, 0.005); lo -= pad; hi += pad;
  const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const fmt = opt.fmt || (v => nf(v, 3));
  const grid = [0, 1, 2, 3].map(i => { const v = lo + (hi - lo) * i / 3; return `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#263042" stroke-width="1"/><text x="${L - 5}" y="${Y(v) + 3.5}" text-anchor="end" fill="#8b96aa" font-size="9.5">${fmt(v)}</text>`; }).join('');
  const tl = [0, 0.5, 1].map(f => { const t = t0 + (t1 - t0) * f; const lab = new Date(t * 1000).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', ...((t1 - t0) > 86400 * 1.5 ? { day: 'numeric', month: 'short' } : { hour: '2-digit', minute: '2-digit' }) }); return `<text x="${X(t)}" y="${H - 6}" text-anchor="${f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}" fill="#8b96aa" font-size="9.5">${lab}</text>`; }).join('');
  const ref = opt.ref != null ? `<line x1="${L}" x2="${W - R}" y1="${Y(opt.ref)}" y2="${Y(opt.ref)}" stroke="#8b96aa" stroke-dasharray="3 3" stroke-width="1"/>` : '';
  const lines = series.map((s, i) => {
    if (s.pts.length < 1) return '';
    const pts = s.pts.slice().sort((a, b) => a[0] - b[0]);
    const d = pts.map((p, k) => (k ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ');
    const last = pts[pts.length - 1];
    const area = series.length === 1 ? `<path d="${d} L${X(last[0]).toFixed(1)} ${H - B} L${X(pts[0][0]).toFixed(1)} ${H - B} Z" fill="${s.color}" opacity=".13"/>` : '';
    return `${area}<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="3.4" fill="${s.color}"/>`;
  }).join('');
  const legend = series.length > 1 ? `<div class="mleg">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  return `<div class="mchart" id="${id}" data-chart='${esc(JSON.stringify({ L, R, W, t0, t1, lo, hi, H, T, B, s: series.map(s => ({ n: s.name, c: s.color, p: s.pts })), f: opt.fk || 'sol' }))}'><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(opt.label || 'Graf')}">${grid}${ref}${tl}${lines}<line class="mcur" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="#eef1f6" stroke-opacity=".5" visibility="hidden"/></svg><div class="mtip" hidden></div></div>${legend}`;
}

function barChart(rows) {
  /* rows: [{name,color,v}] – vinst/förlust i SOL, noll i mitten */
  const mx = Math.max(0.001, ...rows.map(r => Math.abs(r.v)));
  return `<div class="mbars">${rows.map(r => {
    const w = Math.max(2, Math.abs(r.v) / mx * 46);
    return `<div class="mbr"><div class="mbn">${esc(r.name)}</div><div class="mbt"><div class="mbz"></div><div class="mbb ${r.v >= 0 ? 'p' : 'n'}" style="width:${w}%;${r.v >= 0 ? 'left:50%' : 'right:50%'}"></div></div><div class="mbv ${mCls(r.v)}">${mSgn(r.v)}</div></div>`;
  }).join('')}</div>`;
}


function mDayName(day) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  if (day === today) return 'idag';
  const [y, m, d] = (day || '').split('-');
  const mon = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  return (parseInt(d, 10) || day) + ' ' + (mon[parseInt(m, 10) - 1] || '');
}

function dayBarChart(rows) {
  /* rows: [{day, pnl_sol, realised_sol, unrealised_sol, closed, open}] – en stapel per dag, nollinje, grön/röd */
  if (!rows || !rows.length) return '<div class="empty" style="padding:18px 6px">Inga dagar med vinst eller förlust än. Staplarna kommer när en bot har gjort affärer.</div>';
  const W = 340, H = 200, L = 42, R = 10, T = 14, B = 32;
  const mx = Math.max(0.001, ...rows.map(r => Math.abs(r.pnl_sol || 0)));
  const lo = -mx * 1.2, hi = mx * 1.2;
  const Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const y0 = Y(0);
  const plotW = W - L - R;
  const n = rows.length;
  const slot = plotW / n;
  const bw = Math.min(28, Math.max(10, slot * 0.62));
  const ticks = [hi * 0.7, 0, lo * 0.7];
  const grid = ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v === 0 ? '#8b96aa' : '#263042'}" stroke-width="${v === 0 ? 1.2 : 1}" ${v === 0 ? '' : 'stroke-dasharray="3 3"'}/>` +
    `<text x="${L - 5}" y="${Y(v) + 3.5}" text-anchor="end" fill="#8b96aa" font-size="9.5">${v === 0 ? '0' : (v > 0 ? '+' : '−') + nf(Math.abs(v), 3)}</text>`).join('');
  const bars = rows.map((r, i) => {
    const cx = L + slot * (i + 0.5);
    const x = cx - bw / 2;
    const v = r.pnl_sol || 0;
    const y = v >= 0 ? Y(v) : y0;
    const h = Math.max(v === 0 ? 0 : 3, Math.abs(Y(v) - y0));
    const fill = v > 0 ? '#3ccf8e' : v < 0 ? '#ff6b5b' : '#8b96aa';
    const lab = mDayName(r.day);
    const show = n <= 8 || i === 0 || i === n - 1 || i === Math.floor((n - 1) / 2) || n <= 14;
    return `<rect class="mdbar" data-i="${i}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}"/>` +
      (show ? `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#8b96aa" font-size="9.5">${esc(lab)}</text>` : '');
  }).join('');
  const data = { W, L, R, rows };
  return `<div class="mdaychart" data-chart='${esc(JSON.stringify(data))}'><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Vinst och förlust per dag">${grid}${bars}</svg><div class="mtip" hidden></div></div>`;
}

function tradePctBar(pct) {
  if (pct == null || !isFinite(pct)) return '';
  const cap = 50;
  const w = Math.min(50, Math.max(2, Math.abs(pct) / cap * 50));
  return `<div class="mtr" aria-hidden="true"><div class="mtrz"></div><div class="mtrb ${pct >= 0 ? 'p' : 'n'}" style="width:${w}%;${pct >= 0 ? 'left:50%' : 'right:50%'}"></div></div>`;
}

function spark(pts, w, h) {
  if (!pts || pts.length < 2) return '';
  w = w || 70; h = h || 26;
  const vs = pts.map(p => p[1]).concat([1]); const lo = Math.min(...vs), hi = Math.max(...vs);
  const t0 = pts[0][0], t1 = pts[pts.length - 1][0] || t0 + 1; const dt = (t1 - t0) || 1; const dv = (hi - lo) || 1;
  const X = t => 2 + (t - t0) / dt * (w - 4), Y = v => 2 + (1 - (v - lo) / dv) * (h - 4);
  const up = pts[pts.length - 1][1] >= 1;
  return `<svg class="spk" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><line x1="2" x2="${w - 2}" y1="${Y(1)}" y2="${Y(1)}" stroke="#263042" stroke-dasharray="2 2"/><path d="${pts.map((p, k) => (k ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="${up ? '#3ccf8e' : '#ff6b5b'}" stroke-width="1.7" stroke-linejoin="round"/></svg>`;
}

/* ---------- vyer ---------- */
function mBotCard(b) {
  const col = MC_COL[b.id] || '#ffc400';
  if (b.status !== 'aktiv') return `<div class="card mbot nframed nreveal" style="border-top:3px solid ${col}"><div class="row"><h3>${b.emoji} ${esc(b.name)}</h3><span class="chip">startar snart</span></div><p class="muted small" style="margin:8px 0 0">${esc(b.desc || '')} Boken finns inte än – den dyker upp här så fort den börjar handla.</p></div>`;
  const hb = !b.heartbeat_utc || (Date.now() - new Date(b.heartbeat_utc) < 300000) ? '<span class="chip r-stor">● igång</span>' : '<span class="chip r-tidig">● pausad?</span>';
  return `<div class="card mbot nframed nreveal" style="border-color:rgba(255,106,26,.45)">
    <div class="row"><h3><i class="nled nled-${( !b.heartbeat_utc || (Date.now() - new Date(b.heartbeat_utc) < 300000) || (b.open||0)>0 ) ? 'on' : 'idle'}"></i> ${esc(b.name)}</h3>${hb}</div>
    <div class="msaldo"><small>Saldo (låtsas)</small><b><span data-nv="eq-${b.id}" data-fmt="sol3">${nf(b.equity_sol, 3)}</span> <em>SOL</em></b></div>
    <div class="mpnl ${mCls(b.pnl_sol)}">${mSgn(b.pnl_sol)} SOL <span>(${mPct(b.pnl_pct)})</span> <small class="muted">sedan start ${nf(b.start_sol, 0)} SOL</small></div>
    <div class="stats m4"><div class="st"><small>Affärer</small><b>${b.closed} <span class="muted small">av ${b.buys ?? '–'}</span></b></div><div class="st"><small>Vinstprocent</small><b>${b.win_rate == null ? '–' : nf(b.win_rate, 0) + ' %'}</b></div><div class="st"><small>Öppna</small><b>${b.open}/${b.max_open ?? '–'}</b></div></div>
    <p class="muted small" style="margin:8px 0 0">Orealiserat: <span class="${mCls(b.unrealised_sol)}">${mSgn(b.unrealised_sol)} SOL</span> · Stängt: <span class="${mCls(b.realised_sol)}">${mSgn(b.realised_sol)} SOL</span></p>
  </div>`;
}

function mPosCard(p) {
  const d = M.d; const s = (d.series || {})[p.ticket];
  const b = mBot(p.bot);
  if (p.status === 'OPEN') {
    return `<div class="card mpos nframed nreveal" data-mpos="${esc(p.ticket)}">
      <div class="row"><div class="mtitle"><b>${esc(mName(p))}</b> <span class="chip" style="color:${MC_COL[p.bot]}">${b.emoji} ${esc(b.name)}</span> ${mSkan(p)}</div><div class="mright ${mCls(p.pnl_sol)}"><b>${mPct(p.pnl_pct)}</b><small>${mSgn(p.pnl_sol, 4)} SOL</small></div></div>
      <div class="row" style="margin-top:6px"><div class="muted small">Köpt ${mTime(p.entry_utc)}${p.age_h != null ? ' (' + mAgeTxt(p.age_h) + ' sedan)' : ''}<br>Insats ${nf(p.cost_sol, 3)} SOL · värde ${p.value_sol == null ? '–' : nf(p.value_sol, 3) + ' SOL'}</div>${orangeBars(s && s.map(x => [x[0], x[1]]))}</div>
      <div class="chips" style="margin-top:8px"><span class="chip">🛑 ${esc(p.stop_sv || '–')}</span><span class="chip">🎯 ${esc(p.target_sv || '–')}</span>${p.partials && p.partials.length ? '<span class="chip r-stor">delvinst tagen</span>' : ''}</div>
    </div>`;
  }
  return `<div class="card mpos nframed nreveal" data-mpos="${esc(p.ticket)}">
    <div class="row"><div class="mtitle"><b>${esc(mName(p))}</b> <span class="chip" style="color:${MC_COL[p.bot]}">${b.emoji} ${esc(b.name)}</span> ${mSkan(p)}</div><div class="mright ${mCls(p.pnl_sol)}"><b>${mPct(p.pnl_pct)}</b><small>${mSgn(p.pnl_sol, 4)} SOL</small></div></div>
    ${tradePctBar(p.pnl_pct)}
    <div class="muted small" style="margin-top:6px">${p.pnl_sol > 0 ? '✅ Vinst' : p.pnl_sol < 0 ? '❌ Förlust' : '➖ Plus minus noll'} · ${esc(p.exit_reason || 'Stängd')}<br>Köpt ${mTime(p.entry_utc)} · såld ${mTime(p.exit_utc)}</div>
  </div>`;
}

/* ---------- Wallet (bara gränssnitt, inget är kopplat) ---------- */
function mPhantom() { try { const w = G.wallet; return (typeof B58 !== 'undefined' && B58.test(w)) ? w : ''; } catch (e) { return ''; } }
function mWalletCard(totalEq) {
  const w = mPhantom();
  const addr = w ? `<code class="maddr">${esc(w)}</code>` : '<code class="maddr">FGah…QqaQ</code> <span class="muted small">(hela adressen visas om du sparat din Phantom-adress i fliken Gratis)</span>';
  return `<div class="card mwallet nframed nreveal">
    <div class="row"><h3>👛 Wallet</h3><span class="chip c-gold">🔒 Inte aktiv</span></div>
    <div class="msaldo"><small>Saldo (låtsas)</small><b>${totalEq == null ? '–' : nf(totalEq, 3)} <em>SOL</em></b></div>
    <p class="muted small" style="margin:0 0 4px">Summan av alla botarnas låtsaspengar (varje bot startade med 3 SOL). Inga riktiga pengar finns här.</p>
    <div class="mwbtn"><button class="bigbtn ghost" disabled aria-disabled="true">⬇️ Sätt in<small>Aktiveras vid live</small></button><button class="bigbtn ghost" disabled aria-disabled="true">⬆️ Ta ut<small>Aktiveras vid live</small></button></div>
    <div class="mdep"><div class="mqr" aria-hidden="true"><svg viewBox="0 0 40 40" width="64" height="64"><rect x="3" y="3" width="12" height="12" rx="2" fill="none" stroke="#8b96aa" stroke-width="2"/><rect x="25" y="3" width="12" height="12" rx="2" fill="none" stroke="#8b96aa" stroke-width="2"/><rect x="3" y="25" width="12" height="12" rx="2" fill="none" stroke="#8b96aa" stroke-width="2"/><rect x="7" y="7" width="4" height="4" fill="#8b96aa"/><rect x="29" y="7" width="4" height="4" fill="#8b96aa"/><rect x="7" y="29" width="4" height="4" fill="#8b96aa"/><rect x="21" y="21" width="4" height="4" fill="#8b96aa"/><rect x="29" y="25" width="4" height="4" fill="#8b96aa"/><rect x="33" y="33" width="4" height="4" fill="#8b96aa"/><rect x="21" y="33" width="4" height="4" fill="#8b96aa"/></svg></div>
      <div><div class="sec" style="margin:0 0 4px">Insättningsadress</div><div class="muted small">Ingen riktig adress finns än – ingen wallet är skapad. Adress och QR-kod visas här först när live-boten är godkänd.</div></div></div>
    <div class="info" style="margin:12px 0 0">🔐 <b>Ta ut</b> skickar <b>bara</b> till din egen Phantom-adress ${addr}. Aldrig till någon annan adress.</div>
    <div class="sec">Insättningar / uttag</div>
    <div class="empty" style="padding:14px 6px">Inga insättningar eller uttag än.</div>
  </div>`;
}


const MC_SHORT = { a3: 'A-3', blixt: 'BLIXT', sniper: 'SNIPER', b: 'SKUGGA B', c: 'SKUGGA C', d: 'SKUGGA D', trader: 'TRADER', scalper: 'SCALPER', a1: 'A-1' };
function mStoToday() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }); }
function mBotTodayPnl(d, id) {
  const row = ((d.daily || {})[id] || []).find(r => r.day === mStoToday());
  return row && row.pnl_sol != null ? row.pnl_sol : null;
}
function mClock(isoStr) {
  if (!isoStr) return '--:--';
  const d = new Date(isoStr); if (isNaN(d)) return '--:--';
  return d.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
}
function orangeBars(pts, w, h) {
  if (!pts || pts.length < 2) return '';
  w = w || 72; h = h || 22;
  const n = Math.min(pts.length, 14);
  const sample = [];
  for (let i = 0; i < n; i++) sample.push(pts[Math.round(i * (pts.length - 1) / (n - 1))][1]);
  const lo = Math.min(...sample), hi = Math.max(...sample);
  const dv = (hi - lo) || 1e-6;
  const gap = 1.4, bw = Math.max(2, (w - gap * (n + 1)) / n);
  const bars = sample.map((v, i) => {
    const bh = Math.max(2, (v - lo) / dv * (h - 3));
    const x = gap + i * (bw + gap);
    return `<rect x="${x.toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="0.6" fill="#ff6a1a"/>`;
  }).join('');
  return `<svg class="spk nspk" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${bars}</svg>`;
}
function mSegBar(open, max) {
  max = Math.max(0, parseInt(max, 10) || 0);
  open = Math.max(0, parseInt(open, 10) || 0);
  if (!max) return '<span class="muted small">–</span>';
  const cells = Array.from({ length: max }, (_, i) => `<i class="${i < open ? 'on' : ''}" style="--d:${(i * 0.045).toFixed(2)}s"></i>`).join('');
  return `<div class="nseg" aria-label="${open} av ${max}">${cells}</div>`;
}
function mPanel(title, body, extra) {
  return `<section class="npanel nframed nreveal${extra ? ' ' + extra : ''}"><span class="nbr tl"></span><span class="nbr tr"></span><span class="nbr bl"></span><span class="nbr br"></span><header class="nhead">${title}</header><div class="nbody">${body}</div></section>`;
}
function mParticles(pid, kind) {
  const n = kind === 'hot' ? 5 : kind === 'mt5' ? 2 : 3;
  const base = kind === 'hot' ? 1.9 : kind === 'mt5' ? 10 : 5.4;
  const slow = mSlow() ? 1.85 : 1;
  const r = kind === 'mt5' ? 1.5 : kind === 'hot' ? 2.3 : 2;
  const glow = kind === 'mt5' ? 3.2 : 4.4;
  const op = kind === 'mt5' ? 0.4 : 0.95;
  const gop = kind === 'mt5' ? 0.18 : 0.4;
  let out = '';
  for (let i = 0; i < n; i++) {
    const dur = ((base + i * 0.55) * slow).toFixed(2);
    const begin = ((-i * (parseFloat(dur) / n))).toFixed(2);
    out += `<g class="nbit" opacity="${op}">
      <circle r="${glow}" fill="#ff6a1a" fill-opacity="${gop}"/>
      <circle r="${r}" fill="#ffe0a0"/>
      <animateMotion dur="${dur}s" repeatCount="indefinite" begin="${begin}s" rotate="0"><mpath href="#${pid}" xlink:href="#${pid}"/></animateMotion>
    </g>`;
  }
  return out;
}
function mHot(d, b, id) {
  if (!b || b.status === 'mt5' || b.cluster === 'mt5') return false;
  if ((b.open || 0) > 0) return true;
  const row = ((d.daily || {})[id] || []).find(r => r.day === mStoToday());
  return !!(row && (row.closed || row.open || (row.pnl_sol && row.pnl_sol !== 0)));
}

function mFresh(d, id, min) {
  min = min == null ? 20 : min;
  const cut = Date.now() - min * 60000;
  return ((d && d.positions) || []).some(p => p.bot === id && !p.archived && (
    (p.entry_utc && +new Date(p.entry_utc) > cut) || (p.exit_utc && +new Date(p.exit_utc) > cut)
  ));
}
function mLedKind(d, b, id) {
  if (!b || b.status === 'mt5' || b.cluster === 'mt5') return 'off';
  if ((b.open || 0) > 0 || mHot(d, b, id) || mFresh(d, id, 60)) return 'on';
  if (b.heartbeat_utc && Date.now() - new Date(b.heartbeat_utc) < 300000) return 'on';
  return 'idle';
}
function mMiniSpark(d, id, w, h) {
  const pts = ((d && d.equity) || {})[id];
  if (!pts || pts.length < 2) return '';
  w = w || 70; h = h || 12;
  const vs = pts.map(p => p[1]); const lo = Math.min(...vs), hi = Math.max(...vs); const dv = (hi - lo) || 1e-6;
  const t0 = pts[0][0], t1 = pts[pts.length - 1][0] || t0 + 1, dt = (t1 - t0) || 1;
  const up = vs[vs.length - 1] >= vs[0];
  const dth = pts.map((p, i) => (i ? 'L' : 'M') + (1 + (p[0] - t0) / dt * (w - 2)).toFixed(1) + ' ' + (h - 1 - (p[1] - lo) / dv * (h - 2)).toFixed(1)).join(' ');
  return `<path d="${dth}" fill="none" stroke="${up ? '#3ccf8e' : '#ff6b5b'}" stroke-width="1.1" stroke-linejoin="round"/>`;
}
function mStrip(d, bots) {
  const vis = bots.filter(b => !b.archived);
  const starts = vis.filter(b => b.cluster !== 'mt5' && b.since_utc).map(b => +new Date(b.since_utc)).filter(n => isFinite(n));
  if (starts.length) M.runFrom = Math.min(...starts);
  return `<div class="nstrip"><div class="nstrip-l"><span class="nstrip-k">LEJON SWARM</span><span class="ndot">·</span><span>${vis.length} BOTAR</span><span class="ndot">·</span><span class="nstrip-paper">PAPER</span></div><div class="nstrip-r"><time id="mc-clock" class="nclock">--:--:--</time><span class="nrun">RUN <span id="mc-run">--:--:--</span></span></div></div>`;
}
function mTickClock() {
  const clk = document.getElementById('mc-clock'), run = document.getElementById('mc-run');
  if (!clk && !run) return;
  if (clk) clk.textContent = new Date().toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (run && M.runFrom) {
    let s = Math.max(0, Math.floor((Date.now() - M.runFrom) / 1000));
    const days = Math.floor(s / 86400); s %= 86400;
    const h = String(Math.floor(s / 3600)).padStart(2, '0'); s %= 3600;
    const m = String(Math.floor(s / 60)).padStart(2, '0'); const sec = String(s % 60).padStart(2, '0');
    run.textContent = (days ? days + 'd ' : '') + h + ':' + m + ':' + sec;
  }
}

function mSwarm(d, bots) {
  const W = 340, H = 536;
  const cx = 170, cy = 220;
  const nodes = [
    { id: 'a3', x: 170, y: 102, label: 'A-3', cluster: 'memecoin' },
    { id: 'b', x: 62, y: 140, label: 'SKUGGA B', cluster: 'memecoin' },
    { id: 'c', x: 278, y: 140, label: 'SKUGGA C', cluster: 'memecoin' },
    { id: 'blixt', x: 42, y: 228, label: 'BLIXT', cluster: 'memecoin' },
    { id: 'sniper', x: 298, y: 228, label: 'SNIPER', cluster: 'memecoin' },
    { id: 'd', x: 170, y: 338, label: 'SKUGGA D', cluster: 'memecoin' },
    { id: 'trader', x: 78, y: 470, label: 'TRADER', cluster: 'mt5' },
    { id: 'scalper', x: 262, y: 470, label: 'SCALPER', cluster: 'mt5' }
  ];
  const q = (x, y) => {
    const mx = (cx + x) / 2, my = (cy + y) / 2;
    const dx = x - cx, dy = y - cy;
    const px = -dy * 0.16, py = dx * 0.16;
    return `M${cx} ${cy} Q${(mx + px).toFixed(1)} ${(my + py).toFixed(1)} ${x} ${y}`;
  };
  const lines = nodes.map(n => {
    const dth = q(n.x, n.y);
    const pid = 'np-' + n.id;
    const b = bots.find(x => x.id === n.id) || {};
    const muted = n.cluster === 'mt5';
    const kind = muted ? 'mt5' : (mHot(d, b, n.id) ? 'hot' : 'idle');
    const fresh = !muted && mFresh(d, n.id, 20);
    return `<path d="${dth}" fill="none" stroke="#ff6a1a" stroke-width="4" stroke-opacity="${muted ? '.10' : '.18'}"/><path id="${pid}" d="${dth}" fill="none" stroke="${fresh ? '#ffe0a0' : '#ff8c3a'}" stroke-width="${fresh ? '1.8' : '1.3'}" stroke-opacity="${muted ? '.55' : '1'}"${muted ? ' stroke-dasharray="3 3"' : ''}${fresh ? ' class="nline-fresh"' : ''}/>${mParticles(pid, kind)}`;
  }).join('');
  const FF = 'IBM Plex Mono,ui-monospace,Menlo,monospace';
  const anchors = { a3: 'up', b: 'down', c: 'down', blixt: 'down', sniper: 'down', d: 'up', trader: 'up', scalper: 'up' };
  const nodeSvg = nodes.map((n, i) => {
    const b = bots.find(x => x.id === n.id) || {};
    const today = mBotTodayPnl(d, n.id);
    const tot = b.pnl_sol;
    const open = b.open;
    const delay = `style="animation-delay:${(-i * 0.35).toFixed(2)}s"`;
    const mt5 = b.status === 'mt5' || b.cluster === 'mt5';
    const led = mLedKind(d, b, n.id);
    const ledC = led === 'on' ? '#3ccf8e' : led === 'idle' ? '#ff8c3a' : '#6b5e54';
    const cw = 88, ch = mt5 ? 40 : 66;
    const anc = anchors[n.id] || 'down';
    const ox = -cw / 2, oy = anc === 'up' ? -(ch + 11) : 13;
    const tFill = today > 0 ? '#3ccf8e' : today < 0 ? '#ff6b5b' : '#8b96aa';
    const totFill = tot > 0 ? '#3ccf8e' : tot < 0 ? '#ff6b5b' : '#8b96aa';
    const spark = mt5 ? '' : mMiniSpark(d, n.id, cw - 12, 10);
    const body = mt5
      ? `<text x="6" y="24" fill="#9a7b60" font-size="6.7" font-family="${FF}">MT5 – körs på datorn,</text><text x="6" y="33" fill="#9a7b60" font-size="6.7" font-family="${FF}">ingen data här</text>`
      : `<text x="6" y="23" fill="#e8dcc8" font-size="7" font-family="${FF}"><tspan class="nopen">${open == null ? '–' : open}</tspan> öppna</text>
      <text x="6" y="32" fill="${tFill}" font-size="7" font-family="${FF}">idag <tspan class="ntoday">${today == null ? '–' : mSgn(today)}</tspan></text>
      <text x="6" y="41" fill="${totFill}" font-size="7" font-family="${FF}">tot <tspan class="ntot">${tot == null ? '–' : mSgn(tot)}</tspan></text>
      ${spark ? `<g transform="translate(6,46)">${spark}</g>` : ''}`;
    return `<g class="nnode" data-nid="${n.id}" transform="translate(${n.x},${n.y})">
      <circle class="nring" r="10" fill="none" stroke="#ff6a1a" stroke-width="1" stroke-opacity=".45" ${delay}/>
      <circle r="6.5" fill="#1a0c04" stroke="#ff6a1a" stroke-width="1.3"/>
      <circle class="ndot" r="2.3" fill="#ff8c3a" ${delay}/>
      <g class="ncard" transform="translate(${ox},${oy})">
        <rect x="0" y="0" width="${cw}" height="${ch}" rx="3" fill="#120c08" fill-opacity=".94" stroke="#ff6a1a" stroke-opacity=".55" stroke-width="1"/>
        <rect x="0" y="0" width="${cw}" height="13" rx="3" fill="#2a1508"/>
        <rect x="0" y="10" width="${cw}" height="3" fill="#2a1508"/>
        <circle class="nled" cx="8" cy="6.5" r="2.2" fill="${ledC}"><animate attributeName="opacity" values=".55;1;.55" dur="${led === 'on' ? '1.6s' : '3.2s'}" repeatCount="indefinite"/></circle>
        <text x="15" y="9.5" fill="#ff8c3a" font-size="7.2" font-weight="600" font-family="${FF}" letter-spacing="0.7">${n.label}</text>
        ${body}
      </g>
    </g>`;
  }).join('');
  return `<div class="nswarm">${mPanel('SWARM', `
    <svg id="mc-swarm-svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Botnätverk" xmlns:xlink="http://www.w3.org/1999/xlink">
      <text x="170" y="14" text-anchor="middle" fill="#ff8c3a" font-size="9.5" font-family="IBM Plex Mono,ui-monospace,Menlo,monospace" letter-spacing="2.4">MEMECOIN</text>
      <line x1="36" x2="304" y1="388" y2="388" stroke="#ff6a1a" stroke-opacity=".3" stroke-width="1"/>
      <text x="170" y="404" text-anchor="middle" fill="#ff8c3a" font-size="9.5" font-family="IBM Plex Mono,ui-monospace,Menlo,monospace" letter-spacing="2.4">MT5</text>
      ${lines}
      <g class="norbits" transform="translate(${cx},${cy})">
        <g><circle r="32" fill="none" stroke="#ff6a1a" stroke-width="0.7" stroke-dasharray="3 5" stroke-opacity=".5"/><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="${((mSlow()?50:28)).toFixed(0)}s" repeatCount="indefinite"/></g>
        <g><circle r="41" fill="none" stroke="#ff8c3a" stroke-width="0.6" stroke-dasharray="2 7" stroke-opacity=".4"/><animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="${((mSlow()?70:41)).toFixed(0)}s" repeatCount="indefinite"/></g>
        <g><circle r="50" fill="none" stroke="#ff6a1a" stroke-width="0.5" stroke-dasharray="1 9" stroke-opacity=".32"/><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="${((mSlow()?90:56)).toFixed(0)}s" repeatCount="indefinite"/></g>
      </g>
      <g class="ncore">
        <circle cx="${cx}" cy="${cy}" r="30" fill="#ff6a1a" fill-opacity=".07"/>
        <circle cx="${cx}" cy="${cy}" r="22" fill="#1a0c04" stroke="#ff6a1a" stroke-width="1.8"/>
        <circle cx="${cx}" cy="${cy}" r="15" fill="#ff6a1a" fill-opacity=".22"/>
        <text x="${cx}" y="${cy + 3.8}" text-anchor="middle" fill="#ffb066" font-size="10" font-weight="700" font-family="IBM Plex Mono,ui-monospace,Menlo,monospace" letter-spacing="1.3">LEJON</text>
      </g>
      ${nodeSvg}
    </svg>`)}</div>`;
}
function mLog(d) {
  const ev = [];
  for (const p of (d.positions || [])) {
    if (p.archived || p.bot === 'a1') continue;
    const bot = MC_SHORT[p.bot] || p.bot;
    const sym = mName(p);
    if (p.entry_utc) ev.push({ t: p.entry_utc, plain: `${mClock(p.entry_utc)} ${bot} KÖP ${sym}`, html: `<span class="nt">${mClock(p.entry_utc)}</span> <span class="nb">${esc(bot)}</span> <span class="nk">KÖP</span> ${esc(sym)}` });
    if (p.status === 'CLOSED' && p.exit_utc) ev.push({ t: p.exit_utc, plain: `${mClock(p.exit_utc)} ${bot} SÄLJ ${sym} ${mPct(p.pnl_pct)}`, html: `<span class="nt">${mClock(p.exit_utc)}</span> <span class="nb">${esc(bot)}</span> <span class="ns">SÄLJ</span> ${esc(sym)} <span class="${mCls(p.pnl_sol)}">${mPct(p.pnl_pct)}</span>` });
  }
  ev.sort((a, b) => (b.t || '').localeCompare(a.t || ''));
  const lines = ev.slice(0, 10);
  const body = lines.length ? `<div class="nlog">${lines.map(x => `<div class="nlogline" data-plain="${esc(x.plain)}" data-html="${esc(x.html)}"><span class="nlogtxt"></span><span class="ncur" hidden>█</span></div>`).join('')}</div>` : '<div class="empty">Inga köp eller sälj i boken än.</div>';
  return mPanel('LOGG', body);
}
function mDispatch(bots) {
  const rows = bots.filter(b => !b.archived).map(b => {
    const lab = esc(MC_SHORT[b.id] || b.name);
    if (b.cluster === 'mt5' || b.status === 'mt5') {
      return `<div class="ndrow ndmt5"><div class="ndlab">${lab}</div><div class="ndstatus">${esc(b.status_sv || 'MT5 – körs på datorn, ingen data här')}</div></div>`;
    }
    const max = b.max_open, open = b.open || 0;
    const bar = max ? mSegBar(open, max) : '<div class="muted small">ingen max i boken</div>';
    return `<div class="ndrow"><div class="ndlab">${lab}</div>${bar}<div class="ndn">${max ? open + '/' + max : open + ' öppna'}</div></div>`;
  }).join('');
  return mPanel('DISPATCH', rows ? `<div class="ndisp">${rows}</div>` : '<div class="empty">Inga botar igång än.</div>');
}
function mOutput(bots) {
  const live = bots.filter(b => !b.archived && b.cluster !== 'mt5' && b.status !== 'mt5');
  const open = live.reduce((a, b) => a + (b.open || 0), 0);
  const max = live.reduce((a, b) => a + (parseInt(b.max_open, 10) || 0), 0);
  return mPanel('OUTPUT', `<div class="nout"><div class="noutv"><span data-nv="out-open" data-fmt="int">${open}</span> / <span data-nv="out-max" data-fmt="int">${max || 0}</span></div><div class="noutm">öppna positioner / max totalt</div></div>`);
}

function mTodayStats(d) {
  const tz = { timeZone: 'Europe/Stockholm' };
  const today = new Date().toLocaleDateString('sv-SE', tz);
  const dayOf = iso => { if (!iso) return ''; const x = new Date(iso); return isNaN(x) ? '' : x.toLocaleDateString('sv-SE', tz); };
  const pos = d.positions || [];
  const buys = pos.filter(p => dayOf(p.entry_utc) === today).length;
  const closed = pos.filter(p => p.status === 'CLOSED' && dayOf(p.exit_utc) === today);
  const row = ((d.daily || {}).alla || []).find(r => r.day === today);
  let pnl = null;
  if (row && row.pnl_sol != null) pnl = row.pnl_sol;
  else if (buys || closed.length) {
    const real = closed.reduce((a, p) => a + (p.pnl_sol || 0), 0);
    const unreal = pos.filter(p => p.status === 'OPEN').reduce((a, p) => a + (p.pnl_sol || 0), 0);
    pnl = real + unreal;
  }
  return { today, buys, closed: closed.length, pnl };
}
function mTodayCard(d) {
  const s = mTodayStats(d);
  const val = s.pnl == null ? '–' : mSgn(s.pnl) + ' SOL';
  const cls = s.pnl == null ? '' : mCls(s.pnl);
  return mPanel('SÅ GICK DET IDAG', `<div class="mtodaycard"><div class="mtodayv ${cls}" data-nv="today" data-fmt="sol">${val}</div>
  <div class="mtodaym">${s.buys} köp · ${s.closed} avslutade</div></div>`);
}

function vMemecoin() {
  if (!M.d) {
    if (!M.loading && Date.now() - M.tryAt > 15000) loadMemecoin();
    return `<div class="neon">${mStrip({ bots: [] }, [])}<h2>Memecoin</h2><div class="empty">${M.err ? 'Kunde inte hämta just nu. Dra ner / tryck ↻ och försök igen.' : 'Hämtar botarnas affärer…'}</div></div>`;
  }
  const d = M.d; const bots = d.bots.filter(b => !b.archived); const paper = bots.filter(b => b.cluster !== 'mt5' && b.status !== 'mt5'); const arch = d.bots.filter(b => b.archived);
  const ageMin = (Date.now() - new Date(d.generated_utc)) / 60000;
  const stale = ageMin > 20;
  const live = paper.filter(b => b.status === 'aktiv');
  const totEqBots = live.filter(b => ['a3', 'blixt', 'sniper'].includes(b.id));
  const totEq = totEqBots.length ? totEqBots.reduce((a, b) => a + (b.equity_sol || 0), 0) : null;
  const pills = [['alla', 'Alla'], ...paper.map(b => [b.id, b.emoji + ' ' + b.name])];
  const sel = x => M.bot === 'alla' ? !x.archived : x.bot === M.bot;
  const open = d.positions.filter(p => p.status === 'OPEN' && sel(p));
  const closed = d.positions.filter(p => p.status === 'CLOSED' && !p.archived && sel(p)).sort((a, b) => (b.exit_utc || '').localeCompare(a.exit_utc || ''));
  const dayPills = [['alla', 'Alla'], ...paper.map(b => [b.id, b.emoji + ' ' + b.name])];
  const dayRows = ((d.daily || {})[M.dayBot]) || [];
  const sumPnl = live.reduce((a, b) => a + b.pnl_sol, 0);
  return `<div class="neon">
  ${mStrip(d, bots)}
  <div class="mbadge"><b>LÅTSASPENGAR (PAPER)</b><span>Botarna handlar på låtsas – inga riktiga pengar, ingen plånbok är inblandad.</span></div>
  <div class="muted small nupd">Uppdaterad ${esc(mTime(d.generated_utc))} (svensk tid)${stale ? ' <b class="dn">· data är ' + Math.round(ageMin) + ' min gammal – exporten kan ha stannat</b>' : ' · appen kollar varje minut'}</div>
  ${mTodayCard(d)}
  ${mOutput(bots)}
  ${mSwarm(d, bots)}
  ${mDispatch(bots)}
  ${mLog(d)}
  <div class="sec">Botarna just nu</div>
  ${paper.map(mBotCard).join('')}
  <div class="sec">Vinst och förlust per dag 📊</div>
  <div class="pills" id="mdaypills">${dayPills.map(([k, t]) => `<button data-db="${k}" class="${M.dayBot === k ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>
  <div class="card nframed nreveal">${dayBarChart(dayRows)}<p class="muted small" style="margin:6px 0 0">En stapel per dag (svensk tid). Grön = plus, röd = minus. Dagens stapel räknar in öppna affärer. Tryck på en stapel för att se värdet i SOL.</p></div>
  <div class="sec">Vinst / förlust per bot</div>
  <div class="card nframed nreveal">${live.length ? barChart(live.map(b => ({ name: b.emoji + ' ' + b.name, color: MC_COL[b.id], v: b.pnl_sol }))) : '<div class="empty">Inga botar igång än.</div>'}${live.length ? `<p class="muted small" style="margin:8px 0 0">Totalt: <b class="${mCls(sumPnl)}">${mSgn(sumPnl)} SOL</b> (öppna + stängda affärer)</p>` : ''}</div>
  ${mWalletCard(totEq)}
  <div class="sec">Visa</div>
  <div class="pills" id="mpills">${pills.map(([k, t]) => `<button data-mb="${k}" class="${M.bot === k ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>
  <div class="sec" style="margin-top:6px">Öppna positioner (${open.length})</div>
  ${open.length ? open.map(mPosCard).join('') : '<div class="empty">Inga öppna positioner just nu.</div>'}
  <div class="sec">Avslutade affärer (${closed.length})</div>
  ${closed.length ? closed.slice(0, M.more).map(mPosCard).join('') + (closed.length > M.more ? `<button class="bigbtn ghost" id="mMore">Visa fler (${closed.length - M.more} till)</button>` : '') : '<div class="empty">Inga avslutade affärer än. De dyker upp här när en bot sålt en coin.</div>'}
  <div class="sec">Så fungerar botarna</div>
  <div class="card nframed nreveal">${paper.map(b => `<details class="chkd"><summary>${b.emoji} <b>${esc(b.name)}</b> – ${esc(b.desc || '')}</summary><p class="muted small" style="margin:6px 0 4px">${esc(b.rules || 'Startar snart.')}</p></details>`).join('')}</div>
  ${arch.map(b => `<details class="card march"><summary><b>${b.emoji} ${esc(b.name)}</b> <span class="muted small">· arkiv: ${b.closed} affärer, ${mSgn(b.pnl_sol)} SOL</span></summary><p class="muted small" style="margin:8px 0">${esc(b.rules || '')}</p>${d.positions.filter(p => p.bot === b.id).map(mPosCard).join('')}</details>`).join('')}
  <div class="info" style="margin-top:12px">ℹ️ <b>Ärligt om siffrorna:</b> köpen är <b>simulerade</b> med riktiga kurser och inräknade avgifter, men utan att vi konkurrerar med andra botar, försenade transaktioner eller kursglidning. Riktiga pengar skulle gett något sämre resultat. Värdena på öppna positioner uppdateras bara när boten tar en ny mätning, så de kan släpa några minuter. Ingen finansiell rådgivning.</div></div>`;
}

/* ---------- detaljer (tryck på en coin) ---------- */
function mOpen(ticket) {
  const p = M.d.positions.find(x => x.ticket === ticket); if (!p) return;
  const b = mBot(p.bot); const s = (M.d.series || {})[p.ticket] || [];
  const pts = s.map(x => [x[0], (x[1] - 1) * 100]);
  const dex = 'https://dexscreener.com/solana/' + (p.pair || p.mint);
  const emb = (p.pair || p.mint) ? `https://dexscreener.com/solana/${encodeURIComponent(p.pair || p.mint)}?embed=1&theme=dark&trades=0&info=0` : null;
  const sh = $('#sheet');
  sh.innerHTML = `<div class="grab"></div>
    <div class="row"><h3 style="font-size:20px">${esc(mName(p))} <span class="chip" style="color:${MC_COL[p.bot]}">${b.emoji} ${esc(b.name)}</span></h3></div>
    ${p.name ? `<div class="muted small">${esc(p.name)}</div>` : ''}
    <div class="stats m4" style="margin-top:10px"><div class="st"><small>Resultat</small><b class="${mCls(p.pnl_sol)}">${mPct(p.pnl_pct)}</b></div><div class="st"><small>${p.status === 'OPEN' ? 'Nu' : 'Vinst/förlust'}</small><b class="${mCls(p.pnl_sol)}">${mSgn(p.pnl_sol, 4)} SOL</b></div><div class="st"><small>Insats</small><b>${nf(p.cost_sol, 3)} SOL</b></div></div>
    <p class="muted small" style="margin:10px 0 0">Köpt ${mTime(p.entry_utc)}${p.status === 'CLOSED' ? ' · såld ' + mTime(p.exit_utc) + ' · ' + esc(p.exit_reason || '') : ''}${p.status === 'OPEN' ? '<br>🛑 ' + esc(p.stop_sv || '') + ' · 🎯 ' + esc(p.target_sv || '') + (p.mark_utc ? '<br>Senaste mätning ' + mTime(p.mark_utc) : '') : ''}</p>
    <div class="sec">Botens värde sedan köpet (%)</div>
    <div class="card" style="margin-bottom:8px">${lineChart('mc-pos', [{ name: 'Värde', color: (p.pnl_sol || 0) >= 0 ? '#3ccf8e' : '#ff6b5b', pts }], { ref: 0, h: 150, fmt: v => nf(v, 0) + ' %', fk: 'pct', label: 'Värde sedan köp' })}<p class="muted small" style="margin:6px 0 0">Från botens egna mätningar (inte varje sekund).</p></div>
    ${emb ? `<div class="sec">Prisgraf (DexScreener)</div><div class="mdex"><iframe src="${emb}" title="Prisgraf" loading="lazy" referrerpolicy="no-referrer"></iframe></div>` : ''}
    <div class="links2"><a class="lbtn gold" href="${dex}" target="_blank" rel="noopener">📊 Öppna på DexScreener</a>${p.mint ? `<a class="lbtn" href="#skanna/${esc(p.mint)}" onclick="closeSheet()">🔍 Skanna</a>` : ''}</div>
    <p class="muted small" style="margin:10px 2px 0">Låtsaspengar – ingen riktig affär. Kolla alltid själv innan du köper något på riktigt: de flesta memecoins går till noll.</p>`;
  sh.classList.add('show'); $('#sheetBg').classList.add('show');
}

/* ---------- händelser ---------- */
document.addEventListener('click', e => {
  const t = e.target; if (S.view !== 'memecoin') return;
  const db = t.closest('#mdaypills button'); if (db) { M.dayBot = db.dataset.db; return render(true); }
  const pb = t.closest('#mpills button'); if (pb) { M.bot = pb.dataset.mb; M.more = 30; return render(true); }
  if (t.closest('#mMore')) { M.more += 30; return render(true); }
  if (t.closest('a') || t.closest('summary') || t.closest('#sheet')) return;
  const c = t.closest('[data-mpos]'); if (c) return mOpen(c.dataset.mpos);
});
function mDayScrub(ev) {
  const box = ev.target.closest && ev.target.closest('.mdaychart'); if (!box) return true;
  const c = JSON.parse(box.dataset.chart); const svg = box.querySelector('svg'); const rc = svg.getBoundingClientRect();
  const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX);
  const x = (cx - rc.left) / rc.width * c.W;
  const plotW = c.W - c.L - c.R; const slot = plotW / c.rows.length;
  let i = Math.floor((x - c.L) / slot);
  i = Math.max(0, Math.min(c.rows.length - 1, i));
  const r = c.rows[i]; if (!r) return true;
  const tip = box.querySelector('.mtip'); tip.hidden = false;
  const extra = [];
  if (r.closed) extra.push(r.closed + ' stängd' + (r.closed > 1 ? 'a' : ''));
  if (r.open) extra.push(r.open + ' öppen' + (r.open > 1 ? 'a' : ''));
  const parts = extra.length ? '<div class="muted">' + extra.join(', ') + '</div>' : '';
  const openBit = r.open && r.unrealised_sol ? '<div>varav öppna ' + mSgn(r.unrealised_sol) + ' SOL</div>' : '';
  tip.innerHTML = `<b>${esc(mDayName(r.day))}</b><div class="${mCls(r.pnl_sol)}">${mSgn(r.pnl_sol)} SOL</div>${parts}${openBit}`;
  const barX = c.L + slot * (i + 0.5);
  tip.style.left = Math.max(0, Math.min(rc.width - 150, (barX / c.W) * rc.width - 60)) + 'px';
  svg.querySelectorAll('.mdbar').forEach((el, k) => el.setAttribute('opacity', k === i ? '1' : '.45'));
  ev.stopPropagation && ev.stopPropagation();
  return true;
}
function mScrub(ev) {
  if (ev.target.closest && ev.target.closest('.mdaychart')) return mDayScrub(ev);

  const box = ev.target.closest && ev.target.closest('.mchart'); if (!box) return;
  const c = JSON.parse(box.dataset.chart); const svg = box.querySelector('svg'); const rc = svg.getBoundingClientRect();
  const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX); const x = (cx - rc.left) / rc.width * c.W;
  const t = c.t0 + Math.max(0, Math.min(1, (x - c.L) / (c.W - c.L - c.R))) * (c.t1 - c.t0);
  const rows = c.s.map(s => { let best = null; for (const p of s.p) if (p[0] <= t) best = p; if (!best && s.p.length) best = s.p[0]; return best ? { n: s.n, c: s.c, v: best[1] } : null; }).filter(Boolean);
  const when = new Date(t * 1000).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const tip = box.querySelector('.mtip'); tip.hidden = false;
  tip.innerHTML = `<b>${when}</b>` + rows.map(r => `<div><i style="background:${r.c}"></i>${esc(r.n)} ${c.f === 'pct' ? nf(r.v, 1) + ' %' : nf(r.v, 3) + ' SOL'}</div>`).join('');
  const ln = box.querySelector('.mcur'); const px = c.L + (t - c.t0) / (c.t1 - c.t0) * (c.W - c.L - c.R); ln.setAttribute('x1', px); ln.setAttribute('x2', px); ln.setAttribute('visibility', 'visible');
  tip.style.left = Math.max(0, Math.min(rc.width - 150, (px / c.W) * rc.width - 60)) + 'px';
}
['pointermove', 'pointerdown', 'touchmove'].forEach(n => document.addEventListener(n, mScrub, { passive: true }));
function mMotionSync() {
  const on = mMotionOn();
  document.body.classList.toggle('mc-paused', !on && document.body.classList.contains('mc-neon'));
  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', document.body.classList.contains('mc-neon') ? '#0b0b0b' : '#0b0f18');
  } catch (e) { /* ignorera */ }
  document.querySelectorAll('#mc-swarm-svg').forEach(svg => { try { on ? svg.unpauseAnimations() : svg.pauseAnimations(); } catch (e) { /* ignorera */ } });
}
function mFmtNv(fmt, v) {
  if (v == null || !isFinite(v)) return '–';
  if (fmt === 'int') return String(Math.round(v));
  if (fmt === 'sol') return mSgn(v) + ' SOL';
  if (fmt === 'sol3') return nf(v, 3);
  if (fmt === 'sgn') return mSgn(v);
  return String(v);
}
function mTweenEl(el, to) {
  const fmt = el.dataset.fmt || 'sol3';
  const from = el.dataset.cur != null && el.dataset.cur !== '' ? parseFloat(el.dataset.cur) : to;
  el.dataset.cur = to;
  if (from === to || !isFinite(from) || !isFinite(to)) { el.textContent = mFmtNv(fmt, to); return; }
  const start = performance.now(), dur = 550;
  const step = now => {
    if (!mMotionOn()) { el.textContent = mFmtNv(fmt, to); return; }
    const t = Math.min(1, (now - start) / dur);
    el.textContent = mFmtNv(fmt, from + (to - from) * t);
    if (t < 1) requestAnimationFrame(step);
    else el.textContent = mFmtNv(fmt, to);
  };
  requestAnimationFrame(step);
}
function mParseShown(el) {
  const t = (el.textContent || '').replace(/\s/g, ' ').replace('SOL', '').replace('−', '-').replace(/[^\d.,+-]/g, '').replace(',', '.');
  const n = parseFloat(t);
  return isFinite(n) ? n : null;
}
function mSyncSwarm(d) {
  const bots = (d && d.bots) || [];
  M.nodeHash = M.nodeHash || {};
  document.querySelectorAll('#mc-swarm-svg .nnode[data-nid]').forEach(g => {
    const id = g.dataset.nid;
    const b = bots.find(x => x.id === id) || {};
    if (b.status === 'mt5' || b.cluster === 'mt5') return;
    const today = mBotTodayPnl(d, id), tot = b.pnl_sol, open = b.open;
    const hash = [open, today, tot].join('|');
    const o = g.querySelector('.nopen'), td = g.querySelector('.ntoday'), tt = g.querySelector('.ntot');
    if (o) o.textContent = open == null ? '–' : open;
    if (td) { td.textContent = today == null ? '–' : mSgn(today); td.closest('text').setAttribute('fill', today > 0 ? '#3ccf8e' : today < 0 ? '#ff6b5b' : '#8b96aa'); }
    if (tt) { tt.textContent = tot == null ? '–' : mSgn(tot); tt.closest('text').setAttribute('fill', tot > 0 ? '#3ccf8e' : tot < 0 ? '#ff6b5b' : '#8b96aa'); }
    if (M.nodeHash[id] && M.nodeHash[id] !== hash) {
      g.classList.remove('nflash'); void g.offsetWidth; g.classList.add('nflash');
      setTimeout(() => g.classList.remove('nflash'), 800);
    }
    M.nodeHash[id] = hash;
  });
}
function mPlayLog() {
  const box = document.querySelector('.nlog');
  if (!box) return;
  const rows = [...box.querySelectorAll('.nlogline')];
  const sig = rows.map(r => r.dataset.plain).join('|');
  const instant = M.introDone && M.logSig === sig;
  M.logSig = sig;
  if (M.logTimer) { clearTimeout(M.logTimer); M.logTimer = 0; }
  if (instant || !rows.length) {
    rows.forEach(r => { r.querySelector('.nlogtxt').innerHTML = r.dataset.html; const c = r.querySelector('.ncur'); if (c) c.hidden = true; });
    const last = rows[rows.length - 1]; if (last) { const c = last.querySelector('.ncur'); if (c) c.hidden = false; }
    return;
  }
  rows.forEach(r => { r.querySelector('.nlogtxt').textContent = ''; const c = r.querySelector('.ncur'); if (c) c.hidden = true; });
  let i = 0, j = 0;
  const tick = () => {
    if (!mMotionOn() && S.view !== 'memecoin') return;
    if (i >= rows.length) { M.introDone = true; return; }
    const r = rows[i], plain = r.dataset.plain || '', cur = r.querySelector('.ncur'), txt = r.querySelector('.nlogtxt');
    cur.hidden = false;
    if (j < plain.length) { txt.textContent = plain.slice(0, j + 1); j++; M.logTimer = setTimeout(tick, mSlow() ? 22 : 14); }
    else { txt.innerHTML = r.dataset.html; cur.hidden = true; i++; j = 0; if (i >= rows.length && cur) cur.hidden = false; M.logTimer = setTimeout(tick, 80); }
  };
  tick();
}
function mTweenNumbers() {
  document.querySelectorAll('[data-nv]').forEach(el => {
    const to = mParseShown(el);
    if (to == null) return;
    const prev = M.nums && M.nums[el.dataset.nv];
    if (M.introDone && prev != null && prev !== to) { el.dataset.cur = prev; mTweenEl(el, to); }
    else { el.dataset.cur = to; }
    M.nums = M.nums || {}; M.nums[el.dataset.nv] = to;
  });
}
function mAfterRender(keptSwarm) {
  if (S.view !== 'memecoin') return;
  const root = document.querySelector('.neon'); if (!root) return;
  if (root.dataset.armed && !keptSwarm) return;
  root.dataset.armed = '1';
  mMotionSync();
  const d = M.d; if (!d) return;
  if (keptSwarm) mSyncSwarm(d);
  else { M.nodeHash = {}; mSyncSwarm(d); }
  const seg = document.querySelectorAll('.nseg');
  if (!M.introDone) seg.forEach(el => el.classList.add('nseg-play'));
  mPlayLog();
  mTweenNumbers();
  mTickClock();
  mReveal();
  if (!M.introDone && !document.querySelector('.nlogline')) M.introDone = true;
}
function mReveal() {
  const els = document.querySelectorAll('.nreveal:not(.in)');
  if (!els.length) return;
  if (M.introDone) { els.forEach(e => e.classList.add('in')); return; }
  if (!M.io) M.io = new IntersectionObserver(ents => {
    ents.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); M.io.unobserve(en.target); } });
  }, { threshold: 0.08, rootMargin: '0px 0px -12px 0px' });
  els.forEach(e => M.io.observe(e));
}
function mSoftRender() {
  M.skipObs = true;
  const svg = document.querySelector('#mc-swarm-svg');
  render(true);
  let kept = false;
  if (svg && !svg.isConnected) {
    const neu = document.querySelector('#mc-swarm-svg');
    if (neu) { neu.replaceWith(svg); kept = true; try { if (mMotionOn()) svg.unpauseAnimations(); } catch (e) { /* ignorera */ } }
  }
  mAfterRender(kept);
  setTimeout(() => { M.skipObs = false; }, 0);
}

document.addEventListener('visibilitychange', () => {
  mMotionSync();
  if (document.visibilityState === 'visible' && S.view === 'memecoin') loadMemecoin(true);
});
setInterval(() => { if (mMotionOn()) loadMemecoin(true); }, 60000);
setInterval(mTickClock, 1000);
document.addEventListener('click', e => { if (e.target.closest('#refresh') && S.view === 'memecoin') loadMemecoin(true); });
const mcApp = document.getElementById('app');
if (mcApp) new MutationObserver(() => {
  if (M.skipObs) return;
  if (S.view === 'memecoin' && document.querySelector('.neon')) mAfterRender(false);
  mMotionSync();
}).observe(mcApp, { childList: true });
loadMemecoin();
