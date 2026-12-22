import { lootLights } from '../art/lootLight';
import type { ChestTier, DiceDef, ItemDef, RingDef } from '../types';

export const chestTiers={
  low:{name:'低级箱',dice:3},
  medium:{name:'中级箱',dice:5},
  high:{name:'高级箱',dice:7},
} as const;
export const defaultQuality=[1,1,2,3,4,5,6,6];
export const defaultTier=(ring:number):ChestTier=>ring<=0?'low':ring===1?'medium':'high';
export const chestCap=(ring:RingDef,index:number)=>ring?.chestGradeMax??(index<=0?1:index===1?2:4);
export const qualityName=(level:number)=>lootLights[level-1].name+'品';
export const qualityId=(base:string,level:number)=>'@箱'+level+'_'+base;
export const regionalItem=(d:ItemDef,cap:number)=>!!d&&!d.exclusiveEventId&&(d.grade??1)<=cap;

/** 只列当前箱子能达到的档位，相邻同色合并。重骰提示和行记读取相同配置。 */
export function qualityBands(table:number[],dice=table.length-1){
  const bands:{min:number;max:number;level:number}[]=[];
  for(const [i,level] of table.slice(0,dice+1).entries()){
    const prev=bands.at(-1);
    if(prev?.level===level)prev.max=i;
    else bands.push({min:i,max:i,level});
  }
  return bands.map(({min,max,level})=>({range:min===max?String(min):min+'–'+max,level}));
}

/** 先补空面，再补副图标，原有颜色和流派图标不变。 */
function improveDie(die:DiceDef,level:number,id:string,points:number):DiceDef {
  const faces=die.faces.map(f=>({...f}));
  for(let i=0;i<points;i++){
    const blank=faces.find(f=>!f.icon);
    if(blank){blank.icon=die.type;continue;}
    const single=faces.find(f=>!f.extra&&f.icon===die.type)??faces.find(f=>!f.extra);
    if(!single)break;
    single.extra=die.type;
  }
  return {...die,id,faces,name:qualityName(level)+'·'+die.name};
}

/**
 * 地区决定原款和品阶，开箱命中数只决定同款的品质。用稳定 ID 存进原有行囊、
 * 仓库和保险库，不向编辑器的物品表加六份副本。升阶时保留同一品质。
 */
export function registerChestQualities(defs:ItemDef[],items:Record<string,ItemDef>,dice:Record<string,DiceDef>,savePerLevel:number){
  for(const index of lootLights.keys()){
    const level=index+1,name=qualityName(level);
    for(const base of defs){
      if(base.exclusiveEventId||base.kind==='quest')continue;
      const id=qualityId(base.id,level);
      const d:ItemDef={...base,id,baseId:base.id,name:name+'·'+base.name,lootLevel:level,
        upgradeTo:base.upgradeTo?qualityId(base.upgradeTo,level):undefined};
      if(d.kind==='material')d.materialValue=(base.materialValue||1)+index;
      if(d.kind==='consumable')d.manaRestore=(base.manaRestore||0)+index;
      if(d.kind==='equipment'&&index){
        const ids=[...(base.diceIds||[])];
        let remaining=index;
        for(const [pos,k] of ids.entries()){
          const die=dice[k];
          if(!die||die.type!=='attack'&&die.type!=='defense')continue;
          const room=die.faces.reduce((sum,f)=>sum+(!f.icon?2:f.extra?0:1),0);
          const points=Math.min(remaining,room);
          if(!points)continue;
          const key=qualityId(k,level)+'+'+points;
          dice[key]??=improveDie(die,level,key,points);
          ids[pos]=key;
          remaining-=points;
          if(!remaining)break;
        }
        d.diceIds=ids;
        // 纯资源装备或所有战斗面都已双图标时，余下品质转为省灵力。
        if(remaining)d.qualityManaSave=savePerLevel*remaining;
      }
      items[id]=d;
    }
  }
}
