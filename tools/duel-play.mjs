// 只在本地开发服务器中运行。外页只读配置，子页在游戏脚本启动前改用两份内存存储。
import { defaultConfig, DRAFT_KEY, parseConfig } from '../src/data/load.ts';
import { SAVE_KEY } from '../src/data/keys.ts';
import { taskKeys, sceneKeys } from '../src/data/story.ts';
import { validateConfig } from '../src/data/validate.ts';
import { qualityId } from '../src/data/chestRules.ts';

const $=id=>document.getElementById(id);
const standard=defaultConfig(),params=new URLSearchParams(location.search);
const grades=['一阶','二阶','三阶','四阶'];
const colors={white:'白',blue:'蓝',gold:'金',sword:'红武',robe:'红衣'};
const style=id=>standard.styles.find(v=>v.id===id);
const tiers=[1,2,3,4];
const levels={white:1,blue:3,gold:5,sword:5,robe:5};
const slots=['weapon','armor','trinket','shoes'];
const triple=art=>art==='atk'||art==='def';
let school=style(params.get('style'))?.id||'combo';
let tier=tiers.includes(Number(params.get('tier')))?Number(params.get('tier')):3;
let color=Object.hasOwn(colors,params.get('q'))?params.get('q'):'blue';
let html='',busy=false,current='';
const dummy=()=>$('foe').value==='3';
const selectedBuild=()=>dummy()?'max':$('build').value;
const choices=()=>[school,tier,color,$('foe').value,selectedBuild(),$('swap').value,$('spirit').value,$('full').checked,$('draft').checked].join('/');
const isRed=()=>color==='sword'||color==='robe';
const notice=(text='',error=false)=>{$('notice').textContent=text;$('notice').classList.toggle('error',error)};
function select(id,items,fn){
  for(const [key,label,tone] of items){
    const btn=document.createElement('button');
    btn.type='button';btn.dataset.key=key;btn.textContent=label;
    if(tone)btn.style.setProperty('--tone',tone);
    btn.onclick=()=>{fn(key);update()};
    $(id).append(btn);
  }
}
function update(){
  const trial=dummy();
  if(tier!==4&&isRed())color='gold';
  // 切到练功桩时临时锁定条件，返回关主后仍保留原有选择。
  const rank=trial?4:tier,shade=trial?'gold':color;
  for(const [id,key] of [['tier',rank],['quality',shade],['schools',school]]){
    for(const b of $(id).children){
      b.setAttribute('aria-pressed',String(b.dataset.key===String(key)));
      b.disabled=id!=='schools'&&trial||id==='quality'&&['sword','robe'].includes(b.dataset.key)&&rank!==4;
    }
  }
  $('desc').textContent=rank===1&&!['fortune','avatar'].includes(school)?
    '一阶只看骰面。升到二阶，'+style(school).desc:style(school).desc;
  $('training').hidden=trial;
  $('swap-wrap').hidden=trial;
  $('equipment').classList.toggle('fixed',trial);
  const book=new URL($('book').href);
  book.search=new URLSearchParams({style:school,tier:rank,q:shade}).toString();
  $('book').href=book.href;
  $('full').disabled=trial;
  $('build').disabled=trial;
  const build=selectedBuild(),spirit=$('spirit');
  spirit.disabled=build==='zero';
  for(const option of spirit.options)option.disabled=rank===1&&triple(option.value);
  if(spirit.disabled||spirit.selectedOptions[0]?.disabled)spirit.value='';
  const extra=spirit.value==='atk'?'武':'衣';
  $('loadout').textContent=build==='zero'?'全部修炼为零，器灵槽关闭。':
    triple(spirit.value)?`同流派器灵 · ${grades[rank-1]}武、${grades[rank-1]}衣、${grades[rank-2]}${extra}。`:
    rank===1?'一阶没有更低阶器灵，最多模拟两槽。':'三槽使用同阶武、衣，再加低一阶的同流派武或衣。';
  $('swap').disabled=trial||isRed();
  for(const o of $('swap').options){
    o.disabled=o.value==='shoes'?school==='avatar':!!o.value&&color==='gold';
  }
  if($('swap').selectedOptions[0]?.disabled||isRed())$('swap').value='';
  const url=new URL(location.href);
  for(const [k,v] of Object.entries({style:school,tier:rank,q:shade,foe:$('foe').value,build,swap:trial?'':$('swap').value,
    spirit:spirit.value,full:trial||$('full').checked?'1':'',draft:$('draft').checked?'1':''})){
    if(v)url.searchParams.set(k,v);else url.searchParams.delete(k);
  }
  history.replaceState(null,'',url);
  $('go').disabled=busy||!html;
  $('go').textContent=busy?'正在入场…':current===choices()?'再打一场':'按所选配置开战';
  if(!busy)notice();
}
function memory(){
  const m=new Map();
  return {getItem:k=>m.get(String(k))??null,setItem:(k,v)=>m.set(String(k),String(v)),
    removeItem:k=>m.delete(String(k)),clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}};
}

