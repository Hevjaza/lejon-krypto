/* 🤖 Botar – Hevars fyra pappersbotar (A-3 v2, KOL Watch, Klan-bot, Predict) som neonpanel. ENDAST LÅTSASPENGAR.
   Panelen (HTML/SVG) byggs här i webbläsaren av bots.json, som läggs på grenen bots-data (publish.sh på Grok Bots box) – inte på main.
   Panelen ritas i en shadow-DOM så att dess CSS inte kan påverka (eller påverkas av) de andra flikarna.
   GENERERAD av bot-panel/to_app.py från template.html – ändra inte btBuild() för hand. Inga order, ingen koppling till någon plånbok eller börs. */
'use strict';
const BT_URLS = ['https://raw.githubusercontent.com/Hevjaza/lejon-krypto/bots-data/bots.json'];
const BT_CSS = "\n:host{display:block;--bg:#04060a;--pn:#080c12;--hd:#0c121b;--ln:#18212e;--tx:#c7d2e0;--dim:#5d6a7c;--g:#1dff8e;--r:#ff3b5c;--y:#ffd23f;--o:#ff8a1f;--c:#22d3ee;--b:#3b82f6;--p:#a855f7}\n*{box-sizing:border-box;margin:0;padding:0}\n:host{background:var(--bg);color:var(--tx);font:11px/1.35 ui-monospace,\"SF Mono\",SFMono-Regular,Menlo,Consolas,\"Liberation Mono\",monospace;-webkit-text-size-adjust:100%}\n.bt{padding:6px 0}\nsvg{display:block;width:100%;height:auto;overflow:visible}\n.top{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:stretch;border:1px solid var(--ln);background:linear-gradient(180deg,#0b111a,#06090e);padding:6px 8px}\n.brand{display:flex;gap:8px;align-items:center;min-width:0}\n.logo{width:34px;height:34px;flex:none}\n.brand h1{font-size:15px;letter-spacing:2px;color:#fff;white-space:nowrap}\n.brand h1 span{color:var(--dim);font-weight:400}\n.brand small{display:block;color:var(--dim);font-size:9px;letter-spacing:1px}\n.fake{display:inline-block;margin-top:3px;background:var(--y);color:#000;font-weight:700;font-size:9px;padding:1px 5px;letter-spacing:1px}\n.kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:1px;background:var(--ln);border:1px solid var(--ln)}\n.kpi{background:#070b11;padding:4px 6px;min-width:0}\n.kpi b{display:block;font-size:16px;color:#fff;letter-spacing:.5px;white-space:nowrap}\n.kpi i{font-style:normal;color:var(--dim);font-size:9px;letter-spacing:1px}\n.kpi svg{height:16px;margin-top:2px}\n.clock{display:flex;align-items:center;gap:8px;font-size:26px;color:#fff;letter-spacing:2px;padding:0 4px}\n.clock svg{width:30px;height:30px}\n.clock small{display:block;font-size:9px;color:var(--dim);letter-spacing:1px}\n.ticker{overflow:hidden;border:1px solid var(--ln);border-top:0;background:#05080d;height:20px;position:relative}\n.ticker .in{display:flex;gap:6px;white-space:nowrap;position:absolute;left:0;top:2px;animation:tk 40s linear infinite}\n@keyframes tk{from{transform:translateX(0)}to{transform:translateX(-50%)}}\n.chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--ln);padding:1px 6px;font-size:9px;letter-spacing:.5px;color:var(--tx);background:#0a0f16}\n.chip.g{border-color:#0f5c36;color:var(--g)}.chip.r{border-color:#6b1a28;color:var(--r)}.chip.y{border-color:#6b5a14;color:var(--y)}.chip.c{border-color:#115566;color:var(--c)}.chip.p{border-color:#4b2a73;color:var(--p)}\n.dot{width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 6px currentColor;animation:pl 1.4s ease-in-out infinite}\n@keyframes pl{50%{opacity:.25}}\n.grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}\n.col{display:flex;flex-direction:column;gap:6px;min-width:0}\n.pn{border:1px solid var(--ln);background:var(--pn);min-width:0}\n.pn header{display:flex;align-items:center;gap:10px;background:var(--hd);border-bottom:1px solid var(--ln);padding:4px 6px;height:22px;overflow:hidden}\n.pn header b{color:#fff;letter-spacing:1.5px;font-size:10px;white-space:nowrap}\n.pn header b::before{content:\"\";display:inline-block;width:6px;height:6px;background:var(--y);margin-right:6px;vertical-align:1px}\n.tabs{display:flex;gap:10px;flex:1;overflow:hidden;white-space:nowrap}\n.tabs span{color:#3c4757;font-size:9px;letter-spacing:1px}\n.tabs span.on{color:var(--dim)}\n.live{display:inline-flex;align-items:center;gap:4px;background:var(--y);color:#000;font:700 9px/1 inherit;padding:2px 5px;font-style:normal;letter-spacing:1px}\n.live i{width:5px;height:5px;border-radius:50%;background:#000;animation:pl 1s infinite}\n.live.off{background:#2a3240;color:var(--dim)}\n.pb{padding:6px}\n.row2{display:grid;grid-template-columns:1fr 1fr;gap:6px}\n.row3{display:grid;grid-template-columns:1.25fr .9fr .6fr;gap:6px;align-items:center}\n.sub{color:var(--dim);font-size:9px;letter-spacing:1px;text-transform:uppercase;margin:2px 0 3px}\ntable{width:100%;border-collapse:collapse;font-size:10px}\nth{color:var(--dim);font-weight:400;text-align:left;font-size:9px;letter-spacing:1px;border-bottom:1px solid var(--ln);padding:2px 3px}\ntd{padding:2px 3px;border-bottom:1px solid #0f1620;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:120px}\ntd.n,th.n{text-align:right}\n.gt{color:var(--g)}.rt{color:var(--r)}.yt{color:var(--y)}.dt{color:var(--dim)}.ct{color:var(--c)}.pt{color:var(--p)}.ot{color:var(--o)}\n.badge{display:inline-block;min-width:34px;text-align:center;font-size:9px;font-weight:700;padding:1px 4px;color:#000}\n.st{display:grid;grid-template-columns:auto 1fr auto;gap:6px;align-items:center;padding:2px 0;border-bottom:1px solid #0f1620}\n.feed{height:252px;overflow:hidden;position:relative;mask-image:linear-gradient(180deg,#000 85%,transparent)}\n.feed .in{animation:fd 50s linear infinite}\n@keyframes fd{from{transform:translateY(0)}to{transform:translateY(-50%)}}\n.ev{display:grid;grid-template-columns:52px 38px 1fr 46px;gap:5px;align-items:center;padding:3px 0;border-bottom:1px solid #0f1620;font-size:10px}\n.ev .tg{font-size:8px;font-weight:700;color:#000;padding:1px 3px;text-align:center;overflow:hidden}\n.ev .mb{height:4px;background:#111a25;position:relative}.ev .mb i{position:absolute;left:0;top:0;bottom:0}\n.steps{display:grid;grid-template-columns:repeat(6,1fr);gap:5px}\n.step{border:1px solid var(--ln);background:#060a10;padding:6px 4px;text-align:center;position:relative}\n.step.on{border-color:var(--y);box-shadow:0 0 12px rgba(255,210,63,.25) inset}\n.step svg{width:30px;height:30px;margin:0 auto 4px}\n.step b{display:block;color:#fff;font-size:10px;letter-spacing:1px}\n.step i{display:block;font-style:normal;color:var(--dim);font-size:9px;margin-top:2px}\n.step em{display:block;font-style:normal;font-size:13px;color:var(--g);margin-top:2px}\n.prog{height:3px;background:linear-gradient(90deg,var(--r),var(--o),var(--y),var(--g),var(--c),var(--b),var(--p));margin-bottom:6px;opacity:.8}\n.big{font-size:34px;color:var(--g);letter-spacing:1px;text-shadow:0 0 14px rgba(29,255,142,.45);line-height:1}\n.na{color:var(--dim);font-style:italic}\n.wheel{filter:drop-shadow(0 0 6px rgba(168,85,247,.5));animation:gl 3s ease-in-out infinite}\n@keyframes gl{50%{filter:drop-shadow(0 0 16px rgba(34,211,238,.7))}}\n.spin{transform-origin:150px 150px;animation:sp 30s linear infinite}\n@keyframes sp{to{transform:rotate(360deg)}}\n.flow{stroke-dasharray:4 6;animation:fl 1.2s linear infinite}\n@keyframes fl{to{stroke-dashoffset:-20}}\n.spark polyline{stroke-dasharray:600;stroke-dashoffset:600;animation:dr 2.2s ease-out forwards}\n@keyframes dr{to{stroke-dashoffset:0}}\n.scan{animation:sc 3s linear infinite}\n@keyframes sc{from{transform:translateX(0)}to{transform:translateX(100%)}}\n.legend{display:flex;flex-wrap:wrap;gap:8px;font-size:9px;color:var(--dim);margin-top:3px}\n.legend span::before{content:\"\";display:inline-block;width:8px;height:8px;background:var(--cl);margin-right:4px;vertical-align:-1px}\nfooter{color:var(--dim);font-size:9px;text-align:center;padding:10px 0 20px;letter-spacing:1px}\n .grid{grid-template-columns:1fr}\n .top{grid-template-columns:1fr auto}\n .kpis{grid-column:1/-1;grid-row:2;grid-template-columns:repeat(3,1fr)}\n .clock{font-size:20px}\n .top{grid-template-columns:1fr}\n .clock{grid-row:2;justify-content:space-between;border-top:1px solid var(--ln);padding-top:4px}\n .kpis{grid-row:3}\n .ring text{font-size:15px}\n .brand h1{font-size:12px;letter-spacing:1px}\n .row3{grid-template-columns:1fr 1fr}\n .row3>:first-child{grid-column:1/-1}\n .row2{grid-template-columns:1fr}\n .steps{grid-template-columns:repeat(3,1fr)}\n .kpi b{font-size:14px}\n td{max-width:90px}\n";
const BT = { data: null, at: 0, failAt: 0, shownErr: false, err: null, busy: false, root: null, html: '', htmlKey: '' };

