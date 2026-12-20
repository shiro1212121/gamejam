import { DICE_MAP } from './config';
import { rollContext } from './technique';
import type { CombatState, DiceDef, DiceFace, FaceResult, Impact, StyleId, StyleRank } from './types';

/** detail 用于场上提示，note 只补充到展开的战斗记录。 */
export type EffectCue = { name:string; detail:string; note?:string };
type Roll = (d:DiceDef)=>FaceResult;
const rank=(s:CombatState,id:StyleId)=>s.styles?.find(a=>a.def.id===id);
const amount=(a:StyleRank,n:number)=>Math.floor(n/a.def.threshold);
const tierDie=(a:StyleRank,defense=false)=>DICE_MAP[(defense?a.def.guardDice:a.def.bonusDice)?.[a.grade-1]];
export const icons=(face:DiceFace)=>face.extra?[face.icon,face.extra]:[face.icon];

export function nextDice(s:CombatState){
  const avatar=rank(s,'avatar');
  if(!avatar||!s.divineTurns)return s.dice;
  return s.dice.map(d=>tierDie(avatar,d.type==='defense')||d);
}

/** 复合面的图标分别计数。劫雷连击按出现攻击的面数计，复合面仍是一面。 */
export function castHero(s:CombatState,base:FaceResult[],roll:Roll,effects:EffectCue[]) {
  const divine=!!s.divineTurns;
  const hero=base.slice();
  if(divine) {
    s.divineTurns--;
    effects.push({name:'降神',detail:`${hero.length} 枚神骰${s.divineTurns?' · 余 '+s.divineTurns+' 回合':''}`});
  }
  const combo=rank(s,'combo');
  if(combo && tierDie(combo)) {
    const gold=({face}:FaceResult)=>face.color===combo.def.colorId && icons(face).includes('attack');
    let faces=hero.filter(gold).length,used=0;
    // 追加的骰子也参与本次配对，阈值与上限在配置入口校验。
    while(used<combo.limit && used<amount(combo,faces)) {
      const extra=roll(tierDie(combo));
      extra.bonus='combo';
      hero.push(extra);
      if(gold(extra))faces++;
      used++;
    }
    if(used)effects.push({name:'连击',detail:`追投 ${used} 枚`,note:`共 ${faces} 个金色攻击面`});
  }
  const crit=rank(s,'crit');
  if(crit && tierDie(crit)){
    const count=rollContext(hero).icon.crit||0;
    const n=Math.min(crit.limit,amount(crit,count));
    for(let i=0;i<n;i++)hero.push({...roll(tierDie(crit)),bonus:'crit'});
    if(n) {
      const bonus=count*(rollContext(hero).icon.critUp||0);
      effects.push({name:'暴击',detail:`追投 ${n} 枚 · ${count} 次暴击合计加伤 ${bonus}`});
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

/** 先算双方生效的图标和起盾。出手、蚀伤、接招各自保留独立记录。 */
export function applyStyles(s:CombatState,hero:FaceResult[],foe:FaceResult[],
  power:number,guard:number,effects:EffectCue[]) {
  const {icon}=rollContext(hero);
  power+=(icon.critUp||0)*(icon.crit||0);
  const fortune=rank(s,'fortune');
  if(fortune && icon.star){
    const n=Math.min(fortune.limit,amount(fortune,icon.star));
    const hit=n*(n+1)/2,shield=Math.floor(n/2);
    power+=hit; guard+=shield;
    effects.push({name:'运势',detail:`${n} 星 · 攻 +${hit} 盾 +${shield}`});
  }
  const avatar=rank(s,'avatar');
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
  if(ward&&guard>0){
    const n=Math.min(ward.limit,amount(ward,guard));
    power+=n;
    effects.push({name:'叠盾',detail:`${guard} 盾转攻 +${n} · 不耗盾`});
  }
  if(s.charge&&power>0){
    power+=s.charge;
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
  return {power,guard};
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

export function chargeCounter(s:CombatState,x:Impact,effects:EffectCue[]) {
  const counter=rank(s,'counter');
  if(!counter || !x.acted || !x.raw || x.hpAfter<=0)return;
  const n=Math.min(counter.limit,amount(counter,x.absorbed+x.loss));
  s.charge=Math.max(s.charge||0,n);
  effects.push({name:'反击',detail:`下次攻 +${s.charge}`,note:`挡 ${x.absorbed} 失血 ${x.loss}`});
}
