/**
 * 仓库根运行 node reports/taoyuan/调息影响测试/routes.mjs [每种搭配的地图数，默认256]
 * 加参数 256 --budget 复测云絮与舍利的消耗选择，或 256 --events 加入免费奇遇。
 * 1024 --policies 用经济模拟两组各1024份前置收入和修行记录，比下一趟的表现。
 * 1024 --policies --recipes 另写两张新表，对比两项调息四新配方下的七段收入和白虎路线。
 * 历史试验始终以 32 灵钱和 1 舍利为调息四配方，已有历史 CSV 只比对不覆盖。
 * 复用当前项目的洗图、移动、战斗和食物结算。不会访问浏览器存档。
 * 每次从已解锁的对应区域出发。旧4是旧回复公式，其他系统与0～4级相同。
 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
const budget=process.argv.includes('--budget');
const events=process.argv.includes('--events');
const policies=process.argv.includes('--policies');
const compare=process.argv.includes('--recipes');
assert.ok(!compare||policies,'--recipes 需要配合 --policies');
const n=Number(process.argv.slice(2).find(x=>!x.startsWith('--'))||(policies?1024:256));
assert.ok(+budget + +events + +policies <= 1);
const {snapshots:records,variants}=policies?await import('./economy.mjs'):{snapshots:[],variants:[]};
const purchasing=compare?['调息优先','推迟调息','旧4','舍利留给练剑','试算四级免舍利',...variants]:
  ['推迟调息','旧4','调息优先','舍利留给练剑','试算四级免舍利'];
if(policies)assert.equal(records.length,2*n);
assert.ok(Number.isSafeInteger(n)&&n>0);
function rng(seed){
  return ()=>{
    seed=(seed+0x6d2b79f5)|0;
    let v=Math.imul(seed^(seed>>>15),1|seed);
    v^=v+Math.imul(v^(v>>>7),61|v);
    return ((v^(v>>>14))>>>0)/4294967296;
  };
}
const routes=[
  [1,'查簿','a0 a1 a2 a3 a4 a14 a4 a3 a12 a3 a11'],
  [2,'石狮直达','a0 a1 a2 a3 a4 a5 a6 a17 a18 a19 a20'],
  [2,'石狮绕行','a0 a1 a2 a3 a4 a14 a15 a16 a18 a17 a6 a22 a21 a7 a8 a9 a10 a9 a8 a7 a6 a17 a18 a19 a20'],
  [3,'锅盖','b0 b1 b2 b3 b11 b12 b13 b14 b9 b15 b23'],
  [4,'仙鹤直达','b0 b1 b2 b3 b11 b17 b18 b19 b21 b22'],
  [4,'仙鹤绕行','b0 b1 b2 b3 b4 b3 b11 b12 b13 b12 b11 b17 b18 b19 b21 b22'],
  [5,'修钟','c0 c1 c2 c3 c4 c5 c6 c7 c8 c9'],
  [6,'白虎直达','c0 c1 c2 c3 c14 c13 c12 c22 c23'],
  [6,'白虎绕行','c0 c1 c2 c3 c14 c13 c16 c13 c12 c22 c23'],
  [4,'石狮连仙鹤','a0 a1 a2 a3 a4 a14 a15 a16 a18 a19 a20 b0 b1 b2 b3 b4 b3 b11 b17 b18 b19 b21 b22'],
];
const tasks=['soy','ledger','lion','deliver','crane','clock','home'];
const slots=['weapon','armor','shoes','trinket'];
const cloud=['art_counter','art_combo','art_crit','art_ward'];
const inner=['art_poison','art_avatar','art_fortune','art_seal'];
const original=Math.random;
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=f=>server.ssrLoadModule('/src/'+f+'.ts');
const rows=new Map(),examples=[];
let battles=0,trips=0;
try{
  const {G,makeItem,placeInBag,manaSaveChance,activeTechniques,startingHp,startingMana}=await load('state');
  const {activeMap,BASE,STYLES,ITEM_MAP,UPGRADE_DEFS}=await load('config');
  // --budget 在本进程实际买入。--policies 的已购等级由 economy.mjs 分配，不在这里重购。
  const recovery=UPGRADE_DEFS.find(u=>u.key==='recovery');
  assert.equal(recovery.costs[3],32);
  recovery.needs=[...recovery.needs.slice(0,3),[{grade:4,count:1}]];
  const {instantiateBoard,entryCost,rollResource,linkBlocked,doorForLink}=await load('board');
  const {eatFood}=await load('food');
  const {encounterAt,costProblem,checkDice,rememberChoice}=await load('encounters');
  const {victoryRecovery,recoveryOnClaim,payUpgrade}=await load('progression');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn}=await load('combat');
  const base=structuredClone(G.save),map=activeMap();
  assert.equal(map.id,'taoyuan');
  assert.equal(BASE.manaCostCombat,0);
  assert.deepEqual([0,1,2,3,4].map(l=>victoryRecovery(l)),[0,1,2,3,4]);
  const profiles=STYLES.flatMap(({id},i)=>{
    const y=STYLES[(i+3)%STYLES.length].id;
    return [[id,id,id,id],[id,y,id,y]];
  });
  // 先记录行路耗灵与每格发生的战斗。原款无省灵，战斗耗灵0，故投掷可在战斗前独立采样。
  function itinerary(r,path,task,seed){
    assert.equal(manaSaveChance(),0);
    const tiles=path.split(' ').map(id=>r.board.find(t=>t.defId===id));
    assert.equal(tiles[0].id,r.cur);
    assert.equal(tiles.at(-1).kind,'extract');
    const travel=[];
    let cost=0,mp=0;
    for(let i=1;i<tiles.length;i++){
      const t=tiles[i],from=tiles[i-1];
      assert.ok(from.links.includes(t.id));
      if(linkBlocked(from.id,t.id)){
        // 查簿必经固定精英取钥匙，已走过酱油线，可从a3开回程暗门。
        assert.ok(task===1&&from.defId==='a3'&&['a11','a12'].includes(t.defId));
        assert.ok(tiles.slice(0,i).some(v=>v.defId==='a14'&&v.kind==='enemy'));
        doorForLink(from.id,t.id).opened=true;
      }
      const need=entryCost(t);
      while(mp<need){mp+=rollResource('move').total;cost+=BASE.manaCostMove;}
      mp-=need;
      const first=!t.visited;
      t.visited=t.explored=true;
      r.prev=from.id;r.cur=t.id;r.step++;
      if(first&&['enemy','ghost','gate'].includes(t.kind)){
        travel.push({cost,t,from});cost=0;
      }
      if(events&&first&&t.kind==='event'){
        // 只选零消耗的可选项。满状态也按相同优先级选，以固定后续篇章和检定。
        const moveRandom=Math.random;
        Math.random=rng(seed^Math.imul(t.id+1,0x52a81683));
        const ev=encounterAt(t);
        if(ev){
          const options=ev.options.filter(o=>!o.hpCost&&!o.manaCost&&!costProblem(o,ev));
          const priority=o=>(o.effect==='heal'?4:o.effect==='mana'?2:o.effect==='damage'?-2:0)-(o.check?1:0);
          const o=options.sort((a,b)=>priority(b)-priority(a))[0];
          assert.ok(o,ev.id);
          const score=o.check?rollResource(o.check.type,checkDice(o.check)).total:undefined;
          rememberChoice(ev,ev.options.indexOf(o),score);
          if(!o.check||score>=o.check.need){
            travel.push({cost,event:o});cost=0;
          }
        }
        Math.random=moveRandom;
      }
      if(first&&((task===3&&t.defId==='b9')||(task===5&&t.defId==='c8'))){
        // 任务格若有箱子先搜一次，再投搜集骰查暗门。假设已腾空脚下并有任务物品空间。
        if(t.chest)cost+=BASE.manaCostSearch;
        let left=r.doors.find(d=>d.hostId===t.id&&d.discoverBySearch).searchNeed;
        while(left>0){left-=rollResource('search').total;cost+=BASE.manaCostSearch;}
      }
    }
    travel.push({cost});
    const final=travel.findLast(x=>x.t);
    if(final)final.last=true;
    return travel;
  }
  function trip(r,travel,seed,level,food){
    trips++;
    G.save.upgrades.recovery=Math.max(0,level);
    r.hp=r.maxHp;r.mana=r.maxMana;r.bag=[];r.unreadBag=[];
    let cake=food&&placeInBag('meal_peach','test-peach');
    if(food)assert.ok(cake);
    const a={exit:0,hp:0,arrive:0,bossHp:0,beat:0,healed:0,last:0,food:0,exhaust:0,duels:0,turns:0,trace:[]};
    function spend(cost){
      if(!r.mana){r.hp=Math.max(0,r.hp-BASE.manaStarveDamage);a.exhaust=1;}
      r.mana=Math.max(0,r.mana-cost);
      return r.hp>0;
    }
    for(const {cost,t,from,event,last} of travel){
      // 移动和搜集每次消耗均为1，耗尽后的下一次行动才掉血。
      for(let j=0;j<cost;j++)if(!spend(1))return a;
      if(event){
        if(event.effect==='heal')r.hp=Math.min(r.maxHp,r.hp+event.value);
        if(event.effect==='mana')r.mana=Math.min(r.maxMana,r.mana+event.value);
        if(event.effect==='damage')r.hp=Math.max(0,r.hp-event.value);
        if(!r.hp)return a;
        continue;
      }
      if(!t){a.exit=1;a.hp=r.hp;break;}
      // 理想用饼时机：进战前缺4点即吃，关主前哪怕只缺1点也吃。问号格实玩未必能预知。
      r.cur=from.id;
      if(cake&&r.hp<r.maxHp&&(r.hp<=r.maxHp-4||t.kind==='gate')){
        a.food=eatFood('meal_peach',cake.uid).hp;
        assert.ok(a.food>0);cake=null;
      }
      r.prev=from.id;r.cur=t.id;r.ring=t.ring;
      Math.random=rng(seed^Math.imul(t.id+1,0x1f1f1f1f));
      const s=startCombat(t),before=r.hp;
      if(s.isBoss&&last){a.arrive=1;a.bossHp=r.hp;}
      a.duels++;battles++;
      while(!s.over){
        assert.ok(s.turn<=100);
        prepareCombatRoll(s);
        const blanks=s.pending.hero.flatMap((d,i)=>d.face.icon||d.face.extra?[]:[i]);
        if(blanks.length&&s.rerollsLeft)rerollCombat(s,blanks);
        if(!spend(BASE.manaCostCombat))return a;
        rollTurn(s);a.turns++;
      }
      const gain=s.victory?(level<0?Math.min(4,r.maxHp-r.hp):recoveryOnClaim()):0;
      a.trace.push(t.defId+' '+s.enemyName+' '+before+'→'+r.hp+(gain?'+'+gain:''));
      if(!s.victory)return a;
      if(s.isBoss&&last)a.beat=1;
      r.hp+=gain;a.healed+=gain;
      if(last)a.last=gain;
    }
    return a;
  }
  function record(label,profile,count,plan,a,prior,zero){
    for(const group of ['全部',count+'战',profile]){
      const key=[label,group,plan].join(',');
      if(!rows.has(key))rows.set(key,{n:0,count:0,exit:0,arrive:0,bossHp:0,beat:0,hp:0,healed:0,last:0,ate:0,food:0,exhaust:0,duels:0,turns:0,better:0,worse:0,paired:0,extra:0});
      const row=rows.get(key);
      row.n++;row.count+=count;row.ate+=+(a.food>0);
      for(const field of ['exit','hp','arrive','bossHp','beat','healed','last','food','exhaust','duels','turns'])row[field]+=a[field];
      if(prior){row.better+=+(a.exit>prior.exit);row.worse+=+(a.exit<prior.exit);}
      if(a.arrive&&zero.arrive){row.paired++;row.extra+=a.bossHp-zero.bossHp;}
    }
  }
  for(const [task,label,path] of routes){
    if(compare&&task!==6)continue;
    if(budget&&![3,4,6].includes(task))continue;
    const ring=task<3?0:task<5?1:2;
    let example=false;
    for(let i=0;i<(policies?records.length:n*profiles.length);i++){
      const j=Math.floor(i/profiles.length),p=i%profiles.length;
      const arts=[cloud[j%4],inner[(j>>2)%4]].slice(0,ring);
      const save=G.save=structuredClone(base);
      save.unlockedRing=ring;save.runs=task;save.story.done=tasks.slice(0,task);
      save.exploredTiles[map.id]=[...map.mainStory.paths.errand];
      Object.assign(save.upgrades,{health:ring===2?2:1,rare:ring?2:1,mana:ring,technique:arts.length,cooking:1});
      save.techniques=save.unlockedTechniques=arts;
      const boardSeed=911273+ring*1000003+i,combatSeed=Math.imul(boardSeed+1,0x27d4eb2d);
      Math.random=rng(boardSeed);
      const r=instantiateBoard(label==='石狮连仙鹤'?0:ring);
      r.maxRing=ring;
      assert.deepEqual(activeTechniques().map(x=>x.id),arts);
      r.equipped=Object.fromEntries(slots.map((slot,k)=>{
        const id='ty_'+profiles[p][k]+'_'+slot+(ring+1);
        assert.ok(ITEM_MAP[id]);return [slot,makeItem(id)];
      }));
      Math.random=rng(boardSeed^0x53a9241d);
      const travel=itinerary(r,path,task,boardSeed),count=travel.filter(x=>x.t).length;
      const names=profiles[p].filter((x,k,a)=>a.indexOf(x)===k).join('+');
      if(policies){
        // 保留前一段已领悟心法和修行，出发装备仍用同一批固定样本。灵力按实际修行值。
        const h=records[i][task-1];
        const priority=profiles[p].map(x=>'art_'+x);
        const score=x=>priority.includes(x)?priority.indexOf(x):10;
        save.unlockedTechniques=save.techniques=[...h.known].sort((a,b)=>score(a)-score(b));
        let before;
        for(const name of purchasing){
          const build=h[name==='旧4'?'推迟调息':name];
          for(const key of Object.keys(base.upgrades))save.upgrades[key]=build[key];
          r.techniques=save.techniques.slice(0,save.upgrades.technique);
          r.maxHp=startingHp();r.maxMana=startingMana();
          const a=trip(r,travel,combatSeed,name==='旧4'?-1:build.recovery,false);
          before??=a;
          record(label,i<n?'全开':'半开',count,name,a,before,before);
        }
        continue;
      }
      if(budget){
        // 云桥首次到访：仅有强身一、练剑一、调息一和一份云絮。
        // 灵台：两门轮换心法，拥有第三本时优先补武器或衣服对应心法，否则按列表补第一本。
        const early=ring===1;
        const third=[...profiles[p].map(x=>'art_'+x),...cloud,...inner].find(x=>!arts.includes(x));
        const known=early?[]:[...arts,third];
        const options=early?['','recovery','health']:['','recovery','rare','technique'];
        let before;
        for(const option of options){
          save.materials=early?14:32;
          save.stock=early?{2:1}:{3:3,4:1};
          save.unlockedTechniques=save.techniques=known;
          Object.assign(save.upgrades,{recovery:early?1:3,health:early?1:2,rare:early?1:2,technique:early?0:2});
          r.active=false;
          if(option)assert.ok(payUpgrade(option),option);
          r.active=true;
          r.techniques=known.slice(0,save.upgrades.technique);
          r.maxHp=startingHp();
          const a=trip(r,travel,combatSeed,save.upgrades.recovery,false);
          before??=a;
          record(label,names,count,option||'保持',a,before,before);
        }
        continue;
      }
      const results=[0,1,2,3,4,-1].map(l=>trip(r,travel,combatSeed,l,false));
      assert.deepEqual(results[4],results[5],'旧公式应与调息4逐场相同');
      for(let l=0;l<results.length;l++){
        const a=results[l],prior=results[l-1];
        if(prior)assert.ok(a.exit>=prior.exit);
        if(count<=1&&!a.exhaust)assert.equal(a.exit,results[0].exit);
        record(label,names,count,l===5?'旧4':l,a,prior,results[0]);
      }
      if(events)continue;
      for(const l of [0,1,2]){
        const a=trip(r,travel,combatSeed,l,true);
        assert.ok(a.exit>=results[l].exit);
        record(label,names,count,l+'+饼',a,results[l],results[0]);
      }
      if(!example&&!results[0].exit&&results[1].exit&&results[0].arrive&&!results[0].exhaust){
        example=true;
        for(const l of [0,1,2,4])examples.push([label,boardSeed,names,arts.join('+'),l,results[l].trace.join(' / '),results[l].exit]);
      }
    }
    const plans=policies?purchasing:budget?(ring===1?['保持','recovery','health']:['保持','recovery','rare','technique']):[0,1,2,3,4,'0+饼','1+饼','2+饼'];
    console.log(label,(events?plans.slice(0,5):plans).map(plan=>{
      const a=rows.get(label+',全部,'+plan);
      return (a.exit/a.n*100).toFixed(2);
    }).join(' '));
  }
  const avg=(a,b,m=1)=>b?(m*a/b).toFixed(3):'';
  const lines=['路线,分组,调息,出发,计划场均,撤离,撤离率%,进关数,进关率%,关前血,击败关主数,撤离余血,每趟总回,其中末战,其中非末战,用饼率%,每趟饼回血,枯竭扣血趟数,实战总场,回合总数,较上级或无饼多过,少过,与0共同进关数,共同进关多带血'];
  for(const [key,a] of rows)lines.push([key,a.n,avg(a.count,a.n),a.exit,avg(a.exit,a.n,100),a.arrive,avg(a.arrive,a.n,100),avg(a.bossHp,a.arrive),a.beat,avg(a.hp,a.exit),avg(a.healed,a.n),avg(a.last,a.n),avg(a.healed-a.last,a.n),avg(a.ate,a.n,100),avg(a.food,a.n),a.exhaust,a.duels,a.turns,a.better,a.worse,a.paired,avg(a.extra,a.paired)].join(','));
  const csv=(file,data)=>{
    const url=new URL(file,import.meta.url),text='\uFEFF'+data.join('\r\n')+'\r\n';
    if(!compare&&existsSync(url)){
      const canonical=n===(policies?1024:256);
      if(canonical)assert.ok(readFileSync(url,'utf8')===text,'与历史 '+file+' 不一致');
      console.log(canonical?'历史 '+file+' 逐字一致。':'仅试跑，保留历史 '+file+'。');
      return;
    }
    writeFileSync(url,text);
    console.log('写出',file,data.length-1,'行。');
  };
  if(budget)lines[0]=lines[0].replace('调息','新增修行').replace('较上级或无饼','较保持').replace('与0','与保持');
  if(policies){
    const reference=compare?'旧舍利调息优先':'推迟调息';
    lines[0]=lines[0].replace('调息','购买策略').replace('较上级或无饼','较'+reference).replace('与0','与'+reference);
  }
  csv(compare?'调息新配方-白虎.csv':policies?'policies.csv':budget?'budget.csv':events?'events.csv':'routes.csv',lines);
  if(!budget&&!events&&!policies)csv('examples.csv',['路线,地图种子,流派,心法,调息,逐场入战→胜负后气血+调息,是否撤离',...examples.map(a=>a.join(','))]);
  console.log({trips,battles});
}finally{
  Math.random=original;
  await server.close();
}