function btBuild(D) {
var B=D.base, T=D.trades;
var B=D.base, T=D.trades;
var C={g:'#1dff8e',r:'#ff3b5c',y:'#ffd23f',o:'#ff8a1f',c:'#22d3ee',b:'#3b82f6',p:'#a855f7',dim:'#5d6a7c',ln:'#18212e',w:'#ffffff'};
var BOTC={'A-3 v2':C.p,'KOL Watch':C.y,'Klan-bot':C.b,'Predict':C.c};
function nf(v,d){return (Math.round(v*Math.pow(10,d))/Math.pow(10,d)).toFixed(d).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,function(){return '\u2009'})}
function sn(v,d){return (v>0?'+':v<0?'\u2212':'')+nf(Math.abs(v),d)}
function pc(v){return v>0?C.g:v<0?C.r:C.dim}
function cl(v){return v>0?'gt':v<0?'rt':'dt'}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function panel(title,tabs,body,live){return '<section class="pn"><header><b>'+title+'</b><span class="tabs">'+tabs.map(function(t,i){return '<span'+(i==0?' class="on"':'')+'>'+t+'</span>'}).join('')+'</span>'+(live?'<em class="live"><i></i>LIVE</em>':'<em class="live off">SNAPSHOT</em>')+'</header><div class="pb">'+body+'</div></section>'}
function spark(v,col,w,h){if(!v||v.length<2)return '<span class="na">saknas</span>';var mn=Math.min.apply(null,v),mx=Math.max.apply(null,v),r=(mx-mn)||1;var p=v.map(function(x,i){return (i*w/(v.length-1)).toFixed(1)+','+(h-2-(x-mn)/r*(h-4)).toFixed(1)}).join(' ');var last=p.split(' ').pop().split(',');return '<svg class="spark" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none"><polyline points="'+p+'" fill="none" stroke="'+col+'" stroke-width="1.4"/><circle cx="'+last[0]+'" cy="'+last[1]+'" r="1.8" fill="'+col+'"><animate attributeName="r" values="1.5;3;1.5" dur="1.4s" repeatCount="indefinite"/></circle></svg>'}
function sum(a){return a.reduce(function(s,x){return s+x},0)}
function cum(a){var s=0;return a.map(function(x){s+=x;return s})}
function arc(cx,cy,r,a0,a1){var x0=cx+r*Math.cos(a0),y0=cy+r*Math.sin(a0),x1=cx+r*Math.cos(a1),y1=cy+r*Math.sin(a1);return 'M'+x0.toFixed(2)+' '+y0.toFixed(2)+' A'+r+' '+r+' 0 '+((a1-a0)>Math.PI?1:0)+' 1 '+x1.toFixed(2)+' '+y1.toFixed(2)}
function seg(cx,cy,r0,r1,a0,a1){var p=function(r,a){return (cx+r*Math.cos(a)).toFixed(2)+' '+(cy+r*Math.sin(a)).toFixed(2)};return 'M'+p(r1,a0)+' A'+r1+' '+r1+' 0 '+((a1-a0)>Math.PI?1:0)+' 1 '+p(r1,a1)+' L'+p(r0,a1)+' A'+r0+' '+r0+' 0 '+((a1-a0)>Math.PI?1:0)+' 0 '+p(r0,a0)+'Z'}
function node(x,y,r,col,label){return '<g><circle cx="'+x+'" cy="'+y+'" r="'+(r+5)+'" fill="'+col+'" opacity=".12"><animate attributeName="r" values="'+(r+3)+';'+(r+9)+';'+(r+3)+'" dur="2.6s" repeatCount="indefinite"/></circle><circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#05080d" stroke="'+col+'" stroke-width="2"/><circle cx="'+x+'" cy="'+y+'" r="'+(r*0.42)+'" fill="'+col+'"/>'+(label?'<text x="'+x+'" y="'+(y+r+12)+'" fill="#c7d2e0" font-size="10" text-anchor="middle">'+esc(label)+'</text>':'')+'</g>'}

// ---------- derived numbers
var sol=T.filter(function(t){return t.unit=='SOL'}), usd=T.filter(function(t){return t.unit=='USDC'});
var wins=T.filter(function(t){return t.pnl>0}).length;
var solPnl=sum(sol.map(function(t){return t.pnl})), usdPnl=sum(usd.map(function(t){return t.pnl}));
var a3=B.a3,kol=B.kol,pp=B.pp,kl=B.klan;function cv(c){return (c||[]).map(function(x){return Array.isArray(x)?x[1]:x})}a3.curve=cv(a3.curve);kol.curve=cv(kol.curve);pp.curve=cv(pp.curve);
var procs=D.procs, pmap={};procs.forEach(function(p){pmap[p.name]=p});
var bots=[
 {n:'A-3 v2',run:pmap['A-3 LOOP']&&pmap['A-3 LOOP'].run,pnl:a3.real,unr:a3.unreal,unit:'SOL',tr:a3.closed,w:a3.wins,bal:a3.eq0+a3.real+a3.unreal,eq0:a3.eq0,open:a3.open.length},
 {n:'KOL Watch',run:pmap['KOL WATCH']&&pmap['KOL WATCH'].run,pnl:kol.real,unr:0,unit:'SOL',tr:kol.closed,w:kol.wins,bal:kol.equity,eq0:kol.eq0,open:kol.open||0},
 {n:'Klan-bot',run:pmap['KLAN-BOT']&&pmap['KLAN-BOT'].run,pnl:0,unr:0,unit:'SOL',tr:0,w:0,bal:kl.cash,eq0:3,open:kl.open},
 {n:'Predict',run:pmap['PREDICT']&&pmap['PREDICT'].run,pnl:pp.real,unr:0,unit:'USDC',tr:pp.closed,w:pp.wins,bal:pp.cash,eq0:pp.eq0,open:pp.open.length}];
var nRun=bots.filter(function(b){return b.run}).length, nOpen=sum(bots.map(function(b){return b.open}));
var wr=T.length?wins/T.length:0;
function age(s){if(s==null)return 'saknas';if(s<90)return s+' s';if(s<5400)return Math.round(s/60)+' min';return Math.round(s/3600)+' h'}

