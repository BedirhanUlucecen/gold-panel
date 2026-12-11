// Shared by the gold panel and the duo panel. Plain globals, no build step.
var ITEMS={};
const DAY0=18262;
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const g=c=>{if(c==null||isNaN(c))return '—';c=Math.round(c);const n=c<0;c=Math.abs(c);const G=Math.floor(c/1e4),s=Math.floor(c%1e4/100),cc=c%100;return (n?'−':'')+(G?`${G}g ${String(s).padStart(2,'0')}s`:s?`${s}s ${String(cc).padStart(2,'0')}c`:`${cc}c`)};
// Same rules as g(), drawn with coin icons. The letters stay in the markup (hidden) so copy-paste still reads "12g 34s".
const gh=(c,cls='')=>{if(c==null||isNaN(c))return '<span class="mut">—</span>';c=Math.round(c);const n=c<0;c=Math.abs(c);const G=Math.floor(c/1e4),s=Math.floor(c%1e4/100),cc=c%100,p=[];
  if(G)p.push(`${G.toLocaleString('en-US')}<i class="coin cg">g</i>`);if(G||s)p.push(`${G?String(s).padStart(2,'0'):s}<i class="coin cs">s</i>`);if(!G)p.push(`${s?String(cc).padStart(2,'0'):cc}<i class="coin cc">c</i>`);
  return `<span class="money ${cls}">${n?'−':''}${p.join(' ')}</span>`};
const qty=n=>n>1?` <span class="qty">×${n.toLocaleString('en-US')}</span>`:'';
const ago=t=>{if(!t)return 'never';const m=Math.round((Date.now()/1000-t)/60);return m<2?'just now':m<90?`${m} min ago`:m<2880?`${Math.round(m/60)} h ago`:`${Math.round(m/1440)} days ago`};
const meta=id=>{const v=ITEMS[id];return v?{name:v[0],vbuy:v[1],vsell:v[2],cls:v[3],q:v[4],ilvl:v[5],rl:v[6],sub:v[7],slot:v[8],bind:v[9]}:{name:null,vbuy:0,vsell:0,cls:'',q:0,ilvl:0,rl:0,sub:'',slot:'',bind:''}};
const utf8=s=>{try{return new TextDecoder().decode(Uint8Array.from(s,c=>c.charCodeAt(0)))}catch(e){return s}};

/* ---- Lua SavedVariables reader (byte strings kept as latin1) ---- */
function parseLua(src){
  let i=0;const n=src.length,out={};
  const ws=()=>{for(;;){while(i<n&&src.charCodeAt(i)<=32)i++;if(src.startsWith('--',i)){if(src.startsWith('--[[',i)){const e=src.indexOf(']]',i);i=e<0?n:e+2}else{const e=src.indexOf('\n',i);i=e<0?n:e+1}}else break}};
  const str=()=>{const q=src[i++];let r='';for(;;){const c=src[i++];if(c===q)break;if(c==='\\'){const d=src[i++];if(d>='0'&&d<='9'){let k=d;while(k.length<3&&src[i]>='0'&&src[i]<='9')k+=src[i++];r+=String.fromCharCode(+k)}else r+=({n:'\n',t:'\t',r:'\r',a:'\x07',b:'\b',f:'\f',v:'\v','\n':'\n'})[d]??d}else r+=c}return r};
  const val=()=>{ws();const c=src[i];
    if(c==='{'){i++;const t={};let ai=1;for(;;){ws();if(src[i]==='}'){i++;break}
      let k;if(src[i]==='['){i++;k=val();ws();i++;ws();i++}else{const m=/^[A-Za-z_]\w*\s*=(?!=)/.exec(src.slice(i,i+80));if(m){k=m[0].replace(/\s*=$/,'').trim();i+=m[0].length}else k=ai++}
      t[k]=val();ws();if(src[i]===','||src[i]===';')i++}return t}
    if(c==='"'||c==="'")return str();
    const m=/^-?(0x[0-9a-fA-F]+|[0-9.]+(e[-+]?\d+)?|true|false|nil)/.exec(src.slice(i,i+40));
    if(!m)throw new Error('Unexpected '+src.slice(i,i+20));i+=m[0].length;
    return m[0]==='true'?true:m[0]==='false'?false:m[0]==='nil'?null:Number(m[0])};
  while(i<n){ws();if(i>=n)break;const m=/^[A-Za-z_]\w*/.exec(src.slice(i,i+80));if(!m)break;i+=m[0].length;ws();i++;out[m[0]]=val()}
  return out;
}

