import { DUEL, ENEMY_MAP } from './config';
import { enemyPips, type EffectCue } from './schools';
import type { CombatRoll, CombatState, FaceResult, Impact, SignatureDef, TurnReport } from './types';

export const ENEMY_RULES=DUEL.enemyRules;

type Schedule=Pick<SignatureDef,'at'|'period'|'halfHp'>;

/** 旧图没有排期的怪沿用原骰池。练功桩只靠实际切磋标志判定。 */
function ruleFor(id:string,a?:Schedule){
  if(!a)return;
  switch(id){
    case 'ty_guard_bell':return 'bell';
    case 'ty_foe_a19':return 'lion';
    case 'ty_guard_whistle':return 'whistle';
    case 'ty_foe_b21':if(a.at===2&&a.period===2&&!a.halfHp)return 'crane';break;
    case 'ty_guard_roll':return 'roll';
    case 'ty_foe_c22':return 'tiger';
  }
}
export const ruleKind=(s:CombatState)=>s.dummy?'dummy':ruleFor(s.foeId,s.signature);
const ruleForId=(id:string)=>id==='dummy'?'dummy':ruleFor(id,ENEMY_MAP[id]?.signature);
type RuleKind=ReturnType<typeof ruleKind>;

function ruleText(kind:RuleKind,a?:Schedule):EffectCue|undefined {
  const {bell,lion,crane,roll,tiger,dummy}=ENEMY_RULES;
  switch(kind){
    case 'bell':return {name:'断铃',detail:`报更前 ${bell.window} 轮累计打掉 ${bell.damage} 气血，报更轮改用普通骰。`};
    case 'lion':return {name:'借力开门',detail:`拍门时格挡、星抵伤和封住的攻击合计至少 ${lion.prevent} 点，或石狮拍空，下轮少一颗爪骰。`};
    case 'whistle':return {name:'闻声出巡',detail:`普通轮主动重投，下轮立即出巡。两次出巡最多间隔 ${a.period} 轮。出巡时不触发双蓝加盾。`};
    case 'crane':return {name:'过桥票',detail:`收翅轮打掉气血或击碎全部护盾得票。双翅轮自动减 ${crane.reduction} 攻，也可在出手前换 ${crane.rerolls} 次重投。过期不留。`};
    case 'roll':return {name:'缺席点名',detail:`点名首颗基础攻骰和防骰，每颗空面令敌攻 +${roll.perBlank}。两颗都有图标，灯君无法靠双星加盾。`};
    case 'tiger':return {name:'伏身听声',detail:`骰面外每轮 +${tiger.base} 攻。`+(a.halfHp?`伏身时不主动重投，紧接的第一扑改为 +${tiger.quiet} 攻，重投则改为 +${tiger.loud} 攻。`:'')+'额外攻击不能封印，可以格挡。'};
    case 'dummy':return {name:'木桩记劲',detail:`每轮 +${dummy.base} 攻。前 ${dummy.releaseTurn-1} 轮中，每轮用盾和星化解至少 ${dummy.threshold} 点，记 1 印。第 ${dummy.releaseTurn} 轮每印再 +${dummy.perMark} 攻。星耗尽时免去的溢伤也算化解。`};
  }
}
export const enemyRule=(s:CombatState)=>ruleText(ruleKind(s),s.signature);
export const enemyRuleById=(id:string)=>ruleText(ruleForId(id),ENEMY_MAP[id]?.signature);

export function roadRuleHint(id:string):string {
  const a=ENEMY_MAP[id]?.signature,{bell,lion,roll,tiger}=ENEMY_RULES;
  switch(ruleForId(id)){
    case 'bell':return `第 ${a.at} 轮报更，之前 ${bell.window} 轮打掉 ${bell.damage} 血可断铃`;
    case 'lion':return `第 ${a.at} 轮拍门，化解 ${lion.prevent} 点让狮爪卡住`;
    case 'whistle':return `普通轮重投会引来下轮出巡，最迟第 ${a.at} 轮出巡`;
    case 'crane':return '奇数轮破盾或打伤得票，偶数轮可减攻或换重投';
    case 'roll':return `第 ${a.at} 轮点名首颗攻防骰，每颗空面敌攻 +${roll.perBlank}`;
    case 'tiger':return `第 ${a.at} 轮强攻，常态 +${tiger.base} 攻`+(a.halfHp?'，伏身时不重投可削弱下一扑':'');
    default:return '';
  }
}

