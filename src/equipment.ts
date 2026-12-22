import { BAG, BARE_DICE, EQUIP_SLOTS, ITEM_MAP, diceByIds } from './config';
import { G, defOf, equippedInstances, makeItem } from './state';
import { groupStackEntries } from './stacks';
import { planBag } from './packing';
import { combatDicePool, curTile, dicePool } from './board';
import { chestDice } from './chestRoll';
import { chestTiers } from './data/chestRules';
import { unopened } from './loot';
import { styleRanks } from './progression';
import type { ChestTier, ItemDef, ItemInstance, RunState } from './types';

/** 只按基础行囊试装。预览按格显示，出发时按实物 uid 从家中取走食物。 */
export function departurePlan(vault=G.save.vault) {
  const cols=BAG.cols, rows=BAG.rows+G.save.upgrades.bag;
  const groups=groupStackEntries(vault);
  const plan=planBag([],groups.map(g=>g.item),cols,rows);
  const heads=new Set(plan.packed.map(it=>it.uid));
  const packedUids=groups.filter(g=>heads.has(g.item.uid)).flatMap(g=>g.uids);
  return {...plan,cols,rows,packedUids};
}

/** 只给实际带入的装备保险，带出的食物当场扣除，撤离按剩余实物入库。 */
export function launchInventory(run:RunState) {
  const plan=departurePlan();
  run.bag=plan.packed.map(({defId,x,y,stack})=>({...makeItem(defId),x,y,...(stack?{stack:[...stack]}:{})}));
  const insured=run.bag.filter(i=>defOf(i).kind==='equipment');
  run.broughtUids=insured.map(i=>i.uid);
  run.broughtIds=insured.map(i=>i.defId);
  const packed=new Set(plan.packedUids);
  G.save.vault=G.save.vault.filter(i=>!packed.has(i.uid)||defOf(i).kind==='equipment');
  return plan;
}

/** 营地只试穿实际带入的每栏首件。局内严格按已穿戴的实物计算。 */
export function fittingRoom(packed?:ItemInstance[]) {
  if(G.run.active)return equippedInstances();
  const list=packed||departurePlan().packed;
  return EQUIP_SLOTS.flatMap(slot=>list.filter(i=>defOf(i)?.slot===slot).slice(0,1));
}

/** 仅构造新顺序，不写存档。保留保险库的装箱优先级，换出件回到候选的原位。 */
export function vaultExchange(uid:string,expected?:string) {
  if(G.run.active)return;
  const {stash,vault}=G.save;
  const i=stash.findIndex(x=>x.uid===uid);
  const slot=i>=0&&defOf(stash[i])?.slot;
  if(!slot)return;
  const old=fittingRoom().find(it=>defOf(it).slot===slot);
  const j=old?vault.findIndex(t=>t.uid===old.uid):vault.findIndex(t=>defOf(t).slot===slot);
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

export function compareGear(d:ItemDef,base=fittingRoom()) {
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
