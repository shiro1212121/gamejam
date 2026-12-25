/** 在独立的 Node 进程中跑真实配置、装配、移动与搜集逻辑。不会启动监听端口或读取浏览器存档。 */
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
  const {defaultConfig,parseConfig,activeMap,isDraftDirty}=await load('data/load');
  const {validateConfig}=await load('data/validate');
  const {ITEM_MAP,DICE_MAP,BARE_DICE,FACE_ICON,LOOT_POOL_MAP,RINGS,STYLES}=await load('config');
  const {G,makeItem,hasDoorCost,consumeDoorCost,exhaustedLootKeys,mapLocks,keyGuard,receiveKey,hasKey,markDoorOpened,
    equipFromBag,unequipSlot,migrateTraining,markExplored}=await load('state');
  const {chestCap,chestTiers,qualityId,gearOdds,gearQualities}=await load('data/chestRules');
  const {spiritDie}=await load('spirits');
  const {makeChest,openTileChest,chestEntries,victoryDrops,chestSummary}=await load('loot');
  const {instantiateBoard,searchTarget,combatDicePool,rollResource,entryCost,canRollMove}=await load('board');
  const {ChestRoll,SearchRoll,chestRetries,chestDice}=await load('chestRoll');
  const {checkDice}=await load('encounters');

  const config=defaultConfig(),map=activeMap(),tiers={low:8,medium:8,high:8};
  const issues=c=>validateConfig(c).filter(x=>x.level==='error');
  assert.deepEqual(issues(config),[]);
  const rule=config.balance.chestGearQuality;
  for(const grade of [1,2,3,4])for(let hits=0;hits<=11;hits++){
    const p=gearOdds(rule,grade,hits);
    assert.equal(p.white+p.blue+p.gold,100);
    assert(p.gold<=rule.maxGoldPct&&p.blue>=0&&p.white>=0&&p.gold>=0);
    assert.equal(p.gold>0,hits>=grade);
    if(hits===0)assert.equal(p.white,100);
    if(hits){
      const prior=gearOdds(rule,grade,hits-1);
      assert(p.white<=prior.white&&p.gold>=prior.gold);
    }
    if(grade>1){
      const lower=gearOdds(rule,grade-1,hits);
      assert(p.white>=lower.white&&p.gold<=lower.gold);
    }
    const counts={1:0,3:0,5:0};
    for(let i=0;i<100;i++)counts[fixed(()=>(i+.5)/100,()=>gearQualities(rule,[grade],hits)[0])]++;
    assert.deepEqual([counts[1],counts[3],counts[5]],[p.white,p.blue,p.gold]);
  }
  assert.deepEqual(gearOdds(rule,undefined,1),gearOdds(rule,1,1));
  assert.deepEqual(fixed(()=>.9999,()=>gearQualities(rule,[1,2,3,4],1)),[5,3,1,1]);
  assert.deepEqual(fixed(()=>.9999,()=>gearQualities(rule,[1,2,3,4],4)),[3,3,3,5]);
  assert.deepEqual(fixed(()=>0,()=>gearQualities(rule,[4,4],4)),[1,1]);
  // 四阶双件箱，枚举两个独立判定与随机留金。顺序不能给武器或衣服额外优势。
  const outcomes={white:0,blue:0,gold:0},winner=[0,0];
  for(let a=0;a<100;a++)for(let b=0;b<100;b++)for(const tie of [.25,.75]){
    const seq=[(a+.5)/100,(b+.5)/100,tie];
    const levels=fixed(()=>seq.shift(),()=>gearQualities(rule,[4,4],4));
    const which=levels.indexOf(5);
    assert.equal(levels.lastIndexOf(5),which);
    if(which>=0)winner[which]++;
    for(const q of levels)outcomes[q===1?'white':q===3?'blue':'gold']++;
  }
  assert.deepEqual(winner,[4816,4816]);
  assert.deepEqual(outcomes,{white:10400,blue:19968,gold:9632});
  const oldQuality=structuredClone(config);
  delete oldQuality.balance.chestGearQuality;
  assert.equal(isDraftDirty(parseConfig(JSON.stringify(oldQuality))),false);
  const customQuality=structuredClone(config);
  customQuality.balance.chestGearQuality.thresholds[3].gold=194;
  const imported=parseConfig(JSON.stringify(customQuality));
  assert.deepEqual(imported.balance.chestGearQuality,customQuality.balance.chestGearQuality);
  assert.deepEqual(gearOdds(imported.balance.chestGearQuality,4,4),{white:26,blue:47,gold:27});
  console.log('四阶概率表逐点枚举、零命中白装、混阶装备、额外蓝装和同箱限金通过');
  const legacy=structuredClone(config);
  delete legacy.duel;
  delete legacy.balance.chestGearQuality;
  legacy.balance.upgradeDefs.find(u=>u.key==='search').desc='每级每趟增加一次翻找。开箱可选骰，暗门和奇遇整组重投，每次限一次。';
  legacy.balance.chestQualityByHits=[1,1,2,3,4,5,6,6];
  legacy.enemies.find(e=>e.id==='ty_foe_a19').hp=45;
  const modern=parseConfig(JSON.stringify(legacy));
  assert.deepEqual(modern.duel,config.duel);
  assert.deepEqual(modern.balance.chestGearQuality,rule);
  assert.deepEqual(modern.balance.upgradeDefs,config.balance.upgradeDefs);
  const edited=structuredClone(config);
  edited.balance.chestGearQuality.thresholds[0].blue++;
  assert.deepEqual(parseConfig(JSON.stringify(edited)).balance.chestGearQuality,edited.balance.chestGearQuality);
  assert.deepEqual(modern.balance.chestQualityByHits,config.balance.chestQualityByHits);
  assert.equal(modern.enemies.find(e=>e.id==='ty_foe_a19').hp,45);
  assert.deepEqual(issues(modern),[]);
  const invalid=structuredClone(config);
  invalid.duel.faces.combo.attack.blue[2]='攻 攻 盾攻 空 空';
  assert.ok(issues(invalid).some(e=>e.scope==='斗法 · 连击 · 攻击骰 蓝 / 金 三阶'&&e.msg.includes('六面')));
  assert.deepEqual(RINGS.map((r,i)=>chestCap(r,i)),[1,2,4]);
  let run=instantiateBoard(0);
  assert.equal(chestRetries(),0);
  const gear=(s,slot,g,q)=>ITEM_MAP[qualityId('ty_'+s.id+'_'+slot+g,q)];
  const slots=['weapon','armor','shoes','trinket'];
  for(const s of STYLES)for(let g=1;g<=4;g++)for(const q of [1,3,5]){
    const set=slots.map(slot=>gear(s,slot,g,q));
    const [w,b,shoes,trinket]=set;
    assert.ok(set.every(Boolean));
    const n=g+Number(q===5);
    assert.equal(combatDicePool(set).length,2*n);
    assert.equal(combatDicePool([w,b]).length,2*n);
    for(const one of [w,b])assert.equal(combatDicePool([one]).length,n+1);
    assert.ok(!combatDicePool(set).some(d=>d===BARE_DICE.attack||d===BARE_DICE.defense));
    assert.equal(chestDice('medium',trinket.diceIds.map(id=>DICE_MAP[id])).length,n);
    for(const item of set)verifyQuality(ITEM_MAP[item.baseId],item,q);
    if(q===5)for(const item of set){
      const spirit=spiritDie(item.baseId);
      assert.equal(spirit.spirit,item.baseId);
      assert.equal(spirit.id,item.diceIds[0]);
      assert.deepEqual(spirit.faces,DICE_MAP[spirit.id].faces);
      // 旧档的箱 6 仍按金装处理，只有四阶武器和衣服有独立红装。
      assert.deepEqual(ITEM_MAP['@箱6_'+item.baseId].diceIds,item.diceIds);
      assert.equal(!!ITEM_MAP[qualityId(item.baseId,6)],g===4&&['weapon','armor'].includes(item.slot));
    }
  }
  function verifyQuality(base,variant,level){
    if(!base.styleId)return;
    const ids=variant.diceIds,grade=base.grade;
    assert.equal(new Set(ids).size,1);
    assert.equal(ids.length,grade+Number(level===5));
    const die=DICE_MAP[ids[0]];
    assert.equal(die.type,({weapon:'attack',armor:'defense',shoes:'move',trinket:'search'})[base.slot]);
    assert.equal(die.quality,level);
    assert.equal(die.color,config.duel.colors[({1:'white',3:'blue',5:'gold'})[level]]);
    assert.equal(die.faces.length,6);
    if(level===5){
      const blue=ITEM_MAP[qualityId(base.id,3)];
      assert.equal(ids.length,blue.diceIds.length+1);
      assert.deepEqual(die.faces,DICE_MAP[blue.diceIds[0]].faces,variant.id);
    }
    if(['move','search'].includes(die.type)){
      assert.ok(die.faces.every(f=>!f.icon||f.icon===die.type));
      assert.equal(die.faces.filter(f=>f.icon).length,(grade<3?3:4)+Number(level!==1));
    }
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
  console.log('八流派一至四阶金装继承蓝面、器灵、旧箱品质、徒手替换和移动骰六面通过');
  assert.equal(chestDice('low').length,1);
  const sources=['ty_combo_trinket1','ty_seal_trinket1','ty_crit_trinket2'];
  G.save.upgrades.technique=3;
  G.save.unlockedTechniques=[...sources];
  run.techniques=sources;
  run.equipped.trinket=makeItem(qualityId('ty_ward_trinket4',5));
  const makeRoll=(tier,hits)=>{
    let index=0;
    const roll=fixed(()=>index++<hits?0:.999,()=>new ChestRoll(tier));
    assert.equal(index,chestDice(tier).length);
    assert.equal(roll.hits,hits);
    assert.equal(roll.supplyQuality,[1,3,3,5,5,5,5,5,5][hits]);
    return roll;
  };
  for(const [tier,n] of Object.entries(tiers)){
    assert.ok(!('dice' in chestTiers[tier]));
    assert.equal(chestDice(tier).length,n);
    for(let hits=0;hits<=n;hits++)assert.equal(makeRoll(tier,hits).reroll(),false);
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
          for(const level of [1,3,5]){
            const variant=ITEM_MAP[qualityId(base.id,level)];
            assert.equal(variant.baseId,base.id);
            assert.equal(variant.styleId,base.styleId);
            assert.equal(variant.grade,base.grade);
            assert.equal(variant.lootLevel,level);
            if(base.kind==='equipment')verifyQuality(base,variant,level);
            if(base.kind==='material')assert.equal(variant.materialValue,base.grade===4?0:(base.materialValue??1)+level-1);
            if(base.kind==='consumable')assert.equal(variant.manaRestore,(base.manaRestore||0)+level-1);
            variants++;
          }
        }
      }
    }
    for(let hits=0;hits<=tiers[chest.tier];hits++){
      const roll=makeRoll(chest.tier,hits);
      const current={...tile,kind:def.kind,chest:structuredClone(chest),cleared:false};
      if(['enemy','gate','ghost'].includes(current.kind)){
        assert.equal(searchTarget(current),undefined);
        assert.deepEqual(openTileChest(current,roll),[]);
        assert.equal(current.chest.opened,false);
        assert.equal(searchTarget({...current,cleared:true,bypassed:true}),undefined);
      }
      current.cleared=true;
      assert.equal(searchTarget(current),'loot');
      const opened=fixed(()=>.999,()=>openTileChest(current,roll));
      assert.equal(opened.length,chest.draws.length);
      const gear=opened.filter(q=>ITEM_MAP[q.id].kind==='equipment');
      const gold=gear.filter(q=>ITEM_MAP[q.id].lootLevel===5);
      assert(gold.length<=1);
      if(gear.length){
        assert.equal(gold.length,Number(gear.some(q=>gearOdds(rule,ITEM_MAP[q.id].grade,hits).gold>0)));
        assert.equal(chestSummary(opened).includes('金装'),!!gold.length);
      }
      for(const item of opened){
        const d=ITEM_MAP[item.id];
        if(d.kind==='equipment'){
          const p=gearOdds(rule,d.grade,hits);
          assert.equal(d.lootLevel!==1,p.white<100);
        }else assert.equal(d.lootLevel,roll.supplyQuality);
        assert.ok((d.grade??1)<=cap);
        const source=chest.draws.find(r=>r.key===item.rollKey);
        assert.ok(LOOT_POOL_MAP[source.poolId].entries.some(e=>e.itemId===d.baseId&&item.count===e.count));
      }
      assert.deepEqual(openTileChest(current,roll),[]);
      assert.notEqual(searchTarget(current),'loot');
      results++;
    }
  }
  assert.deepEqual(counts,{low:11,medium:14,high:19});
  console.log('桃源箱数',counts,'实际结算',results,'次，候选品质校验',variants,'项');

  assert.equal(chestRetries(),0);
  assert.equal(chestDice('low').length,8);
  const selected=makeRoll('low',3),initial=[...selected.views];
  run.searchRetries=1;
  for(const bad of [[],[-1],[8],[0,0],[1.5]])assert.equal(selected.reroll(bad),false);
  assert.equal(chestRetries(),1);
  assert.equal(selected.reroll([3,4]),false);
  assert.equal(chestRetries(),1);
  assert.deepEqual(selected.views,initial);
  assert.ok(fixed(()=>.999,()=>selected.reroll()));
  assert.equal(selected.hits,0);
  assert.equal(selected.supplyQuality,1);
  for(const [i,v] of selected.views.entries())assert.notEqual(v,initial[i]);
  assert.equal(selected.reroll(),false);
  assert.equal(chestRetries(),0);
  const stale=makeRoll('low',1);
  Object.assign(G.save.upgrades,{technique:1,search:2,health:3,mana:3});
  G.save.techniques=sources.slice(0,1);
  for(const id of ['a21','b3','c1'])markExplored(map.id,id);
  run=instantiateBoard(2);
  assert.deepEqual([run.hp,run.maxHp,run.mana,run.maxMana],[30,30,29,29]);
  assert.equal(run.board[run.cur].defId,'c0');
  assert.equal(run.pendingMp,0);
  const at=id=>run.board.find(t=>t.defId===id);
  assert.equal(entryCost(at('a21')),1);
  assert.equal(entryCost({...at('a21'),explored:false}),2);
  for(const t of run.board.filter(t=>t.ring===1||t.ring===2)){
    const id=t.defId;
    const cost=t.kind==='extract'||id==='b0'||id==='c0'?1:
      t.ring===1?(['b1','b2','b3','b11'].includes(id)?2:3):(/^c[1-4]$/.test(id)?4:5);
    assert.equal(entryCost({...t,explored:true,visited:false}),cost,id);
    assert.equal(entryCost({...t,visited:true}),1,id);
  }
  assert.equal(Array.from({length:9},(_,i)=>entryCost(at('c'+(i+1)))).reduce((a,b)=>a+b),37);
  run.pendingMp=3;assert.ok(canRollMove());
  run.pendingMp=4;assert.ok(!canRollMove());
  run.pendingMp=0;
  run.mapId='custom';
  assert.equal(entryCost(at('c1')),1);
  run.mapId=map.id;
  console.log('桃源上限、跨趟价格、折返、补投与修钟撤离路线通过');

  assert.equal(stale.reroll(),false);
  const session=makeRoll('high',2);
  assert.equal(session.remaining,2);
  let rolls=0;
  assert.ok(fixed(()=>{rolls++;return .999;},()=>session.reroll()));
  assert.equal(rolls,2);
  assert.equal(session.hits,0);assert.equal(session.supplyQuality,1);
  assert.equal(session.reroll(),false);
  assert.equal(session.used,1);
  assert.equal(chestRetries(),1);
  const door=fixed(()=>.999,()=>new SearchRoll());
  assert.equal(door.total,1);
  assert.ok(fixed(()=>0,()=>door.reroll()));
  assert.equal(door.total,3);assert.equal(door.reroll(),false);
  assert.equal(chestRetries(),0);
  run.searchRetries=1;
  const event=fixed(()=>0,()=>new SearchRoll(checkDice({type:'search',need:3,loanDieId:'ty_seek2'})));
  assert.equal(event.total,4);
  assert.ok(fixed(()=>.999,()=>event.reroll()));
  assert.equal(event.views.length,3);assert.equal(event.total,1);
  assert.equal(chestRetries(),0);assert.equal(run.mana,29);
  const net=makeItem('ty_story_net');
  run.bag.push(net);
  assert.ok(equipFromBag(net.uid,'backpack').ok);
  assert.equal(chestRetries(),1);assert.equal(chestDice('low')[0],BARE_DICE.search);
  assert.equal(chestDice('high').length,2);
  assert.ok(new ChestRoll('medium').reroll());
  assert.ok(unequipSlot('backpack').ok);
  assert.ok(equipFromBag(net.uid,'backpack').ok);
  const copy=makeItem('ty_story_net');
  run.bag.push(copy);
  assert.ok(equipFromBag(copy.uid,'backpack').ok);
  assert.equal(chestRetries(),0);
  assert.equal(new SearchRoll().reroll(),false);

  // 同一个奖池一次给出多件也必须逐件定品。补给不占金装额度。
  const group=LOOT_POOL_MAP.ty_weapon_I.entries,countsBefore=group.map(x=>x.count);
  const triple={id:'multi',ring:0,lootMax:2,lootRolls:['ty_weapon_I','ty_get_ty_silk'].map(poolId=>({poolId,refresh:true,chance:100,max:1}))};
  const oldCrown=run.equipped.trinket;
  try{
    for(const x of group)x.count=3;
    run.equipped.trinket=makeItem(qualityId('ty_combo_trinket4',1));
    const before=fixed(()=>0,()=>new ChestRoll('low'));
    const current={...triple,chest:makeChest(triple,map.id)};
    const items=fixed(()=>.999,()=>openTileChest(current,before));
    assert.deepEqual(items.map(i=>ITEM_MAP[i.id].lootLevel),[3,3,5,5]);
    assert.equal(items.filter(i=>ITEM_MAP[i.id].kind==='equipment'&&ITEM_MAP[i.id].lootLevel===5).length,1);
    assert.equal(chestSummary(items),'金装×1 蓝装×2');
    assert.equal(items[0].rollKey,items[2].rollKey);
    assert.deepEqual(openTileChest(current,before),[]);
  }finally{
    group.forEach((x,i)=>x.count=countsBefore[i]);
    run.equipped.trinket=oldCrown;
  }
  // 一次性库在实际开箱后才耗用，试探、离开和没开箱都不能吞掉奖励。
  const one={id:'check',ring:0,lootMax:1,lootRolls:[{poolId:'ty_weapon_I',chance:100,refresh:false}]};
  const tile={...one,chest:makeChest(one,map.id)};
  assert.ok(makeChest(one,map.id));
  assert.ok(!exhaustedLootKeys(map.id).includes('check#0'));
  assert.deepEqual(openTileChest(tile,6),[]);
  assert.equal(tile.chest.opened,false);
  const single=fixed(()=>0,()=>new ChestRoll(tile.chest.tier));
  const [weapon]=fixed(()=>.9999,()=>openTileChest(tile,single));
  assert.equal(ITEM_MAP[weapon.id].grade,1);
  assert.equal(ITEM_MAP[weapon.id].lootLevel,5);
  assert.equal(makeChest(one,map.id),undefined);
  assert.equal(makeChest({...one,id:'late',lootRolls:[{poolId:'ty_weapon_IV',chance:100,refresh:true}]},map.id),undefined);
  // 材料门仍按原款消耗。持钥精英只在首次打赢时把钥匙交给钥匙库。
  const cost=[{id:'ty_silk',count:1}];
  run.bag=[makeItem(qualityId('ty_silk',3))];
  assert.ok(hasDoorCost(cost));consumeDoorCost(cost);assert.equal(run.bag.length,0);
  assert.equal(mapLocks.length,3);
  for(const lock of mapLocks){
    const guard=keyGuard(lock.id);
    assert.equal(guard.patrolSource,lock.guard.id);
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
  assert.ok(!config.items.some(i=>'upgradeTo' in i));
  console.log('基础骰、翻找共用次数、开箱和探查整组重骰、漏勺防刷、地区回退、钥匙通过');

  const priorSave={...G.save,version:15,materials:3,upgrades:{bag:1,rare:2,technique:1,vault:4}};
  const migrated=migrateTraining(priorSave);
  assert.deepEqual(migrated.upgrades,{bag:1,health:2,recovery:0,rare:2,technique:1,search:0,mana:0,cooking:0});
  assert.equal(migrated.version,19);
  assert.deepEqual(migrated.worn,[]);
  assert.equal(migrated.materials,3+10+17+24+31);
  assert.deepEqual(migrateTraining(migrated),migrated);

  const old=structuredClone(config),tiles=activeMap(old).tiles;
  old.affixes=[{id:'keen'}];old.quiz=[];old.balance.affixSlots=3;
  old.balance.upgradeDefs=[{key:'affix'},{key:'vault',name:'保险库扩容',desc:'保险库格子 +3'},
    {key:'rare',name:'剑术修为',costBase:19}];
  for(const t of tiles)if(t.ring)t.moveCost=['b14','c10'].includes(t.id)?2:1;
  tiles.find(t=>t.id==='c7').moveCost=8;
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
  assert.deepEqual(upgraded.balance.upgradeDefs,config.balance.upgradeDefs);
  for(const t of activeMap(upgraded).tiles.filter(t=>t.ring))
    assert.equal(t.moveCost,t.id==='c7'?8:map.tiles.find(u=>u.id===t.id).moveCost);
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
    c=>delete c.balance.chestGearQuality,
    c=>c.balance.chestGearQuality.thresholds[0].blue=0,
    c=>c.balance.chestGearQuality.thresholds[1].gold=c.balance.chestGearQuality.thresholds[0].gold,
    c=>c.balance.chestGearQuality.thresholds[3].blue=200,
    c=>c.balance.chestGearQuality.thresholds.pop(),
    c=>c.balance.chestGearQuality.pointsPerHit=0,
    c=>c.balance.chestGearQuality.maxGoldPct=101,
    c=>c.balance.chestQualityByHits[0]=7,
    c=>c.balance.chestQualityByHits[1]=5,
    c=>c.duel.rerollCap=0,
    c=>c.duel.effects.seal.chancePct[2]=101,
    c=>c.duel.effects.combo.need[0]=2,
    c=>delete c.duel.effects.fortune.refundPct,
    c=>c.duel.colors.red='#xxDDDD',
    c=>c.duel.resourceHits.blue[3]=7,
    c=>c.duel.counts.red[1]=4,
    c=>c.duel.dummy.diceIds=['ty_combo_move1'],
    c=>c.duel.dummy.diceIds=[],
    c=>c.duel.faces.counter.riposte.red='攻 盾 攻 攻 空 空',
    c=>c.duel.faces.crit.damage.blue[0]='1 2 3 数值 空 1',
    c=>c.duel.faces.combo.attack.red='神符 神符 神符 攻 空 空',
    c=>c.duel.faces.avatar.divineDefense.white[1]='神符 盾 神符 神符 神符 神符',
    c=>delete c.duel.faces.ward.attack,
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
