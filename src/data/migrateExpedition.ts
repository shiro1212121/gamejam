import type { GameConfig } from './types';

// 旧续集曾约在固定地块。只替换与旧版逐字一致的字段，保留作者改写和选项顺序。
const storyLines:Record<string,string[]>={
  ty_ev_fish1:["磨坊里一条鲤鱼正拿面团拓脚印。它指着白纸说，鞋匠非让它带个鞋样来。","它拓了两张左脚，信心十足地去了云桥茶社。","它边走边吃，嘱咐你云桥茶社见。"],
  ty_ev_fish2:["你的左鞋印已经被裱在茶社正中。","它终于走直了。听说灵台观星台能看见海。","它沿着线划到了观星台，线还在走。","鞋匠恍然大悟，把试做的鞋送了你。鱼头一回走出了茶社。"],
  ty_ev_fish3:["观星台上积了一摊水。鱼把鞋摆你面前，指着星河说，原来海在头顶。","你钓起了观星台。鱼在底下大喊，再放一点线！"],
  ty_ev_shadow1:["你在晒台上低头一看，自己的影子正在收被子。它只留下一张纸条，写着今天先走。","纸条背面写着去桃核院听戏。","影子说，让你去桃核院看它上台。"],
  ty_ev_shadow2:["影子收下掌声，坐着纸鸢往云桥风洞去了。","一声响，影子被吹到了云桥风洞。"],
  ty_ev_shadow3:["风洞里挤着一百个你的影子。真正那个说，今天它把明年的假也一起请了。","一百个影子齐声说了句保重。风洞两头整整安静了三息。"],
  ty_ev_bento1:["桃溪后巷一碗面跳下了桌。掌柜把筷子交给你，拜托你把它送到云桥风口。"],
  ty_ev_bento2:["云桥风口横着一根老长的面条。桥头写着，拉面师傅去追面了，有事请自己拉。","蝴蝶结飞到了灵台拾星巷，说那里有人点面。","这一吹，把葱和面都吹到了灵台拾星巷。"],
  ty_ev_bento3:["拾星巷门牌上是你的名字。落款是明天的你，嘱咐今天的你记得吃饭。"],
  ty_ev_moon1:["云桥风口挂着半张假条。月亮写道，圆了几千年，想去山下看看自己。","它去灵台打盹廊借了张躺椅。","一顶发光的草帽朝灵台打盹廊去了。"],
  ty_ev_moon2:["打盹廊上睡着一块月饼。它翻了个身，天空也跟着翻了个身。","东角门的兔子端着醋追了过去。","它睡得更香了。东角门传来捣药声。"],
  ty_ev_moon3:["东角门排着一队兔子，人人捧着一小块月光。最前面的说，麻烦在这里盖个章。"],
  ty_ev_tiger:["白虎座旁有家织衣铺。老板坚称白虎没有掉毛，这是它主动捐的。"],
  ty_ev_net1:["信纸被喷嚏吹进了云桥的茶社。那颗星赶紧追了下去。"],
  ty_ev_net2:["茶社招一位夜里照茶底的。星星试了三杯，第四杯是滚水。它拿着一张烫卷的工钱，来找你商量。","介绍它去石磨铺照井","掌柜给了你一口井，托石磨铺先代收。","掌柜立刻把这条规矩贴给了水。水红着脸逃去了石磨铺。","星星透过它看见石磨铺的井底亮着一小点，像在招手。"],
  ty_ev_net3:["星星蹲在磨坊的井口，井里那颗也蹲着。两颗星约好轮流值夜，谁也不肯先走。"],
  ty_ev_egg1:["笃、笃。拾星巷的门缝里滚进来一颗荷包蛋，肚子上盖着「明早」。它说今天先别吃，要赶回昨天把壳拿上。","饭盒顶开盖儿，从云桥风洞滑了进去。","蛋上写着早明。它说这正是风洞那只鸡的名字。"],
  ty_ev_egg2:["风洞里有个小摊，招牌上写着「只吹单面」。蛋攥着一只空碗，两面都快熟了，壳还在风的那一头。","摊主也被翻了个面，背后缝着桃溪后巷的取件条。","风伸出两根手指，夹着蛋就往桃溪后巷跑了。","蛋稳稳落回盒里，盒底印着一枚桃溪后巷的脚丫。","一声鸡叫照出一条通往桃溪后巷的路。蛋小声说，嗓门随我。"],
  ty_ev_egg3:["后巷失物柜里有半片蛋壳，另一半正往里塞枕头。荷包蛋认出自己的小床，熟练地钻了进去。"],
};