/* ---- CBOR (Auctionator stores its price lists this way) ---- */
function cbor(s){let p=0;const u=()=>s.charCodeAt(p++);
  const len=ai=>ai<24?ai:ai===24?u():ai===25?(u()<<8|u()):ai===26?((u()<<24>>>0)+(u()<<16)+(u()<<8)+u()):ai===27?(()=>{let v=0;for(let k=0;k<8;k++)v=v*256+u();return v})():-1;
  const rd=()=>{const b=u(),mt=b>>5,ai=b&31;
    if(mt===0)return len(ai);if(mt===1)return -1-len(ai);
    if(mt===2||mt===3){const l=len(ai);const r=s.slice(p,p+l);p+=l;return r}
    if(mt===4){const l=len(ai),a=[];if(l<0){while(s.charCodeAt(p)!==255)a.push(rd());p++}else for(let k=0;k<l;k++)a.push(rd());return a}
    if(mt===5){const l=len(ai),o={};if(l<0){while(s.charCodeAt(p)!==255){const k=rd();o[k]=rd()}p++}else for(let k=0;k<l;k++){const key=rd();o[key]=rd()}return o}
    if(mt===6){len(ai);return rd()}
    if(ai===20)return false;if(ai===21)return true;if(ai===22||ai===23)return null;
    const dv=new DataView(new ArrayBuffer(8));
    if(ai===25){const h=u()<<8|u();const e=h>>10&31,f=h&1023;const v=e===0?f*2**-24:e===31?(f?NaN:Infinity):(1+f/1024)*2**(e-15);return h>>15?-v:v}
    if(ai===26){for(let k=0;k<4;k++)dv.setUint8(k,u());return dv.getFloat32(0)}
    if(ai===27){for(let k=0;k<8;k++)dv.setUint8(k,u());return dv.getFloat64(0)}
    return null};
  return rd()}
function priceList(raw){const out={};const add=part=>{if(typeof part==='string'){const d=cbor(part);if(d&&d.serialized)addParts(d);else Object.assign(out,d)}else if(part&&typeof part==='object'){if(part.serialized||typeof part[1]==='string')addParts(part);else Object.assign(out,part)}};
  const addParts=t=>{for(let k=1;t[k]!=null;k++)add(t[k])};
  if(typeof raw==='string')add(raw);else if(raw&&(raw[1]!=null))addParts(raw);else if(raw)Object.assign(out,raw);return out}

/* hist is kept non-enumerable so saving prices to localStorage leaves it out. */
const withHist=(o,h)=>Object.defineProperty(o,'hist',{value:h,enumerable:false,writable:true});
/* ---- Market stats from an Auctionator price list ---- */
function marketStats(list){
  const counts={};for(const v of Object.values(list))if(v&&v.h&&typeof v.h==='object')for(const d in v.h)counts[d]=(counts[d]||0)+1;
  const top=Math.max(0,...Object.values(counts));const full=Object.keys(counts).map(Number).filter(d=>counts[d]>=top*0.5).sort((a,b)=>a-b);
  const last=full[full.length-1],prev=full.slice(0,-1).slice(-5);const med=a=>{const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length?(b.length%2?b[m]:(b[m-1]+b[m])/2):null};
  const items={};for(const[k,v]of Object.entries(list)){if(!/^\d+$/.test(k)||!v||!v.m)continue;const h=v.h||{},a=v.a||{},l=v.l||{};const pv=prev.map(d=>h[d]).filter(x=>x);const avg=pv.length?Math.round(med(pv)):null;
    // Some scans record a stack price as the unit price (10-30x too high): don't trust a "now" over 3x the average.
    let now=v.m;if(avg&&now>3*avg){now=[h[last],l[last]].find(x=>x&&x<=3*avg)||null}if(!now)continue;items[k]=[now,avg,(a[last]??0)]}
  // hist (the raw list) stays in memory only: the page keeps a small daily history of the items you care about.
  return withHist({lastDay:last,fullScans:full.length,items},list);
}

