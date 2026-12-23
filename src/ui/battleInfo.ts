import { G } from '../state';
import { combatCosts } from '../combatCosts';
import type { previewCombatRoll } from '../combat';
import type { CombatBreakdown, CombatState } from '../types';
import { comboExtraTurn, critWait } from '../schools';
import { esc } from './shared';

type Preview=NonNullable<ReturnType<typeof previewCombatRoll>>;
type Cost=ReturnType<typeof combatCosts>['retreat'];

function equation(label:string,parts:CombatBreakdown['attack'],total:number){
  return label+' '+total+(parts.length?' = '+parts.map(p=>esc(p.name)+' '+p.value).join(' + '):'');
}

export function breakdownLines(b:CombatBreakdown,attack:number,guard:number){
  return `<div class="roll-math"><span>${equation('攻',b.attack,attack)}</span><span>${equation('盾',b.guard,guard)}</span></div>`;
}

export function handNotes(s:CombatState,p:Preview){
  const b=p.breakdown,notes:string[]=[];
  const actual=Math.max(0,p.power-p.enemyShield);
  const venom=Math.min(Math.max(0,s.enemyHp-actual),p.poison);
  if(venom)notes.push('蚀伤穿盾 '+venom);
  if(actual+venom>=s.enemyHp&&!combatCosts(s.retreatDamage).fight.fatal)
    notes.push('可击倒 · 敌方不还手');
  if(b.critUpgraded)notes.push('首剑变暴击');
  else if(s.styles.some(a=>a.def.id==='crit'&&a.pieces===4)&&(s.prevMiss||0)>=critWait(s.dice.length))
    notes.push('首剑可变暴击');
  if(s.gold)notes.push('上轮留金 1');
  if(b.comboChases)notes.push('将追投连击骰 '+b.comboChases);
  if(b.critChases)notes.push('将追投暴伤骰 '+b.critChases);
  if(s.charge&&!p.power)notes.push('还击已备 · 下次攻 +'+s.charge);
  if(s.divineTurns)notes.push('神临余 '+s.divineTurns+' 轮'+(b.techniqueStar?' · 心法 +1 星':''));
  else for(const e of p.effects)if(e.name==='降神')notes.push(esc(e.detail));
  if(s.styles.some(a=>a.def.id==='combo'&&a.pieces===4)){
    if(s.pending.hero.length>s.dice.length)notes.push('连击补骰 +1');
    else if(comboExtraTurn(s.turn+1,s.dice.length))notes.push('下轮连击补骰 +1');
  }
  if(b.converted&&s.limitedWard)notes.push('叠盾本场仅此一次');
  if(s.limitedCounter&&!s.counterUsed)notes.push('反击余 1 次');
  if(b.converted&&s.styles.some(a=>a.def.id==='counter')&&!s.counterUsed)
    notes.push('本轮新蓄劲 ≤ '+b.counterLimit);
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
  const detail=`${bypass}。本战无战利品，也不能领悟心法。`;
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
