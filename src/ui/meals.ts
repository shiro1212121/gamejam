import { ITEM_MAP, MEALS, UPGRADE_DEFS, activeMap } from '../config';
import type { departurePlan } from '../equipment';
import { supplyName } from '../progression';
import { G } from '../state';
import type { ItemDef } from '../types';
import { bagMeter, esc, itemIcon } from './shared';

type Departure=ReturnType<typeof departurePlan>;

/** 家中按确切款式和品质备餐。能否带出以合堆后的排布为准。 */
function provisions(plan:Departure) {
  const list=new Map<string,{d:ItemDef;home:number;ready:number;packed:number}>();
  const packed=new Set(plan.packedUids);
  for(const [source,items] of [['home',G.save.stash],['ready',G.save.vault]] as const){
    for(const it of items){
      const d=ITEM_MAP[it.defId];
      if(d?.kind!=='consumable')continue;
      const row=list.get(d.id)??{d,home:0,ready:0,packed:0};
      row[source]++;
      if(packed.has(it.uid))row.packed++;
      list.set(d.id,row);
    }
  }
  return [...list.values()];
}

export function foodSummary(plan:Departure) {
  const carried=provisions(plan).filter(p=>p.packed);
  return carried.map(p=>esc(p.d.name)+' ×'+p.packed).join('、');
}

function restores(d:ItemDef){
  return [d.hpRestore?'气血 +'+d.hpRestore:'',d.manaRestore?'灵力 +'+d.manaRestore:''].filter(Boolean).join('　');
}

function quantity(d:ItemDef,kind:'cook'|'pack-food',max:number,value:number) {
  const cook=kind==='cook',label=cook?'制作份数':'随身总量';
  const off=max?'':'disabled';
  return `<div class="meal-count" data-food-row>
    <label>${label}<input type="number" inputmode="numeric" aria-label="${esc(d.name)}${label}" min="${cook?1:0}" max="${max||1}"
      step="1" value="${value||1}" ${off}></label>
    <button class="btn tiny ${max?'primary':''}" data-act="${kind}" data-val="${esc(d.id)}" ${off}>
      ${cook?'制作':value?'调整':'带上'}</button>
  </div>`;
}

function recipe(d:ItemDef) {
  const held=G.save.stock[d.grade]||0;
  const reserve=activeMap().useStock?UPGRADE_DEFS.reduce((n,u)=>
    n+u.needs.slice(G.save.upgrades[u.key]).flat().reduce((k,need)=>k+(need.grade===d.grade?need.count:0),0),0):0;
  return `<div class="meal-row">
    <div class="meal-label">${itemIcon(d)}<div><b>${esc(d.name)}</b><small>${restores(d)}</small></div></div>
    <span class="meal-stock">每份用 ${esc(supplyName(d.grade))} ×1<small>库存 ${held}${reserve?' · 修行还需 '+reserve:''}</small></span>
    ${quantity(d,'cook',held,1)}
  </div>`;
}

export function mealPanel(plan:Departure,used:number) {
  const unlocked=G.save.story.done.includes('soy');
  const rows=provisions(plan);
  return `<section class="meals">
    <div class="meal-heading"><h3>出发备餐</h3><span>行囊 ${used} / ${plan.cols*plan.rows} 格</span>${bagMeter(used,plan.cols*plan.rows)}</div>
    ${rows.length?`<p>填写本趟想带的总份数，填 0 存回家。同款每格最多 10 份，倒下会丢失随身食物。</p>
      ${rows.map(({d,home,ready,packed})=>`<div class="meal-row">
        <div class="meal-label">${itemIcon(d)}<div><b>${esc(d.name)}</b><small>${restores(d)}</small></div></div>
        <span class="meal-stock">家中 ${home} · 随身 ${ready}
          ${packed<ready?`<small class="warn">只装得下 ${packed} 份</small>`:''}</span>
        ${quantity(d,'pack-food',home+ready,ready)}
      </div>`).join('')}`:'<p>还没有食物。可以带回野外的补给，或在家里做几份。</p>'}
    ${plan.left.length?'<p class="warn">行囊放不下的物品会留在家中，出发前可去储物箱调整。</p>':''}
    <h3>在家制作</h3>
    ${unlocked?`<p>做好的食物放在家中。带进桃源后，可在战斗外按份食用。</p>
      ${MEALS.map(recipe).join('')}
      ${activeMap().useStock?'<p class="meal-reserve">修行还需的数量按全部升满计算。可以先做食物，用料不够时再进桃源搜集。</p>':''}`:
      '<p>先把酱油带回家，婶婶就能教你做饭了。</p>'}
  </section>`;
}
