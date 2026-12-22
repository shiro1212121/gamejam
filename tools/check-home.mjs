/** 独立内存档，覆盖家园改版的跨趟物品归属、解锁和手动结算。 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const files=new Map();
globalThis.localStorage={getItem:key=>files.get(key)??null,setItem:(key,value)=>files.set(key,value)};
const vite=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>vite.ssrLoadModule('/src/'+name+'.ts');
try {
  const {G,makeItem,saveGame,bagCells,equipFromBag,placeInBag,unequipSlot,consumeDoorCost,
    homeUnlocked,migrateTraining,dropFromBag}=await load('state');
  const {changeHomeGear,launchInventory,departurePlan}=await load('equipment');
  const {settleInventory,storeCarry}=await load('haul');
  const {instantiateBoard}=await load('board');
  const {payUpgrade}=await load('progression');
  const {cookFood,packFood,eatFood}=await load('food');
  const {defaultConfig,parseConfig}=await load('data/load');
  const {qualityId}=await load('data/chestRules');
  const {SAVE_KEY}=await load('data/keys');
  const s=G.save;
  const saved=()=>{assert.ok(saveGame());return JSON.parse(files.get(SAVE_KEY));};
  const items=arr=>arr.map(i=>i.defId).sort();
  const uids=arr=>arr.map(i=>i.uid).sort();
  const start=()=>{const r=instantiateBoard(0);launchInventory(r);return r;};
  const unique=()=>{
    const list=[...s.worn,...s.vault,...s.stash];
    assert.equal(new Set(uids(list)).size,list.length);
    assert.ok(list.every(it=>!it.stack));
  };

  // 旧草稿只补小灶，既有升级和手填报价不变。旧背包也不根据部位自动穿上。
  const old=defaultConfig();
  old.balance.upgradeDefs=old.balance.upgradeDefs.filter(u=>u.key!=='cooking');
  old.balance.upgradeDefs.find(u=>u.key==='bag').costs[0]=19;
  const paths=parseConfig(JSON.stringify(old)).balance.upgradeDefs;
  assert.equal(paths.filter(u=>u.key==='cooking').length,1);
  assert.deepEqual(paths.filter(u=>u.key!=='cooking'),old.balance.upgradeDefs);
  const oldSave={...s,version:16,upgrades:{...s.upgrades,technique:1},vault:[makeItem('ty_ward_weapon1')]};
  delete oldSave.worn;delete oldSave.upgrades.cooking;
  const migrated=migrateTraining(oldSave);
  assert.deepEqual([migrated.version,migrated.upgrades.cooking,migrated.upgrades.technique],[18,0,0]);
  assert.deepEqual(migrated.unlockedTechniques,[]);
  assert.equal(migrated.materials,oldSave.materials+12);
  assert.equal(migrated.stock[1],1);
  assert.deepEqual(migrated.vault,oldSave.vault);
  assert.deepEqual(migrated.worn,[]);
  assert.ok(!homeUnlocked('meals')&&!homeUnlocked('build'));
  assert.ok(packFood('meal_peach',0));
  assert.equal(payUpgrade('cooking'),false);
  s.story.done.push('soy');
  assert.ok(!homeUnlocked('meals'));
  s.stock={1:7};
  assert.equal(payUpgrade('cooking'),false);
  s.stock[1]++;
  assert.ok(payUpgrade('cooking'));
  assert.equal(s.stock[1],8);
  assert.ok(homeUnlocked('meals')&&!homeUnlocked('build'));
  s.stock={1:1};s.materials=0;
  assert.equal(payUpgrade('technique'),false);
  s.unlockedTechniques=['art_ward'];s.upgrades.technique=1;
  assert.ok(homeUnlocked('build'));

  // 在家能从两侧穿上装备，替换件回行囊。小背包无法容纳时原样保留。
  const gear=['ty_ward_weapon1','ty_ward_armor1','ty_ward_shoes1','ty_ward_trinket1','ty_story_net'].map(makeItem);
  const [mirror,armor,shoes,charm,pack]=gear;
  const spare=makeItem('ty_combo_weapon1');
  s.worn=[];s.stash=[mirror,pack,spare];s.vault=[armor,shoes,charm];
  for(const it of gear)assert.equal(changeHomeGear(it.uid,'wear'),'');
  assert.equal(changeHomeGear(spare.uid,'wear'),'');
  assert.deepEqual(s.vault,[mirror]);assert.deepEqual(s.stash,[]);
  assert.equal(changeHomeGear(mirror.uid,'wear'),'');
  assert.equal(storeCarry('all').goods,1);assert.deepEqual(s.stash,[spare]);
  assert.equal(bagCells(),30);
  const pearls=Array.from({length:12},()=>makeItem('ty_pearl'));
  s.vault.push(...pearls);
  for(const action of ['remove','store']){
    const before=structuredClone(s);
    assert.match(changeHomeGear(pack.uid,action),/放不下/);
    assert.deepEqual(s,before);
  }
  assert.equal(storeCarry('materials').stock[4],12);
  assert.equal(s.materials,0);
  assert.equal(changeHomeGear(pack.uid,'remove'),'');
  assert.equal(bagCells(),9);assert.deepEqual(s.vault,[pack]);
  assert.equal(changeHomeGear(pack.uid,'wear'),'');
  unique();

  // 同一趟反复穿漏勺只加一次。中断不带出新物，不退还消耗。正常撤离保持最终穿戴。
  const star='ty_star',rare=qualityId(star,4),meal='meal_peach';
  const gift=makeItem('ty_combo_weapon1');
  s.vault=[gift,...[star,rare,meal,meal].map(makeItem)];
  const r=start();
  assert.equal(r.searchRetries,1);
  assert.equal(bagCells(),30);assert.equal(r.equipped.weapon.uid,mirror.uid);
  assert.ok(unequipSlot('backpack').ok);assert.ok(equipFromBag(pack.uid,'backpack').ok);
  assert.equal(r.searchRetries,1);
  assert.equal(storeCarry('all'),undefined);assert.ok(changeHomeGear(spare.uid,'wear'));
  assert.ok(equipFromBag(gift.uid,'weapon').ok);
  consumeDoorCost([{id:star,count:1}]);
  r.hp-=4;
  assert.equal(eatFood(meal,r.bag.find(i=>i.defId===meal).uid).hp,4);
  assert.ok(placeInBag('ty_pearl'));
  const interrupted=saved();
  assert.deepEqual(uids(interrupted.worn),uids(gear));
  assert.deepEqual(items(interrupted.vault),[gift.defId,rare,meal].sort());
  assert.ok(placeInBag(star));
  const before=structuredClone(s.stock);
  assert.ok(settleInventory(true));assert.equal(settleInventory(true),undefined);
  assert.equal(s.materials,0);assert.deepEqual(s.stock,before);
  assert.deepEqual(s.stash,[spare]);assert.ok(s.worn.some(i=>i.uid===gift.uid));
  assert.deepEqual(items(s.vault),[mirror.defId,star,rare,'ty_pearl',meal].sort());
  assert.equal(r.bag.length,0);assert.ok(Object.values(r.equipped).every(v=>!v));
  assert.deepEqual(saved().worn,s.worn);unique();

  const head=departurePlan().groups.find(g=>g.item.defId===rare);
  assert.equal(storeCarry('stack',head.item.uid,3),undefined);
  assert.equal(storeCarry('stack',head.uids[1]),undefined);
  assert.equal(storeCarry('stack',head.uids[1],1).materials,8);
  assert.equal(storeCarry('stack',head.uids[1],1),undefined);
  assert.equal(storeCarry('materials').materials,11);
  assert.deepEqual([s.materials,s.stock[3],s.stock[4]],[19,2,13]);
  assert.deepEqual(items(s.vault),[meal,mirror.defId].sort());
  unique();

  // 第二趟倒下，旧穿戴和行囊同时丢失，仓库、已结算收益和钥匙库不变。
  s.keyring={test:['bell']};
  const next=start();
  assert.equal(next.equipped.weapon.uid,gift.uid);assert.equal(next.searchRetries,1);
  assert.ok(placeInBag('ty_star'));assert.ok(unequipSlot('armor').ok);
  assert.ok(settleInventory(false));
  const dead=saved();assert.deepEqual(dead.stash,[spare]);
  assert.deepEqual(dead.vault,[]);assert.deepEqual(dead.worn,[]);
  assert.deepEqual(dead.keyring,s.keyring);assert.equal(dead.materials,19);
  assert.equal(dead.stock[3],2);assert.equal(bagCells(),9);
  unique();

  // 容量之外的物品未带入，不会跟着丢失。满包制作不扣费，也不把物品塞进仓库。
  s.vault=pearls.slice(0,11);
  const left=departurePlan().left;
  assert.equal(left.length,2);
  const full=structuredClone(s);
  assert.match(cookFood(meal,1),/放不下/);assert.deepEqual(s,full);
  start();settleInventory(false);
  assert.deepEqual(uids(s.vault),uids(left));assert.deepEqual(s.stash,[spare]);
  s.vault=[mirror,shoes].map(({uid,defId})=>({uid,defId}));start();
  assert.ok(dropFromBag(shoes.uid));settleInventory(true);
  assert.deepEqual(s.vault,[{uid:mirror.uid,defId:mirror.defId}]);assert.deepEqual(s.stash,[spare]);unique();
  console.log('家园解锁、五栏穿戴、换包、手动结算、中断、撤离、次趟死亡与超容保护通过');
} finally {
  await vite.close();
}
