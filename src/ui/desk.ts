import '../styles/desk.css';
import { missionDesk, missionCount } from './story';
import { storyMap } from '../story';
import { RINGS, activeMap } from '../config';
import { eventPlaceLabel, eventPlaces } from '../encounters';
import { G } from '../state';
import { practicePaths } from '../progression';
import { progress } from '../trails';
import { journalContent, journalEntries } from './journal';
import { actionDie } from './dice';
import { artImg, esc } from './shared';
import type { ArtKey } from '../art/refs';

type Page = 'desk' | 'done' | 'journal';
type Task = {
  icon: ArtKey|'attack'|'move';
  name: string;
  detail: string;
  done: boolean;
  tally?: string;
  link?: [action:'camp-tab'|'ring', target:string|number, label:string];
};

/** 直接读存档中已发生的事实。旧档、读档和换图都不用另行同步任务状态。 */
function tasks({all,watched,serials}:ReturnType<typeof journalEntries>) {
  const s=G.save, map=activeMap();
  const list:Task[]=[{
    icon:'props/gate', name:'初次下山', done:s.runs>0,
    detail:s.runs?`已从家中出发 ${s.runs} 次。`:'推开房门，选好起点，踏上第一程。',
    link:['camp-tab','travel','选起点'],
  }];
  if(map.tiles.some(t=>t.kind==='extract')){
    list.push({
      icon:'props/bag', name:'平安归来', done:s.wins>0,
      detail:s.wins?`已成功撤离 ${s.wins} 次。`:'找到撤离点，成功撤离一次。',
    });
  }
  const upgrades=practicePaths();
  if(upgrades.length){
    const levels=upgrades.reduce((n,u)=>n+(s.upgrades[u.key]||0),0);
    const maximum=upgrades.reduce((n,u)=>n+u.max,0);
    list.push({
      icon:'attack', name:'小试身手', done:levels>0,
      detail:levels?`练功桩已练 ${levels} / ${maximum} 重。`:'在小筑找到练功桩，练成第一重。',
      link:['camp-tab','practice','去修行'],
    });
  }
  for(let ring=0;ring<RINGS.length && ring<=s.unlockedRing;ring++){
    const {area,n,total,complete}=progress(ring);
    if(!total)continue;
    const next=RINGS[ring+1]?.name.split(' · ').pop();
    if(next && map.tiles.some(t=>t.ring===ring && t.kind==='gate')){
      const done=s.unlockedRing>ring;
      list.push({
        icon:'props/ring', name:`通往${next}`, done,
        detail:done?`已解锁${next}，可以从这里出发。`:`击败${area}的关主，解锁${next}起点。`,
        link:['ring',ring,`去${area}`],
      });
    }
    list.push({
      icon:'move', name:`走遍${area}`, done:complete, tally:`${n} / ${total} 格`,
      detail:complete?`已走过${area}的全部地块。`:`还有 ${total-n} 格没走过，可以分几趟探索。`,
      link:['ring',ring,`去${area}`],
    });
  }
  if(all.length){
    list.push({
      icon:'tiles/01-blossom', name:'初逢奇遇', done:watched.length>0,
      detail:watched.length?`已在见闻中收录 ${watched.length} 篇故事。`:'在奇遇中做一次选择，把故事记进见闻。',
      link:['camp-tab','journal','看见闻'],
    });
  }
  // 只追踪已开始的故事，不把尚未遇到的篇目和外传提前列出来。
  for(const {name,seen,episodes,next} of serials){
    if(!seen.length)continue;
    const done=seen.length===episodes.length;
    const locked=next && eventPlaces(next.id).every(t=>t.ring>s.unlockedRing);
    list.push({
      icon:'tiles/01-blossom', name:`《${name}》`, done, tally:`${seen.length} / ${episodes.length} 篇`,
      detail:done?'故事已完结，可在见闻中重读。':next?
        `续篇在${eventPlaceLabel(next.id)}${locked?'，需先过关':'，可在见闻中约定'}。`:'还有前情未读。',
      link:['camp-tab','journal','看见闻'],
    });
  }
  // 同一次奇遇、同一关主在主线中只列一次，旧记录仍能从已完成页查到。
  if(storyMap())return list.filter(t=>t.done||!['初次下山','平安归来','初逢奇遇'].includes(t.name)&&!t.name.startsWith('通往'));
  return list;
}

function entry({icon,name,tally,detail,done,link}:Task){
  return `<li>${icon==='attack'||icon==='move'?actionDie(icon):artImg(icon)}
    <div><strong>${esc(name)}</strong>${tally?`<small>${esc(tally)}</small>`:''}<p>${esc(detail)}</p></div>
    ${done?'<span class="task-stamp">完成</span>':link?
      `<button class="text-btn" data-act="${link[0]}" data-val="${esc(link[1])}">${esc(link[2])} ›</button>`:''}
    </li>`;
}

export function deskContent(page:Page){
  const stories=journalEntries(), list=tasks(stories);
  const done=list.filter(t=>t.done).length;
  const tab=(key:Page,label:string,count?:number)=>
    `<button data-act="camp-tab" data-val="${key}" aria-pressed="${page===key}">${label}${count==null?'':` <span>${count}</span>`}</button>`;
  const hasPlot=!!storyMap();
  const tabs=`<div class="desk-tabs" role="group" aria-label="书桌">
    ${tab('desk','当前任务',hasPlot?missionCount(false):list.length-done)}${tab('done','已完成',hasPlot?missionCount(true):done)}
    ${stories.all.length?tab('journal','见闻'):''}</div>`;
  if(page==='journal' && stories.all.length)return tabs+journalContent(stories);
  const rows=list.filter(t=>t.done===(page==='done')).map(entry).join('');
  const quests=missionDesk(page==='done');
  if(hasPlot&&rows){
    const history=page==='done';
    return tabs+quests+`<details class="desk-long" ${G.save.runs&&!history?'open':''}><summary>${history?'过往足迹':'修行与探索'} · ${history?done:list.length-done}</summary><ul class="desk-tasks">${rows}</ul></details>`;
  }
  return tabs+quests+(rows?`<ul class="desk-tasks">${rows}</ul>`:quests?'':
    `<p class="desk-empty">${artImg('tiles/01-blossom')}${page==='done'?'还没有完成的任务。完成后会自动记在这里。':'当前任务都已完成。'}</p>`);
}
