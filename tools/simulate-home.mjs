/** 桃源七段的产出试算。计算路线供给上限，不计背包容量，捡到头冠后优先使用搜集期望更高的那一顶。假设每段沿给定路线全胜撤离、材料全部手动入仓，不估算真人胜率。 */
import {createServer} from 'vite';
import assert from 'node:assert/strict';

const compare=process.argv.includes('--compare');
const samples=Number(process.argv[2]||2048);
assert.ok(Number.isSafeInteger(samples)&&samples>0);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=f=>server.ssrLoadModule('/src/'+f+'.ts');
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const original=Math.random;
function random(seed){
  return ()=>{
    seed=(seed+0x6d2b79f5)|0;
    let n=Math.imul(seed^(seed>>>15),1|seed);
    n^=n+Math.imul(n^(n>>>7),61|n);
    return ((n^(n>>>14))>>>0)/4294967296;
  };
}
const routes=[
  'a0 a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11',
  'a0 a1 a2 a3 a4 a14 a4 a3 a12 a3 a11',
  'a0 a1 a2 a3 a4 a5 a6 a17 a18 a19 a20',
  'b0 b1 b2 b3 b11 b12 b13 b14 b9 b15 b23',
  'b0 b1 b2 b3 b11 b17 b18 b19 b21 b22',
  'c0 c1 c2 c3 c4 c5 c6 c7 c8 c9',
  'c0 c1 c2 c3 c14 c13 c12 c22 c23',
].map(s=>s.split(' '));
const labels=['酱油','查簿','石狮','锅盖','仙鹤','修钟','白虎'];
const tasks=['soy','ledger','lion','deliver','crane','clock','home'];
const pct=x=>(x/samples*100).toFixed(1)+'%';
try{
  const {G,markExplored,receiveKey,lockFor,makeItem}=await load('state');
  const {ITEM_MAP,ENEMY_MAP,GHOST_MAP,activeMap}=await load('config');
  const {canOffer}=await load('spirits');
  const {DICE_MAP,BASE}=await load('config');
  const power=it=>it?ITEM_MAP[it.defId].diceIds.reduce((n,k)=>n+DICE_MAP[k].faces.filter(f=>f.icon==='search').length,0):0;
  const {remainingStockNeed}=await load('progression');
  const {instantiateBoard,rollResource}=await load('board');
  const {ChestRoll}=await load('chestRoll');
  const {takePool,openTileChest,victoryDrops}=await load('loot');
  const {costProblem,encounterAt,rememberChoice,checkDice}=await load('encounters');
  const {storeCarry}=await load('haul');
  const map=activeMap(),base=structuredClone(G.save);
  assert.equal(map.id,'taoyuan');
  for(const path of routes)for(const [n,id] of path.entries()){
    if(n)assert.ok(map.tiles.find(t=>t.id===path[n-1]).links.includes(id),id);
  }
  const budget=remainingStockNeed(1);
  console.log('每组',samples,'档。永久修行桃丝需求',budget);
  function event(t){
    const ev=encounterAt(t);
    if(!ev)return [];
    const candidates=ev.options.filter(o=>!costProblem(o,ev));
    const o=candidates[Math.floor(Math.random()*candidates.length)];
    if(!o)return [];
    const score=o.check?rollResource(o.check.type,checkDice(o.check)).total:undefined;
    rememberChoice(ev,ev.options.indexOf(o),score);
    if(o.check&&score<o.check.need)return [];
    return [...o.items||[],...o.poolId?takePool(o.poolId):[]];
  }
  // --compare 仅替换内存中的 3 面一格。四组共用同一批种子与路线。
  const options=compare?[[1,4,0],[1,4,2],[1,3,0],[1,3,2]]:[[1,0,0],[.5,0,0]];
  for(const [rate,threshold,retries] of options){
    if(threshold)BASE.chestQualityByHits[3]=threshold===4?3:5;
    const rows=routes.map(()=>({stock:[],first:0,unlocked:0,golds:0,crown:0,boxes:0}));
    for(let i=0;i<samples;i++){
      Math.random=random(810311+i);
      const opening=random(73091+i);
      const save=G.save=structuredClone(base);
      const known=new Set();
      let crown=null;
      for(const [k,path] of routes.entries()){
        const ring=k<3?0:k<5?1:2,row=rows[k];
        save.unlockedRing=ring;
        const r=instantiateBoard(ring);
        save.runs++;
        r.equipped.trinket=crown;
        r.searchRetries=retries;
        const started=known.size;
        const picked=[];
        const get=id=>{
          const d=ITEM_MAP[id];
          picked.push(id);
          if(canOffer(d))known.add(d.baseId);
          if(d.slot==='trinket'){
            const it=makeItem(id);
            if(power(it)>power(crown))r.equipped.trinket=crown=it;
          }
        };
        for(const id of new Set(path)){
          const t=r.board.find(tile=>tile.defId===id);
          r.cur=t.id;
          t.visited=t.cleared=true;
          markExplored(map.id,id);
          if(['enemy','gate','ghost'].includes(t.kind)){
            const enemy=t.kind==='ghost'?undefined:ENEMY_MAP[t.refId];
            const foe=enemy||GHOST_MAP[t.refId];
            const loot=victoryDrops(t.rewards||foe.rewards||[],t.rewardRolls);
            for(const id of loot)if(lockFor(id))receiveKey(id);else get(id);
          }else if(t.kind==='event')event(t).forEach(get);
          if(t.chest&&(opening()<rate||r.doors.some(d=>d.hostId===t.id&&d.kind==='secret'&&d.discoverBySearch))){
            const roll=new ChestRoll(t.chest.tier);
            if(retries&&roll.views.length>=threshold&&roll.quality!==5)
              roll.reroll(roll.views.flatMap((d,i)=>d.hit?[]:[i]));
            row.boxes++;
            for(const {id,count} of openTileChest(t,roll.quality))for(let n=0;n<count;n++)get(id);
          }
        }
        r.active=false;
        save.story.done.push(tasks[k]);
        const q=map.mainStory.tasks.find(t=>t.id===tasks[k]).reward;
        if(q.grade===1)save.stock[1]=(save.stock[1]||0)+q.count;
        save.vault=picked.filter(id=>ITEM_MAP[id].kind==='material').map(makeItem);
        storeCarry('materials');
        row.stock.push(save.stock[1]||0);
        row.golds+=known.size;
        if(crown&&ITEM_MAP[crown.defId].grade===4)row.crown++;
        if(!started&&known.size)row.first++;
        if(known.size)row.unlocked++;
      }
    }
    if(compare){
      console.log(threshold+' 面起金，每趟可翻找 '+retries+' 次',rows.map((r,i)=>labels[i]+' '+pct(r.unlocked)).join(' / '),'结局平均不同款 '+(rows.at(-1).golds/samples).toFixed(2));
      continue;
    }
    console.log('开箱率',rate);
    for(const [k,row] of rows.entries()){
      row.stock.sort((a,b)=>a-b);
      const range=[.1,.5,.9].map(q=>row.stock[Math.floor(q*samples)]).join('/');
      const levels=[6,7,8,9].map(goal=>pct(row.stock.filter(x=>x>=goal).length)).join(' ');
      console.log(labels[k], '桃丝P10/50/90',range,'达6/7/8/9',levels,'平均箱数',(row.boxes/samples).toFixed(2),'四阶头冠',pct(row.crown),'首件可献祭金装',pct(row.first),'累计获得金装',pct(row.unlocked),'不同款金装',(row.golds/samples).toFixed(2));
    }
  }
}finally{
  Math.random=original;
  await server.close();
}
