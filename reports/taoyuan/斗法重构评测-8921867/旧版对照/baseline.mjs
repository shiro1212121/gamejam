/** Rebuild the pre-refactor engine in memory; no checkout, no browser storage, no source edits. */
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {posix} from 'node:path';
import {createRequire} from 'node:module';

const revision='b235a64f9837aafe43ba300594f4828de7f4b750';
const samples=Number(process.argv[2]||2000);
assert(Number.isSafeInteger(samples)&&samples>0);
const sets=Number(process.argv[3]||1000);
assert(Number.isSafeInteger(sets)&&sets>0);
const root=fileURLToPath(new URL('../../../../',import.meta.url));
const requireFromVite=createRequire(createRequire(import.meta.url).resolve('vite'));
const {build}=requireFromVite('esbuild');
const git=(args,input)=>execFileSync('git',args,{cwd:root,input,maxBuffer:32*1024*1024});
const files=git(['ls-tree','-r','--name-only',revision,'--','src']).toString().trim().split('\n').filter(p=>/\.(ts|json)$/.test(p));
const packed=git(['cat-file','--batch'],files.map(p=>revision+':'+p+'\n').join(''));
const source=new Map();
let cursor=0;
for(const file of files){
  const line=packed.indexOf(10,cursor);
  const [,kind,size]=packed.subarray(cursor,line).toString().split(' ');
  assert.equal(kind,'blob',file);
  cursor=line+1;
  source.set(file,packed.subarray(cursor,cursor+Number(size)));
  cursor+=Number(size)+1;
}
const bundle=await build({
  stdin:{contents:[
    'export {STYLES,ITEM_MAP,ENEMY_MAP,UPGRADE_DEFS} from "./src/config"',
    'export {G,makeItem,startingHp} from "./src/state"',
    'export {instantiateBoard} from "./src/board"',
    'export {startCombat,prepareCombatRoll,rerollCombat,rollTurn} from "./src/combat"',
    'export {recoveryOnClaim} from "./src/progression"',
    'export {qualityId} from "./src/data/chestRules"',
  ].join(';\n')},
  write:false,bundle:true,format:'cjs',platform:'node',target:'node18',
  define:{'import.meta.env.BASE_URL':'"/"'},
  plugins:[{name:'from-git',setup(api){
    api.onResolve({filter:/^\./},({path,importer})=>{
      const file=posix.normalize(posix.join(posix.dirname(importer),path));
      const resolved=source.has(file)?file:file+'.ts';
      assert(source.has(resolved),resolved);
      return {path:resolved,namespace:'git'};
    });
    api.onLoad({filter:/.*/,namespace:'git'},({path})=>({
      contents:source.get(path),loader:path.endsWith('.json')?'json':'ts'
    }));
  }}],
});
const engine={exports:{}};
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
new Function('module','exports',bundle.outputFiles[0].text)(engine,engine.exports);
const {STYLES,ITEM_MAP,ENEMY_MAP,UPGRADE_DEFS,G,makeItem,startingHp,instantiateBoard,startCombat,
  prepareCombatRoll,rerollCombat,rollTurn,qualityId,recoveryOnClaim}=engine.exports;

