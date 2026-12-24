/** 受控战斗对照。固定装备、操作和初始生命，比较携带者的战斗难度。 */
import {createServer} from 'vite';
import assert from 'node:assert/strict';

const perStyle=Number(process.argv[2]||100);
assert.ok(Number.isSafeInteger(perStyle)&&perStyle>0);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const random=Math.random;
try{
  const {BASE,ENEMIES,STYLES,ITEM_MAP}=await load('config');
  const {G,makeItem,startingHp}=await load('state');
  const {instantiateBoard}=await load('board');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn}=await load('combat');
  const start=BASE.techniqueStartRing;
  const run=instantiateBoard(0);
  const slots=['weapon','armor','shoes','trinket'];
  const elite=process.argv.includes('--elite');
  const cases=STYLES.flatMap((style,i)=>(elite?[false]:[false,true]).map(mixed=>({style,second:mixed?STYLES[(i+3)%STYLES.length]:style})));
  const fights=perStyle*cases.length;
  const pct=n=>(100*n/fights).toFixed(1)+'%';
  const {qualityId}=await load('data/chestRules');
  function measure(def,mode,{active=true,quality=1,better=false,training,injury=6}={}) {
    const grade=def.ring+1;
    const u=G.save.upgrades;
    u.rare=training??(grade===1?1:2);
    u.health=grade===3?2:1;
    BASE.techniqueStartRing=active?start:999;
    const tile={refId:def.id,ring:def.ring,kind:def.boss?'gate':'enemy'};
    let wins=0,rounds=0,triggered=0,remaining=0,stalls=0;
    const byStyle=[];
    for(const [i,{style,second}] of cases.entries()){
      const before=wins;
      run.equipped=Object.fromEntries(slots.map((slot,k)=>{
        const id=qualityId('ty_'+(k%2?second:style).id+'_'+slot+(better&&!k?4:grade),quality);
        assert.ok(ITEM_MAP[id],id);
        return [slot,makeItem(id)];
      }));
      const weapon='ty_'+style.id+'_weapon'+grade,armor='ty_'+second.id+'_armor'+grade;
      for(let j=0;j<perStyle;j++){
        const picks=mode==='空槽'?[]:mode==='一攻'?[weapon]:[weapon,armor];
        G.save.unlockedTechniques=[...picks];
        u.technique=picks.length;
        run.techniques=[...picks];
        let seed=(389441+Math.imul(i+1,73856093)+Math.imul(j+1,19349663))>>>0;
        Math.random=()=>{
          seed=(seed+0x6d2b79f5)|0;
          let n=Math.imul(seed^(seed>>>15),1|seed);
          n^=n+Math.imul(n^(n>>>7),61|n);
          return ((n^(n>>>14))>>>0)/4294967296;
        };
        run.maxHp=startingHp();run.hp=run.maxHp-injury;
        const combat=startCombat(tile);
        let used=false;
        while(!combat.over&&combat.turn<=60){
          prepareCombatRoll(combat);
          const blanks=combat.pending.hero.flatMap((r,k)=>r.face.icon||r.face.extra?[]:[k]);
          if(blanks.length)rerollCombat(combat,blanks);
          const report=rollTurn(combat);
          if(report.enemyTechnique)used=true;
          rounds++;
        }
        if(!combat.over)stalls++;
        if(combat.victory)wins++;
        if(used)triggered++;
        remaining+=run.hp;
      }
      if(elite)byStyle.push(((wins-before)*100/perStyle).toFixed(1)+'%');
    }
    BASE.techniqueStartRing=start;
    Math.random=random;
    if(elite)return [pct(wins),...byStyle];
    return [pct(wins),(rounds/fights).toFixed(1),(remaining/fights).toFixed(1),pct(triggered),stalls];
  }
  if(elite){
    console.log('每个流派',perStyle,'场，满血同系空槽。平均',STYLES.map(d=>d.name).join(' '));
    for(const def of ENEMIES.filter(e=>e.elite&&e.techniqueId)){
      console.log(def.name,'无怪物招式',measure(def,'空槽',{injury:0,active:false}).join(' '));
      console.log(def.name,'有怪物招式',measure(def,'空槽',{injury:0}).join(' '));
    }
  }else{
    console.log('每组',fights,'场，缺 6 血进场。胜率/平均回合/余血/怪物招式生效比例/超时');
    for(const def of ENEMIES.filter(e=>e.boss&&e.id.startsWith('ty_foe_'))){
      for(const quality of [1,3,5]){
        const label=({1:'白',3:'蓝',5:'金'})[quality];
        console.log(def.name,label,'空槽',measure(def,'空槽',{quality}).join('/'),
          '空槽满血',measure(def,'空槽',{quality,injury:0}).join('/'),
          '一攻器灵',measure(def,'一攻',{quality}).join('/'),
          '攻防各一器灵',measure(def,'一攻一防',{quality}).join('/'));
      }
      if(def.ring===2)console.log(def.name,'白装练剑三',measure(def,'空槽',{training:3}).join('/'),
        '练剑二换四阶武器',measure(def,'空槽',{better:true}).join('/'));
    }
  }
}finally{Math.random=random;await server.close()}
