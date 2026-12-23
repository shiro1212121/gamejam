/** 流派战斗回归。用定面覆盖结算边界，再用真实骰池核对攻守明细。 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const original=Math.random;
let seed=14831;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
try {
  Math.random=random;
  const {G,makeItem}=await load('state');
  const {instantiateBoard}=await load('board');
  const {ITEM_MAP,STYLES}=await load('config');
  const {isLimitedStyle,comboExtraTurn,critWait}=await load('schools');
  const {startCombat,prepareCombatRoll,rerollCombat,previewCombatRoll,rollTurn}=await load('combat');
  const run=instantiateBoard(0);
  const slots=['weapon','armor','shoes','trinket'];
  const same=(style,n=4)=>Array(n).fill(style);
  function start(gear,arts=[],grade=1) {
    run.equipped={};
    gear.forEach((x,i)=>{
      if(x)run.equipped[slots[i]]=makeItem('ty_'+x+'_'+slots[i]+grade);
    });
    run.hp=run.maxHp=26;
    run.techniques=G.save.unlockedTechniques=arts;
    G.save.upgrades.technique=arts.length;
    return startCombat({refId:'ty_foe_a19',ring:0,kind:'gate'});
  }
  const blank={icon:null},sword={icon:'attack'},shield={icon:'defense'},crit={icon:'crit'};
  const gold={...sword,color:'storm'},blue={...shield,color:'cloud'};
  function faces(s,hero,damage=0) {
    prepareCombatRoll(s);
    s.pending.hero=hero.map((face,i)=>({...s.pending.hero[i],face}));
    s.pending.foe=Array.from({length:damage},()=>({face:sword}));
  }
  function totals(parts,attack,guard) {
    const sum=rows=>rows.reduce((n,r)=>n+r.value,0);
    assert.equal(sum(parts.attack),attack);
    assert.equal(sum(parts.guard),guard);
  }
  function preview(s) {
    const before=structuredClone(s),hp=run.hp;
    Math.random=()=>assert.fail('预览不应投骰');
    try {
      const pre=previewCombatRoll(s);
      assert.deepEqual(previewCombatRoll(s),pre);
      assert.deepEqual(s,before);
      assert.equal(run.hp,hp);
      totals(pre.breakdown,pre.power,pre.playerShield);
      return pre;
    } finally {Math.random=random;}
  }
  function play(s,roll) {
    const pre=preview(s);
    if(roll!==undefined)Math.random=()=>roll;
    try {
      const r=rollTurn(s);
      totals(r.breakdown,r.strike.raw,r.counter.guard);
      if(!pre.breakdown.comboChases&&!pre.breakdown.critChases){
        assert.deepEqual(r.breakdown,pre.breakdown);
        assert.equal(r.strike.raw,pre.power);
        assert.equal(r.counter.guard,pre.playerShield);
      }
      return r;
    } finally {Math.random=random;}
  }

  const mixed=start([null,null,'ward','counter'],['art_avatar','art_counter']);
  assert.ok(mixed.limitedWard&&mixed.limitedCounter);
  assert.equal(isLimitedStyle('ward',[ITEM_MAP.ty_ward_weapon1]),false);
  assert.equal(isLimitedStyle('counter',[ITEM_MAP.ty_counter_shoes1,ITEM_MAP.ty_counter_trinket1]),false);
  assert.equal(isLimitedStyle('ward',[{...ITEM_MAP.ty_ward_shoes1,diceIds:['ty_ward_def1']}]),false);
  assert.ok(rerollCombat(mixed,[0,1]));
  faces(mixed,[blank,blank]);
  assert.equal(play(mixed).counter.guard,2);
  assert.ok(!mixed.wardUsed&&!mixed.counterUsed);
  faces(mixed,[blank,shield],1);
  assert.equal(preview(mixed).breakdown.converted,1);
  assert.equal(play(mixed).counter.loss,0);
  assert.ok(mixed.wardUsed&&mixed.counterUsed);
  assert.equal(mixed.charge,1);
  faces(mixed,[blank,shield],3);
  assert.equal(play(mixed).strike.raw,0);
  assert.equal(mixed.charge,1);
  faces(mixed,[sword,blank],2);
  assert.equal(play(mixed).strike.raw,2);
  assert.equal(mixed.charge,0);

  const duo=start(['counter','ward','ward','counter'],['art_ward','art_counter']);
  faces(duo,[blue,blue],5);
  const block=play(duo);
  assert.deepEqual([block.counter.guard,block.strike.raw,block.breakdown.counterLimit,duo.charge],[5,3,1,1]);
  faces(duo,[blank,blank],6);
  play(duo);
  assert.equal(duo.charge,6);
  faces(duo,[blank,blank],1);
  play(duo);
  assert.equal(duo.charge,6);
  const noRoom=start(['ward','ward',null,'counter']);
  faces(noRoom,[{icon:'defense',extra:'defense'},{icon:'defense',extra:'defense'}],5);
  assert.equal(play(noRoom).breakdown.counterLimit,0);
  assert.ok(!noRoom.counterUsed);
  faces(noRoom,[sword,blank],2);
  play(noRoom);
  assert.ok(noRoom.counterUsed);
  const kill=start([null,null,null,'counter']);
  kill.enemyHp=1;
  faces(kill,[sword,blank],2);
  assert.equal(play(kill).counter.acted,false);
  assert.ok(!kill.counterUsed);
  const fatal=start([null,null,null,'counter']);
  run.hp=1;
  faces(fatal,[blank,blank],1);
  play(fatal);
  assert.ok(fatal.over&&!fatal.counterUsed);
  console.log('散件次数、转攻盾来源、双系蓄劲上限与保留通过');

  const pair=start(same('combo',2),['art_combo']);
  faces(pair,[gold,blank]);
  play(pair);
  assert.equal(pair.gold,1);
  faces(pair,[gold,blank]);
  const pre=preview(pair);
  assert.deepEqual([pre.power,pre.breakdown.comboChases,pre.tech.shield],[1,1,0]);
  assert.equal(play(pair,.999).strike.raw,1);
  assert.equal(pair.gold,0);
  faces(pair,[gold,blank]);play(pair);
  faces(pair,[blank,blank]);play(pair);
  assert.equal(pair.gold,0);
  assert.ok(comboExtraTurn(2,2)&&!comboExtraTurn(5,3)&&comboExtraTurn(5,4)&&comboExtraTurn(8,4));
  const combo=start(same('combo'));
  faces(combo,[blank,blank]);play(combo);
  prepareCombatRoll(combo);
  assert.equal(combo.pending.hero.length,combo.dice.length+1);
  assert.ok(rerollCombat(combo,[2]));
  faces(combo,[gold,{...gold,extra:'attack'},gold]);
  assert.equal(preview(combo).breakdown.comboChases,1);
  const chain=play(combo,0);
  assert.deepEqual([chain.breakdown.comboChases,chain.counter.guard],[2,1]);
  console.log('留金有效期、金攻面配对、补骰可重投及连击盾通过');

  assert.equal(critWait(3),2);
  assert.equal(critWait(4),1);
  const pity=start(same('crit'),['art_crit']);
  for(let i=0;i<3;i++){
    faces(pity,[blank,blank]);
    play(pity);
  }
  const compound=Object.freeze({icon:'defense',extra:'attack',color:'storm'});
  faces(pity,[crit,compound]);
  const ready=preview(pity);
  assert.ok(ready.breakdown.critUpgraded);
  assert.deepEqual([ready.hero[1].face.icon,ready.hero[1].face.extra],['defense','crit']);
  assert.deepEqual([ready.power,ready.playerShield,ready.breakdown.critChases],[5,3,2]);
  const hit=play(pity,.999);
  assert.equal(pity.prevMiss,0);
  assert.equal(hit.strike.raw,7);
  assert.equal(hit.hero.filter(d=>d.guaranteed).length,1);
  assert.equal(hit.hero[2].face.color,'storm');
  assert.equal(hit.hero[2].die.faces[hit.hero[2].index].icon,null);
  const cap=start(same('crit'),[],3);
  faces(cap,[crit,crit,crit,crit]);
  assert.equal(play(cap,0).strike.raw,16);
  const setShield=start(['crit','crit','crit','ward']);
  faces(setShield,[crit,crit]);
  const guarded=play(setShield,.999);
  assert.deepEqual([guarded.counter.guard,guarded.breakdown.converted],[2,0]);
  assert.ok(!setShield.wardUsed);
  console.log('普攻升级、追骰保底、原面保护、暴击盾及暴伤封顶通过');

  const avatar=start(same('avatar'),['art_avatar','art_fortune'],3);
  faces(avatar,[{icon:'star',extra:'star'},{icon:'star'},blank,blank]);
  play(avatar);
  const turns=avatar.divineTurns;
  assert.ok(turns>0);
  faces(avatar,[sword,blank,blank,blank]);
  const divine=play(avatar);
  assert.deepEqual(divine.triggered.map(x=>x.name),['神仙替班']);
  assert.deepEqual([divine.strike.raw,divine.counter.guard,avatar.stars,avatar.divineTurns],[4,2,0,turns-1]);
  const star=start(['avatar','avatar','avatar','fortune'],['art_avatar','art_fortune']);
  star.divineTurns=1;
  star.pending=undefined;
  faces(star,[sword,blank]);
  const onlyArt=play(star);
  assert.deepEqual([onlyArt.strike.raw,onlyArt.counter.guard],[2,0]);
  console.log('神临额外星仅供心法、分档攻盾与持续轮数通过');

  const poison=start(['poison']);
  faces(poison,[{icon:'poison',extra:'poison'},blank]);
  assert.equal(preview(poison).poison,2);
  assert.equal(play(poison).venom.loss,2);
  faces(poison,[sword,blank]);
  assert.equal(preview(poison).poison,1);
  assert.equal(play(poison).venom.loss,1);
  assert.equal(poison.lines.filter(l=>l.startsWith('我方攻 ')).length,2);

  for(const {id} of STYLES)for(const grade of [1,2,3,4]){
    const s=start(same(id),['art_'+id],grade);
    for(let i=0;!s.over&&i<8;i++){
      prepareCombatRoll(s);
      play(s);
    }
  }
  console.log('八系四阶实骰、无随机预览、攻盾明细与结算合计通过');
}finally{
  Math.random=original;
  await server.close();
}
