/** 用真实物品和排包逻辑复现跨品质合堆、拆分、部分拾取与换包。 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>null,setItem:()=>{}}});
const vite=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>vite.ssrLoadModule('/src/'+name+'.ts');

try {
  const {ITEM_MAP,itemSize}=await load('config');
  const {qualityId}=await load('data/chestRules');
  const {groupStacks,stackIds,stackKey,stackCount,stackLimit}=await load('stacks');
  const {departurePlan}=await load('equipment');
  const {G,bagCells,bagCols,bagRows,bagUsedCells,makeItem,createEmptyRun,placeInBag,placeInstanceInBag,
    reposition,dropFromBag,splitBagStack,takeBagUnit,canFitItem,floorPlan,floorKey,compactBag,
    equipFromBag,unequipSlot,hasDoorCost,consumeDoorCost}=await load('state');
  const silk='ty_silk',gold=qualityId(silk,5),tea='ty_tea',fine=qualityId(tea,3),pearl='ty_pearl';
  const repeat=(id,count)=>Array(count).fill(id);
  const reset=()=>{
    G.save.upgrades.bag=0;
    G.run={...createEmptyRun(),active:true,board:[{loot:[],found:[]}]};
    return G.run.board[0];
  };
  const put=(id,n=1)=>{
    for(let i=0;i<n;i++)assert.ok(placeInBag(id),id);
  };
  // 每次验格都按实际长宽逐格展开，验证无越界、无重叠，也无同 UID 的重复物品。
  function verifyBag(ids){
    const bag=G.run.bag,cells=new Set();
    assert.equal(new Set(bag.map(it=>it.uid)).size,bag.length);
    assert.deepEqual(bag.flatMap(stackIds).sort(),ids.slice().sort());
    for(const it of bag){
      assert.ok(stackCount(it)<=stackLimit(it.defId));
      assert.ok(stackIds(it).every(id=>stackKey(id)===stackKey(it.defId)));
      const {w,h}=itemSize(ITEM_MAP[it.defId]);
      assert.ok(it.x>=0&&it.x+w<=bagCols()&&it.y>=0&&it.y+h<=bagRows());
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const cell=(it.y+j)*bagCols()+it.x+i;
        assert.ok(!cells.has(cell));
        cells.add(cell);
      }
    }
    assert.equal(cells.size,bagUsedCells());
  }
  reset();
  for(const id of [silk,gold,tea,fine,'ty_cloud','ty_star','meal_peach','meal_tea','meal_moon','meal_cake']){
    assert.deepEqual(itemSize(ITEM_MAP[id]),{w:1,h:1});
    assert.equal(stackLimit(id),10);
  }
  for(const id of [pearl,qualityId(pearl,6),'ty_story_lid','cloth_pack'])assert.equal(stackLimit(id),1);
  for(let lv=0;lv<=3;lv++){
    G.save.upgrades.bag=lv;
    assert.deepEqual([bagCols(),bagRows()],[3,3+lv]);
    for(const [id,cols,base] of [['储物戒（暂无功能）',4,4],['ty_bag2',5,4],['ty_bag3',5,5],['ty_story_net',5,4],['ty_story_egg',5,4],['cloth_pack',4,3],['mist_pack',4,4]]){
      const pack=makeItem(id),capacity=cols*(base+lv);
      const plan=departurePlan(repeat(pearl,capacity+1).map(makeItem),[pack]);
      assert.deepEqual([plan.cols,plan.rows,plan.packed.length,plan.left.length],[cols,base+lv,capacity,1]);
      G.run.bag=[pack];
      assert.ok(equipFromBag(pack.uid,'backpack').ok);
      assert.equal(bagCells(),capacity);
      assert.ok(unequipSlot('backpack').ok);
      assert.equal(bagCells(),9+lv*3);
      G.run.bag=[];
    }
  }
  reset();
  const cargo=[...repeat(pearl,8),...repeat(tea,7),...repeat(fine,5)].map(makeItem);
  const saved=structuredClone(cargo),plan=departurePlan(cargo);
  assert.deepEqual(cargo,saved);
  assert.deepEqual(plan.packedUids,cargo.slice(0,18).map(it=>it.uid));
  assert.deepEqual(stackIds(plan.left[0]),[fine,fine]);
  G.run.bag=plan.packed;
  verifyBag(cargo.slice(0,18).map(i=>i.defId));
  assert.equal(takeBagUnit(G.run.bag[8].uid,'meal_tea'),false);
  for(const id of [...repeat(fine,3),...repeat(tea,7)]){
    assert.equal(bagUsedCells(),9);
    assert.ok(takeBagUnit(G.run.bag[8].uid,id));
  }
  verifyBag(repeat(pearl,8));
  console.log('行囊扩容、按实物带入、舍利独占与逐份取用通过');

  const tile=reset();
  put(silk,8);put(pearl,8);
  tile.loot.push({id:gold,count:5,rollKey:'chest'});
  const before=structuredClone(G.run.bag);
  const pickup=floorPlan();
  assert.deepEqual(G.run.bag,before);
  assert.deepEqual(pickup.packed.map(i=>i.uid),[floorKey(0,0),floorKey(0,1)]);
  assert.deepEqual(pickup.left.map(i=>i.defId),repeat(gold,3));
  assert.equal(splitBagStack(G.run.bag[0].uid,3),false);
  for(const spot of pickup.packed){
    assert.ok(placeInstanceInBag(makeItem(spot.defId),spot));
    tile.loot[0].count--;
  }
  assert.equal(canFitItem(gold),false);
  assert.equal(tile.loot[0].count,3);
  verifyBag([...repeat(silk,8),gold,gold,...repeat(pearl,8)]);
  const uid=G.run.bag[0].uid;
  assert.equal(dropFromBag(uid,0),null);
  assert.equal(dropFromBag(uid,11),null);
  assert.equal(stackCount(dropFromBag(uid,9)),9);
  assert.deepEqual(stackIds(G.run.bag[0]),[gold]);
  assert.deepEqual(tile.loot.map(i=>[i.id,i.count]),[[gold,3],[silk,8],[gold,1]]);
  assert.equal(floorPlan().packed.length,9);
  console.log('满包 8/10 再拾 5 件仅收 2 件、混品定量放下与地面记录通过');

  reset();
  put(gold,4);put(silk,9);
  const [a,b]=G.run.bag;
  assert.ok(reposition(a.uid,b));
  assert.deepEqual(G.run.bag.map(stackCount),[3,10]);
  assert.equal(reposition(a.uid,b),false);
  assert.equal(splitBagStack(a.uid,3),false);
  assert.ok(splitBagStack(b.uid,4));
  const c=G.run.bag[2];
  assert.deepEqual(stackIds(c),repeat(silk,4));
  assert.ok(reposition(c.uid,a));
  assert.deepEqual(G.run.bag.map(stackCount),[7,6]);
  compactBag();
  assert.deepEqual(G.run.bag.map(stackCount),[10,3]);
  verifyBag([...repeat(gold,4),...repeat(silk,9)]);
  assert.equal(hasDoorCost([{id:silk,count:7},{id:silk,count:7}]),false);
  const cost=[{id:silk,count:11}];
  assert.ok(hasDoorCost(cost));
  consumeDoorCost(cost);
  assert.equal(hasDoorCost(cost),false);
  assert.equal(G.run.bag.flatMap(stackIds).length,2);
  console.log('拖叠溢出留在原格、拆分、整理、材料开门跨堆扣除通过');

  const ground=reset();
  put('meal_cake',8);
  assert.ok(splitBagStack(G.run.bag[0].uid,3));
  put(pearl,4);
  const armor=Object.values(ITEM_MAP).find(d=>d.slot==='armor'&&itemSize(d).w===2&&itemSize(d).h===2);
  ground.loot.push({id:armor.id,count:1,rollKey:''},{id:'meal_cake',count:2,rollKey:''});
  assert.equal(floorPlan().left.length,1);
  assert.equal(compactBag().left.length,0);
  assert.equal(ground.loot[1].count,2);
  verifyBag([...repeat('meal_cake',8),...repeat(pearl,4)]);
  const packed=floorPlan().packed;
  assert.equal(packed.length,3);
  for(const p of packed)assert.ok(placeInstanceInBag(makeItem(p.defId),p));
  verifyBag([...repeat('meal_cake',10),...repeat(pearl,4),armor.id]);
  const feet=reset();
  const pack=placeInBag('cloth_pack');
  assert.ok(equipFromBag(pack.uid,'backpack').ok);
  assert.equal(bagCols(),4);
  put(fine,3);put(tea,6);
  assert.ok(reposition(G.run.bag[0].uid,{x:3,y:0}));
  const dropped=unequipSlot('backpack').dropped;
  assert.deepEqual(dropped.flatMap(stackIds),[...repeat(fine,3),...repeat(tea,6)]);
  assert.deepEqual(feet.loot.map(e=>[e.id,e.count]),[[fine,3],[tea,6]]);
  verifyBag(['cloth_pack']);
  assert.equal(groupStacks(dropped).length,1);
  console.log('整理预留大件格、桃核糕合堆与换小包整堆落地通过');
} finally {
  await vite.close();
}
