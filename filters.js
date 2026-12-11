// Filter bars for the panel's tabs. Choices are kept in this browser (gp-filters) between visits.
// Uses $, esc, meta, local from common.js.

/* ---- item categories ---- */
const GEMS=new Set([774,818,1206,1210,1529,1705,3864,7909,7910,12361,12364,12799,12800]);
const CATS=['Ore & stone','Herbs','Cloth & leather','Elementals','Gems','Gear','Consumables','Recipes','Other'];
function itemCat(id){const m=meta(id);if(GEMS.has(+id))return 'Gems';
  if(m.cls==='Trade Goods'){if(m.sub==='Metal & Stone')return 'Ore & stone';if(m.sub==='Herb')return 'Herbs';if(m.sub==='Cloth'||m.sub==='Leather')return 'Cloth & leather';if(m.sub==='Elemental')return 'Elementals'}
  if(m.cls==='Weapon'||m.cls==='Armor')return 'Gear';if(m.cls==='Consumable')return 'Consumables';if(m.cls==='Recipe')return 'Recipes';return 'Other'}

// Item type, the way the game groups items.
// gold silhouettes on item-type chips (game-icons.net, CC BY 3.0: Lorc, Delapouite, Caro Asercion)
const TYPEIC={Equipment:'equipment',Reagents:'reagents',Consumables:'consumables',Other:'other'};
const TYPES=['Equipment','Reagents','Consumables','Recipes','Quest items','Containers','Other'];
function itemType(id){const c=meta(id).cls;return c==='Weapon'||c==='Armor'?'Equipment':c==='Trade Goods'||c==='Reagent'?'Reagents':c==='Consumable'?'Consumables':c==='Recipe'?'Recipes':c==='Quest'?'Quest items':c==='Container'?'Containers':'Other'}
const SRC={Bags:'bags',Bank:'bank',Mail:'mail'};
// Which inventories a tab counts. All three start on; each icon turns one off (stored as 'hide'); all off = nothing.
const fSources=tab=>{const h=fget(tab,'hide')||[];return Object.keys(SRC).filter(x=>!h.includes(x)).map(x=>SRC[x])};
const fSourceNames=tab=>{const h=fget(tab,'hide')||[];return Object.keys(SRC).filter(x=>!h.includes(x))};
/* ---- state ---- */
const FIL=local('gp-filters')||{};
// Older versions stored the icons that were ON ('where', empty = all); turn that into the ones that are off.
for(const o of Object.values(FIL))if(o&&Array.isArray(o.where)){const w=o.where.filter(x=>SRC[x]);if(w.length)o.hide=Object.keys(SRC).filter(x=>!w.includes(x));delete o.where}
// Drop choices from older versions of the bars.
for(const[t,o]of Object.entries(FIL))for(const k of Object.keys(o||{}))if(!['q','hide','who','type'].includes(k)&&!(k==='cat'&&t==='tGoods')&&!(t==='tCraft'&&['prof','liq','src'].includes(k)))delete o[k];
const fget=(tab,k)=>FIL[tab]?.[k];
function fset(tab,k,v){FIL[tab]=FIL[tab]||{};if(v==null||v===''||(Array.isArray(v)&&!v.length))delete FIL[tab][k];else FIL[tab][k]=v;local('gp-filters',FIL)}
const fActive=tab=>Object.keys(FIL[tab]||{}).length>0;
// Tests used while rendering rows. Chips: nothing picked = everything passes.
const fChip=(tab,k,v)=>{const s=fget(tab,k);return !s||!s.length||s.includes(v)};
const fText=(tab,name)=>{const q=(fget(tab,'q')||'').toLowerCase().trim();return !q||String(name||'').toLowerCase().includes(q)};
const fMin=(tab,k,v,scale=1e4)=>{const m=parseFloat(fget(tab,k));return !m||(v||0)>=m*scale};

/* ---- the bar ----
   spec items: {type:'q'} | {type:'chips',k,opts:[...],label} | {type:'who'} | {type:'min',k,label,unit} */
const ICONS={
  Bags:'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 5V4a2.5 2.5 0 0 1 5 0v1"/><path d="M3 5.5h10l-.8 8H3.8z"/><path d="M6.5 8.5h3"/></svg>',
  Bank:'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6 8 2.5 14 6"/><path d="M3 6.5h10M3.5 13.5h9M4.5 7v5.5M8 7v5.5M11.5 7v5.5"/></svg>',
  Mail:'<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="4" width="12" height="8.5" rx="1"/><path d="m2.5 4.5 5.5 4.5 5.5-4.5"/></svg>'};