/** 只替换原版桃源里会直接说出位置、奖励或旧怪名的路条。自写的文本原样保留。 */
const labels:Record<string,string>={
  'a1':'竹篓',
  'a2':'讨路钱的鼠',
  'a16':'剑匣',
  'b9':'桥底匣',
  'b17':'刀架',
  'c2':'读碑人',
  'c15':'天字号柜',
};
const signs:Record<string,string>={
  'a0':'走到竹篓旁，可以搜集，也能直接赶路。',
  'a4':'竹林通灯笼亭，茶摊通往山门。',
  'a6':'灯笼亭通往来路，木鱼滩抄近道去山门。',
  'a7':'沿纱坊走到小渡，有条回仓门的近路。',
  'a8':'从晒台背面绕过去拿箱子，走小渡能先回铃锁岔口。',
  'a11':'小渡能撤离。放下吊桥就能回铃锁岔口。',
  'a18':'往石狮口挑战关主，或从这里撤离。',
  'b0':'往前是风筝铺。跨区后还能从这里再次出发。',
  'b3':'云廊通鼓亭。桥上茶社可下桥，也可直去验票楼。',
  'b5':'沿晨茶桌经过风洞，在纸鸢渡放下风筝线。',
  'b11':'刀架在桥上，索道下到桥底。',
  'b13':'经修伞铺能到桥底匣，树洞通往云桥亭。',
  'b19':'关主在验票楼，这里能提前撤离。',
  'c0':'从放生池往前，经观礼席可挑战白虎将军。',
  'c3':'观星台通向钟楼。青石阶通往值房。',
  'c5':'绕碑林去倒悬钟，或经铜镜坊去观礼席。',
  'c12':'再往前是白虎座。撤离可马上带回所获。',
  'c13':'经借剑台绕到点名处，观礼席可以撤离。',
  'c16':'沿打盹廊前往点名处，回来时可推开东角门。',
  'c19':'到了散会渡，可以回营，也可继续去东角门。',
};
const doors:Record<string,string>={
  'a13>a14':'院墙里有扇没上锁的小门，门后就是茶摊。',
  'b8>b1':'解开风筝线，纸鸢渡就能直接回风筝铺。',
  'b16>b1':'把这条索桥拴到风筝铺，之后都能用。',
  'c21>c16':'东角门从里边一推就开。经过借剑台就能回值房。',
  'a3>a12':'仓门挂着半只铜铃。沿竹林走到两溪口，再向灯笼亭去找另一半。',
  'b1>b10':'只认下班哨声。夜班鼓亭还没下班，过了红纸坡走上层去问问。',
  'b9>b3':'桥下的绳梯卷在匣子后。放下后能直通桥面。',
  'c13>c15':'插进点名处的木牌才能打开。顺借剑台往后廊找，走一圈从东角门回来。',
};
const hints:Record<string,string>={
  'a1>a10':'对岸晒台有只箱子。这里隔着水，得从另一岸绕过去。',
  'a3>a12':'铜铃的另一半在灯笼亭。顺竹林北行，再绕小渡回来。',
  'b1>b10':'哨子库只认夜班鼓亭的下班哨。',
  'b3>b9':'云廊通鼓亭，拿下班哨。要取桥底匣，从桥上茶社下桥墩。',
  'c1>c8':'倒悬钟下藏了只箱子。经观星台绕过碑林能到。',
  'c13>c15':'守柜人去点名处领木牌了，沿借剑台绕过去。',
};
const items:Record<string,string>={
  'peachkey':'铃锁仓的钥匙。经纱坊、小渡回铃锁岔口。',
  'bridgekey':'哨子库的钥匙。去纸鸢渡搭风筝线，回风筝铺。',
  'courtkey':'天字号柜的钥匙。过东角门，绕回值房。',
};

