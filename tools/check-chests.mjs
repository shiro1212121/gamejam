/** 在独立的 Node 进程中跑真实配置、装配、开箱和升阶逻辑。不会启动监听端口或读取浏览器存档。 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const data=new Map();
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),
}});
const vite=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>vite.ssrLoadModule('/src/'+name+'.ts');

// 同步调用期间固定随机落点，避免依赖碰运气的低概率样本。
function fixed(random,action){
  const previous=Math.random;
  try{Math.random=random;return action();}finally{Math.random=previous;}
}
try {
  const {defaultConfig,parseConfig,activeMap}=await load('data/load');
  const {validateConfig}=await load('data/validate');
  const {ITEM_MAP,DICE_MAP,BARE_DICE,FACE_ICON,LOOT_POOL_MAP,RINGS,STYLES}=await load('config');
  const {G,makeItem,hasDoorCost,consumeDoorCost,exhaustedLootKeys,mapLocks,receiveKey,hasKey,markDoorOpened}=await load('state');
  const {chestCap,chestTiers,qualityId}=await load('data/chestRules');
  const {makeChest,openTileChest,chestEntries,victoryDrops}=await load('loot');
  const {instantiateBoard,searchTarget,combatDicePool,rollResource}=await load('board');
  const {ChestRoll,chestRetries,chestDice}=await load('chestRoll');
  const {forge}=await load('forge');

  const config=defaultConfig(),map=activeMap(),tiers={low:3,medium:5,high:7};
  const issues=c=>validateConfig(c).filter(x=>x.level==='error');
  assert.deepEqual(issues(config),[]);
  assert.deepEqual(RINGS.map((r,i)=>chestCap(r,i)),[1,2,4]);
  const run=instantiateBoard(0);
  assert.equal(chestRetries(),0);
  const pips=d=>d.faces.reduce((n,f)=>n+Number(!!f.icon)+Number(!!f.extra),0);
  const gear=(s,slot,g,q)=>ITEM_MAP[qualityId('ty_'+s.id+'_'+slot+g,q)];
  const slots=['weapon','armor','shoes','trinket'];
  for(const s of STYLES)for(let g=1;g<=4;g++)for(let q=1;q<=6;q++){
    const set=slots.map(slot=>gear(s,slot,g,q));
    const [w,b,shoes,trinket]=set;
    assert.ok(set.every(Boolean));
    assert.equal(w.diceIds.length,[1,2,2,3][g-1]);
    assert.equal(b.diceIds.length,[1,1,2,2][g-1]);
    assert.ok(shoes.diceIds.every(id=>DICE_MAP[id].type==='move'));
    assert.ok(trinket.diceIds.every(id=>DICE_MAP[id].type==='search'));
    assert.equal(combatDicePool(set).length,g+1);
    assert.equal(combatDicePool([w,b]).length,g+1);
    if(g===1){
      for(const one of [w,b])assert.equal(combatDicePool([one]).length,2);
      assert.ok(!combatDicePool(set).some(d=>d===BARE_DICE.attack||d===BARE_DICE.defense));
    }
    for(const item of set)verifyQuality(ITEM_MAP[item.baseId],item,q);
  }
  function verifyQuality(base,variant,level){
    const ids=base.diceIds||[];
    assert.equal(variant.diceIds?.length||0,ids.length);
    let added=0,room=0;
    for(const [i,id] of ids.entries()){
      const original=DICE_MAP[id],next=DICE_MAP[variant.diceIds[i]];
      assert.equal(next.type,original.type);
      assert.equal(next.faces.length,6);
      if(original.type==='move'||original.type==='search'){
        assert.equal(next,original);
        continue;
      }
      room+=12-pips(original);
      added+=pips(next)-pips(original);
      for(const [j,f] of original.faces.entries()){
        const after=next.faces[j];
        if(f.icon)assert.equal(f.icon,after.icon);
        if(f.extra)assert.equal(f.extra,after.extra);
        assert.equal(f.color,after.color);
      }
    }
    assert.equal(added,Math.min(level-1,room));
    assert.equal(variant.qualityManaSave||0,(level-1-added)*config.balance.qualityManaSave);
  }
  for(const die of [BARE_DICE.move,...Object.values(DICE_MAP).filter(d=>d.type==='move')]){
    assert.ok(die.faces.every(f=>(f.icon===null||f.icon==='move')&&!f.extra));
    for(let i=0;i<6;i++){
      const {views,icons,total}=fixed(()=>(i+.5)/6,()=>rollResource('move',[die]));
      assert.equal(icons,Number(die.faces[i].icon==='move'));
      assert.equal(total,config.balance.moveRollBase+icons);
      assert.ok(views[0].faces.every(k=>k===FACE_ICON.move||k===FACE_ICON.blank));
    }
  }
  console.log('八流派四阶六品、徒手替换和移动骰六面通过');
  const makeRoll=(tier,hits)=>{
    let index=0;
    const roll=fixed(()=>index++<hits?0:.999,()=>new ChestRoll(tier));
    assert.equal(index,tiers[tier]);
    assert.equal(roll.hits,hits);
    assert.equal(roll.quality,[1,1,2,3,4,5,6,6][hits]);
    return roll;
  };
  for(const [tier,n] of Object.entries(tiers)){
    assert.equal(chestTiers[tier].dice,n);
    for(let hits=0;hits<=n;hits++)assert.equal(makeRoll(tier,hits).reroll(new Set([0])),false);
  }
  const counts={low:0,medium:0,high:0};
  let results=0,variants=0;
  for(const def of map.tiles.filter(t=>t.lootRolls?.length&&t.lootMax)){
    const tile=run.board.find(t=>t.defId===def.id);
    const cap=chestCap(RINGS[tile.ring],tile.ring);
    const chest=fixed(()=>0,()=>makeChest(def,map.id,true));
    assert.ok(chest,def.id);
    counts[chest.tier]++;
    assert.equal(tile.loot.length,0);
    assert.ok(chest.draws.length<=def.lootMax);
    for(const draw of chest.draws){
      assert.ok(!('itemId' in draw));
      for(const style of ['',...STYLES.map(s=>s.id)]){
        const entries=chestEntries(draw.poolId,tile.ring,style);
        assert.ok(entries.length,def.id+' '+draw.poolId);
        for(const e of entries){
          const base=ITEM_MAP[e.itemId];
          assert.ok(!base.exclusiveEventId&&(base.grade??1)<=cap,def.id+' '+base.id);
          for(let level=1;level<=6;level++){
            const variant=ITEM_MAP[qualityId(base.id,level)];
            assert.equal(variant.baseId,base.id);
            assert.equal(variant.styleId,base.styleId);
            assert.equal(variant.grade,base.grade);
            assert.equal(variant.lootLevel,level);
            if(base.kind==='equipment')verifyQuality(base,variant,level);
            if(base.kind==='material')assert.equal(variant.materialValue,(base.materialValue||1)+level-1);
            if(base.kind==='consumable')assert.equal(variant.manaRestore,(base.manaRestore||0)+level-1);
            variants++;
          }
        }
      }
    }
    for(let hits=0;hits<=tiers[chest.tier];hits++){
      const roll=makeRoll(chest.tier,hits);
      const current={...tile,chest:structuredClone(chest)};
      assert.equal(searchTarget(current),'loot');
      const opened=fixed(()=>.999,()=>openTileChest(current,roll.quality));
      assert.equal(opened.length,chest.draws.length);
      for(const item of opened){
        const d=ITEM_MAP[item.id];
        assert.equal(d.lootLevel,roll.quality);
        assert.ok((d.grade??1)<=cap);
        const source=chest.draws.find(r=>r.key===item.rollKey);
        assert.ok(LOOT_POOL_MAP[source.poolId].entries.some(e=>e.itemId===d.baseId&&item.count===e.count));
      }
      assert.deepEqual(openTileChest(current,roll.quality),[]);
      assert.notEqual(searchTarget(current),'loot');
      results++;
    }
  }
  assert.deepEqual(counts,{low:7,medium:10,high:9});
  console.log('桃源箱数',counts,'实际结算',results,'次，候选品质校验',variants,'项');

  assert.equal(chestRetries(),0);
  assert.equal(chestDice('low').length,3);
  G.save.upgrades.technique=1;
  run.techniques=['art_fortune'];
  const session=makeRoll('high',3),before=session.views.slice();
  assert.equal(session.remaining,1);
  for(const indices of [[],[0,7],[-1],[1.5]])assert.equal(session.reroll(new Set(indices)),false);
  assert.equal(session.remaining,1);
  let rolls=0;
  assert.ok(fixed(()=>{rolls++;return 0;},()=>session.reroll(new Set([3,4,5]))));
  assert.equal(rolls,3);
  assert.equal(session.hits,6);assert.equal(session.quality,6);
  for(const i of [0,1,2,6])assert.equal(session.views[i],before[i]);
  assert.equal(session.reroll(new Set([6])),false);
  assert.equal(session.used,1);
  run.equipped.backpack=makeItem('ty_story_net');
  assert.equal(chestRetries(),2);assert.equal(chestDice('low')[0].id,'ty_seek3');
  assert.equal(chestDice('high').length,7);
  run.techniques=[];
  assert.equal(chestRetries(),1);

  // 一次性库在实际开箱后才耗用，试探、离开和没开箱都不能吞掉奖励。
  const one={id:'check',ring:0,lootMax:1,lootRolls:[{poolId:'ty_weapon_I',chance:100,refresh:false}]};
  const tile={...one,chest:makeChest(one,map.id)};
  assert.ok(makeChest(one,map.id));
  assert.ok(!exhaustedLootKeys(map.id).includes('check#0'));
  const [weapon]=openTileChest(tile,6);
  assert.equal(ITEM_MAP[weapon.id].grade,1);
  assert.equal(ITEM_MAP[weapon.id].lootLevel,6);
  assert.equal(makeChest(one,map.id),undefined);
  assert.equal(makeChest({...one,id:'late',lootRolls:[{poolId:'ty_weapon_IV',chance:100,refresh:true}]},map.id),undefined);
  // 材料门仍按原款消耗。持钥精英只在首次打赢时把钥匙交给钥匙库。
  const cost=[{id:'ty_silk',count:1}];
  run.bag=[makeItem(qualityId('ty_silk',3))];
  assert.ok(hasDoorCost(cost));consumeDoorCost(cost);assert.equal(run.bag.length,0);
  assert.equal(mapLocks.length,3);
  for(const lock of mapLocks){
    const guard=run.board.find(t=>t.defId===lock.guard.id);
    const door=run.doors.find(d=>d.key===lock.door);
    const loot=()=>victoryDrops([],guard.rewardRolls);
    run.cur=guard.id;
    assert.ok(!hasDoorCost(door.cost)&&!receiveKey(lock.id));
    guard.cleared=true;
    guard.bypassed=true;assert.ok(!receiveKey(lock.id));guard.bypassed=false;
    assert.equal(loot().filter(id=>id===lock.id).length,1);
    assert.ok(receiveKey(lock.id)&&!receiveKey(lock.id));
    assert.ok(!run.bag.length&&hasDoorCost(door.cost)&&!loot().includes(lock.id));
    consumeDoorCost(door.cost);
    markDoorOpened(map.id,lock.door);
    assert.ok(hasKey(lock.id)&&!loot().includes(lock.id));
  }
  assert.equal(G.save.keyring[map.id].length,mapLocks.length);
  run.active=false;
  const item=makeItem(weapon.id);
  G.save.stash=[item];G.save.stock[1]=100;G.save.materials=1000;
  const next=forge(item.uid,weapon.id);
  assert.equal(next.grade,2);assert.equal(next.lootLevel,6);
  assert.equal(next.styleId,ITEM_MAP[weapon.id].styleId);
  console.log('基础骰、额外次数、保留与重骰、地区回退、钥匙、升阶通过');

  const old=structuredClone(config),tiles=activeMap(old).tiles;
  old.affixes=[{id:'keen'}];old.quiz=[];old.balance.affixSlots=3;
  old.balance.upgradeDefs.push({key:'affix'});
  Object.assign(old.balance.upgradeDefs.find(u=>u.key==='vault'),{name:'保险库扩容',desc:'保险库格子 +3'});
  Object.assign(old.balance.upgradeDefs.find(u=>u.key==='rare'),{name:'剑术修为',costBase:19});
  delete old.balance.qualityManaSave;
  old.dice.bare.move.faces[2]={icon:'defense'};
  const oldWeapon=old.items.find(i=>i.id==='ty_combo_weapon1');
  oldWeapon.diceIds=Array(4).fill('ty_combo_atk1');
  const modified=old.items.find(i=>i.id==='ty_combo_armor1');
  modified.diceIds=['ty_combo_def1','ty_counter_def1'];
  delete old.balance.chestQualityByHits;
  old.rings.forEach(r=>delete r.chestGradeMax);
  old.items.forEach(i=>{delete i.chestRerolls;i.searchNeed=12;});
  old.lootPools=old.lootPools.filter(p=>p.id!=='ty_trinket_I');
  old.techniques.forEach(t=>delete t.chestRerolls);
  for(const d of tiles)delete d.chestTier;
  const prior={a10:['ty_trinket_II'],a12:['ty_weapon_II'],b9:['ty_get_ty_star'],b10:['ty_armor_III','ty_trinket_III']};
  for(const [id,pools] of Object.entries(prior))pools.forEach((p,i)=>tiles.find(t=>t.id===id).lootRolls[i].poolId=p);
  tiles.find(t=>t.id==='a12').lootRolls[0].chance=73;
  const upgraded=parseConfig(JSON.stringify(old));
  assert.deepEqual(issues(upgraded),[]);
  assert.ok(!('affixes' in upgraded)&&!('quiz' in upgraded)&&!('affixSlots' in upgraded.balance));
  assert.equal(upgraded.balance.upgradeDefs.some(u=>u.key==='affix'),false);
  assert.deepEqual(upgraded.balance.upgradeDefs.find(u=>u.key==='vault'),config.balance.upgradeDefs.find(u=>u.key==='vault'));
  assert.deepEqual(upgraded.balance.upgradeDefs.find(u=>u.key==='rare'),old.balance.upgradeDefs.find(u=>u.key==='rare'));
  assert.equal(upgraded.techniques.find(t=>t.id==='art_fortune').chestRerolls,1);
  assert.equal(upgraded.items.find(i=>i.id==='ty_story_net').chestRerolls,1);
  assert.deepEqual(upgraded.dice.bare.move,config.dice.bare.move);
  assert.deepEqual(upgraded.items.find(i=>i.id===oldWeapon.id).diceIds,['ty_combo_atk1']);
  assert.deepEqual(upgraded.items.find(i=>i.id===modified.id).diceIds,modified.diceIds);
  for(const id of Object.keys(prior)){
    const upgradedTile=activeMap(upgraded).tiles.find(t=>t.id===id),ref=map.tiles.find(t=>t.id===id);
    assert.equal(upgradedTile.chestTier,ref.chestTier);
    assert.deepEqual(upgradedTile.lootRolls.map(r=>r.poolId),ref.lootRolls.map(r=>r.poolId));
  }
  assert.equal(activeMap(upgraded).tiles.find(t=>t.id==='a12').lootRolls[0].chance,73);
  assert.equal(upgraded.items.some(i=>'searchNeed' in i),false);
  for(const change of [
    c=>activeMap(c).mainStory.tasks[0].reward.materials=-1,
    c=>activeMap(c).tiles.find(t=>t.id===mapLocks[0].guard.id).rewardRolls[0].chance=50,
    c=>activeMap(c).tiles.find(t=>t.id===mapLocks[0].host.id).doors[0].keyGuard=mapLocks[1].guard.id,
    c=>c.dice.bare.move.faces[0].icon='defense',
    c=>c.diceDefs.find(d=>d.type==='move').faces[1].extra='attack',
    c=>c.balance.qualityManaSave=-1,
    c=>c.balance.chestQualityByHits[0]=7,
    c=>c.rings[0].chestGradeMax=0,
    c=>c.techniques[0].chestRerolls=-1,
    c=>c.items.find(i=>i.id==='ty_story_net').chestRerolls=-1,
    c=>activeMap(c).tiles[1].chestTier='unknown',
    c=>activeMap(c).tiles.find(t=>t.id==='a12').lootRolls[0].poolId='ty_weapon_IV',
  ]){
    const bad=structuredClone(config);change(bad);assert.ok(issues(bad).length);
  }
  console.log('旧草稿迁移、配置校验通过');
}finally{
  await vite.close();
}