function plan(){
  const storage=memory();
  let config=standard;
  if($('draft').checked){
    const raw=localStorage.getItem(DRAFT_KEY);
    if(!raw)throw Error('没有本地草稿，请先在配置台调整数值或取消勾选。');
    config=parseConfig(raw);
    if(config.meta.activeMapId!=='taoyuan'||validateConfig(config).some(x=>x.level==='error'))
      throw Error('请在配置台选择桃源地图并修复草稿错误。');
    storage.setItem(DRAFT_KEY,raw);
  }
  const trial=dummy(),rank=trial?4:tier,shade=trial?'gold':color;
  const target=$('foe').value,build=selectedBuild();
  const elite=target.startsWith('ty_guard_')?config.enemies.find(e=>e.id===target&&e.elite):undefined;
  if(target.startsWith('ty_guard_')&&!elite)throw Error('当前配置缺少精英 '+target);
  const ring=elite?.ring??(target==='auto'?Math.min(rank-1,2):Number(target));
  const swap=trial?'':$('swap').value,art=$('spirit').value;
  const baseId=slot=>'ty_'+(swap==='shoes'&&slot==='shoes'?'avatar':school)+'_'+slot+rank;
  const worn=slots.map(slot=>{
    const red=slot==='weapon'&&shade==='sword'||slot==='armor'&&shade==='robe';
    const quality=red?6:swap===slot&&slot!=='shoes'?5:levels[shade];
    if(!config.items.some(x=>x.id===baseId(slot)))throw Error('缺少装备 '+baseId(slot));
    return {uid:'trial-'+slot,defId:qualityId(baseId(slot),quality)};
  });
  const spirits=['weapon','armor'].filter(slot=>art===slot||art==='both'||triple(art)).map(baseId);
  if(triple(art))spirits.push('ty_'+school+'_'+(art==='atk'?'weapon':'armor')+(rank-1));
  for(const id of spirits)if(!config.items.some(x=>x.id===id))throw Error('缺少器灵原款 '+id);
  const upgrades=build==='stage'?{technique:spirits.length,rare:ring===0?1:2,health:ring===2?2:1}:
    Object.fromEntries(config.balance.upgradeDefs.map(u=>[u.key,build==='max'?u.max:0]));
  storage.setItem(SAVE_KEY,JSON.stringify({version:19,runs:4,introSeen:true,guides:['move','gear','search','battle'],
    story:{done:taskKeys,rewarded:taskKeys,read:sceneKeys,paid:true,readLock:true},upgrades,worn,
    unlockedRing:2,spiritSeen:true,techniques:spirits,unlockedTechniques:spirits}));
  const foe=trial?'练功桩':elite?'精英·'+elite.name:config.rings[ring].bossName;
  const title=[style(school).name,grades[rank-1]+colors[shade],swap?$('swap').selectedOptions[0].textContent:'',
    {stage:'按圈修炼',zero:'零修',max:'满修'}[build],art?$('spirit').selectedOptions[0].textContent:'',foe].filter(Boolean).join(' · ');
  return {storage,trial,ring,eliteId:elite?.id,spirits,title,full:trial||$('full').checked,draft:$('draft').checked};
}

