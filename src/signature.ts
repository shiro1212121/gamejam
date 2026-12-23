import { diceByIds } from './config';
import { combatCosts } from './combatCosts';
import { enemyPips } from './schools';
import type { CombatState, SignatureDef } from './types';

export function prepareSignature(a?:SignatureDef):CombatState['signature'] {
  if (!a) return;
  const dice=diceByIds(a.diceIds);
  if (dice.length) return {name:a.name,at:a.at,period:a.period,dice,halfHp:a.halfHp};
}

/** 本轮攻防和蚀伤全部结算后调用。撤退再战会重新生成排期，不修改敌人定义。 */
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
  const a=s.signature;
  if (!a) return;
  return s.turn<=a.at ? a.at : a.at+Math.ceil((s.turn-a.at)/a.period)*a.period;
}

export function foePool(s:CombatState) {
  if(isWarningTurn(s)&&s.signature?.halfHp)return diceByIds(s.signature.halfHp.diceIds);
  return signatureTurn(s)===s.turn ? s.signature.dice : s.enemyDice;
}

const alternatingCrane=(s:CombatState)=>s.foeId==='ty_foe_b21'&&s.signature?.at===2&&s.signature.period===2&&!s.signature.halfHp;

/** 面板与掷骰共用本场排期。旧草稿没有半血配置时仍按原间隔预告。 */
export function signatureSchedule(s:CombatState) {
  const a=s.signature;
  if(!a)return '';
  if(alternatingCrane(s))return `奇数回合收翅验票，偶数回合${a.name}。收翅时盾厚，蚀伤可穿盾。`;
  const cadence=`从第 ${a.at} 回合起，每 ${a.period} 回合出招一次。`;
  if(!a.halfHp)return cadence;
  if(s.warningTurn!=null)return `第 ${s.warningTurn} 回合伏身，仍会还手。`+cadence;
  return cadence+`首次降到 ${Math.floor(s.enemyMaxHp/2)} 血或以下时，下一回合改为伏身，仍会还手。再下一回合出招，之后每 ${a.halfHp.period} 回合一次。`;
}

type Threat={power:number; enemyShield:number; incoming:number; playerShield:number; poison?:number};
/** 未投骰时不提前泄露实骰，选骰阶段使用当下攻盾，重投后重新读取。 */
export function signatureHint(s:CombatState,pre?:Threat) {
  const a=s.signature;
  if(!a||s.over)return '';
  const next=signatureTurn(s);
  const left=pre?s.enemyHp-Math.max(0,pre.power-pre.enemyShield)-(pre.poison||0):s.enemyHp;
  const lethal=left<=0&&!combatCosts(s.retreatDamage).fight.fatal;
  if(isWarningTurn(s))return lethal?'伏身中 · 可击倒，敌方不会还手':`伏身中 · 本轮仍会还手，下轮${a.name}`;
  if(a.halfHp&&s.warningTurn==null&&pre&&left>0&&left*2<=s.enemyMaxHp)
    return (next===s.turn?a.name+' · ':'')+'本轮打到半血，下轮改为伏身';
  if(alternatingCrane(s))return next===s.turn
    ? `本轮${a.name==='补票双翅'?'双翅':a.name} · 下轮收翅`
    : `收翅验票 · 下轮${a.name}`;
  if(s.foeId==='ty_foe_a19'&&pre){
    if(next===s.turn&&lethal)return '可击倒 · 石狮不会还手';
    if(!s.rerollsLeft){
      const move=next===s.turn?a.name+' · ':next===s.turn+1?'下轮'+a.name+' · ':'';
      return move+'本轮可挡 '+Math.min(pre.playerShield,pre.incoming);
    }
    if(next===s.turn+1)return `下轮${a.name} · 留一次重投补盾`;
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
