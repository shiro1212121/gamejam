import { DUEL } from './config';
import { trainingBonus } from './progression';
import { resolveTechniques } from './technique';
import { ruleForRoll } from './enemyRules';
import {
  addSource, countDice, countIcons, enemyPips, followDice, sum, totalOf, trait, value,
  type EffectCue, type Roll,
} from './schools';
import type { CombatBreakdown, CombatRoll, CombatState, FaceResult, HitKind, Impact, StrikeBeat, TurnReport } from './types';

export function impact(raw:number,guard:number,hpBefore:number,acted=true):Impact {
  const absorbed=acted?Math.min(guard,raw):0;
  const loss=acted?Math.min(hpBefore,Math.max(0,raw-absorbed)):0;
  return {raw,guard,absorbed,remaining:guard-absorbed,loss,hpBefore,hpAfter:hpBefore-loss,acted};
}

/** 每一击沿用上一击余盾，包括灼烧与封印。面板合计由同一份分段记录归并。 */
export function hitChain(power:number,guard:number,hp:number,parts:StrikeBeat[]){
  let left=guard,blood=hp;
  for(const hit of parts){
    hit.impact=impact(hit.impact.raw,left,blood);
    left=hit.impact.remaining;
    blood=hit.impact.hpAfter;
  }
  return impact(power,guard,hp);
}

/** 先格挡，再以星抵此次剩余伤害。耗尽星的这一击不会溢出扣血。 */
export function receive(incoming:number,guard:number,hp:number,acted:boolean,stars:number,divine:boolean){
  const hit=impact(incoming,guard,hp,acted);
  if(acted&&divine&&stars>0&&incoming>hit.absorbed){
    const exposed=incoming-hit.absorbed;
    hit.starsLost=Math.min(stars,exposed);
    hit.spared=exposed-hit.starsLost;
    hit.loss=0;
    hit.hpAfter=hp;
  }
  return hit;
}

function defend(s:CombatState,foe:FaceResult[],hero:FaceResult[],pending:CombatRoll,effects:EffectCue[]){
  const {foeRerolled}=pending;
  const rule=ruleForRoll(s,hero,pending,effects);
  const seals=countIcons(hero,'seal')+(s.opening?.seals||0);
  const targets=s.targets||foe.map((_,i)=>i);
  const limit=s.isBoss?DUEL.seal.bossMax:foe.length;
  const sealed=targets.filter(i=>foe[i]?.face.icon).slice(0,Math.min(limit,seals));
  for(const i of sealed)foe[i].sealed=true;
  let incoming=0,enemyShield=0;
  for(const die of foe){
    if(die.sealed)continue;
    const pips=enemyPips(die);
    incoming+=pips.damage;enemyShield+=pips.guard;
  }
  const art=s.enemyTechnique;
  let enemyTechnique:TurnReport['enemyTechnique'];
  if(art){
    const live=foe.filter(d=>!d.sealed);
    const fired=live.length&&!(rule.denyStarShield&&art.id==='art_fortune')?resolveTechniques([art],live):undefined;
    const shield=foeRerolled?(art.rerollShield||0):0;
    incoming+=fired?.damage||0;
    enemyShield+=(fired?.shield||0)+shield;
    const detail=[foeRerolled?'空面重投':'',shield?'护盾 +'+shield:'',fired?.fired[0]?.detail].filter(Boolean).join('、');
    if(detail)enemyTechnique={name:art.name,detail};
  }
  // 专属加攻在封骰与敌方招式之后计算。过桥票只减来袭，不产生额外护盾。
  if(rule.attack<0)effects.push({name:'过桥票',detail:`本轮抵消 ${Math.min(-rule.attack,incoming)} 攻`});
  incoming=Math.max(0,incoming+rule.attack);
  const w=s.gear?.weapon,base=value(s,'weapon','seal','damage');
  const per=trait(w,'escalate'),cap=trait(w,'damageCap');
  let sealDamage=0;
  if(base){
    for(let i=0;i<sealed.length;i++)
      sealDamage+=Math.min(cap,base+(per?Math.floor(((s.sealedTotal||0)+i)/per):0));
    sealDamage+=Math.min(DUEL.seal.excessCap,(seals-sealed.length)*DUEL.seal.excessDamage);
  }
  return {incoming,enemyShield,enemyTechnique,sealDamage,sealed:sealed.length,
    sealedAttacks:sealed.filter(i=>enemyPips(foe[i]).damage>0).length};
}

/** 保留未使用的火。复合面的一次攻守仍只触发一次，触发后只减一层。 */
function light(s:CombatState,hero:FaceResult[],foe:FaceResult[],attackHit:boolean){
  const fires=(s.fires||[]).slice(),n=countIcons(hero,'poison');
  const sparks=s.sparks||[];
  const targets=sparks.slice(0,n);
  const extra=attackHit&&s.ignite?Math.min(foe.length,value(s,'weapon','poison','targets')):0;
  if(extra)targets.push(...sparks.slice(-extra));
  for(const i of targets){
    fires[i]=(fires[i]||0)+1;
    foe[i].ignited=(foe[i].ignited||0)+1;
  }
  const layers=sum(fires);
  let burn=0;
  foe.forEach((d,i)=>{
    d.fire=fires[i]||0;
    const p=enemyPips(d);
    if(!d.sealed&&d.fire&&(p.damage||p.guard)){
      burn+=d.fire;
      fires[i]--;
    }
  });
  return {fires,burn,layers};
}

