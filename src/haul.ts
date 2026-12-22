import { G, defOf, equippedInstances, makeItem } from './state';
import { ITEM_MAP } from './config';
import { stackIds } from './stacks';
import { resourcesIn } from './progression';

/** 与结算共享的随身清单。穿在身上的新装备也计入，保险物按实例排除。 */
export function carriedHaul(){
  const r=G.run;
  const insured=new Set(r.broughtUids);
  const all=[...r.bag,...equippedInstances()];
  const picked=all.filter(i=>!insured.has(i.uid));
  const fresh=picked.flatMap(stackIds);
  const keptIds=r.broughtIds??all.filter(i=>insured.has(i.uid)).map(i=>i.defId);
  const gear=picked.filter(i=>defOf(i).kind==='equipment');
  const food=fresh.filter(id=>ITEM_MAP[id].kind==='consumable');
  const materials=fresh.reduce((sum,id)=>{
    const d=ITEM_MAP[id];
    return d.kind==='material'&&d.grade!==4?sum+(d.materialValue??1):sum;
  },0);
  return {fresh,keptIds,gear,food,materials,stock:resourcesIn(fresh)};
}

/** 只在成功撤离时调用。装备保险仍保留原件，带入的食物只能带回实际剩下的份数。 */
export function bankHaul(haul:ReturnType<typeof carriedHaul>){
  for(const inst of haul.gear)G.save.stash.push(makeItem(inst.defId));
  for(const id of haul.food)G.save.stash.push(makeItem(id));
  G.save.materials+=haul.materials;
  for(const [grade,n] of Object.entries(haul.stock))G.save.stock[grade]=(G.save.stock[grade]||0)+n;
}