// ---------- TOP
var logo='<svg class="logo" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="'+C.g+'" stroke-width="2"/><circle cx="20" cy="20" r="11" fill="none" stroke="'+C.c+'" stroke-width="1" stroke-dasharray="3 3" class="spin" style="transform-origin:20px 20px"/><circle cx="20" cy="20" r="5" fill="'+C.g+'"><animate attributeName="opacity" values="1;.4;1" dur="1.6s" repeatCount="indefinite"/></circle></svg>';
function kpi(label,val,cls,sp){return '<div class="kpi"><i>'+label+'</i><b class="'+(cls||'')+'">'+val+'</b>'+(sp||'')+'</div>'}
var cnt=T.map(function(_,i){return i+1});
var wrS=(function(){var w=0;return T.map(function(t,i){if(t.pnl>0)w++;return w/(i+1)})})();
var top='<div class="top"><div class="brand">'+logo+'<div><h1>LEJON TRADING DESK <span>// PAPPERHANDEL</span></h1><small>UPPDATERAD '+esc(D.gen)+' · SVENSK TID</small><span class="fake">LÅTSASPENGAR</span></div></div>'+
'<div class="kpis">'+
kpi('AFFÄRER',T.length,'',spark(cnt,C.c,100,16))+
kpi('VINSTANDEL',Math.round(wr*100)+' %','',spark(wrS,C.y,100,16))+
kpi('SOL-PNL',sn(solPnl,3),cl(solPnl),spark(cum(sol.map(function(t){return t.pnl})),pc(solPnl),100,16))+
kpi('USDC-PNL',sn(usdPnl,2),cl(usdPnl),spark([0].concat(cum(usd.map(function(t){return t.pnl}))),pc(usdPnl),100,16))+
kpi('BOTAR IGÅNG',nRun+'/4',nRun==4?'gt':'yt','<svg viewBox="0 0 100 16"><g>'+bots.map(function(b,i){return '<rect x="'+(i*25+1)+'" y="4" width="22" height="8" fill="'+(b.run?BOTC[b.n]:'#222')+'"><animate attributeName="opacity" values="1;.5;1" dur="'+(1.2+i*.3)+'s" repeatCount="indefinite"/></rect>'}).join('')+'</g></svg>')+
kpi('ÖPPNA POS.',nOpen,'',spark(a3.curve.concat([a3.eq0+a3.real+a3.unreal]),C.p,100,16))+
'</div><div class="clock"><svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="13" fill="none" stroke="'+C.ln+'" stroke-width="3"/><path id="cka" d="" fill="none" stroke="'+C.y+'" stroke-width="3" stroke-linecap="round"/></svg><div><span id="clk">--:--:--</span><small>STOCKHOLM</small></div></div></div>';
var chips=procs.map(function(p){return '<span class="chip '+(p.run?'g':'r')+'"><span class="dot"></span>'+p.name+' · '+(p.run?'KÖR':'STOPP')+' · '+age(p.age)+'</span>'}).join('')+
'<span class="chip y">X-TREND '+esc(D.xgen||'saknas')+'</span>'+
(T.length?'<span class="chip '+(T[T.length-1].pnl>0?'g':'r')+'">SENASTE: '+esc(T[T.length-1].bot)+' '+esc(T[T.length-1].sym)+' '+sn(T[T.length-1].pnl,T[T.length-1].unit=='SOL'?4:2)+' '+T[T.length-1].unit+'</span>':'')+
'<span class="chip c">A-3 KANDIDATER '+(D.a3tot?nf(D.a3tot.candidates,0):'saknas')+'</span><span class="chip p">KLAN '+kl.wallets+' PLÅNBÖCKER</span><span class="chip y">PAPPERHANDEL · LÅTSASPENGAR</span>';
var ticker='<div class="ticker"><div class="in">'+chips+chips+'</div></div>';

// ---------- STATE CIRCUIT
var stRows=procs.map(function(p){return '<div class="st"><span class="badge" style="background:'+(p.run?C.g:C.r)+'">'+(p.run?'KÖR':'STOPP')+'</span><span>'+p.name+'</span><span class="dt">puls '+age(p.age)+'</span></div>'}).join('');
var last9=T.slice(-9);
var cube=(function(){var s='',w=22,h=12;var order=[];for(var i=0;i<3;i++)for(var j=0;j<3;j++)order.push([i,j]);
 order.forEach(function(ij,k){var t=last9[k];var i=ij[0],j=ij[1];var x=60+(i-j)*w,y=20+(i+j)*h;var col=t?pc(t.pnl):'#1a2230';var hh=t?Math.max(5,Math.min(30,Math.abs(t.pnl)/(t.stake||1)*60)):3;
  s+='<g><path d="M'+x+' '+(y-hh)+' l'+w+' '+h+' l-'+w+' '+h+' l-'+w+' -'+h+'z" fill="'+col+'"/><path d="M'+(x-w)+' '+(y-hh+h)+' l'+w+' '+h+' v'+hh+' l-'+w+' -'+h+'z" fill="'+col+'" opacity=".55"/><path d="M'+x+' '+(y-hh+2*h)+' l'+w+' -'+h+' v'+hh+' l-'+w+' '+h+'z" fill="'+col+'" opacity=".3"/></g>'});
 return '<svg viewBox="0 0 120 100" style="max-height:150px">'+s+'</svg>'})();
var used=nOpen,cap=a3.maxopen||20;
var gauge='<svg viewBox="0 0 80 70"><path d="'+arc(40,40,28,Math.PI*0.8,Math.PI*2.2)+'" stroke="'+C.ln+'" stroke-width="7" fill="none"/><path d="'+arc(40,40,28,Math.PI*0.8,Math.PI*0.8+Math.PI*1.4*Math.max(0.02,used/cap))+'" stroke="'+C.c+'" stroke-width="7" fill="none"/><text x="40" y="44" fill="#fff" font-size="13" text-anchor="middle">'+used+'/'+cap+'</text><text x="40" y="66" fill="'+C.dim+'" font-size="7" text-anchor="middle">ÖPPNA A-3 PLATSER</text></svg>';
var days=D.days, dl=D.daily;
var area=(function(){var W=600,H=110,P=18;var botsA=['A-3 v2','KOL Watch','Predict'],cols=[C.g,C.r,C.b];
 if(days.length<2)return '<span class="na">saknas</span>';
 var st=days.map(function(d){var acc=0;return botsA.map(function(b){var v=(dl[b]&&dl[b][d])?dl[b][d][0]:0;acc+=v;return acc})});
 var mx=Math.max.apply(null,st.map(function(r){return r[2]}))||1;var X=function(i){return P+i*(W-2*P)/(days.length-1)},Y=function(v){return H-14-v/mx*(H-24)};
 var s='';for(var k=2;k>=0;k--){var up=days.map(function(_,i){return X(i)+','+Y(st[i][k])}).join(' ');var lo=days.map(function(_,i){return X(i)+','+Y(k?st[i][k-1]:0)}).reverse().join(' ');s+='<polygon points="'+up+' '+lo+'" fill="'+cols[k]+'" opacity=".75"/>'}
 days.forEach(function(d,i){s+='<text x="'+X(i)+'" y="'+(H-2)+'" fill="'+C.dim+'" font-size="9" text-anchor="middle">'+d+'</text><text x="'+X(i)+'" y="'+(Y(st[i][2])-3)+'" fill="#fff" font-size="9" text-anchor="middle">'+st[i][2]+'</text>'});
 return '<svg viewBox="0 0 '+W+' '+H+'">'+s+'</svg><div class="legend"><span style="--cl:'+C.g+'">A-3 v2</span><span style="--cl:'+C.r+'">KOL Watch</span><span style="--cl:'+C.b+'">Predict</span><span>stängda affärer per dag</span></div>'})();
function bars(items,W,H,fmt){var mx=Math.max.apply(null,items.map(function(x){return Math.abs(x.v)}))||1;var bw=(W-10)/items.length;var mid=H/2;var s='<line x1="0" x2="'+W+'" y1="'+mid+'" y2="'+mid+'" stroke="'+C.ln+'"/>';
 items.forEach(function(x,i){var h=Math.abs(x.v)/mx*(mid-20);var y=x.v>=0?mid-h:mid;s+='<rect x="'+(5+i*bw+bw*0.15)+'" y="'+y+'" width="'+(bw*0.7)+'" height="'+Math.max(1,h)+'" fill="'+(x.c||pc(x.v))+'"/><text x="'+(5+i*bw+bw/2)+'" y="'+(H-1)+'" fill="'+C.dim+'" font-size="8" text-anchor="middle">'+esc(x.l)+'</text><text x="'+(5+i*bw+bw/2)+'" y="'+(x.v>=0?y-2:y+h+8)+'" fill="#c7d2e0" font-size="8" text-anchor="middle">'+fmt(x.v)+'</text>'});
 return '<svg viewBox="0 0 '+W+' '+H+'">'+s+'</svg>'}
var dayPnl=days.map(function(d){var v=0;['A-3 v2','KOL Watch'].forEach(function(b){if(dl[b]&&dl[b][d])v+=dl[b][d][1]});return {l:d,v:v}});
var at=D.a3tot;
var funnel=at?(function(){var it=[['Kandidater',at.candidates,C.c],['Granskade',at.gated,C.b],['Godkända',at.clear,C.g],['Stoppade',at.kill,C.r],['Hoppade',at.skip,C.y],['Köp',at.buys,C.p]];var s='';var mx=Math.log10(at.candidates+1);
 it.forEach(function(x,i){var w=Math.log10(x[1]+1)/mx*170;s+='<text x="0" y="'+(i*13+9)+'" fill="'+C.dim+'" font-size="8">'+x[0]+'</text><rect x="52" y="'+(i*13+2)+'" width="'+w.toFixed(1)+'" height="8" fill="'+x[2]+'"/><text x="'+(56+w)+'" y="'+(i*13+9)+'" fill="#fff" font-size="8">'+nf(x[1],0)+'</text>'});return '<svg viewBox="0 0 260 80">'+s+'</svg>'})():'<span class="na">saknas</span>';