/** 预览和确认共用。没有传掷骰器时只计确定项，所有抽签在投骰时固定。 */
export function assess(s:CombatState,pending:CombatRoll,roll?:Roll){
  const effects:EffectCue[]=[],hits:StrikeBeat[]=[];
  const b:CombatBreakdown={attack:[],guard:[],converted:0,counterLimit:0,comboChases:0,critChases:0,
    critUpgraded:false,techniqueStar:false};
  const hero=followDice(s,pending.hero,b,roll);
  const foe=pending.foe.map(d=>({...d}));
  const enemy=defend(s,foe,hero,pending,effects);
  const add=(name:string,amount:number,kind:HitKind='normal',die?:number)=>{
    if(!amount)return;
    addSource(b.attack,name,amount);
    const last=hits.at(-1);
    // 同一段普攻加成进同一击。独立追击 / 反击永远保留自己的起手和收招。
    if(kind==='normal'&&last?.kind==='normal')last.impact.raw+=amount;
    else hits.push({kind,impact:impact(amount,0,0),die});
  };
  const shieldIcons=countIcons(hero,'defense'),crits=countIcons(hero,'crit');
  const swords=countIcons(hero.filter(d=>!d.bonus&&d.die.special!=='riposte'),'attack');
  const divine=countIcons(hero,'divine');
  const energyGain=countIcons(hero,'energy'),burst=s.energy+energyGain>=5?4:0;
  const heal=countIcons(hero,'heal'),stars=s.stars||0;
  const training=trainingBonus(countIcons(hero,'attack')+divine+crits);
  const critExtra=Math.min(value(s,'weapon','crit','bonusCap'),crits*countIcons(hero,'critUp'));
  const starAttack=Math.min(stars,value(s,'weapon','fortune','attack'));
  const extraShield=Math.min(stars,value(s,'armor','fortune','shield'));
  addSource(b.guard,'骰面',shieldIcons);
  addSource(b.guard,'留盾',s.carry||0);
  addSource(b.guard,'还击护体',Math.ceil((s.lastDamage||0)*value(s,'armor','counter','shieldPct')/100));
  addSource(b.guard,'封印护体',s.returnGuard||0);
  addSource(b.guard,'星',extraShield);
  add('普攻',swords);
  add('神符',divine,'divine');
  add('星',starAttack);
  add('爆发',burst);
  add('暴击',crits*DUEL.critHit+critExtra,'crit');
  // 一颗追击骰对应一次出手，即使骰面是双攻也不拆成两颗。
  hero.forEach((d,i)=>{
    if(d.bonus==='combo')add('追击',countIcons([d],'attack'),'combo',i);
    if(d.die.special==='riposte')add('反击',countIcons([d],'attack'),'counter',i);
  });
  // 练剑只加到第一段真实攻击，不凭空多打一段。神符、纯暴击、纯反击也遵循这条规则。
  if(training.atk&&hits.length){
    addSource(b.attack,'练剑',training.atk);
    hits[0].impact.raw+=training.atk;
  }
  const need=value(s,'weapon','ward','need');
  if(need&&countDice(hero,'defense')>=need){
    // 猛击只读取此刻的护盾，后续获得的火盾不追补伤害。
    const shield=totalOf(b.guard),pct=trait(s.gear.weapon,'damagePct');
    b.converted=Math.floor(shield*pct/100);
    add('盾牌猛击',b.converted,'ward');
    if(b.converted)effects.push({name:'盾牌猛击',detail:`${shield} 盾 × ${pct}%，攻 +${b.converted}`});
  }
  const fire=light(s,hero,foe,totalOf(b.attack)>enemy.enemyShield);
  const fireCost=value(s,'armor','poison','firePerShield');
  if(fireCost)addSource(b.guard,'火',Math.min(value(s,'armor','poison','fireShieldCap'),
    Math.floor(fire.layers/fireCost)*value(s,'armor','poison','shield')));
  add('封印',enemy.sealDamage,'seal');
  add('灼烧',fire.burn,'poison');
  if(enemy.sealed)effects.push({name:'封印',detail:enemy.sealed+' 颗敌骰失效'});
  if(b.comboChases)effects.push({name:'追击',detail:'追投 '+b.comboChases+' 颗'});
  if(b.critChases)effects.push({name:'暴伤',detail:roll?'额外 +'+critExtra:'追投 '+b.critChases+' 颗'});
  if(fire.burn)effects.push({name:'灼烧',detail:'伤害 '+fire.burn});
  const gainedStars=countIcons(hero,'star');
  if(gainedStars)effects.push({name:'得星',detail:'星 +'+gainedStars});
  const power=totalOf(b.attack);
  const strike=hitChain(power,enemy.enemyShield,s.enemyHp,hits);
  return {hero,foe,breakdown:b,effects,power,playerShield:totalOf(b.guard),extraShield:0,
    ...enemy,fire,hits,strike,gainedStars,shieldIcons,heal,energyGain,burst,training};
}
