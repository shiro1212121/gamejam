/** 候选 B，用独立随机种子在内存验证。详见评测报告。 */
import {createServer} from 'vite';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const job=process.argv[2]||'main', N=Number(process.argv[3]||2000);
assert(Number.isInteger(N)&&N>0);

let test;
globalThis.__duelTrial=()=>test;
const plugin={name:'paper-balance',enforce:'pre',transform(src,id){
 if(!id.endsWith('/src/duelResolution.ts'))return;
 const needle='return {incoming,enemyShield,enemyTechnique,sealDamage,';
 assert(src.includes(needle));
 return {code:src.replace(needle,'const trial=globalThis.__duelTrial();if(trial){const stored=(s.guardLog||[]).slice(0,2).reduce((a,v)=>a+Number(v.hero.absorbed+(v.hero.starsLost||0)+(v.hero.spared||0)>=(trial.limit||8)),0);incoming+=trial.atk+(s.turn===3?stored*(trial.breaker||0):0);enemyShield+=trial.guard||0;} '+needle),map:null};
}};

const server=await createServer({plugins:[plugin],configFile:false,appType:'custom',logLevel:'error',
 server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const original=Math.random;
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
function stream(seed){
 return ()=>{seed=(seed+0x6d2b79f5)|0;let x=Math.imul(seed^(seed>>>15),1|seed);
 x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296;};
}
const csv=(key,rows)=>{
 const names=Object.keys(rows[0]);
 const fmt=x=>typeof x==='number'?+(x.toFixed(5)):String(x??'');
 const out=[names,...rows.map(r=>names.map(k=>fmt(r[k])))].map(r=>r.join(',')).join('\r\n');
 writeFileSync(new URL(key+'.csv',import.meta.url),'\uFEFF'+out+'\r\n');
};
const gates=['ty_foe_a19','ty_foe_b21','ty_foe_c22'], elites=['ty_guard_bell','ty_guard_whistle','ty_guard_roll'];
const usual=['ty_foe_a17','ty_foe_b5','ty_foe_c19'];
const tiger=gates[2], dummy='dummy';
try{
Math.random=stream(2301);
const {DUEL,STYLES,ENEMY_MAP,ITEM_MAP,UPGRADE_DEFS,CONFIG,DICE_MAP}=await load('config');
assert.equal(CONFIG.meta.activeMapId,'taoyuan');
const {G,makeItem,startingHp,createEmptyRun,activeSpirits}=await load('state');
const {startCombat,prepareCombatRoll,rerollCombat,rollTurn}=await load('combat');
const {challengeReady,startChallenge}=await load('dummy');
const {qualityId}=await load('data/chestRules');
const {recoveryOnClaim}=await load('progression');
const slots=['weapon','armor','trinket','shoes'];
const choices={empty:[],pair:['weapon4','armor4'],atk:['weapon4','armor4','weapon3'],def:['weapon4','armor4','armor3'],pure:['weapon4','weapon3','weapon2'],all4:['weapon4','armor4','trinket4']};
const setup=(cfg,id)=>{
 const {grade,level,build,spirits='empty',refId}=cfg;
 const ring=refId===dummy?2:ENEMY_MAP[refId].ring;
 const u=G.save.upgrades;
 for(const def of UPGRADE_DEFS)u[def.key]=build==='max'?def.max:0;
 if(build==='stage'||build==='fresh'||build==='route'){
  u.health=[1,1,2][ring];u.rare=[1,2,2][ring];u.recovery=[0,1,2][ring];
 }
 const worn=slots.map(slot=>{const trial=cfg.promote?.includes(slot);return makeItem(qualityId('ty_'+id+'_'+slot+(trial?4:grade),trial?1:level))});
 if(!cfg.promote)assert(worn.every(it=>ITEM_MAP[it.defId].lootLevel===level));
 const arts=choices[spirits].map(part=>'ty_'+id+'_'+part);
 G.save.worn=worn;G.save.dummyDefeated=false;
 G.save.techniques=G.save.unlockedTechniques=arts;
 const maxHp=startingHp(), hp=cfg.hp??(build==='stage'?[17,17,20][ring]:maxHp);
 const gate=challengeReady();
 G.run={...createEmptyRun(),active:refId!==dummy,maxHp,hp,techniques:arts,equipped:Object.fromEntries(slots.map((k,i)=>[k,worn[i]]))};
 const n=activeSpirits().filter(d=>['attack','defense'].includes(d.type)).length;
 assert.equal(n,arts.length-Number(spirits==='all4'));
 assert.equal(gate,level===5&&grade===4&&build==='max');
 return {hp,maxHp,ring,rare:u.rare,n,gate};
};
function enter(refId,gate=false){
 if(refId===dummy)return gate?startChallenge():startCombat({refId,ring:2,kind:'enemy',tier:6},true);
 const foe=ENEMY_MAP[refId];
 return startCombat({refId,ring:foe.ring,kind:foe.boss?'gate':'enemy',tier:foe.tier});
}
function reroll(s,policy){
 if(policy==='none')return 0;
 let count=0;
 while(s.rerollsLeft>0&&count<(policy==='multi'?3:1)){
  const indices=[];
  s.pending.hero.forEach((d,i)=>{const chase=policy==='pursuit'&&d.die.faces.some(f=>f.icon==='crit'||f.extra==='crit')&&d.face.icon!=='crit'&&d.face.extra!=='crit';
  if(!d.face.icon||chase||policy!=='blank'&&d.face.icon==='divine'&&d.face.value===1)indices.push(i)});
  if(!indices.length||!rerollCombat(s,indices))break;
  count++;
 }
 return count;
}
function fight(s,policy,stats){
 let rounds=0;
 while(!s.over&&rounds<60){
  prepareCombatRoll(s);
  const used=reroll(s,policy);
  const warning=s.warningTurn===s.turn;
  const r=rollTurn(s);rounds++;
  if(stats){
   stats.rolls+=used;
   stats.loss+=r.counter.loss;stats.block+=r.counter.absorbed;stats.raw+=r.strike.raw;
   stats.damage+=r.strike.loss;stats.incoming+=r.counter.acted?r.counter.raw:0;
   if(rounds===1){stats.first+=r.strike.raw;stats.firstNet+=r.strike.loss}
   if(r.signature){stats.move=true;if(r.counter.acted)stats.returned=true}
   if(warning)stats.warning=true;
   if(r.entered)stats.divine=true;
  }
 }
 return rounds;
}
const Q=(xs,q)=>xs[Math.ceil(xs.length*q)-1];
const play=(cfg,style)=>{
 const {refId,grade,level,build,spirits='empty',policy='blank'}=cfg,{id,name}=style;
 const {hp,maxHp,ring,rare,n,gate}=setup(cfg,id);
 const agg={loss:0,block:0,rolls:0,raw:0,damage:0,incoming:0,first:0,firstNet:0};
 let wins=0,turns=0,left=0,winleft=0,foeLeft=0,quick=0,stalls=0,used=0,replied=0,warning=0,divine=0,noLoss=0,enemyHP,baseDice,foe;
 const time=[];
 for(let i=0;i<N;i++){
  Math.random=stream(306100917+grade*973+(refId===dummy?3:ring)*281+Math.imul(i+1,27077));
  G.run.hp=hp;
  const s=enter(refId,gate);if(test?.hp)s.enemyHp=s.enemyMaxHp=test.hp;
  if(!i){
   baseDice=s.dice.length;foe=s.enemyName;enemyHP=s.enemyMaxHp;
   assert.equal(s.dice.filter(x=>x.spirit).length,n);
   assert.equal(s.dice.length,(grade+Number(level===5))*2+n+(cfg.promote||[]).filter(x=>x==="weapon"||x==="armor").length);
   assert.equal(G.run.hp,hp);
  }
  agg.move=agg.returned=agg.warning=agg.divine=false;
  const r=fight(s,policy,agg);
  if(!s.over)stalls++;
  if(s.victory){wins++;winleft+=G.run.hp;quick+=Number(r===1);noLoss+=Number(G.run.hp===hp)}
  turns+=r;time.push(r);foeLeft+=s.enemyHp;left+=G.run.hp;
  used+=Number(agg.move);replied+=Number(agg.returned);warning+=Number(agg.warning);divine+=Number(agg.divine);
 }
 time.sort((a,b)=>a-b);
 const out={refId,foe,grade,level,ring,hp,maxHp,rare,id,name,build,spirits,policy,baseDice,spiritDice:n,enemyHP,samples:N,wins,win:100*wins/N,turns:turns/N,p50:Q(time,.5),p90:Q(time,.9),loss:agg.loss/N,remaining:left/N,winHp:wins?winleft/wins:0,foeLeft:foeLeft/N,quick:100*quick/N,unhurt:100*noLoss/N,stalls,
 first:agg.first/N,firstNet:agg.firstNet/N,rawPerTurn:agg.raw/turns,netPerTurn:agg.damage/turns,blockPerTurn:agg.block/turns,rolls:agg.rolls/N,signature:100*used/N,counterSig:100*replied/N,warning:100*warning/N,divine:100*divine/N};
 return out;
};
function runRows(cases){
 const rows=[];
 for(const cfg of cases){
  const part=STYLES.map(style=>play(cfg,style));rows.push(...part);
  console.log(cfg.refId,cfg.grade,cfg.level,cfg.build,cfg.spirits||'-',cfg.policy||'blank',part.map(x=>x.win.toFixed(1)+'/'+x.turns.toFixed(1)).join(' '));
 }
 return rows;
}

const mini=job.startsWith('t'), group=mini?tiger:dummy;
const fx=DUEL.effects;
const {parseFaces,gearDieId}=await load('data/gearDice');
const keys=['combo','crit','ward','counter','poison','seal','fortune','avatar'];
function setupTest(v){
 for(const [id,props] of Object.entries(v.traits||{}))for(const [key,n] of Object.entries(props))fx[id][key][3]=n;
 for(const [id,role,tier,row] of v.faces||[])DICE_MAP[gearDieId(id,role,4,tier)].faces=parseFaces(row,role==='damage');
 test=mini?v.t:v.d;
}
function check(v,idx,cfg={refId:group,grade:4,level:mini?1:3,build:mini?'zero':'max',spirits:mini?'empty':'atk'}){
 setupTest(v);
 const arr=STYLES.map(style=>({...play(cfg,style),idx,atk:test.atk,breaker:test.breaker||0,limit:test.limit||0}));
 console.log(idx,(arr.reduce((a,b)=>a+b.win,0)/8).toFixed(1),arr.map(a=>Math.round(a.win)).join(' '));
 return arr;
}

const v={
 t:{hp:45,atk:4},
 d:{hp:70,atk:3,limit:9,breaker:8},
 traits:{
 crit:{bonusCap:7,flipPct:34},
 counter:{shieldPct:27},
 poison:{startFire:6,firePerShield:3},
 seal:{escalate:8,chancePct:55},
 fortune:{attack:12,shield:9},
 avatar:{startStars:22,exitShield:7}
 },
 faces:[['fortune','attack',3,'攻 攻 攻星 攻星 星星 空'],['poison','attack',3,'攻 攻火 攻火 攻火 攻火 空']]
};
const output=[];
function testCase(idx,grade,level,build,spirits='empty',policy='blank'){
 output.push(...check(v,idx,{refId:group,grade,level,build,spirits,policy}));
}
if(job==='tBridge'){
 for(const promote of [['weapon'],['armor'],['trinket'],['shoes'],['weapon','armor'],['weapon','armor','trinket'],['weapon','armor','shoes']]){
  output.push(...check(v,promote.join('+'),{refId:tiger,grade:3,level:3,build:'stage',promote}));
 }
}else if(job==='tuneTiger'){
 testCase('white',4,1,'zero');
 testCase('blue',4,3,'max','atk');
}else if(job==='dummyFinal'){
 testCase('blue',4,3,'max','atk');
 testCase('gold',4,5,'max','atk');
}else if(job==='tExtra'){
 testCase('whiteStage',4,1,'stage');
 testCase('whiteFresh',4,1,'fresh');
 testCase('whiteMax',4,1,'max');
 testCase('whiteDivine',4,1,'zero','empty','divine');
 testCase('3white',3,1,'stage');
 testCase('3blue',3,3,'stage');
 testCase('3blueMax',3,3,'max');
 testCase('blueEmpty',4,3,'max');
}else if(job==='dExtra'){
 testCase('def',4,3,'max','def');
 testCase('pair',4,3,'max','pair');
 testCase('empty',4,3,'max');
 testCase('divine',4,3,'max','atk','divine');
 testCase('multi',4,3,'max','atk','multi');
 testCase('pursuit',4,3,'max','atk','pursuit');
}
assert(output.length);
csv(job,output);
}finally{Math.random=original;await server.close();}

const add=(refId,grade,level,build,spirits='empty',policy='blank',hp)=>cases.push({refId,grade,level,build,spirits,policy,hp});
