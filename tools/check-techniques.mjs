/** 器灵、怪物招式与开灶回归。只操作内存中的独立进度，不读写已有试玩存档。 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const files=new Map();
globalThis.localStorage={getItem:key=>files.get(key)??null,setItem:(k,v)=>files.set(k,v)};
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const random=Math.random;
try {
  const {G,makeItem,bagCells,placeInBag,bagUsedCells,createEmptyRun,migrateTraining,
    activeSpirits,homeUnlocked,techniqueSlots,saveGame}=await load('state');
  const {SAVE_KEY}=await load('data/keys');
  const {BASE,DUEL,ENEMIES,ENEMY_MAP,TECHNIQUES,STYLE_MAP,activeMap}=await load('config');
  const {defaultConfig,parseConfig,isDraftDirty}=await load('data/load');
  const {validateConfig}=await load('data/validate');
  const {sideTasks}=await load('storyGoal');
  const {storeCarry,settleInventory}=await load('haul');
  const {instantiateBoard}=await load('board');
  const {payUpgrade,cookingThreshold,remainingStockNeed}=await load('progression');
  const {enemyPractice}=await load('discovery');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn,previewCombatRoll}=await load('combat');
  const {enemyPips}=await load('schools');
  const base=structuredClone(G.save);
  const reset=()=>{G.run=createEmptyRun();G.save=structuredClone(base);return G.save;};
  const stored=()=>JSON.parse(files.get(SAVE_KEY));
  const {qualityId}=await load('data/chestRules');
  const {canOffer,spiritDie,offerPlan}=await load('spirits');
  const face=(die,index)=>({die,index,diceName:die.name,face:die.faces[index]});

  const s=reset();
  assert.equal(remainingStockNeed(1),7);
  s.stock={1:8};
  assert.equal(payUpgrade('cooking'),false);
  assert.equal(sideTasks().includes('art'),false);
  s.story.done.push('soy');
  s.stock[1]--;
  assert.equal(payUpgrade('health'),true);
  assert.deepEqual(cookingThreshold(),{held:6,reserve:6,surplus:1,short:1});
  s.vault=[makeItem('ty_local_lotus')];
  assert.equal(payUpgrade('cooking'),false);
  assert.equal(storeCarry('materials').stock[1],1);
  assert.equal(payUpgrade('cooking'),true);
  assert.equal(s.stock[1],7);
  assert.equal(s.materials,12-8+5);
  assert.equal(homeUnlocked('build'),false);
  assert.equal(payUpgrade('technique'),false);
  assert.equal(techniqueSlots(),0);
  console.log('交酱油、修行预留、手动入仓、免费开灶、隐藏器灵通过');

  const map=activeMap();
  const carriers=ENEMIES.filter(e=>e.techniqueId);
  assert.equal(carriers.length,14);
  assert.deepEqual(new Set(carriers.map(e=>e.techniqueId)),new Set(TECHNIQUES.map(t=>t.id)));
  const setup=def=>{
    const r=instantiateBoard(def.ring);
    const t=r.board[r.cur];
    Object.assign(t,{kind:def.boss?'gate':'enemy',ring:def.ring,refId:def.id,cleared:false,bypassed:false});
    return startCombat(t);
  };
  const win=state=>{
    state.pending.hero=Array.from({length:40},()=>({die:state.dice[0],face:{icon:'crit'}}));
    rollTurn(state);
    assert.ok(state.over&&state.victory);
    return state;
  };
  for(const def of carriers){
    reset();
    assert.ok(map.tiles.some(t=>t.ring===def.ring&&(t.refId===def.id||t.enemyVariants?.includes(def.id))),def.name);
    assert.equal(def.techniqueChance,def.boss?75:def.elite?65:45);
    const c=setup(def),tile=G.run.board[G.run.cur];
    assert.equal(c.enemyTechnique.id,def.techniqueId);
    assert.ok(!enemyPractice({...tile,ring:0})&&!enemyPractice({...tile,kind:'ghost'}));
    // 只从该怪自己的普通骰池选实面，验证全部八个条件可达。
    const foe=c.enemyDice.map(d=>face(d,def.techniqueId==='art_crit'?Math.max(0,d.faces.findIndex(x=>x.icon==='crit')):0));
    c.pending={hero:[{die:c.dice[0],face:{icon:null}}],foe,rerolls:0,changed:[]};
    const stats=previewCombatRoll(c);
    const raw=foe.map(d=>enemyPips(d));
    const plus={art_counter:[0,1],art_ward:[0,2],art_combo:[0,1],art_crit:[1,0],
      art_avatar:[1,0],art_fortune:[0,2],art_poison:[0,1],art_seal:[3,0]}[def.techniqueId];
    assert.equal(stats.enemyTechnique?.name,c.enemyTechnique.name,def.id);
    const pressure=def.id==='ty_foe_c22'?DUEL.enemyRules.tiger.base:0;
    assert.equal(stats.incoming,raw.reduce((n,x)=>n+x.damage,0)+plus[0]+pressure);
    assert.equal(stats.enemyShield,raw.reduce((n,x)=>n+x.guard,0)+plus[1]);
    assert.deepEqual(previewCombatRoll(c),stats);
    const report=rollTurn(c);
    assert.equal(report.strike.guard,stats.enemyShield);
    assert.equal(report.counter.raw,stats.incoming);
    assert.deepEqual(report.enemyTechnique,stats.enemyTechnique);
    assert.ok(!c.over);
    prepareCombatRoll(c);win(c);
    assert.deepEqual(G.save.unlockedTechniques,[]);
    assert.equal(techniqueSlots(),0);
  }
  console.log('14 名携带者、8 门敌方招式、预览结算与胜利不再领悟通过');

  reset();
  const gate=ENEMY_MAP.ty_foe_b2;
  const sealed=setup(gate);
  sealed.targets=[0];
  const die=sealed.enemyDice.find(d=>d.id==='ty_art_cloud_shell');
  sealed.pending={hero:[{die:sealed.dice[0],face:{icon:'seal'}}],foe:[face(die,0)],rerolls:0,changed:[]};
  assert.equal(previewCombatRoll(sealed).enemyShield,0);
  assert.equal(sealed.pending.foe[0].sealed,undefined);
  assert.equal(rollTurn(sealed).enemyTechnique,undefined);
  assert.ok(sealed.report.foe[0].sealed);
  for(const id of ['ty_guard_roll','ty_foe_c22']){
    const c=setup(ENEMY_MAP[id]);
    c.pending=undefined;c.enemyRerollsLeft=1;
    Math.random=()=>.999;
    prepareCombatRoll(c);
    assert.equal(c.pending.foeRerolled,true);
    assert.equal(c.enemyRerollsLeft,0);
    const before=previewCombatRoll(c);
    assert.match(before.enemyTechnique.detail,/重投/);
    if(id==='ty_foe_c22')assert.match(before.enemyTechnique.detail,/护盾 \+2/);
    assert.ok(rerollCombat(c,[0]));
    assert.deepEqual(previewCombatRoll(c).foe,before.foe);
    assert.equal(rollTurn(c).strike.guard,before.enemyShield);
    prepareCombatRoll(c);
    assert.equal(c.pending.foeRerolled,false);
    Math.random=random;
  }
  console.log('封印关键骰、重投空骰、重投加盾、玩家重投不影响敌骰通过');

  const progress=reset();
  const source='ty_combo_weapon3',gold=qualityId(source,5);
  instantiateBoard(0);
  assert.ok(!progress.spiritSeen);
  assert.ok(placeInBag(qualityId(source,3)));
  assert.ok(!progress.spiritSeen);
  assert.ok(placeInBag(gold));
  assert.equal(stored().spiritSeen,true);
  settleInventory(false);
  assert.ok(!progress.vault.some(x=>x.defId===gold));
  assert.equal(techniqueSlots(),0);
  assert.equal(payUpgrade('technique'),true);
  assert.equal(techniqueSlots(),1);
  assert.ok(homeUnlocked('build'));
  assert.ok(sideTasks().includes('art'));
  assert.ok(!canOffer(undefined));
  assert.equal(spiritDie('unknown'),undefined);
  for(const key of ['worn','vault','stash']){
    const it=makeItem(gold),extra=makeItem(gold);
    progress[key]=[it,extra];
    const original=structuredClone(progress);
    assert.equal(offerPlan(progress,it.uid,'ty_combo_weapon1'),undefined);
    const next=offerPlan(progress,it.uid,source);
    assert.deepEqual(progress,original);
    assert.deepEqual(next[key],[extra]);
    assert.deepEqual(next.unlockedTechniques,[source]);
    assert.equal(offerPlan(next,extra.uid,source),undefined);
    assert.equal(offerPlan(next,it.uid,source),undefined);
    progress[key]=[];
  }
  const stock=makeItem(gold);
  progress.stash=[stock];
  G.save=offerPlan(progress,stock.uid,source);
  G.save.techniques=[source];
  assert.ok(saveGame());
  assert.deepEqual(stored().unlockedTechniques,[source]);
  assert.deepEqual(instantiateBoard(1).techniques,[source]);
  assert.deepEqual(activeSpirits().map(x=>x.spirit),[source]);
  assert.equal(startCombat({kind:'enemy',ring:1,refId:gate.id}).dice.length,3);
  settleInventory(false);
  assert.deepEqual(G.save.unlockedTechniques,[source]);
  assert.deepEqual(G.save.techniques,[source]);
  const legacy={...base,version:17,stock:{1:2},upgrades:{...base.upgrades,cooking:1,technique:2},techniques:['art_crit']};
  delete legacy.unlockedTechniques;
  const next=migrateTraining(legacy);
  assert.deepEqual(next.unlockedTechniques,[]);
  assert.deepEqual(next.techniques,[]);
  assert.deepEqual([next.version,next.materials,next.stock[1],next.upgrades.cooking,techniqueSlots(next)],[19,24,3,1,2]);
  assert.deepEqual(migrateTraining(next),next);
  const v18=migrateTraining({...legacy,version:18,unlockedTechniques:['art_crit','art_ward']});
  assert.equal(techniqueSlots(v18),2);
  assert.equal(v18.materials,legacy.materials);
  assert.deepEqual([v18.unlockedTechniques,v18.techniques],[[],[]]);
  assert.ok(v18.spiritSeen);
  assert.equal(migrateTraining({...legacy,techniques:[]}).upgrades.technique,2);
  console.log('金装首次标记、三处献祭、同款防重、槽位保留、战败器灵保留通过');
  const old=defaultConfig();
  delete old.balance.techniqueStartRing;
  delete old.balance.cookingSurplus;
  const price=old.balance.upgradeDefs.find(x=>x.key==='technique');
  price.costs=[12,18,30];price.needs[0]=[{grade:1,count:1}];
  for(const d of old.enemies){
    delete d.techniqueId;delete d.techniqueChance;
    d.diceIds=d.diceIds.map(k=>k.replace(/^ty_art_[a-z]+_/,'ty_enemy_'));
  }
  old.diceDefs=old.diceDefs.filter(d=>!d.id.startsWith('ty_art_'));
  old.enemies.find(d=>d.id==='ty_foe_a19').hp=13;
  old.enemies.find(d=>d.id==='ty_foe_b21').hp=23;
  const tiger=old.enemies.find(d=>d.id==='ty_foe_c22');
  tiger.hp=36;
  assert.equal(isDraftDirty(parseConfig(JSON.stringify(old))),false,'旧版默认配置升级后不应提示有未导出的改动');
  tiger.hp=53;
  price.costs=[12,21,39];
  const custom=old.enemies.find(d=>d.id==='ty_foe_c6');
  custom.diceIds=['ty_enemy_shell'];
  const fixed=parseConfig(JSON.stringify(old));
  assert.deepEqual(fixed.balance.upgradeDefs.find(u=>u.key==='technique').costs,[0,21,39]);
  assert.deepEqual(fixed.enemies.filter(d=>d.boss&&d.id.startsWith('ty_foe_')).map(d=>d.hp),[17,32,53]);
  assert.equal(fixed.balance.cookingSurplus,BASE.cookingSurplus);
  assert.equal(fixed.enemies.filter(d=>d.techniqueId).length,13);
  assert.deepEqual(fixed.enemies.find(d=>d.id===custom.id).diceIds,custom.diceIds);
  const changed=fixed.enemies.find(d=>d.techniqueId);
  delete changed.techniqueId;delete changed.techniqueChance;
  assert.deepEqual(parseConfig(JSON.stringify(fixed)),fixed);
  for(const corrupt of [c=>c.balance.cookingSurplus=0,c=>c.balance.techniqueStartRing=-1,
    c=>c.balance.upgradeDefs.find(u=>u.key==='technique').costs[0]=1,
    c=>c.enemies.find(e=>e.techniqueId).techniqueChance=101,c=>c.enemies.find(e=>e.techniqueId).techniqueId='missing']){
    const test=defaultConfig();corrupt(test);
    assert.ok(validateConfig(test).some(x=>x.level==='error'));
  }
  console.log('旧存档迁移、扩槽保留、旧草稿升级、自定义骰池保护与非法配置校验通过');
}finally{
  Math.random=random;
  await server.close();
}
