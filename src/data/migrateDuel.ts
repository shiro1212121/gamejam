import type { GameConfig } from './types';

/** 调息加入前的随包文案。只更新原文和玩法条件都没改过的条目。 */
const oldArt:Record<string,string>={
  art_combo:'掷出两个金面时加 1 盾。',
  art_crit:'掷出暴击时伤害加 1。',
  art_ward:'掷出两个蓝面时加 2 盾，也能转伤。',
  art_fortune:'掷出两个星面时加 2 盾。',
  art_avatar:'出现星面时伤害加 1。',
};
const oldStyle:Record<string,string>={
  poison:'每个蚀面叠 1 层。出手后按当前层数扣除敌方气血，随后减 1 层。蚀伤穿盾。',
  combo:'每两个金色攻击面立刻追投一枚连击骰，追投也能继续凑对。',
  crit:'每个暴击面立即追加暴击骰。每个暴伤图标都让本轮每个暴击多打 1 点。',
  ward:'本轮每起 1 盾就追加 1 点攻击。起盾照常抵挡来袭。',
  counter:'真正接招才蓄劲，挡住的部分也算。下次攻击追加同量伤害，没出手时保留较高值。',
  avatar:'战斗中攒满 3 星，从下一回合起整池换成神明专用攻防骰。神临期间不再攒星。',
};
const oldDice:Record<string,string[]>={
  ty_foe_b21:['ty_art_storm_drum','ty_enemy_claw','ty_art_storm_bash','ty_enemy_veil'],
  ty_foe_c22:['ty_art_star_drum','ty_enemy_drum','ty_enemy_claw','ty_enemy_wall','ty_enemy_veil','ty_enemy_bash'],
};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const firstDummyDice=['drum','drum','claw','bash','crash','wall','wall','crash','claw'].map(k=>'ty_enemy_'+k);
function originalDice(c:GameConfig,stock:GameConfig,ids:string[]){
  return ids.every(id=>{
    const die=c.diceDefs.find(x=>x.id===id),ref=stock.diceDefs.find(x=>x.id===id);
    return die&&ref&&die.type===ref.type&&same(die.faces,ref.faces);
  });
}

/** 8921867 的四阶技能值。按字段识别原值，其他阶和自定义单元格保持原样。 */
const oldFourth:Record<string,Record<string,number>>={
  combo:{cap:5,whenHit:3,rerollEvery:5},
  crit:{lowHpPct:50,flipPct:30,rerollEvery:6},
  ward:{rounds:3,need:5,carryCap:3,rerollEvery:12},
  counter:{need:4,shieldPct:20,rerollEvery:6},
  poison:{targets:2,startFire:7,rerollEvery:12},
  seal:{escalate:4,rerollEvery:6},
  fortune:{shield:6},
  avatar:{startStars:18},
};

/** 只迁移已有器灵规则、尚无专属机制的草稿。保存过新表的草稿可主动改回旧值。 */
export function migrateEnemyRules(c:GameConfig,stock:GameConfig){
  const d=c.duel;
  if(!d||typeof d!=='object'||Array.isArray(d)||d.enemyRules!==undefined)return;
  // isDraftDirty 按导出顺序比较。保持 enemyRules 与随包配置位于同一位置。
  const {dummy,faces,...before}=d;
  c.duel={...before,enemyRules:structuredClone(stock.duel.enemyRules),dummy,faces};
  if(!c.maps.some(m=>m.id==='taoyuan'))return;
  for(const [id,fields] of Object.entries(oldFourth)){
    for(const [field,old] of Object.entries(fields)){
      const values=d.effects?.[id]?.[field],next=stock.duel.effects[id]?.[field]?.[3];
      if(Array.isArray(values)&&values[3]===old&&next!==undefined)values[3]=next;
    }
  }
  for(const quality of ['white','blue'] as const){
    const attack=faces?.crit?.attack?.[quality];
    if(Array.isArray(attack)&&attack[3]==='攻 攻 攻 攻 暴暴 空')attack[3]=stock.duel.faces.crit.attack[quality][3];
  }

  const defense=faces?.crit?.defense?.blue;
  if(Array.isArray(defense)&&defense[3]==='盾 盾 盾 盾 暴暴 空')defense[3]=stock.duel.faces.crit.defense.blue[3];

  const target=stock.duel.dummy;
  if(dummy?.hp===65&&(same(dummy.diceIds,firstDummyDice)||same(dummy.diceIds,target.diceIds))
      &&originalDice(c,stock,[...dummy.diceIds,...target.diceIds])){
    dummy.hp=target.hp;
    dummy.diceIds=[...target.diceIds];
  }

  for(const id of ['ty_foe_c22','ty_guard_whistle','ty_guard_roll']){
    const e=c.enemies.find(x=>x.id===id),ref=stock.enemies.find(x=>x.id===id);
    if(!e?.signature||!ref?.signature||!same(e.diceIds,ref.diceIds)||e.hp!==(id==='ty_foe_c22'?32:ref.hp))continue;
    const prior={...ref.signature};
    if(id==='ty_guard_whistle')Object.assign(prior,{name:'催工鼓',at:1});
    if(id==='ty_guard_roll')Object.assign(prior,{name:'点到为止',at:1,period:5,
      diceIds:['ty_enemy_crash','ty_enemy_drum','ty_enemy_claw','ty_enemy_bash','ty_enemy_wall']});
    if(!same(e.signature,prior)||!originalDice(c,stock,[...e.diceIds,...prior.diceIds,...(prior.halfHp?.diceIds||[])]))continue;
    if(id==='ty_foe_c22')e.hp=ref.hp;
    else e.signature=structuredClone(ref.signature);
  }
}

