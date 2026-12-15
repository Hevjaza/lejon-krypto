/* Lejon Krypto – nya coins, listningar, långsiktig bevakning och egen portfölj.
   Data: data.json (uppdateras automatiskt) + live-kurser direkt från CoinGecko i webbläsaren.
   Favoriter och innehav sparas bara lokalt på telefonen (localStorage). */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CG_API = 'https://api.coingecko.com/api/v3';
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privat läge */ } } };

const S = {
  data: null, view: LS.get('lk_view', 'oversikt'), cur: LS.get('lk_cur', 'SEK'), filter: 'radar', favOnly: false,
  port: LS.get('lk_port', {}),      // { cgId: { fav: bool, amt: number, cost: number(SEK), sym, name, img } }
  live: {}, liveAt: null, fx: null, fng: null, busy: false, radar: null, radarAt: 0
};
/* 📡 Radar: skannas var 15:e minut av GitHub Actions och läggs på grenen radar-data (reserv: radar.json på sidan) */
const RADAR_URLS = ['https://raw.githubusercontent.com/Hevjaza/lejon-krypto/radar-data/radar.json', 'radar.json'];
const TIERS = [
  { id: 'bas', name: 'Tryggare bas', desc: 'Grunden i en långsiktig portfölj – t.ex. 50–60 %.' },
  { id: 'tillvaxt', name: 'Tillväxt 2027+', desc: 'Starka projekt med riktig användning – t.ex. 25–35 %.' },
  { id: 'liten', name: 'Mindre hög-uppsida (hög risk)', desc: 'Kan röra sig hårt åt båda hållen – max 5–10 % totalt.' },
  { id: 'vanta', name: '⏳ Vänta / se upp', desc: 'Intressant, men vänta in en känd risk först.' }
];
const RISK = { stor: ['Stor börs', 'r-stor'], mellan: ['Mellanstor', 'r-mellan'], tidig: ['Tidig / Mycket hög risk', 'r-tidig'] };
const RISKHELP = { stor: 'Börsvärde över 1 miljard dollar', mellan: 'Börsvärde 100 mn – 1 mdr dollar', tidig: 'Litet eller okänt börsvärde – kan falla till noll' };

