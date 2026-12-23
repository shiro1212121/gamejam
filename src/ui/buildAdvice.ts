import { combatDicePool } from '../board';
import { DICE_MAP, FACE_LABEL, STYLES, TECHNIQUE_MAP } from '../config';
import { gradeName, styleLimit, styleRanks, trainedLimits, worn } from '../progression';
import { comboExtraTurn, critWait, icons, isLimitedStyle, nextDice } from '../schools';
import { activeTechniques, G, techniqueSlots } from '../state';
import { colorLabel, conditionLabel, effectLabel } from '../technique';
import type { CombatState, DiceDef, DiceFace, ItemDef, StyleDef, StyleRank, TechniqueDef } from '../types';
import { esc, safeColor, wornStyle } from './shared';
import './buildAdvice.css';

// 每枚骰只能选一面。用当前品质的实骰，含武器或衣服空缺时的基础骰。
type FaceScore = (f:DiceFace)=>number;
const peak = (pool:DiceDef[], score:FaceScore) =>
  pool.reduce((sum,d)=>sum + Math.max(0,...d.faces.map(score)),0);
const countIcon = (icon:string):FaceScore => f =>
  Number((f.icon||'blank')===icon) + Number(f.extra===icon);

function describeBuild(gear=worn(),state?:CombatState) {
  const pool=state?.dice || combatDicePool(gear);
  const ranks=state?.styles || styleRanks(gear);
  const rank=(id:string)=>ranks.find(r=>r.def.id===id);
  const combo=rank('combo'),crit=rank('crit'),avatar=rank('avatar');
  const stars=peak(pool,countIcon('star'));
  const divine=avatar && stars ? nextDice({styles:ranks,dice:pool,divineTurns:1} as CombatState) : [];
  const gold:FaceScore=f=>Number(f.color===combo?.def.colorId && icons(f).includes('attack'));
  const goldFaces=combo?peak(pool,gold):0;
  const bonus=combo?.pieces>=4 && DICE_MAP.ty_combo_atk1;
  const carry=combo?.pieces>=2 && goldFaces && pool.filter(d=>d.faces.every(gold)).length<=1;
  // 一面留金只能配对，不参与本回合心法计色。追骰自身若能出金攻，还能继续凑对。
  const chase=combo && DICE_MAP[combo.def.bonusDice?.[combo.grade-1]];
  let pairs=goldFaces+Number(!!carry)+(bonus?peak([bonus],gold):0),chases=0;
  if(chase)while(chases<Math.max(...combo.def.caps) && chases<Math.floor(pairs/combo.def.threshold)){
    chases++;
    if(chase.faces.some(gold))pairs++;
  }
  const countCrit=countIcon('crit');
  const naturalCrit=peak(pool,countCrit);
  // 保底在首枚普通剑上生效。如果该骰只能在剑和暴击二者中选一，则峰值不会额外增加。
  const canAddCrit=crit?.pieces>=4 && pool.some(d=>d.faces.some(f=>
    icons(f).includes('attack') && countCrit(f)===peak([d],countCrit)));
  const divineCrit=peak(divine,countCrit);
  const crits=Math.max(naturalCrit+Number(!!canAddCrit),divineCrit);
  return {gear,pool,ranks,rank,stars,goldFaces,carry,chases,crits,naturalCrit,divineCrit};
}
type Build=ReturnType<typeof describeBuild>;

