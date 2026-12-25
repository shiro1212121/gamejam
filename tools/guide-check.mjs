// 本页不导入游戏模块。只在已经隔离存储的子窗口里启动游戏。
const $=s=>document.querySelector(s);
const names={move:'移动',search:'搜集',gear:'装备',battle:'斗法'};
const sizes=['360x640','640x320','1280x800'];
const key='mistfall-save-v1';
const status=$('#status');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const query=new URLSearchParams(location.search);
const size=sizes.includes(query.get('size'))?query.get('size'):sizes[0];
const show=query.get('show');
let passed=0,failed=0;
function assert(ok,message){if(!ok)throw Error(message);}
async function until(test,message,timeout=3500){
  const start=performance.now();
  while(!test()){
    if(performance.now()-start>timeout)throw Error(message);
    await sleep(30);
  }
}
function report(title,error){
  const row=document.createElement('li');
  row.dataset.result=error?'fail':'pass';
  row.textContent=(error?'失败 · ':'通过 · ')+title+(error?'　'+error.message:'');
  $('#results').append(row);
  if(error)failed++;else passed++;
}
function memory(){
  const data=new Map();
  return {
    getItem:k=>data.get(String(k))??null,
    setItem:(k,v)=>data.set(String(k),String(v)),
    removeItem:k=>data.delete(String(k)),
    key:i=>Array.from(data.keys())[i]??null,
    get length(){return data.size;},
  };
}

function resize(frame,dim){
  const [width,height]=dim.split('x').map(Number);
  frame.width=width;frame.height=height;
  const scale=Math.min(1,$('aside').clientWidth/width,(innerHeight-80)/height);
  frame.style.transform='scale('+scale+')';
  Object.assign($('#viewport').style,{width:width*scale+'px',height:height*scale+'px'});
  $('#size').textContent='游戏视口 '+width+' × '+height+' · 预览 '+Math.round(scale*100)+'%';
}

async function game(html,store,dim){
  const frame=document.createElement('iframe');
  frame.title='桃源测试场景';
  const loaded=new Promise(resolve=>frame.onload=resolve);
  frame.srcdoc=html;
  $('#viewport').replaceChildren(frame);
  resize(frame,dim);
  await loaded;
  const w=frame.contentWindow,d=w.document;
  // srcdoc 中没有脚本。任一覆盖失败时直接停止，绝不退回浏览器存储。
  const session=memory();
  Object.defineProperties(w,{localStorage:{value:store},sessionStorage:{value:session}});
  assert(w.localStorage===store&&w.sessionStorage===session,'未隔离存储，已停止');
  let problem;
  w.addEventListener('error',e=>{problem=e.message;});
  const script=d.createElement('script');
  script.type='module';script.src='/src/entry.ts';
  script.onerror=()=>{problem='游戏模块加载失败';};
  d.body.append(script);
  await until(()=>problem||w.__MISTFALL_ACT__,'未找到开发环境游戏入口',15000);
  assert(!problem,problem);
  const state=w.__MISTFALL__,actions=w.__MISTFALL_ACT__;
  const find=s=>d.querySelector(s);
  const dialog=()=>find('dialog#field-guide[open]');
  const refresh=()=>w.__MISTFALL_REFRESH__();
  actions.onStartRun(0);
  await sleep(30);
  const next=find('[data-act="scene-next"]');
  if(next){
    assert(!dialog(),'剧情尚未结束就弹出了引导');
    next.click();
  }
  await until(()=>!find('.story-sheet'),'开场剧情未关闭');
  return {frame,w,d,state,actions,find,dialog,refresh,store,run:state.run};
}