var P1=panel('STATE CIRCUIT',['PROCESSER','KUB','PLATSER','FLÖDE'],
 '<div class="row3"><div>'+stRows+'</div><div>'+cube+'<div class="sub" style="text-align:center">SENASTE 9 AFFÄRER</div></div><div>'+gauge+'</div></div>'+
 '<div class="sub">STÄNGDA AFFÄRER PER DAG</div>'+area+
 '<div class="row2" style="margin-top:6px"><div><div class="sub">SOL-PNL PER DAG (A-3 + KOL)</div>'+bars(dayPnl,260,80,function(v){return sn(v,3)})+'</div><div><div class="sub">A-3 V2 TRATT (LOG-SKALA)</div>'+funnel+'</div></div>',nRun>0);

// ---------- AGENT BUS
var wheel=(function(){var cx=150,cy=150,s='';var n=bots.length;
 for(var t=0;t<72;t++){var a=t/72*Math.PI*2;var h=6+((t*37)%11);s+='<line x1="'+(cx+118*Math.cos(a))+'" y1="'+(cy+118*Math.sin(a))+'" x2="'+(cx+(118+h)*Math.cos(a))+'" y2="'+(cy+(118+h)*Math.sin(a))+'" stroke="'+C.ln+'" stroke-width="2"/>'}
 bots.forEach(function(b,i){var a0=-Math.PI/2+i*2*Math.PI/n+0.03,a1=-Math.PI/2+(i+1)*2*Math.PI/n-0.03;var am=(a0+a1)/2;
  s+='<path d="'+seg(cx,cy,58,112,a0,a1)+'" fill="'+BOTC[b.n]+'" opacity="'+(b.run?.85:.25)+'"/>';
  s+='<path d="'+seg(cx,cy,114,120,a0,a1)+'" fill="'+pc(b.pnl)+'"/>';
  var share=b.tr/(Math.max(1,Math.max.apply(null,bots.map(function(x){return x.tr}))));
  s+='<path d="'+seg(cx,cy,58,58+54*share,a0+0.08,a1-0.08)+'" fill="#000" opacity=".35"/>';
  s+='<text x="'+(cx+85*Math.cos(am))+'" y="'+(cy+85*Math.sin(am)-3)+'" fill="#000" font-size="11" font-weight="700" text-anchor="middle">'+b.n+'</text><text x="'+(cx+85*Math.cos(am))+'" y="'+(cy+85*Math.sin(am)+10)+'" fill="#000" font-size="10" text-anchor="middle">'+sn(b.pnl,b.unit=='SOL'?3:1)+' '+b.unit+'</text>'});
 s+='<circle cx="150" cy="150" r="52" fill="#04060a" stroke="'+C.ln+'"/><circle cx="150" cy="150" r="44" fill="none" stroke="'+C.c+'" stroke-dasharray="2 5" class="spin"/><text x="150" y="146" fill="#fff" font-size="14" text-anchor="middle" font-weight="700">'+nRun+'/4</text><text x="150" y="162" fill="'+C.dim+'" font-size="9" text-anchor="middle">BOTAR KÖR</text>';
 return '<svg class="wheel" viewBox="0 0 300 300">'+s+'</svg>'})();
