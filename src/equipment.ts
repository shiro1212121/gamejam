import { BARE_DICE, EQUIP_SLOTS, ITEM_MAP, diceByIds } from './config';
import { G, applySearchGear, bagSize, defOf, equippedInstances } from './state';
import { groupStackEntries } from './stacks';
import { planBag } from './packing';
import { combatDicePool, curTile, dicePool } from './board';
import { chestDice } from './chestRoll';
import { chestTiers } from './data/chestRules';
import { unopened } from './loot';
import { styleRanks } from './progression';
import type { ChestTier, ItemDef, ItemInstance, RunState } from './types';

/** 储物箱不参与出门排布。每一格保留原实物清单，混品质的堆也能准确存回。 */
export function departurePlan(vault=G.save.vault,worn=G.save.worn) {
  const {cols,rows}=bagSize(worn);
  const groups=groupStackEntries(vault);
  const plan=planBag([],groups.map(g=>g.item),cols,rows);
  const heads=new Set(plan.packed.map(it=>it.uid));
  const packedUids=groups.filter(g=>heads.has(g.item.uid)).flatMap(g=>g.uids);
  return {...plan,cols,rows,groups,packedUids};
}

/** 取物、做饭或增带食物都先试装，新增件不能把其他物品挤出本趟行囊。 */
export function canPackMore(moving:ItemInstance[]){
  const packed=new Set(departurePlan(G.save.vault.concat(moving)).packedUids);
  return moving.every(i=>packed.has(i.uid))&&departurePlan().packedUids.every(uid=>packed.has(uid));
}

/** 只有实际装入行囊的物品和穿在身上的装备离家。溢出项留在原随身清单。 */
export function launchInventory(run:RunState) {
  const plan=departurePlan();
  const s=G.save,packed=new Set(plan.packedUids);
  run.departure={worn:s.worn.map(it=>({...it})),vault:s.vault.filter(i=>packed.has(i.uid))};
  run.bag=plan.packed;
  const gear=[...s.worn,...run.bag.filter(i=>defOf(i).kind==='equipment')];
  run.broughtUids=gear.map(i=>i.uid);
  run.broughtIds=gear.map(i=>i.defId);
  for(const it of s.worn){
    const d=defOf(it);
    run.equipped[d.slot]=it;
    applySearchGear(run,d);
  }
  s.worn=[];
  s.vault=s.vault.filter(i=>!packed.has(i.uid));
  return plan;
}

/** 换衣、换包、卸下和收纳已穿戴装备都先试排，不会挤掉原本能带走的物品。 */
export function changeHomeGear(uid:string,action:'wear'|'remove'|'store'){
  const s=G.save;
  if(G.run.active)return '请先回到家园';
  const wearing=action==='wear';
  const source=wearing?[...s.vault,...s.stash]:s.worn;
  const it=source.find(i=>i.uid===uid),d=it&&defOf(it);
  if(!it||d.kind!=='equipment'||!EQUIP_SLOTS.includes(d.slot))return '装备已移动';
  const old=s.worn.find(i=>defOf(i).slot===d.slot);
  const worn=s.worn.filter(i=>i!==old);
  const vault=s.vault.filter(i=>i!==it);
  const stash=s.stash.filter(i=>i!==it);
  if(wearing)worn.push(it);
  if(action==='store')stash.push(it);
  else if(old)vault.push(old);
  const next=new Set(departurePlan(vault,worn).packedUids);
  if((old&&action!=='store'&&!next.has(old.uid))||departurePlan().packedUids.some(id=>id!==uid&&!next.has(id)))
    return '行囊放不下，请先存入部分物品';
  Object.assign(s,{worn,vault,stash});
  return '';
}

/** 玩家点选换入同部位物品后，才把行囊中的旧件放进仓库。 */
export function vaultExchange(uid:string,expected?:string) {
  if(G.run.active)return;
  const {stash,vault}=G.save;
  const i=stash.findIndex(x=>x.uid===uid);
  const slot=i>=0&&defOf(stash[i])?.slot;
  if(!slot)return;
  const j=vault.findIndex(t=>defOf(t).slot===slot);
  if(j<0||expected&&vault[j].uid!==expected)return;
  const next=vault.slice(),home=stash.slice();
  next[j]=stash[i];home[i]=vault[j];
  const plan=departurePlan(next);
  return {out:vault[j],incoming:stash[i],vault:next,stash:home,plan};
}

function resourceFaces(gear:ItemDef[],type:'move'|'search'|'chest',tier:ChestTier) {
  const dice=gear.flatMap(d=>diceByIds(d.diceIds));
  const pool=type==='chest'?chestDice(tier,dice):dicePool(type,dice);
  const icon=type==='chest'?'search':type;
  const counts=new Map<string,number>();
  for(const die of pool){
    const rate=die.faces.filter(f=>f.icon===icon).length+'/'+die.faces.length;
    counts.set(rate,(counts.get(rate)||0)+1);
  }
  return [...counts].map(([rate,n])=>rate+(n>1?'×'+n:'')).join('、');
}

export function compareGear(d:ItemDef,base=equippedInstances()) {
  const before=base.map(defOf);
  const from=before.find(old=>old.slot===d.slot);
  const after=[...before.filter(old=>old.slot!==d.slot),d];
  const left=styleRanks(before),right=styleRanks(after);
  const styles=Array.from(new Set([from?.styleId,d.styleId])).filter(Boolean).map(id=>({
    prior:left.find(r=>r.def.id===id),next:right.find(r=>r.def.id===id),
  })).filter(pair=>pair.prior||pair.next);
  const tier=(G.run.active&&curTile()?unopened(curTile())?.tier:undefined)??'low';
  const labels={move:'移动',search:'探查',chest:chestTiers[tier].dice+' 骰箱'};
  const faces=(['move','search','chest'] as const).map(type=>({
    label:labels[type],prior:resourceFaces(before,type,tier),next:resourceFaces(after,type,tier),
  })).filter(row=>row.prior!==row.next);
  const oldPool=combatDicePool(before),newPool=combatDicePool(after);
  const replaced=oldPool.includes(BARE_DICE.attack)&&!newPool.includes(BARE_DICE.attack)?'徒手攻击骰':
    oldPool.includes(BARE_DICE.defense)&&!newPool.includes(BARE_DICE.defense)?'基础防御骰':'';
  return {from,styles,faces,battle:{prior:oldPool.length,next:newPool.length,replaced}};
}

export type StoreFilter={slot:string;style:string;exclusive:boolean;highest:boolean};
export const defaultFilter=():StoreFilter=>({slot:'',style:'',exclusive:false,highest:true});

/** 只合并列表上的同型号，不合并存档里的实物。操作始终针对行首的那个 uid。 */
export function stockRows(stash:ItemInstance[],filter:StoreFilter) {
  const rows=new Map<string,{it:ItemInstance;n:number}>();
  for(const it of stash) {
    const d=ITEM_MAP[it.defId];
    if(!d || (filter.slot==='food'?d.kind!=='consumable':filter.slot&&d.slot!==filter.slot) || (filter.style&&d.styleId!==filter.style)
      || (filter.exclusive&&!d.exclusiveEventId))continue;
    const row=rows.get(d.id);
    if(row)row.n++;
    else rows.set(d.id,{it,n:1});
  }
  const list=[...rows.values()];
  if(filter.highest)list.sort((a,b)=>(defOf(b.it).grade||0)-(defOf(a.it).grade||0)||(defOf(b.it).lootLevel??1)-(defOf(a.it).lootLevel??1));
  return list;
}