/** 金装继承蓝装面。只更新老表里未改动的红装、练功桩数值，保留手调和后续主动改回的值。 */
export function migrateGearQuality(c:GameConfig,stock:GameConfig){
  const d=c.duel;
  if(!d||typeof d!=='object'||Array.isArray(d)||d.qualityVersion!==undefined)return;
  // 让新字段和随包表的导出顺序一致，避免旧原装表显示成未保存草稿。
  c.duel=Object.assign({qualityVersion:stock.duel.qualityVersion},d);
  if(same(d.counts?.red,[0,0,0,5]))d.counts.red=[...stock.duel.counts.red];
  const original={
    crit:['攻 攻 攻 攻 暴暴 暴','盾 盾 盾 盾 暴暴 暴'],
    fortune:['攻 攻 攻 攻星 星星 星','盾 盾 盾 盾星 星星 星'],
    avatar:['攻 攻 攻 攻星 星星 星','盾 盾 盾 盾星 星星 星'],
  };
  for(const id of Object.keys(original)){
    for(const [i,role] of ['attack','defense'].entries()){
      const row=d.faces?.[id]?.[role];
      if(row?.red===original[id][i])row.red=stock.duel.faces[id][role].red;
    }
  }
  if(!c.maps.some(m=>m.id==='taoyuan'))return;
  const shield=d.effects?.fortune?.shield,exit=d.effects?.avatar?.exitShield,rounds=d.effects?.combo?.rounds;
  if(Array.isArray(rounds)&&rounds[3]===3)rounds[3]=stock.duel.effects.combo.rounds[3];
  if(Array.isArray(shield)&&shield[3]===8)shield[3]=stock.duel.effects.fortune.shield[3];
  if(Array.isArray(exit)&&exit[3]===8)exit[3]=stock.duel.effects.avatar.exitShield[3];
  const {dummy,enemyRules}=d;
  if(dummy?.hp===87&&same(dummy.diceIds,firstDummyDice)
      &&same(enemyRules?.dummy,{base:2,threshold:8,perMark:9,releaseTurn:3})
      &&originalDice(c,stock,[...firstDummyDice,...stock.duel.dummy.diceIds])){
    dummy.hp=stock.duel.dummy.hp;
    dummy.diceIds=[...stock.duel.dummy.diceIds];
    enemyRules.dummy=structuredClone(stock.duel.enemyRules.dummy);
  }
}

