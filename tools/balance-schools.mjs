/** 固定随机种子，加载实际战斗模块。不访问玩家存档。node tools/balance-schools.mjs 512 */
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const args=process.argv.slice(2).filter(a=>a!=='--swaps');
const samples=Number(args[0]||256);
assert.ok(Number.isSafeInteger(samples)&&samples>0);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const original=Math.random;
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
function stream(seed){
  return ()=>{
    seed=(seed+0x6d2b79f5)|0;
    let x=Math.imul(seed^(seed>>>15),1|seed);
    x^=x+Math.imul(x^(x>>>7),61|x);
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}
try {
  const {ITEM_MAP,STYLES,ENEMY_MAP,DUEL,CONFIG}=await load('config');
  const {validateConfig}=await load('data/validate');
  assert.deepEqual(validateConfig(CONFIG).filter(v=>v.level==='error'),[]);
  const {G,makeItem}=await load('state');
  const {instantiateBoard}=await load('board');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn}=await load('combat');
  const {qualityId}=await load('data/chestRules');
  Math.random=stream(2301);
  const run=instantiateBoard(0),u=G.save.upgrades;
  // 单件比较与三阶蓝装基线共用战斗种子。散件另用固定的抽装序列，不挪动战斗随机数。
  const swaps=['穿金武','穿金衣','献金武','献金衣','换踏星履','散件'];
  const cases=process.argv.includes('--swaps')?swaps.map(k=>[3,3,2,20,k]):[
    [1,1,0,17],[1,3,0,17],[1,5,0,17],[2,1,1,17],[2,3,1,17],[2,5,1,17],
    [3,1,2,20],[3,3,2,20],[3,5,2,20],
    [4,1,2,20],[4,3,2,20],[4,5,2,20],[4,5,3,30],
    [3,3,2,20,'器灵'],[4,5,3,30,'器灵'],[4,5,2,20,'红武'],[4,5,2,20,'红衣'],
  ];
  const rows=[],slots=['weapon','armor','trinket','shoes'];
  for(const [grade,level,ring,hp,variant='空槽']of cases){
    const dummy=ring===3;
    const refId=['ty_foe_a19','ty_foe_b21','ty_foe_c22','dummy'][ring];
    const tile={kind:'gate',ring:Math.min(ring,2),refId};
    const label=`${grade}阶${['','白','','蓝','','金'][level]} / ${dummy?'练功桩':ENEMY_MAP[refId].name} · ${variant}`;
    u.rare=dummy?3:ring===0?1:2;
    run.maxHp=dummy?30:ring===2?26:23;
    const spiritSlots=variant==='器灵'?['weapon','armor']:variant==='献金武'?['weapon']:variant==='献金衣'?['armor']:[];
    u.technique=spiritSlots.length;
    const group=[];
    for(const {id,name} of STYLES){
      const equipped=spiritSlots.map(slot=>`ty_${id}_${slot}${grade}`);
      const offStyle=STYLES.filter(t=>t.id!==id);
      const pick=stream(911077);
      run.techniques=G.save.techniques=G.save.unlockedTechniques=equipped;
      const outfit=()=>Object.fromEntries(slots.map(slot=>{
        const red=variant==='红武'&&slot==='weapon'||variant==='红衣'&&slot==='armor';
        const gold=variant==='穿金武'&&slot==='weapon'||variant==='穿金衣'&&slot==='armor';
        const style=variant==='散件'&&slot!=='weapon'?offStyle[Math.floor(pick()*offStyle.length)].id:
          variant==='换踏星履'&&slot==='shoes'?'avatar':id;
        const key=qualityId(`ty_${style}_${slot}${grade}`,red?6:gold?5:level);
        assert.ok(ITEM_MAP[key],key);
        return [slot,makeItem(key)];
      }));
      let wins=0,turns=0,loss=0,rolled=0,burn=0,first=0,received=0,entered=0,gained=0,stalls=0;
      let peak=0,capped=0,quick=0,dice=0;
      for(let i=0;i<samples;i++){
        if(i===0||variant==='散件')run.equipped=outfit();
        Math.random=stream(923917+grade*973+ring*281+Math.imul(i+1,27077));
        run.hp=hp;
        const s=startCombat(tile,dummy);
        let seen=false,rounds=0,held=s.rerollsLeft;
        if(i===0){
          dice=s.dice.length;
          assert.equal(s.dice.filter(d=>d.spirit).length,equipped.length);
        }
        while(!s.over&&s.turn<=60){
          prepareCombatRoll(s);
          // 每轮最多一次，优先所有空面。降神时也重投单神符，有机会变为多重神符。
          const blanks=s.pending.hero.flatMap((d,j)=>!d.face.icon||d.face.icon==='divine'&&d.face.value===1?[j]:[]);
          if(blanks.length&&rerollCombat(s,blanks))rolled++;
          const r=rollTurn(s);
          assert.ok(r&&r.strike.loss>=0&&r.counter.loss>=0&&s.rerollsLeft<=DUEL.rerollCap);
          if(r.turn===1)first+=r.strike.raw;
          rounds++;turns++;
          peak=Math.max(peak,s.rerollsLeft);
          held=Math.max(held,s.rerollsLeft);
          loss+=r.counter.loss;
          burn+=r.hits.filter(x=>x.kind==='poison').reduce((t,v)=>t+v.impact.raw,0);
          received+=r.counter.absorbed;
          gained+=(r.rerollGain||0)+(s.opening.rerolls||0)+Number(s.refund||false);
          if(r.entered)seen=true;
        }
        if(s.victory&&rounds===1)quick++;
        if(held>=DUEL.rerollCap)capped++;
        if(!s.over)stalls++;
        if(s.victory)wins++;
        if(seen)entered++;
      }
      const f=n=>+(n/samples).toFixed(2);
      group.push({label,id,name,grade,level,ring,variant,hp,samples,dice,wins,win:f(wins*100),turns:f(turns),loss:f(loss),first:f(first),
        blocked:f(received),retries:f(rolled),gained:f(gained),burn:f(burn),divine:f(entered*100),quick:f(quick*100),peak,capped:f(capped*100),stalls});
    }
    rows.push(...group);
    console.log(label,group.map(r=>r.name+' '+r.win+'%').join('  '));
  }
  if(args[1])writeFileSync(args[1],JSON.stringify(rows,null,2)+'\n');
} finally {
  Math.random=original;
  await server.close();
}
