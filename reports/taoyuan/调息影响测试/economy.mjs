/**
 * 根目录运行 node reports/taoyuan/调息影响测试/economy.mjs [每组档数] [--recipes]。
 * 默认复核历史报告的 1 舍利配方。--recipes 同档另测 3 云絮 2 月片、4 云絮 1 月片。
 * 在独立测试进程内切换末级配方，所有策略都走游戏本身的支付逻辑。
 * 沿 tools/simulate-home.mjs 七趟路线，假设全胜、成功撤离、材料全带回并手动入仓。
 * 校验起点、连线、门、钥匙、暗门搜集、锅盖、实际交付与任务奖励。不绕路、不刷关主。
 * 每档先生成一份未修行的收支记录，再按不同优先级重放相同收入。仅评估购买力：
 * 不计行走/战斗/搜集的血灵消耗，不预测胜率、玩家行为或升级对后续产出的反馈。
 * 可支付奇遇等概率，计奇遇血灵费用。只取第一件武器与首件二阶以上衣服，装首门心法。
 * 搜集不重骰，半开组按独立概率决定每个可选箱子，搜暗门前的箱子必清。每趟回家才购买。
 */
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const samples=Number(process.argv.slice(2).find(x=>!x.startsWith('--'))||1024);
const compare=process.argv.includes('--recipes');
// routes.mjs 可复用逐档的购买结果，避免用平均修行等级替代真实可买的组合。
export const snapshots=[];
assert.ok(Number.isSafeInteger(samples)&&samples>0);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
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
const paths=[
  'a0 a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11',
  'a0 a1 a2 a3 a4 a14 a4 a3 a12 a3 a11',
  'a0 a1 a2 a3 a4 a5 a6 a17 a18 a19 a20',
  'b0 b1 b2 b3 b11 b12 b13 b14 b9 b15 b23',
  'b0 b1 b2 b3 b11 b17 b18 b19 b21 b22',
  'c0 c1 c2 c3 c4 c5 c6 c7 c8 c9',
  'c0 c1 c2 c3 c14 c13 c12 c22 c23',
].map(s=>s.split(' '));
const stages=['酱油','查簿','石狮','锅盖','仙鹤','修钟','白虎'];
const tasks=['soy','ledger','lion','deliver','crane','clock','home'];
const grades=[1,2,3,4];
// 每项能升几级买几级，暂时买不起即买下一项，不为未来等级攒钱。第一行作对照。
// 留舍利组先买到调息三，练剑三之前不买调息四和第三个心法槽。
const policies={
  推迟调息:['rare','health','technique'],
  调息优先:['recovery','rare','health','technique'],
  练剑优先:['rare','recovery','health','technique'],
  舍利留给练剑:['recovery','rare','recovery','health','technique'],
  试算四级免舍利:['recovery','rare','health','technique'],
  只买调息:['recovery'],
};
const pearl=[{grade:4,count:1}];
const needs={试算四级免舍利:[]};
export const variants=[];
if(compare)for(const [cloud,moon] of [[3,2],[4,1]]){
  for(const strategy of ['调息优先','练剑优先']){
    const name=cloud+'云'+moon+'月·'+strategy;
    variants.push(name);
    policies[name]=policies[strategy];
    needs[name]=[{grade:2,count:cloud},{grade:3,count:moon}];
  }
}
const csv=[['可选开箱率','每组档数','回家后','购买顺序','累计灵钱P10含初始','累计灵钱P50','累计灵钱P90',
  '累计桃丝P50','累计云絮P50','累计月片P50','累计舍利P50','剩余灵钱P50','平均调息等级',
  '调息≥1','调息≥2','调息≥3','调息≥4','练剑≥1','练剑≥2','练剑≥3','强身≥1','强身≥2','强身≥3',
  '心法槽≥2','心法槽≥3','可开灶','练剑落后于同档推迟调息','强身落后于同档推迟调息']];
