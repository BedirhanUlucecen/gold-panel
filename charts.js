// Charts for the gold panel: price history, sparklines, best time to sell, gold over time.
// Plain SVG, no library. Uses $, esc, g, gh, meta, local from common.js.

/* ---- small helpers ---- */
const DAY=86400;
const median=a=>{const b=a.filter(x=>x!=null&&!isNaN(x)).sort((x,y)=>x-y),m=b.length>>1;return b.length?(b.length%2?b[m]:(b[m-1]+b[m])/2):null};
const fmtDay=t=>new Date(t*1000).toLocaleDateString(undefined,{day:'numeric',month:'short'});
const fmtHour=t=>new Date(t*1000).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',hour12:false});
const fmtWhen=t=>new Date(t*1000).toLocaleString(undefined,{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false});
// Axis money: short, no coins (SVG text). Tooltips use gh() with coins.
const gShort=c=>{if(c==null)return '';c=Math.round(c);if(c>=1e4){const G=c/1e4;return (G>=100?Math.round(G):Math.round(G*10)/10)+'g'}if(c>=100){const s=c/100;return (s>=10?Math.round(s):Math.round(s*10)/10)+'s'}return c+'c'};
// Rounded tick steps for copper values.
function niceTicks(lo,hi,n=4){if(hi<=lo){hi=lo+1}const raw=(hi-lo)/n,p=10**Math.floor(Math.log10(raw)),st=[1,2,2.5,5,10].map(k=>k*p).find(k=>k>=raw)||10*p;
  const out=[];for(let v=Math.ceil(lo/st)*st;v<=hi+1e-9;v+=st)out.push(v);return out}

/* ---- local history stores (this browser only) ----
   gp-plog : daily prices    {id: [[unixDay, minp, mkt, qty], ...]}  up to 120 days
   gp-hlog : hourly prices   {id: [[ts, minp, mkt, qty], ...]}       up to 21 days, recorded each time the page loads Umbral
   gp-gold : gold            {name: [[ts, copper], ...]}                                                              */
const H={plog:local('gp-plog')||{},hlog:local('gp-hlog')||{},gold:local('gp-gold')||{}};
const saveH=k=>{try{localStorage.setItem('gp-'+k,JSON.stringify(H[k]))}catch(e){/* storage full: trim harder */if(k==='hlog'){for(const id in H.hlog)H.hlog[id]=H.hlog[id].slice(-200);try{localStorage.setItem('gp-hlog',JSON.stringify(H.hlog))}catch(e2){}}}};
function mergeRows(arr,rows,keyCap,limit){const m=new Map(arr.map(r=>[r[0],r]));for(const r of rows){const o=m.get(r[0]);m.set(r[0],o?r.map((v,i)=>v??o[i]):r)}
  return [...m.values()].sort((a,b)=>a[0]-b[0]).filter(r=>r[0]>=keyCap).slice(-limit)}
// Daily rows from Umbral's whole-house history (hist.days / hist.items) for the given ids.
function recordUmbralDaily(hist,ids){if(!hist||!hist.days)return;const f=hist.fields,iP=f.indexOf('minp'),iM=f.indexOf('mkt'),iQ=f.indexOf('qty'),days=hist.days.map(t=>Math.floor(t/DAY)),cap=Math.floor(Date.now()/1000/DAY)-120;
  for(const id of ids){const h=hist.items[id];if(!h)continue;const rows=[];h.forEach((v,i)=>{if(v)rows.push([days[i],v[iP]??null,v[iM]??null,v[iQ]??null])});if(rows.length)H.plog[id]=mergeRows(H.plog[id]||[],rows,cap,120)}
  saveH('plog')}
// Daily rows from an Auctionator scan (h = lowest price by day, a = available by day; days counted from 2020-01-01).
function recordScanDaily(hist,ids){if(!hist)return;const cap=Math.floor(Date.now()/1000/DAY)-120;
  for(const id of ids){const v=hist[id];if(!v)continue;const rows=Object.keys(v.h||{}).map(d=>[+d+DAY0,v.h[d],null,v.a?.[d]??null]);if(rows.length)H.plog[id]=mergeRows(H.plog[id]||[],rows,cap,120)}
  saveH('plog')}
// One hourly point per item from the current Umbral scan ({id:[now, avg, listed, mkt]}).
function recordHourly(items,at,ids){if(!items||!at)return;const ts=Math.floor(at/3600)*3600,cap=ts-21*DAY;
  for(const id of ids){const p=items[id];if(!p)continue;H.hlog[id]=mergeRows(H.hlog[id]||[],[[ts,p[0],p[3]??null,p[2]??null]],cap,600)}
  saveH('hlog')}
