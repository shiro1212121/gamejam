import { guardTotals } from '../defense';
import type { GuardRecord, Impact } from '../types';
import { esc } from './shared';

function row(side:string,hit:Impact) {
  const incoming=!hit.acted?'未出手':String(hit.raw);
  return `<tr><th scope="row">${side}</th><td>${incoming}</td><td>${hit.guard}</td>
    <td><b>${hit.absorbed}</b></td><td>${hit.remaining}</td><td>${hit.loss}</td></tr>`;
}
function round(t:GuardRecord) {
  const other=t.hero.guard-t.icons-t.passive-t.technique;
  const sources=[`骰面 ${t.icons}`,t.passive&&`词条 ${t.passive}`,
    t.technique&&`心法 ${t.technique}`,other&&`流派等 ${other}`].filter(Boolean);
  const counter=[t.spent&&`本轮还击 +${t.spent}`,t.charge&&t.hero.hpAfter>0&&t.foe.hpAfter>t.venom&&`待还击 +${t.charge}`].filter(Boolean);
  const show=t.hero.acted&&t.hero.raw>0;
  const verdict=!show?'未受攻击':t.hero.loss?`挡 ${t.hero.absorbed} · 失血 ${t.hero.loss}`:`全挡 ${t.hero.absorbed}`;
  return `<details class="guard-round"><summary>第 ${t.turn} 回合${t.signature?' · '+esc(t.signature):''}　${verdict}</summary>
    <table aria-label="双方防御"><thead><tr><th>受击方</th><th>来袭</th><th>起盾</th><th>挡下</th><th>余盾</th><th>失血</th></tr></thead>
      <tbody>${row('我方',t.hero)}${row('敌方',t.foe)}</tbody></table>
    <p>我方护盾 ${t.hero.guard}　${sources.join(' + ')}</p>
    ${counter.length?`<p>${counter.join(' · ')}</p>`:''}
    ${t.venom?`<p>敌方另受蚀伤 ${t.venom}，穿盾扣血。</p>`:''}
  </details>`;
}

export function defenseDetail(turns:GuardRecord[]=[]) {
  if(!turns.length)return '';
  const totals=(side:'hero'|'foe')=>{
    const {blocked,full,loss,venom}=guardTotals(turns,side);
    return `<p><b>${side==='hero'?'我方':'敌方'}　挡下 ${blocked}</b> · 全挡 ${full} 次 · 失血 ${loss}${venom?'（含蚀伤 '+venom+'）':''}</p>`;
  };
  return `<div class="guard-history"><h4>本战防御 · ${turns.length} 回合</h4>
    ${totals('hero')}${totals('foe')}
    <small>点回合看护盾来源。余盾在当回合消散，失血按实际扣除计。</small>
    ${[...turns].reverse().map(round).join('')}</div>`;
}
