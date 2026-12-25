import { STYLE_IDS, type DiceDef, type DiceFace, type DiceType, type FaceKind, type ItemDef, type StyleId } from '../types';
import type { DuelRules } from './types';
import { activeAtOne, effectFields, enemyFields, specialRoles } from './duelFields';

export const diceSlot={weapon:'attack',armor:'defense',trinket:'search',shoes:'move'} as const;
export const diceTitle={attack:'攻击',defense:'防御',search:'搜集',move:'移动',chase:'追击',damage:'暴伤',
  riposte:'反击',divineAttack:'神符·攻',divineDefense:'神符·守',forcedCrit:'必暴'};
export type DieRole=keyof typeof diceTitle;
type Row={white:string[];blue:string[];red:string};
const tokens:Record<string,FaceKind>={攻:'attack',暴:'crit',盾:'defense',火:'poison',封:'seal',星:'star'};
export const qualityKey=(level:number)=>level===6?'red':level===5?'gold':level===3?'blue':'white';
export const qualityNames={white:'白',blue:'蓝',gold:'金',red:'红'};
export function parseFace(x:string,damage=false):DiceFace {
  if(damage){
    if(!/^(0|[1-9]\d?)$/.test(x))throw Error('暴伤骰面应为 0 至 99');
    return x==='0'?{icon:null}:{icon:'critUp',value:Number(x)};
  }
  if(x==='空')return {icon:null};
  if(/^神符(?:\*[1-9])?$/.test(x))return {icon:'divine',value:Number(x.split('*')[1]||1)};
  if(x==='攻攻攻')return {icon:'attack',value:3};
  if(!/^[攻暴盾火封星]{1,2}$/.test(x))throw Error('未知骰面 '+x);
  return {icon:tokens[x[0]],...(x[1]?{extra:tokens[x[1]]}:{})};
}
export function parseFaces(line:string,damage=false){
  const xs=line.trim().split(/\s+/);
  if(xs.length!==6)throw Error('每颗骰必须有六面，用空格分开');
  return xs.map(x=>parseFace(x,damage));
}
export const gearDieId=(style:StyleId,role:DieRole,grade:number,level:number)=>`@骰_${style}_${role}_${grade}_${level}`;
export const styledGear=(d:ItemDef)=>d?.kind==='equipment'&&STYLE_IDS.includes(d.styleId)&&Object.hasOwn(diceSlot,d.slot);
export const hasRedVariant=(d:ItemDef)=>styledGear(d)&&!d.exclusiveEventId&&d.grade===4&&['weapon','armor'].includes(d.slot);
export function compileDice(rules:DuelRules,dice:Record<string,DiceDef>,names:Record<string,string>) {
  const build=(style:StyleId,role:DieRole,grade:number,level:number,row?:Row)=>{
    const q=qualityKey(level),id=gearDieId(style,role,grade,level);
    const type:DiceType=role==='divineDefense'?'defense':role==='move'||role==='search'||role==='defense'?role:'attack';
    // 金装沿用同阶蓝装的完整骰面，额外骰数由 equipDice 按品质决定。
    const base=q==='gold'||q==='blue'?'blue':'white';
    const faces:DiceFace[]=row?parseFaces(q==='red'?row.red:row[base][grade-1],role==='damage'):
      Array.from({length:6},(_,i)=>({icon:role==='forcedCrit'?'crit':i<rules.resourceHits[base][grade-1]?type:null}));
    const name=qualityNames[q]+'·'+(names[style]||'')+diceTitle[role]+'骰';
    dice[id]={id,name,color:rules.colors[q],quality:level,styleId:style,grade,faces,type,
      ...(role===type?{}:{special:role as DiceDef['special']})};
  };
  for(const style of STYLE_IDS)for(let grade=1;grade<=4;grade++)for(const level of grade===4?[1,3,5,6]:[1,3,5]){
    for(const [role,row] of Object.entries(rules.faces[style]))build(style,role as DieRole,grade,level,row);
    if(style==='crit')build(style,'forcedCrit',grade,level);
    if(level!==6)for(const role of ['move','search'] as const)build(style,role,grade,level);
  }
}
export function equipDice(rules:DuelRules,d:ItemDef,level:number) {
  if(!styledGear(d))return;
  const q=qualityKey(level),n=rules.counts[q][d.grade-1];
  const id=gearDieId(d.styleId,diceSlot[d.slot],d.grade,level);
  d.lootLevel=level;
  d.diceIds=Array(n).fill(id);
  d.color=rules.colors[q];
  delete d.qualityManaSave;
}
export function checkDuel(rules:DuelRules,known:Set<string>,err:(area:string,msg:string)=>void,styleName:(id:StyleId)=>string=id=>id){
  const fail=(key:string,reason:string)=>err('斗法 · '+key,reason);
  if(!rules)return fail('规则','缺少战斗规则');
  const valid=(n:number,min=0,max=999)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  if(!valid(rules.rerollCap,1,20)||!valid(rules.critHit,1)||!valid(rules.avatarStars,1))fail('通用','重投上限、暴击伤害与降神星数必须是正整数，重投上限不超过 20');
  if(!Array.isArray(rules.avatarNames)||rules.avatarNames.length!==4||rules.avatarNames.some(n=>typeof n!=='string'||!n.trim()))fail('降神','请为四阶降神分别指定名称');
  for(const [key,max] of [['counts',10],['resourceHits',6]] as const){
    for(const id of key==='counts'?['white','blue','gold','red']:['white','blue']){
      const a=rules[key]?.[id];
      if(!Array.isArray(a)||a.length!==4||a.some((n,i)=>id==='red'&&i<3?n!==0:!valid(n,1,max)))fail(key+' '+id,'请逐阶检查骰数和有效面');
    }
  }
  for(const q of Object.keys(qualityNames))if(!/^#[0-9a-f]{6}$/i.test(rules.colors?.[q]))fail(q,'请使用六位十六进制骰色');
  for(const id of STYLE_IDS){
    const group=rules.effects?.[id],name=styleName(id);
    if(!group){fail(name,'缺少装备效果');continue;}
    for(const [k,label] of Object.entries(effectFields[id])){
      const vals=group[k] as number[];
      const max=k.endsWith('Pct')&&k!=='damagePct'?100:['cap','dice','extra','whenHit','targets'].includes(k)?12:999;
      if(!Array.isArray(vals)||vals.length!==4||vals.some((v,i)=>i===0&&!activeAtOne(id)?v!==0:!valid(v,0,max)))
        fail(name+' · '+label,'请填四个 0 到 '+max+' 之间的整数，未开启技能的一阶填 0');
    }
    const required=['attack','defense',...specialRoles[id]];
    for(const extra of Object.keys(rules.faces?.[id]||{}))if(!required.includes(extra))fail(name,'未知骰种 '+extra);
    for(const role of required){
      const row:Row=rules.faces?.[id]?.[role];
      const groupName=name+' · '+diceTitle[role]+'骰';
      if(!Array.isArray(row?.white)||!Array.isArray(row?.blue)||row.white.length!==4||row.blue.length!==4){
        fail(groupName,'白、蓝各需要四阶骰面');
        continue;
      }
      for(const [i,line] of [...row.white,...row.blue,row.red].entries()){
        try{
          if(typeof line!=='string')throw Error('缺少骰面');
          const faces=parseFaces(line,role==='damage');
          if(role.startsWith('divine')&&faces.some(f=>f.icon!=='divine'))throw Error('神符骰的六面都要填神符');
          if(!role.startsWith('divine')&&faces.some(f=>f.icon==='divine'))throw Error('神符只属于降神骰');
          if(['chase','riposte'].includes(role)&&faces.some(f=>[f.icon,f.extra].some(icon=>icon&&icon!=='attack')))
            throw Error('追击和反击只接受攻、攻攻、攻攻攻或空');
        }catch(e){
          const q=i===8?'红':i<4?'白':'蓝 / 金';
          const grade='一二三四'[i===8?3:i%4];
          fail(groupName+' '+q+' '+grade+'阶',e.message);
        }
      }
    }
  }
  for(const [id,key,label,min,max] of enemyFields){
    if(!valid(rules.enemyRules?.[id]?.[key],min,max))fail(label,`请输入 ${min} 至 ${max} 的整数`);
  }
  const tiger=rules.enemyRules?.tiger;
  if(tiger&&tiger.quiet>tiger.loud)fail('伏身听声','不重投带来的加攻不能高于重投');
  if(rules.enemyRules?.crane?.rerolls>rules.rerollCap)fail('过桥票','兑换次数不能超过重投持有上限');
  const dummy=rules.dummy;
  if(!valid(rules.seal?.bossMax)||!valid(rules.seal?.excessDamage)||!valid(rules.seal?.excessCap))fail('封印','封印上限与溢出伤害应为非负整数');
  if(!dummy||!valid(dummy.hp,1,99999)||!valid(dummy.taps,1)||!valid(dummy.intervalMs,100,10000)
    ||!Array.isArray(dummy.diceIds)||!dummy.diceIds.length||dummy.diceIds.length>32||dummy.diceIds.some(id=>!known.has(id)))fail('练功桩','请检查气血、连点参数与战斗骰引用');
}
