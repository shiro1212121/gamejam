import { CONFIG_SOURCE, USE_BUNDLE } from '../data/load';
import { wardrobe } from './wardrobe';
import { foodSummary, mealPanel } from './meals';
import { departurePlan } from '../equipment';
import { bedContent } from './bed';
import { deskContent } from './desk';
import { roomContent } from './room';
import { bookingLine, focusContent } from './journal';
import { cookingThreshold, supplyName, trainedLimits, trainingLabel, upgradeEffect, upgradeQuote } from '../progression';
import { ITEM_MAP, ITEMS, STYLES, DICE_MAP, DICE_TYPE_LABEL, RINGS, TECHNIQUE_MAP, UPGRADE_DEFS, activeMap } from '../config';
import { G, homeUnlocked, temporaryProgress, bagUsedCells, startingHp, startingMana, techniqueSlots } from '../state';
import { stackCount } from '../stacks';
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
  const cap=techniqueSlots();
  if(!cap)return '';
  if(G.run.active&&!list.length)return '<div class="dim">回家可装配心法。</div>';
  const arts=(G.run.active?list:G.save.unlockedTechniques).map(id=>TECHNIQUE_MAP[id]).filter(Boolean);
  return `<div class="arts-list">${arts.map(t=>{
    const use=list.includes(t.id);
    const related=STYLES.find(s=>s.techniqueId===t.id);
    const detail=conditionLabel(t.condition)+' → '+t.effects.map(effectLabel).join('，');
    return `<button class="art-choice" data-act="technique" data-val="${esc(t.id)}" aria-pressed="${use}" ${G.run.active?'disabled':''} title="${esc(detail)}">
      <b style="--dot:${safeColor(t.color)}">${esc(t.name)}<small>${use?'已装配':'可选'}</small></b>
      <span>${esc(t.desc||detail)}</span>
      ${t.combatRerolls?`<small>每场斗法多 ${t.combatRerolls} 次重投</small>`:''}
      ${t.rerollShield?`<small>每次斗法重投，当轮加 ${t.rerollShield} 盾</small>`:''}
      ${t.chestRerolls?`<small>装配后每趟多 ${t.chestRerolls} 次翻找</small>`:''}
      ${related?.trainingSteps?`<small>${esc(related.name)} 1–4 件 · ${esc(related.unit)}上限 ${trainedLimits(related)}</small>`:''}
    </button>`;
  }).join('')}</div>`;
}
type Departure=ReturnType<typeof departurePlan>;
function packSummary(plan:Departure) {
  const {cols,rows,packed,left}=plan;
  const food=foodSummary(plan),used=bagUsedCells(packed);
  const names=left.map(i=>ITEM_MAP[i.defId]?.name+(stackCount(i)>1?' ×'+stackCount(i):'')).join('、');
  return `<div class="pack-summary ${left.length?'short':''}"><div><b>行囊 ${used} / ${cols*rows} 格　气血 ${startingHp()}　灵力 ${startingMana()}</b>
    ${bagMeter(used,cols*rows)}
    ${food?`<small>随身食物　${food}</small>`:''}
    ${packed.length||G.save.worn.length?'<small class="warn">倒下会丢失穿戴和行囊中的物品。</small>':''}
    ${left.length?`<strong>留在家中 · ${esc(names)}</strong>`:''}</div>
    ${left.length?'<button class="btn tiny" data-act="camp-tab" data-val="gear">调整行装</button>':''}
  </div>`;
}
function upgrades() {
  const s=G.save;
  const facility=(key:string)=>key==='cooking'||key==='technique';
  const {held,reserve,surplus}=cookingThreshold();
  const paths=UPGRADE_DEFS.filter(u=>u.key!=='technique'||homeUnlocked('build')).sort((a,b)=>Number(facility(b.key))-Number(facility(a.key)));
  const sources=['桃溪','云桥、石狮','灵台、仙鹤、白虎','仙鹤、白虎'];
  const stock=activeMap().useStock ? `<div class="supplies">${sources.map((place,i)=>{
    const grade=i+1;
    const kinds=ITEMS.filter(d=>d.grade===grade&&d.refine);
    return `<div title="${esc(kinds.map(it=>it.name).join('、'))}"><b>${itemIcon(kinds[0])}<span>${esc(supplyName(grade))} ×${s.stock[grade]||0}</span></b>
      <small>${place}</small></div>`;
  }).join('')}</div>
    <small class="dim">行囊里的材料需先存入储物箱。</small>`:'';
  return `<div class="practice-now"><b>气血 ${startingHp()}　灵力 ${startingMana()}${techniqueSlots()?`　心法槽 ${techniqueSlots()} 个`:''}</b>
    <small>基础次数 · ${esc(trainingLabel())}　每趟翻找 ${s.upgrades.search} 次</small></div>
    ${stock}
    <div class="upgrades">${paths.map(u=>{
      const {lv,cost,why,need}=upgradeQuote(u.key);
      const full=lv>=u.max;
      const price=(name:string,n:number,total:number)=>
        `<span class="${total<n?'warn':''}">${esc(name)} ${total}/${n}</span>`;
      const unlock=!lv&&facility(u.key);
      const action=unlock?'解锁'+u.name:'提升至 '+(lv+1)+' 级';
      const showReserve=unlock&&u.key==='cooking'&&activeMap().useStock;
      const bill=full?'':!cost&&!need.length?(showReserve?'':'不耗灵钱和材料'):[price('灵钱',cost,s.materials),...need.map(({grade,count})=>
        price(supplyName(grade),count,s.stock[grade]||0))].join('　');
      return `<div class="upgrade"><div><b>${esc(u.name)}</b>${u.max>1?`<small> ${lv} / ${u.max}</small>`:''}
        <p>${unlock||u.max===1?'':full?'当前 · ':'下级 · '}${esc(upgradeEffect(u.key,Math.min(lv+1,u.max)))}</p>
        ${showReserve?`<p class="bill">桃丝 ${held} 份 · 修行还需 ${reserve} 份 · 多出 ${surplus} 份可开灶</p>`:''}
        ${bill?`<p class="bill" aria-label="持有数与所需数量">${bill}</p>`:''}
        </div>
        <button class="btn tiny ${why?'':'primary'}" data-act="upgrade" data-val="${esc(u.key)}" aria-label="${esc(u.name)} · ${esc(why||action)}" ${why?'disabled':''}>
         ${full?u.max===1?'已解锁':'已满级':why?`<small>${why.split('、').map(esc).join('<br>')}</small>`:esc(action)}</button></div>`;
    }).join('')}</div>`;
}
function prepare(plan:Departure){
  const s=G.save;
  const rings=RINGS.map((r,i)=>{
    const locked=i>s.unlockedRing;
    return `<button class="ring-tab" data-act="ring" data-val="${i}" aria-pressed="${i===chosen}" ${locked?'disabled':''}>${locked?emblem('lock'):''}${esc(r.name)}</button>`;
  }).join('');
  return `<div class="ring-tabs">${rings}</div>
    ${bookingLine()}
    ${packSummary(plan)}
    ${chosen>0&&!s.worn.some(i=>ITEM_MAP[i.defId]?.slot==='weapon')?'<p class="caution">还没穿戴武器，深处敌人更强。</p>':''}
    <div class="prep-links">
     <button data-act="camp-tab" data-val="pack">${artImg('props/bag')}随身背包 <b>›</b></button>
    </div>`;
}
const titles={
  travel:'选择出发地点', styles:'流派', gear:'储物箱', pack:'随身背包', practice:'稻草人 · 修行',
  build:'装配心法', meals:'食物 · 制作与携带', bed:'床 · 存读档', desk:'书桌', done:'书桌', journal:'书桌',
};
type CampPage=keyof typeof titles|'room';
let current:CampPage='room';
let packOrigin:CampPage='room';
export function parentCampPage(){return current==='pack'?packOrigin:'room';}
export function campPage(val:string){
  if((val==='build'||val==='meals')&&!homeUnlocked(val))return;
  if(val==='pack'&&current!=='pack')packOrigin=current==='travel'?'travel':'room';
  if(val==='room'||Object.hasOwn(titles,val))current=val as CampPage;
}
export function campSection(){return current;}

