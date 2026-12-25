import { diceByIds } from './config';
import { combatCosts } from './combatCosts';
import { enemyPips } from './schools';
import {
  bellStatus, dummyMarks, ENEMY_RULES, hasBridgeTicket, lionStuck, plannedTurn,
  rollCallStatus, ruleKind, tigerBonus,
} from './enemyRules';
export { canTradeTicket, dummyMarks, enemyRule, enemyRuleById, hasBridgeTicket, roadRuleHint, rollCallIndices } from './enemyRules';
import type { CombatState, SignatureDef } from './types';

export function prepareSignature(a?:SignatureDef):CombatState['signature'] {
  if (!a) return;
  const dice=diceByIds(a.diceIds);
  if (dice.length) return {name:a.name,at:a.at,period:a.period,dice,halfHp:a.halfHp};
}

/** 本轮攻防和灼烧全部结算后调用。撤退再战会重新生成排期，不修改敌人定义。 */
export function advanceSignature(s:CombatState) {
  const a=s.signature;
  if(!a?.halfHp||s.over||s.warningTurn!=null||s.enemyHp<=0||s.enemyHp*2>s.enemyMaxHp)return;
  s.warningTurn=s.turn+1;
  s.signature={...a,at:s.warningTurn+1,period:a.halfHp.period};
}

/** 演出回放可传入报告的回合，此时 s.turn 可能已经推进。 */
export function isWarningTurn(s:CombatState,turn=s.turn){
  return s.warningTurn!=null&&s.warningTurn===turn;
}

/** 不预投。进场、结算后的下回合预告与投骰共用同一时间表。 */
export function signatureTurn(s:CombatState){
  const at=plannedTurn(s);
  if(!at)return;
  const kind=ruleKind(s);
  if(kind==='bell'&&bellStatus(s).broken)return at+s.signature.period;
  if(kind==='whistle'&&s.pending?.rerolls&&at>s.turn)return s.turn+1;
  return at;
}

export function foePool(s:CombatState) {
  if(isWarningTurn(s)&&s.signature?.halfHp)return diceByIds(s.signature.halfHp.diceIds);
  if(signatureTurn(s)===s.turn)return s.signature.dice;
  if(lionStuck(s)){
    const i=s.enemyDice.findIndex(d=>d.id==='ty_enemy_claw');
    if(i>=0)return s.enemyDice.filter((_,k)=>i!==k);
  }
  return s.enemyDice;
}

const alternatingCrane=(s:CombatState)=>ruleKind(s)==='crane';

/** 面板与掷骰共用本场排期。旧草稿没有半血配置时仍按原间隔预告。 */
export function signatureSchedule(s:CombatState) {
  const a=s.signature;
  if(!a)return '';
  if(alternatingCrane(s))return `奇数回合收翅验票，偶数回合${a.name}。收翅时盾厚，灼烧也会先抵盾。`;
  if(ruleKind(s)==='whistle')return `第 ${signatureTurn(s)} 轮出巡。普通轮重投则提前至下一轮，出巡轮重投不连发。`;
  const cadence=`从第 ${a.at} 回合起，每 ${a.period} 回合出招一次。`;
  if(!a.halfHp)return cadence;
  if(s.warningTurn!=null)return `第 ${s.warningTurn} 回合伏身，仍会还手。`+cadence;
  return cadence+`首次降到 ${Math.floor(s.enemyMaxHp/2)} 血或以下时，下一回合改为伏身，仍会还手。再下一回合出招，之后每 ${a.halfHp.period} 回合一次。`;
}