// Gold points for a character: its own reading plus any log the KorksanLink code carried.
function recordGold(ch){if(!ch||!ch.name)return;const pts=[...(ch.goldLog||[])];if(ch.gold!=null&&ch.at)pts.push([ch.at,ch.gold]);if(!pts.length)return;
  H.gold[ch.name]=mergeRows(H.gold[ch.name]||[],pts.filter(p=>p&&p[0]&&p[1]!=null),0,3000);saveH('gold')}

/* ---- live fetches from Umbral Market (per item), cached for an hour ---- */
const histCache={};
async function umbralItemHistory(id,house,period){const k=`${id}|${house}|${period}`,c=histCache[k];if(c&&Date.now()-c.at<3600e3)return c.d;
  const j=await (await fetch(`${UM}/history/${id}?region=eu&house=${house}&period=${period}`)).json();const f=j.fields,ix=n=>f.indexOf(n);
  const d=(j.points||[]).map(p=>[p[ix('ts')],p[ix('minp')],p[ix('mkt')],p[ix('qty')]]);histCache[k]={d,at:Date.now()};return d}

/* ---- price series helpers ---- */
// 5-day average the way the panel computes it: median of the previous five days' market value.
function rollingAvg(daily){return daily.map((r,i)=>{const pv=daily.slice(Math.max(0,i-5),i).map(x=>x[2]??x[1]).filter(Boolean);return pv.length?Math.round(median(pv)):null})}
function dailyFor(id){return (H.plog[id]||[]).map(r=>[r[0]*DAY,r[1],r[2],r[3]])}

/* ---- sparkline: last 14 days of the lowest price, dashed 5-day average, dot on today ---- */
function sparkline(id,now,avg,cls){const d=(H.plog[id]||[]).slice(-14);if(d.length<2)return '';
  const pv=r=>r[1]??r[2],ys=d.map(pv).filter(Boolean);if(now)ys.push(now);if(avg)ys.push(avg);if(ys.length<2)return '';
  const W=76,Hh=22,lo=Math.min(...ys),hi=Math.max(...ys),sy=v=>hi===lo?Hh/2:2+(Hh-4)*(1-(v-lo)/(hi-lo)),n=d.length,sx=i=>2+(W-8)*i/(n-1);
  const pts=d.map((r,i)=>pv(r)?`${sx(i).toFixed(1)},${sy(pv(r)).toFixed(1)}`:null).filter(Boolean).join(' ');
  const end=now||pv(d[n-1]);const col=cls==='sell'?'var(--ok)':cls==='hold'?'var(--bad)':'var(--gold)';
  return `<svg class="spark" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Price over the last ${n} days">
    ${avg?`<line x1="2" x2="${W-2}" y1="${sy(avg).toFixed(1)}" y2="${sy(avg).toFixed(1)}" stroke="var(--mut)" stroke-width="1" stroke-dasharray="2 2" opacity=".7"/>`:''}
    <polyline points="${pts}" fill="none" stroke="var(--gold)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${W-4}" cy="${sy(end).toFixed(1)}" r="2.5" fill="${col}" stroke="var(--card)" stroke-width="1"/></svg>`}

/* ---- generic time chart with crosshair tooltip ----
   opts: {series:[{name,pts:[[t,v]],color,dash,width,step,area}], bars:{pts:[[t,v]],color}, marks:[{t,v,label}],
          refs:[{v,label}], yfmt, xfmt, height, tip:(t)=>html, x0, x1, yZero}                                   */