function pageContent(page:Exclude<CampPage,'room'|'gear'|'pack'>,plan:Departure){
  switch(page){
    case 'travel': return prepare(plan);
    case 'meals': return mealPanel(plan,bagUsedCells(plan.packed));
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
  if(current==='gear'||current==='pack'){
    return roomContent(true)+wardrobe(plan,current==='pack',editionBar());
  }
  const money=current==='practice';
  const sibling=current==='build'?'practice':current==='styles'?'gear':null;
  const foot=current==='travel'?`<footer>
      <button class="btn primary major" data-act="start" data-val="${chosen}">进入${esc(RINGS[chosen].name.split(' · ').pop())}<span>›</span></button>
    </footer>`:current==='meals'?`<footer>
      <button class="text-btn" data-act="camp-tab" data-val="gear">整理行囊 ›</button>
      <button class="btn primary" data-act="camp-tab" data-val="travel">准备出发 ›</button>
    </footer>`:sibling?`<footer>
      <button class="text-btn" data-act="camp-tab" data-val="${sibling}">${titles[sibling]} ›</button>
    </footer>`:'';
  return roomContent(true)+`<div class="room-shade">
    <section id="camp" class="camp-panel ornament camp-${current}" role="dialog" aria-modal="true" aria-labelledby="camp-heading" tabindex="-1">
      <header class="camp-title">
        <h1 id="camp-heading">${titles[current]}</h1>
        ${money?`<div class="currency">${emblem('coin')}灵钱 <b>${s.materials}</b></div>`:''}
        <button data-act="camp-tab" data-val="${parentCampPage()}" class="room-close" aria-label="返回" title="返回 · Esc">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M5 19 19 5" stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="3"/></svg>
        </button>
      </header>
      <div class="camp-scroll">${editionBar()}${pageContent(current,plan)}</div>
      ${foot}
    </section></div>`;
}