type Threat={power:number; enemyShield:number; incoming:number; playerShield:number};
/** 未投骰时不提前泄露实骰，选骰阶段使用当下攻盾，重投后重新读取。 */
export function signatureHint(s:CombatState,pre?:Threat) {
  const a=s.signature;
  if(s.over)return '';
  const kind=ruleKind(s);
  const {bell,dummy,tiger,roll,crane}=ENEMY_RULES;
  if(kind==='dummy'){
    const marks=dummyMarks(s);
    if(s.turn<dummy.releaseTurn)return `已记 ${marks} 印 · 本轮化解 ${dummy.threshold} 点再记一印`;
    if(s.turn===dummy.releaseTurn)return `${marks} 印 · 本轮额外 +${dummy.base+marks*dummy.perMark} 攻`;
    return `已收劲 · 每轮仍 +${dummy.base} 攻`;
  }
  if(!a)return '';
  const next=signatureTurn(s);
  const left=pre?s.enemyHp-Math.max(0,pre.power-pre.enemyShield):s.enemyHp;
  const lethal=left<=0&&!combatCosts(s.retreatDamage).fight.fatal;
  if(isWarningTurn(s)){
    if(lethal)return '伏身中 · 可击倒，敌方不会还手';
    if(kind==='tiger')return `伏身仍还手 · ${s.pending?.rerolls?'已重投，下扑 +'+tiger.loud+' 攻':'不重投，下扑 +'+tiger.quiet+' 攻'}`;
    return `伏身中 · 本轮仍会还手，下轮${a.name}`;
  }
  if(a.halfHp&&s.warningTurn==null&&pre&&left>0&&left*2<=s.enemyMaxHp)
    return (next===s.turn?a.name+' · ':'')+'本轮打到半血，下轮改为伏身';
  if(alternatingCrane(s))return next===s.turn
    ? `本轮${a.name==='补票双翅'?'双翅':a.name} · 下轮收翅`+(s.pending?.ticketTraded?' · 已换票':hasBridgeTicket(s)?` · 减 ${crane.reduction} 攻`:'')
    : `收翅验票 · 下轮${a.name} · 破盾得票`;
  if(kind==='bell'){
    const b=bellStatus(s);
    if(b.broken)return b.at===s.turn?'铃已断 · 本轮改用普通骰':`第 ${b.at} 轮报更已打断`;
    if(s.turn===b.at)return '本轮摇铃报更';
    if(s.turn>=b.start)return `第 ${b.at} 轮报更 · 再打掉 ${b.missing} 血断铃`;
    return `第 ${b.start} 轮起累计打掉 ${bell.damage} 血可断铃`;
  }
  if(kind==='whistle'){
    if(next===s.turn)return '本轮出巡 · 无双蓝加盾';
    if(next===s.turn+1)return '下轮出巡 · 备好防御';
    return `重投会引来出巡 · 最迟第 ${next} 轮`;
  }
  if(kind==='roll'){
    if(next!==s.turn)return `第 ${next} 轮点名 · 留意首颗攻防骰`;
    if(!pre||!s.pending)return `本轮点名 · 每颗空面 +${roll.perBlank} 攻`;
    const {missed,extra}=rollCallStatus(s,s.pending.hero);
    return missed?`缺席 ${missed} 颗 · 敌攻 +${extra}`:'全员到齐 · 敌方双星不加盾';
  }
  if(kind==='tiger'){
    const bonus=tigerBonus(s);
    if(next===s.turn)return `本轮${a.name} · 额外 +${bonus} 攻`;
    return `额外 +${bonus} 攻 · 第 ${next} 轮${a.name}`;
  }
  if(kind==='lion'){
    if(lionStuck(s))return '狮爪卡住 · 本轮少一颗爪骰';
    if(next===s.turn&&lethal)return '可击倒 · 石狮不会还手';
    if(pre&&!s.rerollsLeft){
      const move=next===s.turn?a.name+' · ':next===s.turn+1?'下轮'+a.name+' · ':'';
      return move+'本轮可挡 '+Math.min(pre.playerShield,pre.incoming);
    }
    if(next===s.turn+1&&s.rerollsLeft)return `下轮${a.name} · 留一次重投补盾`;
    if(next===s.turn)return `本轮${a.name} · 化解 ${ENEMY_RULES.lion.prevent} 点卡爪`;
    return `第 ${next} 轮${a.name}`;
  }
  if(next===s.turn)return a.name;
  return next===s.turn+1?'下轮'+a.name:'';
}

/** 强招在封印、护盾与先手击倒之前的攻击范围。 */
export function signatureRange(s:Pick<CombatState,'signature'>) {
  const a=s.signature;
  if (!a) return '';
  let low=0,high=0;
  for(const d of a.dice){
    const power=d.faces.map(face=>enemyPips({face}).damage);
    low+=Math.min(...power);
    high+=Math.max(...power);
  }
  return low===high ? String(low) : `${low}–${high}`;
}
