import { G, defOf, equippedInstances } from './state';
import { resourcesIn } from './progression';

/** 与结算共享的随身清单。穿在身上的新装备也计入，保险物按实例排除。 */
export function carriedHaul(){
  const r=G.run;
  const insured=new Set(r.broughtUids);
  const all=[...r.bag,...equippedInstances()];
  const picked=all.filter(i=>!insured.has(i.uid));
  const fresh=picked.map(i=>i.defId);
  const keptIds=r.broughtIds??all.filter(i=>insured.has(i.uid)).map(i=>i.defId);
  const gear=picked.filter(i=>defOf(i).kind==='equipment');
  const materials=picked.reduce((sum,i)=>{
    const d=defOf(i);
    return d.kind==='material'?sum+(d.materialValue||1):sum;
  },0);
  return {fresh,keptIds,gear,materials,stock:resourcesIn(fresh)};
}
