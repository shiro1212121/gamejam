import { CONFIG_SOURCE, USE_BUNDLE } from '../data/load';
import { progress, trails } from '../trails';
import { wardrobe } from './wardrobe';
import { bedContent } from './bed';
import { deskContent } from './desk';
import { roomContent } from './room';
import { bookingLine, focusContent } from './journal';
import { gradeName, supplyName, stockSummary, trainedLimits, trainingLabel, upgradeQuote } from '../progression';
import { BASE, ITEM_MAP, ITEMS, STYLES, STYLE_MAP, DICE_MAP, DICE_TYPE_LABEL, RINGS, TECHNIQUES, TECHNIQUE_MAP, UPGRADE_DEFS, activeMap, itemSize } from '../config';
import { G, temporaryProgress, bagUsedCells, startingHp, departurePlan, rareShare, techniqueSlots, vaultSlots } from '../state';
import { conditionLabel, effectLabel } from '../technique';
import { artImg, bagMeter, emblem, esc, itemIcon, safeColor } from './shared';
import type { ItemDef } from '../types';

let chosen=0;
export function setSelectedRing(r:number){ chosen=r; }
export function getSelectedRing(){return chosen;}
export function diceSummary(d:ItemDef){
  const dice=(d.diceIds||[]).map(id=>DICE_MAP[id]).filter(Boolean);
  return dice.length ? dice.map(x=>`${DICE_TYPE_LABEL[x.type]} · ${x.name}`).join('、'):'无骰';
}

function editionBar(){
  const trial=temporaryProgress();
  const draft=CONFIG_SOURCE==='draft';
  if(!trial&&!draft&&!USE_BUNDLE)return '';
  const source=draft?'本地草稿':'随包版';
  const action=draft?'<a href="?config=bundled">进入随包版 ›</a>':USE_BUNDLE?'<a href="?">常规入口 ›</a>':'';
  return `<div class="edition-bar">
    <b>${source} · ${esc(activeMap().name)}</b>${action}
    ${trial?'<small>这份配置缺少原档内容。仅在本标签页暂存，原档保留。</small>':''}
  </div>`;
}

export function techniquePanel(){
  const list=G.run.active?G.run.techniques:G.save.techniques;
  if(!TECHNIQUES.length)return '<div class="blank-note">暂无可装配心法。</div>';
  const cap=techniqueSlots();
  if(G.run.active&&!list.length)return `<div class="dim">${cap?'回家可装配心法。':'修行可解锁心法槽。'}</div>`;
  const arts=(G.run.active?list.map(id=>TECHNIQUE_MAP[id]).filter(Boolean):TECHNIQUES);
  return `${!cap?'<p class="caution">初始无心法槽，前往「修行」提升心法容量。</p>':''}<div class="arts-list">${arts.map(t=>{
    const use=list.includes(t.id);
    const related=STYLES.find(s=>s.techniqueId===t.id);
    const detail=conditionLabel(t.condition)+' → '+t.effects.map(effectLabel).join('，');
    return `<button class="art-choice" data-act="technique" data-val="${esc(t.id)}" aria-pressed="${use}" ${!cap||G.run.active?'disabled':''} title="${esc(detail)}">
      <b style="--dot:${safeColor(t.color)}">${esc(t.name)}<small>${use?'已装配':cap?'可选':'未解锁'}</small></b>
      <span>${esc(t.desc||detail)}</span>
      ${t.combatRerolls?`<small>每场斗法多 ${t.combatRerolls} 次重投</small>`:''}
      ${t.rerollShield?`<small>每次斗法重投，当轮加 ${t.rerollShield} 盾</small>`:''}
      ${t.chestRerolls?`<small>装配后每箱可自选重骰 ${t.chestRerolls} 次</small>`:''}
      ${related?.trainingSteps?`<small>${esc(related.name)} 1–4 件 · ${esc(related.unit)}上限 ${trainedLimits(related)}</small>`:''}
    </button>`;
  }).join('')}</div>`;
}
type Departure=ReturnType<typeof departurePlan>;
function packSummary(p:Departure,full=false) {
  const {cols,rows,left,packed}=p;
  if(!packed.length&&!left.length)return '';
  const grid=full&&cols<=8&&rows<=8?`<div class="pack-grid" aria-hidden="true" style="--pc:${cols};--pr:${rows}">
    ${packed.map(it=>{
      const d=ITEM_MAP[it.defId],{w,h}=itemSize(d);
      return `<i style="grid-area:${it.y+1} / ${it.x+1} / span ${h} / span ${w}" data-info="${esc(it.defId)}">${itemIcon(d)}</i>`;
    }).join('')}</div>`:'';
  const upgrade=upgradeQuote('bag');
  const action=full?'practice':'gear';
  const button=full?'去修行':'调整行装';
  const names=left.map(i=>ITEM_MAP[i.defId]?.name).join('、');
  const first=left.find(i=>G.save.vault.findIndex(v=>i.uid===v.uid)>0);
  return `<div class="pack-summary ${left.length?'short':''}">
    ${grid}<div><b>本次带入 ${packed.length} 件　行囊 ${cols}×${rows}</b>${bagMeter(bagUsedCells(packed),cols*rows)}
      ${left.length?`<strong>留在家中 · ${esc(names)}</strong>
        ${full?`<small>按列表顺序装包。${first?`<button class="text-btn" data-act="pack-first" data-val="${esc(first.uid)}">优先带${esc(ITEM_MAP[first.defId]?.name)} ›</button>`:'请尝试调整行装。'}</small>`:''}`:full?'<small>进图后穿戴才生效。</small>':''}</div>
    ${left.length&&(!full||upgrade?.lv<UPGRADE_DEFS.find(u=>u.key==='bag')?.max)?
      `<button class="btn tiny" data-act="camp-tab" data-val="${action}">${button}</button>`:''}
  </div>`;
}

