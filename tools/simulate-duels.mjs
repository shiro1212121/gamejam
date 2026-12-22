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
  const prior={ty_foe_a19:13,ty_foe_b21:23,ty_foe_c22:36};
  const cloud=['art_counter','art_combo','art_crit','art_ward'];
  const inner=['art_poison','art_avatar','art_fortune','art_seal'];
  function measure(def,mode,{active=true,hp=def.hp,better=false,training,injury=6}={}) {
    const grade=def.ring+1;
    const u=G.save.upgrades;
    u.rare=training??(grade===1?1:2);
    u.health=grade===3?2:1;
    BASE.techniqueStartRing=active?start:999;
    const tile={refId:def.id,ring:def.ring,kind:def.boss?'gate':'enemy'};
    const savedHp=def.hp;
    def.hp=hp;
    let wins=0,rounds=0,triggered=0,remaining=0,stalls=0;
    const byStyle=[];
    for(const [i,{style,second}] of cases.entries()){
      const before=wins;
      run.equipped=Object.fromEntries(slots.map((slot,k)=>{
        const id='ty_'+(k%2?second:style).id+'_'+slot+(better&&!k?4:grade);
        assert.ok(ITEM_MAP[id],id);
        return [slot,makeItem(id)];
      }));
      const matched=[...new Set([style.techniqueId,'art_avatar','art_fortune','art_counter'])].slice(0,grade===1?1:2);
      for(let j=0;j<perStyle;j++){
        const picks=mode==='空槽'?[]:mode==='云桥一门'?[cloud[j%4]]:
          mode==='两区各一门'?[cloud[j%4],inner[(j>>2)%4]]:matched;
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
    def.hp=savedHp;
    BASE.techniqueStartRing=start;
    Math.random=random;
    if(elite)return [pct(wins),...byStyle];
    return [pct(wins),(rounds/fights).toFixed(1),(remaining/fights).toFixed(1),pct(triggered),stalls];
  }
  if(elite){
    console.log('每个流派',perStyle,'场，满血同系空槽。平均',STYLES.map(d=>d.name).join(' '));
    for(const def of ENEMIES.filter(e=>e.elite&&e.techniqueId)){
      console.log(def.name,'无敌方心法',measure(def,'空槽',{injury:0,active:false}).join(' '));
      console.log(def.name,'有敌方心法',measure(def,'空槽',{injury:0}).join(' '));
    }
  }else{
    console.log('每组',fights,'场，缺 6 血进场。胜率/平均回合/余血/敌方心法生效比例/超时');
    for(const def of ENEMIES.filter(e=>prior[e.id])){
      const hp=prior[def.id],mode=['空槽','云桥一门','两区各一门'][def.ring];
      console.log(def.name,hp,'→',def.hp,'旧规则本系',measure(def,'本系',{active:false,hp}).join('/'));
      for(const art of new Set(['空槽',mode,'本系'])){
        if(!def.ring&&art!=='空槽')continue;
        console.log(' ',art,'调血前',measure(def,art,{hp}).join('/'),'调血后',measure(def,art).join('/'));
      }
      console.log(' ',mode,'满血进场',measure(def,mode,{injury:0}).join('/'));
      if(def.ring===2){
        for(const art of [mode,'本系']){
          console.log(' ',art,'练剑三',measure(def,art,{training:3}).join('/'),
            '练剑二换四阶武器',measure(def,art,{better:true}).join('/'));
        }
      }
    }
  }
}finally{Math.random=random;await server.close()}
