import { defaultQuality, gearOdds, qualityName } from '../data/chestRules';
import type { ChestGearQuality, GameConfig } from '../data/types';
import { inputHtml, selectHtml } from './fields';

function oddsLabel(rules:ChestGearQuality,grade:number,hits:number){
  const p=gearOdds(rules,grade,hits);
  if(!Object.values(p).every(n=>Number.isInteger(n)&&n>=0&&n<=100))return '—';
  return `${p.blue}% / ${p.gold}%`;
}

/** 输入时原地更新，不重建输入框或改变焦点。 */
export function refreshChestPreview(root:Element,rules:ChestGearQuality){
  root.querySelectorAll<HTMLElement>('[data-gear-odds]').forEach(cell=>{
    const [grade,hits]=cell.dataset.gearOdds.split('-').map(Number);
    cell.textContent=oddsLabel(rules,grade,hits);
  });
}

/** 全局和斗法页使用同一组字段，避免把补给表误当装备概率。 */
export function chestSettings(balance:GameConfig['balance']){
  const rules=balance.chestGearQuality;
  const number=(field:string,value:number,label:string,max?:number)=>
    inputHtml('global.balance.chestGearQuality.'+field,value,'number',
      `aria-label="${label}" min="1" ${max?'max="'+max+'"':''} style="width:72px"`);
  const grades=['一阶','二阶','三阶','四阶'];
  const rows=grades.map((grade,i)=>{
    const line=rules.thresholds[i];
    const fields=(['blue','gold'] as const).map(k=>
      `<td>${number('thresholds.'+i+'.'+k,line[k],grade+(k==='blue'?'蓝线':'金线'))}</td>`).join('');
    const preview=[1,2,3,4,5].map(h=>
      `<td data-gear-odds="${i+1}-${h}">${oddsLabel(rules,i+1,h)}</td>`).join('');
    return `<tr><th>${grade}</th>${fields}${preview}</tr>`;
  }).join('');
  return `<h4>宝箱装备 · 按装备阶数逐件判定</h4>
    <div class="ed-row">
      <label class="ed-f"><span>每个命中加分</span>${number('pointsPerHit',rules.pointsPerHit,'每个命中加分',100)}</label>
      <label class="ed-f"><span>单件金装概率上限 %</span>${number('maxGoldPct',rules.maxGoldPct,'单件金装概率上限',100)}</label>
    </div>
    <p class="ed-hint">零命中为白装。每件独立取 1～100 点，加上命中分，依照该件阶数判断蓝线、金线。达到金装概率上限后，额外命中仍可提高出蓝机会。每箱最多一件金装，多件同时达标时随机保留一件，其余转蓝。翻找整组重骰一次。</p>
    <div class="ed-table-wrap"><table class="ed-table">
      <thead><tr><th>初判</th><th>蓝线</th><th>金线</th>${[1,2,3,4,5].map(h=>`<th>${h} 面 蓝 / 金</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <h4>材料与补给 · 依命中数定品</h4>
    <div class="ed-row">${defaultQuality.map((fallback,i)=>`<label class="ed-f"><span>${i} 面</span>${selectHtml('global.balance.chestQualityByHits.'+i,
      balance.chestQualityByHits?.[i]??fallback,['1','3','5'],'number',
      Object.fromEntries([1,3,5].map(v=>[String(v),qualityName(v)])))}</label>`).join('')}</div>
    <p class="ed-hint">头冠和器灵决定搜集骰数，未戴头冠时使用基础搜集骰。补给超过表尾按末档发奖，不占金装名额。红装由练功桩挑战独占。</p>`;
}
