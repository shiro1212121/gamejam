/**
 * 从项目根目录运行 node tools/simulate-encounter-gear.mjs 1000 [输出目录，- 表示不写文件] [种子]。
 * 内存新档，按刚从上段撤出的装备与修炼接力。出发数固定，到达与获胜分开记。
 * 规则、地图、掉落、开箱、穿戴和斗法均读取运行时模块。无浏览器和磁盘存档。
 */
import {G,state,board,combat,chestRoll,chestRules,config,loot,equipment,spirits,progression,story,encounters,haul,fresh,slots,stream,gradeTarget} from './region-engine.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Worker,parentPort,workerData} from 'node:worker_threads';
import assert from 'node:assert/strict';
const n=Number(process.argv[2]||1000),dir=process.argv[3]==='-'?undefined:process.argv[3];
const baseSeed=Number(process.argv[4]??1273621);
assert(Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(baseSeed));
const {ITEM_MAP,BASE,STYLES,ENEMY_MAP}=config;
assert.equal(fresh.worn.length,0);
const routes=[
  ['带回酱油','a0 a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11'],
  ['查簿','a0 a1 a2 a3 a4 a14 a15 a16 a15 a14 a4 a3 a12 a3 a11','ty_guard_bell'],
  ['石狮','a0 a1 a2 a3 a4 a5 a6 a17 a18 a19 a20','ty_foe_a19'],
  ['取锅盖','b0 b1 b2 b3 b4 b5 b6 b7 b6 b5 b4 b3 b2 b1 b10 b1 b2 b3 b4 b5 b6 b7 b8','ty_guard_whistle'],
  ['仙鹤','b0 b1 b2 b3 b11 b17 b18 b19 b21 b22','ty_foe_b21'],
  ['修钟','c0 c1 c2 c3 c4 c5 c6 c7 c8 c9'],
  ['开内院','c0 c1 c2 c3 c14 c13 c16 c17 c18 c17 c16 c13 c15 c13 c12','ty_guard_roll'],
  ['白虎','c0 c1 c2 c3 c14 c13 c12 c22 c23','ty_foe_c22'],
].map(([name,text,foe])=>({name,path:text.split(' '),foe,ring:'abc'.indexOf(text[0])}));
const detour={name:'绕行云桥',path:'b0 b1 b2 b3 b11 b17 b18 b19'.split(' '),ring:1};
function spend(cost){
  const r=G.run;
  if(!cost&&r.mana>0)return true;
  const chance=state.manaSaveChance();
  if(chance&&Math.random()*100<chance)return true;
  if(r.mana<=0)r.hp=Math.max(0,r.hp-BASE.manaStarveDamage);
  r.mana=Math.max(0,r.mana-cost);
  return r.hp>0;
}
function gearScore(d){
  if(!d)return -1;
  if(d.slot==='backpack')return (d.bagCols||0)*(d.bagRows||0);
  // 每升一阶优先换。相同等阶先升级品质，同品质优先留意流派。
  return 10*d.grade+(d.lootLevel||1)+Number(d.styleId===G.save.focus);
}
function collect(id,origin){
  const d=ITEM_MAP[id],r=G.run;
  assert(d,id);
  if(state.lockFor(id)){state.receiveKey(id);return}
  if(d.kind!=='equipment'){
    if(d.kind==='material')state.placeInBag(id);
    return;
  }
  const old=r.equipped[d.slot];
  if(gearScore(old&&state.defOf(old))>=gearScore(d))return;
  const it=state.placeInBag(id);
  if(!it)return;
  assert(state.equipFromBag(it.uid,d.slot).ok);
  const source=(G.save.simOrigin??={});
  source[d.slot]=(typeof origin==='string'?origin:board.curTile().kind)+'@'+board.curTile().defId;
  if(old)state.discardFromBag(old.uid);
  story.storySignal('wear',d);
}
function resolveEvent(t){
  const ev=encounters.encounterAt(t);
  if(!ev)return;
  // 血量不足优先免费恢复，其他情况选首个无消耗的可用项。
  const opts=ev.options.filter(o=>!encounters.costProblem(o,ev));
  const free=opts.filter(o=>!o.hpCost&&!o.manaCost&&o.effect!=='damage');
  const r=G.run;
  const o=(r.hp<r.maxHp&&free.find(o=>o.effect==='heal'))||free[0]||opts[0];
  assert(o,ev.id);
  const value=o.check?board.rollResource(o.check.type,encounters.checkDice(o.check)).total:undefined;
  r.hp-=o.hpCost||0;r.mana-=o.manaCost||0;
  if(!o.check||value>=o.check.need){
    if(o.effect==='heal')r.hp=Math.min(r.maxHp,r.hp+o.value);
    if(o.effect==='mana')r.mana=Math.min(r.maxMana,r.mana+o.value);
    if(o.effect==='damage')r.hp=Math.max(0,r.hp-o.value);
    if(['loot','material'].includes(o.effect))for(let i=0;i<o.value;i++)collect(o.effect==='loot'?'dust':'crystal');
    (o.items||[]).forEach(collect);
    if(o.poolId)loot.takePool(o.poolId).forEach(collect);
  }
  encounters.rememberChoice(ev,ev.options.indexOf(o),value);
  story.storySignal('event');
}
// 开箱统计包含没能穿上或留在地上的装备。每个箱按最终命中和实际抽出的装备分别记账。
const chests=new Map();
// 计件和计箱分别累计，同箱含多个阶数时每件仍归入自己的阶数。
const byGrade=[1,2,3,4].map(grade=>({grade,white:0,blue:0,gold:0}));
let currentSegment;
function recordChest(roll,items){
  const gear=items.filter(x=>ITEM_MAP[x.id].kind==='equipment');
  if(!gear.length)return;
  const {scenario,route}=currentSegment;
  const hits=roll.hits,dice=roll.views.length;
  const source=gear[0].rollKey.split('#')[0];
  const signature=gear.map(x=>ITEM_MAP[x.id].grade??1).join('+');
  const key=[scenario,route,source,signature,dice,hits,roll.used].join('/');
  if(!chests.has(key))chests.set(key,{scenario,route,source,grades:signature,dice,hits,retry:roll.used,boxes:0,white:0,blue:0,gold:0});
  const line=chests.get(key);
  line.boxes++;
  let gold=0;
  for(const item of gear){
    assert.equal(item.count,1);
    const level=ITEM_MAP[item.id].lootLevel;
    assert([1,3,5].includes(level));
    if(level===5)gold++;
    const quality=level===5?'gold':level===3?'blue':'white';
    line[quality]++;
    if(scenario==='story'||scenario==='random')byGrade[(ITEM_MAP[item.id].grade??1)-1][quality]++;
  }
  assert(gold<=1,'一箱出现多件金装');
}
function search(t){
  if(loot.unopened(t)){
    const roll=new chestRoll.ChestRoll(t.chest.tier);
    // 初次命中低于这组骰子的平均值时才花翻找，不预看箱内内容。
    if(roll.remaining){
      const expected=chestRoll.chestDice(roll.tier).reduce((n,d)=>n+d.faces.filter(f=>f.icon==='search').length/d.faces.length,0);
      if(roll.hits<expected-1e-9)assert(roll.reroll());
    }
    const items=loot.openTileChest(t,roll);
    recordChest(roll,items);
    for(const entry of items)for(let i=0;i<entry.count;i++)collect(entry.id,entry.rollKey);
    story.storySignal('chest');
    if(!spend(BASE.manaCostSearch))return false;
  }
  if(t.defId==='a11'||t.defId==='c8'){
    const d=G.run.doors.find(d=>d.hostId===t.id&&d.kind==='secret');
    while(!d.discovered){
      d.discoverProgress+=new chestRoll.SearchRoll().total;
      if(d.discoverProgress>=d.searchNeed){
        d.discovered=true;state.markDoorDiscovered(G.run.mapId,d.key);
      }
      if(!spend(BASE.manaCostSearch))return false;
    }
    openDoor(d);
  }
  return true;
}
function openDoor(d){
  if(d.opened)return;
  assert(d.discovered&&state.hasDoorCost(d.cost),d.key);
  state.consumeDoorCost(d.cost);d.opened=true;
  state.markDoorOpened(G.run.mapId,d.key);story.storySignal('door');
}
function move(t){
  const r=G.run;
  assert(board.curTile().links.includes(t.id)&&t.ring<=r.maxRing,t.defId);
  const door=board.doorForLink(r.cur,t.id);
  if(door)openDoor(door);
  const cost=board.entryCost(t);
  while(r.pendingMp<cost){
    r.pendingMp+=board.rollResource('move').total;
    if(!spend(BASE.manaCostMove))return false;
  }
  r.pendingMp-=cost;
  r.prev=r.cur;r.cur=t.id;r.step++;t.explored=t.visited=true;
  state.markExplored(r.mapId,t.defId);
  return true;
}
function fight(t){
  let turns=0;
  const s=combat.startCombat(t);
  while(!s.over&&turns<300){
    combat.prepareCombatRoll(s);
    if(s.rerollsLeft){
      const blanks=s.pending.hero.flatMap((v,i)=>v.face.icon||v.face.extra?[]:[i]);
      if(blanks.length)assert(combat.rerollCombat(s,blanks));
    }
    if(!spend(BASE.manaCostCombat))break;
    combat.rollTurn(s);turns++;
  }
  assert(s.over||G.run.hp===0,JSON.stringify({ref:t.refId,hp:G.run.hp,enemy:s.enemyHp,gear:slots.map(k=>G.run.equipped[k]?.defId)}));
  return {win:Number(!!s.victory),turns,rewards:s.rewardIds};
}
function claim(t,result){
  t.cleared=true;
  loot.victoryDrops(result.rewards,t.rewardRolls).forEach(collect);
  G.run.hp+=progression.recoveryOnClaim();
  if(t.kind==='gate'){
    if(t.ring===2)G.run.summit=true;
    G.run.maxRing=G.save.unlockedRing=Math.max(G.save.unlockedRing,Math.min(2,t.ring+1));
  }else story.storySignal('pass');
}
// 从同一随机种子独立复打。只用原始战果推进，不把复打装备或补给带入下一场。
function encounter(t,seed,data){
  const r=G.run,u=G.save.upgrades;
  const {hp,maxHp,mana,maxMana}=r;
  const gear=slots.map(k=>r.equipped[k]&&state.defOf(r.equipped[k]));
  // 随缘组只为复打选主武一系，不干预实战掉落和换装。
  const preferred=G.save.focus||gear[0]?.styleId||gear.find(Boolean)?.styleId||STYLES[0].id;
  const match=gear.filter(d=>d?.styleId===preferred).length;
  const tiers=gradeTarget(t.ring,t.kind==='gate');
  const tierReady=Number(gear.every((d,i)=>d&&d.grade>=+tiers[i]));
  const gearSummary=gear.map(d=>d?d.styleId+'-'+d.grade+'-'+d.lootLevel:'empty').join('/');
  const routeRandom=Math.random;
  Math.random=stream(seed);
  if(['ty_guard_bell','ty_guard_whistle','ty_guard_roll'].includes(t.refId)){
    const locked=['a3>a12','b1>b10','c13>c15'][t.ring];
    assert.equal(board.doorByKey(locked)?.opened,false,locked);
  }
  const actual=fight(t);
  const after={hp:r.hp,mana:r.mana};
  r.hp=maxHp;r.mana=maxMana;
  Math.random=stream(seed);
  const full=fight(t);
  const originalEquipment=r.equipped;
  r.equipped={...originalEquipment};
  for(const [i,d] of gear.entries())if(d){
    const base='ty_'+preferred+'_'+slots[i]+d.grade;
    const copy=chestRules.qualityId(base,d.lootLevel);
    assert.equal(ITEM_MAP[copy]?.slot,slots[i],copy);
    r.equipped[slots[i]]={uid:'comparison-'+i,defId:copy};
  }
  r.hp=hp;r.mana=mana;
  Math.random=stream(seed);
  const focused=fight(t);
  // 单独检验低阶主武的影响。只对已到场、未达到本区参照阶数的武器做原流派同品质升阶。
  const weapon=gear[0],reference=[1,2,4][t.ring];
  let raised;
  if(weapon&&weapon.grade<reference){
    const base='ty_'+weapon.styleId+'_weapon'+reference;
    const copy=chestRules.qualityId(base,weapon.lootLevel);
    assert.equal(ITEM_MAP[copy]?.grade,reference,copy);
    assert.equal(ITEM_MAP[copy].lootLevel,weapon.lootLevel,copy);
    r.equipped={...originalEquipment,weapon:{uid:'reference-weapon',defId:copy}};
    r.hp=hp;r.mana=mana;
    Math.random=stream(seed);
    raised=fight(t).win;
  }
  r.equipped=originalEquipment;
  Math.random=routeRandom;
  Object.assign(r,after);
  const origins=slots.map(k=>G.save.simOrigin?.[k]||'none');
  const courtOpen=Number(!!board.doorByKey('c13>c15')?.opened);
  data.push({origins,courtOpen,tierReady,hp,maxHp,mana,maxMana,win:actual.win,turns:actual.turns,rested:full.win,focused:focused.win,raised,match,gearSummary,
    health:u.health,rare:u.rare,recovery:u.recovery,search:u.search,
    weapon:gear[0]?.grade||0,armor:gear[1]?.grade||0,trinket:gear[2]?.grade||0,shoes:gear[3]?.grade||0,
    missing:gear.filter(d=>!d).length,...Object.fromEntries([1,3,5].map((q,i)=>[['white','blue','gold'][i],gear.filter(d=>d?.lootLevel===q).length]))});
  return actual;
}
function travel(route,seed,data){
  const {ring,path,foe}=route,s=G.save;
  assert(s.unlockedRing>=ring);
  const r=board.instantiateBoard(ring);
  equipment.launchInventory(r);story.storySignal('start');s.runs++;
  const at=Object.fromEntries(r.board.map(t=>[t.defId,t]));
  assert.equal(board.curTile(),at[path[0]]);
  for(const id of path.slice(1)){
    const t=at[id];
    if(!move(t))return false;
    if(t.cleared)continue;
    if(['enemy','gate','ghost'].includes(t.kind)){
      const result=foe&&t.refId===foe?encounter(t,seed,data):fight(t);
      if(!result.win)return false;
      claim(t,result);
    }else{
      t.cleared=true;
      if(t.kind==='event')resolveEvent(t);
      if(r.hp<=0)return false;
    }
    story.storySignal('arrive');
    if(story.lidOffer())story.takeLid();
    if(story.seatOffer())story.setTable();
    if(!search(t))return false;
  }
  assert.equal(board.curTile().kind,'extract');
  story.finishStory(true);
  const chapter={'带回酱油':'soy','查簿':'ledger','石狮':'lion','取锅盖':'deliver','仙鹤':'crane','修钟':'clock','开内院':'seat'}[route.name];
  if(chapter&&!s.story.done.includes(chapter))return false;
  haul.settleInventory(true);haul.storeCarry('all');
  s.wins++;
  for(const key of ['health','rare','recovery','mana','search'])progression.payUpgrade(key);
  return true;
}
function csv(file,rows){
  if(!dir)return;
  const fields=Object.keys(rows[0]);
  const val=x=>typeof x==='number'?+x.toFixed(6):x;
  const lines=[fields,...rows.map(row=>fields.map(k=>val(row[k])))].map(a=>a.join(','));
  mkdirSync(dir,{recursive:true});
  writeFileSync(join(dir,file+'.csv'),'\uFEFF'+lines.join('\r\n')+'\r\n');
}
function summarize(route,style,data,clears,bases,scenario){
  const sum=f=>data.reduce((a,d)=>a+f(d),0),N=data.length;
  const avg=f=>N?sum(f)/N:'';
  const pct=f=>N?sum(f)*100/N:'';
  const fields=['hp','maxHp','mana','maxMana','turns','match','missing','white','blue','gold','weapon','armor','trinket','shoes','health','rare','recovery','search'];
  return {scenario,foe:route.foe,name:ENEMY_MAP[route.foe].name,style:style.id,school:style.name,departures:n,
    priorSaves:bases,arrivals:N,reach:N*100/n,wins:sum(d=>d.win),win:pct(d=>d.win),fullHpMana:pct(d=>d.rested),sameStyle:pct(d=>d.focused),
    fromStart:sum(d=>d.win)*100/n,extractions:clears,
    ...Object.fromEntries(fields.map(k=>[k,avg(d=>d[k])])),
    tierReady:pct(d=>d.tierReady),pure:pct(d=>d.match===4),anyGold:pct(d=>d.gold>0),noWeapon:pct(d=>!d.weapon),noArmor:pct(d=>!d.armor),
    ...Object.fromEntries([0,1,2,3,4].map(n=>['gold'+n,sum(d=>d.gold===n)])),
    courtOpen:pct(d=>d.courtOpen),both4:pct(d=>d.weapon===4&&d.armor===4),
    bothFromChests:pct(d=>d.weapon===4&&d.armor===4&&d.origins.slice(0,2).every(k=>k.includes('#'))),
    courtPoolPair:pct(d=>d.origins.slice(0,2).every(k=>k.startsWith('c15#'))),emptyMana:pct(d=>d.mana===0),
    mainWeapon:style.id?pct(d=>d.gearSummary.startsWith(style.id+'-')):'',twoSame:pct(d=>d.match>=2),
    below:pct(d=>d.hp*2<=d.maxHp),noHit:pct(d=>d.hp===d.maxHp)};
}
const original=Math.random;
try{
  const output=[],equipmentRows=[],flow=[],sources=[],upgrades=[];
  function segment(pool,style,route,k,scenario='story'){
    currentSegment={scenario,route:route.name};
    const next=[],data=[];
    const seed0=baseSeed+k*91103923;
    const order=pool.slice(),rand=stream(seed0);
    for(let j=order.length-1;j>0;j--){const i=Math.floor(rand()*(j+1));[order[i],order[j]]=[order[j],order[i]];}
    for(let i=0;i<n;i++){
      Math.random=stream(seed0+i*1739);
      G.save=structuredClone(order[i%order.length]);
      story.takeRewardNotices();
      if(travel(route,seed0+39815113+i*5279,data))next.push(G.save);
    }
    // 曾拾到可供奉的金装，与撤出时手中还有实物是不同口径。背包不计入两者。
    const seenGold=next.filter(save=>save.spiritSeen).length;
    const heldGold=next.filter(save=>[...save.worn,...save.stash,...save.vault].some(i=>spirits.canOffer(state.defOf(i)))).length;
    assert(heldGold<=seenGold);
    flow.push({scenario,school:style.name,route:route.name,starts:n,arrivals:data.length,cleared:next.length,seenGold,heldGold});
    if(route.foe){
      output.push(summarize(route,style,data,next.length,pool.length,scenario));
      const lower=data.filter(d=>d.raised!==undefined);
      if(lower.length){
        const before=lower.filter(d=>d.win).length,after=lower.filter(d=>d.raised).length;
        upgrades.push({scenario,foe:route.foe,style:style.id,arrivals:data.length,reference:[1,2,4][route.ring],
          changed:lower.length,before,after,allBefore:data.filter(d=>d.win).length,allAfter:data.filter(d=>d.raised??d.win).length});
      }
      if(route.ring===2){
        const info=new Map();
        for(const d of data){
          if(d.weapon!==4||d.armor!==4)continue;
          const key=d.origins.slice(0,2).join('/');
          info.set(key,(info.get(key)||0)+1);
        }
        for(const [key,count] of info){
          const [weapon,armor]=key.split('/');
          sources.push({scenario,foe:route.foe,style:style.id,weapon,armor,count});
        }
      }
      // 分部位汇总到场等阶品质，保留本流派与混搭。未穿同样算入分母。
      for(const [i,slot] of slots.entries()){
        const groups=new Map();
        for(const d of data){
          const item=d.gearSummary.split('/')[i];
          const row=groups.get(item)||{count:0,wins:0};
          row.count++;row.wins+=d.win;
          groups.set(item,row);
        }
        for(const [item,row] of groups){
          const [id,grade=0,level=0]=item.split('-');
          equipmentRows.push({scenario,foe:route.foe,style:style.id,slot,actualStyle:id,grade,level,
            ...row,percent:100*row.count/data.length});
        }
      }
    }
    console.log(style.name,scenario,route.name,n,data.length,data.length?Math.round(100*data.filter(x=>x.win).length/data.length)+'%':'-',next.length);
    return next;
  }
  function simulate(style){

    // 仅对完成上一段且成功撤出的档案均衡重采样。保留实物、修炼、足迹和钥匙，不向失败档补装。
    let pool=[{...fresh,focus:style.id}];
    for(const [k,route] of routes.entries()){
      if(k===3){
        const scenario=style.id?'scout':'randomScout';
        const prepared=segment(pool,style,detour,8,scenario);
        assert(prepared.length,'绕行未成功，请增加样本');
        segment(prepared,style,route,k,scenario);
      }
      if(k===6)segment(pool,style,routes[7],7,style.id?'skipCourt':'randomSkipCourt');
      pool=segment(pool,style,route,k,style.id?'story':'random');
      assert(pool.length||k===routes.length-1,'上一段无成功撤出档案，请增加样本或检查路线 '+route.name);
    }
  }
  if(parentPort){
    for(const index of workerData)simulate(index<0?{id:'',name:'随缘'}:STYLES[index]);
    parentPort.postMessage({output,flow,equipmentRows,sources,upgrades,byGrade,chests:[...chests.values()]});
  }else{
    const groups=[[0,1],[2,3],[4,5],[6,7],[-1]];
    const combined=await Promise.all(groups.map(indices=>new Promise((resolve,reject)=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:indices,argv:[String(n),'-',String(baseSeed)]});
      worker.once('message',resolve);
      worker.once('error',reject);
      worker.once('exit',code=>{if(code)reject(new Error('抽样进程退出 '+code))});
    })));
    const merged=new Map();
    for(const record of combined.flatMap(x=>x.chests)){
      const {boxes,white,blue,gold,...dims}=record;
      const k=JSON.stringify(dims);
      if(!merged.has(k))merged.set(k,{...dims,boxes:0,white:0,blue:0,gold:0});
      const line=merged.get(k);
      for(const f of ['boxes','white','blue','gold'])line[f]+=record[f];
    }
    const lines=[...merged.values()];
    csv('chests',lines);
    const main=lines.filter(r=>r.scenario==='story'||r.scenario==='random');
    const sum=(group,key)=>group.reduce((n,r)=>n+r[key],0);
    const colors=['white','blue','gold'];
    const all={grade:'全部'};
    for(const k of colors){
      for(const row of byGrade)row[k]=sum(combined.map(c=>c.byGrade[row.grade-1]),k);
      all[k]=sum(byGrade,k);
      assert.equal(all[k],sum(main,k));
    }
    csv('chest-grades',byGrade);
    for(const row of [...byGrade,all]){
      const total=row.white+row.blue+row.gold;
      console.log(row.grade,'装备',total,...colors.map(k=>k+' '+(total?(row[k]*100/total).toFixed(2)+'%':'—')));
    }
    csv('encounter',combined.flatMap(x=>x.output));
    csv('encounter-flow',combined.flatMap(x=>x.flow));
    csv('encounter-gear',combined.flatMap(x=>x.equipmentRows));
    csv('encounter-sources',combined.flatMap(x=>x.sources));
    const upgrades=combined.flatMap(x=>x.upgrades);
    if(upgrades.length)csv('encounter-upgrades',upgrades);
  }
}finally{Math.random=original;}