function gearContent(plan:Departure) {
  return packSummary(plan,true)+wardrobe(plan);
}
function upgrades() {
  const s=G.save;
  const grades=[...new Set(ITEMS.filter(i=>i.refine).map(i=>i.grade))].sort((a,b)=>a-b);
  const stock=activeMap().useStock ? `<div class="supplies">${grades.map(lv=>{
    const set=ITEMS.filter(i=>i.refine&&i.grade===lv);
    return `<div><b>${itemIcon(set[0])}<span>${esc(supplyName(lv))} ×${s.stock[lv]||0}</span></b>
      <small>${esc(RINGS[lv-1]?.name.split(' · ').pop()||'')} · ${set.map(i=>`<span data-info="${esc(i.id)}">${esc(i.name)}</span>`).join('、')}</small></div>`;
  }).join('')}</div>
    <small class="dim">同阶用料合用。修行先用符合要求的最低阶，不够再用高阶。</small>
    ${activeMap().forgeCosts?'<button class="text-btn forge-hint" data-act="camp-tab" data-val="gear">用原阶用料给装备升阶。去储物箱点「试穿」 ›</button>':''}`:'';
  return `<div class="practice-now"><b>出发气血 ${startingHp()}　心法槽 ${techniqueSlots()} 个</b>
    <small>${trainingLabel()}　强度预算占比 ${(rareShare()*100).toFixed(1)}% / ${BASE.rareShareCap*100}%</small></div>
    ${stock}
    <div class="upgrades">${[...UPGRADE_DEFS].sort((a,b)=>Number(b.key==='rare')-Number(a.key==='rare')).map(u=>{
      const {lv,cost,why,need,payment}=upgradeQuote(u.key);
      const exact=stockSummary(payment);
      const gain=u.key==='rare'?`普通攻击加成一次，暴击加成两次。${lv<u.max?'下级':'当前'} · ${trainingLabel(Math.min(lv+1,u.max))}`:esc(u.desc);
      return `<div class="upgrade"><div><b>${esc(u.name)}</b><small> ${lv} / ${u.max}</small><p>${gain}</p>
        ${need?`<p class="bill">用料 · ${gradeName(need.grade)}以上 ×${need.count}${exact?'　取用 '+esc(exact):''}</p>`:''}
        </div>
        <button class="btn tiny ${why?'':'primary'}" data-act="upgrade" data-val="${esc(u.key)}" ${why?'disabled':''}>
         ${lv>=u.max?'':cost+' 材料'}${why?`<small>${why}</small>`:' · 提升'}</button></div>`;
    }).join('')}</div>`;
}
function travelRecord(){
  const q=progress(chosen);
  if(!q.n||!G.save.runs)return '';
  const title=`<b>${esc(q.area)}足迹　${q.n} / ${q.total}</b>`;
  const known=trails(chosen);
  if(!known.length)return `<div class="footprint">${title}${q.complete?'<strong>已走遍</strong>':''}</div>`;
  const info=known.length===1?`${known[0].from} → ${known[0].name}`:`还有 ${known.length} 处已见小径`;
  return `<details class="footprint"><summary>${title}　${esc(info)}</summary>
    ${known.map(k=>`<p><b>${esc(k.name)} · ${k.steps} 步</b><br>${esc(k.route.join(' → '))} → <b>${esc(k.name)}</b></p>`).join('')}
    <small>只沿已走过的路算到下一处问号。步数按格计算，途中可能有战斗或补投。</small>
  </details>`;
}
function prepare(plan:Departure){
  const s=G.save,map=activeMap(),start=map.tiles.find(t=>t.id===(chosen?map.spawnByRing[String(chosen)]:map.startTileId));
  const rings=RINGS.map((r,i)=>{
    const locked=i>s.unlockedRing;
    return `<button class="ring-tab" data-act="ring" data-val="${i}" aria-pressed="${i===chosen}" ${locked?'disabled':''}>${locked?emblem('lock'):''}${esc(r.name)}</button>`;
  }).join('');
  const note=start&&start.ring!==chosen?`实际从${esc(RINGS[start.ring]?.name)}出发`:s.unlockedRing<RINGS.length-1?'击败关主可解锁下一处落点':'';
  return `<div class="row"><h3>气血 ${startingHp()}　灵力 ${BASE.manaMax}</h3>${note?`<small>${note}</small>`:''}</div><div class="ring-tabs">${rings}</div>
    ${STYLES.length?`<button class="focus-line" data-act="camp-tab" data-val="styles">流派 · ${esc(STYLE_MAP[s.focus]?.name||'随缘')} <small>${s.focus?'定向搜集':'可选一支提高掉落机会'}</small> ›</button>`:''}
    ${bookingLine()}
    ${travelRecord()}
    ${packSummary(plan)}
    ${chosen>0&&!plan.packed.some(i=>ITEM_MAP[i.defId]?.slot==='weapon')?'<p class="caution">还没带武器。深处敌人更强，可先从储物箱把武器放进随身背包。</p>':''}
    <div class="prep-links">
     <button data-act="camp-tab" data-val="gear">${artImg('props/bag')}随身背包 ${s.vault.length}/${vaultSlots()} <b>›</b></button>
     <button data-act="camp-tab" data-val="build">${artImg('props/ring')}心法 ${s.techniques.length}/${techniqueSlots()} <b>›</b></button>
    </div>`;
}
const titles={
  travel:'选择出发地点', styles:'流派', gear:'储物箱', practice:'稻草人 · 修行',
  build:'装配心法', bed:'床 · 存读档', desk:'书桌', done:'书桌', journal:'书桌',
};
type CampPage=keyof typeof titles|'room';
let current:CampPage='room';
export function campPage(val:string){
  if(val==='room'||Object.hasOwn(titles,val))current=val as CampPage;
}
export function campSection(){return current;}

