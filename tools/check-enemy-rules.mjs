/** 七名特殊对手的实战回归。只固定投出的面，留给引擎处理选骰、反制、换池和结算。 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const random=Math.random;
let seed=20340717;
try{
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const {ENEMY_MAP,DUEL,STYLES,UPGRADE_DEFS}=await load('config');
  const {G,makeItem,createEmptyRun}=await load('state');
  const {instantiateBoard}=await load('board');
  const {qualityId}=await load('data/chestRules');
  const {parseFace}=await load('data/gearDice');
  const {startCombat,prepareCombatRoll,previewCombatRoll,rerollCombat,rollTurn,tradeBridgeTicket}=await load('combat');
  const {foePool,signatureTurn,signatureHint,enemyRule,rollCallIndices,hasBridgeTicket,canTradeTicket}=await load('signature');
  const {challengeReady,startChallenge,awardChallenge}=await load('dummy');
  const bell='ty_guard_bell',lion='ty_foe_a19',patrol='ty_guard_whistle',crane='ty_foe_b21';
  const roll='ty_guard_roll',tiger='ty_foe_c22',dummy='dummy';
  const rules=DUEL.enemyRules;
  const names={[bell]:'断铃',[lion]:'借力开门',[patrol]:'闻声出巡',[crane]:'过桥票',
    [roll]:'缺席点名',[tiger]:'伏身听声',[dummy]:'木桩记劲'};
  const run=instantiateBoard(0);
  const slots=['weapon','armor','shoes','trinket'];
  const item=(style,slot,grade=4,level=1)=>makeItem(qualityId('ty_'+style+'_'+slot+grade,level));
  function start(id,style='',pieces=slots){
    run.hp=run.maxHp=300;
    run.equipped=style?Object.fromEntries(pieces.map((slot,i)=>[slot,item(Array.isArray(style)?style[i]:style,slot)])):{};
    const def=ENEMY_MAP[id];
    const s=startCombat({kind:def?.boss?'gate':'enemy',ring:def?.ring??2,refId:id},id===dummy);
    assert.equal(enemyRule(s)?.name,names[id],id);
    return s;
  }
  const points=(icon,value)=>value?{icon,value}:{icon:null};
  const attack=n=>points('attack',n),shield=n=>points('defense',n);
  function fix(s,hero=[],foe=[]){
    prepareCombatRoll(s);
    const faces=(rolled,wanted)=>{
      assert.ok(rolled.length>=wanted.length,'定面数量应不超过本轮实骰');
      rolled.forEach((r,i)=>{
        const v=wanted[i]??'空';
        r.face=typeof v==='string'?parseFace(v):v;
      });
    };
    faces(s.pending.hero,hero);
    faces(s.pending.foe,foe);
    s.pending.foeRerolled=false;
    s.targets=s.pending.foe.map((_,i)=>i);
    return s;
  }
  // 重开预览、反复检查提示或再次准备本轮都不应推进进度、重抽目标、扣票或加印。
  function preview(s){
    const saved=structuredClone(s),hp=G.run.hp,prior=Math.random;
    Math.random=()=>assert.fail('预览不可抽新随机数');
    try{
      const p=previewCombatRoll(s);
      prepareCombatRoll(s);
      assert.equal(signatureHint(s,p),signatureHint(s,p));
      assert.deepEqual(previewCombatRoll(s),p);
      assert.deepEqual(s,saved);
      assert.equal(G.run.hp,hp);
      return p;
    }finally{Math.random=prior}
  }
  function finish(s){
    const p=preview(s);
    const report=rollTurn(s);
    assert.equal(report.counter.raw,p.incoming);
    assert.equal(report.counter.guard,p.playerShield);
    assert.equal(report.strike.guard,p.enemyShield);
    assert.deepEqual(report.enemyTechnique,p.enemyTechnique);
    for(const e of p.effects.filter(x=>x.name===names[s.foeId])){
      assert.ok(report.effects.some(x=>x.name===e.name&&x.detail===e.detail),'预告和战报的专属效果不一致');
    }
    if(!p.breakdown.comboChases&&!p.breakdown.critChases)assert.deepEqual(report.strike,p.strike);
    assert.equal(rollTurn(s),undefined,'同一轮只能结算一次');
    return report;
  }
  const step=(s,h,f)=>finish(fix(s,h,f));
  function pool(s,ids){
    prepareCombatRoll(s);
    assert.deepEqual(foePool(s).map(d=>d.id),ids);
    assert.deepEqual(s.pending.foe.map(r=>r.die.id),ids);
  }
  const ordinary=id=>ENEMY_MAP[id].diceIds;
  const special=id=>ENEMY_MAP[id].signature.diceIds;
  const called=s=>s.pending.hero.flatMap((r,i)=>r.called?[i]:[]);

  // 仅累计开铃前两轮的实际失血。打盾不计，灼烧计，跨窗口清空。
  const cracked=start(bell);
  step(cracked,['攻']);
  cracked.fires=[1,0];
  assert.equal(step(cracked,[],['攻']).strike.loss,1);
  assert.equal(signatureTurn(cracked),7);
  pool(cracked,ordinary(bell));
  assert.equal(step(cracked).signature,undefined);
  step(cracked,['攻攻']); // 第四轮在下次断铃窗口外。
  step(cracked);step(cracked);
  pool(cracked,special(bell));
  assert.equal(step(cracked).signature,ENEMY_MAP[bell].signature.name);
  const guarded=start(bell);
  step(guarded,['攻攻'],['盾盾']);step(guarded,['攻']);
  pool(guarded,special(bell));

  // 拍空、盾挡、封掉攻击、降神损星都能卡爪。仅挡住盾面不算。
  for(const [hero,foe,escaped] of [
    [[],[],true],[['盾'],['攻攻'],true],[['封'],['攻','攻'],true],
    [['封'],['盾','攻'],false],[[],['攻'],false],
  ]){
    const s=start(lion);
    step(s);
    step(s,hero,foe);
    pool(s,ordinary(lion).filter(k=>!escaped||k!=='ty_enemy_claw'));
    step(s);
    pool(s,ordinary(lion));
  }
  const divine=start(lion,'avatar',['weapon']);
  step(divine);
  divine.stars=DUEL.avatarStars;
  assert.equal(step(divine,[],['攻']).counter.starsLost,1);
  pool(divine,ordinary(lion).filter(k=>k!=='ty_enemy_claw'));
  console.log('断铃累计、护盾与窗口复位，拍门格挡、封印、神符护体及卡爪复原通过');

  // 连续三轮不重投后必出巡。常态重投两批仍只触发一次，出巡轮不连发。
  const wait=start(patrol);
  for(let i=1;i<=8;i++){
    const active=i%4===0;
    pool(wait,active?special(patrol):ordinary(patrol));
    assert.equal(!!step(wait).signature,active);
  }
  const chase=start(patrol);
  chase.rerollsLeft=DUEL.rerollCap;
  for(let i=0;i<2;i++)assert.ok(rerollCombat(chase,[0]));
  assert.equal(step(chase).rerolls,2);
  assert.equal(signatureTurn(chase),2);
  pool(chase,special(patrol));
  assert.ok(rerollCombat(chase,[0]));
  step(chase);
  pool(chase,ordinary(patrol));
  step(chase);pool(chase,ordinary(patrol));

  // 击碎最后一点盾也给票，未破盾和无攻无盾不给。票需看过双翅轮实骰后才可兑换。
  for(const [hero,foe,earned] of [
    [[],[],false],[['攻'],['盾盾'],false],[['攻'],['盾'],true],[['攻'],[],true],
  ]){
    const s=start(crane);
    assert.equal(tradeBridgeTicket(s),false);
    step(s,hero,foe);
    assert.equal(tradeBridgeTicket(s),false);
    fix(s,[],['攻攻攻']);
    assert.equal(!!hasBridgeTicket(s),earned);
    assert.equal(finish(s).counter.raw,3-(earned?rules.crane.reduction:0));
    assert.ok(!hasBridgeTicket(s));
    step(s);
    assert.equal(step(s,[],['攻攻攻']).counter.raw,3);
  }
  const trade=start(crane);
  trade.fires=[1,0,0,0];
  step(trade,[],['攻']);
  fix(trade,[],['攻']);
  assert.equal(preview(trade).incoming,0);
  trade.rerollsLeft=DUEL.rerollCap;
  assert.ok(!canTradeTicket(trade));
  assert.equal(tradeBridgeTicket(trade),false);
  assert.ok(hasBridgeTicket(trade));
  assert.ok(rerollCombat(trade,[0]));
  const left=trade.rerollsLeft,locked=structuredClone(trade.pending.foe);
  assert.ok(canTradeTicket(trade));
  assert.equal(tradeBridgeTicket(trade),true);
  assert.equal(tradeBridgeTicket(trade),false);
  assert.equal(trade.rerollsLeft,left+rules.crane.rerolls);
  assert.deepEqual(trade.pending.foe,locked);
  assert.equal(step(trade,[],['攻']).counter.raw,1);
  assert.ok(!hasBridgeTicket(start(crane)));
  console.log('巡哨被动与主动出巡、过桥票破盾、抵伤、换重投、上限和失效通过');

  // 点名只取两个基础部位。空位按最终面计数，双星盾只有在两骰应到时才失效。
  for(let missing=0;missing<=2;missing++){
    const s=start(roll);
    assert.equal(step(s,[],['星','星']).strike.guard,2);
    pool(s,ordinary(roll));
    assert.deepEqual(rollCallIndices(s),[0,1]);
    assert.deepEqual(called(s),[0,1]);
    const hero=[missing>=1?'空':'攻',missing===2?'空':'盾'];
    const r=step(s,hero,['星','星','攻']);
    assert.equal(r.counter.raw,1+missing*rules.roll.perBlank);
    assert.equal(r.strike.guard,missing?2:0);
    assert.ok(r.effects.some(e=>e.name===names[roll]));
    for(let t=3;t<=8;t++){
      prepareCombatRoll(s);
      assert.deepEqual(called(s),[5,8].includes(t)?[0,1]:[]);
      step(s);
    }
  }
  for(const style of ['combo','avatar']){
    const s=start(roll,style);
    step(s);
    fix(s,[],['星','星']);
    assert.deepEqual(called(s),[0,4]);
    assert.equal(preview(s).incoming,2*rules.roll.perBlank);
    assert.ok(rerollCombat(s,[0,4]));
    assert.deepEqual(called(s),[0,4]);
    const faces=style==='avatar'?['神符','神符','神符','神符','神符']:['攻','攻','空','空','盾'];
    const r=step(s,faces,['星','星']);
    assert.equal(r.counter.raw,0);
    assert.equal(r.strike.guard,0);
    if(style==='combo')assert.ok(r.hero.some(x=>x.bonus==='combo'&&!x.called));
    else assert.ok(r.hero.every(d=>d.divine));
  }

  // 第一扑按伏身轮的主动重投定档，普通轮重投不算。额外来袭不受封印影响，仍可挡。
  const tigerHit=rules.tiger;
  for(const loud of [false,true]){
    const s=start(tiger);
    assert.ok(rerollCombat(s,[0]));
    const half=Math.floor(s.enemyMaxHp/2);
    assert.equal(step(s,[attack(s.enemyMaxHp-half)]).counter.raw,tigerHit.base);
    assert.equal(s.warningTurn,2);
    prepareCombatRoll(s);
    if(loud)assert.ok(rerollCombat(s,[0]));
    const r=step(s,[],['攻']);
    assert.equal(r.counter.raw,tigerHit.base+1);
    assert.equal(r.rerolls,Number(loud));
    assert.equal(signatureTurn(s),3);
    const bonus=loud?tigerHit.loud:tigerHit.quiet;
    const pounce=step(s,['封',shield(bonus)],['攻攻']);
    assert.ok(pounce.foe[0].sealed);
    assert.equal(pounce.counter.raw,bonus);
    assert.equal(pounce.counter.absorbed,bonus);
    assert.equal(step(s).counter.raw,tigerHit.base);
    assert.equal(step(s).counter.raw,tigerHit.base);
    assert.equal(s.warningTurn,2);
  }
  const kill=start(tiger);
  const fatal=step(kill,[attack(kill.enemyMaxHp)],['攻']);
  assert.equal(fatal.counter.acted,false);
  assert.equal(kill.warningTurn,undefined);
  assert.ok(kill.victory);
  console.log('点名排期、实骰、重投与双星盾，伏身锁定、安静削弱、额外攻和先手击杀通过');

  // 木桩每轮最多一印。阈值按实际化解量，不能用未花掉的护盾或先封掉的来袭凑数。
  const {base,threshold,perMark,releaseTurn}=rules.dummy;
  const {dummyMarks}=await load('enemyRules');
  for(const marks of [0,1,2]){
    const s=start(dummy);
    assert.equal(dummyMarks(s),0);
    for(let t=1;t<releaseTurn;t++){
      const blocked=t<=marks?(t===1?threshold:threshold*2):threshold-1;
      step(s,[shield(blocked)],[attack(threshold*2)]);
      assert.equal(dummyMarks(s),Math.min(t,marks));
    }
    assert.equal(step(s).counter.raw,base+marks*perMark);
    assert.equal(step(s).counter.raw,base);
  }
  const sealed=start(dummy);
  const absorbed=step(sealed,['封',shield(threshold*2)],[attack(threshold)]);
  assert.equal(absorbed.counter.absorbed,base);
  assert.equal(dummyMarks(sealed),0);
  const stars=start(dummy,'avatar',['weapon']);
  stars.divine=true;stars.stars=1;
  const guard=step(stars,['盾'],[attack(threshold-base)]).counter;
  assert.deepEqual([guard.absorbed,guard.starsLost,guard.spared,guard.loss],[1,1,threshold-2,0]);
  assert.equal(dummyMarks(stars),1);
  assert.equal(dummyMarks(start(dummy)),0);

  // 三名旧地图关主、普通同招敌人不带特殊规则，旧配置不应因角色名字而获得新机制。
  for(const id of ['boss0','boss1','boss2','ty_foe_b5','ty_foe_c19']){
    const s=start(id);
    for(let t=1;t<=5;t++){
      const r=step(s,[],['攻']);
      assert.equal(r.counter.raw,1);
      assert.ok(!r.effects.some(e=>Object.values(names).includes(e.name)));
      assert.equal(tradeBridgeTicket(s),false);
    }
  }
  const defs=structuredClone(ENEMY_MAP);
  const mixed=['combo','ward','avatar','fortune'];
  let fights=0;
  for(const id of Object.keys(names))for(const style of [...STYLES.map(d=>d.id),mixed,'']){
    const s=start(id,style);
    if(!s.dummy)assert.equal(enemyRule({...s,signature:undefined}),undefined);
    for(let t=0;t<9&&!s.over;t++){
      prepareCombatRoll(s);
      if(t%2===0&&s.rerollsLeft)assert.ok(rerollCombat(s,[0]));
      finish(s);
    }
    fights++;
  }
  assert.deepEqual(ENEMY_MAP,defs);
  console.log('木桩刻印与溢出保护、旧图隔离、七对手 '+fights+' 场实骰预览和结算一致通过');

  // 真实家园入口验证金装和满修。试武场直开的模拟状态不能替代完整首胜流程。
  G.run=createEmptyRun();
  for(const u of UPGRADE_DEFS)G.save.upgrades[u.key]=u.max;
  G.save.worn=slots.map(slot=>item('combo',slot,4,3));
  assert.ok(!challengeReady());
  assert.equal(startChallenge(),undefined);
  G.save.worn=slots.map(slot=>item('combo',slot,4,5));
  for(const u of UPGRADE_DEFS){
    G.save.upgrades[u.key]--;
    assert.equal(startChallenge(),undefined);
    G.save.upgrades[u.key]++;
  }
  const c=startChallenge();
  assert.equal(c.enemyHp,DUEL.dummy.hp);
  assert.equal(dummyMarks(c),0);
  const prizeCount=G.save.vault.length;
  for(let t=1;t<releaseTurn;t++){
    // 满修时练剑只加攻击。空面配盾且不触发连击。
    step(c,[shield(threshold)],[attack(threshold-base)]);
  }
  assert.equal(dummyMarks(c),releaseTurn-1);
  const victory=step(c,[attack(c.enemyHp)],['攻']);
  assert.equal(victory.counter.raw,1+base+(releaseTurn-1)*perMark);
  assert.equal(victory.counter.acted,false);
  assert.ok(c.victory);
  assert.equal(awardChallenge(c,()=>0).id,qualityId('ty_combo_weapon4',6));
  assert.equal(awardChallenge(c),undefined);
  assert.equal(G.save.vault.length,prizeCount+1);
  assert.equal(startChallenge(),undefined);
  console.log('练功桩蓝装拦截、八项满修门槛、刻印轮先手击杀、首胜仅发一件红装通过');
}finally{
  Math.random=random;
  await server.close();
}