async function trigger(g,id){
  const {run,w,actions,refresh,find}=g;
  if(id==='gear'){
    // 只布置地面物品，让实际拾取逻辑创建实例、安排背包位置和未读标记。
    run.board[run.cur].loot.push({id:'ty_combo_weapon1',count:1,rollKey:''});
    actions.onRetryPickup();
    assert(run.bag.some(it=>it.defId==='ty_combo_weapon1'),'装备没有入包');
    const tips=find('#loot-tips');
    if(tips.childElementCount){
      await sleep(30);
      assert(!g.dialog(),'装备引导遮住了拾取提示');
      tips.click();
      await until(()=>!tips.childElementCount,'拾取提示未退场',5000);
    }
  }else if(id==='search'||id==='battle'){
    // 从本局真实发牌中选取对应地点，省去随机岔路和其他任务。
    const tile=run.board.find(t=>t.ring===0&&t.defId!=='a10'&&
      (id==='search'?t.kind==='empty'&&t.chest&&!t.chest.opened:t.kind==='enemy'));
    assert(tile,'没有可用测试格');
    run.prev=run.cur;run.cur=tile.id;run.step++;
    tile.visited=tile.explored=true;
    w.__MISTFALL_ENTER__();
    if(id==='battle'){
      assert(!find('[data-act="combat-skip"]')||!g.dialog(),'开战演出尚未结束就弹出引导');
      w.__MISTFALL_SKIP_BATTLE__();
      await until(()=>find('[data-act="combat-roll"]'),'开战演出未结束');
    }
  }else refresh();
  await sleep(50);
}

async function layout(g,id,dim){
  const {frame,w,d}=g;
  resize(frame,dim);
  const dialog=g.dialog();
  await until(()=>w.innerWidth+'x'+w.innerHeight===dim,'视口尺寸不正确');
  await sleep(90);
  assert(dialog?.dataset.guide===id,'尺寸变化后引导消失');
  const rect=dialog.getBoundingClientRect();
  assert(rect.width&&rect.height&&rect.left>=-1&&rect.top>=-1&&
    rect.right<=w.innerWidth+1&&rect.bottom<=w.innerHeight+1,'对话框超出视口');
  assert(dialog.scrollWidth<=dialog.clientWidth+1,'内容横向溢出');
  for(const cls of ['guide-close','guide-skip','guide-do']){
    const el=dialog.querySelector('.'+cls);
    assert(el&&!el.disabled,'缺少按钮 '+cls);
    el.scrollIntoView({block:'nearest',behavior:'instant'});
    const r=el.getBoundingClientRect();
    const hit=d.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    assert(r.width&&r.height&&r.left>=-1&&r.top>=-1&&r.right<=w.innerWidth+1&&
      r.bottom<=w.innerHeight+1&&el.contains(hit),'按钮被遮挡或越界 '+cls);
  }
}

async function verify(g,id,action){
  const {w,run,state,find,dialog,refresh,store}=g;
  const before={mana:run.mana,hp:run.hp,mp:run.pendingMp,battle:find('[data-act="combat-roll"]')};
  const button=dialog().querySelector('.guide-'+action);
  assert(button,'找不到引导按钮 '+action);
  const selectBlanks=id==='battle'&&button.textContent==='选中空面';
  button.click();
  await until(()=>!dialog(),'引导没有关闭');
  const roll=action==='do'&&(id==='move'||id==='search');
  if(roll){
    assert(w.__MISTFALL_IS_ROLLING__()||run.lastRoll?.type===id,'主按钮未投骰');
    w.__MISTFALL_SKIP_ROLL__();
    await until(()=>!w.__MISTFALL_IS_ROLLING__(),'投骰没有结算');
    assert(run.lastRoll?.type===id&&run.mana===before.mana-1,'投骰或耗灵结算异常');
    if(id==='move')assert(run.pendingMp>before.mp&&!run.step,'未增加移动力或自动移动');
    else assert(run.board[run.cur].chest.opened,'宝箱未打开');
  }else{
    assert(!w.__MISTFALL_IS_ROLLING__()&&run.mana===before.mana&&run.pendingMp===before.mp,'意外触发行动');
  }
  if(id==='gear'){
    const wear=find('dialog#item-detail[open] [data-act="wear"]');
    const uid=run.bag.find(it=>it.defId==='ty_combo_weapon1')?.uid;
    assert(action==='do'?wear&&wear.dataset.val===uid:!wear,'装备详情与操作不符');
    assert(!run.equipped.weapon,'引导自动穿戴了装备');
    if(action==='do'){
      wear.click();
      assert(run.equipped.weapon?.uid===uid&&!run.bag.some(i=>i.uid===uid),'手动穿戴没有生效');
    }
  }
  if(selectBlanks)assert(find('.pick-die[aria-pressed="true"]')&&find('[data-act="combat-reroll"]:enabled'),'未选中空面');
  if(id==='battle')assert(before.battle&&find('[data-act="combat-roll"]')===before.battle&&
    run.hp===before.hp&&!find('[data-act="combat-skip"]'),'引导触发了战斗出手');
  const seen=action==='skip'?Object.keys(names):[id];
  const saved=JSON.parse(store.getItem(key));
  for(const s of seen)assert(state.save.guides.includes(s)&&saved.guides?.includes(s),'未保存已读记录 '+s);
  refresh();refresh();
  await sleep(80);
  assert(dialog()?.dataset.guide!==id,'刷新后引导重复');
}

