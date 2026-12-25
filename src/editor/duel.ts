import { STYLE_IDS, type StyleId } from '../types';
import { activeAtOne, effectFields, enemyFields, specialRoles } from '../data/duelFields';
import { diceTitle, qualityNames } from '../data/gearDice';
import { chestSettings } from './chestSettings';
import { state } from './store';
import { esc, inputHtml } from './fields';
import './duel.css';

const ranks=['一阶','二阶','三阶','四阶'];
const grades=ranks.map(t=>'<th>'+t+'</th>').join('');
const rows=(body:string)=>`<div class="duel-scroll"><table><thead><tr><th>参数</th>${grades}</tr></thead><tbody>${body}</tbody></table></div>`;
const field=(path:string,value:unknown,label:string,kind='number')=>
  path.startsWith('faces.')?`<textarea data-bind="global.duel.${path}" data-kind="text" rows="2" spellcheck="false"
    aria-label="${esc(diceTitle[path.split('.')[2]]+'骰 '+label)}">${esc(value??'')}</textarea>`:
  inputHtml('global.duel.'+path,value,kind,`aria-label="${esc(label)}"`);
function row(label:string,path:string,a:unknown[],kind='number',skip=0){
  return `<tr><th>${esc(label)}</th>${ranks.map((rank,i)=>`<td>${i<skip?'<span class="off">—</span>':
    field(path+'.'+i,a?.[i],label+' '+rank,kind)}</td>`).join('')}</tr>`;
}
const nameOf=(id:StyleId)=>esc(state.config.styles?.find(s=>s.id===id)?.name||id);
const notes:Record<StyleId,string>={
  combo:'按带攻图案的骰子颗数计算。追击可以继续触发追击，双攻只算一颗。',
  crit:'有暴击就投一组暴伤骰。每面用数字表示加成，0 为空面。总加成受每轮上限约束。',
  ward:'双盾面只算一颗带盾骰。达标后按当前护盾量乘以伤害比例，向下取整，不消耗护盾。回合结束时，剩余护盾在衣服上限内保留到下轮。',
  counter:'护盾吸收和实际扣血都计入反击。鞋子加骰也受每轮总上限约束。',
  poison:'衣服按点燃后、灼烧前的总火层给盾，每轮有上限。敌骰使用攻防面时，按火层造成可格挡的灼烧，再减一层。空骰和被封印的骰子保留火层。',
  seal:'封印只在本轮有效。超过关主上限的封印可由武器转成额外伤害。',
  fortune:'星在本场跨回合累积。按回合开始时的星数加攻盾，结算不耗星。头冠按带星骰的颗数返还重投，双星只算一颗，每轮有上限。',
  avatar:'每轮开始检查降神条件。头冠在进入降神时返还重投，随后仍在降神时按持续轮数每轮再返 1 次。神符全为攻击，先挡盾再耗星，星被打光时免去当次多余伤害。',
};
function branch(id:StyleId){
  const rules=state.config.duel;
  const spec=Object.entries(effectFields[id]).map(([k,label])=>
    row(label,'effects.'+id+'.'+k,rules.effects?.[id]?.[k],'number',activeAtOne(id)?0:1)).join('');
  const faces=['attack','defense',...specialRoles[id]].map(role=>{
    const key='faces.'+id+'.'+role,v=rules.faces?.[id]?.[role];
    const title=diceTitle[role];
    return `<div class="face-sheet"><h4>${title}骰</h4>${rows(
      row('白',key+'.white',v?.white,'text')+
      row('蓝 / 金',key+'.blue',v?.blue,'text')+
      `<tr><th>红</th><td colspan="3" class="off">—</td><td>${field(key+'.red',v?.red,'红 四阶','text')}</td></tr>`
    )}</div>`;
  }).join('');
  const focus=state.focusPage==='duel'&&state.focusId===id;
  return `<details class="ed-card branch" data-global-id="${id}" ${focus?'open':''}>
    <summary><b>${nameOf(id)}</b><span>${activeAtOne(id)?'一阶':'二阶'}开启技能</span></summary>
    <p class="ed-hint">${notes[id]}</p>
    ${rows((id==='avatar'?row('武器 · 降神名号','avatarNames',rules.avatarNames,'text'):'')+spec)}
    <p class="ed-hint">每格六面，用空格分隔。${id==='avatar'?'神符可写作「神符」或「神符*2」。':'同面两个图案可以连写，如「攻攻」「盾攻」。'}</p>
    ${faces}
  </details>`;
}
export function renderDuel(){
  const c=state.config,d=c.duel;
  const n=(label:string,k:string,v:number)=>`<label><span>${label}</span>${field(k,v,label)}</label>`;
  const levels=Object.entries(qualityNames);
  return `<div class="ed-duel">
    <div class="ed-h">斗法与器灵</div>
    <section class="ed-card" data-global-id="general"><h3>通用规则</h3>
      <div class="rule-cells">
        <label>开场重投${inputHtml('global.balance.combatRerolls',c.balance.combatRerolls,'number')}</label>
        ${n('重投持有上限','rerollCap',d.rerollCap)}${n('每个暴击的伤害','critHit',d.critHit)}
        ${n('降神所需星数','avatarStars',d.avatarStars)}
        ${n('每轮最多封印关主骰','seal.bossMax',d.seal.bossMax)}
        ${n('溢出每颗伤害','seal.excessDamage',d.seal.excessDamage)}
        ${n('溢出伤害上限','seal.excessCap',d.seal.excessCap)}
        <label>修行外额外器灵槽数${inputHtml('global.balance.techniqueSlots',c.balance.techniqueSlots,'number')}</label>
      </div><p class="ed-hint">重投跨回合保留，每场重新开始。器灵从献祭的金装中取一颗骰子，按原部位投掷。扩槽花费在「全局」的修行表。</p>
    </section>
    <section class="ed-card"><h3>装备骰数与品质色</h3>
      <div class="rule-cells colors">${levels.map(([key,label])=>`<label>${label}品${field('colors.'+key,d.colors[key],label+'品颜色','color')}</label>`).join('')}</div>
      ${rows(levels.map(([key,label])=>row(label+'品 · 每件骰数','counts.'+key,d.counts[key],'number',key==='red'?3:0)).join('')+
          row('白 · 移动与搜集有效面','resourceHits.white',d.resourceHits.white)+row('蓝 / 金 · 移动与搜集有效面','resourceHits.blue',d.resourceHits.blue))}
      <p class="ed-hint">默认金装比同阶蓝装多 1 颗基础骰。四阶红武、红衣再比金装多 1 颗，使用专属骰面。修改每件骰数不会改变技能追加骰数或器灵骰数。</p>
      ${chestSettings(c.balance)}
    </section>
    <div class="ed-h">装备效果及六面</div>
    <div class="ed-hint">按部位独立生效。蓝装和金装共用同阶基础骰、技能骰和神符骰的六面。红装只设四阶。展开任意一支查看参数。</div>
    ${STYLE_IDS.map(branch).join('')}
    <section class="ed-card" data-global-id="enemyRules"><h3>桃源 · 敌人专属机制</h3>
      <div class="rule-cells">${enemyFields.map(([id,key,label])=>
        n(label,'enemyRules.'+id+'.'+key,d.enemyRules?.[id]?.[key])).join('')}</div>
      <p class="ed-hint">强招回合与骰池在敌人表设置。巡哨灯官听到重投可提前出巡。白虎伏身后的第一次扑击单独计算加攻。练功桩在放劲前每回合最多刻一印。</p>
    </section>
    <section class="ed-card" data-global-id="dummy"><h3>练功桩切磋</h3><div class="rule-cells">
      ${n('连续点击次数','dummy.taps',d.dummy.taps)}${n('间隔上限（毫秒）','dummy.intervalMs',d.dummy.intervalMs)}
      ${n('练功桩气血','dummy.hp',d.dummy.hp)}</div>
      <label>战斗骰 ID，逗号分隔${inputHtml('global.duel.dummy.diceIds',d.dummy.diceIds,'idlist','placeholder="攻击或防御骰 ID"')}</label>
      <p class="ed-hint">全修行圆满且四个部位都穿四阶金装后，可以挑战一次。落败可重试。</p>
    </section>
  </div>`;
}
