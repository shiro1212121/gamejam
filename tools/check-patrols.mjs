/** 随机地图回归。独立从成品棋盘遍历，不调用布怪评分函数。 */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {G,config,state,board,loot,story,storyGoal,map,stream,fresh,slots,load,validate,gradeTarget,chestRoll} from './region-engine.mjs';
const n=Number(process.argv[2]||160),dir=process.argv[3];
assert(Number.isSafeInteger(n)&&n>0);
const battle=t=>['gate','enemy','ghost'].includes(t.kind);
const origins=['a0','b0','c0'];
const gates=['a19','b21','c22'];
const route=[
  'a0 a1 a2 a3 a4 a14 a15 a16',
  'b0 b1 b2 b3 b4 b5 b6 b7',
  'c0 c1 c2 c3 c14 c13 c16 c17 c18',
].map(s=>s.split(' '));
// 九条从入口到渡口的单向路线，不计入口，不进关主格。不要求每条都打满同一个场数。
const walks=[
  map.mainStory.paths.errand.join(' '),
  'a0 a1 a2 a3 a4 a14 a15 a16 a18',
  'a0 a1 a2 a3 a4 a5 a6 a17 a18',
  'b0 b1 b2 b3 b4 b5 b6 b7 b8',
  'b0 b1 b2 b3 b11 b12 b13 b14 b9 b15 b23',
  'b0 b1 b2 b3 b11 b17 b18 b19',
  'c0 c1 c2 c3 c4 c5 c6 c7 c8 c9',
  'c0 c1 c2 c3 c14 c13 c16 c17 c18 c19 c20',
  'c0 c1 c2 c3 c14 c13 c12',
].map(path=>({path,steps:path.split(' ').length-1,battles:0,min:Infinity,max:0,emptyMax:0}));
function countWalks(at){
  for(const row of walks){
    const [origin,...path]=row.path.split(' ').map(id=>at[id]);
    assert.equal(path.at(-1).kind,'extract');
    let previous=origin,fights=0,gap=0;
    for(const t of path){
      assert(previous.links.includes(t.id)&&!board.doorForLink(previous.id,t.id));
      previous=t;
      if(battle(t)){fights++;gap=0;}else gap++;
      row.emptyMax=Math.max(row.emptyMax,gap);
    }
    row.battles+=fights;
    row.min=Math.min(row.min,fights);row.max=Math.max(row.max,fights);
    assert(row.emptyMax<=4);
  }
}
const getLock=ring=>state.mapLocks.find(lock=>lock.host.ring===ring);
const rows=origins.map((_,i)=>({area:config.RINGS[i].name,boards:n,cells:0,battles:0,min:Infinity,max:0,
  emptyMax:0,boxes:0,ready:0,eliteSites:{},normalSites:new Set(),events:0}));
