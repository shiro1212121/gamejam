/**
 * 从仓库根目录运行 node reports/taoyuan/八流派强度评估-b235a64/evaluate.mjs <分组> <每格样本>
 * 不读写玩家存档。调用当前游戏的战斗与修行代码，不复制伤害公式或重写骰面。
 */
import {createServer} from 'vite';
import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const mode=process.argv[2]||'main', n=Number(process.argv[3]||4096);
assert.ok(Number.isSafeInteger(n)&&n>0&&n%16===0);
const out=name=>new URL(name,import.meta.url);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const original=Math.random;
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};

// 相同对手、回合、样本号在每一套构筑下使用相同基础骰序列。
// 独立骰流避免玩家的追投、神骰和重投改变下一轮敌人的手气。
function mix(x){
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
function stream(seed){
  return ()=>{
    seed=(seed+0x6d2b79f5)|0;
    let v=Math.imul(seed^(seed>>>15),1|seed);
    v^=v+Math.imul(v^(v>>>7),61|v);
    return ((v^(v>>>14))>>>0)/4294967296;
  };
}
function shared(seed,count){
  const hero=stream(mix(seed^0xd1572ed3)),foe=stream(mix(seed^0x44b8451d));
  Math.random=()=>count-->0?hero():foe();
}
try{
  const {BASE,STYLES,ITEM_MAP,ENEMY_MAP,TECHNIQUE_MAP,activeMap}=await load('config');
  const {G,makeItem,startingHp,activeTechniques}=await load('state');
  const {instantiateBoard,combatDicePool}=await load('board');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn,previewCombatRoll}=await load('combat');
  const {nextDice}=await load('schools');
  const {qualityId}=await load('data/chestRules');
  const {ChestRoll}=await load('chestRoll');
  const {makeChest,openTileChest}=await load('loot');
  const {recoveryOnClaim,victoryRecovery}=await load('progression');
  assert.equal(BASE.manaCostCombat,0);
  Math.random=stream(1331);
  const run=instantiateBoard(0), u=G.save.upgrades;
  run.bag=[];
  const bosses=['ty_foe_a19','ty_foe_b21','ty_foe_c22'];
  const elites=['ty_guard_bell','ty_guard_whistle','ty_guard_roll'];
  const regular=bosses.map((_,r)=>activeMap().tiles.filter(t=>t.kind==='enemy'&&ENEMY_MAP[t.refId].ring===r&&!ENEMY_MAP[t.refId].elite)
    .map(t=>[t.refId,...t.enemyVariants||[]]));
  for(const pools of regular)assert.deepEqual(pools.map(a=>a.length).sort(),[2,3]);
  const slots=['weapon','armor','shoes','trinket'];
  const cloud=['art_counter','art_combo','art_crit','art_ward'];
  const deep=['art_poison','art_avatar','art_fortune','art_seal'];
  const arts=[...cloud,...deep];
  const pairs=arts.flatMap((a,i)=>arts.slice(i+1).map(b=>[a,b]));
  const rows=[], t0=Date.now();
  let battles=0,turns=0;
  const rings=['桃溪','云桥','灵台'];
  const quant=(a,q)=>a.sort((a,b)=>a-b)[Math.ceil(a.length*q)-1]??0;
  const label=a=>a.map(x=>TECHNIQUE_MAP[x].name).join('＋');
  const getArts=(r,pick,style,i)=>pick==='route'?[[],[cloud[i%4]],[cloud[i%4],deep[(i>>2)%4]]][r]:
    pick==='own'?[style.techniqueId]:pick||[];
  const seed0=mode==='final'?0xb5fb3e2d:mode==='ceiling'?0xddc01935:0xd0c2d5c2;
  const triples=pairs.flatMap(([a,b])=>arts.slice(arts.indexOf(b)+1).map(c=>[a,b,c]));
  const winningArts=(file,style,r,k=0)=>{
    const table=readFileSync(out(file+'.csv'),'utf8').trim().replace(/^\uFEFF/,'').split(/\r?\n/);
    const header=table.shift().split(',');
    const ranked=table.map(line=>Object.fromEntries(line.split(',').map((x,i)=>[header[i],x])))
      .filter(b=>b.id===style.id&&b.region===rings[r])
      .sort((a,b)=>b.meanHP-a.meanHP||b.win-a.win||a.winTurns-b.winTurns);
    return ranked[k].arts.split('＋').map(name=>arts.find(x=>TECHNIQUE_MAP[x].name===name));
  };
  const events={combo:[4,0,'bento'],crit:[4,2,'bell'],ward:[2,0,'pot'],counter:[2,1,'spring'],
    poison:[3,3,'pickle'],seal:[3,1,'shadow'],fortune:[4,2,'fish'],avatar:[4,3,'moon']};
  // 只用当前公开的点数和六面分布。未出的追投按界面的保底预览，不查看乱数。
  // 一轮最多一批，先补空。无空面时看能否用单骰扭转这次交锋。
  function decide(s,blank){
    const roll=s.pending;
    function value(p){
      const hit=Math.max(0,p.power-p.enemyShield)+p.poison;
      if(hit>=s.enemyHp)return s.enemyHp+9;
      const cost=Math.max(0,p.incoming-p.playerShield);
      return hit-cost-(cost>=run.hp?12:0);
    }
    let best=value(previewCombatRoll(s));
    if(best>=s.enemyHp)return [];
    if(blank.length)return blank;
    best+=0.75;
    let target=[];
    for(let i=0;i<roll.hero.length;i++){
      const die=roll.hero[i].die;
      const hero=roll.hero.slice();
      const pending={...roll,hero,rerolls:roll.rerolls+1};
      const proxy={...s,pending};
      let score=0;
      for(const [index,face] of die.faces.entries()){
        hero[i]={...roll.hero[i],index,face};
        score+=value(previewCombatRoll(proxy));
      }
      score/=die.faces.length;
      if(score>best){best=score;target=[i];}
    }
    return target;
  }
  function measure(style,r,test,opt={}){
    const grade=opt.grade??r+1, quality=opt.quality??1, pieces=opt.pieces??4;
    u.health=opt.health??[1,1,2][r];
    u.rare=opt.rare??[1,2,2][r];
    u.recovery=opt.recovery??r+1;
    run.maxHp=startingHp();
    const start=run.maxHp-(opt.injury??(opt.chain?0:6));
    run.equipped=Object.fromEntries(slots.slice(0,pieces).map((slot,k)=>{
      const base=opt.gear?.[k]||`ty_${style.id}_${slot}${grade}`;
      const id=quality>1?qualityId(base,quality):base;
      assert.ok(ITEM_MAP[id],id);
      return [slot,makeItem(id)];
    }));
    const beforeChest=run.equipped;
    const prototype=opt.chest?activeMap().tiles.find(t=>t.id==='c15'):null;
    let dice=combatDicePool().length;
    const enemy=opt.enemy??bosses[r];
    const residue=[],winLoss=[],winRounds=[];
    let wins=0, rounds=0,wrounds=0, clean=0, hp=0, lost=0, raw=0,guard=0,absorb=0,
      rerolls=0, effects=0, fired=0, first=0, sig=0, gated=0, entered=0, fails=0, initial=0, empty=0;
    for(let i=0;i<n;i++){
      const root=mix(seed0^Math.imul(i+1,0x9e3779b1)^Math.imul(r+1,0x158eb4ad));
      const chosen=getArts(r,opt.arts,style,i);
      G.save.unlockedTechniques=run.techniques=chosen;
      u.technique=chosen.length;
      if(i<16)assert.equal(activeTechniques().length,chosen.length);
      run.hp=start;
      run.mana=20;
      if(opt.chest){
        run.equipped=beforeChest;
        G.save.focus=style.id;
        Math.random=stream(mix(root^0xb66e70dd));
        const chest=makeChest(prototype,activeMap().id,false);
        const roll=new ChestRoll(chest.tier);
        const loot=openTileChest({chest,ring:r},roll.quality);
        const upgrades={};
        for(const {id} of loot){
          const item=ITEM_MAP[id];
          assert.equal(item.styleId,style.id);
          assert.equal(item.grade,4);
          upgrades[item.slot]=makeItem(id);
        }
        assert.ok(upgrades.weapon&&upgrades.armor);
        run.equipped={...beforeChest,...upgrades};
        dice=combatDicePool().length;
        assert.equal(dice,5);
      }
      const pick=pool=>pool[Math.floor(stream(mix(root^0x9764389a^pool.length))()*pool.length)];
      const line=opt.chain?[...regular[r].map(pick),elites[r],bosses[r]]:[enemy];
      let round=0,loss=0,proc=0,won=false;
      for(const [j,id] of line.entries()){
        if(j===line.length-1){gated++;entered+=run.hp;}
        const def=ENEMY_MAP[id];
        assert.equal(def.ring,r);
        const tile={refId:id,ring:r,kind:def.boss?'gate':'enemy'};
        const base=mix(root^Math.imul(j+1,0x74dcb303));
        shared(mix(base^1),dice);
        const s=startCombat(tile);
        battles++;
        if(i<16){
          assert.equal(s.dice.length,dice);
          assert.equal(s.pending.hero.length,dice);
          assert.equal(s.enemyTechnique?.id,def.techniqueId||undefined);
          assert.equal(s.techniqueNames.length,chosen.length);
        }
        if(!i&&!j)initial=s.rerollsLeft;
        while(!s.over){
          if(s.turn>80)throw Error(`超时 ${test} ${style.id} ${id}`);
          const seed=mix(base^s.turn);
          if(!s.pending){
            shared(seed,nextDice(s).length);
            prepareCombatRoll(s);
          }
          const indices=[];
          s.pending.hero.forEach(({face},k)=>{if(!face.icon&&!face.extra)indices.push(k);});
          Math.random=stream(mix(seed^0x385b76ad));
          if(s.rerollsLeft>0&&opt.policy!=='none'){
            const chosen=opt.policy==='read'?decide(s,indices):indices;
            if(chosen.length)assert.ok(rerollCombat(s,chosen));
          }
          Math.random=stream(mix(seed^0xa0a5b2d1));
          const a=rollTurn(s);
          const b=a.breakdown;
          turns++;round++;
          loss+=a.counter.loss;
          raw+=a.strike.raw;guard+=a.counter.guard;absorb+=a.counter.absorbed;
          rerolls+=a.rerolls;
          if(a.signature&&a.counter.acted)sig++;
          if(!a.strike.loss&&!a.venom?.loss)empty++;
          const delta=style.id==='combo'?b.comboChases:style.id==='crit'?b.critChases:
            style.id==='ward'?b.converted:style.id==='poison'?a.venom?.loss:
            style.id==='seal'?a.foe.filter(d=>d.sealed).length:
            style.id==='avatar'?Number(a.hero.some(d=>d.divine)):
            b.attack.find(x=>x.name===(style.id==='fortune'?'运势':'还击'))?.value;
          if(delta){proc+=delta;if(s.turn===1)first++;}
        }
        won=s.victory;
        if(!won)break;
        if(j<line.length-1)run.hp+=recoveryOnClaim();
      }
      if(won){
        wins++;wrounds+=round;winRounds.push(round);
        winLoss.push(loss);hp+=run.hp;
        if(!loss)clean++;
      }else fails++;
      if(proc>0)fired++;
      residue.push(run.hp);
      lost+=loss;rounds+=round;effects+=proc;
    }
    const avg=(x,y=n)=>y?+(x/y).toFixed(5):0;
    const pct=x=>avg(x*100);
    assert.equal(wins+fails,n);
    const row={
      test,region:rings[r],enemy:opt.chain?'常规×2＋精英＋关主':ENEMY_MAP[enemy].name,
      style:style.name,id:style.id,grade:opt.chest?'武衣4鞋饰3':grade,quality:opt.chest?'七骰实掷':quality,pieces,dice,hp:start,practice:u.rare,recovery:opt.chain?victoryRecovery():0,
      arts:opt.arts==='route'?['无','云桥四选一','两区各一门'][r]:label(getArts(r,opt.arts,style,0))||'无',
      policy:opt.policy||'blank',n,wins,win:pct(wins),perfect:pct(clean),reach:pct(gated),entry:avg(entered,gated),
      meanHP:avg(hp),p10HP:quant(residue,0.1),loss:avg(lost),winLoss:avg(winLoss.reduce((a,b)=>a+b,0),wins),
      p90Loss:quant(winLoss,0.9),rounds:avg(rounds),winTurns:avg(wrounds,wins),p90Turns:quant(winRounds,0.9),
      damage:avg(raw,rounds),guard:avg(guard,rounds),blocked:avg(absorb,rounds),zeroDamage:avg(100*empty,rounds),
      initial:opt.arts==='route'&&r===2?'4~5':initial,rerolls:avg(rerolls),special:avg(effects),activated:pct(fired),
      firstRound:opt.chain?'':pct(first),signatures:avg(sig)
    };
    rows.push(row);
    return row;
  }
  assert.equal(STYLES.length,8);
  for(const style of STYLES){
    for(const r of [0,1,2]){
      const route=r?'route':[];
      if(mode==='main'||mode==='check'){
        measure(style,r,'白装无心法');
        if(r)measure(style,r,'区域心法',{arts:route});
        measure(style,r,'四连战',{arts:route,chain:true});
        if(r===2)measure(style,r,'本门心法',{arts:'own'});
        measure(style,r,'两件套',{pieces:2});
        measure(style,r,'蓝装',{arts:route,quality:3});
      }else if(mode==='controls'){
        measure(style,r,'只穿武器',{pieces:1});
        measure(style,r,'满血',{injury:0,arts:route});
        measure(style,r,'不重投',{policy:'none',arts:route});
        measure(style,r,'武衣加防具',{gear:[null,null,`ty_ward_shoes${r+1}`,`ty_counter_trinket${r+1}`]});
        measure(style,r,'满练剑',{rare:3,arts:route});
        measure(style,r,'四战无恢复',{arts:route,recovery:0,chain:true});
        if(r===2){
          measure(style,r,'四阶白装',{grade:4,arts:route});
          measure(style,r,'四阶红装',{grade:4,quality:6,arts:route});
          measure(style,r,'四阶无心法',{grade:4});
        }
      }else if(mode==='foes'){
        for(const enemy of [...regular[r].flat(),elites[r]])
          measure(style,r,enemy===elites[r]?'精英':'普通',{enemy,arts:route});
      }else if(mode==='scan'){
        if(r===2)for(const pair of pairs)measure(style,r,'双心法初筛',{arts:pair});
        if(r===1)for(const a of cloud)measure(style,r,'云桥单心法',{arts:[a]});
      }else if(mode==='final'){
        if(!r)continue;
        for(let k=0;k<3;k++)
          measure(style,r,'独立复测'+(k+1),{arts:winningArts('scan',style,r,k)});
      }else if(mode==='gear'){
        const [grade,idx,slug]=events[style.id];
        if(r===Math.min(grade-1,2)){
          const gear=[];
          gear[idx]='ty_story_'+slug;
          assert.equal(ITEM_MAP[gear[idx]].slot,slots[idx]);
          assert.equal(ITEM_MAP[gear[idx]].styleId,style.id);
          measure(style,r,'奇遇专属',{arts:route,grade,gear});
        }
        if(r===0){
          measure(style,r,'未修行',{rare:0,health:0});
          measure(style,r,'初试两件',{rare:0,health:0,pieces:2,injury:0});
        }
        measure(style,r,'绿装',{arts:route,quality:2});
        if(r===2){
          const favored=winningArts('scan',style,r);
          for(const [idx,name] of ['只换四阶武器','只换四阶衣服','只换四阶鞋子'].entries()){
            const gear=[];
            gear[idx]=`ty_${style.id}_${slots[idx]}4`;
            measure(style,r,name,{arts:route,gear});
          }
          measure(style,r,'四阶蓝装',{grade:4,quality:3,arts:route});
          measure(style,r,'三阶红装',{quality:6,arts:route});
          measure(style,r,'四阶定向',{grade:4,arts:favored});
          measure(style,r,'三阶定向蓝装',{quality:3,arts:favored});
          measure(style,r,'四阶定向蓝装',{grade:4,quality:3,arts:favored});
        }
      }else if(mode==='triples'){
        if(r===2)for(const triple of triples)
          measure(style,r,'三心法初筛',{grade:4,quality:3,health:3,rare:3,arts:triple});
      }else if(mode==='ceiling'){
        if(r===2){
          const fixed={grade:4,quality:3,health:3,rare:3};
          for(let k=0;k<3;k++)
            measure(style,r,'三心法复测'+(k+1),{...fixed,arts:winningArts('triples',style,r,k)});
          measure(style,r,'满修常规',{...fixed,arts:'route'});
          measure(style,r,'满修三阶',{...fixed,grade:3,arts:winningArts('triples',style,r)});
          measure(style,r,'满修红装',{...fixed,quality:6,arts:winningArts('triples',style,r)});
        }
      }else if(mode==='strategy'){
        measure(style,r,'看局面',{arts:route,policy:'read'});
        measure(style,r,'同样本只补空',{arts:route});
        if(r===2){
          const favored=winningArts('scan',style,r);
          measure(style,r,'定向看局面',{arts:favored,policy:'read'});
          measure(style,r,'定向只补空',{arts:favored});
          measure(style,r,'四阶看局面',{grade:4,arts:route,policy:'read'});
          measure(style,r,'四阶只补空',{grade:4,arts:route});
        }
      }else if(mode==='quality'){
        if(r===2)for(const quality of [1,2,3]){
          for(const policy of ['none','blank','read']){
            measure(style,r,'品质'+quality+'-'+policy,{arts:route,quality,policy});
          }
        }
      }else if(mode==='access'){
        if(r===1){
          measure(style,r,'云桥本门对照',{arts:'own'});
          measure(style,r,'云桥续航对照',{arts:'own',chain:true});
          measure(style,r,'云桥常规续航',{arts:route,chain:true});
        }
        if(r===2){
          measure(style,r,'定向箱武衣',{arts:route,chest:true});
          measure(style,r,'定向箱武衣连战',{arts:route,chest:true,chain:true});
          measure(style,r,'三阶武衣连战',{arts:route,chain:true});
          measure(style,r,'四阶武衣连战',{grade:4,arts:route,chain:true});
          measure(style,r,'三阶两门定向连战',{arts:winningArts('scan',style,r),chain:true});
        }
      }else throw Error(mode);
    }
    console.log(mode,style.name,battles,'场',turns,'回合',((Date.now()-t0)/1000).toFixed(1)+'s');
  }
  if(mode!=='check'){
    const csv=[Object.keys(rows[0]),...rows.map(row=>Object.values(row))];
    assert.ok(csv.flat().every(v=>typeof v==='string'?!/[,\n"]/.test(v):Number.isFinite(v)));
    writeFileSync(out(mode+'.csv'),'\uFEFF'+csv.map(row=>row.join(',')).join('\n')+'\n');
  }else console.table(rows.filter(x=>x.test==='白装无心法').map(({style,enemy,dice,hp,win,winTurns,activated})=>({style,enemy,dice,hp,win,winTurns,activated})));
}finally{
  Math.random=original;
  await server.close();
}