function availability(rank:StyleRank,b:Build,state?:CombatState) {
  const {def,limit}=rank;
  const no=(why:string)=>({possible:false,text:why+' · 暂不可触发'});
  const yes=(text:string)=>({possible:true,text});
  switch(def.id){
    case 'ward': case 'counter': {
      const ward=def.id==='ward';
      const limited=state ? (ward?state.limitedWard:state.limitedCounter) : isLimitedStyle(def.id,b.gear);
      if(limited && (ward?state?.wardUsed:state?.counterUsed))return yes('本场 1 次 · 已用完');
      if(limited)return yes((ward?'首次有可转攻的盾时发动':'首次有效接招后蓄劲，全挡也算')+' · 每场 1 次');
      return yes(ward?`每轮可转攻 · 常规骰面最多 ${peak(b.pool,countIcon('defense'))} 盾`:'接招后蓄劲 · 全挡也算');
    }
    case 'combo':
      if(!b.goldFaces)return no('缺少金色攻击面');
      if(!b.chases)return no('只有 1 枚金攻骰，需再配 1 枚或穿满 2 件留金');
      return yes(`常规骰最多 ${b.goldFaces} 个金攻面 · ${b.carry?'含留金，':''}最多追投 ${Math.min(limit,b.chases)} 枚`);
    case 'crit':
      if(!b.crits)return no('缺少暴击图标');
      return yes((!b.naturalCrit&&b.divineCrit?'神临时才有暴击 · ':'')+
        `最多可追 ${Math.min(limit,Math.floor(b.crits/def.threshold))} 枚暴伤骰`);
    case 'seal': {
      const n=peak(b.pool,countIcon('seal'));
      return n?yes(`最多 ${n} 个封印图标 · 可封至多 ${Math.min(limit,Math.floor(n/def.threshold))} 枚有效敌骰`):no('缺少封印图标');
    }
    case 'poison': {
      const n=peak(b.pool,countIcon('poison'));
      return n?yes(`每轮最多 ${n} 个蚀图标`+(n===1?' · 当轮结算后减至 0 层':'')):no('缺少蚀图标');
    }
    case 'fortune':
      return b.stars?yes(`每轮最多 ${b.stars} 星 · 可计 ${Math.min(limit,Math.floor(b.stars/def.threshold))} 星`):no('缺少星图标');
    case 'avatar':
      return b.stars?yes(`常规骰最多 ${b.stars} 星 · 可跨轮攒至 ${def.threshold} 星`):no('缺少星图标');
  }
}

/** 斗法详情用整套装备判断来源，避免把本轮没掷出写成整场无法触发。 */
export function styleStatus(rank:StyleRank,state?:CombatState) {
  return esc(availability(rank,describeBuild(worn(),state),state).text);
}

/** 只比较实际增减的套装效果，心法仅提高上限。 */
function setBonuses(def:StyleDef,dice:number) {
  switch(def.id){
    case 'combo':return [
      '落单的 1 个金攻面可留到下轮配对，不重复算攻或金面',
      '当轮追投至少 2 枚，得 1 盾',
      '第 2 轮加投 1 枚一阶连击攻骰，可重投'+(comboExtraTurn(5,dice)?'，之后每 3 轮再补':'，仅此一轮')];
    case 'crit':return [
      '每轮首枚投空的暴伤追骰改为 1 个金色暴伤图标',
      '当轮至少 2 个暴击图标，得 2 盾',
      `连续 ${critWait(dice)} 轮没暴击，下轮首个普通攻击变暴击。无剑、无暴击时保留`];
    case 'avatar':return ['','神临每轮给心法判定补 1 星，不计入运势，不回充',
      '神临每 2 枚神骰额外 +1 攻 +1 盾，每轮最多各 2'];
    default:return [];
  }
}