/* ---- KorksanLink → panel character ---- */
function idCounts(t){const o={};if(t&&t.items)for(const[k,v]of Object.entries(t.items)){const n=typeof v==='object'?v.count:v;if(n)o[k]=n}return o}
function fromKorksan(db){const s=db.snapshot||{},c=s.character||{};const gear={};for(const[sl,v]of Object.entries(s.gear||{}))if(v&&v.id)gear[sl]={id:v.id,name:utf8(v.name||''),ilvl:v.ilvl,sub:v.subType};
  const prof={};for(const p of Object.values(s.professions||{}))if(p&&p.name)prof[utf8(p.name)]=[p.level,p.max];
  return {name:utf8(c.name||'?'),class:c.class,race:c.race,sex:c.sex,level:c.level,gold:c.goldCopper,at:s.at||0,gear,professions:prof,bags:idCounts(db.bags),bank:idCounts(db.bank),mail:idCounts(db.mail),
    goldLog:Object.values(db.goldLog||{}).map(p=>[p[1],p[2]]).filter(p=>p[0]&&p[1]!=null),sold:salesFromLedger(db.ledger),costs:costsFromLedger(db.ledger),recipes:recipesFromDB(db.recipes),src:'save file'}}
/* Known recipes from KorksanLink's profession scan → {prof:{level,max,known:[[recipeID,itemID,makes,[[id,n]],name]]}} (same shape the export code carries since 0.3.2). */
function recipesFromDB(rec){const out={};for(const[k,p]of Object.entries(rec||{})){if(!p||!p.recipes)continue;
  const row=r=>[r.recipeID||0,r.itemID||0,r.makes||1,Object.values(r.reagents||{}).filter(x=>x&&x.itemID).map(x=>[x.itemID,x.count||1]),utf8(r.name||'')],all=Object.values(p.recipes).filter(Boolean);
  // `other` = recipes the profession window lists that this character has not learned: Coffer offers them as learnable.
  out[utf8(k)]={level:p.level,max:p.max,date:p.date,known:all.filter(r=>r.learned!==false).map(row),other:all.filter(r=>r.learned===false).map(row)}}return out}
/* Sales from KorksanLink's trade ledger → [[soldAt, name, id, qty, unit]]. Sale letters are logged when the mail is read, so the sale time is worked out from the letter's age. */
function salesFromLedger(led){return Object.values(led||{}).filter(e=>e&&e.kind==='sold'&&(e.item||e.id)).map(e=>{const q=e.qty||1;return [(e.at||0)-Math.floor((e.approxDaysAgo||0)*86400),utf8(e.item||''),e.id||0,q,e.unit||(e.total?Math.round(e.total/q):0)]}).slice(-60)}
/* What you paid for auction-house buys → [[id, name, qty with known price, copper paid, qty at unknown price, qty sold since first buy, last buy]].
   Same as KorksanLink 0.3.4's Export.lua: a buy hook is dropped when an "Auction won" letter for the same item and count comes within 2 days. */
