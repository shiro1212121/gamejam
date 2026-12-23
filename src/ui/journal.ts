import { collection, knownSources, type Source } from '../collection';
import { DICE_COLOR_MAP, EVENTS, ITEMS, RINGS, SLOT_LABEL, STYLES, STYLE_MAP, TECHNIQUE_MAP } from '../config';
import { affectsSequel, bookedEvent, canBook, canRevisit, eligible, eventPlaceLabel, eventPlaces, eventPrize, localStories } from '../encounters';
import { G } from '../state';
import { gradeName, trainedLimits } from '../progression';
import { esc, itemIcon, safeColor } from './shared';
import type { EventDef } from '../types';

const region=(idx:number)=>esc(RINGS[idx]?.name.split(' · ').pop()||'');
function sourceText(row:Source){
  const grades=row.grades.map(gradeName).join('或');
  if(!row.name)return `${region(row.ring)} · ${row.action==='搜集'?'曾搜到':'曾战胜获得'}${grades}`;
  if(row.action==='搜集')return `${region(row.ring)} · ${esc(row.name)}　曾搜到${grades}`;
  return `${region(row.ring)} · ${esc(row.name)}　${row.action} · ${row.fixed?'定向':'可能'}${grades}`;
}
function wishlist(id:string) {
  const style=STYLE_MAP[id];
  if(!style)return '';
  const owned=collection(id),places=knownSources(id);
  const count=owned.filter(x=>x.best).length;
  return `<section class="outfit-card">
    <div class="row"><b>${esc(style.name)} · 持有 ${count} / ${owned.length} 个部位</b>
      <button class="text-btn" data-act="style-stock" data-val="${esc(id)}">去储物箱查看 ›</button></div>
    ${owned.map(({slot,best})=>{
      const found=places.filter(place=>place.slot===slot);
      const line=found[0];
      const title=best?`<span data-info="${esc(best.id)}">${gradeName(best.grade)} · ${esc(best.name)}</span>`:'<span class="missing">尚缺</span>';
      const hint=line?sourceText(line):'尚未见过普通产地';
      const info=`<b>${SLOT_LABEL[slot]}</b>${title}<small>${hint}</small>`;
      if(found.length<=1)return `<div class="outfit-line">${info}</div>`;
      return `<details><summary class="outfit-line">${info}<i>${found.length-1}</i></summary>
        ${found.slice(1).map(v=>`<p>${sourceText(v)}</p>`).join('')}</details>`;
    }).join('')}
    <small>统计穿戴、行囊与储物箱中的最高阶。随机遭遇只记录曾经获得装备的地区。</small>
  </section>`;
}

export function focusContent(){
  const focus=G.save.focus;
  return `<div class="row"><h3>这一趟留意哪一支？</h3>
    <button class="btn tiny ${focus?'':'primary'}" data-act="style" data-val="">随缘搜集</button></div>
    <p>穿 1 件开启流派，能否发动还要看骰面和战况。留意后更容易遇到这一支，定向奖励会选这支。出发前可以改。</p>
    ${wishlist(focus)}
    <div class="style-list">${STYLES.map(s=>{
      const color=DICE_COLOR_MAP[s.colorId];
      return `<button data-act="style" data-val="${esc(s.id)}" class="style-pick" aria-pressed="${s.id===focus}"
        style="--dot:${safeColor(color?.hex)}">
        <span><b>${esc(color?.name)} · ${esc(s.name)}</b><small>${s.id===focus?'正在留意':'选这支'}</small></span>
        <span>${esc(s.desc)}</span>
        <small>${esc(s.unit)}上限 · 穿 1 至 4 件　${s.caps.slice(0,4).join(' / ')}</small>
        ${G.save.unlockedTechniques.includes(s.techniqueId)?`<small>配「${esc(TECHNIQUE_MAP[s.techniqueId]?.name)}」　${trainedLimits(s)}</small>`:''}
      </button>`;
    }).join('')}</div>`;
}

