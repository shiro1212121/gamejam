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
