import { DUEL } from './config';
import { trait } from './schools';
import { activeAtOne } from './data/duelFields';
import { styledGear } from './data/gearDice';
import type { ItemDef } from './types';

/** 说明与战斗直接读取同一组四阶参数。角色的流派标签本身不提供额外加成。 */
export function gearText(d:ItemDef) {
  if(!styledGear(d))return '';
  if(d.grade===1&&!activeAtOne(d.styleId))return '';
  const v=(key:string)=>trait(d,key);
  const rounds=v('rounds')===1?'首回合':'前 '+v('rounds')+' 回合';
  const refund=(condition:string)=>'本场每'+condition+'，重投 +'+v('rerolls')+'。';
  const every=v('rerollEvery');
  const slot=d.slot;
  switch(d.styleId){
    case 'combo':return ({
      weapon:`每 ${v('need')} 颗带攻的骰子追加 1 颗追击骰，追击也计入。每轮最多 ${v('cap')} 颗。`,
      armor:`受到攻击后，下轮多投 ${v('whenHit')} 颗攻击骰。`,
      trinket:refund('投 '+every+' 颗追击骰'),
      shoes:`${rounds}多投 ${v('extra')} 颗攻击骰。`,
    })[slot];
    case 'crit':return ({
      weapon:`投出暴击时加投 ${v('dice')} 颗暴伤骰。每个暴击都加伤，每轮合计最多加 ${v('bonusCap')} 点。`,
      armor:`气血低于 ${v('lowHpPct')}% 时，多投 1 颗必暴骰。`,
      trinket:refund('暴击 '+every+' 次'),
      shoes:`每轮初投后有 ${v('flipPct')}% 几率将 1 颗可暴击的骰子转为暴击。每场最多 ${v('uses')} 次。`,
    })[slot];
    case 'ward':return ({
      weapon:`投出至少 ${v('need')} 颗带盾骰时，盾牌猛击造成当前护盾量 ${v('damagePct')}% 的伤害，向下取整，不消耗护盾。`,
      armor:`回合结束时，至多保留 ${v('carryCap')} 点剩余护盾到下轮。`,
      trinket:refund('投出 '+every+' 颗带盾的骰子'),
      shoes:`${rounds}多投 ${v('extra')} 颗防御骰。`,
    })[slot];
    case 'counter':return ({
      weapon:`每承受或格挡 ${v('need')} 点伤害，下轮多投 ${v('dice')} 颗反击骰。每轮最多 ${v('cap')} 颗。`,
      armor:`本轮获得相当于上轮打掉敌方气血 ${v('shieldPct')}% 的护盾，向上取整。`,
      trinket:refund('投 '+every+' 颗反击骰'),
      shoes:`获得反击骰时额外 +${v('extra')} 颗。每轮 1 次，每场最多 ${v('uses')} 次。`,
    })[slot];
    case 'poison':return ({
      weapon:`攻击扣血后有 ${v('ignitePct')}% 几率给 ${v('targets')} 颗随机敌骰各添 1 层火。`,
      armor:`每轮灼烧前，敌骰每有 ${v('firePerShield')} 层火，自身获得 ${v('shield')} 点护盾，每轮最多 ${v('fireShieldCap')} 点。`,
      trinket:refund('造成 '+every+' 点灼烧伤害'),
      shoes:`开战时在随机敌骰上分配 ${v('startFire')} 层火。`,
    })[slot];
    case 'seal':return ({
      weapon:`每封住 1 颗骰造成 ${v('damage')} 点伤害，每封 ${v('escalate')} 颗再加 1 点，单颗最多 ${v('damageCap')} 点。`,
      armor:`封住至少 ${v('need')} 颗带攻击的敌骰，下轮获得 ${v('shield')} 点护盾。`,
      trinket:refund('封住 '+every+' 颗敌骰'),
      shoes:`${rounds}各有 ${v('chancePct')}% 几率封住 ${v('targets')} 颗敌骰。`,
    })[slot];
    case 'fortune':return ({
      weapon:`回合开始，每颗星加 1 攻，最多 ${v('attack')} 点。`,
      armor:`回合开始，每颗星加 1 盾，最多 ${v('shield')} 点。`,
      trinket:`确认出手时，每颗带星的骰子返还 ${v('rerolls')} 次重投，每轮最多返还 ${v('refundCap')} 次。`,
      shoes:`每次重投有 ${v('refundPct')}% 几率返还 1 次。每场最多 ${v('uses')} 次。`,
    })[slot];
    case 'avatar':return ({
      weapon:`回合开始至少有 ${DUEL.avatarStars} 星时，请${DUEL.avatarNames[d.grade-1]}降神。攻防骰变为神符，破盾后耗星代替掉血，星尽退出。`,
      armor:`退出降神时获得 ${v('exitShield')} 点护盾，持续到下轮结束。`,
      trinket:`每次进入降神时，重投 +${v('rerolls')}。`+
        (v('sustain')?`随后 ${v('sustain')} 轮若仍在降神，每轮开始时重投 +1。`:''),
      shoes:`开战时获得 ${v('startStars')} 颗星。`,
    })[slot];
  }
  return '';
}