/** 回看只展示已选内容。旧档缺少检定分数时，不把成功结尾当成实况。 */
function memory(ev:EventDef){
  const m=G.save.encounters[ev.id],opt=ev.options[m.choice];
  const guest=ev.options.find(o=>o.wearStyle);
  const on=G.save.revisit===ev.id;
  const retry=affectsSequel(ev.id)&&canBook(ev.id);
  const via=opt?.fromChoice!=null&&EVENTS.find(e=>e.id===ev.after)?.options[opt.fromChoice-1]?.label;
  const test=m.check;
  const recorded=Number.isSafeInteger(test?.score)&&Number.isSafeInteger(test?.need);
  const score=opt?.check ? (recorded?`检定 ${test.score} / ${test.need} · ${test.score>=test.need?'通过':'未通过'}`:'旧记录未保存检定结果') : '';
  const end=opt?.check?(!recorded?'':test.score>=test.need?opt.reply:opt.check.miss):opt?.reply;
  return `<details class="story-memory">
    <summary>《${esc(ev.title)}》　${esc(opt?.label||'已读')}${guest?` · ${esc(STYLE_MAP[guest.wearStyle]?.name)}`:''}${on?' · 已约':''}</summary>
    ${via?`<small>当时由「${esc(via)}」解锁</small>`:''}
    <p>${esc(ev.text)}</p>
    ${score?`<small>${esc(score)}</small>`:''}
    ${end?`<p class="story-ending">${esc(end)}</p>`:''}
    <small>${esc(eventPlaceLabel(ev.id))} · 遇见 ${m.count} 次</small>
    ${guest||retry?`<div class="row"><small>${guest?`穿一件${esc(STYLE_MAP[guest.wearStyle]?.name)}装备可选特别解法`:'可重选，再遇下集时会有不同办法'}</small>
      <button class="btn tiny" data-act="revisit" data-val="${esc(ev.id)}" aria-pressed="${on}">${on?'取消重访':G.save.revisit?'换约重访':'约定重访'}</button></div>`:''}
  </details>`;
}

export function bookingLine(){
  const ev=bookedEvent();
  if(!ev)return '';
  const loc=eventPlaceLabel(ev.id);
  const locked=eventPlaces(ev.id).every(t=>t.ring>G.save.unlockedRing);
  return `<button class="focus-line booking" data-act="camp-tab" data-val="journal">已约 · ${esc(ev.series||ev.title)}
    <small>${esc(loc)}${locked?' · 需先过关':''}</small> ›</button>`;
}

function shortRoutes(){
  const local=localStories();
  if(!local.length)return '';
  return `<div class="short-routes">${local.map(({ring,read,total,exclusive,special})=>{
    const locked=ring>G.save.unlockedRing;
    const hints=[exclusive&&`专属${exclusive}`,special&&`流派${special}`].filter(Boolean);
    const note=read===total?'短篇已读完':hints.length?'未读 · '+hints.join(' '):`还剩普通篇 ${total-read}`;
    return `<button data-act="ring" data-val="${ring}" ${locked?'disabled':''}>
      <b>${region(ring)}　${read}/${total}</b><small>${note}</small>
      <span>${locked?'过关解锁':'选作起点 ›'}</span></button>`;
  }).join('')}</div>`;
}

/** 任务和见闻共用当前地图实际收录、已经读过及下一集可见性的判断。 */
export function journalEntries(){
  const s=G.save;
  const all=EVENTS.filter(ev=>eventPlaces(ev.id).length);
  const watched=all.filter(e=>s.encounters[e.id]?.count);
  const series=[...new Set(all.map(e=>e.series).filter(Boolean))];
  const serials=series.map(name=>{
    const episodes=all.filter(e=>e.series===name);
    const seen=episodes.filter(e=>s.encounters[e.id]?.count);
    const next=episodes.find(e=>!s.encounters[e.id]&&eligible(e));
    const side=episodes.find(e=>e.sideStory);
    return {name,episodes,seen,next,side};
  }).filter(q=>!q.side||q.seen.length||eligible(q.side));
  return {all,watched,series,serials};
}

