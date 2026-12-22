import { ENEMY_MAP, EQUIP_SLOTS, ITEM_MAP, RINGS, SLOT_LABEL, STYLE_MAP, itemSize } from '../config';
import { G, defOf, hasKey, mapLocks, openedDoorKeys } from '../state';
import { activeMap } from '../data/load';
import { gradeName } from '../progression';
import { stackCount } from '../stacks';
import { weaponNames, weaponOf } from '../art/held';
import type { ItemDef, ItemInstance } from '../types';
import { artImg, chestTone, emblem, esc, itemIcon } from './shared';
import '../styles/inventory.css';
import '../styles/stacks.css';

const slotName=(d:ItemDef)=>weaponNames[weaponOf(d)]||SLOT_LABEL[d.slot];
const shortName=(d:ItemDef)=>esc(ITEM_MAP[d.baseId]?.name||d.name);
function itemName(d:ItemDef){
  return [gradeName(d.grade),STYLE_MAP[d.styleId]?.name,slotName(d),d.name].filter(Boolean).join(' · ');
}
function mealAction(d:ItemDef){
  return `data-act="camp-tab" data-val="meals" data-info="${esc(d.id)}"`;
}

export function inventoryTitle(home:boolean,solo:boolean){
  const keys=mapLocks.filter(k=>hasKey(k.id)).length;
  return `<header class="kit-head">
    <h2 id="camp-heading">${artImg('props/bag')}${home?'随身背包':'随身行囊'}</h2>
    ${mapLocks.length?`<button data-act="keyring" aria-haspopup="dialog" class="key-access">${emblem('key')}钥匙库${keys?`<b>${keys}</b>`:''}</button>`:''}
    ${solo?closeButton():''}
  </header>`;
}
export const closeButton=()=>'<button class="kit-close" aria-label="收起" title="收起 · Esc" data-act="close">×</button>';

export function keyring(){
  const opened=openedDoorKeys(activeMap().id);
  return `<div class="key-title">${emblem('key')}<h2>钥匙库</h2><button class="kit-close" data-act="back-inspect" aria-label="关闭钥匙库" autofocus>×</button></div>
    <p class="key-note">击败精英自动入库，不占格，倒下也不丢。</p>
    <div class="key-list">${mapLocks.map(l=>{
      const used=opened.includes(l.door),held=hasKey(l.id),d=ITEM_MAP[l.id];
      const place=RINGS[l.host.ring].name.split(' · ').pop();
      const enemy=ENEMY_MAP[l.guard?.refId]?.name;
      return `<section data-key="${esc(l.id)}" class="${held?'collected':''}">
        <span class="key-mark">${itemIcon(d)}</span>
        <div><b>${shortName(d)}</b><strong>${esc(place)} · ${esc(l.host.label)} → ${esc(l.destination.label)}</strong>
          <small>${held?'来自':'击败'} ${esc(l.guard.label)} · ${esc(enemy)}</small></div>
        <em>${used?'已开启':held?'可开锁':'未取得'}</em>
      </section>`;
    }).join('')}</div>`;
}

/** 家中展示实际能装入的每个部位的第一件，只可预览。野外才是真正的穿脱槽。 */
export function equipmentSlots(items:ItemInstance[],field:boolean){
  return `<div class="eslots" id="equip-slots">${EQUIP_SLOTS.map(s=>{
    const it=items.find(i=>defOf(i)?.slot===s),d=it&&defOf(it);
    const label=d?itemName(d):SLOT_LABEL[s]+'空位';
    const action=d?`data-rarity="${d.rarity}" style="${chestTone(d)}" data-act="${field?'unequip':'inspect'}"
      data-val="${field?s:esc(it.uid)}" data-item="${esc(it.uid)}" data-source="${field?'equip':'vault'}"`:'disabled';
    return `<button class="eslot ${d?'filled':''}" data-slot="${s}" aria-label="${esc(label)}" ${action}>
      <small>${d?slotName(d):SLOT_LABEL[s]}</small>${d?itemIcon(d):'<i>＋</i>'}
      ${d?`<b>${shortName(d)}</b>`:''}</button>`;
  }).join('')}</div>`;
}

// 行囊保留真实长宽。脚下与仓库是列表，每张卡对应一件或同款一叠。
export function carryGrid(items:ItemInstance[],cols:number,rows:number,field:boolean){
  const cells=Array.from({length:cols*rows},(_,i)=>
    `<i aria-hidden="true" class="kit-cell" style="grid-area:${Math.floor(i/cols)+1}/${i%cols+1}"></i>`).join('');
  const cards=items.map(it=>{
    const first=defOf(it),mixed=it.stack?.some(id=>id!==it.defId);
    const d=mixed&&first.baseId?ITEM_MAP[first.baseId]:first;
    const {w,h}=itemSize(d),uid=esc(it.uid);
    const shape=h===1?(w===1?'single':'wide'):w===1?'tall':'square';
    const n=stackCount(it);
    const action=!field&&d.kind==='consumable'?mealAction(d):
      `data-source="${field?'bag':'vault'}" data-act="inspect" data-val="${uid}" data-item="${uid}"`;
    return `<button class="bag-item" data-shape="${shape}" ${action}
      data-rarity="${d.rarity}" aria-label="${esc(itemName(d))}${mixed?' · 多种品质':''}${n>1?' ×'+n:''}" style="${chestTone(d)}grid-area:${it.y+1}/${it.x+1}/span ${h}/span ${w}">
      ${itemIcon(d)}<b>${shortName(d)}</b>
      ${d.grade?`<small class="kit-grade">${gradeName(d.grade)}</small>`:''}
      ${n>1?`<em class="kit-count">×${n}</em>`:''}
    </button>`;
  }).join('');
  return `<div class="grid-scroll"><div class="bag-grid-v2" data-cols="${cols}" data-rows="${rows}" style="--cols:${cols};--rows:${rows}">
    ${cells}${cards}</div></div>`;
}
export function stackCard(d:ItemDef,n:number,source:'ground'|'stash'|'vault',id:string){
  const ground=source==='ground';
  const action=!ground&&d.kind==='consumable'?mealAction(d):
    `data-source="${source}" data-act="${ground?'pickup-one':'inspect'}" data-val="${esc(id)}" ${ground?'data-info="'+esc(d.id)+'"':'data-item="'+esc(id)+'"'}`;
  return `<button class="kit-item" ${action} data-rarity="${d.rarity}"
    aria-label="${ground?'捡起':''}${esc(itemName(d))}${n>1?' ×'+n:''}" style="${chestTone(d)}">
    ${itemIcon(d)}<b>${shortName(d)}</b>${d.grade?`<small class="kit-grade">${gradeName(d.grade)}</small>`:''}
    ${n>1?`<em>×${n}</em>`:''}
  </button>`;
}
