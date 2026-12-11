// Price forecasts for Coffer: a light model, no library.
// For each item's daily market price it looks at three things:
//   1. how far today's price sits from its 14-day median (spikes and dips tend to drift back),
//   2. the slope of the last 10 days (a short trend),
//   3. a day-of-week pattern (some items are dearer on some weekdays).
// One small regression, fitted on every item on the auction house at once, turns those into the expected change
// 1, 2 and 3 days ahead. Each item is then backtested on its own recent days against the simplest guess,
// "tomorrow costs what today costs", and forecasts are only shown for items where the model wins.
// Everything works in log prices, so a +10% move counts the same for cheap and dear items.

const FC={H:3,MED:14,SLOPE:10,TEST:10,MIN_DAYS:18,MIN_TEST:6,WIN:0.05,SHRINK:2};
const FCWD=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const fcMed=a=>{const b=a.filter(x=>x>0).sort((x,y)=>x-y),m=b.length>>1;return b.length?(b.length%2?b[m]:(b[m-1]+b[m])/2):null};
// Weekday of a unix day number, Monday = 0 (the day numbers are UTC days).
const fcWd=day=>(new Date(day*86400e3).getUTCDay()+6)%7;

// Features at day index t of a series from fcSeries.
// Only uses data up to t, so the backtest never peeks.
function fcFeat(s,t){const L=s.L,days=s.days;if(L[t]==null||s.M[t]==null)return null;
  const dev=L[t]-Math.log(s.M[t]);
  // least-squares slope over the last 10 days, in log price per day
  let n=0,sx=0,sy=0,sxx=0,sxy=0;for(let i=Math.max(0,t-FC.SLOPE+1);i<=t;i++){if(L[i]==null)continue;n++;sx+=i;sy+=L[i];sxx+=i*i;sxy+=i*L[i]}
  if(n<6)return null;const slope=(n*sxy-sx*sy)/(n*sxx-sx*sx||1);
  // day-of-week effect: average gap to the trailing median on each weekday, shrunk toward 0 when there are few readings
  const sum=Array(7).fill(0),cnt=Array(7).fill(0);
  for(let i=0;i<=t;i++){const r=s.R[i];if(r==null)continue;const k=fcWd(days[i]);sum[k]+=r;cnt[k]++}
  const wk=sum.map((v,k)=>v/(cnt[k]+FC.SHRINK)),mean=wk.reduce((a,b)=>a+b,0)/7;
  return {dev,slope,wk:wk.map(v=>v-mean),cnt,median:s.M[t],wd:fcWd(days[t])}}
// The three regressors for horizon h.
const fcX=(f,day,h)=>[-f.dev,f.slope*h,f.wk[fcWd(day+h)]-f.wk[f.wd]];

// Ordinary least squares, 3 regressors, no intercept (a price with nothing going on is expected to stay put).
function fcOLS(rows){const A=[[0,0,0],[0,0,0],[0,0,0]],b=[0,0,0];
  for(const[x,y]of rows)for(let i=0;i<3;i++){b[i]+=x[i]*y;for(let j=0;j<3;j++)A[i][j]+=x[i]*x[j]}
  for(let i=0;i<3;i++)A[i][i]+=1e-6;
  // Gaussian elimination
  const M=A.map((r,i)=>[...r,b[i]]);for(let c=0;c<3;c++){let p=c;for(let r=c+1;r<3;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];
    for(let r=0;r<3;r++)if(r!==c){const k=M[r][c]/M[c][c];for(let j=c;j<4;j++)M[r][j]-=k*M[c][j]}}
  return M.map((r,i)=>r[3]/r[i])}

// Daily series from Umbral's whole-house history: market value, else lowest buyout, as log prices (null where missing).
// Today's row is still filling up, so it is left out: callers add today's live price themselves.
// M[t] = median of the 14 days before t (needs 7), R[t] = log gap of day t to that median (clipped to ±1).
function fcSeries(hist,id,now){const h=hist?.items?.[id];if(!h)return null;const f=hist.fields,iM=f.indexOf('mkt'),iP=f.indexOf('minp'),today=Math.floor(Date.now()/86400e3);
  const days=[],L=[];hist.days.forEach((t,i)=>{const d=Math.floor(t/86400);if(d>=today)return;const v=h[i],p=v&&(v[iM]||v[iP]);days.push(d);L.push(p>0?Math.log(p):null)});
  if(now>0){days.push(today);L.push(Math.log(now))}
  return fcPrep(days,L)}
