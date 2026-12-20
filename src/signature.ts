import { diceByIds } from './config';
import { enemyPips } from './schools';
import type { CombatState, SignatureDef } from './types';

export function prepareSignature(a?:SignatureDef):CombatState['signature'] {
  if (!a) return;
  const dice=diceByIds(a.diceIds);
  if (dice.length) return {name:a.name,at:a.at,period:a.period,dice};
}

/** 不预投。进场、结算后的下回合预告与投骰共用同一时间表。 */
export function signatureTurn(s:CombatState){
  const a=s.signature;
  if (!a) return;
  return s.turn<=a.at ? a.at : a.at+Math.ceil((s.turn-a.at)/a.period)*a.period;
}

export function foePool(s:CombatState) {
  return signatureTurn(s)===s.turn ? s.signature.dice : s.enemyDice;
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