function artsSource(t:TechniqueDef,b:Build) {
  const c=t.condition;
  if(c.kind==='always')return {possible:true,text:'每轮可触发'};
  if((c.kind!=='icon'&&c.kind!=='color')||c.cmp!=='>=')return {possible:undefined,text:conditionLabel(c)};
  const label=c.kind==='icon'?(c.icon==='seal'?'封印':FACE_LABEL[c.icon])+'图标':
    ({storm:'金',cloud:'蓝'}[c.color]||colorLabel(c.color))+'面';
  const score:FaceScore=c.kind==='icon'?countIcon(c.icon):f=>Number(f.color===c.color);
  const base=peak(b.pool,score);
  if(base>=c.n)return {possible:true,text:`常规骰最多 ${base} 个${label}`};
  if(c.kind==='icon'&&c.icon==='crit'&&b.crits>=c.n)
    return {possible:true,text:b.divineCrit>=c.n?'神临后可掷出暴击':'保底升级可出暴击'};
  if(c.kind==='color'&&c.color==='storm'&&c.n===2){
    // 一枚金色暴击骰也能靠暴伤追骰凑到双金。
    if(b.chases)return {possible:true,text:'可用连击追骰凑双金'};
    const crit=b.rank('crit');
    if(crit && (base&&b.naturalCrit||Math.min(crit.limit,b.divineCrit)>=2))
      return {possible:true,text:'可用暴伤追骰凑双金'};
  }
  return {possible:false,text:(base?`常规骰最多 ${base} 个${label}`:'缺少'+label)+' · 主效果暂不可触发'};
}

function extraEffects(t:TechniqueDef) {
  return [t.combatRerolls&&`每场多 ${t.combatRerolls} 次斗法重投`,
    t.rerollShield&&`主动重投每批 +${t.rerollShield} 盾，不转攻`,
    t.chestRerolls&&`每趟多 ${t.chestRerolls} 次翻找重投`].filter(Boolean).join(' · ');
}

const bothBlue='转攻 1／2／3 点时，新蓄劲最多 3／2／1 点。转攻达到 4 点时不再蓄劲。';
function activeBonuses(rank:StyleRank,b:Build) {
  return setBonuses(rank.def,b.pool.length).slice(0,rank.pieces-1)
    .map((line,i)=>line && `${i+2} 件 · ${line}`).filter(Boolean);
}
export function buildSummary(field:boolean) {
  const b=describeBuild(),arts=activeTechniques();
  if(!b.ranks.length&&!techniqueSlots())return '';
  const missing=b.ranks.filter(r=>!availability(r,b).possible).map(r=>r.def.name);
  const warnings=arts.filter(t=>artsSource(t,b).possible===false).map(t=>t.name+'主效果');
  return `<details class="kit-build"><summary>装备流派${techniqueSlots()?` · 心法 ${arts.length} / ${techniqueSlots()}`:''}
    ${missing.length||warnings.length?`<small class="warn">${esc([...missing,...warnings].join('、'))} 暂不可触发</small>`:''}</summary>
    ${b.ranks.map(rank=>{
      const status=availability(rank,b);
      return `<div class="kit-rank"><strong>${wornStyle(rank)}</strong>
        <div class="${status.possible?'':'warn'}">${esc(status.text)}</div>
        <small>${esc(rank.def.desc)}</small></div>`;
    }).join('')}
    ${b.rank('counter')&&b.rank('ward')?`<small>${bothBlue}</small>`:''}
    ${field?techniquePanel():techniqueSlots()?`<button class="text-btn" data-act="camp-tab" data-val="build">${esc(arts.map(t=>t.name).join('、')||'装配心法')} ›</button>`:''}
  </details>`;
}