var evs=[];
T.forEach(function(t){evs.push({ts:t.ex,tm:t.exL,tag:t.bot=='A-3 v2'?'A-3':t.bot=='KOL Watch'?'KOL':'PRED',col:BOTC[t.bot],txt:'SÄLJ '+t.sym+' '+sn(t.pnl,t.unit=='SOL'?4:2)+' '+t.unit,v:t.pnl/(t.stake||1),c:pc(t.pnl)})});
D.dec.forEach(function(d){var col=d.k=='KÖP'?C.p:d.k=='STOPP'?C.r:d.k=='HOPPA'?C.y:d.k=='GODKÄND'?C.b:C.o;evs.push({ts:d.ts,tm:d.d+' '+d.t,tag:d.k,col:col,txt:d.sym+' · '+d.why+(d.xt?' · X:'+d.xt:''),v:null,c:col})});
evs.sort(function(a,b){return a.ts<b.ts?1:-1});evs=evs.slice(0,26);
var feedRows=evs.map(function(e){return '<div class="ev"><span class="tg" style="background:'+e.col+'">'+esc(e.tag)+'</span><span class="dt">'+esc(e.tm.slice(-5))+'</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(e.txt)+'</span><span class="mb"><i style="width:'+(e.v==null?30:Math.min(100,Math.abs(e.v)*100))+'%;background:'+e.c+'"></i></span></div>'}).join('');
var whyC={};sol.forEach(function(t){var k=t.why||'?';k=k.indexOf('STOP')==0||k=='SL'?'Stop-loss':k.indexOf('TP')==0?'Vinstmål':k=='TIME'?'Tidsstopp':k=='TOP10-SELL'?'Topp-10 sålde':k;whyC[k]=(whyC[k]||0)+1});
var whyItems=Object.keys(whyC).map(function(k){return {l:k,v:whyC[k],c:k=='Stop-loss'?C.r:k=='Vinstmål'?C.g:k=='Tidsstopp'?C.y:C.c}});
var rsItems=kl.signals?D.klan.reasons.map(function(r,i){return {l:r[0].replace('Marknadsvärde','Mcap').replace('Inga kända inköpspriser','Okänt köppris'),v:r[1],c:[C.b,C.o,C.dim][i]||C.dim}}):[];
function hbars(items,W){var mx=Math.max.apply(null,items.map(function(x){return x.v}))||1;var s='';items.forEach(function(x,i){var w=x.v/mx*(W-120);s+='<text x="0" y="'+(i*14+10)+'" fill="'+C.dim+'" font-size="9">'+esc(x.l)+'</text><rect x="92" y="'+(i*14+3)+'" width="'+Math.max(2,w)+'" height="8" fill="'+x.c+'"/><text x="'+(96+w)+'" y="'+(i*14+10)+'" fill="#fff" font-size="9">'+x.v+'</text>'});return '<svg viewBox="0 0 '+W+' '+(items.length*14+2)+'">'+s+'</svg>'}
var P2=panel('AGENT BUS',['HÄNDELSER','BOTAR','UTGÅNGAR','KLAN'],
 '<div class="row2"><div>'+wheel+'<div class="legend">'+bots.map(function(b){return '<span style="--cl:'+BOTC[b.n]+'">'+b.n+' '+b.tr+' aff.</span>'}).join('')+'</div></div><div><div class="sub">HÄNDELSEFLÖDE (A-3 BESLUT + AFFÄRER)</div><div class="feed"><div class="in">'+feedRows+feedRows+'</div></div></div></div>'+
 '<div class="row2" style="margin-top:6px"><div><div class="sub">UTGÅNGAR SOL-AFFÄRER</div>'+hbars(whyItems,300)+'</div><div><div class="sub">KLAN: VARFÖR INGEN AFFÄR ('+kl.signals+' SIGNALER)</div>'+(rsItems.length?hbars(rsItems,300):'<span class="na">saknas</span>')+'</div></div>',nRun>0);

// ---------- EXECUTION CYCLE
function icon(col,g){return '<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="13" fill="'+col+'" opacity=".18"/><circle cx="15" cy="15" r="10" fill="none" stroke="'+col+'" stroke-width="2"/>'+g+'</svg>'}
var a3open=bots[0].open;
var steps=[
 ['SKANNA',at?nf(at.candidates,0):'saknas','kandidater',C.c,'<circle cx="15" cy="15" r="3" fill="'+C.c+'"/>'],
 ['FILTRERA',at?nf(at.gated,0):'saknas',at?('stopp '+at.kill+' · hoppa '+at.skip):'',C.b,'<path d="M9 10h12l-4 6v4l-4 2v-6z" fill="'+C.b+'"/>'],
 ['KÖP',at?nf(at.buys,0):'saknas','pappersköp',C.p,'<path d="M15 9v12M9 15h12" stroke="'+C.p+'" stroke-width="2.5"/>'],
 ['HÅLL',String(a3open),'öppna nu',C.y,'<rect x="10" y="10" width="10" height="10" fill="'+C.y+'"/>'],
 ['SÄLJ',String(a3.closed),'stängda',C.r,'<path d="M9 15h12" stroke="'+C.r+'" stroke-width="2.5"/>'],
 ['LOGGA',String(at?at.runs:'saknas'),'körningar',C.g,'<path d="M10 16l3 3 7-8" stroke="'+C.g+'" stroke-width="2.5" fill="none"/>']];
var P3=panel('EXECUTION CYCLE',['A-3 V2','STEG','STATUS'],'<div class="prog"></div><div class="steps">'+steps.map(function(s){return '<div class="step'+(s[0]=='HÅLL'&&a3open>0?' on':'')+'">'+icon(s[3],s[4])+'<b>'+s[0]+'</b><em style="color:'+s[3]+'">'+s[1]+'</em><i>'+s[2]+'</i></div>'}).join('')+'</div>',pmap['A-3 LOOP']&&pmap['A-3 LOOP'].run);

// ---------- THE RING
var ring=(function(){var W=600,H=300,cx=300,cy=150,s='<defs><filter id="glw"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><radialGradient id="cg"><stop offset="0" stop-color="#e8fff4"/><stop offset=".7" stop-color="#9df5cf"/><stop offset="1" stop-color="#1dff8e" stop-opacity=".2"/></radialGradient></defs>';
 for(var k=0;k<3;k++)s+='<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+(120+k*45)+'" ry="'+(60+k*28)+'" fill="none" stroke="'+C.ln+'" stroke-dasharray="1 4"/>';
 var pos=[[90,70],[510,70],[110,240],[490,235]];
 bots.forEach(function(b,i){var p=pos[i];var col=pc(b.pnl);var mx=(p[0]+cx)/2,my=p[1]<cy?p[1]-40:p[1]+40;
  s+='<path d="M'+p[0]+' '+p[1]+' Q'+mx+' '+my+' '+cx+' '+cy+'" stroke="'+col+'" stroke-width="2.5" fill="none" filter="url(#glw)" opacity=".85"/><path d="M'+p[0]+' '+p[1]+' Q'+mx+' '+my+' '+cx+' '+cy+'" stroke="#fff" stroke-width="1" fill="none" class="flow" opacity=".6"/>';
  for(var j=0;j<Math.min(b.tr,20);j++){var a=j/Math.max(1,Math.min(b.tr,20))*Math.PI*2;s+='<circle cx="'+(p[0]+30*Math.cos(a))+'" cy="'+(p[1]+30*Math.sin(a))+'" r="1.8" fill="'+BOTC[b.n]+'" opacity=".8"/>'}
  s+=node(p[0],p[1],17,BOTC[b.n],'');
  s+='<text x="'+p[0]+'" y="'+(p[1]+(p[1]<cy?-38:48))+'" fill="#fff" font-size="11" text-anchor="middle">'+b.n+'</text><text x="'+p[0]+'" y="'+(p[1]+(p[1]<cy?-26:60))+'" fill="'+col+'" font-size="10" text-anchor="middle">'+sn(b.pnl,b.unit=='SOL'?4:2)+' '+b.unit+' · '+b.tr+' aff.</text>'});
 s+='<circle cx="'+cx+'" cy="'+cy+'" r="58" fill="url(#cg)" opacity=".18"><animate attributeName="r" values="52;64;52" dur="3s" repeatCount="indefinite"/></circle><circle cx="'+cx+'" cy="'+cy+'" r="44" fill="url(#cg)"/><text x="'+cx+'" y="'+(cy-2)+'" fill="#04130b" font-size="13" font-weight="700" text-anchor="middle">LEJON</text><text x="'+cx+'" y="'+(cy+13)+'" fill="#04130b" font-size="9" text-anchor="middle">PAPPER</text>';
 return '<svg class="ring" viewBox="0 0 '+W+' '+H+'">'+s+'</svg>'})();
var P4=panel('THE RING',['BOTAR','LÄNKAR','PNL'],ring+'<div class="legend"><span style="--cl:'+C.g+'">länk grön = vinst</span><span style="--cl:'+C.r+'">röd = förlust</span><span style="--cl:'+C.dim+'">grå = ingen affär än</span></div>',nRun>0);

// ---------- MODEL BOOK
var book=sol.slice().reverse().slice(0,14);
var P5=panel('MODEL BOOK',['AFFÄRSBOK','A-3 V2','KOL WATCH'],'<table><tr><th>BOT</th><th>MYNT</th><th>KÖPT</th><th>SÅLD</th><th>UTGÅNG</th><th class="n">PNL SOL</th><th class="n">%</th></tr>'+book.map(function(t){var p=t.pnl/(t.stake||1)*100;return '<tr><td style="color:'+BOTC[t.bot]+'">'+(t.bot=='A-3 v2'?'A-3':'KOL')+'</td><td class="'+(t.pnl>0?'gt':'')+'">'+esc(t.sym)+'</td><td class="dt">'+t.entL+'</td><td class="dt">'+t.exL+'</td><td class="dt">'+esc(t.why)+'</td><td class="n '+cl(t.pnl)+'">'+sn(t.pnl,4)+'</td><td class="n '+cl(t.pnl)+'">'+sn(p,0)+'</td></tr>'}).join('')+'</table>'+
 (a3.open.length?'<div class="sub" style="margin-top:6px">ÖPPNA A-3 POSITIONER</div><table>'+a3.open.map(function(o){return '<tr><td class="yt">'+esc(o[0])+'</td><td class="dt">köpt '+o[1]+'</td><td class="n">'+nf(o[2],3)+'×</td><td class="n '+cl(o[3])+'">'+sn(o[3],4)+' SOL</td></tr>'}).join('')+'</table>':''),true);

// ---------- DECISION TRACE
var trace=(function(){var dd=D.dec.slice(-40);if(!dd.length)return '<span class="na">saknas</span>';var W=600,H=120;var t0=Date.parse(dd[0].ts),t1=Date.parse(dd[dd.length-1].ts);var span=Math.max(1,t1-t0);
 var lanes=['KÖP','GODKÄND','HOPPA','STOPP','NEKAT'],lc=[C.p,C.b,C.y,C.r,C.o];var s='';
 lanes.forEach(function(l,i){s+='<text x="0" y="'+(i*20+14)+'" fill="'+C.dim+'" font-size="9">'+l+'</text><line x1="62" x2="'+W+'" y1="'+(i*20+10)+'" y2="'+(i*20+10)+'" stroke="#0f1620"/>'});
 var lastX={};dd.forEach(function(d){var i=lanes.indexOf(d.k);if(i<0)return;var x=62+(Date.parse(d.ts)-t0)/span*(W-120);var bw=Math.max(14,d.sym.length*6+6);s+='<rect x="'+x.toFixed(1)+'" y="'+(i*20+3)+'" width="'+bw+'" height="14" fill="'+lc[i]+'" opacity=".85"/>';if(lastX[i]==null||x-lastX[i]>bw+2){s+='<text x="'+(x+3).toFixed(1)+'" y="'+(i*20+13)+'" fill="#000" font-size="8" font-weight="700">'+esc(d.sym.slice(0,10))+'</text>';lastX[i]=x}});
 s+='<text x="62" y="'+(H-4)+'" fill="'+C.dim+'" font-size="8">'+dd[0].d+' '+dd[0].t+'</text><text x="'+W+'" y="'+(H-4)+'" fill="'+C.dim+'" font-size="8" text-anchor="end">'+dd[dd.length-1].d+' '+dd[dd.length-1].t+'</text>';
 return '<svg viewBox="0 0 '+W+' '+H+'">'+s+'</svg>'})();
var strip=(function(){var r=D.runs;if(!r.length)return '';var W=600,H=46;var mx=Math.max.apply(null,r.map(function(x){return x[1]}))||1;var bw=W/r.length;var s='';r.forEach(function(x,i){var h=x[1]/mx*(H-12);s+='<rect x="'+(i*bw).toFixed(2)+'" y="'+(H-10-h).toFixed(1)+'" width="'+(bw*0.8).toFixed(2)+'" height="'+h.toFixed(1)+'" fill="hsl('+Math.round(i/r.length*300)+',95%,58%)"'+(x[6]>0?' stroke="#fff"':'')+'/>'});
 s+='<text x="0" y="'+H+'" fill="'+C.dim+'" font-size="8">'+r[0][0]+'</text><text x="'+W+'" y="'+H+'" fill="'+C.dim+'" font-size="8" text-anchor="end">'+r[r.length-1][0]+' · '+r.length+' körningar, höjd = kandidater, vit kant = köp</text>';return '<svg viewBox="0 0 '+W+' '+H+'">'+s+'</svg>'})();
var P6=panel('DECISION TRACE',['A-3 BESLUT','FILTER','KÖRNINGAR'],trace+strip,pmap['A-3 LOOP']&&pmap['A-3 LOOP'].run);

// ---------- ENTANGLEMENT MAP
var ent=(function(){var K=D.klan,W=600,H=330,cx=300,cy=165,s='';var wl=K.wallets;var mints=Object.keys(K.tokens);var tc=[C.r,C.y,C.g,C.p,C.o,C.c];
 var linked={};K.links.forEach(function(l){(linked[l[1]]=linked[l[1]]||[]).push(l[0])});
 var used={};var tokPos={};mints.forEach(function(m,i){var a=-Math.PI/2+i*2*Math.PI/Math.max(1,mints.length);tokPos[m]=[cx+95*Math.cos(a),cy+80*Math.sin(a),a,tc[i%tc.length]]});
 var free=wl.filter(function(w){return !K.links.some(function(l){return l[0]==w.a})});
 free.forEach(function(w,i){var a=i/free.length*Math.PI*2+0.3;var r=150+((i*7)%3)*8;var x=cx+r*1.35*Math.cos(a),y=cy+r*0.68*Math.sin(a);s+='<line x1="'+cx+'" y1="'+cy+'" x2="'+x.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="'+C.b+'" stroke-opacity=".08"/><circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="3" fill="'+C.b+'" opacity=".55"/>'});
 mints.forEach(function(m){var p=tokPos[m];var ws=linked[m]||[];s+='<line x1="'+cx+'" y1="'+cy+'" x2="'+p[0]+'" y2="'+p[1]+'" stroke="'+p[3]+'" stroke-width="2" class="flow"/>';
  ws.forEach(function(wa,j){var a=p[2]+(j-(ws.length-1)/2)*0.55;var x=p[0]+70*Math.cos(a)*1.3,y=p[1]+55*Math.sin(a);var nm=(wl.filter(function(w){return w.a==wa})[0]||{}).n||wa.slice(0,4);s+='<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+x.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="'+p[3]+'" stroke-opacity=".7"/><circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="5" fill="'+p[3]+'"><animate attributeName="opacity" values="1;.5;1" dur="'+(1.5+j*.4)+'s" repeatCount="indefinite"/></circle><text x="'+x.toFixed(1)+'" y="'+(y+14).toFixed(1)+'" fill="#c7d2e0" font-size="8" text-anchor="middle">'+esc(nm)+'</text>'});
  s+=node(p[0],p[1],10,p[3],'');s+='<text x="'+p[0]+'" y="'+(p[1]-15)+'" fill="#fff" font-size="10" text-anchor="middle" font-weight="700">'+esc(K.tokens[m])+'</text>'});
 s+=node(cx,cy,20,C.p,'')+'<text x="'+cx+'" y="'+(cy+4)+'" fill="#fff" font-size="10" text-anchor="middle" font-weight="700">'+wl.length+'</text>';
 return '<svg viewBox="0 0 '+W+' '+H+'">'+s+'</svg><div class="legend"><span style="--cl:'+C.p+'">mitten = klanen ('+wl.length+' plånböcker)</span><span style="--cl:'+C.b+'">blå = utan gemensamt mynt just nu</span><span>färgade kluster = mynt som minst 3 plånböcker håller ('+mints.length+' st)</span></div>'})();
var P7=panel('ENTANGLEMENT MAP',['KLAN-BOT','PLÅNBÖCKER','MYNT'],ent,pmap['KLAN-BOT']&&pmap['KLAN-BOT'].run);

// ---------- CORE MODEL
var gantt=(function(){var tr=sol.slice(-16);if(!tr.length)return '';var W=300,s='';var mx=Math.log10(Math.max.apply(null,tr.map(function(t){return t.hold_h*60}))+1);
 tr.forEach(function(t,i){var w=Math.max(3,Math.log10(t.hold_h*60+1)/mx*(W-90));var off=(i*13)%40;s+='<text x="0" y="'+(i*11+8)+'" fill="'+C.dim+'" font-size="7">'+esc(t.sym.slice(0,9))+'</text><rect x="'+(56+off*0.3)+'" y="'+(i*11+1)+'" width="'+w.toFixed(1)+'" height="8" fill="'+pc(t.pnl)+'" opacity=".9"/><text x="'+(60+off*0.3+w)+'" y="'+(i*11+8)+'" fill="#c7d2e0" font-size="7">'+(t.hold_h<1?Math.round(t.hold_h*60)+' min':nf(t.hold_h,1)+' h')+'</text>'});
 return '<svg viewBox="0 0 '+W+' '+(tr.length*11+2)+'">'+s+'</svg>'})();
var P8=panel('CORE MODEL',['A-3 V2','HÅLLTID','SALDO'],'<div class="row2"><div><div class="big">'+(at?nf(at.candidates,0):'saknas')+'</div><div class="sub">KANDIDATER SKANNADE AV A-3 V2</div><table>'+
 '<tr><td>Saldo A-3 v2</td><td class="n">'+nf(bots[0].bal,4)+' / '+nf(a3.eq0,1)+' SOL</td></tr><tr><td>Realiserat</td><td class="n '+cl(a3.real)+'">'+sn(a3.real,4)+'</td></tr><tr><td>Orealiserat</td><td class="n '+cl(a3.unreal)+'">'+sn(a3.unreal,4)+'</td></tr><tr><td>Vinstandel</td><td class="n">'+Math.round(a3.wins/Math.max(1,a3.closed)*100)+' % ('+a3.wins+'/'+a3.closed+')</td></tr><tr><td>Insats/affär</td><td class="n">'+nf(a3.size,2)+' SOL</td></tr><tr><td>Start</td><td class="n">'+a3.start+'</td></tr></table>'+
 '<div style="margin-top:6px">'+spark(a3.curve,pc(a3.real),200,40)+'</div></div><div><div class="sub">HÅLLTID PER AFFÄR (GRÖN = VINST)</div>'+gantt+'</div></div>',pmap['A-3 LOOP']&&pmap['A-3 LOOP'].run);

// ---------- QUANT METRICS
var eqLines=(function(){var W=600,H=140,P=6;var ser=[{n:'A-3 v2',v:a3.curve,e:a3.eq0,c:C.p},{n:'KOL Watch',v:kol.curve,e:kol.eq0,c:C.y},{n:'Predict',v:pp.curve,e:pp.eq0,c:C.c}].map(function(x){return {n:x.n,c:x.c,v:x.v.map(function(y){return (y-x.e)/x.e*100})}});
 var all=[].concat.apply([],ser.map(function(x){return x.v}));var mn=Math.min.apply(null,all.concat([0])),mx=Math.max.apply(null,all.concat([0]));var Y=function(v){return P+(mx-v)/(mx-mn||1)*(H-2*P-10)};
 var s='';for(var g=0;g<5;g++){var yy=P+g*(H-2*P-10)/4;s+='<line x1="30" x2="'+W+'" y1="'+yy+'" y2="'+yy+'" stroke="#0f1620"/><text x="0" y="'+(yy+3)+'" fill="'+C.dim+'" font-size="8">'+sn(mx-g*(mx-mn)/4,0)+'%</text>'}
 s+='<line x1="30" x2="'+W+'" y1="'+Y(0)+'" y2="'+Y(0)+'" stroke="'+C.dim+'" stroke-dasharray="3 3"/>';
 ser.forEach(function(x){var p=x.v.map(function(v,i){return (30+i*(W-34)/Math.max(1,x.v.length-1)).toFixed(1)+','+Y(v).toFixed(1)}).join(' ');s+='<polyline points="'+p+'" fill="none" stroke="'+x.c+'" stroke-width="1.8"/><polygon points="30,'+Y(0)+' '+p+' '+(W-4)+','+Y(0)+'" fill="'+x.c+'" opacity=".07"/>'});
 return '<svg viewBox="0 0 '+W+' '+H+'" class="spark">'+s+'</svg><div class="legend">'+ser.map(function(x){return '<span style="--cl:'+x.c+'">'+x.n+' '+sn(x.v[x.v.length-1],1)+' %</span>'}).join('')+'<span>saldo mot start, per stängd affär</span></div>'})();
var heat=(function(){var bl=['A-3 v2','KOL Watch','Predict','Klan-bot'];var eq={'A-3 v2':3,'KOL Watch':3,'Predict':100,'Klan-bot':3};var W=300,cw=(W-60)/Math.max(1,days.length),s='';
 days.forEach(function(d,j){s+='<text x="'+(60+j*cw+cw/2)+'" y="9" fill="'+C.dim+'" font-size="8" text-anchor="middle">'+d+'</text>'});
 bl.forEach(function(b,i){s+='<text x="0" y="'+(i*18+26)+'" fill="'+C.dim+'" font-size="8">'+b+'</text>';days.forEach(function(d,j){var v=dl[b]&&dl[b][d]?dl[b][d][1]:null;var p=v==null?0:v/eq[b]*100;var a=v==null?0.05:Math.min(1,0.2+Math.abs(p)/8);s+='<rect x="'+(60+j*cw+1)+'" y="'+(i*18+14)+'" width="'+(cw-2)+'" height="16" fill="'+(v==null?'#1a2230':pc(v))+'" opacity="'+a.toFixed(2)+'"/><text x="'+(60+j*cw+cw/2)+'" y="'+(i*18+25)+'" fill="#fff" font-size="8" text-anchor="middle">'+(v==null?'–':sn(p,1)+'%')+'</text>'})});
 return '<svg viewBox="0 0 '+W+' 88">'+s+'</svg>'})();
var hist=(function(){var bins=[-100,-60,-40,-20,0,20,40,100,200,1e9];var lab=['≤-60','-60/-40','-40/-20','-20/0','0/20','20/40','40/100','100/200','>200'];var c=lab.map(function(){return 0});
 T.forEach(function(t){var p=t.pnl/(t.stake||1)*100;for(var i=0;i<lab.length;i++){if(p<bins[i+1]||i==lab.length-1){c[i]++;break}}});
 var W=300,H=88,mx=Math.max.apply(null,c)||1,bw=(W-4)/lab.length,s='';c.forEach(function(v,i){var h=v/mx*(H-24);s+='<rect x="'+(2+i*bw+1)+'" y="'+(H-14-h)+'" width="'+(bw-2)+'" height="'+h+'" fill="'+(i<4?C.r:C.g)+'" opacity=".85"/><text x="'+(2+i*bw+bw/2)+'" y="'+(H-16-h)+'" fill="#fff" font-size="8" text-anchor="middle">'+(v||'')+'</text><text x="'+(2+i*bw+bw/2)+'" y="'+(H-3)+'" fill="'+C.dim+'" font-size="6.5" text-anchor="middle">'+lab[i]+'</text>'});
 return '<svg viewBox="0 0 '+W+' '+H+'">'+s+'</svg>'})();
var noisy=(function(){var W=600,H=90,s='';var grp={'A-3 v2':[],'KOL Watch':[],'Predict':[]};T.forEach(function(t){if(grp[t.bot])grp[t.bot].push(t.pnl/(t.stake||1)*100)});var all=[].concat(grp['A-3 v2'],grp['KOL Watch'],grp['Predict']);var mn=Math.min.apply(null,all),mx=Math.max.apply(null,all);var Y=function(v){return 4+(mx-v)/(mx-mn||1)*(H-14)};
 s+='<line x1="0" x2="'+W+'" y1="'+Y(0)+'" y2="'+Y(0)+'" stroke="'+C.dim+'" stroke-dasharray="2 3"/>';
 Object.keys(grp).forEach(function(k){var v=grp[k];if(v.length<2)return;var p=v.map(function(x,i){return (i*W/(v.length-1)).toFixed(1)+','+Y(x).toFixed(1)}).join(' ');s+='<polyline points="'+p+'" fill="none" stroke="'+BOTC[k]+'" stroke-width="1.2" opacity=".9"/>';v.forEach(function(x,i){s+='<circle cx="'+(i*W/(v.length-1)).toFixed(1)+'" cy="'+Y(x).toFixed(1)+'" r="1.6" fill="'+pc(x)+'"/>'})});
 s+='<text x="0" y="'+(H)+'" fill="'+C.dim+'" font-size="8">resultat i % av insats per affär · max '+sn(mx,0)+'% · min '+sn(mn,0)+'%</text>';return '<svg viewBox="0 0 '+W+' '+H+'" class="spark">'+s+'</svg>'})();
var P9=panel('QUANT METRICS',['SALDOKURVOR','DAG × BOT','FÖRDELNING'],'<div class="sub">SALDOKURVOR (% MOT START)</div>'+eqLines+'<div class="row2" style="margin-top:6px"><div><div class="sub">PNL PER DAG OCH BOT (% AV START)</div>'+heat+'</div><div><div class="sub">PNL-FÖRDELNING (% AV INSATS, '+T.length+' AFFÄRER)</div>'+hist+'</div></div><div class="sub" style="margin-top:6px">RESULTAT PER AFFÄR</div>'+noisy,true);

// ---------- SCORE LADDER
var terms=D.terms;
var bell=(function(){if(!terms.length)return '<span class="na">saknas</span>';var srt=terms.slice().sort(function(a,b){return (b.score||0)-(a.score||0)});var arr=[];srt.forEach(function(t,i){if(i%2)arr.unshift(t);else arr.push(t)});
 var W=420,H=120,mx=Math.max.apply(null,arr.map(function(t){return t.score||0}))||1;var X=function(i){return 10+i*(W-20)/Math.max(1,arr.length-1)},Y=function(v){return H-16-v/mx*(H-30)};
 var d='M'+X(0)+' '+(H-16);arr.forEach(function(t,i){if(i==0){d+=' L'+X(0)+' '+Y(t.score||0);return}var px=X(i-1),py=Y(arr[i-1].score||0),x=X(i),y=Y(t.score||0);d+=' C'+((px+x)/2)+' '+py+' '+((px+x)/2)+' '+y+' '+x+' '+y});d+=' L'+X(arr.length-1)+' '+(H-16)+'Z';
 var s='<defs><linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+C.o+'"/><stop offset="1" stop-color="'+C.r+'" stop-opacity=".25"/></linearGradient></defs><path d="'+d+'" fill="url(#bg1)" opacity=".9"/>';
 arr.forEach(function(t,i){s+='<line x1="'+X(i)+'" x2="'+X(i)+'" y1="'+Y(t.score||0)+'" y2="'+(H-16)+'" stroke="#000" stroke-opacity=".3"/><text x="'+X(i)+'" y="'+(H-4)+'" fill="'+C.dim+'" font-size="8" text-anchor="middle">$'+esc(t.term.slice(0,8))+'</text><text x="'+X(i)+'" y="'+(Y(t.score||0)-4)+'" fill="#fff" font-size="9" text-anchor="middle">'+(t.score==null?'saknas':t.score)+'</text>'});
 return '<svg viewBox="0 0 '+W+' '+H+'">'+s+'</svg>'})();
var donut='<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="44" fill="none" stroke="'+C.ln+'" stroke-width="12"/><path d="'+arc(60,60,44,-Math.PI/2,-Math.PI/2+Math.max(0.01,wr)*Math.PI*2-0.001)+'" fill="none" stroke="'+C.g+'" stroke-width="12"/><path d="'+arc(60,60,44,-Math.PI/2+wr*Math.PI*2,-Math.PI/2+Math.PI*2-0.001)+'" fill="none" stroke="'+C.r+'" stroke-width="12" opacity=".55"/><circle cx="60" cy="60" r="32" fill="none" stroke="'+C.o+'" stroke-dasharray="2 4" class="spin" style="transform-origin:60px 60px"/><text x="60" y="64" fill="#fff" font-size="20" text-anchor="middle">'+Math.round(wr*100)+'%</text><text x="60" y="80" fill="'+C.dim+'" font-size="8" text-anchor="middle">'+wins+' AV '+T.length+'</text></svg>';
function sb(s){return s==null?C.dim:s>=60?C.g:s>=30?C.o:C.r}
var ladder='<table><tr><th>#</th><th>POÄNG</th><th>TERM</th><th>SIGNALER</th><th class="n">3 H</th><th>FÖRE→NU</th></tr>'+terms.map(function(t,i){return '<tr><td class="dt">'+(i+1)+'</td><td><span class="badge" style="background:'+sb(t.score)+'">'+(t.score==null?'saknas':t.score)+'</span></td><td style="color:#fff">$'+esc(t.term)+'</td><td><span class="chip c">'+t.authors+' skribenter</span> <span class="chip y">×'+nf(t.growth,1)+'</span></td><td class="n">'+t.rec+'</td><td style="width:60px">'+spark([t.prior,t.rec],t.rec>=t.prior?C.g:C.r,60,14)+'</td></tr>'}).join('')+'</table>';
var P10=panel('SCORE LADDER',['X-TREND','POÄNG','VINSTANDEL'],'<div class="row2" style="grid-template-columns:1fr 120px;align-items:center"><div>'+bell+'</div><div>'+donut+'<div class="sub" style="text-align:center">VINSTANDEL ALLA BOTAR</div></div></div>'+ladder+'<div class="sub" style="margin-top:4px">X-SKANNING '+esc(D.xgen||'saknas')+' · BARA TAGG, PÅVERKAR INTE KÖP/SÄLJ</div>',true);

// ---------- PREDICT
var coin={};usd.forEach(function(t){var k=t.sym.split(' ')[0];coin[k]=coin[k]||{n:0,w:0,p:0};coin[k].n++;if(t.pnl>0)coin[k].w++;coin[k].p+=t.pnl});
var coinItems=Object.keys(coin).map(function(k){return {l:k,v:coin[k].p}});
var P11=panel('PREDICTION MARKETS',['PREDICT-PAPER','5-MIN UPP/NER','KASSA'],'<div class="row2"><div><div class="big" style="color:'+pc(pp.real)+';text-shadow:none">'+nf(pp.cash,2)+'</div><div class="sub">USDC KASSA AV '+nf(pp.eq0,0)+' · '+sn(pp.real,2)+' USDC · '+pp.wins+'/'+pp.closed+' VINSTER · '+pp.cycles+' CYKLER · START '+pp.start+'</div>'+spark(pp.curve,pc(pp.real),280,50)+'<div class="sub" style="margin-top:6px">PNL PER MYNT (USDC)</div>'+bars(coinItems,280,80,function(v){return sn(v,2)})+'</div><div><table><tr><th>MARKNAD</th><th>KÖPT</th><th class="n">INSATS</th><th class="n">PNL</th></tr>'+usd.slice().reverse().map(function(t){return '<tr><td>'+esc(t.sym)+'</td><td class="dt">'+t.entL+'</td><td class="n">'+nf(t.stake,2)+'</td><td class="n '+cl(t.pnl)+'">'+sn(t.pnl,2)+'</td></tr>'}).join('')+'</table>'+(pp.open.length?'':'<div class="sub" style="margin-top:4px">INGA ÖPPNA POSITIONER</div>')+'</div></div>',pmap['PREDICT']&&pmap['PREDICT'].run);

return top+ticker+'<div class="grid"><div class="col">'+P1+P2+P3+P4+P11+'</div><div class="col">'+P5+P6+P7+P8+P9+P10+'</div></div><footer>LEJON TRADING DESK // PAPPERHANDEL · LÅTSASPENGAR – INGA RIKTIGA PENGAR ELLER ORDRAR · DATA FRÅN BOTARNAS EGNA FILER '+esc(D.gen)+' · "saknas" = ingen data än</footer>';
}

/* ---------- hämta data, vy och montering ---------- */
async function btGet(u, ms = 15000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(u, { signal: ac.signal, cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
async function btLoad(force) {
  if (BT.busy) return;
  if (!force && (BT.data ? Date.now() - BT.at < 120000 : BT.err && Date.now() - BT.failAt < 30000)) return;
  BT.busy = true; let changed = false;
  try {
    let d = null;
    for (const u of BT_URLS) {
      try { const x = await btGet(u + '?t=' + Math.floor(Date.now() / 60000)); if (x && x.app === 'Lejon Botar' && x.base && Array.isArray(x.trades)) { d = x; break; } } catch (e) { /* nästa */ }
    }
    if (d) { changed = !BT.data || BT.data.generated_utc !== d.generated_utc || !!BT.err; BT.data = d; BT.err = null; BT.shownErr = false; BT.at = Date.now(); }
    else { BT.err = 'Kunde inte hämta botarnas data (bots.json) just nu. Kontrollera internet och tryck på ↻ uppe till höger för att försöka igen.'; BT.failAt = Date.now(); if (!BT.data) changed = !BT.shownErr; BT.shownErr = true; }
  } finally { BT.busy = false; }
  if (S.view === 'botar' || S.view === 'oversikt') { if (changed) render(true); else btMeta(); }
}
function btWhen(iso) {
  const d = new Date(iso); if (isNaN(d)) return '–';
  const tz = { timeZone: 'Europe/Stockholm' };
  const same = d.toLocaleDateString('sv-SE', tz) === new Date().toLocaleDateString('sv-SE', tz);
  return same ? d.toLocaleTimeString('sv-SE', { ...tz, hour: '2-digit', minute: '2-digit' }) : d.toLocaleString('sv-SE', { ...tz, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function btAgo(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000)); if (isNaN(s)) return '';
  if (s < 90) return 'nyss'; if (s < 5400) return 'för ' + Math.round(s / 60) + ' min sedan';
  if (s < 172800) return 'för ' + Math.round(s / 3600) + ' tim sedan'; return 'för ' + Math.round(s / 86400) + ' dygn sedan';
}
function btMetaHtml() {
  const d = BT.data;
  if (!d) return '<span class="bt-pill">LÅTSASPENGAR</span><span>' + (BT.err ? 'Fel: ingen data just nu' : 'Hämtar botarna…') + '</span>';
  const old = Date.now() - new Date(d.generated_utc).getTime() > 12 * 3600e3;
  return '<span class="bt-pill">LÅTSASPENGAR</span><span>Uppdaterad ' + btWhen(d.generated_utc) + ' · ' + btAgo(d.generated_utc) + (old ? ' <b class="bt-old">· gamla siffror</b>' : '') + '</span>';
}
function btMeta() { const m = document.getElementById('btMeta'); if (m) m.innerHTML = btMetaHtml(); }
function vBotar() {
  setTimeout(() => { btLoad(false); btMount(); }, 0);
  return '<h2>Botar</h2><p class="lead">Mina fyra pappersbotar – A-3 v2, KOL Watch, Klan-bot och Predict. Allt är låtsaspengar, inga riktiga order.</p>' +
    '<div class="bt-meta" id="btMeta">' + btMetaHtml() + '</div>' +
    (BT.err ? '<div class="bt-err" role="alert"><b>⚠️ Kunde inte ladda botarna</b><div>' + esc(BT.err) + (BT.data ? ' Visar senast hämtade siffror.' : '') + '</div></div>' : '') +
    '<div id="btHost" class="bt-host">' + (!BT.data && !BT.err ? '<div class="card"><div class="muted">Hämtar botarnas data…</div></div>' : '') + '</div>' +
    '<div class="info">🧪 <b>Låtsaspengar.</b> Botarna handlar bara på papper för att testa strategierna. Siffrorna är en ögonblicksbild från botarnas egna filer och ändras när ny data publiceras. Ingen finansiell rådgivning.</div>';
}
function btMount() {
  const host = document.getElementById('btHost'); if (!host || !BT.data) return;
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const key = BT.data.generated_utc;
  if (BT.htmlKey !== key) {
    try { BT.html = btBuild(BT.data); BT.htmlKey = key; }
    catch (e) { root.innerHTML = '<div style="color:#ff3b5c;font:12px monospace;padding:10px">Panelen kunde inte ritas: ' + String(e && e.message || e).replace(/[<>&]/g, '') + '</div>'; BT.root = null; return; }
  }
  root.innerHTML = '<style>' + BT_CSS + '</style><div class="bt">' + BT.html + '</div>';
  BT.root = root; btTick();
}
function btTick() {
  if (!BT.root || S.view !== 'botar') return;
  const clk = BT.root.getElementById('clk'), cka = BT.root.getElementById('cka'); if (!clk || !cka) return;
  const d = new Date(); let s;
  try { s = d.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour12: false }); } catch (e) { s = d.toTimeString().slice(0, 8); }
  clk.textContent = s;
  const a0 = -Math.PI / 2, a1 = a0 + Math.max(0.05, d.getSeconds() / 60) * Math.PI * 2 - 0.001;
  const P = (a) => (15 + 13 * Math.cos(a)).toFixed(2) + ' ' + (15 + 13 * Math.sin(a)).toFixed(2);
  cka.setAttribute('d', 'M' + P(a0) + ' A13 13 0 ' + ((a1 - a0) > Math.PI ? 1 : 0) + ' 1 ' + P(a1));
}
document.addEventListener('click', e => { if (S.view === 'botar' && e.target.closest('#refresh')) btLoad(true); });
setInterval(btTick, 1000);
setInterval(() => { if (S.view === 'botar' && document.visibilityState === 'visible') { btMeta(); if (Date.now() - BT.at > 300000) btLoad(true); } }, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.view === 'botar') btLoad(false); });

/* ---------- kort på Översikt: aktiva botar (läses från bots.json på grenen bots-data) ---------- */
function btHomeCard() {
  setTimeout(() => btLoad(false), 0);
  const d = BT.data; let body;
  if (!d) body = '<div class="muted small">' + (BT.err ? '⚠️ Kunde inte hämta botarnas data just nu – tryck för att öppna Botar och försöka igen.' : 'Hämtar botarna…') + '</div>';
  else {
    const procs = d.procs || [], run = procs.filter(p => p.run).length;
    const bots = [['A-3 v2', 'A-3 LOOP'], ['KOL Watch', 'KOL WATCH'], ['Klan-bot', 'KLAN-BOT'], ['Predict', 'PREDICT']];
    const chips = bots.map(b => { const p = procs.find(x => x.name === b[1]); const on = !!(p && p.run); return '<span class="bth-chip ' + (on ? 'on' : 'off') + '"><i></i>' + b[0] + ' · ' + (p ? (on ? 'igång' : 'stoppad') : 'okänd') + '</span>'; }).join('');
    const old = Date.now() - new Date(d.generated_utc).getTime() > 12 * 3600e3;
    body = '<div class="bth-chips">' + chips + '</div><div class="muted small" style="margin-top:8px">' + run + ' av ' + procs.length + ' processer igång · ' + (d.trades || []).length + ' affärer · uppdaterad ' + btWhen(d.generated_utc) + (old ? ' · gamla siffror' : '') + (BT.err ? ' · ⚠️ kunde inte hämta nya siffror' : '') + ' · tryck för hela panelen</div>';
  }
  return '<div class="card bthome" data-go="botar" role="button"><div class="row"><h3>🤖 Mina botar <span class="bt-pill">LÅTSASPENGAR</span></h3><span class="muted">›</span></div>' + body + '</div>';
}