async function launch(){
  if(!html||busy)return;
  busy=true;update();
  $('setup').querySelector('fieldset').disabled=true;
  let problem;
  try{
    const {storage,trial,ring,eliteId,spirits,title,full,draft}=plan();
    const f=document.createElement('iframe');
    f.title='搜神榜·桃源记｜斗法试打';
    const ready=new Promise(r=>f.onload=r);
    f.srcdoc=html;
    $('viewport').replaceChildren(f);
    notice('正在布置场地…');
    await ready;
    const w=f.contentWindow,d=w.document,session=memory();
    Object.defineProperties(w,{localStorage:{value:storage},sessionStorage:{value:session}});
    if(w.localStorage!==storage||w.sessionStorage!==session)throw Error('未能隔离存档，已停止。');
    d.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault()},true);
    w.addEventListener('error',e=>{problem=e.message});
    const main=d.createElement('script');
    main.type='module';main.src='/src/entry.ts';main.onerror=()=>{problem='无法加载游戏模块'};
    d.body.append(main);
    for(let i=0;i<500&&!problem&&!w.__MISTFALL_ACT__;i++)await new Promise(r=>setTimeout(r,30));
    if(problem)throw Error(problem);
    const state=w.__MISTFALL__,actions=w.__MISTFALL_ACT__;
    if(state?.save.worn.length!==4||!actions)throw Error('测试存档未正确载入。请检查配置和开发服务。');
    if(state.save.techniques.length!==spirits.length||spirits.some((id,i)=>state.save.techniques[i]!==id))
      throw Error('器灵未按所选配置装配，请检查原款、槽位与修炼配置。');
    if(trial){
      d.querySelector('.spot-practice').click();
      if(!actions.onChallenge())throw Error('练功桩未解锁，请检查修行与四阶金装配置。');
    }else{
      actions.onStartRun(ring);
      const r=state.run;
      const t=r.board.find(t=>t.ring===ring&&(eliteId?t.kind==='enemy'&&t.refId===eliteId:t.kind==='gate'));
      if(!t)throw Error(eliteId?'没有找到对应的精英格 '+eliteId:'没有找到对应关主。');
      if(!full)r.hp=Math.min(r.maxHp,[17,17,20][ring]);
      r.prev=r.cur;r.cur=t.id;r.step++;
      t.visited=t.explored=true;
      w.__MISTFALL_ENTER__();
    }
    if(!d.getElementById('battle'))throw Error('战斗未能开启，请检查开发服务。');
    $('current').textContent=title;
    $('detail').textContent=(draft?'配置台草稿':'随包配置')+' · 进场气血 '+state.run.hp+' / '+state.run.maxHp;
    current=choices();
  }catch(e){problem=e.message;}
  finally{
    busy=false;
    $('setup').querySelector('fieldset').disabled=false;
    update();notice(problem||'',!!problem);
  }
}
async function boot(){
  if(!import.meta.env.DEV)throw Error('请用项目的 Vite 开发服务打开试武场。');
  select('schools',standard.styles.map(({id,name})=>[id,name]),v=>school=v);
  select('tier',tiers.map((n,i)=>[n,grades[i]]),v=>tier=v);
  select('quality',Object.entries(colors).map(([id,n])=>[id,n,standard.duel.colors[id]||standard.duel.colors.red]),v=>color=v);
  for(const key of ['foe','swap','spirit','build']){
    const v=params.get(key);
    if([...$(key).options].some(o=>o.value===v))$(key).value=v;
  }
  $('full').checked=params.get('full')==='1';
  $('draft').checked=params.get('draft')==='1';
  $('setup').onchange=update;
  $('setup').onsubmit=e=>{e.preventDefault();launch();if(matchMedia('(max-width:880px)').matches)$('arena').scrollIntoView()};
  const doc=new DOMParser().parseFromString(await (await fetch('/index.html')).text(),'text/html');
  if(!doc.querySelector('script[src^="/src/entry.ts"]'))throw Error('需要在本机开发服务器运行。');
  doc.querySelectorAll('script').forEach(s=>s.remove());
  const base=doc.createElement('base');base.href=location.origin+'/';doc.head.prepend(base);
  html='<!doctype html>'+doc.documentElement.outerHTML;
  await launch();
}
boot().catch(e=>notice(e.message,true));