const TIPS={Bags:'Bags: count what you carry',Bank:'Bank: count your bank (as of your last visit)',Mail:'Mail: count your mailbox (as of your last visit)'};
// Layout: item-type chips on the left; character, Bags/Bank/Mail icons and a small search on the right.
function buildFilters(tab,spec,onChange){const box=document.createElement('div');box.className='filters';box.dataset.ftab=tab;
  const pressed=(k,o)=>(fget(tab,k)||[]).includes(o);let left='',right='';
  for(const s of spec){
    if(s.type==='chips'&&s.k==='where')right+=`<div class="ficons" role="group" aria-label="Where" data-k="where">${s.opts.map(o=>`<button type="button" class="chipbtn icon" data-v="${esc(o)}" aria-pressed="${!(fget(tab,'hide')||[]).includes(o)}" aria-label="${esc(TIPS[o]||o)}" data-tip="${esc(o)}">${ICONS[o]||esc(o)}<img class="gicon" src="img/wow/icon-${o.toLowerCase()}.png" alt=""></button>`).join('')}</div>`;
    else if(s.type==='chips')left+=`<div class="fchips" role="group" aria-label="${esc(s.label)}" data-k="${s.k}">${s.opts.map(o=>`<button type="button" class="chipbtn" data-v="${esc(o)}" aria-pressed="${pressed(s.k,o)}">${TYPEIC[o]?`<i class="ftic" style="--u:url(img/gi/type-${TYPEIC[o]}.svg)" aria-hidden="true"></i>`:''}${esc(o)}</button>`).join('')}</div>`;
    else if(s.type==='who')right=`<select class="fwho" data-k="who" aria-label="Character"></select>`+right;}
  left+=`<button type="button" class="fclear" hidden>Clear</button>`;
  if(spec.some(s=>s.type==='q'))right+=`<input type="search" class="fq" data-k="q" placeholder="Search" aria-label="Search items" value="${esc(fget(tab,'q')||'')}">`;
  let h=`<div class="fleft">${left}</div><div class="fright">${right}</div>`;
  box.innerHTML=h;
  box.addEventListener('input',e=>{const k=e.target.dataset.k;if(!k||e.target.tagName==='SELECT')return;fset(tab,k,e.target.value.trim());onChange()});
  box.addEventListener('change',e=>{if(e.target.tagName!=='SELECT')return;fset(tab,'who',e.target.value);onChange()});
  box.addEventListener('click',e=>{const b=e.target.closest('.chipbtn');if(b){const k=b.parentElement.dataset.k;if(k==='where'){const h=new Set(fget(tab,'hide')||[]);h.has(b.dataset.v)?h.delete(b.dataset.v):h.add(b.dataset.v);fset(tab,'hide',[...h]);b.setAttribute('aria-pressed',!h.has(b.dataset.v));onChange();return}
    const cur=new Set(fget(tab,k)||[]);cur.has(b.dataset.v)?cur.delete(b.dataset.v):cur.add(b.dataset.v);fset(tab,k,[...cur]);b.setAttribute('aria-pressed',cur.has(b.dataset.v));onChange();return}
    if(e.target.closest('.fclear')){delete FIL[tab];local('gp-filters',FIL);for(const i of box.querySelectorAll('input'))i.value='';for(const c of box.querySelectorAll('.chipbtn'))c.setAttribute('aria-pressed',!!c.closest('[data-k=where]'));const w=box.querySelector('.fwho');if(w)w.value='';onChange()}});
  return box}
// After each render: character list, which category chips have anything, "showing x of y".
function updateFilters(tab,{shown,total,names,present}){const box=document.querySelector(`.filters[data-ftab="${tab}"]`);if(!box)return;
  const w=box.querySelector('.fwho');if(w){const cur=fget(tab,'who')||'';w.innerHTML='<option value="">Everyone</option>'+(names||[]).map(n=>`<option>${esc(n)}</option>`).join('');w.value=(names||[]).includes(cur)?cur:'';w.hidden=(names||[]).length<2}
  if(present)for(const c of box.querySelectorAll('[data-k="cat"] .chipbtn,[data-k="type"] .chipbtn'))c.hidden=!present.has(c.dataset.v)&&c.getAttribute('aria-pressed')!=='true';
  box.querySelector('.fclear').hidden=!fActive(tab);const home=box.parentElement&&(box.parentElement.querySelector(':scope>.panelfoot')||box.parentElement);let cnt=home&&home.querySelector(':scope>.fcount');if(!cnt&&home){cnt=document.createElement('p');cnt.className='fcount foot-count mut';cnt.setAttribute('aria-live','polite');home.append(cnt)}
  if(cnt)cnt.textContent=fActive(tab)&&total?`Showing ${shown} of ${total}`:''}