function costsFromLedger(led){const L=Object.values(led||{}).filter(e=>e&&(e.item||e.id)),hooks=[],buys=[],ago=e=>(e.at||0)-Math.floor((e.approxDaysAgo||0)*86400),lc=x=>utf8(x||'').toLowerCase();
  for(const e of L){const q=e.qty||null,paid=e.total||(e.unit&&q?e.unit*q:null);
    if(e.kind==='bought'){const b={id:e.id||0,name:utf8(e.item||''),qty:q,paid,at:e.at||0};hooks.push(b);buys.push(b)}
    else if(e.kind==='won'){const at=ago(e),b={id:e.id||0,name:utf8(e.item||''),qty:q,paid,at};const h=hooks.find(h=>!h.dup&&h.name&&lc(h.name)===lc(e.item)&&(!q||!h.qty||h.qty===q)&&Math.abs(h.at-at)<=172800);
      if(h){h.dup=true;b.paid=b.paid||h.paid;b.qty=b.qty||h.qty;b.id=b.id||h.id}buys.push(b)}}
  const rows={},order=[];for(const b of buys){if(b.dup)continue;const k=b.id?'i'+b.id:'n'+b.name.toLowerCase();let r=rows[k];if(!r){r=rows[k]={id:b.id,name:b.name,qty:0,paid:0,unk:0,sold:0,first:b.at,last:b.at};order.push(k)}
    if(b.qty>0&&b.paid)r.qty+=b.qty,r.paid+=b.paid;else r.unk+=b.qty||1;r.first=Math.min(r.first,b.at);r.last=Math.max(r.last,b.at)}
  for(const e of L)if(e.kind==='sold'){const r=(e.id&&rows['i'+e.id])||rows['n'+lc(e.item)]||order.map(k=>rows[k]).find(r=>r.name.toLowerCase()===lc(e.item));if(r&&ago(e)>=r.first)r.sold+=e.qty||1}
  return order.map(k=>{const r=rows[k];return [r.id,r.name,r.qty,r.paid,r.unk,r.sold,r.last]})}
// Purchase costs from an export code (0.3.4, v4+). Older codes don't carry them: null means "not known".
const normCosts=c=>c==null?null:luaArr(c).map(r=>{r=luaArr(r);return [+r[0]||0,String(r[1]||''),+r[2]||0,+r[3]||0,+r[4]||0,+r[5]||0,+r[6]||0]});
/* ---- export codes from the KorksanLink button (KLP1 = panel, KLD1 = duo) ---- */
function decodeCode(code){const m=/^(KLP1|KLD1):([A-Za-z0-9+/=]+)$/.exec((code||'').trim());if(!m)throw new Error('That isn\'t a KorksanLink code: it should start with KLP1: or KLD1:.');return {kind:m[1],data:JSON.parse(utf8(atob(m[2])))}}
// Lua's JSON writes an empty list as {} (and sometimes a list as {"1":..}): always hand back an array.
const luaArr=x=>Array.isArray(x)?x:x&&typeof x==='object'?Object.values(x):[];
function fromCode(code){const {kind,data:d}=decodeCode(code);if(kind==='KLD1')throw new Error('That is a duo code: it goes into the duo panel. Left-click the button in game for your panel code.');
  return {name:d.name,class:d.class,race:d.race,sex:d.sex,level:d.level,gold:d.gold,at:d.at,gear:d.gear||{},professions:d.professions||{},bags:d.bags||{},bank:d.bank||{},mail:d.mail||{},names:d.names||{},goldLog:luaArr(d.goldLog),sold:luaArr(d.sold),costs:(d.v||0)>=4?normCosts(d.costs??[]):null,recipes:normRecipes(d.recipes),src:'export code'}}
