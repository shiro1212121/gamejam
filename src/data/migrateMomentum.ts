import type { GameConfig } from './types';

// 仅在旧草稿缺少本版字段时使用。下列是 0.24 随包值，用来识别未改写的条目。
const oldFoes:Record<string,[number,string,string?]>={
  ty_foe_a7:[8,'bash shell'],
  ty_foe_a17:[11,'bash shell bash'],
  ty_foe_a19:[20,'bash claw shell shell bash','drum bash claw shell bash'],
  ty_foe_b2:[13,'bash claw shell bash'],
  ty_foe_b5:[16,'claw claw veil shell bash','crash drum claw veil bash'],
  ty_foe_b13:[14,'bash drum veil bash'],
  ty_foe_b21:[42,'drum claw claw veil wall bash bash','crash crash drum drum claw bash bash'],
  ty_foe_c2:[17,'bash drum drum wall bash bash'],
  ty_foe_c6:[21,'claw drum drum veil wall bash bash','crash crash drum drum claw bash bash'],
  ty_foe_c19:[22,'drum drum wall veil bash bash bash bash','crash crash claw drum wall bash bash bash bash'],
  ty_foe_c22:[74,'drum drum drum claw wall wall veil bash bash bash','crash crash crash crash drum drum claw bash bash bash'],
  ty_wild_bean:[7,'tap bash'],
  ty_wild_drift:[10,'claw shell bash'],
  ty_wild_ticket:[12,'tap drum shell bash'],
  ty_wild_kite:[13,'claw bash veil bash'],
  ty_wild_porter:[15,'claw drum shell bash'],
  ty_wild_stamp:[16,'drum claw wall bash bash','crash drum drum shell bash'],
  ty_wild_lantern:[16,'claw drum claw wall bash bash'],
  ty_wild_chisel:[17,'tap drum drum veil bash bash'],
  ty_wild_scribe:[20,'claw drum drum shell wall claw bash','crash drum drum claw veil bash bash'],
  ty_wild_seal:[23,'drum drum drum claw wall shell bash bash','crash drum drum drum claw wall bash bash bash'],
};
const oldTravelers:Record<string,[number,number,number]>={
  ty_foe_a15:[9,14,1],ty_foe_b18:[17,26,2],ty_foe_c14:[29,44,2],
};

/** 旧版桃源原装武器、衣服各四骰，鞋饰另附两骰。定制过的骰子列表原样保留。 */
function migrateGearDice(c:GameConfig,stock:GameConfig){
  const byId=new Map(stock.items.map(d=>[d.id,d]));
  for(const item of c.items||[]){
    const d=byId.get(item.id);
    if(!d?.styleId||!d.id.startsWith('ty_')||!d.grade||!d.diceIds?.length||d.slot!==item.slot)continue;
    const main=d.slot==='weapon'||d.slot==='armor';
    const die='ty_'+d.styleId+((d.slot==='weapon'||d.slot==='shoes')?'_atk':'_def')+d.grade;
    const old=[...Array(main?4:2).fill(die),...d.diceIds.filter(k=>k!==die)];
    if(item.diceIds?.length===old.length&&old.every((k,i)=>k===item.diceIds[i]))item.diceIds=[...d.diceIds];
  }
}

export function migrateMomentum(c:GameConfig,stock:GameConfig) {
  if(c.balance.qualityManaSave!==undefined)return;
  c.balance.qualityManaSave=stock.balance.qualityManaSave;
  migrateGearDice(c,stock);
  const library=new Map(stock.diceDefs.map(x=>[x.id,x]));
  for(const d of c.diceDefs){
    if(!/^ty_((combo|crit|poison|seal|fortune|avatar)_def|(seal|avatar)_atk)[1-4]$/.test(d.id))continue;
    const current=library.get(d.id);
    if(!current||d.type!==current.type)continue;
    // 复原旧版的第一面及低阶空面。自定义过任一面的图标或颜色就保留整枚。
    const prior=current.faces.map(f=>({...f}));
    delete prior[0].extra;
    if(/^ty_(combo|crit)_def1$/.test(d.id))prior[3]={icon:null};
    else if(/_def1$|^ty_(combo|crit)_def2$/.test(d.id))prior[4]={icon:null};
    if(d.faces?.length===6&&d.faces.every((f,i)=>f.icon===prior[i].icon&&f.color===prior[i].color&&f.extra===prior[i].extra)){
      d.faces=structuredClone(current.faces);
    }
  }
  const match=(ids:string[],old:string)=>ids?.join(' ')===old.split(' ').map(k=>'ty_enemy_'+k).join(' ');
  for(const e of c.enemies||[]){
    const old=oldFoes[e.id],now=stock.enemies.find(x=>x.id===e.id);
    if(!old||!now)continue;
    if(e.hp===old[0])e.hp=now.hp;
    if(match(e.diceIds,old[1]))e.diceIds=[...now.diceIds];
    if(old[2]&&e.signature&&now.signature&&match(e.signature.diceIds,old[2]))e.signature.diceIds=[...now.signature.diceIds];
  }
  for(const g of c.ghosts||[]){
    const old=oldTravelers[g.id],now=stock.ghosts.find(x=>x.id===g.id);
    if(!old||!now)continue;
    if(g.hpBase===old[0])g.hpBase=now.hpBase;
    if(g.hpCap===old[1])g.hpCap=now.hpCap;
    if(g.diceCap===old[2])g.diceCap=now.diceCap;
  }
}