const visited=new Set();
let streak=0,chain=0;
function noFive(r){
  // 允许所有门及跨区连接，任何单向选路都是这里检查的子集。
  const seen=new Set();
  for(const t of r.board){
    if(battle(t)||seen.has(t.id))continue;
    const group=[t];seen.add(t.id);
    for(const cell of group)for(const id of cell.links){
      if(!seen.has(id)&&!battle(r.board[id])){seen.add(id);group.push(r.board[id]);}
    }
    assert(group.length<=4,'连续空地 '+group.map(a=>a.defId).join(' '));
    for(const x of group)rows[x.ring].emptyMax=Math.max(rows[x.ring].emptyMax,group.length);
  }
}
function findSupply(t,style,grades){
  const lists=[...(t.rewardRolls||[]).filter(r=>r.chance===100).map(r=>loot.poolEntries(r.poolId,style)),
    ...(t.chest?.draws||[]).map(d=>loot.chestEntries(d.poolId,t.ring,style))];
  for(const list of lists){
    const defs=list.map(e=>config.ITEM_MAP[e.itemId]);
    const slot=defs[0]?.slot;
    if(!slot||!slots.includes(slot)||!defs.every(d=>d.slot===slot&&d.styleId===style))continue;
    grades[slot]=Math.max(grades[slot]||0,Math.min(...defs.map(d=>d.grade)));
  }
}
function verifyRoute(at,ring,guard){
  const lock=getLock(ring),cells=route[ring].slice(0,route[ring].indexOf(guard.defId)+1).map(id=>at[id]);
  assert.equal(cells.at(-1),guard);
  for(const [i,t] of cells.entries()){
    assert.notEqual(t.defId,lock.destination.id);
    if(i)assert(cells[i-1].links.includes(t.id)&&!board.doorForLink(cells[i-1].id,t.id));
  }
  assert(cells.length-1>=[6,5,6][ring]);
  for(const {id:style} of config.STYLES){
    const grades={};
    for(const t of cells.slice(0,-1))findSupply(t,style,grades);
    assert(slots.every((k,i)=>grades[k]>=+gradeTarget(ring)[i]),JSON.stringify({guard:guard.defId,style,grades}));
    findSupply(guard,style,grades);
    assert(slots.every((k,i)=>grades[k]>=+gradeTarget(ring,true)[i]));
  }
  // 只数首遇前可以打开的箱子，不计精英、锁仓和关主。
  const supplies=cells.slice(0,-1).flatMap(t=>t.chest?.draws||[]).reduce((count,d)=>{
    const choices=loot.chestEntries(d.poolId,ring,'');
    const floor=choices.length?Math.min(...choices.map(e=>{
      const item=config.ITEM_MAP[e.itemId];
      return item.refine&&item.grade===ring+1?e.count:0;
    })):0;
    return count+floor;
  },0);
  assert(supplies>=2,'缺少战前材料 '+guard.defId);
  rows[ring].minStock=Math.min(rows[ring].minStock??Infinity,supplies);
  rows[ring].ready++;
  if(ring===2){
    // 制服守卫、取钥匙并开门后才存在这份可定向开出四阶武衣的箱子。
    const yard=at.c15;
    assert.equal(guard.refId,'ty_guard_roll');
    assert(yard.chest.draws.every(d=>d.key.startsWith('c15#')));
    const items=loot.openTileChest({...yard,chest:structuredClone(yard.chest)},new chestRoll.ChestRoll(yard.chest.tier));
    assert.deepEqual(items.map(x=>config.ITEM_MAP[x.id].slot),['weapon','armor']);
    assert(items.every(x=>config.ITEM_MAP[x.id].grade===4));
    assert(items.filter(x=>config.ITEM_MAP[x.id].lootLevel===5).length<=1);
  }
}
const original=Math.random;
try{
  for(let i=0;i<n;i++){
    G.save=structuredClone(fresh);
    Math.random=i<2?()=>i===0?0:.99999:stream(423451+i*7613);
    G.save.unlockedRing=2;
    if(i%2)G.save.story.done.push('soy');
    const r=board.instantiateBoard(i%3);
    story.storySignal('start');
    const at=Object.fromEntries(r.board.map(t=>[t.defId,t]));
    assert.equal(board.curTile().defId,origins[i%3]);
    noFive(r);
    countWalks(at);
    for(const pair of [['b0','a20'],['c0','b22']]){
      const [start,end]=pair.map(id=>at[id]);
      assert(start.links.includes(end.id)&&!board.linkBlocked(start.id,end.id)&&end.kind==='extract');
    }
    assert.equal(r.board.filter(t=>t.kind==='event').length,11);
    const soy=map.mainStory.paths.errand.map(id=>battle(at[id])?'X':'.').join('');
    if(soy.includes('XXX'))streak++;
    chain=Math.max(chain,...soy.split('.').map(x=>x.length));
    for(const ring of [0,1,2]){
      const stat=rows[ring],local=r.board.filter(t=>t.ring===ring);
      const fights=local.filter(battle),lock=getLock(ring);
      const elites=fights.filter(t=>config.ENEMY_MAP[t.refId]?.elite);
      assert.equal(elites.length,1);
      const guard=elites[0];
      assert.equal(state.keyGuard(lock.id),guard);
      assert.equal(guard.patrolSource,lock.guard.id);
      stat.eliteSites[guard.defId]=(stat.eliteSites[guard.defId]||0)+1;
      assert.equal(fights.find(t=>t.kind==='gate').defId,gates[ring]);
      assert(fights.length*3>=local.length);
      stat.cells=local.length;stat.battles+=fights.length;
      stat.min=Math.min(stat.min,fights.length);stat.max=Math.max(stat.max,fights.length);
      stat.boxes+=local.filter(t=>t.chest).length;
      stat.events+=local.filter(t=>t.kind==='event').length;
      verifyRoute(at,ring,guard);
      G.save.story.done=['soy','seal','ledger','lion','bridge','lid','deliver','crane'].slice(0,[2,5,8][ring]);
      assert.equal(story.keyClue()?.guard,guard);
      if(ring!==2)assert(storyGoal.directions(story.activeTask()).includes(guard.label));
      const door=r.doors.find(d=>d.key===lock.door);
      assert(!door.opened&&!state.hasDoorCost(door.cost));
      const held=local.filter(t=>t.rewardRolls?.some(d=>loot.poolEntries(d.poolId).some(x=>x.itemId===lock.id)));
      assert.deepEqual(held,[guard]);
      for(const t of fights){
        if(t.kind==='enemy'&&t!==guard)stat.normalSites.add(t.defId);
        assert(t.chest,t.defId+' 没有战后箱');
        assert.equal(board.searchTarget(t),undefined);
        const roll=new chestRoll.ChestRoll(t.chest.tier);
        assert.deepEqual(loot.openTileChest(t,roll),[]);
        assert.equal(t.chest.opened,false);
        const bypass={...t,cleared:true,bypassed:true};
        assert(!loot.unopened(bypass));
        const won={...t,cleared:true,chest:structuredClone(t.chest)};
        assert.equal(board.searchTarget(won),'loot');
        assert(loot.openTileChest(won,roll).length>0);
        assert.deepEqual(loot.openTileChest(won,roll),[]);
        assert.equal(board.searchTarget(won),board.pendingDiscoverDoor(t.id)?'door':undefined);
        visited.add(t.kind);
      }
      r.cur=guard.id;guard.cleared=true;guard.bypassed=true;
      assert(!state.receiveKey(lock.id));
      assert(story.bypassWarning().includes(config.ITEM_MAP[lock.id].name));
      guard.bypassed=false;
      if(guard.defId!==lock.guard.id){
        r.cur=at[lock.guard.id].id;
        assert(!state.receiveKey(lock.id));
        r.cur=guard.id;
      }
      assert.equal(loot.victoryDrops([],guard.rewardRolls).filter(id=>id===lock.id).length,1);
      assert(state.receiveKey(lock.id)&&!state.receiveKey(lock.id));
      assert(state.hasDoorCost(door.cost));
      assert(!loot.victoryDrops([],guard.rewardRolls).includes(lock.id));
      assert(loot.unopened(guard));
    }
    // 无需解锁或击杀，所有原撤离点和跨区折返点仍在。
    for(const t of map.tiles.filter(t=>t.kind==='extract'))assert.equal(at[t.id].kind,'extract');
  }
  assert.equal(visited.size,3);
  for(const [ring,row] of rows.entries()){
    assert(row.normalSites.size>=5);
    assert.deepEqual(Object.keys(row.eliteSites).sort(),getLock(ring).guard.patrolRoutes[0].slice().sort());
    row.normalSites=row.normalSites.size;
    row.averageSpacing=+(n*row.cells/row.battles).toFixed(3);
    row.fightsPerBoard=+(row.battles/n).toFixed(3);
    row.chestsPerBoard=+(row.boxes/n).toFixed(3);
    console.log(row.area,row.averageSpacing+'格/战',row.min+'~'+row.max+'战','最长空路',row.emptyMax,'战前配齐',row.ready,row.eliteSites);
  }
  for(const walk of walks){
    walk.averageSpacing=+(n*walk.steps/walk.battles).toFixed(3);
    walk.fightsPerWalk=+(walk.battles/n).toFixed(3);
    assert(walk.averageSpacing<=3);
  }
  const output={rows,walks,soy:{threeInARow:streak,longest:chain}};
  if(dir){mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'patrols.json'),JSON.stringify(output,null,2)+'\n');}
  const errors=c=>validate.validateConfig(c).filter(x=>x.level==='error');
  assert.deepEqual(errors(load.CONFIG),[]);
  for(const change of [
    m=>m.tiles.find(t=>t.id==='a14').patrolRoutes=[['a12']],
    m=>m.tiles.find(t=>t.id==='b4').patrolRoutes=[['a15']],
    m=>m.tiles.find(t=>t.id==='c16').patrolRoutes.push(['c19']),
    m=>m.encounterSpacing.reserves[0].source='a14',
    m=>m.encounterSpacing.maxEmpty=0,
  ]){
    const c=structuredClone(load.CONFIG);change(c.maps.find(m=>m.id===map.id));assert(errors(c).length);
  }
  console.log('跨区、暗门、钥匙、绕行、胜后搜集、战前掉落与编辑器校验通过',output.soy);
}finally{Math.random=original;}