// Lua's JSON writes an empty list as {}: turn every reagent list back into an array.
function normRecipes(r){const out={};for(const[k,p]of Object.entries(r||{})){if(!p)continue;out[k]={level:p.level,max:p.max,date:p.date,known:Object.values(p.known||{}).map(x=>[x[0],x[1],x[2]||1,Object.values(x[3]||{}),x[4]||'']),other:Object.values(p.other||{}).map(x=>[x[0],x[1],x[2]||1,Object.values(x[3]||{}),x[4]||''])}}return out}
/* ---- browser storage ---- */
function local(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}}
function loadItems(cb){return fetch('items.json').then(r=>r.json()).then(j=>{ITEMS=j;cb&&cb()}).catch(()=>{})}
/* ---- Umbral Market, EU PvP. Returns {items:{id:[now, 5-day avg|null, listed, market, sold per day, sale rate, average sale price]}, at} ---- */
const UM='https://umbralmarket.com/api/forever/v1';
const umCache={};
async function umbral(faction,withHistory=true){
  const houses=await (await fetch(`${UM}/houses?region=eu`)).json();const set=houses.sets.find(x=>x.ruleset==='pvp');const house=set.houses[faction];
  let hist=null;if(withHistory){const c=umCache[house];if(c&&Date.now()-c.at<3600e3)hist=c.h;else{hist=await (await fetch(`${UM}/history?region=eu&house=${house}`)).json();umCache[house]={h:hist,at:Date.now()}}}
  const cur=await (await fetch(`${UM}/items?region=eu&set=${set.set}&faction=${faction}`)).json();
  const f=cur.fields,today=Math.floor(cur.scanned/86400);const med=a=>{const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length?(b.length%2?b[m]:(b[m-1]+b[m])/2):null};
  const iM=hist?hist.fields.indexOf('mkt'):-1,days=hist?hist.days.map(t=>Math.floor(t/86400)):[];
  const items={};for(const row of cur.rows){const r={};f.forEach((k,i)=>r[k]=row[i]);if(r.bkey||r.sfx||!r.minp)continue;
    let avg=null;if(hist){const h=hist.items[r.id]||[];const pv=[];for(let i=days.length-1;i>=0&&pv.length<5;i--)if(days[i]<today&&h[i]&&h[i][iM])pv.push(h[i][iM]);avg=pv.length?Math.round(med(pv)):null}
    items[r.id]=[r.minp,avg,r.qty,r.mkt,r.sold_per_day==null?null:Math.round(r.sold_per_day*100)/100,r.sale_rate??null,r.avg_sale??null]}
  // hist stays in memory only (about 1 MB): the page keeps a small daily history of the items you care about.
  return withHist({items,at:cur.scanned,src:'Umbral Market',lastDay:today-DAY0,house},hist);
}
/* ---- look picker: WoW skin (default), or the dark ledger. A small dropdown under the button. ---- */
const THEMES={wow:'WoW',ledger:'Ledger',dark:'Dark'};
function applyTheme(m){const d=document.documentElement;if(!THEMES[m])m='wow';if(m==='dark')delete d.dataset.skin;else d.dataset.skin=m;
  d.dataset.theme='dark';return m}
function setupTheme(btn){let m=applyTheme(local('gp-theme'));if(!btn)return;
  const menu=document.createElement('div');menu.className='lookmenu';menu.id='lookMenu';menu.setAttribute('role','menu');menu.hidden=true;
  const desc={wow:'Game interface',ledger:'Clockwork Companion printed sheet',dark:'Dark brown'};
  menu.innerHTML=Object.entries(THEMES).map(([k,v])=>`<button role="menuitemradio" data-look="${k}"><b>${v}</b><span>${desc[k]}</span></button>`).join('');
  btn.after(menu);
  const sync=()=>{btn.textContent='Look: '+THEMES[m];for(const b of menu.children)b.setAttribute('aria-checked',b.dataset.look===m)};
  const open=on=>{menu.hidden=!on;btn.setAttribute('aria-expanded',on);if(on)(menu.querySelector('[aria-checked=true]')||menu.firstChild).focus()};
  btn.onclick=e=>{e.stopPropagation();open(menu.hidden)};
  menu.onclick=e=>{const b=e.target.closest('[data-look]');if(!b)return;m=applyTheme(b.dataset.look);local('gp-theme',m);sync();open(false);btn.focus();dispatchEvent(new Event('resize'))};
  menu.onkeydown=e=>{const items=[...menu.children],i=items.indexOf(document.activeElement);
    if(e.key==='Escape'){open(false);btn.focus()}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();items[(i+(e.key==='ArrowDown'?1:items.length-1))%items.length].focus()}};
  document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target))open(false)});
  sync()}
