/** node tools/simulate-region-balance.mjs 1600 [目录]。按同一出发条件比较相邻进度，对照档仅用于试打。 */
import {config,measure,levels,tiers} from './region-engine.mjs';
import {Worker,parentPort,workerData} from 'node:worker_threads';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const samples=Number(process.argv[2]||800),dir=process.argv[3];
assert(Number.isSafeInteger(samples)&&samples>0);
const foes=[['ty_guard_bell','ty_foe_a19'],['ty_guard_whistle','ty_foe_b21'],['ty_guard_roll','ty_foe_c22']].flat();

function trials(foe){
  const e=config.ENEMY_MAP[foe],ring=e.ring;
  const rows=[];
  for(const [i,[grades,health,quality='1111',arts=[]]] of tiers[ring].entries()){
    for(const loss of [0,4]){
      if(loss&&i!==(e.elite?1:2))continue;
      for(const {id,name} of config.STYLES){
        const data=measure(foe,{grades,quality,arts,health,rare:health,loss},id,samples,153857+ring*991);
        rows.push({foe:e.name,school:name,stage:levels[i],grades,quality,health,rare:health,spirits:arts.join('+'),loss,...data});
      }
    }
  }
  return rows;
}
// 装备阶数不变，分辨四阶白装、满修行和器灵各自意味着什么。沿用标准组的种子。
function tigerComparison(){
  const foe=foes.at(-1);
  const rows=[];
  for(const [level,q,arts] of [[0,1,[]],[3,1,[]],[3,3,[]],[3,5,[]],[3,3,tiers[2][3][3]]]){
    for(const {id,name} of config.STYLES){
      const quality=String(q).repeat(4);
      const data=measure(foe,{grades:'4444',quality,health:level,rare:level,arts},id,samples,153857+2*991);
      rows.push({foe:config.ENEMY_MAP[foe].name,school:name,quality,health:level,rare:level,spirits:arts.join('+'),...data});
    }
  }
  return rows;
}
if(parentPort){
  parentPort.postMessage(workerData==='comparison'?tigerComparison():trials(workerData));
}else{
  const data=await Promise.all([...foes,'comparison'].map(id=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:id,argv:[String(samples)]});
    worker.once('message',resolve);worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(new Error(id+' 抽样失败 '+code));});
  })));
  const variants=data.pop();
  const pct=x=>+(x*100).toFixed(2);
  console.log('每组每派',samples,'场，八派顺序',config.STYLES.map(s=>s.name).join(' '));
  for(const [k,rows] of data.entries()){
    const boss=k%2===1;
    for(const [lvl,loss] of [[boss?70:50,0],[boss?90:70,0],[boss?90:70,4],[100,0]]){
      const group=rows.filter(x=>x.stage===lvl&&x.loss===loss);
      const avg=key=>group.reduce((n,x)=>n+x[key],0)/group.length;
      console.log(group[0].foe,lvl,'-'+loss,pct(avg('win'))+'%',avg('rounds').toFixed(2)+'轮',group.map(x=>pct(x.win)).join(' '));
    }
  }
  // 大样本时逐流派验收。只检查参照档胜负方向，不给游戏写入练度限制。
  if(samples>=800)for(const [k,rows] of data.entries()){
    const low=k%2?70:50;
    for(const row of rows){
      if(row.loss||![low,low+20].includes(row.stage))continue;
      const passes=row.stage===low?row.win<0.5:row.win>0.5;
      assert(passes,row.foe+' '+row.school+' '+row.stage+'% 胜率偏离验收范围 '+pct(row.win)+'%');
    }
  }
  if(dir){
    mkdirSync(dir,{recursive:true});
    for(const [file,rows] of [['profiles',data.flat()],['tiger',variants]]){
      const fields=Object.keys(rows[0]);
      const lines=[fields,...rows.map(row=>fields.map(key=>row[key]))];
      writeFileSync(join(dir,file+'.csv'),'\uFEFF'+lines.map(a=>a.join(',')).join('\r\n')+'\r\n');
    }
  }
}
