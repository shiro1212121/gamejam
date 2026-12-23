import { EQUIP_SLOTS, ITEM_MAP, ITEMS, SLOT_LABEL, STYLES } from '../config';
import { defaultFilter, stockRows, type departurePlan } from '../equipment';
import { G, bagUsedCells } from '../state';
import { stackCount } from '../stacks';
import { artImg, bagMeter, emblem, esc } from './shared';
import { inventoryTitle, carryGrid, stackCard, equipmentSlots, closeButton } from './inventory';
import { buildSummary } from './buildAdvice';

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
    <select data-filter="slot" aria-label="按部位或食物筛选"><option value="">全部</option>${EQUIP_SLOTS.map(id=>option(id,SLOT_LABEL[id],filter.slot)).join('')}${option('food','食物',filter.slot)}</select>
    ${STYLES.length?`<select data-filter="style" aria-label="按流派筛选"><option value="">流派</option>${STYLES.map(s=>option(s.id,s.name,filter.style)).join('')}</select>`:''}
    ${ITEMS.some(d=>d.exclusiveEventId)?`<button data-act="filter" data-val="exclusive" aria-pressed="${filter.exclusive}" aria-label="事件专属"><span>事件</span>专属</button>`:''}
    <button data-act="filter" data-val="highest" aria-pressed="${filter.highest}" aria-label="高阶优先">高阶<span>优先</span></button>
    <button data-act="filter" data-val="clear">重置</button>
  </div>`;
}

function storage(){
  const {stash}=G.save,rows=stockRows(stash,filter),n=rows.reduce((sum,r)=>sum+r.n,0);
  return `<section class="kit-panel storage-panel" data-drop="stash" aria-label="仓库">
    <header class="kit-head"><h2>${artImg('props/chest-closed')}仓库</h2>
      <small>${n===stash.length?n:n+' / '+stash.length} 件</small>${closeButton()}</header>
    ${stash.length?filters():''}
    <div class="kit-scroll">
      ${rows.length?`<div class="kit-catalog">${rows.map(({it,n})=>stackCard(ITEM_MAP[it.defId],n,'stash',it.uid)).join('')}</div>`:
      `<div class="empty-catalog">${artImg('props/chest-open')}${stash.length?'没有符合筛选的物品':'把装备、食物或材料拖到这里'}</div>`}
    </div>
    <footer class="kit-foot"><span>${emblem('coin')}灵钱 <b>${G.save.materials}</b></span>
      ${STYLES.length?'<button class="text-btn" data-act="camp-tab" data-val="styles">搜集偏好 ›</button>':''}
    </footer>
  </section>`;
}

export function wardrobe(plan:ReturnType<typeof departurePlan>,solo:boolean,edition:string) {
  const {packed,left,cols,rows}=plan,{vault}=G.save;
  const used=bagUsedCells(packed);
  const supplies=vault.some(i=>ITEM_MAP[i.defId].kind==='material');
  return `<section id="camp" class="kit-screen ${solo?'kit-solo':'kit-pair'}" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="camp-heading">
    <section data-drop="vault" class="kit-panel pack-panel">
      ${inventoryTitle(true,solo)}
      <div class="kit-scroll">
        <div class="kit-section"><h3>穿戴装备</h3>
          ${supplies&&!solo?'<button class="btn tiny primary" data-act="store-materials">存入材料</button>':''}</div>
        ${equipmentSlots(G.save.worn,false)}
        ${buildSummary(false)}
        <div class="kit-section load-line">
          <h3>占用 ${used} / ${cols*rows} 格</h3>${bagMeter(used,cols*rows)}
          ${solo?'<button class="text-btn" data-act="camp-tab" data-val="gear">打开仓库 ›</button>':
            vault.length?'<button class="btn tiny" title="存入行囊内的物品，保留穿戴" data-act="store-all">全部存入</button>':''}
        </div>
        ${carryGrid(packed,cols,rows,false)}
        ${left.length?`<section class="kit-leftovers"><strong>空间不足 · 留在家中</strong>
          ${left.map(it=>`<div>${stackCard(ITEM_MAP[it.defId],stackCount(it),'vault',it.uid)}
            ${vault[0]?.uid===it.uid?'暂时放不下':`<button class="text-btn" data-act="pack-first" data-val="${esc(it.uid)}">优先带这件</button>`}</div>`).join('')}
        </section>`:''}
        ${edition}
      </div>
    </section>
    ${solo?'':storage()}
  </section>`;
}
