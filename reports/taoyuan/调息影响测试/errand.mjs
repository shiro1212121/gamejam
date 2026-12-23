/**
 * 仓库根运行 node reports/taoyuan/调息影响测试/errand.mjs [地图数]
 * 与 first-upgrade.mjs 首趟使用相同的地图、逐格战斗种子。两组均走任务路线，
 * 对照组不捡不穿，换装组开沿路所有箱，每批战利品按发放顺序入包，事后穿上空槽。
 * 不换已有部位，不重投宝箱，不整理或回捡，不吃东西、不计奇遇、不撤退。
 * 末战装备和进场血量只统计活着到达末战的样本。旧免费 4 仅还原战后回血。
 */
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const n=Number(process.argv[2]||8192);
assert.ok(Number.isSafeInteger(n)&&n>0);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const original=Math.random;
function seed(x){
  Math.random=()=>{
    x=x+0x6d2b79f5|0;
    let y=Math.imul(x^x>>>15,1|x);
    y^=y+Math.imul(y^y>>>7,61|y);
    return ((y^y>>>14)>>>0)/4294967296;
  };
}
try{
  const {G,placeInBag,equipFromBag,lockFor,receiveKey,equippedInstances}=await load('state');
  const {activeMap,BASE,ITEM_MAP}=await load('config');
  const {instantiateBoard,entryCost,linkBlocked}=await load('board');
  const {launchInventory}=await load('equipment');
  const {ChestRoll}=await load('chestRoll');
  const {openTileChest,victoryDrops}=await load('loot');
  const {storySignal,finishStory}=await load('story');
  const {recoveryOnClaim}=await load('progression');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn}=await load('combat');
  const map=activeMap(),base=structuredClone(G.save),rows=new Map();
  assert.equal(map.id,'taoyuan');
  assert.equal(base.worn.length+base.stash.length+base.vault.length,0);
  function collect(ids){
    for(const id of ids)if(lockFor(id))receiveKey(id);else placeInBag(id);
    for(const it of [...G.run.bag]){
      const {slot}=ITEM_MAP[it.defId];
      if(slot&&!G.run.equipped[slot])assert.ok(equipFromBag(it.uid,slot).ok);
    }
  }
  function attempt(i,wear,old){
    G.save=structuredClone(base);
    seed(171223+i);
    const r=instantiateBoard(0);
    launchInventory(r);
    assert.equal(r.bag.length+equippedInstances().length+r.techniques.length,0);
    assert.equal(r.hp,20);
    storySignal('start');G.save.runs++;
    const path=map.mainStory.paths.errand.map(id=>r.board.find(t=>t.defId===id));
    const battles=path.filter(t=>['enemy','ghost'].includes(t.kind));
    // 即使每步全空、完全不省灵，沿途全部开箱也不会枯竭。
    const cost=path.slice(1).reduce((a,t)=>a+entryCost(t)*BASE.manaCostMove,0)+
      path.filter(t=>t.chest).length*BASE.manaCostSearch;
    assert.ok(BASE.moveRollBase>=1&&BASE.manaCostCombat===0&&cost<r.maxMana);
    let finalHp=0,weapon=0,armor=0,pieces=0;
    for(const t of path.slice(1)){
      assert.ok(r.board[r.cur].links.includes(t.id)&&!linkBlocked(r.cur,t.id));
      r.prev=r.cur;r.cur=t.id;t.visited=true;
      const x=Math.imul(i+1,19349663)+Math.imul(t.id+1,73856093);
      if(battles.includes(t)){
        if(t===battles.at(-1)){
          finalHp=r.hp;weapon=Number(!!r.equipped.weapon);armor=Number(!!r.equipped.armor);
          pieces=equippedInstances().length;
        }
        seed(x);
        const c=startCombat(t);
        while(!c.over){
          assert.ok(c.turn<=100);
          prepareCombatRoll(c);
          const blanks=c.pending.hero.flatMap((d,k)=>d.face.icon||d.face.extra?[]:[k]);
          if(c.rerollsLeft&&blanks.length)rerollCombat(c,blanks);
          rollTurn(c);
        }
        if(!c.victory)break;
        t.cleared=true;
        if(wear){
          seed(x^0x428dc901);
          collect(victoryDrops(c.rewardIds,t.rewardRolls));
        }
        r.hp+=old?Math.min(4,r.maxHp-r.hp):recoveryOnClaim();
      }
      if(wear&&t.chest){
        seed(x^0x1af76e55);
        const roll=new ChestRoll(t.chest.tier);
        collect(openTileChest(t,roll.quality).flatMap(d=>Array(d.count).fill(d.id)));
      }
      t.cleared=true;
      storySignal('arrive');
    }
    if(r.hp>0){
      assert.equal(r.board[r.cur].kind,'extract');
      finishStory(true);
      assert.ok(G.save.story.done.includes('soy'));
    }
    for(const count of ['全部',battles.length]){
      const key=[wear?'空槽即穿':'全程空手',count,old?'旧免费4':'当前0'].join(',');
      if(!rows.has(key))rows.set(key,{out:0,last:0,pass:0,weapon:0,armor:0,pieces:0,finalHp:0,hp:0});
      const a=rows.get(key);
      a.out++;a.last+=Number(finalHp>0);a.pass+=Number(r.hp>0);
      a.weapon+=weapon;a.armor+=armor;a.pieces+=pieces;a.finalHp+=finalHp;a.hp+=r.hp;
    }
  }
  for(let i=0;i<n;i++)for(const wear of [false,true])for(const old of [false,true])attempt(i,wear,old);
  const avg=(x,y)=>y?(x/y).toFixed(2):'';
  const csv=['拾取策略,路线战斗数,回血,出发数,到末战数,交差数,交差率%,末战有武器人数,末战有衣服人数,末战均穿戴件数,末战入场均血,交差均血'];
  for(const [key,a] of rows)csv.push([key,a.out,a.last,a.pass,avg(a.pass*100,a.out),
    a.weapon,a.armor,avg(a.pieces,a.last),avg(a.finalHp,a.last),avg(a.hp,a.pass)].join(','));
  writeFileSync(new URL('errand.csv',import.meta.url),'\uFEFF'+csv.join('\r\n')+'\r\n');
  console.log(csv.join('\n'));
}finally{Math.random=original;await server.close();}
