import type { GuardRecord } from './types';

/** 每轮只统计实际出手。有盾没来袭时不算全挡。蚀伤独立计入失血。 */
export function guardTotals(turns:GuardRecord[]=[],side:'hero'|'foe'='hero') {
  let hits=0,incoming=0,guard=0,blocked=0,full=0,loss=0,venom=0;
  for(const turn of turns){
    const hit=turn[side];
    guard+=hit.guard;
    if(side==='foe')venom+=turn.venom;
    if(!hit.acted||hit.raw<=0)continue;
    hits++;incoming+=hit.raw;
    blocked+=hit.absorbed;
    loss+=hit.loss;
    if(hit.absorbed===hit.raw)full++;
  }
  return {hits,incoming,guard,blocked,full,loss:loss+venom,venom};
}

export function guardSummary(turns:GuardRecord[]=[]){
  const {hits,blocked,full,loss}=guardTotals(turns);
  return !hits?'':`本战挡下 ${blocked} · `+(full?`全挡 ${full} 次`:`失血 ${loss}`);
}
