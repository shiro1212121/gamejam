import { ITEM_MAP, itemSize } from './config';
import type { ItemInstance } from './types';

/** 首件仍在 defId，余件按拾取次序记录各自的品质版本。 */
export const stackIds=(it:ItemInstance):string[]=>[it.defId,...(it.stack||[])];
export const stackCount=(it:ItemInstance)=>1+(it.stack?.length||0);
export const stackKey=(id:string)=>ITEM_MAP[id]?.baseId||id;

export function stackLimit(id:string):number {
  const d=ITEM_MAP[id];
  if(!d||(d.kind!=='consumable'&&d.kind!=='material'))return 1;
  if(d.kind==='material'&&d.grade===4)return 1;
  const {w,h}=itemSize(d);
  return w===1&&h===1?10:1;
}

/** 写入非空的一堆。拆出首件时自动让下一件接替，不改变该格的 UID。 */
export function setStack(it:ItemInstance,ids:string[]){
  if(!ids.length)throw new Error('物品堆至少需要一件');
  it.defId=ids[0];
  if(ids.length>1)it.stack=ids.slice(1);
  else delete it.stack;
}

/** 仓库和随身背包仍逐件保存。试排时记录对应的单件 UID，未装入的实物留在家里。 */
export function groupStackEntries(items:ItemInstance[]){
  type Group={item:ItemInstance;uids:string[]};
  const groups:Group[]=[],open=new Map<string,Group>();
  for(const source of items){
    const key=stackKey(source.defId),limit=stackLimit(source.defId);
    if(limit===1){
      groups.push({item:{...source},uids:[source.uid]});
      continue;
    }
    for(const id of stackIds(source)){
      let g=open.get(key);
      if(!g){
        const item={...source,defId:id};
        delete item.stack;
        g={item,uids:[]};
        open.set(key,g);
        groups.push(g);
      }else (g.item.stack??=[]).push(id);
      g.uids.push(source.uid);
      if(stackCount(g.item)===limit)open.delete(key);
    }
  }
  return groups;
}

export const groupStacks=(items:ItemInstance[])=>groupStackEntries(items).map(g=>g.item);
