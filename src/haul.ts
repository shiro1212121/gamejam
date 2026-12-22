import { G, defOf, emptyEquipped, equippedInstances, makeItem } from './state';
import { ITEM_MAP } from './config';
import { stackIds } from './stacks';
import { resourcesIn } from './progression';
import { departurePlan } from './equipment';
import type { ItemInstance } from './types';

/** 同一份清单既用于预览也用于实际入仓。舍利只计用料，不折灵钱。 */
export function materialValue(ids:string[]){
  const materials=ids.reduce((sum,id)=>{
    const d=ITEM_MAP[id];
    return d.kind==='material'&&d.grade!==4?sum+(d.materialValue??1):sum;
  },0);
  return {materials,stock:resourcesIn(ids)};
}

/** 包含出门带入的装备。任务物件由剧情核对，钥匙归钥匙库。 */
export function carriedHaul(){
  const bag=G.run.bag.filter(i=>defOf(i).kind!=='quest');
  const worn=equippedInstances();
  const all=[...bag,...worn];
  const ids=all.flatMap(stackIds);
  const gear=all.filter(i=>defOf(i).kind==='equipment');
  const food=ids.filter(id=>ITEM_MAP[id].kind==='consumable');
  return {bag,worn,ids,gear,food,...materialValue(ids)};
}

/** 出发已从家中取走实物。撤离只归还当下所持，倒下则一件也不归还。 */
export function settleInventory(success:boolean,haul=carriedHaul()){
  if(!G.run.active)return;
  if(success){
    // 家中逐件存，保留首件 UID，混堆拆出的每份仍有自己的品质和唯一编号。
    const returned=haul.bag.flatMap(it=>stackIds(it).map((defId,n)=>
      n?makeItem(defId):{uid:it.uid,defId}));
    G.save.vault.unshift(...returned);
    G.save.worn=haul.worn.map(({uid,defId})=>({uid,defId}));
  }
  delete G.run.departure;
  G.run.bag=[];
  G.run.equipped=emptyEquipped();
  G.run.active=false;
  return haul;
}

/** 只有玩家主动存入时才转移实物、结算材料。整叠移动按格子对应的 UID 操作。 */
export function storeCarry(mode:'all'|'materials'|'stack',uid?:string,count?:number){
  if(G.run.active)return;
  const s=G.save;
  let moving:ItemInstance[];
  if(mode==='stack'){
    // 混合品质时，单件按钮指向该品质的实物。整叠拖放仍只认首件。
    const group=departurePlan().groups.find(g=>g.item.uid===uid||count===1&&g.uids.includes(uid));
    if(!group)return;
    const n=count??group.uids.length;
    if(!Number.isSafeInteger(n)||n<1||n>group.uids.length)return;
    const selected=new Set(n===1?[uid]:group.uids.slice(0,n));
    moving=s.vault.filter(it=>selected.has(it.uid));
  }else moving=s.vault.filter(it=>mode==='all'||defOf(it).kind==='material');
  if(!moving.length)return;
  const moved=new Set(moving.map(i=>i.uid));
  const goods=moving.filter(it=>defOf(it).kind!=='material');
  const {stock,materials}=materialValue(moving.map(i=>i.defId));
  s.vault=s.vault.filter(i=>!moved.has(i.uid));
  s.stash.push(...goods);
  s.materials+=materials;
  for(const [grade,n] of Object.entries(stock))s.stock[grade]=(s.stock[grade]||0)+n;
  return {count:moving.length,goods:goods.length,stock,materials};
}
