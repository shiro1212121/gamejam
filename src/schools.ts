import { DICE_MAP, diceByIds, diceCategory } from './config';
import { rollContext } from './technique';
import type { CombatBreakdown, CombatState, DiceDef, DiceFace, FaceResult, Impact, ItemDef, StyleId, StyleRank } from './types';

/** detail 用于场上提示，note 只补充到展开的战斗记录。 */
export type EffectCue = { name:string; detail:string; note?:string };
type Roll = (d:DiceDef)=>FaceResult;
const rank=(s:CombatState,id:StyleId)=>s.styles?.find(a=>a.def.id===id);
const amount=(a:StyleRank,n:number)=>Math.floor(n/a.def.threshold);
const tierDie=(a:StyleRank,defense=false)=>DICE_MAP[(defense?a.def.guardDice:a.def.bonusDice)?.[a.grade-1]];
export const icons=(face:DiceFace)=>face.extra?[face.icon,face.extra]:[face.icon];

/** 看实穿部位和实骰。心法提档不算多穿一件，奇遇鞋饰的战斗骰同样有效。 */
export function isLimitedStyle(id:'ward'|'counter',gear:ItemDef[]) {
  const pieces=gear.filter(d=>d.styleId===id);
  if(pieces.length!==1)return false;
  const {slot,diceIds}=pieces[0];
  return (slot==='shoes'||slot==='trinket')&&!diceByIds(diceIds).some(d=>diceCategory(d.type)==='combat');
}

export const critWait=(baseDice:number)=>baseDice>=4?1:2;
export const comboExtraTurn=(turn:number,baseDice:number)=>turn===2||(baseDice>=4&&turn>2&&(turn-2)%3===0);

export function nextDice(s:CombatState){
  const bonus=DICE_MAP.ty_combo_atk1;
  if(bonus&&rank(s,'combo')?.pieces>=4&&comboExtraTurn(s.turn,s.dice.length))return [...s.dice,bonus];
  const avatar=rank(s,'avatar');
  if(!avatar||!s.divineTurns)return s.dice;
  return s.dice.map(d=>tierDie(avatar,d.type==='defense')||d);
}

/** 预览不传 roll。只算已能确定的配对、保底与追骰数，不生成任何随机骰。 */
export function castHero(s:CombatState,base:FaceResult[],roll:Roll|undefined,effects:EffectCue[],parts:CombatBreakdown) {
  const hero=base.slice();
  if(s.divineTurns) {
    s.divineTurns--;
    effects.push({name:'降神',detail:`${hero.length} 枚神骰 · 出手后余 ${s.divineTurns} 回合`});
    parts.techniqueStar=rank(s,'avatar')?.pieces>=3;
    if(parts.techniqueStar)effects.push({name:'降神',detail:'心法判定多算 1 星'});
  }
  const combo=rank(s,'combo');
  if(combo && tierDie(combo)) {
    if(base.length>s.dice.length)effects.push({name:'连击',detail:'本轮加投 1 枚一阶攻击骰'});
    // 复合面只算一个金攻面。旧金攻只用来凑对，不能再算伤害、心法或继续留存。
    const gold=({face}:FaceResult)=>face.color===combo.def.colorId && icons(face).includes('attack');
    const current=hero.filter(gold).length,stored=s.gold||0;
    let faces=current+stored,used=0;
    while(used<combo.limit && used<amount(combo,faces)) {
      used++;
      if(!roll)continue;
      const extra:FaceResult={...roll(tierDie(combo)),bonus:'combo'};
      hero.push(extra);
      if(gold(extra))faces++;
    }
    parts.comboChases=used;
    s.gold=Number(combo.pieces>=2&&!used&&current===1);
    if(s.gold)effects.push({name:'连击',detail:'留 1 个金攻面供下轮配对'});
    if(used)effects.push({name:'连击',detail:`${stored?'上轮留金凑对 · ':''}${roll?'':'将'}追投 ${used} 枚`,note:`共 ${faces} 个金色攻击面`});
  }
  const crit=rank(s,'crit');
  if(crit && tierDie(crit)){
    if(crit.pieces>=4&&s.prevMiss>=critWait(s.dice.length)){
      const i=hero.findIndex(d=>icons(d.face).includes('attack'));
      if(i>=0){
        const die=hero[i],key=die.face.icon==='attack'?'icon':'extra';
        hero[i]={...die,upgraded:true,face:{...die.face,[key]:'crit'}};
        parts.critUpgraded=true;
        effects.push({name:'暴击',detail:'首个普通攻击变为暴击'});
      }
    }
    const count=rollContext(hero).icon.crit||0;
    if(crit.pieces>=4)s.prevMiss=count?0:(s.prevMiss||0)+1;
    const n=Math.min(crit.limit,amount(crit,count));
    parts.critChases=n;
    if(n)effects.push({name:'暴击',detail:`${roll?'':'将'}追投 ${n} 枚暴伤骰`});
    let guarantee=crit.pieces>=2;
    if(roll)for(let i=0;i<n;i++){
      const extra=roll(tierDie(crit));
      if(guarantee&&!extra.face.icon&&!extra.face.extra){
        guarantee=false;
        hero.push({...extra,bonus:'crit',guaranteed:true,face:{icon:'critUp',color:crit.def.colorId}});
        effects.push({name:'暴击',detail:'首枚空追骰补 1 个金色暴伤图标'});
      }else hero.push({...extra,bonus:'crit'});
    }
  }
  return hero;
}