/** 原排期和当场插队分开计算。铃使取消报更不会改变下一次报更的轮次。 */
export function plannedTurn(s:CombatState){
  const a=s.signature;
  if(!a)return;
  return s.turn<=a.at?a.at:a.at+Math.ceil((s.turn-a.at)/a.period)*a.period;
}

export function bellStatus(s:CombatState){
  const at=plannedTurn(s),{window,damage}=ENEMY_RULES.bell;
  const start=at-window;
  let loss=0;
  for(const hit of s.guardLog||[])if(hit.turn>=start&&hit.turn<at)loss+=hit.foe.loss;
  return {at,start,loss,missing:Math.max(0,damage-loss),broken:loss>=damage};
}

export function lionStuck(s:CombatState) {
  const prev=s.report;
  if(ruleKind(s)!=='lion'||!prev?.signature||prev.turn!==s.turn-1)return false;
  return caughtClaw(prev);
}

const prevented=(hit:Impact)=>hit.absorbed+(hit.starsLost||0)+(hit.spared||0);
function caughtClaw(r:TurnReport) {
  if(!r.counter.acted)return false;
  const sealed=r.foe.reduce((n,d)=>n+(d.sealed?enemyPips(d).damage:0),0);
  return !r.counter.raw||prevented(r.counter)+sealed>=ENEMY_RULES.lion.prevent;
}

/** 基础攻防骰始终排在追投和装备衍生骰之前，降神替换骰面时索引不变。 */
export function rollCallIndices(s:CombatState):number[] {
  if(ruleKind(s)!=='roll'||plannedTurn(s)!==s.turn)return [];
  return ['attack','defense'].map(type=>s.dice.findIndex(d=>!d.spirit&&d.type===type)).filter(i=>i>=0);
}

export function rollCallStatus(s:CombatState,hero:FaceResult[]){
  const called=rollCallIndices(s);
  const missed=called.filter(i=>!hero[i]?.face.icon&&!hero[i]?.face.extra).length;
  return {called:called.length,missed,extra:missed*ENEMY_RULES.roll.perBlank};
}

export function hasBridgeTicket(s:CombatState) {
  return ruleKind(s)==='crane'&&!s.over&&s.turn%2===0&&!!s.bridgeTicket&&!s.pending?.ticketTraded;
}
export function canTradeTicket(s:CombatState){
  return !!s.pending&&hasBridgeTicket(s)&&s.rerollsLeft+ENEMY_RULES.crane.rerolls<=DUEL.rerollCap;
}

export function dummyMarks(s:CombatState){
  if(!s.dummy)return 0;
  const {releaseTurn,threshold}=ENEMY_RULES.dummy;
  return (s.guardLog||[]).filter(rec=>rec.turn<releaseTurn&&rec.hero.acted&&prevented(rec.hero)>=threshold).length;
}

export function tigerBonus(s:CombatState){
  const {base,quiet,loud}=ENEMY_RULES.tiger;
  if(s.warningTurn!=null&&s.turn===s.warningTurn+1)return s.report?.rerolls?loud:quiet;
  return base;
}

