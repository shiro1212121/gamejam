import { G } from '../state';
import { combatCosts } from '../combatCosts';
import type { previewCombatRoll } from '../combat';
import type { CombatBreakdown, CombatState } from '../types';
import { countDice, deity, value } from '../schools';
import { esc } from './shared';

type Preview=NonNullable<ReturnType<typeof previewCombatRoll>>;
type Cost=ReturnType<typeof combatCosts>['retreat'];

function equation(label:string,parts:CombatBreakdown['attack'],total:number){
  return label+' '+total+(parts.length?' = '+parts.map(p=>'<span class="sum-term">'+esc(p.name)+' '+p.value+'</span>').join(' + '):'');
}

export function breakdownLines(b:CombatBreakdown,attack:number,guard:number){
  return `<div class="roll-math"><span>${equation('攻',b.attack,attack)}</span><span>${equation('盾',b.guard,guard)}</span></div>`;
}

export function handNotes(s:CombatState,p:Preview){
  const b=p.breakdown,notes:string[]=[];
  if(p.strike.hpAfter===0&&!combatCosts(s.retreatDamage).fight.fatal)notes.push('可击倒 · 敌方不还手');
  if(b.critUpgraded)notes.push('转为暴击');
  if(b.comboChases)notes.push('追击骰 ×'+b.comboChases);
  if(b.critChases)notes.push('暴伤骰 ×'+b.critChases);
  const need=value(s,'weapon','ward','need');
  if(need){
    const missing=need-countDice(p.hero,'defense');
    if(missing>0)notes.push('盾牌猛击还差 '+missing+' 颗带盾骰');
  }
  if(s.divine)notes.push('降神 · '+esc(deity(s)));
  if(s.opening?.rerolls)notes.push('降神冠 · 重投 +'+s.opening.rerolls);
  if(s.counterDice)notes.push('反击骰 ×'+s.counterDice);
  if(s.refund)notes.push('返还重投 +1');
  if(p.gainedStars)notes.push('星 +'+p.gainedStars);
  if(p.sealed)notes.push('封住 '+p.sealed+' 颗');
  return notes;
}

export function choiceInfo(s:CombatState,p:Preview){
  const b=p.breakdown,notes=handNotes(s,p);
  const line=equation('攻',b.attack,p.power);
  const guard=b.guard.some(v=>v.name!=='骰面')?equation('盾',b.guard,p.playerShield):'';
  return `<button type="button" class="roll-hint" data-act="combat-info" aria-label="查看本轮攻盾、追投和流派说明">
    <span>${line}${guard?'　'+guard:''}</span>${notes.length?'<small>'+notes.join(' · ')+'</small>':''}
    </button>`;
}

function outcomes(c:Cost){
  return c.outcomes.map(o=>(o.chance===100?'':o.chance+'% ')+(o.hp?'余 '+o.hp+' 血 '+o.mana+' 灵':'倒下')).join(' / ');
}

function payment(c:Cost){
  return [c.damage&&'撤退 −'+c.damage+' 血',c.hunger&&'枯竭'+(c.outcomes.length>1?'可能':'')+' −'+c.hunger+' 血'].filter(Boolean).join('，');
}

export function retreatInfo(s:CombatState){
  const {fight,retreat}=combatCosts(s.retreatDamage);
  const why=payment(retreat);
  const bypass=s.isBoss?'关主不可绕行':'再遇绕行需 '+s.fleeCost+' 移动力';
  const detail=`${bypass}。本战无战利品。`;
  const cost=`${why?why+' · ':''}${outcomes(retreat)}`;
  const confirm=retreat.fatal?`<dialog id="flee-warning" aria-labelledby="flee-title">
    <h3 id="flee-title">撤退${retreat.fatal===100?'会':'可能'}让你倒下</h3>
    <p>${cost}</p><p>继续出手前 · ${outcomes(fight)}（未计敌人伤害）</p>
    <p>撤退将返回上一格。${detail}</p>
    <form method="dialog"><button class="btn" autofocus>返回选骰</button>
    <button type="button" class="btn danger" data-act="combat-flee-confirm">仍要撤退</button></form>
    </dialog>`:'';
  const risk=fight.fatal?'出手前'+(fight.fatal===100?'将':fight.fatal+'% ')+'倒下':
    G.run.mana<=0?'出手前 · '+outcomes(fight):'';
  return {cost,detail,confirm,risk,tag:outcomes(retreat),fatal:retreat.fatal};
}
