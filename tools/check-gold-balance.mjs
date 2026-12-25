/** 在项目根目录运行 node tools/check-gold-balance.mjs live 4000 [结果.csv]。
 * before 和 beforeTiger 读取 8921867，live / tiger / stages / bridge / policy / quality / growth 读取当前工作区。
 * 战斗入口、装备和器灵均走游戏模块，不访问玩家存档，不重复发奖。
 */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {posix} from 'node:path';
const [job='live',count='4000',target]=process.argv.slice(2);
const samples=Number(count);
assert(Number.isSafeInteger(samples)&&samples>0);
const lib=createRequire(createRequire(import.meta.url).resolve('vite'));
const {build}=lib('esbuild');
const baseline='8921867a8091b09c8e4af43e46b7508923a0c8b7';
const old=job==='before'||job==='beforeTiger';
function fromGit(){
 const git=(args,input)=>execFileSync('git',args,{input,maxBuffer:32*1024*1024});
 const files=git(['ls-tree','-r','--name-only',baseline,'--','src']).toString().trim().split('\n').filter(p=>/\.(ts|json)$/.test(p));
 const packed=git(['cat-file','--batch'],files.map(p=>baseline+':'+p+'\n').join(''));
 const source=new Map();
 let cursor=0;
 for(const file of files){
  const end=packed.indexOf(10,cursor);
  const [,type,size]=packed.subarray(cursor,end).toString().split(' ');
  assert.equal(type,'blob');
  cursor=end+1;
  const code=packed.subarray(cursor,cursor+Number(size)).toString('utf8');
  source.set(file,code);
  cursor+=Number(size)+1;
 }
 return {name:'git',setup(api){
  api.onResolve({filter:/^\./},({path,importer})=>{
   const p=posix.normalize(posix.join(posix.dirname(importer),path));
   const resolved=source.has(p)?p:p+'.ts';
   assert(source.has(resolved),resolved);
   return {path:resolved,namespace:'git'};
  });
  api.onLoad({filter:/.*/,namespace:'git'},({path})=>({contents:source.get(path),loader:path.endsWith('.json')?'json':'ts'}));
 }};
}
const bundle=await build({
 stdin:{resolveDir:process.cwd(),contents:[
  'export {DUEL,STYLES,ITEM_MAP,ENEMY_MAP,UPGRADE_DEFS} from "./src/config"',
  'export {G,makeItem,startingHp,createEmptyRun} from "./src/state"',
  'export {challengeReady,startChallenge} from "./src/dummy"',
  'export {startCombat,prepareCombatRoll,rerollCombat,rollTurn} from "./src/combat"',
  ...(old?[]:['export {dummyMarks} from "./src/enemyRules"']),
  'export {qualityId} from "./src/data/chestRules"'
 ].join(';\n')},write:false,bundle:true,format:'cjs',platform:'node',target:'node18',
 define:{'import.meta.env.BASE_URL':'"/"'},plugins:old?[fromGit()]:[]
});
const engine={exports:{}};
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
new Function('module','exports',bundle.outputFiles[0].text)(engine,engine.exports);
const {DUEL,STYLES,ITEM_MAP,ENEMY_MAP,UPGRADE_DEFS,G,makeItem,startingHp,createEmptyRun,challengeReady,
 startChallenge,startCombat,prepareCombatRoll,rerollCombat,rollTurn,qualityId}=engine.exports;
