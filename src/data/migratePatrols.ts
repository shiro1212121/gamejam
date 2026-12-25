import type { GameConfig } from './types';

// 迁移范围仅限仍使用旧桃源路网和旧战利品配置的本地草稿。修改过的地块不做整图替换。
const priorRewards:Record<string,string>={
  a2:'weapon_I get_ty_silk',a14:'get_peachkey shoes_A',a15:'trinket_A get_ty_silk',a17:'shoes_A get_ty_silk',
  b2:'weapon_B get_ty_cloud',b4:'get_bridgekey shoes_B',b13:'trinket_B get_ty_cloud',b18:'armor_B get_ty_cloud',
  c2:'shoes_C get_ty_star',c6:'armor_C get_ty_star',c14:'trinket_C get_ty_star',c16:'get_courtkey trinket_C get_ty_star',
};
const oldHp:Record<string,number>={
  foe_a7:3,foe_a17:5,wild_bean:4,wild_drift:4,foe_b13:9,wild_porter:9,
  guard_bell:5,foe_a19:6,guard_whistle:14,foe_b21:20,guard_roll:17,foe_c22:47,
};
const dice:Record<string,[string,string]>={
  guard_bell:['bash paper','tap bash paper'],
  foe_a19:['tap claw','drum bash tap'],
  guard_whistle:['claw claw art_cloud_veil art_cloud_shell','crash drum veil shell'],
  foe_b21:['art_storm_drum art_storm_bash wall shell','crash drum claw bash'],
  guard_roll:['art_star_drum art_star_drum wall bash','art_star_drum art_star_drum wall bash'],
};
const same=(x:unknown,y:unknown)=>JSON.stringify(x)===JSON.stringify(y);
const priorPool=(s:string)=>s.split(' ').map(x=>'ty_'+(x.startsWith('art_')?x:'enemy_'+x));

export function migratePatrols(c:GameConfig,stock:GameConfig){
  const m=c.maps.find(m=>m.id==='taoyuan'),base=stock.maps.find(m=>m.id==='taoyuan');
  if(!m||m.encounterSpacing||m.tiles.some(t=>t.patrolRoutes))return;
  const upgrade=c.balance.upgradeDefs.find(x=>x.key==='bag');
  if(upgrade?.desc==='基础行囊每级增加一行'){
    upgrade.desc=stock.balance.upgradeDefs.find(x=>x.key==='bag').desc;
    const sizes:Record<string,number[]>={'储物戒（暂无功能）':[5,5],ty_bag2:[6,5],ty_bag3:[6,6],ty_story_net:[6,5],ty_story_egg:[6,5]};
    for(const t of c.items)if(same(sizes[t.id],[t.bagCols,t.bagRows])){
      const ref=stock.items.find(i=>i.id===t.id);
      t.bagCols=ref.bagCols;t.bagRows=ref.bagRows;
    }
  }
  const tiles=new Map(m.tiles.map(t=>[t.id,t]));
  if(m.tiles.length!==base.tiles.length||base.tiles.some(ref=>{
    const t=tiles.get(ref.id);
    if(!t||t.ring!==ref.ring||!same(t.links,ref.links)||!same(t.doors?.map(d=>d.keyGuard),ref.doors?.map(d=>d.keyGuard)))return true;
    if(['a3','b3','c3'].includes(t.id))return t.kind!=='empty'||!!t.lootMax||!!t.refId;
    if(t.kind!==ref.kind||t.refId!==ref.refId)return true;
    if(!ref.patrolRoutes&&t.kind!=='gate')return false;
    if(t.lootMax||t.lootRolls?.length)return true;
    return priorRewards[t.id]&&(!same(t.rewardRolls?.map(r=>r.poolId),priorRewards[t.id].split(' ').map(s=>'ty_'+s))||
      t.rewardRolls.some(r=>!r.refresh||r.chance!==100));
  }))return;
  for(const ref of stock.lootPools)if(['ty_armor_I','ty_shoes_I','ty_shoes_II','ty_shoes_III'].includes(ref.id)&&
    !c.lootPools.some(p=>p.id===ref.id))c.lootPools.push(structuredClone(ref));
  m.encounterSpacing=structuredClone(base.encounterSpacing);
  for(const ref of base.tiles){
    const t=tiles.get(ref.id);
    if(['a12','b10','c15'].includes(ref.id))delete t.shuffleGroup;
    if(!ref.patrolRoutes&&ref.kind!=='gate')continue;
    if(t.kind==='empty'){t.kind=ref.kind;t.refId=ref.refId;t.enemyVariants=ref.enemyVariants?.slice();}
    if(ref.patrolRoutes)t.patrolRoutes=structuredClone(ref.patrolRoutes);
    if(priorRewards[t.id]||!t.rewardRolls)t.rewardRolls=structuredClone(ref.rewardRolls);
    t.chestTier=ref.chestTier;t.lootMax=ref.lootMax;t.lootRolls=structuredClone(ref.lootRolls);
  }
  for(const task of m.mainStory?.tasks||[]){
    if(['去渡头茶摊打败摇铃灯使，回铃锁岔口开仓查接引簿。','去桥下滩放绳梯捞锅盖，或打败云廊的巡哨灯官，回风筝铺开库。',
      '在借剑台打败点卯灯君，回值房开天字内院，替锅留个座。'].includes(task.goal))
      task.goal=base.mainStory.tasks.find(t=>t.id===task.id)?.goal||task.goal;
  }
  for(const [id,hp] of Object.entries(oldHp)){
    const enemy=c.enemies.find(e=>e.id==='ty_'+id),ref=stock.enemies.find(e=>e.id==='ty_'+id);
    if(!enemy||!ref)continue;
    if(enemy.hp===hp||id==='foe_c22'&&enemy.hp===32)enemy.hp=ref.hp;
    if(!dice[id])continue;
    const [normal,special]=dice[id];
    if(same(enemy.diceIds,priorPool(normal)))enemy.diceIds=ref.diceIds.slice();
    const a=enemy.signature;
    if(!a)continue;
    if(a.name==='催工鼓'&&a.at===1&&a.period===4&&id==='guard_whistle'&&same(a.diceIds,priorPool(special))||
       a.name==='点到为止'&&a.at===1&&a.period===5&&id==='guard_roll'&&same(a.diceIds,priorPool('crash drum claw bash wall')))
      enemy.signature=structuredClone(ref.signature);
    else if(same(a.diceIds,priorPool(special)))a.diceIds=ref.signature.diceIds.slice();
  }
  if(same(c.duel?.enemyRules?.tiger,{base:4,quiet:1,loud:6}))c.duel.enemyRules.tiger={...stock.duel.enemyRules.tiger};
}