async function check(html,id,action){
  const store=memory();
  store.setItem('taoyuan-sfx-v1','off');
  store.setItem(key,JSON.stringify({version:18,introSeen:true,runs:0,upgrades:{},guides:id==='move'?[]:['move']}));
  const g=await game(html,store,size);
  await trigger(g,id);
  await until(()=>g.dialog(),'未弹出引导');
  assert(g.dialog().dataset.guide===id,'弹出了其他引导 '+g.dialog().dataset.guide);
  if(show)return;
  if(action==='do')for(const dim of sizes){
    const title=names[id]+' · '+dim;
    try{await layout(g,id,dim);report(title);}catch(e){report(title,e);}
  }
  await verify(g,id,action);
  if(action==='close'||action==='skip'){
    // 同一内存档重新加载游戏，检验读档后再次遭遇的行为。
    const next=await game(html,store,size);
    for(const s of action==='skip'?Object.keys(names):[id]){
      await trigger(next,s);
      assert(!next.dialog(),'重新出发后仍出现 '+names[s]+' 引导');
    }
  }
}

async function main(){
  const doc=new DOMParser().parseFromString(await (await fetch('/index.html')).text(),'text/html');
  assert(doc.querySelector('script[src^="/src/entry.ts"]'),'需要在项目 Vite 开发服务器运行');
  doc.querySelectorAll('script').forEach(s=>s.remove());
  const base=doc.createElement('base');base.href=location.origin+'/';doc.head.prepend(base);
  const html='<!doctype html>'+doc.documentElement.outerHTML;
  for(const [id,label] of Object.entries(names)){
    const a=document.createElement('a');a.href='?show='+id+'&size='+size;a.textContent=label;
    $('#links').append(a,'　');
  }
  if(show){
    assert(Object.hasOwn(names,show),'未知引导');
    status.textContent='预览 · '+names[show];
    await check(html,show,'do');return;
  }
  for(const [id,label] of Object.entries(names)){
    for(const action of id==='move'?['do','close','skip']:['do','close']){
      const title=label+' · '+({do:'主操作',close:'关闭并重新出发',skip:'跳过全部并重新出发'})[action];
      status.textContent='检查中 · '+title;
      try{await check(html,id,action);report(title);}catch(e){report(title,e);}
    }
  }
  status.textContent='完成 · 通过 '+passed+' 项，失败 '+failed+' 项';
  status.dataset.result=failed?'fail':'pass';
}

if(import.meta.env?.DEV)main().catch(error=>{report('启动',error);status.textContent='检查已中止';});
else status.textContent='仅支持 Vite 开发环境';