function timeChart(box,o){
  const W=Math.max(280,box.clientWidth||600),Hh=o.height||200,L=44,R=12,T=12,B=22;
  const all=[...o.series.flatMap(s=>s.pts),...(o.marks||[]).map(m=>[m.t,m.v]),...(o.bars?.pts||[])].filter(p=>p&&p[1]!=null);
  if(!all.length){box.innerHTML='<p class="mut">No history for this yet.</p>';return}
  const xs=all.map(p=>p[0]);let x0=o.x0??Math.min(...xs),x1=o.x1??Math.max(...xs);if(x1<=x0)x1=x0+3600;
  const vs=[...o.series.flatMap(s=>s.pts),...(o.marks||[]).map(m=>[m.t,m.v]),...(o.bars?.pts||[])].filter(p=>p[0]>=x0&&p[0]<=x1&&p[1]!=null).map(p=>p[1]).concat((o.refs||[]).map(r=>r.v));
  let lo=o.yZero?0:Math.min(...vs),hi=Math.max(...vs);if(!o.yZero){const pad=(hi-lo)*.12||hi*.1||1;lo=Math.max(0,lo-pad);hi+=pad}else hi=hi*1.08||1;
  const ticks=niceTicks(lo,hi,Hh<120?2:4);lo=Math.min(lo,ticks[0]);hi=Math.max(hi,ticks[ticks.length-1]);
  const sx=t=>L+(W-L-R)*(t-x0)/(x1-x0),sy=v=>T+(Hh-T-B)*(1-(v-lo)/(hi-lo||1));
  const yf=o.yfmt||gShort,xf=o.xfmt||fmtDay;
  // x ticks: about one per 110px
  let nx=Math.max(2,Math.floor((W-L-R)/110)),xt=[];
  if(o.dayTicks){const d=new Date(x0*1000);d.setHours(24,0,0,0);for(let t=d/1000;t<x1;t+=DAY)xt.push(t);const k=Math.ceil(xt.length/Math.max(2,Math.floor((W-L-R)/80)));xt=xt.filter((_,i)=>i%k===0);nx=-1}
  else for(let i=0;i<=nx;i++)xt.push(x0+(x1-x0)*i/nx);
  let s=`<g class="grid">${ticks.map(v=>`<line x1="${L}" x2="${W-R}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${L-6}" y="${sy(v)+4}" text-anchor="end">${esc(yf(v))}</text>`).join('')}</g>`;
  s+=`<g class="xax">${xt.map((t,i)=>`<text x="${sx(t)}" y="${Hh-6}" text-anchor="${o.dayTicks?(sx(t)>W-R-30?'end':sx(t)<L+30?'start':'middle'):i===0?'start':i===nx?'end':'middle'}">${esc(xf(t))}</text>`).join('')}</g>`;
  if(o.bars){const ps=o.bars.pts.filter(p=>p[1]!=null&&p[0]>=x0&&p[0]<=x1);const bw=Math.max(1,Math.min(14,(W-L-R)/Math.max(ps.length,1)-2));
    s+=ps.map(p=>{const y=sy(p[1]),h=Math.max(1,sy(lo)-y);return `<rect x="${(sx(p[0])-bw/2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(2,bw/2)}" fill="${o.bars.color||'var(--mut)'}" opacity=".55"/>`}).join('')}
  for(const r of o.refs||[])s+=`<line x1="${L}" x2="${W-R}" y1="${sy(r.v)}" y2="${sy(r.v)}" stroke="var(--mut)" stroke-dasharray="4 4" stroke-width="1"/><text class="lbl" x="${W-R-2}" y="${sy(r.v)-4}" text-anchor="end">${esc(r.label)}</text>`;
  for(const se of o.series){const ps=se.pts.filter(p=>p[1]!=null).sort((a,b)=>a[0]-b[0]);if(!ps.length)continue;
    let d='';ps.forEach((p,i)=>{const X=sx(p[0]).toFixed(1),Y=sy(p[1]).toFixed(1);d+=i?(se.step?`H${X}V${Y}`:`L${X},${Y}`):`M${X},${Y}`});
    if(se.step&&o.x1)d+=`H${sx(x1).toFixed(1)}`;
    if(se.area)s+=`<path d="${d}V${sy(lo).toFixed(1)}H${sx(ps[0][0]).toFixed(1)}Z" fill="${se.color}" opacity=".12"/>`;
    s+=`<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.width||2}" ${se.dash?`stroke-dasharray="${se.dash}"`:''} stroke-linejoin="round" stroke-linecap="round"/>`;
    if(ps.length===1)s+=`<circle cx="${sx(ps[0][0])}" cy="${sy(ps[0][1])}" r="3" fill="${se.color}"/>`}
  for(const m of o.marks||[])if(m.t>=x0&&m.t<=x1)s+=`<circle cx="${sx(m.t).toFixed(1)}" cy="${sy(m.v).toFixed(1)}" r="4.5" fill="var(--ok)" stroke="var(--card)" stroke-width="2"><title>${esc(m.label)}</title></circle>`;
  s+=`<line class="cross" x1="0" x2="0" y1="${T}" y2="${Hh-B}" visibility="hidden"/><rect class="hit" x="${L}" y="0" width="${W-L-R}" height="${Hh}" fill="transparent"/>`;
  box.innerHTML=`<svg class="chart" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(o.label||'Chart')}">${s}</svg><div class="tip" hidden></div>`;
  if(!o.tip)return;const svg=box.firstChild,tip=box.querySelector('.tip'),cross=svg.querySelector('.cross');
  const stops=[...new Set(all.map(p=>p[0]).filter(t=>t>=x0&&t<=x1))].sort((a,b)=>a-b);
  const move=e=>{const r=svg.getBoundingClientRect(),px=(e.touches?e.touches[0].clientX:e.clientX)-r.left,t=x0+(px-L)/(W-L-R)*(x1-x0);
    let best=stops[0];for(const st of stops)if(Math.abs(st-t)<Math.abs(best-t))best=st;const html=o.tip(best);if(!html){tip.hidden=true;return}
    const X=sx(best);cross.setAttribute('x1',X);cross.setAttribute('x2',X);cross.setAttribute('visibility','visible');tip.innerHTML=html;tip.hidden=false;
    const tw=tip.offsetWidth;tip.style.left=Math.min(Math.max(0,X+12+tw>W?X-12-tw:X+12),W-tw)+'px';tip.style.top='6px'};
  const leave=()=>{tip.hidden=true;cross.setAttribute('visibility','hidden')};
  svg.addEventListener('pointermove',move);svg.addEventListener('pointerdown',move);svg.addEventListener('pointerleave',leave)}