export function journalContent({all,watched,series,serials}=journalEntries()){
  const s=G.save;
  const book=bookedEvent();
  const progress=serials.map(({name,episodes,seen,next,side})=>{
    const on=next&&book?.id===next.id;
    const places=next&&eventPlaces(next.id);
    const shared=next&&serials.some(q=>q.next&&q.next!==next&&eventPlaces(q.next.id).some(t=>places.some(p=>p.id===t.id)));
    const locked=places?.every(t=>t.ring>s.unlockedRing);
    const destination=next?(seen.length?'续集在':'初遇在')+eventPlaceLabel(next.id):seen.length===episodes.length?'故事已完结':'还有前情未读';
    return `<div class="serial ${on?'booked':''}"><b>${side?'外传 · ':''}${esc(name)} <small>${seen.length}/${episodes.length}</small></b>
      <span>${esc(destination)}${locked?' · 需先过关':''}</span>
      ${shared?'<small>两段故事同地点，一趟只遇一集。</small>':''}
      ${next?`<button class="btn tiny ${on?'primary':''}" data-act="revisit" data-val="${esc(next.id)}" aria-pressed="${!!on}">
        ${on?'已约定 · 取消':book?'换约这集':'约定这集'}</button>`:''}
      ${seen.map(memory).join('')}
    </div>`;
  }).join('');
  const prizes=watched.filter(e=>canRevisit(e.id));
  const reserve=prizes.map(e=>{
    const it=eventPrize(e.id);
    const saved=[...s.stash,...s.vault,...s.worn].some(i=>i.defId===it.id);
    const on=s.revisit===e.id;
    return `<button class="itemchip" data-info="${esc(it.id)}" data-act="revisit" data-val="${esc(e.id)}"
       data-rarity="${it.rarity}" aria-pressed="${on}">
       ${itemIcon(it)}<span><b>${esc(it.name)} · ${saved?'已持有':'未持有'}</b>
       <small>${esc(e.title)}　${esc(eventPlaceLabel(e.id))}</small></span><b>${on?'取消重访':book?'换约重访':'约定重访'}</b></button>`;
  }).join('');
  const shorts=watched.filter(e=>!e.series);
  return `<h3>桃源见闻 · ${watched.length} / ${all.length}</h3>
    ${shortRoutes()}
    <p>各地显示短篇进度。未读中另标有专属奖励或流派解法的篇数。</p>
    <p>点篇名可回看。上回的选择能解锁下集的新办法。一次约一篇，未约时优先遇见续集。${series.length>serials.length?'有些故事读到结局会解锁外传。':''}</p>
    ${book?`<p class="gain">已约「${esc(book.series||book.title)}」 · ${esc(eventPlaceLabel(book.id))}　<button class="text-btn" data-act="revisit" data-val="">取消约定</button></p>`:''}
    <div class="serials">${progress}</div>
    <h3>奇遇专属 · 已发现 ${prizes.length} / ${ITEMS.filter(i=>i.exclusiveEventId&&all.some(e=>e.id===i.exclusiveEventId)).length}</h3>
    <p>重访可再选一次。拿到物品后记得撤离，回看不重复发奖。</p>
    <div class="item-list">${reserve||'<small class="dim">三地的短篇和连续剧结局都有专属装备。</small>'}</div>
    ${shorts.length?`<h3>听过的短篇</h3>${shorts.some(e=>e.options.some(o=>o.wearStyle))?'<p>标有流派的篇目能约回去，穿戴对应装备再试。</p>':''}<div class="shorts">${shorts.map(memory).join('')}</div>`:''}`;
}
