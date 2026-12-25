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
  const {DUEL,STYLES,ITEM_MAP,DICE_MAP}=await load('config');
  const {qualityId}=await load('data/chestRules');
  const {parseFace,parseFaces,gearDieId}=await load('data/gearDice');
  const {startCombat,prepareCombatRoll,rerollCombat,previewCombatRoll,rollTurn}=await load('combat');
  const {trait,countIcons,icons,totalOf,grantRerolls,crownReward}=await load('schools');
  const {receive}=await load('duelResolution');
  const {stages,battleSequence}=await load('render/battle');
  const {gearText}=await load('gearText');
  const run=instantiateBoard(0),slots=['weapon','armor','shoes','trinket'];
  G.save.upgrades.rare=0;
  const equip=(style,slot,g=4,q=1)=>makeItem(qualityId(`ty_${style}_${slot}${g}`,q));
  function start(style,grade=4,level=1,pieces=slots,enemy='ty_foe_a19'){
    run.hp=run.maxHp=99;
    run.equipped=Object.fromEntries(pieces.map(slot=>[slot,equip(style,slot,grade,level)]));
    const c=startCombat({ring:0,refId:enemy,kind:'gate'});
    c.enemyHp=c.enemyMaxHp=500;
    c.signature=undefined;
    return c;
  }
  function fixed(c,hero=[],foe=[]){
    const results=(faces,pool)=>faces.map((x,k)=>{
      const die=pool[k%pool.length];
      return {face:parseFace(x),diceName:die.name,index:k%6,die};
    });
    c.pending={hero:results(hero,c.dice),foe:results(foe,c.enemyDice),rerolls:0,changed:[]};
    c.targets=foe.map((_,i)=>i);
    c.sparks=hero.map((_,i)=>i%Math.max(1,foe.length));
    c.ignite=false;
    c.opening={};
  }
  const confirm=(c,t=0)=>{
    Math.random=()=>t;
    try{return rollTurn(c)}finally{Math.random=random}
  };
  const preview=c=>{
    const before=structuredClone(c);
    Math.random=()=>assert.fail('预览不应产生新的随机结果');
    try{
      const p=previewCombatRoll(c);
      assert.deepEqual(previewCombatRoll(c),p);
      assert.deepEqual(c,before);
      return p;
    }finally{Math.random=random}
  };

  // 逐项检查基础、追击、暴伤、反击和两种神符骰。只验武器的基础骰会漏掉追加攻击降级。
  for(const {id} of STYLES)for(const [role,row] of Object.entries(DUEL.faces[id])){
    for(let g=1;g<=4;g++){
      const die=q=>DICE_MAP[gearDieId(id,role,g,q)];
      for(const [q,column] of [[1,'white'],[3,'blue']]){
        assert.deepEqual(die(q).faces,parseFaces(row[column][g-1],role==='damage'),die(q).id);
      }
      const gold=die(5);
      assert.equal(gold.quality,5);
      assert.deepEqual(gold.faces,die(3).faces,gold.id);
      if(g!==4)continue;
      const red=die(6);
      assert.equal(red.quality,6);
      assert.deepEqual(red.faces,parseFaces(row.red,role==='damage'),red.id);
      // 红骰可改变图案的组合，但六面合计要有提升，且不能丢失原有图案的总点数。
      const before=gold.faces.flatMap(icons).filter(Boolean),after=red.faces.flatMap(icons).filter(Boolean);
      assert.ok(after.length>before.length,red.id);
      for(const icon of new Set(before)){
        assert.ok(after.filter(v=>v===icon).length>=before.filter(v=>v===icon).length,red.id+' '+icon);
      }
    }
  }
  console.log('八流派金装基础与追加骰继承蓝面、红装专属面提升通过');

  // 一阶金装也享受蓝面和额外实骰。只有运势和降神在一阶开启技能。
  for(const {id} of STYLES){
    for(const q of [1,3,5]){
      const s=start(id,1,q);
      for(const d of Object.values(s.gear))assert.equal(!!gearText(d),['fortune','avatar'].includes(id),d.name);
      assert.equal(s.dice.length,q===5?4:2);
      if(!['fortune','avatar'].includes(id)){
        assert.ok(Object.values(DUEL.effects[id]).every(a=>a[0]===0));
        assert.equal(s.pending.hero.length,s.dice.length);
      }
    }
  }
  // 有双攻的骰子仍只计一次，追击骰命中继续计入，六颗攻最多加五击。
  const combo=start('combo');
  fixed(combo,['攻攻','盾攻','攻','攻','攻','攻'],['盾盾','攻']);
  assert.equal(preview(combo).breakdown.comboChases,3);
  const chain=confirm(combo);
  assert.equal(chain.breakdown.comboChases,5);
  assert.equal(chain.hits.filter(h=>h.kind==='combo').length,5);
  assert.equal(stages(chain).filter(([k,t])=>k==='strike'&&t===255).length,5);
  assert.equal(chain.hits[0].impact.raw,7);
  assert.equal(chain.hits[0].impact.absorbed,2);
  const capped=start('combo');
  fixed(capped,Array(8).fill('攻'));
  assert.equal(confirm(capped).breakdown.comboChases,trait(capped.gear.weapon,'cap'));
  assert.equal(combo.hitDice,trait(combo.gear.armor,'whenHit'));
  prepareCombatRoll(combo);
  assert.equal(combo.pending.hero.length,combo.dice.length+combo.hitDice+trait(combo.gear.shoes,'extra'));
  const mixed=start('combo',3,3,['weapon']);
  fixed(mixed,['攻攻','空']);
  assert.equal(confirm(mixed).breakdown.comboChases,0);
  // 固定掷到追击骰第一个面，金武应与蓝武一样打出双攻。
  for(const q of [3,5,6]){
    const c=start('combo',4,q,['weapon']);
    fixed(c,['攻','攻']);
    const extras=confirm(c).hero.filter(v=>v.bonus==='combo');
    assert.equal(extras.length,1);
    assert.equal(extras[0].die.quality,q);
    assert.equal(countIcons(extras,'attack'),2);
  }
  // 一轮只按武器加投一组暴伤，防止双暴和必暴骰相乘失控。
  for(const q of [1,3,5]){
    const pair=start('crit',4,q,['weapon']);
    const die=pair.dice.find(d=>d.type==='attack');
    assert.deepEqual(die.faces[4],parseFace('攻暴'));
    pair.pending.hero=[{die,index:4,face:die.faces[4]}];
    pair.pending.foe=[];
    const facePreview=preview(pair);
    assert.equal(facePreview.power,1+DUEL.critHit);
    const r=confirm(pair);
    assert.equal(r.hits[0].impact.raw,1);
    assert.equal(r.hits[1].kind,'crit');
    assert.equal(r.hero.filter(v=>v.bonus==='crit').length,trait(pair.gear.weapon,'dice'));
  }
  const crit=start('crit');
  fixed(crit,['暴暴','暴暴','暴','暴'],['盾']);
  const strike=confirm(crit);
  assert.equal(strike.hero.filter(x=>x.bonus==='crit').length,2);
  assert.equal(strike.strike.raw,6*DUEL.critHit+trait(crit.gear.weapon,'bonusCap'));
  assert.equal(strike.hits[0].kind,'crit');
  run.hp=1;
  prepareCombatRoll(crit);
  assert.equal(crit.pending.hero.filter(x=>x.die.special==='forcedCrit').length,1);
  const fake=start('crit',4,3);
  Math.random=()=>0;
  fake.pending=undefined;fake.shoeUses=0;
  prepareCombatRoll(fake);Math.random=random;
  assert.equal(fake.pending.hero.filter(v=>v.upgraded).length,1);
  assert.equal(fake.shoeUses,1);

  const ward=start('ward',2);
  fixed(ward,['盾盾','攻盾'],['盾盾','攻']);
  const bash=confirm(ward);
  const bashDamage=Math.floor(3*trait(ward.gear.weapon,'damagePct')/100);
  assert.equal(bash.breakdown.converted,bashDamage);
  assert.equal(bash.strike.raw,1+bashDamage);
  assert.equal(bash.strike.loss,Math.max(0,bashDamage-1));
  assert.equal(bash.counter.absorbed,1);
  assert.equal(ward.carry,2);
  fixed(ward,['盾盾'],['攻攻']);
  assert.equal(preview(ward).breakdown.converted,0);
  assert.equal(confirm(ward).counter.guard,4);
  for(const g of [2,3,4]){
    const c=start('ward',g);
    const pct=trait(c.gear.weapon,'damagePct'),cap=trait(c.gear.armor,'carryCap');
    assert.match(gearText(c.gear.weapon),new RegExp(pct+'%'));
    assert.ok(gearText(c.gear.armor).includes('至多保留 '+cap+' 点'));
    const crown=start('ward',g,1,['trinket']);
    const shieldDie={face:parseFace('盾盾')};
    const interval=trait(crown.gear.trinket,'rerollEvery');
    assert.equal(crownReward(crown,Array(interval-1).fill(shieldDie),0,0),0);
    assert.equal(crownReward(crown,[shieldDie],0,0),1,'带盾骰按颗计数，跨轮补足门槛返一次');
    const weaponOnly=start('ward',g,1,['weapon']);
    fixed(weaponOnly,['盾盾','盾盾','盾盾','盾盾','盾盾']);
    assert.equal(confirm(weaponOnly).breakdown.converted,[0,0,7,8,9][g],'相同 10 盾，升阶猛击必须更强');
    fixed(c,['盾盾','盾盾','盾盾','盾'],['攻']);
    const p=preview(c);
    assert.equal(p.breakdown.converted,Math.floor(7*pct/100));
    assert.equal(p.playerShield,7,'猛击不消耗护盾');
    const r=confirm(c);
    assert.equal(r.strike.raw,p.breakdown.converted);
    assert.equal(r.counter.remaining,6);
    assert.equal(c.carry,Math.min(6,cap));
    fixed(c,['盾盾'],['攻攻']);
    assert.equal(preview(c).breakdown.converted,0,'双盾面和上轮留盾都不能凑成两颗带盾骰');
    c.carry=1;
    fixed(c,['盾','盾'],['攻攻']);
    assert.equal(confirm(c).breakdown.converted,Math.floor(3*pct/100),'留盾参与伤害基数');
    assert.equal(c.carry,1,'余盾不足上限时只保留实际余量');
    fixed(c,[],['攻']);
    assert.equal(confirm(c).counter.absorbed,1);
    assert.equal(c.carry,0);
    const burning=start('poison',g);
    burning.fires=[44];
    fixed(burning,[],['空']);
    assert.equal(preview(burning).playerShield,trait(burning.gear.armor,'fireShieldCap'));
  }
  for(const g of [1,2,3,4]){
    const star=start('fortune',g);
    star.rerollsLeft=0;
    fixed(star,Array(5).fill('星星'));
    assert.equal(confirm(star).rerollGain,trait(star.gear.trinket,'refundCap'));
    const a=start('avatar',g);
    if(!a.divine){
      fixed(a,['星']);confirm(a);prepareCombatRoll(a);
    }
    assert.equal(a.opening.rerolls,trait(a.gear.trinket,'rerolls'));
    for(let i=0;i<=trait(a.gear.trinket,'sustain');i++){
      a.rerollsLeft=0;
      fixed(a);confirm(a);prepareCombatRoll(a);
      assert.equal(a.rerollsLeft,Number(i<trait(a.gear.trinket,'sustain')));
      prepareCombatRoll(a);
      assert.equal(a.rerollsLeft,Number(i<trait(a.gear.trinket,'sustain')),'反复预览不重复返还');
    }
  }
  console.log('叠甲门槛、猛击比例及留盾、火盾上限、运势和降神冠成长通过');
  const back=start('counter',4,3);
  fixed(back,Array(8).fill('盾盾'),Array(5).fill('攻攻攻'));
  assert.equal(confirm(back).counter.loss,0);
  assert.equal(back.counterDice,trait(back.gear.weapon,'cap'));
  Math.random=()=>0;prepareCombatRoll(back);Math.random=random;
  const riposte=rollTurn(back);
  assert.equal(riposte.hits.filter(x=>x.kind==='counter').length,trait(back.gear.weapon,'cap'));
  fixed(back,[],[]);
  assert.ok(confirm(back).counter.guard>0);
  assert.equal(back.counterDice,0);
  console.log('一阶门槛、逐次追击、暴伤上限、转盾与反击通过');

  const fire=start('poison',2);
  fire.fires=[2,1];
  fixed(fire,['火'],['盾盾','空']);
  const lit=preview(fire);
  assert.equal(lit.fire.burn,3);
  assert.deepEqual(lit.fire.fires,[2,1]);
  assert.equal(lit.strike.absorbed,2);
  assert.equal(lit.strike.loss,1);
  assert.equal(lit.playerShield,2);
  confirm(fire);
  for(let k=0;k<6;k++){
    fixed(fire,[],['空','空']);confirm(fire);
    assert.deepEqual(fire.fires,[2,1]);
  }
  fixed(fire,['封'],['攻盾','攻盾']);
  const frozen=confirm(fire);
  assert.equal(frozen.hits[0].kind,'poison');
  assert.equal(frozen.strike.loss,0);
  assert.deepEqual(fire.fires,[2,0]);
  fixed(fire,[],['攻盾','空']);
  const again=confirm(fire);
  assert.ok(!again.foe[0].sealed);
  assert.equal(again.strike.raw,2);
  assert.equal(again.strike.loss,1);
  assert.deepEqual(fire.fires,[1,0]);
  const seal=start('seal');
  fixed(seal,Array(4).fill('封'),['攻盾','盾盾','攻攻','攻攻']);
  const lock=confirm(seal);
  assert.equal(lock.foe.filter(d=>d.sealed).length,DUEL.seal.bossMax);
  assert.equal(lock.counter.raw,4);
  assert.equal(lock.strike.guard,0);
  assert.equal(lock.strike.raw,2*trait(seal.gear.weapon,'damage')+DUEL.seal.excessCap);
  fixed(seal,[],['攻']);
  assert.equal(confirm(seal).counter.guard,trait(seal.gear.armor,'shield'));
  assert.equal(seal.returnGuard,0);
  console.log('火层跨轮、复合面一次触发、灼烧抵盾、封印仅本轮及关主上限通过');

  const fortune=start('fortune');
  fixed(fortune,['星星','攻星','盾星']);
  assert.equal(confirm(fortune).strike.raw,1);
  assert.equal(fortune.stars,4);
  for(let k=0;k<3;k++){
    fixed(fortune);
    const p=preview(fortune);
    assert.equal(p.power,4);assert.equal(p.playerShield,4);
    confirm(fortune);
    assert.equal(fortune.stars,4);
  }
  assert.equal(start('fortune').stars,0);
  const god=start('avatar',1);
  assert.equal(god.divine,undefined);
  fixed(god,['星']);
  confirm(god);
  assert.equal(god.stars,DUEL.avatarStars);
  prepareCombatRoll(god);
  assert.ok(god.divine);
  assert.ok(god.pending.hero.every(d=>d.face.icon==='divine'));
  assert.ok(battleSequence(god,'resolve',false).some(p=>p[0]==='invoke'));
  assert.ok(god.pending.hero.some(d=>d.die.special==='divineDefense'));
  const power=countIcons(god.pending.hero,'divine');
  assert.ok(power>=2);
  god.pending.foe=[];god.targets=[];
  assert.equal(confirm(god).strike.raw,power);
  god.stars=2;
  fixed(god,['盾盾'],['攻攻攻','攻攻攻','攻']);
  const exit=confirm(god);
  assert.deepEqual([exit.counter.absorbed,exit.counter.starsLost,exit.counter.spared,exit.counter.loss],[2,2,3,0]);
  assert.equal(exit.exited,DUEL.avatarNames[0]);
  assert.equal(god.stars,0);assert.ok(!god.divine);
  prepareCombatRoll(god);
  assert.ok(god.pending.hero.every(d=>!d.divine));
  fixed(god,[],['攻攻攻']);
  assert.equal(confirm(god).counter.loss,3-trait(god.gear.armor,'exitShield'));
  assert.equal(god.carry,0);
  assert.equal(receive(5,5,2,true,3,true).starsLost,undefined);
  assert.equal(receive(9,0,5,false,3,true).loss,0);
  assert.equal(receive(2,0,5,true,3,true).starsLost,2);
  for(let rank=1;rank<=4;rank++){
    const d=start('avatar',rank,3);
    if(rank>1)assert.equal(d.opening.divine,DUEL.avatarNames[rank-1]);
  }
  console.log('星跨轮不消耗、战后清空、两种神符攻击、护盾先挡与退神免溢出通过');

  G.save.upgrades.rare=3;
  const enhanced=start('avatar',4,5);
  const pips=countIcons(enhanced.pending.hero,'divine');
  const hit=confirm(enhanced);
  assert.equal(hit.strike.raw,pips+1);
  assert.deepEqual(hit.hits.map(h=>h.kind),['divine']);
  // 真实首胜只能取得一件红装。变身后按每颗骰的原始品质换面，器灵仍只加一颗。
  G.save.upgrades.technique=1;
  G.save.unlockedTechniques=run.techniques=['ty_avatar_weapon4'];
  for(const redSlot of ['weapon','armor']){
    run.equipped=Object.fromEntries(slots.map(slot=>[slot,equip('avatar',slot,4,slot===redSlot?6:5)]));
    const divine=startCombat({ring:0,refId:'ty_foe_a19',kind:'gate'});
    const dice=divine.pending.hero.map(v=>v.die);
    assert.ok(divine.divine);
    assert.equal(dice.length,12);
    assert.equal(dice.filter(d=>d.quality===6).length,6);
    assert.equal(dice.filter(d=>d.quality===5).length,6);
    assert.equal(dice.filter(d=>d.spirit).length,1);
    assert.equal(dice.find(d=>d.spirit).quality,5);
    for(const die of dice){
      const role=die.type==='attack'?'divineAttack':'divineDefense';
      const row=DUEL.faces.avatar[role];
      assert.deepEqual(die.faces,parseFaces(die.quality===6?row.red:row.blue[3]));
    }
  }
  G.save.upgrades.technique=0;
  G.save.unlockedTechniques=run.techniques=[];
  console.log('金武追击和红金混装变身、器灵单骰与品质保留通过');
  const force=start('crit',1,3);
  fixed(force,['暴']);
  const critical=confirm(force);
  assert.equal(critical.strike.raw,DUEL.critHit+1);
  assert.deepEqual(critical.hits.map(h=>h.kind),['crit']);
  G.save.upgrades.rare=0;
  const reroll=start('combo',3,3);
  assert.equal(reroll.rerollsLeft,2);
  const copy=structuredClone(reroll.pending);
  for(const wrong of [[],[0,0],[-1],[1.1],[0,100]])assert.equal(rerollCombat(reroll,wrong),false);
  assert.deepEqual(reroll.pending,copy);
  assert.equal(reroll.rerollsLeft,2);
  assert.equal(rerollCombat(reroll,[0,2]),true);
  assert.deepEqual(reroll.pending.foe,copy.foe);
  assert.deepEqual(reroll.pending.hero[1],copy.hero[1]);
  fixed(reroll,[],[]);confirm(reroll);prepareCombatRoll(reroll);
  assert.equal(reroll.rerollsLeft,1);
  let gained=grantRerolls(reroll,300);
  assert.equal(reroll.rerollsLeft,5);
  for(let i=0;i<10;i++){
    assert.ok(rerollCombat(reroll,[0]));
    gained+=grantRerolls(reroll,1);
  }
  assert.ok(gained>5&&reroll.rerollsLeft===5);
  assert.equal(start('combo').rerollsLeft,2);
  assert.equal(crownReward(reroll,[],0,0),0);

  let cases=0;
  for(const {id} of STYLES)for(let g=1;g<=4;g++)for(const q of (g===4?[1,3,5,6]:[1,3,5])){
    const c=start(id,g,q,q===6?slots.slice(0,2):slots);
    for(let i=0;i<8&&!c.over;i++){
      prepareCombatRoll(c);
      const p=preview(c);
      if(i%2===0&&c.rerollsLeft)assert.ok(rerollCombat(c,[0,c.pending.hero.length-1]));
      const decision=preview(c);
      const report=rollTurn(c);
      assert.equal(report.strike.raw,totalOf(report.breakdown.attack));
      assert.equal(report.counter.guard,totalOf(report.breakdown.guard));
      assert.equal(report.counter.guard,decision.playerShield);
      assert.equal(report.strike.guard,decision.enemyShield);
      assert.equal(report.counter.raw,decision.incoming);
      assert.equal(report.strike.raw,report.hits.reduce((t,h)=>t+h.impact.raw,0));
      assert.equal(report.strike.loss,report.hits.reduce((t,h)=>t+h.impact.loss,0));
      assert.equal(report.strike.absorbed,report.hits.reduce((t,h)=>t+h.impact.absorbed,0));
      assert.ok(report.strike.raw>=decision.power);
      assert.ok(p.fire.burn>=0&&c.rerollsLeft<=DUEL.rerollCap);
      assert.equal(stages(report).filter(x=>x[0]==='strike').length,report.hits.length);
      cases++;
    }
  }
  console.log('选骰重投、持有上限与累计获取、白蓝金赤四阶预览和实战核对',cases,'回合通过');
}finally{Math.random=original;await server.close()}
