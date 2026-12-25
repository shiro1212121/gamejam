/** 内存新档。脚本复用运行时配置、物品、器灵和战斗模块，不读玩家存档。 */
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {build}=createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
const modules=['state','config','board','equipment','loot','progression','combat','chestRoll','data/chestRules','story','storyGoal','encounters','haul','spirits','data/validate','data/load'];
const src=await build({
  stdin:{resolveDir:process.cwd(),contents:modules.map(m=>'export * as '+m.split('/').at(-1)+' from "./src/'+m+'"').join(';\n')},
  bundle:true,write:false,platform:'node',format:'cjs',target:'node18',define:{'import.meta.env.BASE_URL':'"/"'}
});
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const engine={exports:{}};
new Function('module','exports',src.outputFiles[0].text)(engine,engine.exports);
export const {state,config,board,equipment,loot,progression,combat,chestRoll,chestRules,story,storyGoal,encounters,haul,spirits,validate,load}=engine.exports;
export const {G}=state;
export const fresh=structuredClone(G.save);
export const map=config.activeMap();
assert.equal(map.id,'taoyuan');
export const slots=['weapon','armor','trinket','shoes'];
// 测试用阶段，依次是武衣饰鞋阶数、强身与练剑等级、四件品质、已激活的器灵。
// 阶段不写入游戏，固定试打、地图供给校验与实走装备统计使用同一套门槛。
export const levels=[50,70,90,100];
export const tiers=[
  [['1111',0],['2111',1],['2212',1],['2222',1]],
  [['2222',1],['2322',2],['3333',2],['3333',2,'1111',['weapon2','armor2']]],
  [['3333',2],['4444',2],['4444',3,'3333',['weapon4','armor4']],['4444',3,'5555',['weapon4','armor4','weapon3']]],
];
export const gradeTarget=(ring,gate=false)=>tiers[ring][gate?2:1][0];
export function stream(seed){
  return ()=>{seed=(seed+0x6d2b79f5)|0;let x=Math.imul(seed^(seed>>>15),1|seed);
    x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296;};
}
export function buildHero(id,profile){
  const {grades,quality='1111',health=0,rare=0,arts=[],loss=0}=profile;
  G.save=structuredClone(fresh);
  const techniques=arts.map(x=>'ty_'+id+'_'+x);
  Object.assign(G.save.upgrades,{health,rare,technique:arts.length});
  G.save.techniques=G.save.unlockedTechniques=techniques;
  const maxHp=state.startingHp();
  G.run={...state.createEmptyRun(),active:true,hp:maxHp-loss,maxHp,techniques};
  for(const [i,k] of slots.entries())if(+grades[i]){
    const key=chestRules.qualityId('ty_'+id+'_'+k+grades[i],+quality[i]);
    const d=config.ITEM_MAP[key];
    assert.equal(d?.slot,k,key);
    assert.equal(d?.lootLevel,+quality[i],key);
    G.run.equipped[k]=state.makeItem(key);
  }
  assert.equal(state.activeSpirits().length,arts.length);
}
export function fight(t){
  const s=combat.startCombat(t);
  let turns=0;
  while(!s.over&&turns<240){
    combat.prepareCombatRoll(s);
    if(s.rerollsLeft>0){
      const blanks=s.pending.hero.flatMap((v,i)=>v.face.icon||v.face.extra?[]:[i]);
      if(blanks.length)combat.rerollCombat(s,blanks);
    }
    combat.rollTurn(s);turns++;
  }
  assert(s.over,'斗法超过240回合 '+t.refId);
  return {win:Number(!!s.victory),turns,rewards:s.rewardIds};
}
export function measure(refId,profile,id,n,seed=4351){
  const e=config.ENEMY_MAP[refId],t={refId,kind:e.boss?'gate':'enemy',ring:e.ring};
  buildHero(id,profile);
  const hp=G.run.hp;
  let wins=0,total=0;
  for(let i=0;i<n;i++){
    Math.random=stream(seed+Math.imul(i+1,27077));
    G.run.hp=hp;
    const result=fight(t);
    wins+=result.win;total+=result.turns;
  }
  return {hp,wins,n,win:wins/n,rounds:total/n};
}