/** 旧衣服有 carryPct。按旧默认值逐格迁移，避免重置已有调参或重新覆盖新草稿。 */
const beforeGrowth:Record<string,Record<string,number[]>>={
  combo:{whenHit:[0,2,2,4],rerollEvery:[0,3,4,3]},
  crit:{rerollEvery:[0,4,5,5]},
  ward:{need:[0,2,3,4],carryCap:[0,1,2,5],rerollEvery:[0,7,9,8],rounds:[0,1,2,2]},
  counter:{need:[0,2,3,3],cap:[0,2,2,3],shieldPct:[0,18,18,23],rerollEvery:[0,4,5,5]},
  poison:{targets:[0,1,2,1],rerollEvery:[0,6,9,9],startFire:[0,4,6,6]},
  seal:{damage:[0,1,1,2],escalate:[0,5,4,10],need:[0,1,1,1],rerollEvery:[0,4,5,5]},
};
export function migrateGearGrowth(c:GameConfig,stock:GameConfig){
  const d=c.duel,e=d?.effects,base=stock.duel.effects;
  if(!e?.ward||!Object.hasOwn(e.ward,'carryPct'))return;
  // 用新字段替换原位置，沿用原存档的留盾上限，保持默认导出顺序一致。
  const {need,carryPct,...rest}=e.ward as typeof e.ward & {carryPct:number[]};
  e.ward={need,damagePct:[...base.ward.damagePct],...rest};
  if(e.poison)e.poison.fireShieldCap??=[...base.poison.fireShieldCap];
  if(e.fortune)e.fortune.refundCap??=[...base.fortune.refundCap];
  if(e.avatar)e.avatar.sustain??=[...base.avatar.sustain];
  if(!c.maps.some(m=>m.id==='taoyuan'))return;
  for(const [id,fields] of Object.entries(beforeGrowth)){
    for(const [key,old] of Object.entries(fields)){
      const levels=e[id]?.[key];
      if(Array.isArray(levels))old.forEach((v,g)=>{
        if(levels[g]===v)levels[g]=base[id][key][g];
      });
    }
  }
  const attack=d.faces?.crit?.attack?.blue;
  if(Array.isArray(attack)&&attack[2]==='攻 攻 攻 攻 暴暴 空')attack[2]=stock.duel.faces.crit.attack.blue[2];
}

/** 在补齐调息和旧稿领悟规则之前执行。新稿即便刻意改回原节拍，也不再迁移。 */
export function migrateDuelConfig(c:GameConfig,stock:GameConfig) {
  const beforeArts=c.balance.techniqueStartRing===undefined;
  if(!beforeArts&&c.balance.upgradeDefs.some(u=>u.key==='recovery'))return;
  for(const t of c.techniques){
    const next=stock.techniques.find(x=>x.id===t.id);
    if(next&&oldArt[t.id]&&t.desc===oldArt[t.id]&&same(t.condition,next.condition)&&same(t.effects,next.effects)&&
       t.combatRerolls===next.combatRerolls&&t.rerollShield===next.rerollShield&&t.chestRerolls===next.chestRerolls)
      t.desc=next.desc;
  }
  for(const s of c.styles){
    const next=stock.styles.find(x=>x.id===s.id);
    if(next&&oldStyle[s.id]&&s.desc===oldStyle[s.id]&&s.threshold===next.threshold&&s.colorId===next.colorId&&
       s.techniqueId===next.techniqueId&&s.trainingSteps===next.trainingSteps&&same(s.caps,next.caps)&&
       same(s.bonusDice,next.bonusDice)&&same(s.guardDice,next.guardDice))s.desc=next.desc;
  }
  for(const [id,prior] of Object.entries(oldDice)){
    const e=c.enemies.find(x=>x.id===id),next=stock.enemies.find(x=>x.id===id);
    const a=e?.signature,b=next?.signature;
    if(!a||!b||!e.boss||a.halfHp||a.name!==b.name||a.at!==2||a.period!==3||!same(a.diceIds,b.diceIds))continue;
    // 领悟版之前没有带色骰。更早期的骰池也可能已由 migrateMomentum 恢复为当前原装。
    const plain=prior.map(k=>k.replace(/^ty_art_[a-z]+_/,'ty_enemy_'));
    if(!same(e.diceIds,prior)&&!(beforeArts&&(same(e.diceIds,plain)||same(e.diceIds,next.diceIds))))continue;
    const ids=new Set([...e.diceIds,...next.diceIds,...a.diceIds,...(b.halfHp?.diceIds||[])]);
    const unchanged=[...ids].every(key=>{
      const d=c.diceDefs.find(x=>x.id===key),ref=stock.diceDefs.find(x=>x.id===key);
      return d&&ref&&d.type===ref.type&&Array.isArray(d.faces)&&d.faces.length===ref.faces.length&&d.faces.every((f,k)=>
        f.icon===ref.faces[k].icon&&f.extra===ref.faces[k].extra&&f.color===ref.faces[k].color);
    });
    if(!unchanged)continue;
    e.diceIds=[...next.diceIds];
    a.at=b.at;
    a.period=b.period;
    if(b.halfHp)a.halfHp=structuredClone(b.halfHp);
  }
}