/** 只读预测。点名只看所选原骰，不会把追击、反击或重投批数当成额外缺席。 */
export function ruleForRoll(s:CombatState,hero:FaceResult[],pending:CombatRoll,effects:EffectCue[]) {
  let attack=0,denyStarShield=false;
  const {dummy,crane}=ENEMY_RULES;
  switch(ruleKind(s)){
    case 'bell':{
      const b=bellStatus(s);
      if(b.at===s.turn&&b.broken)effects.push({name:'断铃',detail:'铃绳已断，本轮改用普通骰'});
      break;
    }
    case 'lion':
      if(lionStuck(s))effects.push({name:'借力开门',detail:'狮爪卡住，本轮少一颗爪骰'});
      break;
    case 'whistle':
      if(plannedTurn(s)===s.turn)effects.push({name:'闻声出巡',detail:'出巡时收起蓝盾'});
      else if(pending.rerolls)effects.push({name:'闻声出巡',detail:'重投惊动灯官'});
      break;
    case 'crane':
      if(pending.ticketTraded)effects.push({name:'过桥票',detail:`已换 ${crane.rerolls} 次重投，不再减攻`});
      else if(hasBridgeTicket(s))attack=-crane.reduction;
      break;
    case 'roll':{
      const {called,missed,extra}=rollCallStatus(s,hero);
      if(!called)break;
      attack=extra;
      denyStarShield=called===2&&!missed;
      effects.push({name:'缺席点名',detail:missed?`缺席 ${missed} 颗，敌攻 +${attack}`:'应到全到，本轮双星不加盾'});
      break;
    }
    case 'tiger':{
      attack=tigerBonus(s);
      const pounce=s.warningTurn!=null&&s.turn===s.warningTurn+1;
      const status=pounce?(s.report?.rerolls?'听声锁定，':'蓄力已断，'):'';
      effects.push({name:'伏身听声',detail:`${status}敌攻 +${attack}`});
      break;
    }
    case 'dummy':{
      const marks=s.turn===dummy.releaseTurn?dummyMarks(s):0;
      attack=dummy.base+marks*dummy.perMark;
      effects.push({name:'木桩记劲',detail:`桩攻 +${dummy.base}`+(marks?`，${marks} 印再 +${marks*dummy.perMark}`:'')});
      break;
    }
  }
  return {attack,denyStarShield};
}

/** 只有确认出手后才发票、清票和修改本场排期。战报所记伤害已含随机追投及先手击倒。 */
export function finishEnemyTurn(s:CombatState,r:TurnReport){
  const alive=!s.over;
  switch(ruleKind(s)){
    case 'bell':{
      const b=bellStatus(s);
      if(alive&&r.turn>=b.start&&r.turn<b.at&&r.strike.loss)
        r.effects.push({name:'断铃',detail:b.broken?'已断铃，报更轮改用普通骰':`再打掉 ${b.missing} 血即可断铃`});
      break;
    }
    case 'lion':
      if(alive&&r.signature&&caughtClaw(r))
        r.effects.push({name:'借力开门',detail:'狮爪卡住，下轮少一颗爪骰'});
      break;
    case 'whistle':
      if(alive&&!r.signature&&r.rerolls)s.signature={...s.signature,at:r.turn+1};
      break;
    case 'crane':
      s.bridgeTicket=alive&&r.turn%2===1&&(r.strike.loss>0||r.strike.absorbed>0&&!r.strike.remaining);
      if(s.bridgeTicket)r.effects.push({name:'过桥票',detail:'获得一张，下轮可减攻或换重投'});
      break;
    case 'tiger':
      if(alive&&s.warningTurn===r.turn){
        const {loud,quiet}=ENEMY_RULES.tiger;
        r.effects.push({name:'伏身听声',detail:r.rerolls?`听声锁定，下一扑 +${loud} 攻`:`蓄力已断，下一扑 +${quiet} 攻`});
      }
      break;
    case 'dummy':{
      const {releaseTurn,threshold}=ENEMY_RULES.dummy;
      if(alive&&r.turn<releaseTurn&&r.counter.acted&&prevented(r.counter)>=threshold)
        r.effects.push({name:'木桩记劲',detail:`化解 ${prevented(r.counter)} 点，已记 ${dummyMarks(s)} 印`});
      break;
    }
  }
}
