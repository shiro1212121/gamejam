import { EQUIP_SLOTS, ITEMS, SLOT_LABEL, STYLES, STYLE_MAP, activeMap, itemSize } from '../config';
import { defaultFilter, stockRows } from '../equipment';
import { gradeName } from '../progression';
import { G, defOf, vaultSlots } from '../state';
import type { PackingPlan } from '../packing';
import type { ItemInstance } from '../types';
import { chestTone, esc, itemIcon } from './shared';

let filter=defaultFilter();
export function filterStore(key:string,value='') {
  if(key==='clear')filter=defaultFilter();
  if(key==='slot')filter.slot=value;
  if(key==='style')filter.style=value;
  if(key==='exclusive')filter.exclusive=!filter.exclusive;
  if(key==='highest')filter.highest=!filter.highest;
}

function filters() {
  const option=(v:string,title:string,current:string)=>`<option value="${esc(v)}" ${current===v?'selected':''}>${esc(title)}</option>`;
  return `<div class="store-filters">
    <select data-filter="slot" aria-label="按部位筛选"><option value="">全部部位</option>${EQUIP_SLOTS.map(id=>option(id,SLOT_LABEL[id],filter.slot)).join('')}</select>
    ${STYLES.length?`<select data-filter="style" aria-label="按流派筛选"><option value="">全部流派</option>${STYLES.map(s=>option(s.id,s.name,filter.style)).join('')}</select>`:''}
    ${ITEMS.some(d=>d.exclusiveEventId)?`<button data-act="filter" data-val="exclusive" aria-pressed="${filter.exclusive}">事件专属</button>`:''}
    <button data-act="filter" data-val="highest" aria-pressed="${filter.highest}">高阶优先</button>
    <button data-act="filter" data-val="clear">重置筛选</button>
  </div>`;
}

function stockLine(it:ItemInstance,amount:number,plan?:PackingPlan) {
  const full=!plan&&G.save.vault.length>=vaultSlots();
  const d=defOf(it),sz=itemSize(d),uid=esc(it.uid);
  const style=STYLE_MAP[d.styleId];
  const meta=style?`${gradeName(d.grade)}·${esc(style.name)}·${SLOT_LABEL[d.slot]}`:d.slot?SLOT_LABEL[d.slot]+` · ${sz.w}×${sz.h}`:d.kind==='material'?'材料':'丹药';
  const value=d.kind==='material'?d.materialValue||1:Math.max(2,(d.power||2)*2);
  const stays=plan?.left.some(i=>i.uid===it.uid);
  const forge=activeMap().forgeCosts&&d.upgradeTo;
  return `<div class="store-row ${stays?'pack-aside':''}">
    <button class="itemchip" data-rarity="${d.rarity}" style="${chestTone(d)}" data-item="${uid}" data-act="${plan?'vault':'stash'}" data-val="${uid}">
      ${itemIcon(d)}<span><b>${esc(d.name)}${amount>1?` ×${amount}`:''}</b><small>${meta}${style?' · '+sz.w+'×'+sz.h:''}</small></span>
      <b class="${full?'warn':''}">${plan?'存放':full?`折算 +${value}`:'取出'}</b>
    </button>
    <button class="try-item" data-act="inspect" data-val="${uid}" aria-label="查看${esc(d.name)}">${d.slot?'试穿':'查看'}${forge?'<small>升阶</small>':''}</button>
    ${stays?`<div><b>留在家中</b>${G.save.vault[0]===it?'':`<button class="text-btn" data-act="pack-first" data-val="${uid}">优先带这件</button>`}</div>`:''}
  </div>`;
}

export function wardrobe(plan:PackingPlan) {
  const {stash,vault}=G.save;
  const rows=stockRows(stash,filter),n=rows.reduce((sum,r)=>sum+r.n,0);
  return `<p class="storage-note">撤离带回的装备会放入储物箱。取出的道具随身携带，点击「存放」可放回箱中。</p>${vault.length>=vaultSlots()?'<p class="caution">随身背包已满。点「试穿」可换下同部位的装备。折算会消耗一件，需再次确认。</p>':''}
    ${stash.length?filters():''}
    <div class="stores"><section><h3>储物箱 · ${n===stash.length?n:n+' / '+stash.length} 件${n>rows.length?` <small>${rows.length} 款</small>`:''}</h3>
      <div class="item-list">${rows.map(({it,n})=>stockLine(it,n)).join('')||`<p class="blank-note">${stash.length?'没有匹配的物品。试试重置筛选。':'撤离带回的新装备会放在这里。'}</p>`}</div>
    </section><section><h3>随身背包 · ${vault.length}/${vaultSlots()}</h3>
      <div class="item-list">${vault.map(it=>stockLine(it,1,plan)).join('')||'<p class="blank-note">从储物箱选好下次要带的装备。</p>'}</div>
    </section></div>`;
}
