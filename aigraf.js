/* 📊 AI-Graf – guld (XAUUSD via PAXG/USDT) med Smart Money-analys ritad direkt i grafen.
   Ljusen hämtas live i webbläsaren (Binance publika API, ingen nyckel). Analysen (FVG, likviditet, BOS/MSS och en handelsidé)
   görs av aigraf.py var 15:e minut och läses från grenen aigraf-data. Bara analys – inga order, ingen mäklarkoppling. */
'use strict';
const AG_LIB = 'https://cdn.jsdelivr.net/npm/lightweight-charts@4.2.3/dist/lightweight-charts.standalone.production.js';
const AG_JSON = ['https://raw.githubusercontent.com/Hevjaza/lejon-krypto/aigraf-data/aigraf.json', 'aigraf.json'];
const AG_KL = ['https://data-api.binance.vision/api/v3/klines', 'https://api.binance.com/api/v3/klines'];
const AG_SEC = { '5m': 300, '15m': 900, '1h': 3600 };
const AG_TFS = [['5m', '5 min'], ['15m', '15 min'], ['1h', '1 tim']];
const AG = { tf: '15m', data: null, dataAt: 0, c: {}, cAt: {}, err: null, lib: null, chart: null, series: null, wrap: null, svg: null, sig: '', raf: 0, fitTf: null, busy: false };
try { const t = LS.get('lk_agtf', '15m'); if (AG_SEC[t]) AG.tf = t; } catch (e) { /* ignorera */ }

