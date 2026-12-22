import { plot, routeNames, type Site, type TaskId } from '../data/story';
import { storyArt } from '../art/story';
import { esc, inputHtml, selectHtml } from './fields';
import { map, state } from './store';
import './story.css';

const places:Partial<Record<TaskId,Site[]>>={
  soy:['bank','shop','ferry'],ferry:['ferry','fork'],seal:['fork'],ledger:['fork','store','tea','alley'],lion:['lion'],
  bridge:['bridge'],lid:['bridge','shoal','kite','depot'],deliver:['creek','pier'],crane:['crane'],
  clock:['pool','bell'],seat:['room','court'],tiger:['stand','tiger'],home:['home']
};
const pages={tasks:'任务',scenes:'剧情',paths:'路线',signs:'路标'};
let page:keyof typeof pages='tasks';
const field=(label:string,key:string,value:string,extra='')=>
  `<label>${label}${inputHtml('map.mainStory.'+key,value,'text',extra)}</label>`;

export function renderStoryEditor(){
  const m=map(),s=m.mainStory;
  const title=`<div class="ed-h">主线 · ${esc(m.name)}</div>
    <div class="ed-toolbar">
      <select id="ed-map-select" aria-label="切换地图">${state.config.maps.map(t=>
        `<option value="${esc(t.id)}" ${t===m?'selected':''}>${esc(t.name)}</option>`).join('')}</select>
      <button class="ed-btn" data-ed-act="story-map">回地图</button>
    </div>`;
  if(!s)return title+'<p class="ed-sub">这张地图保留自由探索，没有主线任务。</p>';
  const names=Object.fromEntries(m.tiles.map(t=>[t.id,t.label||t.id]));
  const jump=(id:string)=>`<button type="button" class="ed-btn" data-ed-act="story-map" data-tile="${esc(id)}"
    title="在地图中查看 ${esc(id)}" ${names[id]?'':'disabled'}>${esc(names[id]||id)} <small>${esc(id)}</small></button>`;
  const tabs=Object.entries(pages).map(([k,name])=>
    `<button class="ed-btn ${page===k?'primary':''}" data-ed-act="story-tab" data-tab="${k}" aria-pressed="${page===k}">${name} ${Object.keys(s[k]||{}).length}</button>`).join('');
  const panel=()=>{
    if(page==='tasks')return `<p class="ed-sub">任务完成自动入账。只给材料时，用料阶级和数量都填 0。目标文字会根据脚下情况和持有物品换成具体提示。点击地名定位到地图。</p>
      <section class="script-chapters">${s.chapters.map((name,i)=>field('第 '+(i+1)+' 章','chapters.'+i,name)).join('')}</section>
      ${s.tasks.map((q,i)=>`<article>
        <header><b>${String(i+1).padStart(2,'0')}　${plot.includes(q.id)?'主线':'顺路'}</b>
          ${(places[q.id]||[]).map(p=>jump(s.sites[p])).join('')}<small>${esc(q.id)}</small></header>
        <div>${field('任务名','tasks.'+i+'.title',q.title)}
          ${field('目标','tasks.'+i+'.goal',q.goal)}
          ${field('书桌回顾','tasks.'+i+'.record',q.record)}</div>
        <div class="script-awards">${(['materials','grade','count'] as const).map((k,n)=>
          `<label>${['通用材料','用料阶级（0–3）','用料数量'][n]}${inputHtml('map.mainStory.tasks.'+i+'.reward.'+k,q.reward?.[k],'number','min="0" max="'+(n===1?3:999)+'"')}</label>`).join('')}</div></article>`).join('')}`;
    if(page==='scenes')return `<p class="ed-sub">酱铺补领、锅盖所在位置与行囊是否已满会改变现场对白。书桌回顾使用这里的正文。</p>
      ${s.scenes.map((q,i)=>`<article class="script-scene">${storyArt(q.art)}
        <div>${field('画面标题','scenes.'+i+'.title',q.title)}
          ${field('继续按钮','scenes.'+i+'.next',q.next)}
          ${field('旁白','scenes.'+i+'.line',q.line)}
          ${field('接话','scenes.'+i+'.reply',q.reply)}</div></article>`).join('')}`;
    if(page==='paths'){
      const foes=Object.fromEntries(state.config.enemies.filter(e=>!e.boss&&e.ring===0).map(e=>[e.id,e.name]));
      const rivals=Array.isArray(s.errandRivals)?s.errandRivals:[];
      return `<p class="ed-sub">地块编号用逗号隔开。铜铃巡逻区域只限定候选范围，其余路线按行动顺序填写。点地名检查连线、门和随机组。</p>
      ${Object.entries(routeNames).map(([k,label])=>{
        const path=s.paths[k]||[];
        return `<article><header><b>${label}</b></header>
          ${inputHtml('map.mainStory.paths.'+k,path,'idlist','aria-label="'+label+'" placeholder="地块编号"')}
          <div class="script-links">${path.map(jump).join('')}</div>
          ${k==='errand'&&rivals.length?`<p>酱油交回家之前，落在这条路上的指定对手暂时换成下列桃溪小妖。选回原名可取消替换。</p>
            <div>${rivals.map((r,i)=>`<label>${esc(foes[r.from]||r.from)} 换成
              ${selectHtml('map.mainStory.errandRivals.'+i+'.to',r.to,Object.keys(foes),'text',foes)}</label>`).join('')}</div>`:''}
          </article>`;
      }).join('')}`;
    }
    const labels=Object.fromEntries(s.tasks.map(t=>[t.id,t.title]));
    const ids=Object.keys(names),options=Object.fromEntries(ids.map(id=>[id,id+' · '+names[id]]));
    return `<p class="ed-sub">仅在对应任务生效且玩家走到该路口时，旗子指向相邻地块。未探索的敌人和宝箱仍然隐藏。</p>
      ${s.signs.map((d,i)=>{
        const key='map.mainStory.signs.'+i;
        return `<article class="script-sign">
          <label>任务${selectHtml(key+'.task',d.task,Object.keys(labels),'text',labels)}</label>
          <label>路口${selectHtml(key+'.at',d.at,ids,'text',options)}</label>
          <label>指向${selectHtml(key+'.next',d.next,ids,'text',options)}</label>
          ${field('旗字','signs.'+i+'.mark',d.mark,'maxlength="1"')}
          </article>`;
      }).join('')}`;
  };
  return `<div class="ed-script">${title}<nav>${tabs}</nav>${panel()}</div>`;
}

export function selectStoryTab(key:string){
  if(Object.hasOwn(pages,key))page=key as keyof typeof pages;
}