export function enemyPips(d:Pick<FaceResult,'face'>){
  let damage=0,guard=0;
  for(const icon of icons(d.face)){
    if(icon==='attack')damage++;
    if(icon==='crit')damage+=2;
    if(icon==='defense')guard++;
  }
  return { damage,guard };
}

/** 结算直接加总这些明细，避免预览或战报另算一遍。 */
type Sources=CombatBreakdown['attack'];
export function addSource(list:Sources,name:string,value:number){
  if(value)list.push({name,value});
}
export const totalOf=(list:Sources)=>list.reduce((sum,row)=>sum+row.value,0);

/** 可转攻的盾独立计数。套装盾和重投盾能挡伤，不能再转攻。 */
export function applyStyles(s:CombatState,hero:FaceResult[],foe:FaceResult[],
  parts:CombatBreakdown,convertible:number,effects:EffectCue[]) {
  const {icon}=rollContext(hero);
  const bonus=(icon.critUp||0)*(icon.crit||0);
  if(bonus){
    const damage=Math.min(8,bonus);
    addSource(parts.attack,'暴伤',damage);
    effects.push({name:'暴伤',detail:`${icon.crit} 次暴击合计加伤 ${damage}${bonus>damage?' · 已达上限':''}`});
  }
  if(rank(s,'combo')?.pieces>=3&&parts.comboChases>=2){
    addSource(parts.guard,'连击',1);
    effects.push({name:'连击',detail:'追投至少 2 枚 · 盾 +1'});
  }
  if(rank(s,'crit')?.pieces>=3&&icon.crit>=2){
    addSource(parts.guard,'暴击',2);
    effects.push({name:'暴击',detail:'至少 2 次暴击 · 盾 +2'});
  }
  const fortune=rank(s,'fortune');
  if(fortune && icon.star){
    const n=Math.min(fortune.limit,amount(fortune,icon.star));
    const hit=n*(n+1)/2,shield=Math.floor(n/2);
    addSource(parts.attack,'运势',hit);
    addSource(parts.guard,'运势',shield);
    convertible+=shield;
    effects.push({name:'运势',detail:`${n} 星 · 攻 +${hit} 盾 +${shield}`});
  }
  const avatar=rank(s,'avatar');
  if(avatar?.pieces>=4&&parts.techniqueStar){
    const fixed=Math.min(2,Math.floor(hero.filter(d=>d.divine).length/2));
    if(fixed){
      addSource(parts.attack,'神临',fixed);
      addSource(parts.guard,'神临',fixed);
      effects.push({name:'神临',detail:`攻 +${fixed} 盾 +${fixed}`});
    }
  }
  if(avatar && icon.star && !hero.some(o=>o.divine)){
    s.stars=(s.stars||0)+icon.star;
    const need=avatar.def.threshold;
    if(s.stars>=need){
      s.divineTurns=avatar.limit;
      s.stars=0;
      effects.push({name:'降神',detail:`下轮起换神骰 ${avatar.limit} 回合`});
    }else effects.push({name:'降神',detail:`积星 ${s.stars}/${need}`});
  }
  const ward=rank(s,'ward');
  if(ward&&!s.wardUsed&&convertible>0){
    const n=Math.min(ward.limit,amount(ward,convertible));
    if(n>0){
      parts.converted=n;
      if(s.limitedWard)s.wardUsed=true;
      addSource(parts.attack,'叠盾',n);
      effects.push({name:'叠盾',detail:`${convertible} 盾转攻 +${n} · 不耗盾${s.limitedWard?' · 本场限一次':''}`});
    }
  }
  const counter=rank(s,'counter');
  if(counter&&!s.counterUsed){
    parts.counterLimit=parts.converted?Math.min(counter.limit,Math.max(0,4-parts.converted)):counter.limit;
  }
  if(s.charge&&totalOf(parts.attack)>0){
    addSource(parts.attack,'还击',s.charge);
    effects.push({name:'还击',detail:`攻 +${s.charge}`});
    s.charge=0;
  }
  const poison=rank(s,'poison');
  if(poison&&icon.poison)s.poison=Math.min(poison.limit,(s.poison||0)+amount(poison,icon.poison));
  const seal=rank(s,'seal');
  if(seal && icon.seal){
    const n=Math.min(seal.limit,amount(seal,icon.seal));
    const rolled=foe.map(d=>({d,...enemyPips(d)})).filter(x=>x.damage||x.guard);
    const raw=rolled.reduce((v,x)=>v+x.damage,0);
    const shields=rolled.reduce((v,x)=>v+x.guard,0);
    const best=rolled.sort((a,b)=>b.damage-a.damage||b.guard-a.guard).slice(0,n);
    let atk=0,shield=0;
    for(const x of best){x.d.sealed=true;atk+=x.damage;shield+=x.guard;}
    const changes=[atk&&`敌攻 ${raw}→${raw-atk}`,shield&&`敌盾 ${shields}→${shields-shield}`].filter(Boolean);
    effects.push({name:'控制',detail:best.length?`封 ${best.length} 骰 · ${changes.join(' · ')}`:'没有可封的有效骰'});
  }
}

export function tickPoison(s:CombatState,effects:EffectCue[]){
  if(!s.poison || s.enemyHp<=0)return;
  const stacks=s.poison;
  const loss=Math.min(stacks,s.enemyHp);
  s.enemyHp-=loss;
  s.poison--;
  effects.push({name:'蚀伤',detail:`${stacks} 层 · 扣血 ${loss}`});
  return {stacks,loss,hpAfter:s.enemyHp};
}

export function chargeCounter(s:CombatState,x:Impact,effects:EffectCue[],limit:number) {
  const counter=rank(s,'counter');
  if(!counter||!x.acted||!x.raw||x.hpAfter<=0||s.counterUsed)return;
  const n=Math.min(limit,amount(counter,x.absorbed+x.loss));
  if(n<=0)return;
  if(s.limitedCounter)s.counterUsed=true;
  s.charge=Math.max(s.charge||0,n);
  effects.push({name:'反击',detail:`下次攻 +${s.charge}${s.limitedCounter?' · 本场限一次':''}`,note:`挡 ${x.absorbed} 失血 ${x.loss}`});
}