function fcPrep(days,L){const M=[],R=[];
  for(let t=0;t<L.length;t++){const w=L.slice(Math.max(0,t-FC.MED),t).filter(v=>v!=null);const m=w.length>=7?fcMed(w.map(Math.exp)):null;M.push(m);R.push(m&&L[t]!=null?Math.max(-1,Math.min(1,L[t]-Math.log(m))):null)}
  return {days,L,M,R,valid:L.filter(v=>v!=null).length}}

// Fit the pooled model on every item with enough days. Returns coefficients per horizon, fitted on the days
// before the backtest window (for the backtest) and on everything (for live forecasts).
function fcFit(hist){const ids=Object.keys(hist?.items||{});const out={test:[],live:[],n:0};if(!ids.length)return out;
  const train=Array.from({length:FC.H},()=>[]),all=Array.from({length:FC.H},()=>[]);
  for(const id of ids){const s=fcSeries(hist,id);if(!s||s.valid<FC.MIN_DAYS)continue;out.n++;const T=s.L.length-1,cut=T-FC.TEST;
    for(let t=FC.MED;t<T;t++){const f=fcFeat(s,t);if(!f)continue;
      for(let h=1;h<=FC.H&&t+h<=T;h++){const y=s.L[t+h];if(y==null)continue;const row=[fcX(f,s.days[t],h),Math.max(-1,Math.min(1,y-s.L[t]))];
        all[h-1].push(row);if(t+h<=cut)train[h-1].push(row)}}}
  out.test=train.map(fcOLS);out.live=all.map(fcOLS);
  // whole-house backtest: how much closer than "no change" the forecasts came, and on how many items they won
  let em=0,en=0,k=0,won=0;for(const id of ids){const s=fcSeries(hist,id);if(!s||s.valid<FC.MIN_DAYS)continue;const b=fcBacktest(s,out.test);if(!b.n)continue;em+=b.mae*b.n;en+=b.naive*b.n;k++;if(b.n>=FC.MIN_TEST&&b.skill>=FC.WIN)won++}
  out.skill=en?1-em/en:0;out.tested=k;out.won=won;return out}

// Backtest one item over the last FC.TEST days: model vs "tomorrow = today", by mean absolute error in log price.
function fcBacktest(s,coef){const T=s.L.length-1;let em=0,en=0,n=0;
  for(let t=T-FC.TEST;t<T;t++){const f=fcFeat(s,t);if(!f)continue;
    for(let h=1;h<=FC.H&&t+h<=T;h++){const y=s.L[t+h];if(y==null)continue;const x=fcX(f,s.days[t],h),c=coef[h-1];
      const p=x[0]*c[0]+x[1]*c[1]+x[2]*c[2];em+=Math.abs(y-s.L[t]-p);en+=Math.abs(y-s.L[t]);n++}}
  return n?{n,mae:em/n,naive:en/n,skill:en?1-em/en:0}:{n:0,mae:0,naive:0,skill:0}}

// Forecast for one item. now = today's price (copper), used as the starting level when given.
// Returns null when there isn't enough history, or {ok, path:[{day,price}], skill, n, err, best:{wd,v}, worst, median}.
// ok is false when the model didn't beat "no change" on this item's recent days: callers then stay quiet.
function fcItem(hist,fit,id,now){const s0=fcSeries(hist,id);if(!s0||!fit?.live?.length||s0.valid<FC.MIN_DAYS)return null;
  // backtest on finished days only; the forecast starts from today's live price when there is one
  const s=now>0?fcSeries(hist,id,now):s0,L=s.L,days=s.days;
  let t=L.length-1;while(t>0&&L[t]==null)t--;const f=fcFeat(s,t);if(!f)return null;
  const bt=fcBacktest(s0,fit.test),ok=bt.n>=FC.MIN_TEST&&bt.skill>=FC.WIN;
  const path=[];for(let h=1;h<=FC.H;h++){const x=fcX(f,days[t],h),c=fit.live[h-1];path.push({day:days[t]+h,price:Math.round(Math.exp(L[t]+x[0]*c[0]+x[1]*c[1]+x[2]*c[2]))})}
  // best weekday to sell: only when there are at least 3 readings for every weekday and the gap is worth mentioning
  let best=null,worst=null;if(Math.min(...f.cnt)>=3){for(let k=0;k<7;k++){if(!best||f.wk[k]>f.wk[best.wd])best={wd:k,v:f.wk[k]};if(!worst||f.wk[k]<f.wk[worst.wd])worst={wd:k,v:f.wk[k]}}
    if(best.v-worst.v<0.06)best=worst=null}
  return {ok,path,skill:bt.skill,n:bt.n,err:Math.exp(bt.mae)-1,naiveErr:Math.exp(bt.naive)-1,best,worst,median:Math.round(f.median),start:Math.round(Math.exp(L[t]))}}