// Look picker: radio cards inside the Settings panel (WoW, Ledger, Dark), applied at once
function lookPicker(box){if(!box)return;let m=applyTheme(local('gp-theme'));const desc={wow:'Game interface',ledger:'Clockwork Companion printed sheet',dark:'Dark brown'};
  box.innerHTML=Object.entries(THEMES).map(([k,v])=>`<button type="button" role="radio" data-look="${k}" title="${desc[k]}"><b>${v}</b></button>`).join('');
  const sync=()=>{for(const b of box.children){const on=b.dataset.look===m;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1}};
  const pick=k=>{m=applyTheme(k);local('gp-theme',m);sync();dispatchEvent(new Event('resize'))};
  box.onclick=e=>{const b=e.target.closest('[data-look]');if(b)pick(b.dataset.look)};
  box.onkeydown=e=>{if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const it=[...box.children],i=it.findIndex(b=>b.dataset.look===m),n=it[(i+(e.key==='ArrowDown'||e.key==='ArrowRight'?1:it.length-1))%it.length];pick(n.dataset.look);n.focus()};
  sync()}
// Settings: the gear opens a panel that slides over the page from the right; the page under it stays as it was
// WoW look's top bar picture (default Blacksmith), optionally fading into the page. Kept in gp-bg; the head script applies it before paint.
const BGS=['sunset','ragefire','oasis','forge','castle','tower','kalimdor','ekingdoms','orgarena','moltencore','stratholme','wailing','zulgurub','zulfarrak','maraudon','brd','goldrush','goblinmine','goldencity'];
function applyBg(b){const d=document.documentElement;const im=b.img||'forge';if(im!=='sunset'&&BGS.includes(im))d.dataset.bg=im;else delete d.dataset.bg;if(b.fade===true)d.dataset.fade='';else delete d.dataset.fade}
function bgPicker(){const sel=document.getElementById('bgSel'),fade=document.getElementById('bgFade');if(!sel)return;const b=local('gp-bg')||{};
  sel.value=BGS.includes(b.img)?b.img:'forge';fade.checked=b.fade===true;applyBg(b);
  const save=()=>{const v={img:sel.value,fade:fade.checked};local('gp-bg',v);applyBg(v);dispatchEvent(new Event('resize'))};sel.onchange=save;fade.onchange=save}
function setupSettings(btn,dlg,close,lookBox){lookPicker(lookBox);bgPicker();if(!btn||!dlg)return;
  btn.onclick=()=>{dlg.showModal();dlg.classList.add('open')};
  const shut=()=>{dlg.classList.remove('open');setTimeout(()=>dlg.close(),160)};
  close&&(close.onclick=shut);dlg.addEventListener('cancel',e=>{e.preventDefault();shut()});
  dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)shut()}});
  dlg.addEventListener('close',()=>btn.focus())}

/* ---- portraits: race/sex art from the game, or the player's own uploaded picture (gp-portraits, by character name) ---- */
const RACES={orc:'orc',troll:'troll',tauren:'tauren',scourge:'scourge',undead:'scourge',human:'human',dwarf:'dwarf',gnome:'gnome',nightelf:'nightelf','night elf':'nightelf',bloodelf:'bloodelf','blood elf':'bloodelf',draenei:'draenei',goblin:'goblin'};
function racePortrait(race,sex){const r=RACES[String(race||'').toLowerCase()],s=sex===3?'female':sex===2?'male':null;return r&&s?`img/wow/portrait-${s}-${r}.png`:null}
const classIcon=c=>`img/wow/class-${String(c||'warrior').toLowerCase()}.png`;
function myPortrait(name){return name?(local('gp-portraits')||{})[name]||null:null}
function setMyPortrait(name,url){if(!name)return;const m=local('gp-portraits')||{};if(url)m[name]=url;else delete m[name];local('gp-portraits',m)}
// Middle square of the picture, 128px JPEG (a few KB, small enough to share in the duo room).
function makePortrait(file){return new Promise((ok,bad)=>{const img=new Image(),u=URL.createObjectURL(file);img.onload=()=>{const n=Math.min(img.width,img.height),c=document.createElement('canvas');c.width=c.height=128;
  c.getContext('2d').drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,128,128);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',.85))};img.onerror=()=>bad(new Error('That file isn\'t a picture this browser can read.'));img.src=u})}