function stream(seed){
 return ()=>{seed=(seed+0x6d2b79f5)|0;let x=Math.imul(seed^(seed>>>15),1|seed);
 x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296;};
}
const original=Math.random,slots=['weapon','armor','trinket','shoes'];
const spirits={empty:[],pair:['weapon4','armor4'],atk:['weapon4','armor4','weapon3'],def:['weapon4','armor4','armor3']};
const tiger='ty_foe_c22';
function play(cfg,{id,name}){
 const {foe='dummy',grade=4,level=5,build='max',art='atk',policy='blank',red=''}=cfg;
 const dummy=foe==='dummy',e=ENEMY_MAP[foe],ring=dummy?3:e.ring;
 const u=G.save.upgrades;
 for(const def of UPGRADE_DEFS)u[def.key]=build==='max'?def.max:0;
 if(build==='stage'){u.health=[1,1,2][ring];u.rare=[1,2,2][ring]}
 const maxHp=startingHp(),hp=build==='stage'?maxHp-6:maxHp;
 const grades=Array.isArray(grade)?grade:slots.map(()=>grade);
 const levels=slots.map(slot=>red===slot?6:level);
 const pieces=slots.map((slot,i)=>makeItem(qualityId('ty_'+id+'_'+slot+grades[i],levels[i])));
 assert(pieces.every((it,i)=>ITEM_MAP[it.defId].lootLevel===levels[i]));
 const arts=spirits[art].map(s=>'ty_'+id+'_'+s);
 G.save.techniques=G.save.unlockedTechniques=arts;
 G.save.worn=pieces;G.save.dummyDefeated=false;
 G.run={...createEmptyRun(),active:!dummy,maxHp,hp,techniques:arts,equipped:Object.fromEntries(slots.map((s,i)=>[s,pieces[i]]))};
 // 对照组只在内存中用相同战斗函数试打。正式桩战仍走原准入判断，不触发奖励。
 const trial=dummy&&(level!==5||!!red||grades.some(g=>g!==4));
 if(dummy)assert.equal(challengeReady(),!trial);
 let wins=0,turns=0,winhp=0,dmg=0,stalls=0,third=0,stamp=0,double=0,signature=0,peak=0,enemyHp,first=0;
 let early=0,mid=0,winningTurns=0,thirdDivine=0;
 const rounds=[];
 for(let n=0;n<samples;n++){
  Math.random=stream(923917+Math.max(...grades)*973+ring*281+Math.imul(n+1,27077));
  G.run.hp=hp;
  const s=trial?startCombat({refId:'dummy',kind:'enemy',ring:2,tier:6},true)
   :dummy?startChallenge():startCombat({refId:foe,kind:e.boss?'gate':'enemy',ring});
  assert(s);
  if(n===0){
   assert.equal(s.dice.filter(x=>x.spirit).length,arts.length);
   assert.equal(s.dice.length,pieces.slice(0,2).reduce((sum,p)=>sum+ITEM_MAP[p.defId].diceIds.length,0)+arts.length);
   assert.equal(G.run.hp,hp);enemyHp=s.enemyHp;
  }
  let ticks=0,hadMove=false;
  while(!s.over&&ticks<60){
   prepareCombatRoll(s);
   if(s.turn===3&&s.divine)thirdDivine++;
   const wait=policy==='quiet'&&s.warningTurn===s.turn;
   if(!wait&&policy!=='none'&&s.rerollsLeft){
    const blank=s.pending.hero.flatMap((v,i)=>!v.face.icon||
     policy==='crit'&&v.face.icon!=='crit'&&v.face.extra!=='crit'&&v.die.faces.some(f=>f.icon==='crit'||f.extra==='crit')?[i]:[]);
    if(blank.length)assert(rerollCombat(s,blank));
   }
   const r=rollTurn(s);
   ticks++;turns++;
   if(ticks===1)first+=r.strike.raw;
   if(r.signature&&r.counter.acted)hadMove=true;
   if(ticks===3&&r.counter.acted){
    third++;
    peak=Math.max(peak,r.counter.raw);
   }
   if(dummy&&!old&&ticks===DUEL.enemyRules.dummy.releaseTurn&&r.counter.acted){
    const marks=engine.exports.dummyMarks(s);
    if(marks)stamp++;
    if(marks>=2)double++;
   }
   dmg+=r.counter.loss;
  }
  if(hadMove)signature++;
  if(ticks<=2)early++;
  if(ticks===4||ticks===5)mid++;
  if(s.victory){wins++;winhp+=G.run.hp;winningTurns+=ticks}
  if(!s.over)stalls++;
  rounds.push(ticks);
 }
 assert.equal(stalls,0);
 rounds.sort((a,b)=>a-b);
 return {foe,grade:Array.isArray(grade)?grade.join(''):grade,level,build,art,policy,hp,maxHp,id,name,enemyHp,samples,wins,win:wins*100/samples,
  turns:turns/samples,winningTurns:winningTurns/(wins||1),early:early*100/samples,mid:mid*100/samples,p90:rounds[Math.ceil(samples*.9)-1],winHp:winhp/(wins||1),loss:dmg/samples,first:first/samples,
  ...(job==='quality'?{red:red||'none',trial:Number(trial)}:{}),
  ...(job==='recheck'?{trial:Number(trial),thirdDivine:thirdDivine*100/samples}:{}),
  counterSig:signature*100/samples,third:third*100/samples,stamp:stamp*100/samples,double:double*100/samples,peak,stalls};
}
const output=[];
function run(cfg){
 const part=STYLES.map(s=>play(cfg,s));
 output.push(...part);
 const f=n=>n.toFixed(2);
 const {foe,art,policy,grade,level,build}=part[0];
 const avg=k=>f(part.reduce((a,x)=>a+x[k],0)/part.length);
 console.log([foe,grade,level,build,art,policy,...(cfg.red?[cfg.red]:[]),avg('win')+'%',avg('turns')+'轮',...part.map(x=>x.name+f(x.win))].join(' '));
}
try{
 if(job==='live'||job==='before'){
  for(const art of Object.keys(spirits))run({art});
 }else if(job==='quality'){
  for(const foe of ['dummy',tiger]){
   if(foe===tiger)run({foe,level:1,build:'zero',art:'empty'});
   run({foe,level:3});
   run({foe,level:5});
   for(const red of ['weapon','armor'])run({foe,red});
   run({foe,art:'def'});
  }
 }else if(job==='recheck'){
  // 对单件试验中出现负差值的两组加大样本，另测降神鞋在可正常入场的白虎战表现。
  for(const [id,foe,g,slot,build] of [
   ['fortune','ty_guard_whistle',2,'trinket','stage'],['avatar',tiger,4,'shoes','zero'],
   ['avatar','dummy',4,'shoes','max']
  ]){
   for(const grade of [slots.map(k=>k===slot?g-1:g),slots.map(()=>g)]){
    const row=play({foe,grade,build,art:foe==='dummy'?'atk':'empty',level:foe==='dummy'?5:1},STYLES.find(s=>s.id===id));
    console.log(foe,id,row.grade,row.win,row.thirdDivine);
    output.push(row);
   }
  }
 }else if(job==='growth'){
  // 同一组的另外三件、随机种子、入场状态完全一致。三阶金冠只用于对照。
  for(const [foe,g,level,build,art] of [
   ['ty_guard_whistle',2,1,'stage','empty'],['ty_foe_b21',3,1,'stage','empty'],
   [tiger,4,1,'zero','empty'],['dummy',4,5,'max','atk']
  ]){
   const cfg={foe,level,build,art};
   for(const school of STYLES){
    const after=play({...cfg,grade:g},school);
    for(const slot of slots){
     const before=play({...cfg,grade:slots.map(k=>k===slot?g-1:g)},school);
     output.push({foe,name:school.name,slot,from:g-1,to:g,level,hp:after.hp,samples,
      before:before.win,after:after.win,delta:after.win-before.win,turnsBefore:before.turns,turnsAfter:after.turns});
    }
   }
   const rows=output.filter(r=>r.foe===foe);
   console.log(foe,g+'阶',rows.length+' 项单件对照','胜率下降',rows.filter(r=>r.delta<0).length);
  }
 }else if(job==='stages'){
  const foes=['ty_guard_bell','ty_foe_a19','ty_guard_whistle','ty_foe_b21','ty_guard_roll',tiger];
  for(const foe of foes)for(const level of [1,3]){
   run({foe,grade:ENEMY_MAP[foe].ring+1,level,build:'stage',art:'empty'});
  }
 }else if(job==='tiger'||job==='beforeTiger'){
  for(const policy of old?['blank']:['blank','quiet']){
   run({foe:tiger,level:1,build:'zero',art:'empty',policy});
   run({foe:tiger,level:1,build:'stage',art:'empty',policy});
   run({foe:tiger,level:3,policy});
   if(policy==='blank'){
    run({foe:tiger,level:3,build:'stage',art:'empty'});
    run({foe:tiger,level:5});
   }
  }
 }else if(job==='bridge'){
  // 进场均为 20/26 血。按武器、衣服、头冠、鞋的顺序填写等阶。
  for(const grade of [[3,3,3,3],[4,3,3,3],[3,4,3,3],[4,4,3,3],[4,4,4,3],[4,4,3,4],[4,4,4,4]])
   run({foe:tiger,level:1,grade,build:'stage',art:'empty'});
 }else if(job==='policy'){
  run({policy:'none'});run({policy:'crit'});
  run({foe:tiger,level:1,build:'zero',art:'empty',policy:'crit'});
 }else throw Error('请选择 live, before, stages, tiger, beforeTiger, bridge, quality, growth, recheck 或 policy');
 if(target){
  const cols=Object.keys(output[0]);
  const values=output.map(r=>cols.map(k=>typeof r[k]==='number'?+r[k].toFixed(5):r[k]));
  writeFileSync(target,'\uFEFF'+[cols,...values].map(r=>r.join(',')).join('\r\n')+'\r\n');
 }
}finally{Math.random=original}
