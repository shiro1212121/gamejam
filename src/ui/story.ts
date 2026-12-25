import { storyArt } from '../art/story';
import { ITEMS } from '../config';
import { enemyRuleById } from '../enemyRules';
import { nearbyWarning } from '../landmarks';
import { supplyName } from '../progression';
import { G } from '../state';
import { activeTask, chapter, done, here, lidOffer, recapFor, roomForLid, scene, seatOffer, storyMap, storyRing, task, takeRewardNotices } from '../story';
import { directions, fieldNote, fieldTask, objective, sideTasks } from '../storyGoal';
import { plot, type SceneId, type TaskId } from '../data/story';
import { $, emblem, esc, itemIcon, travelerImage } from './shared';
import '../styles/story.css';

const iconFor=(id:TaskId)=>id==='soy'?'jug':id==='ledger'||id==='seal'?'bell':
  id==='lid'||id==='bridge'||id==='deliver'?'lid':id==='clock'?'bell':
  id==='home'||id==='tiger'?'eggs':id==='seat'?'bowl':'ticket';

/** 卡片、书桌与回执共用实发账目。 */
function awardLine(ids:TaskId[],label='奖励'){
  const stock:Record<number,number>={};
  let materials=0;
  for(const id of ids){
    const r=task(id)?.reward;
    if(!r)continue;
    materials+=r.materials;
    if(r.count)stock[r.grade]=(stock[r.grade]||0)+r.count;
  }
  const amounts=Object.entries(stock).map(([g,n])=>{
    const icon=ITEMS.find(i=>i.refine&&i.grade===Number(g));
    return `<strong>${itemIcon(icon)}${esc(supplyName(+g))} ×${n}</strong>`;
  });
  if(materials)amounts.unshift(`<strong>${emblem('coin')}灵钱 +${materials}</strong>`);
  return amounts.length?`<span class="quest-prize"><em>${label}</em>${amounts.join('')}</span>`:'';
}
/** 白虎胜利只在当趟有效，归家页合并展示尚待同次撤离的两笔。 */
function awardPreview(k:TaskId){
  if(k==='home'&&!G.save.story.rewarded.includes('tiger'))return awardLine(['tiger',k],'合计');
  return awardLine([k],k==='tiger'?'撤离后':'奖励');
}
let rewardTimer=0;
export function showTaskNews(){
  const page=$('modal-root').dataset.page;
  const host=$('quest-news');
  if(page==='result'){
    takeRewardNotices();host.replaceChildren();return;
  }
  if(['story','battle','event','flee','bag'].includes(page))return;
  const ids=takeRewardNotices();
  if(!ids.length)return;
  const title=ids.length===1?'完成 · '+task(ids[0]).title:ids.length+' 项任务奖励已入账';
  host.innerHTML=`<b>${esc(title)}</b>${awardLine(ids,'已得')}`;
  window.clearTimeout(rewardTimer);
  rewardTimer=window.setTimeout(()=>host.replaceChildren(),3000);
}

export function roomMission(){
  const id=activeTask();
  if(!id)return '';
  return `<button class="room-mission" data-act="camp-tab" data-val="desk" aria-haspopup="dialog">
    ${storyArt(iconFor(id))}<span><small>主线 · ${esc(chapter(id).split(' · ')[0])}</small><b>${esc(objective(id))}</b></span><i>›</i>
  </button>`;
}