// Cached per history object, so the pooled fit runs once per price load (about half a second for ~5,000 items).
// The forecast is in market value (what Umbral's daily history tracks), starting from today's live market value.
const fcMemo={hist:null,fit:null,items:{}};
// The page's state lives inside index.html's own block, so it hands over how to reach the Umbral prices.
let fcSrc=()=>null;const fcUse=f=>{fcSrc=f};
function forecast(id){const U=fcSrc(),hist=U?.hist||null;if(!hist)return null;
  if(fcMemo.hist!==hist){fcMemo.hist=hist;fcMemo.fit=fcFit(hist);fcMemo.items={}}
  id=String(id);if(!(id in fcMemo.items)){const u=U.items?.[id];const f=fcItem(hist,fcMemo.fit,id,u?.[3]||u?.[0]||0);
    // The model runs on market value; the site shows the lowest buyout as "now", so the expected % change is applied to that.
    if(f&&u?.[0]){const k=u[0]/f.start;f.start=u[0];f.median=Math.round(f.median*k);for(const p of f.path)p.price=Math.round(p.price*k)}
    fcMemo.items[id]=f}return fcMemo.items[id]}
const fcDay=day=>FCWD[fcWd(day)];
// Expected change from the starting price after h days (1-3), as a fraction.
const fcChg=(f,h=2)=>f&&f.path[h-1]?f.path[h-1].price/f.start-1:0;
const fcPct=v=>(v>=0?'+':'−')+Math.abs(Math.round(v*100))+'%';
// One short clause for the To-Do list, or '' when there's nothing worth saying.
// kind: 'spike' (a Sell on a spike), 'sell', 'hold'.
function fcWhy(id,kind){const f=forecast(id);if(!f||!f.ok)return '';const c2=fcChg(f,2),i=Math.abs(fcChg(f,3))>Math.abs(c2)?3:2,c=fcChg(f,i),d=f.path[i-1];
  const when=fcDay(d.day),tip=`Forecast from the last 30 days: ${f.path.map(p=>`${fcDay(p.day)} ≈${g(p.price)}`).join(', ')}. On this item's last 10 days it missed by about ±${Math.round(f.err*100)}% vs ±${Math.round(f.naiveErr*100)}% for a no-change guess.`;
  const span=(cls,t)=>` · <span class="fc ${cls}" title="${esc(tip)}">${t}</span>`;
  if(kind==='spike'&&c<=-0.05)return span('hold',`likely back to ≈${gh(d.price)} by ${when}`);
  if(kind==='sell'&&c>=0.08)return span('wait',`forecast ${fcPct(c)} by ${when}: could wait`);
  if(kind==='sell'&&c<=-0.06)return span('hold',`forecast ${fcPct(c)} by ${when}: sell soon`);
  if(kind==='hold'&&c>=0.05)return span('sell',`forecast back up ${fcPct(c)} by ${when}`);
  if(kind==='hold'&&c<=-0.05)return span('hold',`still falling: ${fcPct(c)} by ${when}`);
  if(f.best&&f.best.v>=0.04&&kind!=='spike')return span('',`best day ${FCWD[f.best.wd]} (${fcPct(f.best.v)})`);
  return ''}
// Rows for the item dialog: the next 3 days, and the best weekday to sell.
function fcStats(id){const f=forecast(id);if(!f)return '';let h='';
  if(f.ok){const c=fcChg(f,3);h+=`<div class="fcrow"><span class="mut">Next 3 days</span><span class="fcdays">${f.path.map(p=>`<span><span class="mut">${esc(fcDay(p.day).slice(0,3))}</span> ${gh(p.price)}</span>`).join('')}<b class="${c>=0.03?'sell':c<=-0.03?'hold':'mut'}">${fcPct(c)}</b></span><span class="mut" title="Backtest: the forecast was checked against what actually happened on this item's last 10 days.">Beat a no-change guess by ${Math.round(f.skill*100)}% on the last 10 days · typical miss ±${Math.round(f.err*100)}%</span></div>`}
  else if(f.n)h+=`<div class="fcrow"><span class="mut">Forecast</span><span class="mut">None for this item: on its last 10 days a forecast did no better than assuming the price stays put.</span></div>`;
  if(f.best)h+=`<div><span class="mut">Best day to sell</span><b>${FCWD[f.best.wd]}</b> <span class="mut">${fcPct(f.best.v)} vs usual · weakest ${FCWD[f.worst.wd]} ${fcPct(f.worst.v)} (last 30 days)</span></div>`;
  return h}