/** 试穿前后整套重算，换掉武器也可能让鞋饰或已装心法失去来源。 */
export function compareBuild(d:ItemDef,expanded:boolean) {
  const before=describeBuild(),old=before.gear.find(x=>x.slot===d.slot);
  const after=describeBuild([...before.gear.filter(x=>x.slot!==d.slot),d]);
  const rows:string[]=[];
  const add=(text:string,cls='')=>rows.push(`<span class="${cls}">${esc(text)}</span>`);
  for(const def of STYLES){
    const left=before.rank(def.id),right=after.rank(def.id);
    if(!left&&!right)continue;
    const prior=left&&availability(left,before),next=right&&availability(right,after);
    if(def.id!==old?.styleId&&def.id!==d.styleId&&prior?.text===next?.text)continue;
    if(!right){add(def.name+' · 换下后停用','warn');continue;}
    const changed=left?.limit!==right.limit;
    const delta=changed?(left?.limit??'无')+' → ':'';
    add(`${def.name} ${right.pieces} 件 · ${def.unit}上限 ${delta}${right.limit}`,
        !next.possible||left?.limit>right.limit?'warn':changed?'gain':'');
    add(next.text,next.possible?'':'warn');
    if(!next.possible&&expanded){
      const need={combo:'金色攻击面',crit:'暴击图标',seal:'封印图标',poison:'蚀图标',avatar:'星图标',fortune:'星图标'}[def.id];
      if(need)add('搭配带'+need+'的武器或衣服。');
    }
    if(def.bonusDice&&left&&left.grade!==right.grade)
      add(`${def.id==='avatar'?'神临':'追加'}骰 ${gradeName(left.grade)} → ${gradeName(right.grade)}`);
    const lost=left?activeBonuses(left,before):[];
    const gained=activeBonuses(right,after);
    for(const text of lost)if(!gained.includes(text))add('失去 '+text,'warn');
    if(expanded)for(const text of gained)if(!lost.includes(text))add('新增 '+text);
  }
  if(expanded&&after.rank('counter')&&after.rank('ward'))add(bothBlue);
  for(const t of activeTechniques()){
    const a=artsSource(t,before),z=artsSource(t,after);
    if(z.possible===false&&a.possible!==false)add(`${t.name} · ${z.text}${extraEffects(t)?'，常驻仍有效':''}`,'warn');
    if(z.possible&&a.possible===false)add(`${t.name} · 现可触发，${z.text}`,'gain');
  }
  if(expanded && old!==d && !G.run.active && techniqueSlots()){
    const tips=rankChoices(after).filter(x=>x.score>0).slice(0,2);
    if(tips.length)add('试穿后推荐 · '+tips.map(({t,possible})=>t.name+(possible===false?'（常驻）':'')).join('、'),'gain');
  }
  return rows;
}

// 按实装和可达条件推荐，优先同系。双蓝时优先锅盖，单蓝时来而不往。
// 星系心法即使主效果不可用，也能以常驻收益作为备选。
function priority(t:TechniqueDef,b:Build,possible:boolean|undefined) {
  if(possible===undefined)return 0;
  if(possible===false)return t.rerollShield?2:t.combatRerolls||t.chestRerolls?1:0;
  const active=b.ranks.find(r=>r.def.techniqueId===t.id);
  if(t.id==='art_ward'&&(b.rank('ward')||b.rank('counter')))return 10;
  return active?5+active.pieces:t.id==='art_avatar'?4:3;
}

function rankChoices(b:Build) {
  const arts=G.run.active?activeTechniques():G.save.unlockedTechniques.map(id=>TECHNIQUE_MAP[id]).filter(Boolean);
  const options=arts.map(t=>{
    const source=artsSource(t,b);
    return {t,...source,score:priority(t,b,source.possible)};
  });
  return G.run.active?options:options.sort((a,b)=>b.score-a.score);
}

function artNote(t:TechniqueDef,b:Build) {
  const link=STYLES.find(s=>s.techniqueId===t.id);
  const rank=link&&b.rank(link.id);
  if(!rank)return '';
  const base=styleLimit(link,rank.pieces,false),trained=styleLimit(link,rank.pieces,true);
  const cap=base===trained?`${base}（此档不变）`:`${base} → ${trained}`;
  const now=availability({...rank,limit:trained},b);
  const bound=link.id==='combo'?b.chases:link.id==='crit'?Math.floor(b.crits/link.threshold):
    link.id==='fortune'?Math.floor(b.stars/link.threshold):link.id==='seal'?Math.floor(peak(b.pool,countIcon('seal'))/link.threshold):undefined;
  const actual=!now.possible?'，当前无法发动':bound<trained?`，当前最多 ${bound}`:'';
  return `${link.name} ${rank.pieces} 件 · ${link.unit}上限 ${cap}${actual}`;
}