function pageContent(page:Exclude<CampPage,'room'>,plan:Departure){
  switch(page){
    case 'travel': return prepare(plan);
    case 'gear': return gearContent(plan);
    case 'bed': return bedContent();
    case 'desk': case 'done': case 'journal': return deskContent(page);
    case 'styles': return focusContent();
    case 'practice': return upgrades();
    case 'build': return `<h3>已装配 ${G.save.techniques.length} / ${techniqueSlots()}</h3>
      <p>符合条件时自动触发，出发后不可更换。</p>`+techniquePanel();
  }
}
export function baseContent(){
  if(current==='room')return roomContent(false);
  const s=G.save;
  if(chosen>s.unlockedRing || !RINGS[chosen])chosen=0;
  const plan=departurePlan();
  const money=current==='gear'||current==='practice';
  const sibling=current==='build'?'practice':current==='practice'?'build':
    current==='styles'||current==='gear'?'travel':null;
  const foot=current==='travel'?`<footer>
      <small>出发 ${s.runs} 次 · 撤离 ${s.wins} 次</small>
      <button class="btn primary major" data-act="start" data-val="${chosen}">进入${esc(RINGS[chosen].name.split(' · ').pop())}<span>›</span></button>
    </footer>`:sibling?`<footer><button class="text-btn" data-act="camp-tab" data-val="${sibling}">${titles[sibling]} ›</button></footer>`:'';
  return roomContent(true)+`<div class="room-shade">
    <section id="camp" class="camp-panel ornament camp-${current}" role="dialog" aria-modal="true" aria-labelledby="camp-heading" tabindex="-1">
      <header class="camp-title">
        <h1 id="camp-heading">${titles[current]}</h1>
        ${money?`<div class="currency">${emblem('coin')}材料 <b>${s.materials}</b></div>`:''}
        <button data-act="camp-tab" data-val="room" class="room-close" aria-label="回到房间" title="回到房间 · Esc">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M5 19 19 5" stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="3"/></svg>
        </button>
      </header>
      <div class="camp-scroll">${editionBar()}${pageContent(current,plan)}</div>
      ${foot}
    </section></div>`;
}