if(compare)csv[0].push('调息四及练剑三','调息四及练剑三及第三槽','剩余云絮P50','剩余月片P50','剩余舍利P50');
try{
  const {G,markExplored,markDoorOpened,markDoorDiscovered,receiveKey,lockFor,placeInBag,
    equipFromBag,hasDoorCost,consumeDoorCost}=await load('state');
  const {ITEM_MAP,ENEMY_MAP,GHOST_MAP,activeMap,UPGRADE_DEFS}=await load('config');
  const {enemyPractice,learnAfterVictory}=await load('discovery');
  const {remainingStockNeed,payUpgrade,victoryRecovery,upgradeQuote}=await load('progression');
  const {instantiateBoard,rollResource,linkBlocked,doorVisible,searchTarget}=await load('board');
  const {ChestRoll,SearchRoll}=await load('chestRoll');
  const {takePool,openTileChest,victoryDrops}=await load('loot');
  const {costProblem,encounterAt,rememberChoice,checkDice}=await load('encounters');
  const {launchInventory}=await load('equipment');
  const {storeCarry,settleInventory}=await load('haul');
  const {storySignal,takeLid,noticeLock,finishStory,takeRewardNotices}=await load('story');
  const base=structuredClone(G.save);
  assert.equal(activeMap().id,'taoyuan');
  assert.equal(UPGRADE_DEFS.flatMap(u=>u.costs).reduce((a,b)=>a+b),320);
  const recovery=UPGRADE_DEFS.find(u=>u.key==='recovery');
  assert.deepEqual(recovery.costs,[8,14,22,32]);
  console.log('随包调息四用料',recovery.needs[3],'本次基线固定为 1 舍利。');
  recovery.needs=recovery.needs.slice();
  for(const recipe of [...Object.values(needs),pearl]){
    recovery.needs[3]=recipe;
    const total=[7,10,10,2];
    for(const {grade,count} of recipe)total[grade-1]+=count;
    assert.deepEqual(grades.map(remainingStockNeed),total);
  }
  assert.equal(victoryRecovery(),0);
  launchInventory(instantiateBoard(0));
  assert.equal(payUpgrade('recovery'),false);
  settleInventory(false);
  assert.ok(payUpgrade('recovery'));
  assert.equal(G.save.materials,4);

  function collect(id){
    if(lockFor(id))return assert.ok(receiveKey(id),id);
    const d=ITEM_MAP[id];
    if(d.kind==='material')return assert.ok(placeInBag(id),id);
    if(d.kind!=='equipment'||G.run.equipped[d.slot])return;
    if(d.slot!=='weapon'&&!(d.slot==='armor'&&d.grade>=2))return;
    const gear=placeInBag(id);
    if(gear){
      assert.ok(equipFromBag(gear.uid,d.slot).ok);
      storySignal('wear',d);
    }
  }
  function event(t){
    const ev=encounterAt(t),r=G.run;
    t.cleared=true;
    if(!ev)return;
    const choices=ev.options.filter(o=>!costProblem(o,ev));
    const o=choices[Math.floor(Math.random()*choices.length)];
    assert.ok(o,ev.id);
    const score=o.check?rollResource(o.check.type,checkDice(o.check)).total:undefined;
    r.hp-=o.hpCost||0;
    r.mana-=o.manaCost||0;
    rememberChoice(ev,ev.options.indexOf(o),score);
    storySignal('event');
    if(o.check&&score<o.check.need)return;
    if(o.effect==='heal')r.hp=Math.min(r.maxHp,r.hp+o.value);
    if(o.effect==='mana')r.mana=Math.min(r.maxMana,r.mana+o.value);
    if(o.effect==='damage')r.hp-=o.value;
    assert.ok(r.hp>0);
    if(o.effect==='loot'||o.effect==='material')for(let n=0;n<o.value;n++)collect(o.effect==='loot'?'dust':'crystal');
    for(const id of o.items||[])collect(id);
    if(o.poolId)for(const id of takePool(o.poolId))collect(id);
  }
  function openDoor(t,key){
    const r=G.run,d=r.doors.find(d=>d.key===key);
    assert.equal(d.hostId,t.id);
    if(d.opened)return;
    while(!d.discovered){
      assert.equal(searchTarget(t),'door');
      d.discoverProgress+=new SearchRoll().total;
      if(d.discoverProgress>=d.searchNeed){
        d.discovered=true;
        markDoorDiscovered(r.mapId,key);
      }
    }
    assert.ok(doorVisible(d)&&hasDoorCost(d.cost),key);
    noticeLock(key);
    consumeDoorCost(d.cost);
    d.opened=true;
    markDoorOpened(r.mapId,key);
    storySignal('door');
  }
  function income(seed,rate){
    Math.random=random(810311+seed);
    const opening=random(73091+seed),learn=random(22113+seed);
    const s=G.save=structuredClone(base);
    return paths.map((path,k)=>{
      const ring=k<3?0:k<5?1:2;
      assert.ok(s.unlockedRing>=ring);
      const r=instantiateBoard(ring);
      launchInventory(r);
      storySignal('start');
      s.runs++;
      const visited=new Set();
      for(const [j,id] of path.entries()){
        const t=r.board.find(x=>x.defId===id),prev=r.board[r.cur];
        if(!j)assert.equal(prev.id,t.id);
        else assert.ok(prev.links.includes(t.id)&&!linkBlocked(prev.id,t.id),prev.defId+'>'+id);
        r.prev=r.cur;
        r.cur=t.id;
        t.visited=t.explored=true;
        markExplored(r.mapId,id);
        if(!t.cleared&&['enemy','ghost','gate'].includes(t.kind)){
          const foe=t.kind==='ghost'?GHOST_MAP[t.refId]:ENEMY_MAP[t.refId];
          const p=enemyPractice(t);
          if(p)learnAfterVictory({over:true,victory:true,enemyHp:0,foeId:t.refId,
            enemyTechnique:p.art,techniqueChance:p.chance},learn);
          t.cleared=true;
          for(const item of victoryDrops(t.rewards||foe.rewards||[],t.rewardRolls))collect(item);
          if(t.kind==='gate'){
            s.unlockedRing=Math.max(s.unlockedRing,Math.min(2,t.ring+1));
            if(t.ring===2)r.summit=true;
          }else storySignal('pass');
        }else if(!t.cleared&&t.kind==='event')event(t);
        storySignal('arrive');
        if(!visited.has(id)&&t.chest&&(opening()<rate||id==='b9'||id==='c8')){
          const roll=new ChestRoll(t.chest.tier);
          for(const {id:item,count} of openTileChest(t,roll.quality))for(let n=0;n<count;n++)collect(item);
          storySignal('chest');
        }
        visited.add(id);
        if(id==='a11')openDoor(t,'a11>a3');
        if(id==='a3'&&path[j+1]==='a12')openDoor(t,'a3>a12');
        if(id==='b9'){openDoor(t,'b9>b3');assert.ok(takeLid());}
        if(id==='c8')openDoor(t,'c8>c1');
      }
      assert.equal(r.board[r.cur].kind,'extract');
      finishStory(true);
      settleInventory(true);
      storeCarry('materials');
      if(!s.techniques.length&&s.unlockedTechniques.length){
        s.techniques=[s.unlockedTechniques[0]];
        storySignal('art');
      }
      takeRewardNotices();
      assert.ok(s.story.done.includes(tasks[k]),stages[k]);
      assert.equal(s.stock[4]||0,k<4?0:k===6?2:1);
      return {money:s.materials,stock:{...s.stock},known:[...s.unlockedTechniques],done:[...s.story.done]};
    });
  }
  function purchase(history,name){
    const s=G.save=structuredClone(base);
    const recipe=needs[name]??pearl;
    recovery.needs[3]=recipe;
    return history.map(({money,stock,known,done},k)=>{
      const previous=history[k-1];
      s.materials+=money-(previous?.money??base.materials);
      for(const g of grades)s.stock[g]=(s.stock[g]||0)+(stock[g]||0)-(previous?.stock[g]||0);
      s.unlockedTechniques=known;
      s.story.done=done;
      if(known.length)s.upgrades.technique=Math.max(1,s.upgrades.technique);
      for(const key of policies[name]){
        const reserve=name==='舍利留给练剑'&&s.upgrades.rare<3;
        const limit=reserve?({recovery:3,technique:2}[key]??Infinity):Infinity;
        while(s.upgrades[key]<limit&&payUpgrade(key)){}
      }
      // 独立核对已买等级的全量支出，包括从上一趟延续的用料。
      const left=grades.map(g=>stock[g]||0);
      let coins=money;
      for(const u of UPGRADE_DEFS)for(let j=0;j<s.upgrades[u.key];j++){
        coins-=u.costs[j];
        for(const {grade,count} of u.needs[j])left[grade-1]-=count;
      }
      assert.equal(s.materials,coins);
      assert.deepEqual(grades.map(g=>s.stock[g]),left);
      assert.ok(coins>=0&&left.every(n=>n>=0));
      return {...s.upgrades,remaining:s.materials,left,canCook:!upgradeQuote('cooking').why};
    });
  }
  for(const rate of [1,.5]){
    const rows=paths.map(()=>[]);
    for(let i=0;i<samples;i++){
      const history=income(i,rate);
      const bought=Object.keys(policies).map(name=>[name,purchase(history,name)]);
      for(const [k,h] of history.entries())rows[k].push({...h,...Object.fromEntries(bought.map(([name,results])=>[name,results[k]]))});
    }
    if(process.argv.includes('--policies'))snapshots.push(...Array.from({length:samples},(_,i)=>rows.map(group=>group[i])));
    for(const [k,group] of rows.entries()){
      const quantile=(fn,q=.5)=>group.map(fn).sort((a,b)=>a-b)[Math.floor(samples*q)];
      const pct=fn=>(100*group.filter(fn).length/samples).toFixed(1)+'%';
      const coins=[.1,.5,.9].map(q=>quantile(x=>x.money,q));
      const stock=grades.map(g=>quantile(x=>x.stock[g]||0));
      for(const name of Object.keys(policies)){
        const levels=(key,list)=>list.map(lv=>pct(x=>x[name][key]>=lv));
        const mean=(group.reduce((n,x)=>n+x[name].recovery,0)/samples).toFixed(2);
        const behind=['rare','health'].map(key=>pct(x=>x[name][key]<x.推迟调息[key]));
        csv.push([rate*100+'%',samples,stages[k],name,...coins,...stock,quantile(x=>x[name].remaining),mean,
          ...levels('recovery',[1,2,3,4]),...levels('rare',[1,2,3]),...levels('health',[1,2,3]),
          ...levels('technique',[2,3]),pct(x=>x[name].canCook),...behind]);
        if(compare){
          const both=x=>x[name].recovery===4&&x[name].rare===3;
          csv.at(-1).push(pct(both),pct(x=>both(x)&&x[name].technique===3),
            ...[2,3,4].map(g=>quantile(x=>x[name].left[g-1])));
        }
      }
    }
  }
  if(!snapshots.length||compare){
    const file=compare?'调息新配方-经济.csv':'economy.csv';
    const url=new URL(file,import.meta.url),data='\ufeff'+csv.map(r=>r.join(',')).join('\r\n')+'\r\n';
    if(!compare&&existsSync(url)){
      if(samples===1024)assert.ok(readFileSync(url,'utf8')===data,'与历史 economy.csv 不一致');
      console.log(samples===1024?'历史 economy.csv 逐字一致。':'仅试跑，保留历史 economy.csv。');
    }else{
      writeFileSync(url,data);
      console.log('已验证',2*samples,'档，写出',file,csv.length-1,'行。');
    }
  }
}finally{
  Math.random=original;
  await server.close();
}