function stream(seed){
  return ()=>{
    seed=(seed+0x6d2b79f5)|0;
    let x=Math.imul(seed^(seed>>>15),1|seed);
    x^=x+Math.imul(x^(x>>>7),61|x);
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}

function outfit(id,grade,level){
  G.run.equipped=Object.fromEntries(['weapon','armor','trinket','shoes'].map(slot=>{
    const key=qualityId('ty_'+id+'_'+slot+grade,level);
    const def=ITEM_MAP[key];
    assert(def&&def.styleId===id&&def.grade===grade&&def.slot===slot&&def.lootLevel===level,key);
    return [slot,makeItem(key)];
  }));
}
function configure(health,rare,full=false,recovery=0){
  for(const u of UPGRADE_DEFS)G.save.upgrades[u.key]=full?u.max:0;
  Object.assign(G.save.upgrades,{health,rare});
  if(!full)G.save.upgrades.recovery=recovery;
  G.save.techniques=[];G.save.unlockedTechniques=[];G.run.techniques=[];
  const maxHp=G.run.maxHp=startingHp();
  assert.equal(maxHp,[20,23,26,30][health]);
  return maxHp;
}
function seed(grade,ring,i){
  Math.random=stream(923917+grade*973+ring*281+Math.imul(i+1,27077));
}
function fight(refId,rare,id,verify){
  const foe=ENEMY_MAP[refId];
  const s=startCombat({refId,ring:foe.ring,kind:foe.boss?'gate':'enemy'});
  if(verify){
    assert.equal(s.foeId,refId);
    assert.equal(s.enemyName,(foe.elite?'精英·':'')+foe.name);
    assert.equal(s.techniqueNames.length,0);
    assert.equal(s.styles.length,1);
    assert.equal(s.styles[0].pieces,4);
    assert.equal(s.styles[0].def.id,id);
    assert.equal(s.rerollsLeft,2+Math.min(2,rare));
  }
  let rounds=0,damage=0;
  while(!s.over&&s.turn<=60){
    prepareCombatRoll(s);
    const blanks=s.pending.hero.flatMap((d,k)=>d.face.icon||d.face.extra?[]:[k]);
    if(blanks.length&&s.rerollsLeft>0)assert(rerollCombat(s,blanks));
    const report=rollTurn(s);
    rounds++;
    damage+=report.counter.loss;
  }
  return {over:s.over,victory:s.victory,rounds,damage};
}
function output(rows,target){
  const header=Object.keys(rows[0]);
  const csv=[header.join(','),...rows.map(row=>header.map(k=>row[k]).join(','))].join('\r\n')+'\r\n';
  writeFileSync(new URL(target,import.meta.url),csv,'utf8');
  console.log(target,rows.reduce((n,r)=>n+r.samples,0),'组，超时',rows.reduce((n,r)=>n+r.stalls,0));
}
const bench=[];
for(const level of [1,3]){
  for(const full of [false,true])
    bench.push({refId:'ty_foe_c22',grade:4,level,health:full?3:0,rare:full?3:0,injury:0,full});
  for(const [ring,ids] of [
    ['ty_foe_a19','ty_guard_bell'],['ty_foe_b21','ty_guard_whistle'],['ty_foe_c22','ty_guard_roll'],
  ].entries())for(const refId of ids)
    bench.push({refId,grade:ring+1,level,health:ring===2?2:1,rare:ring===0?1:2,injury:6,full:false});
}
const original=Math.random;
const rows=[];
try{
  Math.random=stream(2301);
  const run=instantiateBoard(0);
  assert(run.active&&G.run===run);
  assert.equal(STYLES.length,8);
  for(const {refId,grade,level,health,rare,injury,full} of bench){
    const foe=ENEMY_MAP[refId],ring=foe.ring;
    assert(foe.boss||foe.elite);
    const maxHp=configure(health,rare,full),hp=maxHp-injury;
    const out=[];
    for(const {id,name} of STYLES){
      outfit(id,grade,level);
      let wins=0,turns=0,loss=0,remaining=0,quick=0,stalls=0;
      for(let i=0;i<samples;i++){
        seed(grade,ring,i);
        run.hp=hp;
        const s=fight(refId,rare,id,!i);
        const {rounds,damage}=s;
        loss+=damage;
        if(!s.over)stalls++;
        if(s.victory){wins++;if(rounds===1)quick++}
        turns+=rounds;
        remaining+=run.hp;
      }
      const f=n=>+(n/samples).toFixed(5);
      rows.push({refId,grade,level,ring,hp,maxHp,rare,id,name,samples,wins,win:f(wins*100),
        turns:f(turns),loss:f(loss),remaining:f(remaining),quick:f(quick*100),stalls});
      out.push(name+' '+f(wins*100)+'%');
    }
    console.log(foe.name,grade+'阶'+(level===1?'白':'蓝'),hp+'/'+maxHp,out.join('  '));
  }

  output(rows,samples===2000?'baseline.csv':'baseline-'+samples+'.csv');

  const segments=[
    ['ty_foe_a17','ty_guard_bell','ty_foe_a19'],
    ['ty_foe_b5','ty_guard_whistle','ty_foe_b21'],
    ['ty_foe_c19','ty_guard_roll','ty_foe_c22'],
  ];
  const routes=[];
  for(const [ring,refs] of segments.entries()){
    const grade=ring+1,rare=ring===0?1:2,recovery=ring;
    const maxHp=configure(ring===2?2:1,rare,false,recovery);
    for(const ref of refs)assert.equal(ENEMY_MAP[ref].ring,ring);
    for(const level of [1,3])for(const {id,name} of STYLES){
      outfit(id,grade,level);
      let wins=0,reached=0,hpSum=0,stalls=0;
      for(let i=0;i<sets;i++){
        seed(grade,ring,i);
        run.hp=maxHp;
        for(const [step,refId] of refs.entries()){
          if(step===2){reached++;hpSum+=run.hp}
          const s=fight(refId,rare,id,!i);
          if(!s.over)stalls++;
          if(!s.victory)break;
          if(step===2)wins++;
          else{
            const amount=recoveryOnClaim();
            assert.equal(amount,Math.min(recovery,maxHp-run.hp));
            run.hp+=amount;
          }
        }
      }
      assert(wins<=reached&&reached<=sets);
      routes.push({ring,grade,level,maxHp,rare,recovery,id,name,samples:sets,reached,
        entryHp:reached?+(hpSum/reached).toFixed(5):'',wins,win:+(100*wins/sets).toFixed(5),stalls});
    }
  }
  output(routes,sets===1000?'route.csv':'route-'+sets+'.csv');
}finally{
  Math.random=original;
}