/** 识别尚未采用随机组的旧版桃源。改过道路、格子用途或已配置随机组的地图由作者自行处理。 */
export function migrateExpedition(c:GameConfig,source:GameConfig){
  const map=c.maps?.find(m=>m.id==='taoyuan');
  if(!map?.tiles?.length||map.tiles.some(t=>t.shuffleGroup!=null||t.spawnChance!=null||t.enemyVariants!=null))return;
  const original=source.maps.find(m=>m.id===map.id);
  if(!original||map.tiles.length!==original.tiles.length||map.startTileId!==original.startTileId)return;
  const stock=new Map(original.tiles.map(t=>[t.id,t]));
  const same=(a:string[],b:string[])=>a?.length===b.length&&a.every(id=>b.includes(id));
  if(map.tiles.some(t=>{
    const s=stock.get(t.id);
    return !s||s.kind!==t.kind||s.ring!==t.ring||!same(t.links,s.links)||
      !same((t.doors||[]).map(d=>d.to),(s.doors||[]).map(d=>d.to));
  }))return;
  const visitor=c.ghosts?.find(g=>g.id==='ty_foe_c14');
  const newVisitor=source.ghosts.find(g=>g.id===visitor?.id);
  if(newVisitor&&visitor?.diceBase===2.25&&visitor.diceCap===3&&visitor.dicePerPower===.0075
    &&visitor.powerDieId===newVisitor.powerDieId&&same(visitor.gear,newVisitor.gear)){
    visitor.diceBase=newVisitor.diceBase;
    visitor.diceCap=newVisitor.diceCap;
  }
  const dice=new Set(c.diceDefs.map(d=>d.id));
  for(const t of map.tiles){
    const s=stock.get(t.id)!;
    if(s.shuffleGroup)t.shuffleGroup=s.shuffleGroup;
    if(s.spawnChance!=null)t.spawnChance=s.spawnChance;
    if(s.enemyVariants&&t.refId===s.refId){
      const choices=s.enemyVariants.filter(id=>{
        const existing=c.enemies.find(e=>e.id===id);
        if(existing)return existing.ring===t.ring&&!existing.boss;
        const e=source.enemies.find(e=>e.id===id);
        if(!e||![...(e.diceIds||[]),...(e.signature?.diceIds||[])].every(d=>dice.has(d)))return false;
        c.enemies.push(structuredClone(e));
        const image=source.assets?.portraits?.[id];
        if(image){
          c.assets??={};
          c.assets.portraits??={};
          c.assets.portraits[id]??=image;
        }
        return true;
      });
      if(choices.length)t.enemyVariants=choices;
    }
    if(labels[t.id])for(const k of ['label','name','waymark'] as const)if(t[k]===labels[t.id])t[k]=s[k];
    if(t.sign&&t.sign===signs[t.id])delete t.sign;
    for(const d of t.doors||[]){
      if(d.message&&d.message===doors[t.id+'>'+d.to])d.message=s.doors.find(x=>x.to===d.to)?.message;
    }
  }
  for(const h of map.landmarks||[]){
    const s=original.landmarks?.find(x=>x.from===h.from&&x.to===h.to);
    if(s&&h.hint===hints[h.from+'>'+h.to])h.hint=s.hint;
  }
  for(const e of c.events||[]){
    const old=storyLines[e.id];
    if(!old)continue;
    const next=source.events.find(s=>s.id===e.id);
    if(!next)continue;
    if(old.includes(e.text))e.text=next.text;
    e.recaps?.forEach((line,i)=>{
      if(old.includes(line)&&next.recaps?.[i])e.recaps[i]=next.recaps[i];
    });
    e.options?.forEach((o,i)=>{
      const updated=next.options[i];
      if(!updated)return;
      if(old.includes(o.label))o.label=updated.label;
      if(old.includes(o.reply)&&o.label===updated.label)o.reply=updated.reply;
    });
  }
  for(const x of c.items){
    if(items[x.id]&&x.desc===items[x.id])x.desc=source.items.find(s=>s.id===x.id)?.desc;
  }
}
