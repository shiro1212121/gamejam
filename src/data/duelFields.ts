import type { DuelRules } from './types';
import type { StyleId } from '../types';

/** 同一张表给校验器和配置台用。字段含义与装备的部位一一对应。 */
type Labels={ [K in StyleId]:Record<keyof DuelRules['effects'][K],string> };
export const effectFields:Labels={
  combo:{
    need:'武器 · 每几颗带攻骰追击',cap:'武器 · 每轮追击上限',
    whenHit:'衣服 · 受击后下轮攻击骰',
    rerollEvery:'头冠 · 每投几颗追击骰',rerolls:'头冠 · 返还重投',
    rounds:'鞋子 · 开局持续回合',extra:'鞋子 · 每轮攻击骰',
  },
  crit:{
    dice:'武器 · 本轮有暴击时加投暴伤骰',bonusCap:'武器 · 本轮暴伤加成上限',
    lowHpPct:'衣服 · 气血低于百分之几时必暴',
    rerollEvery:'头冠 · 每暴击几次',rerolls:'头冠 · 返还重投',
    flipPct:'鞋子 · 翻面概率 %',uses:'鞋子 · 每场最多翻面次数',
  },
  ward:{
    need:'武器 · 盾牌猛击所需带盾骰',damagePct:'武器 · 盾牌猛击伤害占护盾量的百分比',
    carryCap:'衣服 · 回合结束保留余盾上限',
    rerollEvery:'头冠 · 每投几颗带盾骰',rerolls:'头冠 · 返还重投',
    rounds:'鞋子 · 开局持续回合',extra:'鞋子 · 每轮防御骰',
  },
  counter:{
    need:'武器 · 每承受或格挡几点伤害',dice:'武器 · 每次获得反击骰',cap:'武器 · 每轮反击骰总上限',
    shieldPct:'衣服 · 上轮实伤转盾比例 %',
    rerollEvery:'头冠 · 每投几颗反击骰',rerolls:'头冠 · 返还重投',
    extra:'鞋子 · 额外反击骰',uses:'鞋子 · 每场触发上限',
  },
  poison:{
    ignitePct:'武器 · 扣血后点燃概率 %',targets:'武器 · 同时点燃几颗敌骰',
    firePerShield:'衣服 · 每几层火获盾',shield:'衣服 · 每次获得护盾',fireShieldCap:'衣服 · 每轮火盾上限',
    rerollEvery:'头冠 · 每造成几点灼烧伤害',rerolls:'头冠 · 返还重投',
    startFire:'鞋子 · 开局分配火层',
  },
  seal:{
    damage:'武器 · 首次封印伤害',escalate:'武器 · 每封几颗后伤害 +1',damageCap:'武器 · 单颗伤害上限',
    need:'衣服 · 封住几颗攻击骰',shield:'衣服 · 下轮护盾',
    rerollEvery:'头冠 · 每封住几颗',rerolls:'头冠 · 返还重投',
    rounds:'鞋子 · 开局持续回合',chancePct:'鞋子 · 封印概率 %',targets:'鞋子 · 每次封几颗',
  },
  fortune:{
    attack:'武器 · 星加攻上限',shield:'衣服 · 星加盾上限',
    rerolls:'头冠 · 每颗带星骰返还重投',refundCap:'头冠 · 每轮返还上限',
    refundPct:'鞋子 · 重投返还概率 %',uses:'鞋子 · 每场返还上限',
  },
  avatar:{
    exitShield:'衣服 · 退神获得护盾',rerolls:'头冠 · 每次降神返还重投',
    sustain:'头冠 · 降神后额外返还 1 次的持续轮数',startStars:'鞋子 · 开局星数',
  },
};
export const specialRoles={
  combo:['chase'],crit:['damage'],ward:[],counter:['riposte'],poison:[],seal:[],fortune:[],
  avatar:['divineAttack','divineDefense'],
} as const;
export const activeAtOne=(id:StyleId)=>id==='fortune'||id==='avatar';

/** 专属机制共用的数值字段。第三项为最小值，第四项为最大值。 */
type EnemyField = { [K in keyof DuelRules['enemyRules']]:
  [K,keyof DuelRules['enemyRules'][K],string,number,number]
}[keyof DuelRules['enemyRules']];
export const enemyFields:EnemyField[]=[
  ['bell','window','断铃 · 报更前回合数',1,20],
  ['bell','damage','断铃 · 累计损血门槛',1,999],
  ['lion','prevent','借力开门 · 化解门槛',1,999],
  ['crane','reduction','过桥票 · 减少来袭',0,999],
  ['crane','rerolls','过桥票 · 兑换重投次数',1,20],
  ['roll','perBlank','缺席点名 · 每枚空骰加攻',0,999],
  ['tiger','base','白虎 · 常规加攻',0,999],
  ['tiger','quiet','伏身不重投 · 首扑加攻',0,999],
  ['tiger','loud','伏身重投 · 首扑加攻',0,999],
  ['dummy','base','木桩 · 每轮加攻',0,999],
  ['dummy','threshold','木桩 · 每轮刻印门槛',1,999],
  ['dummy','perMark','木桩 · 每印加攻',0,999],
  ['dummy','releaseTurn','木桩 · 放劲回合',2,20],
];