/* ---------- formatering ---------- */
const fx = () => (S.fx && S.fx.usd_sek) || (S.data && S.data.fx && S.data.fx.usd_sek) || null;
function nf(v, d) { return v.toLocaleString('sv-SE', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function priceNum(v) {
  const a = Math.abs(v);
  if (a >= 1000) return nf(v, 0);
  if (a >= 1) return nf(v, 2);
  if (a >= 0.01) return nf(v, 4);
  if (a === 0) return '0';
  return v.toLocaleString('sv-SE', { maximumSignificantDigits: 3 });
}
function money(usd, cur) {
  cur = cur || S.cur;
  if (usd == null || isNaN(usd)) return '–';
  if (cur === 'SEK') { const r = fx(); return r ? priceNum(usd * r) + ' kr' : '–'; }
  return '$' + priceNum(usd);
}
function big(usd, cur) {
  cur = cur || S.cur;
  if (usd == null || isNaN(usd) || usd === 0) return '–';
  let v = usd; if (cur === 'SEK') { const r = fx(); if (!r) return '–'; v = usd * r; }
  const a = Math.abs(v);
  if (cur === 'SEK') {
    if (a >= 1e12) return nf(v / 1e12, 1) + ' bilj. kr'; if (a >= 1e9) return nf(v / 1e9, 1) + ' mdr kr';
    if (a >= 1e6) return nf(v / 1e6, 1) + ' mn kr'; if (a >= 1e3) return nf(v / 1e3, 0) + ' tkr'; return nf(v, 0) + ' kr';
  }
  if (a >= 1e12) return '$' + nf(v / 1e12, 2) + 'T'; if (a >= 1e9) return '$' + nf(v / 1e9, 1) + 'B';
  if (a >= 1e6) return '$' + nf(v / 1e6, 1) + 'M'; if (a >= 1e3) return '$' + nf(v / 1e3, 0) + 'k'; return '$' + nf(v, 0);
}
const other = () => (S.cur === 'SEK' ? 'USD' : 'SEK');
function pct(v, d = 1) { if (v == null || isNaN(v)) return '<span class="muted">–</span>'; return `<span class="${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '+' : ''}${nf(v, d)} %</span>`; }
function when(isoStr, withTime) {
  if (!isoStr) return '–';
  const d = new Date(isoStr); if (isNaN(d)) return '–';
  const o = { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
  if (withTime) { o.hour = '2-digit'; o.minute = '2-digit'; }
  return d.toLocaleString('sv-SE', o);
}
function ago(isoStr) {
  const d = new Date(isoStr); if (isNaN(d)) return '';
  const m = Math.round((Date.now() - d) / 60000);
  if (m < 1) return 'nyss'; if (m < 60) return `${m} min sedan`; const h = Math.round(m / 60);
  if (h < 24) return `${h} tim sedan`; return `${Math.round(h / 24)} dagar sedan`;
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }
const img = (src, sym) => src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=&quot;ph&quot;>${esc((sym || '?').slice(0, 4))}</div>'">` : `<div class="ph">${esc((sym || '?').slice(0, 4))}</div>`;
const cgUrl = (id, sym) => id ? `https://www.coingecko.com/sv/coins/${encodeURIComponent(id)}` : `https://www.coingecko.com/en/search?query=${encodeURIComponent(sym || '')}`;
const llamaUrl = (slug, sym) => slug ? `https://defillama.com/protocol/${encodeURIComponent(slug)}` : `https://defillama.com/token/${encodeURIComponent((sym || '').toUpperCase())}`;

/* ---------- data ---------- */
function allCoins() {
  const d = S.data || {}; const m = {};
  const add = (c, extra) => { const id = c.cg || c.id; if (!id) return; m[id] = Object.assign({}, m[id] || {}, c, extra || {}, { id }); };
  (d.trending || []).forEach(c => add(c));
  (d.defi || []).forEach(c => c.cg && add({ cg: c.cg, sym: c.sym, name: c.name, img: c.img, usd: c.usd, chg24: c.chg24, mcap: c.mcap, vol: c.vol, risk: c.risk, slug: c.slug }));
  (d.listings || []).forEach(c => c.cg && add(c));
  ((d.toppval || {}).dynamic || []).forEach(c => c.cg && add(c));
  (d.watch || []).forEach(c => add(c));
  return m;
}
function coin(id) {
  const base = allCoins()[id] || (S.port[id] ? { id, sym: S.port[id].sym, name: S.port[id].name, img: S.port[id].img, usd: S.port[id].usd } : null);
  if (!base) return null;
  const l = S.live[id];
  return l ? Object.assign({}, base, l) : base;
}
function withLive(c) { const id = c.cg || c.id; return id && S.live[id] ? Object.assign({}, c, S.live[id]) : c; }

async function loadData() {
  try {
    const r = await fetch('data.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    S.data = await r.json();
  } catch (e) {
    if (!S.data) { $('#app').innerHTML = '<div class="empty">Kunde inte läsa in data. Kontrollera internet och dra ner för att ladda om.</div>'; return; }
  }
  if (S.data.fng && !S.fng) S.fng = S.data.fng;
  render();
}

async function loadRadar() {
  for (const u of RADAR_URLS) {
    try {
      const r = await fetch(u + (u.startsWith('http') ? '' : '?t=' + Date.now()), { cache: 'no-store' });
      if (!r.ok) continue;
      const j = await r.json();
      if (j && j.app === 'Lejon Krypto Radar' && (!S.radar || j.updated >= S.radar.updated)) { S.radar = j; break; }
    } catch (e) { /* prova nästa */ }
  }
  S.radarAt = Date.now();
  if (S.data) render(true);
}

async function fetchLive(manual) {
  if (S.busy) return; S.busy = true; $('#refresh').classList.add('spin');
  const ids = new Set(['bitcoin', 'ethereum', 'solana']);
  Object.keys(allCoins()).forEach(i => ids.add(i)); Object.keys(S.port).forEach(i => ids.add(i));
  let ok = false;
  try {
    const q = new URLSearchParams({ vs_currency: 'usd', ids: [...ids].slice(0, 240).join(','), per_page: '250', price_change_percentage: '24h,7d', sparkline: 'false' });
    const r = await fetch(`${CG_API}/coins/markets?${q}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('CoinGecko ' + r.status);
    const arr = await r.json();
    arr.forEach(c => {
      S.live[c.id] = { usd: c.current_price, chg24: c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h, chg7d: c.price_change_percentage_7d_in_currency,
        mcap: c.market_cap || null, vol: c.total_volume, ath: c.ath, ath_chg: c.ath_change_percentage, img: c.image };
    });
    S.liveAt = new Date().toISOString(); ok = true;
  } catch (e) { /* rate-limit: behåll senaste */ }
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' });
    if (r.ok) { const j = await r.json(); if (j.rates && j.rates.SEK) S.fx = { usd_sek: j.rates.SEK, at: new Date().toISOString() }; }
  } catch (e) { /* behåll */ }
  try {
    const r = await fetch('https://api.alternative.me/fng/?limit=8', { cache: 'no-store' });
    if (r.ok) {
      const j = await r.json(); const sv = { 'Extreme Fear': 'Extrem rädsla', Fear: 'Rädsla', Neutral: 'Neutralt', Greed: 'Girighet', 'Extreme Greed': 'Extrem girighet' };
      const t = x => x && ({ value: +x.value, label: sv[x.value_classification] || x.value_classification });
      if (j.data && j.data[0]) S.fng = Object.assign({}, S.fng || {}, { now: t(j.data[0]), yesterday: t(j.data[1]), week_ago: t(j.data[7]), at: new Date().toISOString() });
    }
  } catch (e) { /* behåll */ }
  S.busy = false; $('#refresh').classList.remove('spin');
  if (manual) toast(ok ? 'Senaste kurserna hämtade ✓' : 'CoinGecko är upptaget just nu – visar senast sparade kurser');
  render(true);
}

/* ---------- portfölj ---------- */
function savePort() { LS.set('lk_port', S.port); }
function pEntry(id) { return S.port[id] || {}; }
function portRows() {
  return Object.entries(S.port).filter(([, p]) => p.amt > 0).map(([id, p]) => {
    const c = coin(id) || {}; const usd = c.usd ?? p.usd;
    return { id, p, c, usd, val: usd != null ? usd * p.amt : null };
  }).sort((a, b) => (b.val || 0) - (a.val || 0));
}
function portCard(compact) {
  const rows = portRows();
  if (!rows.length) {
    return `<div class="card pf"><div class="row"><h3>💼 Min portfölj</h3><span class="chip">Sparas bara på din iPhone</span></div>
      <p class="muted" style="margin:8px 0 0">Tryck på en coin (t.ex. under <b>Långsiktigt</b>) för att stjärnmärka den ⭐ eller skriva in hur mycket du äger – då ser du värdet live här.</p></div>`;
  }
  const r = fx(); let tot = 0, prev = 0, cost = 0, hasCost = false;
  rows.forEach(x => { if (x.val != null) { tot += x.val; const ch = x.c.chg24; prev += ch != null ? x.val / (1 + ch / 100) : x.val; } if (x.p.cost > 0) { cost += x.p.cost; hasCost = true; } });
  const d24 = prev ? (tot / prev - 1) * 100 : null;
  const totSek = r ? tot * r : null; const pl = hasCost && totSek != null ? totSek - cost : null;
  return `<div class="card pf hero"><div class="row"><h3>💼 Min portfölj</h3><span class="muted">${pct(d24)} idag</span></div>
    <div class="tot">${money(tot)}</div><div class="muted">${money(tot, other())}${pl != null ? ` · ${pl >= 0 ? 'Vinst' : 'Förlust'}: <b class="${pl >= 0 ? 'up' : 'dn'}">${pl >= 0 ? '+' : ''}${nf(pl, 0)} kr</b> (köpt för ${nf(cost, 0)} kr)` : ''}</div>
    ${compact ? '' : `<div style="margin-top:8px">${rows.map(x => `<div class="pfrow" data-coin="${esc(x.id)}" role="button"><span>${esc(x.c.sym || x.p.sym || '')} <span class="muted">${nf(x.p.amt, x.p.amt < 1 ? 6 : 2).replace(/,?0+$/, '')} st</span></span><b>${money(x.val)}</b></div>`).join('')}</div>`}
  </div>`;
}

/* ---------- komponenter ---------- */
function riskChip(r) { const k = RISK[r] || RISK.tidig; return `<span class="chip ${k[1]}" title="${esc(RISKHELP[r] || '')}">${k[0]}</span>`; }
function coinHead(c, sub) {
  const fav = pEntry(c.cg || c.id).fav ? ' <span class="fav">⭐</span>' : '';
  return `<div class="ch">${img(c.img, c.sym)}<div class="nm"><b>${esc(c.name || c.sym)}${fav}</b><span>${esc(c.sym || '')}${sub ? ' · ' + sub : ''}</span></div>
    <div class="pr"><b>${money(c.usd)}</b><span>${money(c.usd, other())} · ${pct(c.chg24)}</span></div></div>`;
}
function listingCard(c0, kind) {
  const c = withLive(c0); const id = c.cg || c.id;
  let chips = riskChip(c.risk || 'tidig');
  if (kind === 'listing') chips += (c.exs || []).map(x => `<span class="chip c-ex">🏦 ${esc(x.ex)} · ${x.status === 'kommer' ? 'kommer ' : ''}${when(x.date)}</span>`).join('');
  if (kind === 'trending') chips += `<span class="chip c-gold">🔥 #${c.pos} trendar på CoinGecko</span>`;
  if (kind === 'defi') chips += `<span class="chip c-gold">💰 Intäkter ${pct(c.rev_growth, 0)} på 30 d</span>`;
  const stats = kind === 'defi'
    ? `<div class="st"><small>Intäkter 30 d</small><b>${big(c.rev30)}</b></div><div class="st"><small>Avgifter 24 h</small><b>${big(c.fees24)}</b></div><div class="st"><small>Låst (TVL)</small><b>${big(c.tvl)}</b></div>`
    : `<div class="st"><small>Börsvärde</small><b>${big(c.mcap)}</b></div><div class="st"><small>Volym 24 h</small><b>${big(c.vol)}</b></div><div class="st"><small>24 h</small><b>${pct(c.chg24)}</b></div>`;
  const exLink = kind === 'listing' && c.exs && c.exs.length ? `<a class="lbtn" href="${esc(c.exs[c.exs.length - 1].url)}" target="_blank" rel="noopener">📣 ${esc(c.exs[c.exs.length - 1].ex)}</a>` : '';
  const extra = kind === 'defi' ? `<p class="txt muted">${esc(c.cat || '')}${c.chains && c.chains.length ? ' · ' + esc(c.chains.join(', ')) : ''}${c.mcap ? '' : ''}${c.tvl_chg7d != null ? ' · TVL 7 d: ' + pct(c.tvl_chg7d) : ''}</p>` : '';
  const noCg = !c.cg && kind === 'listing' ? '<p class="txt muted">Ingen säker CoinGecko-träff än – kontrollera rätt kontraktsadress innan du köper.</p>' : '';
  return `<div class="card">
    <div role="button" class="coin" ${id ? `data-coin="${esc(id)}"` : ''}>${coinHead(c)}</div>
    <div class="chips" style="margin-top:10px">${chips}</div>
    <div class="stats">${stats}</div>${extra}${noCg}
    ${buyBlock(c)}
    <div class="links2"><a class="lbtn" href="${cgUrl(c.cg, c.sym)}" target="_blank" rel="noopener">🦎 CoinGecko</a><a class="lbtn" href="${llamaUrl(c.slug, c.sym)}" target="_blank" rel="noopener">🦙 DefiLlama</a>${exLink}</div>
  </div>`;
}

/* ---------- Var köper man? ---------- */
const MYAPPS = ['Crypto.com', 'Phantom / Jupiter'];
function buyFor(c) { const b = (S.data && S.data.buy) || {}; const id = c.cg || c.id; return (id && b[id]) || b['sym:' + String(c.sym || '').toUpperCase()] || null; }
function chainChips(c) { const b = buyFor(c); return b && b.chains && b.chains.length ? b.chains.map(x => `<span class="chip c-chain">⛓ ${esc(x)}</span>`).join('') : ''; }
function buyBlock(c, bigBtns) {
  const b = buyFor(c);
  if (!b || (!b.cex.length && !b.web3.length)) return `<div class="buy"><div class="buyh">🛒 Var köper du den från Sverige?</div><p class="muted small" style="margin:4px 0 0">Inte hittad hos någon MiCA-börs eller Web3-väg vi kan verifiera ännu.</p></div>`;
  const lbl = x => (bigBtns ? 'Köp på ' : '') + x.ex;
  const cex = b.cex.map(x => `<a class="bb ${x.ex === 'Crypto.com' ? 'mine' : ''}" href="${esc(x.url)}" target="_blank" rel="noopener">${x.ex === 'Crypto.com' ? '⭐ ' : ''}${esc(lbl(x))}</a>`).join('');
  const web3 = b.web3.map(w => `<a class="bb w3 ${w.ex.startsWith('Phantom') ? 'mine' : ''}" href="${esc(w.url)}" target="_blank" rel="noopener">${w.ex.startsWith('Phantom') ? '👻 ' : '🔀 '}${esc(w.ex)}<small>${esc(w.chain)}</small></a>`).join('');
  const evm = b.web3.find(w => w.ex === '1inch');
  return `<div class="buy ${bigBtns ? 'big' : ''}"><div class="buyh">🛒 Var köper du den från Sverige?</div>
    ${b.chains && b.chains.length ? `<div class="chips" style="margin:6px 0 2px">${chainChips(c)}</div>` : ''}
    ${b.cex.length ? `<div class="buyl">🏦 Börs (MiCA-licens)</div><div class="bbs">${cex}</div>` : ''}
    ${b.web3.length ? `<div class="buyl">🌐 Web3 – egen plånbok ${b.cex.length ? '' : '<span class="chip r-tidig">Bara DEX · mycket hög risk</span>'}</div><div class="bbs">${web3}</div>
      <p class="muted small" style="margin:5px 0 0">⚠️ Du ansvarar själv – kolla alltid kontraktsadressen på CoinGecko.${evm ? ` ${esc(evm.chain)}-länken funkar i ${evm.also ? 'Phantom, ' : ''}Crypto.com Onchain och MetaMask (öppna i plånbokens webbläsare).` : ''}</p>` : ''}
  </div>`;
}

/* ---------- 📡 Radar ---------- */
const VERD = { gron: ['🟢 Klarar säkerhetskollen', 'r-stor'], gul: ['🟡 Varning – osäkert', 'r-mellan'], rod: ['🔴 Stopp – bluffrisk', 'r-tidig'] };
function radarAge() { const r = S.radar; return r ? ago(r.updated) : '–'; }
function radarSummary() {
  const r = S.radar; if (!r) return '';
  const c = r.counts || {}; const off = (r.official || []).length;
  return `<div class="card radar-sum" role="button" data-radar="1"><div class="row"><h3>📡 Radar – nya coins</h3><span class="chip">var 15:e min</span></div>
    <p class="txt" style="margin:6px 0 4px">${off === 1 ? '1 officiell börsnyhet' : off + ' officiella börsnyheter'} · ${(r.dex || []).length} nya DEX-coins kollade: <b style="color:var(--grn)">${c.gron || 0} klarar</b>, <b style="color:var(--org)">${c.gul || 0} varning</b>, <b style="color:var(--red)">${c.rod || 0} stopp</b></p>
    <p class="muted small" style="margin:0">Senast skannad ${radarAge()} · Tryck för att se alla</p></div>`;
}
function officialCard(o) {
  const st = o.status === 'kommer' ? `<span class="chip c-gold">⏳ Kommer${o.start ? ' ' + when(o.start, true) : ''}</span>` : `<span class="chip r-stor">✅ Listad ${when(o.date, true)}</span>`;
  return `<div class="card"><div class="ch">${img(null, o.sym)}<div class="nm"><b>${esc(o.name || o.sym)}</b><span>${esc(o.sym)} · ${esc(o.ex)}</span></div>
    <div class="pr">${o.usd ? `<b>${money(o.usd)}</b>` : ''}</div></div>
    <div class="chips" style="margin-top:8px"><span class="chip c-ex">🏦 ${esc(o.ex)} (officiellt)</span>${st}</div>
    ${o.title ? `<p class="txt muted">${esc(o.title)}</p>` : ''}
    <div class="links2"><a class="lbtn" href="${esc(o.url)}" target="_blank" rel="noopener">📣 Läs meddelandet</a><a class="lbtn" href="${cgUrl(null, o.sym)}" target="_blank" rel="noopener">🦎 CoinGecko</a></div></div>`;
}
function radarCard(x) {
  const v = VERD[x.verdict] || VERD.gul;
  const ico = ok => ok === true ? '<span class="up">✓</span>' : ok === false ? '<span class="dn">✗</span>' : '<span style="color:var(--org)">?</span>';
  const age = x.age_h < 48 ? `${nf(x.age_h, 0)} h` : `${nf(x.age_h / 24, 0)} dagar`;
  const links = [`<a class="lbtn" href="${esc(x.url)}" target="_blank" rel="noopener">📊 DexScreener</a>`]
    .concat((x.check_links || []).map(l => `<a class="lbtn" href="${esc(l.url)}" target="_blank" rel="noopener">🛡️ ${esc(l.ex)}</a>`)).join('');
  const buy = x.buy && x.verdict !== 'rod' ? `<div class="buy"><div class="buyh">🌐 Web3 – egen plånbok <span class="chip r-tidig">Bara DEX · mycket hög risk</span></div>
    <div class="bbs"><a class="bb w3 ${x.buy.ex.startsWith('Phantom') ? 'mine' : ''}" href="${esc(x.buy.url)}" target="_blank" rel="noopener">${x.buy.ex.startsWith('Phantom') ? '👻 ' : '🔀 '}${esc(x.buy.ex)}<small>${esc(x.chain_name)}</small></a></div>
    <p class="muted small" style="margin:5px 0 0">⚠️ Kontrollera att adressen i plånboken är <b>${esc(x.addr.slice(0, 6))}…${esc(x.addr.slice(-4))}</b>. Satsa bara pengar du kan förlora helt.</p></div>`
    : (x.verdict === 'rod' ? '<div class="warn" style="margin:10px 0 0">🔴 Köp inte. Radarn hittade allvarliga bluff-tecken.</div>' : '');
  return `<div class="card"><div class="ch">${img(x.img, x.sym)}<div class="nm"><b>${esc(x.name || x.sym)}</b><span>${esc(x.sym || '')} · ${esc(x.chain_name)}</span></div>
      <div class="pr"><b>${money(x.usd)}</b><span>${pct(x.chg24)}</span></div></div>
    <div class="chips" style="margin-top:8px"><span class="chip ${v[1]}">${v[0]}</span><span class="chip c-chain">⛓ ${esc(x.chain_name)}</span><span class="chip">🕒 ${age} gammal</span>${x.boosted ? '<span class="chip r-mellan">📢 Betald reklam</span>' : ''}</div>
    <div class="stats"><div class="st"><small>Likviditet</small><b>${big(x.liq)}</b></div><div class="st"><small>Volym 24 h</small><b>${big(x.vol24)}</b></div><div class="st"><small>1 h</small><b>${pct(x.chg1h)}</b></div></div>
    ${x.why && x.why.length ? `<ul class="chk">${x.why.map(t => `<li>${x.verdict === 'rod' ? '<span class="dn">✗</span>' : '<span style="color:var(--org)">!</span>'} ${esc(t)}</li>`).join('')}</ul>` : '<p class="txt up" style="margin:8px 0 0">Alla kontroller gick igenom – men nya coins är fortfarande mycket riskabla.</p>'}
    <details class="chkd"><summary>Alla ${(x.checks || []).length} kontroller · ${esc((x.safety_src || []).join(', ') || 'ingen källa svarade')}</summary>
      <ul class="chk">${(x.checks || []).map(c => `<li>${ico(c.ok)} ${esc(c.txt)}</li>`).join('')}</ul></details>
    ${buy}<div class="links2">${links}</div></div>`;
}
function vRadar() {
  const r = S.radar;
  if (!r) return '<div class="empty">Radarn har inte hunnit skanna än, eller så går den inte att nå just nu. Försök igen om en stund.</div>';
  const dex = r.dex || []; const off = r.official || [];
  const showRed = S.radarRed;
  const list = dex.filter(x => showRed || x.verdict !== 'rod');
  return `<div class="info">📡 <b>Radarn skannar var 15:e minut</b> (senast ${radarAge()}). Den letar nya coins på Solana, Ethereum, Base, BNB och Arbitrum och kör en automatisk bluff-koll: går den att sälja, kan någon skapa fler tokens eller frysa plånböcker, hur mycket äger de största plånböckerna, är likviditeten låst, är kontraktet verifierat. <b>Grönt betyder bara att inga bluff-tecken hittades – inte att den kommer stiga.</b></div>
  <div class="sec">🏦 Officiella börsnyheter (Coinbase, Kraken, Bybit EU)</div>
  ${off.length ? off.map(officialCard).join('') : '<div class="empty">Inga nya officiella listningar de senaste dagarna.</div>'}
  <div class="sec">🧪 Nya DEX-coins med säkerhetskoll</div>
  <div class="pills" id="redSeg"><button data-red="0" class="${showRed ? '' : 'on'}">Dölj 🔴 stopp</button><button data-red="1" class="${showRed ? 'on' : ''}">Visa alla (${dex.length})</button></div>
  ${list.length ? list.map(radarCard).join('') : '<div class="empty">Inga nya coins klarar kollen just nu. Det är vanligt – de flesta nya coins är för riskabla.</div>'}
  <p class="muted small" style="margin:8px 2px">Källor: DexScreener, GeckoTerminal, RugCheck, GoPlus, Honeypot.is och börsernas egna meddelanden. Kollen kan missa saker – en ny coin kan falla till noll på minuter.</p>`;
}

/* ---------- vyer ---------- */
function vOversikt() {
  const d = S.data; const f = S.fng && S.fng.now;
  const fngTxt = !f ? '' : f.value < 25 ? 'Många är rädda och säljer. Historiskt har sådana lägen ofta varit billigare köptillfällen – men det kan falla mer först.'
    : f.value < 45 ? 'Marknaden är försiktig. Bra läge att köpa lite i taget i stället för allt på en gång.'
    : f.value < 56 ? 'Lugnt läge – varken rädsla eller hype.'
    : f.value < 75 ? 'Folk börjar bli giriga. Var försiktig med att jaga uppgångar.' : 'Extrem hype! Då brukar riskerna för ett ras vara som störst.';
  const maj = ['bitcoin', 'ethereum', 'solana'].map(id => coin(id)).filter(Boolean);
  const hot = (d.hot || []).map(h => ({ k: h.kind, c: withLive(h.ref) }));
  return `<h2>Översikt</h2><p class="lead">Marknadsläget just nu, med riktiga live-kurser.</p>
  ${typeof btHomeCard === 'function' ? btHomeCard() : ''}
  <div class="card hero">
    <div class="row"><h3>Marknadsläge just nu</h3><span class="muted">Fear &amp; Greed</span></div>
    ${f ? `<div class="fng" style="margin-top:8px"><div class="big">${f.value}</div><div><div class="lbl">${esc(f.label)}</div>
      <div class="muted">Igår ${S.fng.yesterday ? S.fng.yesterday.value : '–'} · för en vecka sedan ${S.fng.week_ago ? S.fng.week_ago.value : '–'}</div></div></div>
      <div class="gauge"><i style="left:${Math.max(2, Math.min(98, f.value))}%"></i></div><div class="gscale"><span>0 Extrem rädsla</span><span>100 Extrem girighet</span></div>
      <p class="txt">${fngTxt}</p>` : '<p class="muted">Fear &amp; Greed kunde inte hämtas just nu.</p>'}
    <div class="majors">${maj.map(c => `<button class="mj" data-coin="${esc(c.id)}"><div class="s">${c.img ? `<img src="${esc(c.img)}" alt="">` : ''}${esc(c.sym)}</div>
      <div class="p">${money(c.usd)}</div><div class="p2">${money(c.usd, other())}</div><div class="c">${pct(c.chg24)}</div></button>`).join('')}</div>
    <p class="muted small" style="margin:10px 0 0">1 USD = ${fx() ? nf(fx(), 2) : '–'} kr · ${S.liveAt ? 'Live ' + when(S.liveAt, true) : 'Uppdaterat ' + when(d.updated, true)}</p>
  </div>
  ${radarSummary()}
  <div class="sec">🔥 Nytt &amp; hett just nu</div>
  ${hot.length ? hot.map(h => `<div class="card"><div role="button" class="coin" data-coin="${esc(h.c.cg || h.c.id)}">${coinHead(h.c, h.k === 'listing' ? 'Ny på ' + esc((h.c.exs || []).map(x => x.ex).join(' + ')) : '#' + h.c.pos + ' trendar')}</div>
    <div class="chips" style="margin-top:8px">${riskChip(h.c.risk)}<span class="chip">Börsvärde ${big(h.c.mcap)}</span><span class="chip">Volym ${big(h.c.vol)}</span></div>${buyBlock(h.c)}</div>`).join('')
    : '<div class="empty">Inget nytt just nu.</div>'}
  <div class="sec">Snabbval</div>
  <div class="quick"><button class="qb" data-go="botar"><span>🤖</span>Botar</button><button class="qb" data-go="topp"><span>⭐</span>Toppval</button><button class="qb" data-go="nya"><span>🚀</span>Nya coins</button><button class="qb" data-go="lang"><span>📈</span>Långsiktigt</button><button class="qb" data-go="guide"><span>🇸🇪</span>Köpguide Sverige</button></div>
  <div class="sec">Min portfölj</div>${portCard(true)}`;
}

function vToppval() {
  const d = S.data; const W = Object.fromEntries((d.watch || []).map(c => [c.id, c]));
  const card = (c0, why, risk, extraChips) => { const c = withLive(c0); const id = c.cg || c.id;
    return `<div class="card tp"><div role="button" class="coin" data-coin="${esc(id)}">${coinHead(c)}</div>
      ${extraChips ? `<div class="chips" style="margin-top:10px">${extraChips}</div>` : ''}
      <div class="stats"><div class="st"><small>24 h</small><b>${pct(c.chg24)}</b></div><div class="st"><small>7 dagar</small><b>${pct(c.chg7d)}</b></div><div class="st"><small>Börsvärde</small><b>${big(c.mcap)}</b></div></div>
      <p class="txt"><b>Varför den är med:</b> ${why}</p><p class="txt r"><b>Största risken:</b> ${risk}</p>
      ${buyBlock(c, true)}</div>`; };
  const stat = ids => ids.map(id => W[id] ? card(W[id], esc(W[id].why), esc(W[id].risk)) : '').join('');
  const dyn = ((d.toppval || {}).dynamic || []).map(c => {
    const why = c.why_kind === 'intakter'
      ? `Riktiga intäkter: <b style="color:var(--txt)">${big(c.rev30)}</b> senaste 30 dagarna enligt DefiLlama${c.cat ? ' (' + esc(c.cat) + ')' : ''}. Pengarna kommer från riktiga användare.`
      : `Ny på ${esc((c.exs || []).map(x => x.ex).join(' + '))} – börsvärde ${big(c.mcap)} och ${big(c.vol)} i handel senaste dygnet.`;
    const risk = c.risk === 'stor' ? 'Stor och etablerad, men intäkter kan minska snabbt om marknaden blir lugnare.' : c.risk === 'mellan' ? 'Mellanstor och ganska ny – priset kan svänga 30–50 % snabbt.' : 'Liten – kan falla mycket. Satsa bara en liten del.';
    return card(c, why, risk, c.why_kind === 'intakter' ? '<span class="chip c-gold">💰 Starka intäkter</span>' : '<span class="chip c-ex">🏦 Ny börslistning</span>');
  }).join('');
  return `<h2>⭐ Toppval – Seriösa projekt</h2>
  <div class="info">De mest seriösa och granskade projekten med riktiga användare och intäkter. <b>Obs: Inget i krypto är 100 % säkert eller garanterat – bara analys.</b></div>
  <div class="tier"><h3>Bäst som bas (längst historik)</h3><p>Grunden – störst, äldst och mest använda.</p></div>${stat(['bitcoin', 'ethereum'])}
  <div class="tier t-tillvaxt"><h3>Starkast tillväxtval inför 2027</h3><p>Riktig användning och stora ekosystem – mer uppsida, mer svängningar.</p></div>${stat(['solana', 'chainlink', 'jupiter-exchange-solana'])}
  <div class="tier t-liten"><h3>Seriösa nya / starka intäkter just nu</h3><p>Väljs automatiskt: minst 1,5 mn $ i intäkter på 30 dagar eller ny listning på stor börs, minst 100 mn $ börsvärde, riktig handel – aldrig memecoins.</p></div>
  ${dyn || '<div class="empty">Inga coins klarar de hårda kraven just nu.</div>'}
  <p class="muted small" style="margin:8px 2px">Köp hellre lite i taget varje månad. ⭐ = din app (Crypto.com / Phantom).</p>`;
}

function vNya() {
  const d = S.data; const F = [['radar', '📡 Radar'], ['alla', 'Alla'], ['listing', 'Listningar'], ['trending', 'Trendar'], ['defi', 'DeFi']];
  let items = [];
  if (S.filter === 'alla' || S.filter === 'listing') items = items.concat((d.listings || []).map(c => ['listing', c]));
  if (S.filter === 'alla' || S.filter === 'trending') items = items.concat((d.trending || []).map(c => ['trending', c]));
  if (S.filter === 'alla' || S.filter === 'defi') items = items.concat((d.defi || []).map(c => ['defi', c]));
  if (S.filter === 'radar') {
    return `<h2>Nya coins</h2><p class="lead">Lanseringar &amp; listningar – bara riktig data, inget påhittat.</p>
  <div class="warn">⚠️ <b>Nya små coins kan falla till noll på minuter</b> – satsa aldrig stort och koppla aldrig plånboken till TikTok-länkar.</div>
  <div class="pills" id="pills">${F.map(([k, t]) => `<button data-f="${k}" class="${S.filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  ${vRadar()}`;
  }
  const st = d.status || {};
  const srcNote = { listing: `Riktiga listningar från Coinbase, Kraken och Bybit EU · ${when((st.listings || {}).at, true)}`,
    trending: `Mest sökta på CoinGecko senaste dygnet · ${when((st.trending || {}).at, true)}`,
    defi: `Protokoll vars intäkter växt mest senaste 30 dagarna (DefiLlama, minst 1,5 mn $ i intäkter) · ${when((st.defi || {}).at, true)}`,
    alla: `Börslistningar, trender och DeFi med riktiga intäkter · uppdaterat ${when(d.updated, true)}` }[S.filter];
  return `<h2>Nya coins</h2><p class="lead">Lanseringar &amp; listningar – bara riktig data, inget påhittat.</p>
  <div class="warn">⚠️ <b>Nya små coins kan falla till noll på minuter</b> – satsa aldrig stort och koppla aldrig plånboken till TikTok-länkar.</div>
  <div class="pills" id="pills">${F.map(([k, t]) => `<button data-f="${k}" class="${S.filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  <p class="muted small" style="margin:-4px 2px 10px">${srcNote}</p>
  ${items.length ? items.map(([k, c]) => listingCard(c, k)).join('') : '<div class="empty">Inga träffar just nu – källan kan vara tillfälligt nere.</div>'}
  <div class="info">💡 <b>Kommande Coinbase-listningar</b> annonseras först på <a href="https://x.com/CoinbaseMarkets" target="_blank" rel="noopener">Coinbase Markets på X</a> och <a href="https://www.coinbase.com/blog" target="_blank" rel="noopener">Coinbase-bloggen</a>. Kolla alltid att coinen finns i din svenska app innan du köper.</div>`;
}

function watchCard(c0) {
  const c = withLive(c0); const p = pEntry(c.id);
  return `<div class="card"><div role="button" class="coin" data-coin="${esc(c.id)}">${coinHead(c)}
    <div class="stats"><div class="st"><small>24 h</small><b>${pct(c.chg24)}</b></div><div class="st"><small>7 dagar</small><b>${pct(c.chg7d)}</b></div>
    <div class="st"><small>Från toppen</small><b>${c.ath_chg != null ? `<span class="dn">${nf(c.ath_chg, 0)} %</span>` : '–'}</b></div></div>
    <p class="txt"><b>Varför:</b> ${esc(c.why)}</p><p class="txt r"><b>Risk:</b> ${esc(c.risk)}</p>
    ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
    ${p.amt > 0 ? `<div class="own">💼 Du äger ${esc(String(p.amt).replace('.', ','))} ${esc(c.sym)} = ${money(p.amt * c.usd)}</div>` : ''}
    <div class="muted small" style="margin-top:6px">Toppen: ${money(c.ath)}${c.ath_date ? ' (' + when(c.ath_date) + ')' : ''} · Börsvärde ${big(c.mcap)} · Tryck för ⭐ / innehav</div>
  </div>${buyBlock(c)}</div>`;
}
function vLang() {
  const w = (S.data.watch || []).filter(c => !S.favOnly || pEntry(c.id).fav || pEntry(c.id).amt > 0);
  const extra = Object.keys(S.port).filter(id => (S.port[id].fav || S.port[id].amt > 0) && !(S.data.watch || []).some(c => c.id === id));
  return `<h2>Långsiktigt</h2><p class="lead">Bevakningslista i tre risknivåer (research 26 nov 2026) + din egen portfölj.</p>
  ${portCard(false)}
  <div class="seg" id="favSeg"><button data-fo="0" class="${S.favOnly ? '' : 'on'}">Alla</button><button data-fo="1" class="${S.favOnly ? 'on' : ''}">⭐ Mina</button></div>
  ${TIERS.map(t => { const cs = w.filter(c => c.tier === t.id); if (!cs.length) return '';
    return `<div class="tier t-${t.id}"><h3>${t.name}</h3><p>${t.desc}</p></div>${cs.map(watchCard).join('')}`; }).join('')}
  ${extra.length ? `<div class="tier t-tillvaxt"><h3>⭐ Mina övriga coins</h3><p>Coins du stjärnmärkt från Nya coins.</p></div>${extra.map(id => { const c = coin(id); return c ? `<div class="card"><div role="button" class="coin" data-coin="${esc(id)}">${coinHead(c)}${S.port[id].amt > 0 ? `<div class="own">💼 ${esc(String(S.port[id].amt).replace('.', ','))} ${esc(c.sym)} = ${money(S.port[id].amt * c.usd)}</div>` : ''}</div></div>` : ''; }).join('')}` : ''}
  ${S.favOnly && !w.length && !extra.length ? '<div class="empty">Du har inga ⭐ än. Tryck på en coin och välj "Lägg till i Min bevakning".</div>' : ''}
  <p class="muted small" style="margin:8px 2px">Tips: köp hellre lite varje månad än allt på en gång – och lägg aldrig in pengar du inte har råd att se halveras.</p>`;
}

function vGuide() {
  const st = (S.data && S.data.status) || {};
  const SRC = { fx: 'Valutakurs USD/SEK', fng: 'Fear & Greed', watch: 'Kurser (CoinGecko)', listings: 'Börslistningar', trending: 'Trender (CoinGecko)', defi: 'DeFi-intäkter (DefiLlama)', toppval: 'Toppval (strikta filter)', buy: 'Köplänkar (börsernas API:er)' };
  return `<h2>Guide &amp; Säkerhet</h2><p class="lead">Så köper du tryggt från Sverige och hittar nya coins själv.</p>
  <div class="card"><div class="row"><h3>Valuta</h3><span class="muted">1 USD = ${fx() ? nf(fx(), 2) : '–'} kr</span></div>
    <div class="seg" id="curSeg" style="margin-top:10px"><button data-c="SEK" class="${S.cur === 'SEK' ? 'on' : ''}">🇸🇪 SEK</button><button data-c="USD" class="${S.cur === 'USD' ? 'on' : ''}">🇺🇸 USD</button></div>
    <button class="bigbtn" id="liveBtn">↻ Hämta senaste kurser live</button>
    <p class="muted small" style="margin:8px 0 0">${S.liveAt ? 'Senast live: ' + when(S.liveAt, true) + ' (' + ago(S.liveAt) + ')' : 'Live-kurser hämtas direkt från CoinGecko.'}</p></div>

  <div class="sec">⭐ Dina appar</div>
  <div class="card mineapps">
    <div class="ex"><div class="ic">🔷</div><div><b>Crypto.com</b> <span class="chip r-stor">MiCA-licens</span><p>Licens från Malta (MFSA) sedan jan 2025, godkänd för Sverige. Visas först på varje coin som finns där.</p><a href="https://crypto.com/eea" target="_blank" rel="noopener">crypto.com →</a></div></div>
    <div class="ex"><div class="ic">👻</div><div><b>Phantom</b> <span class="chip c-ex">Egen plånbok · Web3</span><p>För Solana-coins via Jupiter – och funkar även för Ethereum, Base och Polygon. Ingen börs: <b>du har själv nycklarna</b>, så skriv aldrig in dina 12/24 ord någonstans.</p><a href="https://phantom.com" target="_blank" rel="noopener">phantom.com →</a> · <a href="https://jup.ag" target="_blank" rel="noopener">jup.ag →</a></div></div>
  </div>
  <div class="sec">Var köper jag tryggt från Sverige?</div>
  <div class="card"><p class="muted" style="margin:0 0 6px">Sedan juli 2026 måste kryptoappar ha EU:s <b>MiCA-licens</b> för att få erbjuda tjänster i Sverige. Dessa har det (utöver Crypto.com):</p>
    <div class="ex"><div class="ic">🔵</div><div><b>Coinbase</b><p>Enklast att börja med. Stort och välkänt, bra iPhone-app.</p><a href="https://www.coinbase.com/sv" target="_blank" rel="noopener">coinbase.com →</a></div></div>
    <div class="ex"><div class="ic">🟣</div><div><b>Kraken</b><p>Stort utbud och låga avgifter (använd Kraken Pro för lägst avgift).</p><a href="https://www.kraken.com" target="_blank" rel="noopener">kraken.com →</a></div></div>
    <div class="ex"><div class="ic">🟠</div><div><b>Bybit EU</b><p>Fler nya coins och Launchpool. Använd <b>EU-appen</b>.</p><a href="https://www.bybit.eu" target="_blank" rel="noopener">bybit.eu →</a></div></div>
    <div class="ex"><div class="ic">🇸🇪</div><div><b>Safello</b><p>Svensk, med BankID och Swish – enkelt för de stora coinsen.</p><a href="https://safello.com/sv" target="_blank" rel="noopener">safello.com →</a></div></div>
    <div class="ex"><div class="ic">🔀</div><div><b>1inch</b> <span class="chip c-ex">Web3 · DEX</span><p>Hittar bästa priset för Ethereum-, Base-, Arbitrum-, Polygon- och BNB-coins som inte finns på börserna. Öppna i Phantom eller Crypto.com Onchain.</p><a href="https://1inch.com/swap" target="_blank" rel="noopener">1inch.com →</a></div></div>
    <div class="warn" style="margin:10px 0 0">🚫 <b>Öppna inte ett nytt Binance-konto från Sverige</b> – de saknar EU-licens här.</div></div>

  <div class="sec">Hur hittar jag nya coins själv?</div>
  <div class="card">
    <div class="ex"><div class="ic">🦎</div><div><b>CoinGecko</b><p>"New Cryptocurrencies" och "Trending". Kolla kontraktsadress och var den handlas.</p><a href="https://www.coingecko.com/en/new-cryptocurrencies" target="_blank" rel="noopener">Nya coins →</a></div></div>
    <div class="ex"><div class="ic">🦙</div><div><b>DefiLlama</b><p>Se om projektet har riktiga användare, avgifter och intäkter – inte bara en snygg video.</p><a href="https://defillama.com/fees" target="_blank" rel="noopener">Intäkter →</a></div></div>
    <div class="ex"><div class="ic">🔵</div><div><b>Coinbase Roadmap</b><p>Coins som Coinbase planerar att lista annonseras på Coinbase Markets (X).</p><a href="https://x.com/CoinbaseMarkets" target="_blank" rel="noopener">Coinbase Markets →</a></div></div>
    <div class="ex"><div class="ic">🟠</div><div><b>Bybit EU</b><p>Officiella listningar och Launchpool för EU.</p><a href="https://announcements.bybit.com/en-EU/?category=new_crypto" target="_blank" rel="noopener">Listningar →</a></div></div>
    <div class="ex"><div class="ic">🔎</div><div><b>RootData</b><p>Se vilka investerare och vilket team som står bakom ett projekt.</p><a href="https://www.rootdata.com" target="_blank" rel="noopener">rootdata.com →</a></div></div>
    <div class="ex"><div class="ic">⚡</div><div><b>DexScreener</b><p>Helt nya coins live på blockkedjan. <span class="dn">Varning: de allra flesta här är bluffar eller går mot noll.</span></p><a href="https://dexscreener.com/new-pairs" target="_blank" rel="noopener">New Pairs →</a></div></div>
  </div>

  <div class="sec">3 säkerhetsregler</div>
  <div class="card"><ol class="rules">
    <li><b>Dubbelkolla kontraktsadressen</b> på CoinGecko – annars kan du köpa en fejk-kopia med samma namn.</li>
    <li><b>Kolla riktig likviditet och användare</b> (volym, börsvärde, intäkter på DefiLlama). Liten volym = svårt att sälja.</li>
    <li><b>Koppla aldrig plånboken</b> till slumpmässiga TikTok-/Telegram-"presales" och skriv aldrig in dina 12/24 hemliga ord någonstans.</li>
  </ol></div>

  <div class="sec">Svensk skatt</div>
  <div class="card"><p style="margin:0;font-size:14px"><b>30 % skatt på vinsten</b> – även när du byter en coin mot en annan. Förluster får dras av till 70 %. Allt deklareras på blankett <b>K4</b> (avsnitt D) hos Skatteverket. Spara dina köp och sälj (exportera från appen) varje år.</p>
    <div class="links2"><a class="lbtn" href="https://www.skatteverket.se/privat/skatter/vardepapper/andratillgangar/kryptovalutor.4.15532c7b1442f256bae11b60.html" target="_blank" rel="noopener">Skatteverket om krypto</a></div></div>

  <div class="sec">Datakällor</div>
  <div class="card srcs">${Object.entries(SRC).map(([k, t]) => { const s = st[k] || {}; return `<div class="pfrow"><span>${t}</span><span class="${s.ok ? 'ok' : 'bad'}">${s.ok ? '✓' : (s.kept ? '⏸ sparad' : '✗')} ${when(s.at, true)}</span></div>`; }).join('')}
    <p class="muted small" style="margin:8px 0 0">Data uppdateras automatiskt flera gånger per dag. Om en källa är upptagen visas senaste fungerande data med sin tid.</p></div>`;
}

/* ---------- sheet (favorit + innehav) ---------- */
function openSheet(id) {
  const c = coin(id); if (!c) return;
  const p = pEntry(id);
  const sh = $('#sheet');
  sh.innerHTML = `<div class="grab"></div>${coinHead(c)}
    <div class="stats"><div class="st"><small>24 h</small><b>${pct(c.chg24)}</b></div><div class="st"><small>7 dagar</small><b>${pct(c.chg7d)}</b></div><div class="st"><small>Börsvärde</small><b>${big(c.mcap)}</b></div></div>
    <button class="favbtn ${p.fav ? 'on' : ''}" id="favT">${p.fav ? '⭐ I Min bevakning' : '☆ Lägg till i Min bevakning'}</button>
    <div class="field"><label for="amtI">Jag äger (antal ${esc(c.sym)})</label><input id="amtI" type="text" inputmode="decimal" placeholder="t.ex. 0,05" value="${p.amt ? String(p.amt).replace('.', ',') : ''}"></div>
    <div class="field"><label for="costI">Köpt för totalt (kr) – valfritt, för vinst/förlust</label><input id="costI" type="text" inputmode="decimal" placeholder="t.ex. 2500" value="${p.cost ? String(p.cost).replace('.', ',') : ''}"></div>
    <p class="muted" id="valP" style="margin:10px 2px 0"></p>
    <button class="bigbtn" id="saveB">Spara</button>
    ${p.amt > 0 || p.fav ? '<button class="bigbtn ghost" id="delB">Ta bort från min portfölj</button>' : ''}
    ${buyBlock(c)}
    <div class="links2"><a class="lbtn" href="${cgUrl(c.cg || c.id, c.sym)}" target="_blank" rel="noopener">🦎 CoinGecko</a><a class="lbtn" href="${llamaUrl(c.slug, c.sym)}" target="_blank" rel="noopener">🦙 DefiLlama</a></div>
    <p class="muted small" style="margin:10px 2px 0">Sparas bara lokalt på din iPhone – ingen inloggning, ingen koppling till någon börs.</p>`;
  const parse = v => { const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? n : 0; };
  const upd = () => { const a = parse($('#amtI').value); $('#valP').innerHTML = a > 0 && c.usd != null ? `Värde just nu: <b>${money(a * c.usd)}</b> (${money(a * c.usd, other())})` : ''; };
  $('#amtI').addEventListener('input', upd); upd();
  const keep = o => { S.port[id] = Object.assign({ sym: c.sym, name: c.name, img: c.img, usd: c.usd }, S.port[id] || {}, o); savePort(); };
  $('#favT').onclick = () => { const on = !pEntry(id).fav; keep({ fav: on }); toast(on ? `${c.sym} tillagd i Min bevakning ⭐` : `${c.sym} borttagen från bevakning`); openSheet(id); render(true); };
  $('#saveB').onclick = () => { keep({ amt: parse($('#amtI').value), cost: parse($('#costI').value), usd: c.usd }); closeSheet(); toast('Sparat ✓'); render(true); };
  const del = $('#delB'); if (del) del.onclick = () => { delete S.port[id]; savePort(); closeSheet(); toast('Borttagen'); render(true); };
  sh.classList.add('show'); $('#sheetBg').classList.add('show');
}
function closeSheet() { $('#sheet').classList.remove('show'); $('#sheetBg').classList.remove('show'); }

/* ---------- render & händelser ---------- */
function render(keepScroll) {
  document.body.classList.toggle('mc-neon', S.view === 'memecoin' || S.view === 'skanna');
  document.body.classList.toggle('bt-neon', S.view === 'botar');
  if (!S.data) return;
  const y = window.scrollY;
  const v = { oversikt: vOversikt, topp: vToppval, nya: vNya, lang: vLang, guide: vGuide, gratis: typeof vGratis === 'function' ? vGratis : vOversikt, memecoin: typeof vMemecoin === 'function' ? vMemecoin : vOversikt, skanna: typeof vSkanna === 'function' ? vSkanna : vOversikt, aigraf: typeof vAigraf === 'function' ? vAigraf : vOversikt, botar: typeof vBotar === 'function' ? vBotar : vOversikt }[S.view] || vOversikt;
  $('#app').innerHTML = v();
  document.querySelectorAll('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  const tb = $('#tabbar'), onb = tb && tb.querySelector('button.on');
  if (onb && tb.scrollWidth > tb.clientWidth) tb.scrollLeft = Math.max(0, onb.offsetLeft - (tb.clientWidth - onb.offsetWidth) / 2);
  $('#curBtn').textContent = S.cur;
  $('#upd').textContent = S.liveAt ? `Live-kurser ${ago(S.liveAt)}` : `Uppdaterat ${when(S.data.updated, true)}`;
  if (keepScroll) window.scrollTo(0, y);
}
const VIEWS = ['oversikt', 'topp', 'nya', 'lang', 'gratis', 'memecoin', 'skanna', 'aigraf', 'botar', 'guide'];
(function () { try { const v = (location.hash || '').replace(/^#/, '').split('/')[0]; if (VIEWS.includes(v)) S.view = v; } catch (e) { /* ignorera */ } })();
function syncHash(v) {
  const want = v === 'oversikt' ? '' : '#' + v;
  if (location.hash !== want) history.replaceState(null, '', location.pathname + location.search + want);
}
function go(v) { S.view = v; LS.set('lk_view', v); syncHash(v); render(); window.scrollTo(0, 0); }
window.addEventListener('hashchange', () => {
  const v = (location.hash || '#oversikt').replace(/^#/, '').split('/')[0] || 'oversikt';
  if (VIEWS.includes(v) && S.view !== v) { S.view = v; LS.set('lk_view', v); render(); window.scrollTo(0, 0); }
});
function setCur(c) { S.cur = c; LS.set('lk_cur', c); render(true); }

document.addEventListener('click', e => {
  const t = e.target;
  const tab = t.closest('#tabbar button'); if (tab) return go(tab.dataset.v);
  const g = t.closest('[data-go]'); if (g) return go(g.dataset.go);
  const f = t.closest('#pills button'); if (f) { S.filter = f.dataset.f; return render(true); }
  const rs = t.closest('#redSeg button'); if (rs) { S.radarRed = rs.dataset.red === '1'; return render(true); }
  if (t.closest('[data-radar]')) { S.filter = 'radar'; return go('nya'); }
  if (t.closest('details')) return;
  const fo = t.closest('#favSeg button'); if (fo) { S.favOnly = fo.dataset.fo === '1'; return render(true); }
  const cs = t.closest('#curSeg button'); if (cs) return setCur(cs.dataset.c);
  if (t.closest('#liveBtn')) return fetchLive(true);
  if (t.closest('a')) return;
  const c = t.closest('[data-coin]'); if (c && !t.closest('#sheet')) return openSheet(c.dataset.coin);
});
$('#refresh').onclick = () => fetchLive(true);
$('#curBtn').onclick = () => setCur(S.cur === 'SEK' ? 'USD' : 'SEK');
$('#sheetBg').onclick = closeSheet;
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (!S.liveAt || Date.now() - new Date(S.liveAt) > 120000)) { loadData().then(() => fetchLive(false)); loadRadar(); }
});
setInterval(() => { if (document.visibilityState === 'visible' && S.data) $('#upd').textContent = S.liveAt ? `Live-kurser ${ago(S.liveAt)}` : `Uppdaterat ${when(S.data.updated, true)}`; }, 30000);

if ('serviceWorker' in navigator) window.addEventListener('load', () => {
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { // ny version tog över -> ladda om en gång så att nya flikar/utseende syns
    if (!hadController || reloaded) return; reloaded = true;
    try { if (sessionStorage.getItem('lk_sw_reload') === '1') return; sessionStorage.setItem('lk_sw_reload', '1'); } catch (e) { /* ignorera */ }
    location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const check = () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', check);
    setInterval(check, 15 * 60000);
  }).catch(() => {});
});
loadData().then(() => fetchLive(false));
loadRadar();
setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - S.radarAt > 300000) loadRadar(); }, 60000);