/* ---- best time to sell: average price by weekday and hour (local time) ---- */
// series: [{id, pts:[[ts, price]]}]. Each item's prices become a ratio to its own median, so cheap and dear items count the same.
function weekGrid(series){const sum=Array.from({length:7},()=>Array(24).fill(0)),cnt=Array.from({length:7},()=>Array(24).fill(0));
  for(const s of series){const md=median(s.pts.map(p=>p[1]));if(!md)continue;for(const[t,v]of s.pts){if(!v)continue;const d=new Date(t*1000),wd=(d.getDay()+6)%7,h=d.getHours();sum[wd][h]+=v/md-1;cnt[wd][h]++}}
  const cell=sum.map((r,w)=>r.map((v,h)=>cnt[w][h]?v/cnt[w][h]:null));
  const avgOf=a=>{const b=a.filter(x=>x!=null);return b.length?b.reduce((x,y)=>x+y,0)/b.length:null};
  return {cell,cnt,rows:cell.map(avgOf),cols:Array.from({length:24},(_,h)=>avgOf(cell.map(r=>r[h]))),n:cnt.flat().reduce((a,b)=>a+b,0)}}
const WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function heatColor(v,lim){if(v==null)return 'transparent';const k=Math.max(-1,Math.min(1,v/lim)),a=(Math.abs(k)*.85+.08).toFixed(2);return k>=0?`color-mix(in srgb,var(--ok) ${Math.round(a*100)}%,var(--card))`:`color-mix(in srgb,var(--bad) ${Math.round(a*100)}%,var(--card))`}
const pct=v=>v==null?'—':(v>=0?'+':'−')+Math.abs(Math.round(v*1000)/10).toFixed(1)+'%';
function drawWeekGrid(box,G){
  const lim=Math.max(.02,...G.cell.flat().filter(x=>x!=null).map(Math.abs));
  let h='<div class="heat" role="table" aria-label="Price compared with usual, by weekday and hour"><div role="row" class="hrow"><span></span>';
  for(let i=0;i<24;i++)h+=`<span class="hh" role="columnheader">${i%3===0?String(i).padStart(2,'0'):''}</span>`;h+='<span class="hh" role="columnheader">Day</span></div>';
  G.cell.forEach((r,w)=>{h+=`<div role="row" class="hrow"><span class="hd" role="rowheader">${WD[w]}</span>`;
    r.forEach((v,i)=>{h+=`<span role="cell" class="hc" style="background:${heatColor(v,lim)}" title="${WD[w]} ${String(i).padStart(2,'0')}:00 · ${v==null?'no data':pct(v)+' vs usual'}${G.cnt[w][i]>1?` · ${G.cnt[w][i]} readings`:''}"></span>`});
    h+=`<span class="hc hsum" role="cell">${pct(G.rows[w])}</span></div>`});
  h+='</div>';box.innerHTML=h}
// Best 3-hour window of the week.
function bestWindow(G){let best=null,worst=null;for(let w=0;w<7;w++)for(let s=0;s<24;s++){const v=[0,1,2].map(k=>{const hh=s+k;return G.cell[(w+Math.floor(hh/24))%7][hh%24]});if(v.some(x=>x==null))continue;const m=(v[0]+v[1]+v[2])/3;
  if(!best||m>best.v)best={w,s,v:m};if(!worst||m<worst.v)worst={w,s,v:m}}return {best,worst}}
const winText=b=>`${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][b.w]} ${String(b.s).padStart(2,'0')}:00–${String((b.s+3)%24).padStart(2,'0')}:00`;
