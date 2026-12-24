/** 无需玩家存档。一起验证第七版配置、实际扣款、战斗加成和食物从家到地图的往返。 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const storage = new Map();
globalThis.localStorage = {
  getItem:key=>storage.get(key)??null,
  setItem:(key,value)=>storage.set(key,value),
};
const vite=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>vite.ssrLoadModule('/src/'+name+'.ts');
try {
  const {ITEM_MAP,MEALS,UPGRADE_DEFS,activeMap,EVENTS}=await load('config');
  const {G,startingHp,startingMana,techniqueSlots,placeInBag,makeItem,createEmptyRun,saveGame,watchSaveStatus}=await load('state');
  const {payUpgrade,upgradeQuote,upgradeConflict,practiceLevels,practicePaths,combatRetries,trainingBonus,victoryRecovery,recoveryOnClaim}=await load('progression');
  const {instantiateBoard}=await load('board');
  const {startCombat,previewCombatRoll}=await load('combat');
  const {qualityId}=await load('data/chestRules');
  const {collectionGains}=await load('collection');
  const {launchInventory}=await load('equipment');
  const {cookFood,packFood,eatFood}=await load('food');
  const {settleInventory,carriedHaul,storeCarry}=await load('haul');
  const {victoryDrops}=await load('loot');
  const {validateConfig}=await load('data/validate');
  const {defaultConfig}=await load('data/load');
  const {complete,ornaments,strawman}=await load('art/strawman');
  const {readCourses,renderTree}=await load('ui/practiceTree');
  const s=G.save;

  assert.equal(s.version,19);
  assert.equal(victoryRecovery(),0);
  assert.deepEqual([startingHp(),startingMana(),combatRetries(),techniqueSlots()],[20,20,2,0]);
  assert.ok(cookFood('meal_peach',1));
  const order={
    bag:[[6],[12,2],[20,0,2]],
    health:[[8,1],[14,0,1],[22,0,0,2]],
    rare:[[8,1],[16,0,2],[32,0,0,3,1]],
    technique:[[18,0,1],[30,0,0,3,1]],
    search:[[10,2],[18,0,2]],
    mana:[[6,1],[10,0,1],[14,0,0,1]],
    // 练剑和心法已经用完两枚舍利，再验证调息四级可以独立付清。
    recovery:[[8],[14,0,1],[22,0,0,1],[32,0,3,2]],
  };
  assert.deepEqual(UPGRADE_DEFS.map(u=>u.key).sort(),[...Object.keys(order),'cooking'].sort());
  assert.equal(payUpgrade('cooking'),false);

  // 新档首次拿到金装显示器灵，旧档原有槽位可直接使用。
  const fresh=structuredClone(s);
  const tree=(small=false)=>renderTree(readCourses(),{key:'recovery',rank:1},small,false,false).body;
  assert.equal(practicePaths().length,7);
  assert.equal(tree().match(/class="bead /g).length,19);
  assert.doesNotMatch(tree(),/technique/);
  assert.equal(readCourses().cooking.states[1],'wait');
  assert.equal(readCourses().recovery.states[1],'ready');
  assert.equal(readCourses().recovery.states[4],'wait');
  assert.equal(readCourses().health.states[1],'need');
  s.upgrades.technique=2;
  assert.equal(practiceLevels().technique,2);
  assert.match(strawman('room',practiceLevels()),/data-part="technique" data-level="2"/);
  s.upgrades.technique=0;

  // 看第四重、比较剩余灵钱、跳级请求都不能改变任何存档字段。
  assert.deepEqual(upgradeQuote('recovery',s,3).payment,{2:3,3:2});
  const conflict=upgradeConflict('recovery');
  assert.equal(conflict.u.key,'bag');
  assert.deepEqual(conflict.other.missing,[{grade:0,count:2}]);
  assert.equal(payUpgrade('recovery',2),false);
  assert.deepEqual(s,fresh);
  s.materials=320;
  s.stock={1:7,2:13,3:12,4:2};
  assert.equal(payUpgrade('technique'),false);
  s.spiritSeen=true;
  assert.ok(payUpgrade('technique'));
  assert.equal(tree().match(/class="bead /g).length,22);
  assert.equal(tree(true).match(/class="plaque /g).length,8);
  assert.equal(readCourses().technique.states[1],'done');
  assert.match(strawman('practice',practiceLevels()),/data-part="technique" data-level="1"/);
  for(const u of UPGRADE_DEFS)assert.equal(ornaments[u.key].length,u.max,u.key);
  const balances=()=>[s.materials,...[1,2,3,4].map(g=>s.stock[g])];
  for(const [key,prices] of Object.entries(order)){
    for(const [i,price] of prices.entries()){
      const before=balances();
      if(key==='recovery'&&i===3){
        assert.deepEqual(before,[32,0,3,2,0]);
        assert.deepEqual(upgradeQuote(key).payment,{2:3,3:2});
      }
      const fail=()=>{
        const state=structuredClone(s);
        assert.equal(payUpgrade(key),false);
        assert.deepEqual(s,state);
      };
      s.materials=price[0]-1;
      fail();
      s.materials=before[0];
      for(const {grade,count} of upgradeQuote(key).need){
        s.stock[grade]=count-1;
        fail();
        s.stock[grade]=before[grade];
      }
      const next=s.upgrades[key]+1;
      assert.equal(payUpgrade(key,next),true,key+' '+next);
      assert.equal(payUpgrade(key,next),false,'旧按钮重复触发不能再扣费');
      assert.ok(strawman('practice',practiceLevels()).includes(`data-part="${key}" data-level="${next}"`));
      assert.deepEqual(balances(),before.map((n,k)=>n-(price[k]||0)));
      if(key==='health')assert.equal(startingHp(),[23,26,30][i]);
      if(key==='recovery')assert.equal(victoryRecovery(),i+1);
      if(key==='rare')assert.equal(combatRetries(),[3,4,4][i]);
      if(key==='mana')assert.equal(startingMana(),[23,26,29][i]);
    }
    assert.equal(payUpgrade(key),false);
  }
  assert.deepEqual(balances(),[0,0,0,0,0]);
  assert.equal(techniqueSlots(),3);
  const invalid=defaultConfig();
  const bad=invalid.balance.upgradeDefs.find(u=>u.key==='rare');
  bad.needs[2].push({grade:4,count:1});
  assert.ok(validateConfig(invalid).some(i=>i.level==='error'));

  const map=activeMap();
  const tile=id=>map.tiles.find(t=>t.id===id);
  const boss=id=>victoryDrops([],tile(id).rewardRolls);
  assert.ok(boss('a19').includes('ty_cloud'));
  assert.ok(boss('b21').includes('ty_star'));
  for(const id of ['b21','c22']){
    const drops=boss(id);
    assert.equal(drops.filter(t=>t==='ty_pearl').length,1);
    assert.ok(drops.some(t=>ITEM_MAP[t].kind==='equipment'));
  }
  assert.equal(boss('c22').filter(k=>k==='ty_star').length,2);
  assert.ok(!map.tiles.some(t=>t.lootRolls?.some(r=>r.poolId==='ty_get_ty_pearl')));
  assert.ok(!EVENTS.some(e=>e.options.some(o=>o.items?.includes('ty_pearl'))));
  assert.equal(ITEM_MAP.ty_pearl.materialValue,0);
  assert.ok(ITEM_MAP.ty_pearl.refine);

  const run=instantiateBoard(2);
  for(const [damage,heal] of [[0,0],[1,1],[6,4]]){
    run.hp=run.maxHp-damage;
    assert.equal(recoveryOnClaim(),heal);
  }
  run.hp=run.maxHp;
  assert.deepEqual([run.hp,run.maxHp,run.mana,run.maxMana,run.searchRetries],[30,30,29,29,2]);
  for(const lv of [0,1,2,3]){
    s.upgrades.rare=lv;
    const c=startCombat(run.board.find(t=>t.defId==='c22'));
    assert.equal(c.rerollsLeft,[2,3,4,4][lv]);
    assert.equal(trainingBonus(0).atk,0);
    c.pending.hero=['attack','crit','attack'].map(icon=>({face:{icon},die:c.dice[0]}));
    assert.equal(previewCombatRoll(c).power,lv===3?6:5);
    c.pending.hero=[{face:{icon:'defense'},die:c.dice[1]}];
    assert.equal(previewCombatRoll(c).power,0);
  }
  assert.ok(cookFood('meal_tea',1));
  G.run=createEmptyRun();
  s.story.done.push('soy');
  assert.ok(cookFood('meal_peach',1));
  assert.equal(payUpgrade('cooking'),false);
  s.stock[1]=1;
  assert.equal(complete(practiceLevels()),false);
  assert.doesNotMatch(strawman('practice',practiceLevels()),/data-complete/);
  assert.equal(payUpgrade('cooking'),true);
  assert.equal(complete(practiceLevels()),true);
  assert.deepEqual(balances(),[0,1,0,0,0]);
  for(const tag of ['practice','room']){
    const model=strawman(tag,practiceLevels());
    assert.match(model,/data-complete="true"/);
    for(const u of UPGRADE_DEFS)assert.ok(model.includes(`data-part="${u.key}" data-level="${u.max}"`));
  }
  console.log('练功桩 7 / 8 项、22 重、只读预览、花费冲突、重复提交、满修金轮和家园造型通过');
  assert.equal(payUpgrade('cooking'),false);
  s.stock={1:2,2:16,3:3,4:1};
  assert.deepEqual(MEALS.map(d=>[d.grade,d.hpRestore,d.manaRestore]),[[1,4,0],[2,6,3],[3,8,5],[4,10,7]]);
  for(const meal of MEALS){
    const ingredient=Object.values(ITEM_MAP).find(d=>d.refine&&d.grade===meal.grade&&!d.baseId);
    assert.notEqual(meal.icon,ingredient.icon);
  }
  assert.ok(cookFood('meal_tea',-1));
  assert.ok(cookFood('meal_tea',1.5));
  assert.ok(cookFood('meal_cake',2));
  assert.equal(cookFood('meal_tea',12),'');
  assert.deepEqual([s.stash.length,s.vault.length],[0,12]);
  assert.equal(s.stock[2],4);
  assert.equal(packFood('meal_tea',11),'');
  assert.equal(packFood('meal_tea',0),'');
  assert.equal(packFood('meal_tea',11),'');
  assert.ok(packFood('meal_tea',13));
  const weapon='ty_combo_weapon1';
  s.vault.push(makeItem(weapon));
  const r=instantiateBoard(2);
  launchInventory(r);
  assert.deepEqual([s.stash.length,s.vault.length,r.broughtUids.length,r.bag.length],[1,0,1,3]);
  const tea=r.bag.find(i=>i.defId==='meal_tea'&&i.stack);
  assert.deepEqual(eatFood('meal_tea',tea.uid),{hp:0,mana:0});
  assert.equal(tea.stack.length,9);
  r.hp=20;r.mana=28;
  assert.deepEqual(eatFood('meal_tea',tea.uid),{hp:6,mana:1});
  assert.equal(tea.stack.length,8);
  assert.equal(r.searchRetries,2);
  const floor={id:'ty_tea',count:1,rollKey:''};
  r.board[r.cur].loot.push(floor);
  r.mana=7;
  assert.deepEqual(eatFood('ty_tea',floor),{hp:0,mana:7});
  assert.equal(eatFood('ty_tea',floor),undefined);
  assert.equal(r.mana,14);

  const upgraded=qualityId(weapon,5);
  for(const id of ['ty_pearl','ty_star',qualityId('ty_star',4),'ty_local_lotus',upgraded])assert.ok(placeInBag(id));
  const haul=carriedHaul();
  assert.equal(haul.food.length,10);
  assert.deepEqual(r.broughtIds,[weapon]);
  assert.equal(haul.gear.length,2);
  assert.deepEqual(haul.stock,{1:1,3:2,4:1});
  assert.equal(haul.materials,8+11+5);
  assert.equal(collectionGains(haul.gear.map(i=>ITEM_MAP[i.defId]))[0].slots[0].beforeQuality,1);
  const beforeReturn=balances();
  settleInventory(true,haul);
  assert.deepEqual(balances(),beforeReturn);
  assert.equal(s.stash.length,1);
  assert.equal(s.vault.filter(i=>i.defId==='meal_tea').length,10);
  assert.equal(storeCarry('materials').count,4);
  assert.equal(storeCarry('materials'),undefined);
  assert.deepEqual(balances(),[24,3,4,5,2]);
  assert.equal(s.stash.filter(i=>i.defId==='meal_tea').length,1);
  G.run=createEmptyRun();
  assert.equal(packFood('meal_tea',4),'');
  launchInventory(instantiateBoard(0));
  settleInventory(false);
  assert.equal(s.stash.filter(i=>i.defId==='meal_tea').length,7);
  assert.deepEqual(s.vault,[]);
  assert.deepEqual(s.worn,[]);
  const pending=[];
  watchSaveStatus(value=>pending.push(value));
  const store=localStorage.setItem;
  localStorage.setItem=()=>{throw new Error('storage quota');};
  assert.equal(saveGame(),false);
  localStorage.setItem=store;
  assert.ok(saveGame());
  assert.deepEqual(pending,[false,true,false]);
  const saved=JSON.parse(storage.get('mistfall-save-v1'));
  assert.deepEqual(saved.stock,s.stock);
  assert.equal(saved.stash.filter(i=>i.defId==='meal_tea').length,7);
  console.log('修行、免费首槽、逐阶扣料、战斗加成、关主产出、备餐、手动结算、战败与存档重试通过');
}finally{await vite.close();}