export function missionDesk(completed:boolean){
  const map=storyMap();
  if(!map)return '';
  if(completed){
    const rows=map.tasks.filter(t=>done(t.id));
    if(!rows.length)return '';
    return `<section class="quest-log"><h3>${done('soy')?'我家的锅先飞升了':'飞升那天的差事'}</h3>
      ${rows.map(t=>`<div><span><b>${esc(t.title)}</b><small>${esc(t.record)}</small>${awardLine([t.id],'已得')}</span>
        ${recapFor(t.id).length?`<button class="text-btn" data-act="retell" data-val="${t.id}">重看 ›</button>`:'<em>完成</em>'}</div>`).join('')}</section>`;
  }
  const id=activeTask(),side=sideTasks();
  const next=side.map(k=>{
    const step=task(k),link=k==='art'?'build':k==='pack'?'gear':'';
    const target=link?`data-act="camp-tab" data-val="${link}"`:`data-act="ring" data-val="${storyRing(k)}"`;
    return `<div><span><b>${esc(step.title)}</b><small>${esc(step.goal)}</small>${awardLine([k])}</span>
      <button class="text-btn" ${target}>${link==='gear'?'储物箱':link==='build'?'装配':'出发'} ›</button></div>`;
  }).join('');
  return `${id?`<section class="quest-current"><div class="quest-label">主线 · ${esc(chapter(id))}</div>
    <div class="quest-title">${storyArt(iconFor(id))}<h2>${esc(task(id).title)}</h2></div>
    <p>${esc(directions(id))}</p>${awardPreview(id)}
    <button class="btn primary" data-act="ring" data-val="${storyRing(id)}">去${esc(chapter(id).split(' · ')[0])} ›</button></section>`:
    '<section class="quest-current ending"><b>早饭上桌了</b><button class="text-btn" data-act="retell" data-val="home">重看尾声 ›</button></section>'}
    ${next?`<section class="quest-log"><h3>顺路做做</h3>${next}</section>`:''}`;
}
export function missionCount(completed:boolean){
  return storyMap()?(completed?G.save.story.done.length:Number(!!activeTask())+sideTasks().length):0;
}
export function fieldMission(busy:boolean,road:string){
  const btn=$('mission') as HTMLButtonElement,extra=seatOffer();
  const id=extra?'seat':fieldTask();
  btn.hidden=!id;
  btn.disabled=busy;
  if(!id){btn.replaceChildren();return false;}
  const take=lidOffer(),line=take?'收下锅盖':extra?'加双筷子':objective(id);
  const note=extra?'给掌勺的留个座':fieldNote(id)||road||task(id).goal;
  const chapterName=chapter(id).split(' · ')[0];
  btn.classList.toggle('can-take',!!take||!!extra);
  btn.innerHTML=`<span class="quest-caption"><em>${id==='seat'?'顺路':'主线'}</em>${esc(chapterName)}<i>›</i></span>
    <span class="quest-action">${storyArt(iconFor(id))}<b>${esc(line)}</b></span>
    <small>${esc(note)}</small>${awardPreview(id)}`;
  return true;
}
export function missionDetails(){
  const id=fieldTask();
  if(!id)return '';
  const t=task(id),near=fieldNote(id);
  const hint=here('bank')&&id==='soy'?'':near;
  const foe=nearbyWarning()?.foe,rule=foe&&enemyRuleById(foe.id);
  return `<div class="quest-guide">
    <div class="row"><strong class="quest-label">${id==='seat'?'顺路':'主线'} · ${esc(chapter(id))}</strong><button class="btn tiny" data-act="close" aria-label="关闭">×</button></div>
    <div class="quest-title">${storyArt(iconFor(id))}<h2>${esc(t.title)}</h2></div>
    <p>${esc(directions(id))}</p>${hint?`<p class="quest-clue">${esc(hint)}</p>`:''}
    ${rule?`<p><b>${esc(foe.name)} · ${esc(rule.name)}</b>　${esc(rule.detail)}</p>`:''}
    ${awardPreview(id)}
    <div class="row end"><button class="btn" data-act="mission-map">行路图</button>
      <button class="btn primary" data-act="close">继续探索</button></div></div>`;
}

function sceneText(id:SceneId,live:boolean){
  const q=scene(id);
  if(!live)return q;
  if(id==='buy'&&G.run.story?.refill)return {...q,line:'掌柜瞅了一眼壶底的记号，二话没说，又给你打满了。',reply:'「这回，可要端稳了。」'};
  if(id==='lid'){
    const line=here('depot')?'纸人把锅盖从失物架上取了下来。':'顺着绳梯一捞，摸到一只热乎乎的锅盖。';
    return {...q,line,reply:'咣咣，咣——婶婶叫你吃饭的暗号。桥上那面催工鼓，也正敲着这个点。'+(roomForLid()?'锅盖占一格。':'行囊满了，先腾一格。')};
  }
  return q;
}
export function storySheet(id:SceneId,mode:'field'|'home'|'review',last:boolean){
  const live=mode==='field',q=sceneText(id,live),choice=live&&(id==='lid'||id==='seat');
  const hero=travelerImage('story-hero');
  const chapterId:TaskId=['crane','bridge','lid','reveal'].includes(id)?'bridge':
    ['clock','seat','tiger','clouds','home','extra'].includes(id)?'clock':'soy';
  const label=mode==='review'?'往事':chapter(chapterId);
  const buttons=choice?`<button class="text-btn" data-act="scene-next">先放这儿</button>
    ${id==='lid'&&!roomForLid()?'<button class="btn primary" data-act="scene-bag">整理行囊</button>':
      `<button class="btn primary" data-act="scene-take" data-val="${id}">${esc(q.next)}</button>`}`:
      `<button class="btn primary" data-act="scene-next">${mode==='review'?(last?'回到书桌':'下一页'):esc(q.next)} ›</button>`;
  return `<div class="story-page">
    <div class="story-window is-${esc(q.art)}" aria-hidden="true"><div class="story-rays"></div>${hero}${storyArt(q.art)}
      <i>✦</i><i>✧</i><i>✦</i><div class="story-mist"></div></div>
    <div class="story-words"><small class="quest-label">${esc(label)}</small>
      <h2>${esc(q.title)}</h2><p>${esc(q.line)}</p><p>${esc(q.reply)}</p>
      <div class="story-reply">${buttons}</div></div></div>`;
}
export function storyResult(){
  const r=G.run;
  if(!r.story)return '';
  const learned=r.story.learned.filter(k=>!plot.includes(k)).map(k=>task(k).title);
  const line=r.summary?.storyLine;
  const next=activeTask();
  return `${line?`<p class="quest-receipt">${esc(line)}</p>`:next?`<p class="quest-receipt">主线 · ${esc(objective(next))}</p>`:''}
    ${awardLine(r.story.learned,'任务所得')}
    ${learned.length?`<details class="quest-receipt optional"><summary>顺路完成 ${learned.length} 件事</summary>${esc(learned.join('　·　'))}</details>`:''}`;
}