const agN = (x, d = 2) => x == null ? '–' : Number(x).toLocaleString('sv-SE', { minimumFractionDigits: d, maximumFractionDigits: d });
const agHM = ms => new Date(ms).toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
const agOffCache = {};
function agOff(t) { // sekunder att lägga till så att grafen visar svensk tid
  const h = Math.floor(t / 3600); if (agOffCache[h] != null) return agOffCache[h];
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Stockholm', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t * 1000));
  const g = k => +p.find(x => x.type === k).value;
  const loc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'), g('second')) / 1000;
  return (agOffCache[h] = loc - t);
}
async function agGet(u, ms = 15000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(u, { signal: ac.signal, cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
function agLoadLib() {
  if (window.LightweightCharts) return Promise.resolve(window.LightweightCharts);
  if (AG.lib) return AG.lib;
  AG.lib = new Promise((ok, bad) => { const s = document.createElement('script'); s.src = AG_LIB; s.async = true; s.onload = () => ok(window.LightweightCharts); s.onerror = () => { AG.lib = null; bad(new Error('lib')); }; document.head.appendChild(s); });
  return AG.lib;
}
async function agCandles(tf) {
  for (const base of AG_KL) {
    try {
      const raw = await agGet(`${base}?symbol=PAXGUSDT&interval=${tf}&limit=300`);
      if (Array.isArray(raw) && raw.length > 20) return raw.map(k => ({ t: Math.floor(k[0] / 1000), o: +k[1], h: +k[2], l: +k[3], c: +k[4] }));
    } catch (e) { /* prova nästa */ }
  }
  throw new Error('candles');
}
async function agLoadJson(force) {
  if (!force && AG.data && Date.now() - AG.dataAt < 120000) return;
  for (const u of AG_JSON) {
    try { const d = await agGet(u + (u.startsWith('http') ? '?t=' + Math.floor(Date.now() / 60000) : '')); if (d && d.app === 'Lejon AI-Graf') { AG.data = d; AG.dataAt = Date.now(); return; } } catch (e) { /* nästa */ }
  }
}
async function agRefresh(force) {
  if (AG.busy) return; AG.busy = true;
  const tf = AG.tf;
  try {
    const [c] = await Promise.all([agCandles(tf), agLoadJson(force)]);
    AG.c[tf] = c; AG.cAt[tf] = Date.now(); AG.err = null;
  } catch (e) { AG.err = 'Kunde inte hämta guldpriset just nu – försök igen om en stund.'; }
  AG.busy = false;
  if (S.view === 'aigraf') { render(true); agMount(); agSetData(); }
}

/* ---------- analysdata ---------- */
const agA = () => (AG.data && AG.data.tf && AG.data.tf[AG.tf]) || null;
function agStatus(idea, c) {
  if (!idea || !c) return null;
  const after = c.filter(x => x.t > idea.t);
  let entered = !idea.limit;
  for (const x of after) {
    const L = idea.dir === 'long';
    if (!entered) { if (L ? x.l <= idea.entry : x.h >= idea.entry) entered = true; else if (L ? x.h >= idea.tp : x.l <= idea.tp) return { k: 'miss', txt: 'Priset nådde målet utan att gå till entry – idén är förbrukad, vänta på nästa.' }; else continue; }
    if (L ? x.l <= idea.sl : x.h >= idea.sl) return { k: 'sl', txt: '❌ Stoppad – priset gick till SL. Därför testar vi på demo först.' };
    if (L ? x.h >= idea.tp : x.l <= idea.tp) return { k: 'tp', txt: '✅ TP nådd – målet träffades.' };
  }
  return entered ? { k: 'open', txt: idea.limit ? '🟡 Entry nådd – idén är aktiv.' : '🟡 Aktiv från nuvarande pris.' } : { k: 'wait', txt: `⏳ Väntar på att priset ${idea.dir === 'long' ? 'går ner' : 'går upp'} till entry ${agN(idea.entry)}.` };
}

/* ---------- vy ---------- */
function vAigraf() {
  if (!AG.c[AG.tf] && !AG.busy) setTimeout(() => agRefresh(false), 0);
  const a = agA(), c = AG.c[AG.tf], idea = a && a.idea;
  const st = agStatus(idea, c);
  const last = c && c[c.length - 1];
  const upd = AG.data ? `Uppdaterad ${agHM(new Date(AG.data.updated).getTime())}` : 'Analysen laddas…';
  const live = AG.cAt[AG.tf] ? ` · live-pris ${agHM(AG.cAt[AG.tf])}` : '';
  let ideaHtml;
  if (!AG.data) ideaHtml = `<div class="muted">Hämtar analysen…</div>`;
  else if (!a) ideaHtml = `<div class="muted">Ingen analys för den här tidsramen just nu.</div>`;
  else if (!idea) ideaHtml = `<div class="ag-none"><b>Ingen tydlig setup just nu</b><div class="muted">${esc(a.reason || '')} Grafen visar ändå FVG, likviditet och struktur. Ny analys var 15:e minut.</div></div>`;
  else {
    const L = idea.dir === 'long';
    ideaHtml = `<div class="row"><div class="ag-dir ${L ? 'up' : 'dn'}">${L ? '▲ LONG' : '▼ SHORT'} <span>${esc(idea.label)}</span></div><div class="ag-rr">R:R ${agN(idea.rr)}</div></div>
      <div class="ag-lv"><div><span>Entry</span><b>${agN(idea.entry)}</b><i>${idea.limit ? 'vänta in priset' : 'nuvarande pris'}</i></div><div class="g"><span>TP (mål)</span><b>${agN(idea.tp)}</b><i>${L ? '+' : '−'}${agN(Math.abs(idea.tp - idea.entry))} $</i></div><div class="r"><span>SL (stopp)</span><b>${agN(idea.sl)}</b><i>${L ? '−' : '+'}${agN(Math.abs(idea.sl - idea.entry))} $</i></div></div>
      ${st ? `<div class="ag-st ${st.k}">${st.txt}</div>` : ''}
      <div class="sec" style="margin-top:12px">Varför?</div><ul class="ag-why">${(idea.why || []).map(w => `<li>${esc(w)}</li>`).join('')}</ul>`;
  }
  return `<h2>AI-Graf</h2><p class="lead">Guld (XAUUSD) – analysen ritas direkt i grafen, som i Vela. ${last ? `Pris nu <b style="color:var(--txt)">${agN(last.c)} $</b>` : ''}</p>
    <div class="pills" id="agpills">${AG_TFS.map(t => `<button data-agt="${t[0]}" class="${AG.tf === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div><div class="ag-upd">${upd}${live}</div>
    <div class="card ag-card"><div id="agHost" class="ag-host">${AG.err ? `<div class="ag-msg">${esc(AG.err)}</div>` : ''}</div>
      <div class="ag-leg"><span><i class="lq-b"></i>Buyside-likviditet</span><span><i class="lq-s"></i>Sellside-likviditet</span><span><i class="fv-b"></i>Köp-FVG</span><span><i class="fv-s"></i>Sälj-FVG</span><span><b>BOS</b> trend fortsätter</span><span><b>MSS</b> trend vänder</span><span><i class="pth"></i>Väntad väg</span></div></div>
    <div class="card"><div class="sec" style="margin-top:0">Handelsidé · ${esc((AG_TFS.find(t => t[0] === AG.tf) || [])[1] || '')}</div>${ideaHtml}</div>
    <div class="info">⚠️ <b>Analys, inte en garanti. Testa på demo först.</b> ${esc((AG.data && AG.data.note) || 'Guldpris via PAXG/USDT, kan avvika lite från Fusion XAUUSD')}. Analysen är regelbaserad (ingen betald AI), görs om var 15:e minut och kan ha fel. Inga köpknappar och ingen koppling till din mäklare.</div>`;
}

/* ---------- graf ---------- */
function agMount() {
  const host = document.getElementById('agHost'); if (!host || AG.err) return;
  if (!AG.wrap) {
    AG.wrap = document.createElement('div'); AG.wrap.className = 'ag-wrap';
    AG.wrap.innerHTML = '<div class="ag-chart"></div><svg class="ag-svg" xmlns="http://www.w3.org/2000/svg"></svg><div class="ag-msg ag-load">Ritar grafen…</div>';
    AG.svg = AG.wrap.querySelector('svg');
  }
  if (AG.wrap.parentNode !== host) host.appendChild(AG.wrap);
  if (!AG.chart) {
    agLoadLib().then(LW => {
      if (AG.chart) return;
      const el = AG.wrap.querySelector('.ag-chart');
      AG.chart = LW.createChart(el, {
        autoSize: true,
        layout: { background: { type: 'solid', color: '#0e1420' }, textColor: '#8b96aa', fontSize: 11, fontFamily: 'IBM Plex Mono, ui-monospace, monospace' },
        grid: { vertLines: { color: 'rgba(38,48,66,.45)' }, horzLines: { color: 'rgba(38,48,66,.45)' } },
        rightPriceScale: { borderColor: '#263042', scaleMargins: { top: 0.06, bottom: 0.06 } },
        timeScale: { borderColor: '#263042', timeVisible: true, secondsVisible: false, rightOffset: 26, barSpacing: 6 },
        crosshair: { mode: 0 }, localization: { locale: 'sv-SE', priceFormatter: p => agN(p) }
      });
      AG.series = AG.chart.addCandlestickSeries({
        upColor: '#3ccf8e', downColor: '#ff6b5b', borderVisible: false, wickUpColor: '#3ccf8e', wickDownColor: '#ff6b5b',
        priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
        autoscaleInfoProvider: orig => { const r = orig(); const i = (agA() || {}).idea; if (r && i) { r.priceRange.minValue = Math.min(r.priceRange.minValue, i.tp, i.sl, i.entry); r.priceRange.maxValue = Math.max(r.priceRange.maxValue, i.tp, i.sl, i.entry); } return r; }
      });
      const ld = AG.wrap.querySelector('.ag-load'); if (ld) ld.remove();
      agSetData(); agLoop();
    }).catch(() => { const ld = AG.wrap.querySelector('.ag-load'); if (ld) ld.textContent = 'Kunde inte ladda grafen – kolla nätet och tryck ↻.'; });
  } else agLoop();
}
function agSetData() {
  const c = AG.c[AG.tf]; if (!AG.series || !c) return;
  AG.series.setData(c.map(x => ({ time: x.t + agOff(x.t), open: x.o, high: x.h, low: x.l, close: x.c })));
  if (AG.fitTf !== AG.tf) { AG.fitTf = AG.tf; const n = c.length; AG.chart.timeScale().setVisibleLogicalRange({ from: n - 80, to: n + 26 }); }
  AG.sig = ''; agDraw();
}
function agLoop() {
  cancelAnimationFrame(AG.raf);
  const tick = () => {
    if (S.view !== 'aigraf' || !AG.wrap || !AG.wrap.isConnected || document.visibilityState !== 'visible') { AG.raf = 0; return; }
    const ts = AG.chart.timeScale(), c = AG.c[AG.tf];
    const sig = c ? [ts.logicalToCoordinate(0), ts.logicalToCoordinate(c.length), AG.series.priceToCoordinate(c[c.length - 1].c), AG.series.priceToCoordinate(c[0].c), ts.width(), AG.wrap.clientHeight, AG.dataAt].join('|') : '';
    if (sig !== AG.sig) { AG.sig = sig; agDraw(); }
    AG.raf = requestAnimationFrame(tick);
  };
  AG.raf = requestAnimationFrame(tick);
}
function agDraw() {
  const svg = AG.svg, c = AG.c[AG.tf], a = agA();
  if (!svg || !AG.chart || !c) return;
  const ts = AG.chart.timeScale(), sr = AG.series, sec = AG_SEC[AG.tf], n = c.length, lastT = c[n - 1].t;
  const W = ts.width(), H = AG.wrap.clientHeight - 28;
  svg.setAttribute('width', AG.wrap.clientWidth); svg.setAttribute('height', AG.wrap.clientHeight);
  const idx = t => { if (t >= lastT) return n - 1 + (t - lastT) / sec; if (t <= c[0].t) return 0; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m].t <= t) lo = m; else hi = m - 1; } return lo; };
  const X = t => ts.logicalToCoordinate(idx(t));
  const XI = i => ts.logicalToCoordinate(i);
  const Y = p => sr.priceToCoordinate(p);
  const out = [`<defs><clipPath id="agclip"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#agclip)">`];
  const txt = (x, y, s, col, anchor = 'start', bg = true, size = 10) => {
    const w = s.length * size * 0.6 + 8;
    const bx = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
    return (bg ? `<rect x="${bx}" y="${y - size + 1}" width="${w}" height="${size + 5}" rx="3" fill="rgba(11,15,24,.82)"/>` : '') + `<text x="${bx + 4}" y="${y + 2}" fill="${col}" font-size="${size}" font-weight="700" font-family="IBM Plex Mono,ui-monospace,monospace">${esc(s)}</text>`;
  };
  if (a) {
    (a.fvg || []).forEach(f => {
      const x0 = Math.max(X(f.t), -5), y1 = Y(f.top), y2 = Y(f.bot); if (x0 == null || y1 == null || y2 == null) return;
      const up = f.dir === 'up', col = up ? '60,207,142' : '255,107,91';
      out.push(`<rect x="${x0}" y="${Math.min(y1, y2)}" width="${Math.max(0, W - x0)}" height="${Math.max(2, Math.abs(y2 - y1))}" fill="rgba(${col},.16)" stroke="rgba(${col},.45)" stroke-width="1"/>`);
      out.push(txt(Math.max(x0 + 4, 4), Math.min(y1, y2) + 10, up ? 'Köp-FVG' : 'Sälj-FVG', `rgb(${col})`, 'start', false, 9));
    });
    (a.liquidity || []).forEach(l => {
      const x0 = Math.max(X(l.t), 0), y = Y(l.price); if (y == null || y < 0 || y > H) return;
      const b = l.side === 'buy', col = b ? '#5aa9ff' : '#ff9f43';
      out.push(`<line x1="${x0}" y1="${y}" x2="${W}" y2="${y}" stroke="${col}" stroke-width="1.3" stroke-dasharray="6 4"/>`);
      out.push(`<circle cx="${x0}" cy="${y}" r="3" fill="${col}"/>`);
      out.push(txt(W - 4, y - 5, (b ? 'Buyside-likviditet' : 'Sellside-likviditet') + (l.equal ? (b ? ' · lika toppar' : ' · lika bottnar') : ''), col, 'end', true, 9));
    });
    (a.structure || []).slice(-4).forEach(s => {
      const x0 = X(s.from_t), x1 = X(s.t), y = Y(s.price); if (x0 == null || x1 == null || y == null || x1 < 0) return;
      const col = s.type === 'MSS' ? '#ffc400' : (s.dir === 'up' ? '#3ccf8e' : '#ff6b5b');
      out.push(`<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${col}" stroke-width="1.2"/>`);
      out.push(txt((x0 + x1) / 2, s.dir === 'up' ? y - 4 : y + 11, s.type, col, 'middle', false, 10));
    });
    const i = a.idea;
    if (i) {
      const L = i.dir === 'long', x0 = XI(n - 1) + 3, x1 = W;
      const ye = Y(i.entry), yt = Y(i.tp), ys = Y(i.sl);
      if (ye != null && yt != null && ys != null) {
        if (i.tp_htf) {
          out.push(`<line x1="0" y1="${yt}" x2="${W}" y2="${yt}" stroke="${L ? '#5aa9ff' : '#ff9f43'}" stroke-width="1.3" stroke-dasharray="6 4"/>`);
          out.push(txt(44, yt + (L ? -5 : 13), (L ? 'Buyside' : 'Sellside') + '-likviditet (högre tidsram)', L ? '#5aa9ff' : '#ff9f43', 'start', true, 9));
        }
        out.push(`<rect x="${x0}" y="${Math.min(ye, yt)}" width="${x1 - x0}" height="${Math.abs(yt - ye)}" fill="rgba(60,207,142,.22)" stroke="rgba(60,207,142,.7)"/>`);
        out.push(`<rect x="${x0}" y="${Math.min(ye, ys)}" width="${x1 - x0}" height="${Math.abs(ys - ye)}" fill="rgba(255,107,91,.22)" stroke="rgba(255,107,91,.7)"/>`);
        out.push(`<line x1="${x0}" y1="${ye}" x2="${x1}" y2="${ye}" stroke="#eef1f6" stroke-width="1.4"/>`);
        const R = W - 3;
        out.push(txt(R, L ? yt + 13 : yt - 5, `TP ${agN(i.tp)}`, '#3ccf8e', 'end', true, 9));
        out.push(txt(R, L ? ys - 5 : ys + 13, `SL ${agN(i.sl)}`, '#ff6b5b', 'end', true, 9));
        out.push(txt(R, L ? ye + 13 : ye - 5, `Entry ${agN(i.entry)}`, '#eef1f6', 'end', true, 9));
        out.push(txt(R, (ye + yt) / 2 + 4, `${L ? 'Long' : 'Short'} · R:R ${agN(i.rr)}`, '#eef1f6', 'end', true, 9));
        // väntad väg (prickad)
        const yc = Y(c[n - 1].c), pts = [[XI(n - 1), yc]];
        if (i.limit) pts.push([XI(n + 5), ye]);
        pts.push([XI(n + 18), yt]);
        if (pts.every(p => p[0] != null && p[1] != null)) {
          out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#ffc400" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>`);
          const e = pts[pts.length - 1]; out.push(`<circle cx="${e[0]}" cy="${e[1]}" r="4" fill="#ffc400"/>`);
        }
      }
    }
  }
  out.push('</g>');
  out.push(`<text x="8" y="16" fill="rgba(139,150,170,.9)" font-size="11" font-weight="700" font-family="IBM Plex Mono,ui-monospace,monospace">XAUUSD · ${AG.tf} · PAXG/USDT</text>`);
  svg.innerHTML = out.join('');
}

/* ---------- händelser ---------- */
document.addEventListener('click', e => {
  if (S.view !== 'aigraf') return;
  const b = e.target.closest('#agpills button');
  if (b && AG_SEC[b.dataset.agt]) { AG.tf = b.dataset.agt; LS.set('lk_agtf', AG.tf); render(true); agMount(); if (AG.c[AG.tf] && Date.now() - AG.cAt[AG.tf] < 60000) agSetData(); else agRefresh(false); return; }
  if (e.target.closest('#refresh')) agRefresh(true);
});
const agApp = document.getElementById('app');
if (agApp) new MutationObserver(() => { if (S.view === 'aigraf' && document.getElementById('agHost')) agMount(); }).observe(agApp, { childList: true });
setInterval(() => { if (S.view === 'aigraf' && document.visibilityState === 'visible') agRefresh(Date.now() - AG.dataAt > 300000); }, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.view === 'aigraf') { agRefresh(false); if (AG.chart) agLoop(); } });