function cardHint(src:ReturnType<typeof rankChoices>[number],b:Build) {
  if(!src.possible)return src.text;
  const {t}=src;
  if(t.id==='art_ward'&&!b.rank('ward'))return src.text+'，未穿叠盾装备，盾不转攻';
  if(t.id==='art_avatar'&&b.rank('avatar')?.pieces>=3)return src.text+'，神临时仍可加攻';
  if(t.id==='art_fortune'&&b.rank('avatar')?.pieces>=3)return src.text+'，神临补 1 星不足以单独起盾';
  return src.text;
}

/** 经卷架取当前实穿，野外只读本趟装配。重新穿脱时由现有面板刷新入口重新求值。 */
export function techniquePanel() {
  const field=G.run.active,cap=techniqueSlots();
  const list=activeTechniques();
  if(!cap)return '';
  if(field&&!list.length)return '<div class="dim">回家可装配心法。</div>';
  const b=describeBuild();
  const options=rankChoices(b);
  const name=list.map(t=>t.name).join('、');
  const summary=field?'':`<div class="advice-head">
    <div><b>已装配 ${list.length} / ${cap}</b>　${esc(name||'尚未装配')}</div>
    <button class="text-btn" data-act="camp-tab" data-val="gear">调整穿戴 ›</button></div>
    <small>按当前 ${b.pool.length} 枚战斗骰和实穿流派推荐。出发后不能更换。</small>
    ${list.length?'<small>卸下后，该心法的所有加成都失效。'+
      (cap===1?'点其他心法可直接替换。':list.length===cap?'槽位已满，请先点已装配的心法卸下。':'')+'</small>':''}`;
  return summary+`<div class="arts-list">${options.map((option,i)=>{
    const {t,possible,score}=option;
    const used=list.some(a=>a.id===t.id);
    const badge=!field&&i<2&&score>0?(possible===false?'常驻推荐':'推荐'):'';
    const status=field?'已装配':used?'已装配 · 卸下':cap===1&&list.length?'替换'+name:'装配';
    const detail=conditionLabel(t.condition)+' → '+t.effects.map(effectLabel).join('，');
    const note=artNote(t,b),extra=extraEffects(t);
    const main=extra&&t.condition.kind==='icon'&&t.condition.cmp==='>='&&t.effects.length===1&&t.effects[0].terms.length===1?
      `${FACE_LABEL[t.condition.icon]}图标至少 ${t.condition.n} 个，${effectLabel(t.effects[0])}，每轮一次`:t.desc||detail;
    const link=STYLES.find(s=>s.techniqueId===t.id);
    return `<div class="art-entry">
      <button class="art-choice" data-act="technique" data-val="${esc(t.id)}" aria-pressed="${used}" ${field?'disabled':''} title="${esc(detail)}">
        <b style="--dot:${safeColor(t.color)}">${esc(t.name)}${badge?`<em>${badge}</em>`:''}<small>${esc(status)}</small></b>
        <span>触发 · ${esc(main)}</span>
        <span class="${possible===false?'warn':possible?'gain':''}">实装 · ${esc(cardHint(option,b))}</span>
        ${extra?`<small>常驻 · ${esc(extra)}</small>`:''}
        ${note?`<small>提档 · ${esc(note)}</small>`:''}
      </button>
      ${link&&!field?`<details><summary>${esc(link.name)} · 查看 1 至 4 件上限</summary>
        <div>${esc(link.unit)} · 未配 ${link.caps.slice(0,4).join(' / ')}<br>
        ${esc(link.unit)} · 装配 ${trainedLimits(link)}</div>
        <div>心法不增加实穿件数。上限还受实际骰面与战况限制。</div></details>`:''}
    </div>`;
  }).join('')}</div>`;
}
