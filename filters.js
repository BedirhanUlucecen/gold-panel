// Filter bars for the panel's tabs. Choices are kept in this browser (gp-filters) between visits.
// Uses $, esc, meta, local from common.js.

/* ---- item categories ---- */
const GEMS=new Set([774,818,1206,1210,1529,1705,3864,7909,7910,12361,12364,12799,12800]);
const CATS=['Ore & stone','Herbs','Cloth & leather','Elementals','Gems','Gear','Consumables','Recipes','Other'];
function itemCat(id){const m=meta(id);if(GEMS.has(+id))return 'Gems';
  if(m.cls==='Trade Goods'){if(m.sub==='Metal & Stone')return 'Ore & stone';if(m.sub==='Herb')return 'Herbs';if(m.sub==='Cloth'||m.sub==='Leather')return 'Cloth & leather';if(m.sub==='Elemental')return 'Elementals'}
  if(m.cls==='Weapon'||m.cls==='Armor')return 'Gear';if(m.cls==='Consumable')return 'Consumables';if(m.cls==='Recipe')return 'Recipes';return 'Other'}

// Item type, the way the game groups items.
const TYPES=['Equipment','Reagents','Consumables','Recipes','Quest items','Containers','Other'];
function itemType(id){const c=meta(id).cls;return c==='Weapon'||c==='Armor'?'Equipment':c==='Trade Goods'||c==='Reagent'?'Reagents':c==='Consumable'?'Consumables':c==='Recipe'?'Recipes':c==='Quest'?'Quest items':c==='Container'?'Containers':'Other'}
const SRC={Bags:'bags',Bank:'bank',Mail:'mail'};
// Which inventories a tab counts: nothing picked = all three.
const fSources=tab=>{const s=(fget(tab,'where')||[]).map(x=>SRC[x]).filter(Boolean);return s.length?s:['bags','bank','mail']};
/* ---- state ---- */
const FIL=local('gp-filters')||{};
// Drop choices from older versions of the bars.
for(const[t,o]of Object.entries(FIL))for(const k of Object.keys(o||{}))if(!['q','where','who','type'].includes(k)&&!(k==='cat'&&t==='tGoods'))delete o[k];
const fget=(tab,k)=>FIL[tab]?.[k];
function fset(tab,k,v){FIL[tab]=FIL[tab]||{};if(v==null||v===''||(Array.isArray(v)&&!v.length))delete FIL[tab][k];else FIL[tab][k]=v;local('gp-filters',FIL)}
const fActive=tab=>Object.keys(FIL[tab]||{}).length>0;
// Tests used while rendering rows. Chips: nothing picked = everything passes.
const fChip=(tab,k,v)=>{const s=fget(tab,k);return !s||!s.length||s.includes(v)};
const fText=(tab,name)=>{const q=(fget(tab,'q')||'').toLowerCase().trim();return !q||String(name||'').toLowerCase().includes(q)};
const fMin=(tab,k,v,scale=1e4)=>{const m=parseFloat(fget(tab,k));return !m||(v||0)>=m*scale};

/* ---- the bar ----
   spec items: {type:'q'} | {type:'chips',k,opts:[...],label} | {type:'who'} | {type:'min',k,label,unit} */
function buildFilters(tab,spec,onChange){const box=document.createElement('div');box.className='filters';box.dataset.ftab=tab;
  let h='';for(const s of spec){
    if(s.type==='q')h+=`<input type="search" class="fq" data-k="q" placeholder="Search items" aria-label="Search items" value="${esc(fget(tab,'q')||'')}">`;
    else if(s.type==='who')h+=`<select class="fwho" data-k="who" aria-label="Character"></select>`;
    else if(s.type==='min')h+=`<label class="fmin"><span>${esc(s.label)}</span><input type="number" min="0" step="any" inputmode="decimal" data-k="${s.k}" value="${esc(fget(tab,s.k)||'')}" placeholder="0">${s.unit?`<span class="mut">${esc(s.unit)}</span>`:''}</label>`;
    else if(s.type==='chips'&&(s.k==='cat'||s.k==='type'))continue;
    else if(s.type==='chips')h+=`<div class="fchips" role="group" aria-label="${esc(s.label)}" data-k="${s.k}">${s.opts.map(o=>`<button type="button" class="chipbtn" data-v="${esc(o)}" aria-pressed="${(fget(tab,s.k)||[]).includes(o)}">${esc(o)}</button>`).join('')}</div>`}
  h+=`<button type="button" class="fclear ghost" hidden>Clear filters</button><span class="fcount mut" aria-live="polite"></span>`;
  const cat=spec.find(s=>s.type==='chips'&&(s.k==='cat'||s.k==='type'));if(cat)h+=`<div class="fchips frow" role="group" aria-label="${esc(cat.label)}" data-k="${cat.k}">${cat.opts.map(o=>`<button type="button" class="chipbtn" data-v="${esc(o)}" aria-pressed="${(fget(tab,cat.k)||[]).includes(o)}">${esc(o)}</button>`).join('')}</div>`;
  box.innerHTML=h;
  box.addEventListener('input',e=>{const k=e.target.dataset.k;if(!k||e.target.tagName==='SELECT')return;fset(tab,k,e.target.value.trim());onChange()});
  box.addEventListener('change',e=>{if(e.target.tagName!=='SELECT')return;fset(tab,'who',e.target.value);onChange()});
  box.addEventListener('click',e=>{const b=e.target.closest('.chipbtn');if(b){const k=b.parentElement.dataset.k,cur=new Set(fget(tab,k)||[]);cur.has(b.dataset.v)?cur.delete(b.dataset.v):cur.add(b.dataset.v);fset(tab,k,[...cur]);b.setAttribute('aria-pressed',cur.has(b.dataset.v));onChange();return}
    if(e.target.closest('.fclear')){delete FIL[tab];local('gp-filters',FIL);for(const i of box.querySelectorAll('input'))i.value='';for(const c of box.querySelectorAll('.chipbtn'))c.setAttribute('aria-pressed',false);const w=box.querySelector('.fwho');if(w)w.value='';onChange()}});
  return box}
// After each render: character list, which category chips have anything, "showing x of y".
function updateFilters(tab,{shown,total,names,present}){const box=document.querySelector(`.filters[data-ftab="${tab}"]`);if(!box)return;
  const w=box.querySelector('.fwho');if(w){const cur=fget(tab,'who')||'';w.innerHTML='<option value="">Everyone</option>'+(names||[]).map(n=>`<option>${esc(n)}</option>`).join('');w.value=(names||[]).includes(cur)?cur:'';w.hidden=(names||[]).length<2}
  if(present)for(const c of box.querySelectorAll('[data-k="cat"] .chipbtn,[data-k="type"] .chipbtn'))c.hidden=!present.has(c.dataset.v)&&c.getAttribute('aria-pressed')!=='true';
  box.querySelector('.fclear').hidden=!fActive(tab);box.querySelector('.fcount').textContent=fActive(tab)&&total?`Showing ${shown} of ${total}`:''}
