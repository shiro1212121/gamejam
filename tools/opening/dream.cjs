const { step,out,smooth,pop,rand,ink,paper,gold,red } = require('./ink.cjs')
const { PI,sin,cos } = Math

// 剑阵绕主角转动，剑尖和薄光弧分层，不改动纸偶的轮廓。
function halo(g,x,y,r) {
  const {at,c,t,oval,poly,spark}=g
  at(x,y,0,r/260,()=>{
    oval(0,0,235,235,'#08688177','#fff4af',4)
    oval(0,0,227,227,null,'#ffde75',2)
    oval(0,0,187,187,null,'#fff0ab',2)
    for(let i=0;i<64;i++) {
      at(0,0,PI*i/32+t*.25,1,()=>{
        c.fillStyle=paper
        c.fillRect(-1.5,197,3,i%4?9:22)
      })
    }
    for(let i=0;i<12;i++) {
      const a=PI*i/6+t*.35
      const d=250+10*sin(3*t+i)+110*(1-out(step(t,0,.9)))
      at(-sin(a)*d,cos(a)*d,a,1,()=>{
        poly([-4,-67,4,-67,4,-37,10,-32,9,41,0,72,-9,41,-10,-32,-4,-37],
          '#b9fff4','#fff7d7',3)
        poly([0,-30,8,-28,7,40,0,65],'#67cac5')
        poly([-21,-42,-11,-36,0,-41,11,-36,21,-42,16,-27,0,-30,-16,-27],gold,'#fffbe3',2)
        spark(0,72,7+4*sin(i+t*5))
      })
    }
  })
}

function entrance(g) {
  const {t,at,fade,sprite,wide,glow,text,petals,spark}=g
  const glide=out(step(t,0,1.87))
  const push=step(t,1.43,1.65)**3
  const x=499-41*glide-42*push, y=408-60*glide+8*sin(t*4)+86*push
  const h=314+197*glide+400*push
  wide('horizon',640+14*glide+40*push,360+12*glide,1.04+.055*glide+.27*push)
  glow(x,y,390,'#fff2ac')
  halo(g,x,y,h*.535)
  sprite('still',x,y,h)
  for(let i=0;i<70;i++) {
    const px=1300*rand(i+14), py=740*(1-((t*.23+rand(i))%1))
    spark(px,py,2+6*rand(i+32),t*.3)
  }
  petals(t+push*.65,38,1.65)
  // 先起「吾乃」两字，后四字加大，整句在推镜前留出阅读时间。
  const line='吾乃绝世剑仙'
  fade(1-push,()=>{
    for(let i=0;i<line.length;i++){
      const p=step(t,.04+i*.075,.31+i*.075)
      const size=i<2?96:118
      const y=i<2?103+i*83:284+(i-2)*103
      at(1035-13*i,y,-.09,pop(p),()=>{
        text(line[i],4,6,size,'#bd6d35',paper,12,'STXingkai')
        text(line[i],0,0,size,ink,ink,3,'STXingkai')
      })
    }
  })
  fade(1-out(step(t,0,.37)),()=>glow(850,219,450,'#fff5d5ca'))
}

function closeup(g) {
  const {t,at,fade,wide,fill,rays,spark,glow,petals,text}=g
  const p=step(t,1.64,2.68), q=out(step(t,1.64,1.91))
  const z=1.38-.34*q+.09*p
  const x=640-314*(z-1),y=360-40*(z-1)
  wide('focus',x,y,z)
  fade(.47,()=>rays(839,358,520,1550,107,paper,Math.floor(t*10),7))
  const f=smooth(step(t,1.71,2.55))
  const bx=x+z*(139-f*851)
  const by=y+z*(247-143*f)
  glow(bx,by,113,'#fff378ce')
  spark(bx,by,52+18*sin(f*PI),.15,'#ffffff')
  at(bx,by,.15,1,()=>{g.c.scale(3,.18);spark(0,0,80)})
  for(let i=0;i<2;i++) {
    at(168+i*112,225+i*117,-.19,pop(step(t,1.79+i*.14,1.98+i*.14)),()=>{
      text('一剑'[i],4,7,167,red,ink,13,'STXingkai')
      text('一剑'[i],0,0,167,paper,paper,3,'STXingkai')
    })
  }
  petals(t,24,4)
  fade(1-q,()=>fill(paper))
}

function strike(g) {
  const {t,at,fade,wide,fill,rays,sprite,poly,glow,text,spark}=g
  const swing=step(t,2.9,3.16)
  const a=out(step(t,2.66,2.94))
  const x=298+72*a+378*swing, y=459-24*a-194*swing
  wide('horizon',699,427,1.44)
  fill('#09254bb8')
  rays(x,y,354,1680,157,'#66dddacf',Math.floor(24*t),10)
  rays(x,y,510,1680,64,paper,Math.floor(24*t),12)
  glow(x,y,490,'#8dfff0')
  if(t<2.94) {
    sprite('draw',x,y,.86*(701-a*147),-.15+a*.2)
    spark(x-206,y+187,56,.3)
  } else {
    for(let i=3;i>0;i--) fade(.12*(4-i),()=>sprite('cut',x-87*i,y+47*i,522,.46-swing*.57))
    sprite('cut',x,y,534,.46-swing*.57)
    // 刃口的白芯先走，外侧青光和金线延迟两帧。
    at(x+39,y-38,-2.78*swing+1.14,1,()=>{
      for(const [radius,thick,color] of [[462,87,'#72fff5a8'],[433,36,'#fffbea'],[358,9,'#ffda69']]){
        const p=[]
        for(let i=0;i<=96;i++){
          const a=i/96*2*PI, b=1.86*cos(a)+.34
          const r=radius+thick*sin(a)
          p.push(r*cos(b),r*sin(b))
        }
        poly(p,color)
      }
    })
  }
  at(1005,367,-.21,pop(step(t,2.66,2.83)),()=>{
    text('开',-73,-117,207,paper,ink,16,'STXingkai')
    text('天',30,70,220,gold,ink,16,'STXingkai')
  })
  if(t>=3.10) {
    fill('#17243b')
    poly([-10,720,806,196,1310,-15,875,228],'#fff7bc')
    spark(874,207,115,.34)
  }
}

// 天地沿刀口各自移开。两边的碎片按各自速度抛出，露出星河。
function cleave(g) {
  const {t,c,at,fade,fill,glow,wide,poly,rays,sprite,petals,spark,oval}=g
  const age=t-3.16
  const p=out(step(age,0,1.73))
  const dim=step(t,4.97,5.45)
  const j=19*Math.exp(-age*4)
  const y=371+sin(age*83)*j
  const gap=8+104*p+age*6
  fill('#113958')
  glow(768,310,450,'#66cabb')
  for(let i=0;i<173;i++) {
    const x=rand(i+22)*1290
    const size=1+3*rand(i+11)
    spark(x,y-(x-640)*.55+261*(rand(i+8)-.5)+age*size*4,size*(1+.6*sin(i+t*5)))
  }
  for (let side of [-1,1]) {
    // 切面上的起伏来自山峦和断岩。天空向上，地面向下。
    let edge=[]
    const slope=-.55+.043*side*p
    for(let i=-2;i<=82;i++) {
      const x=i*16
      const h=rand(i+44)**4*28*p
      edge.push(x,y+slope*(x-640)+side*(gap-h))
    }
    c.save()
    poly([...edge,1400,360+side*1500,-90,360+side*1500],ink)
    c.clip()
    wide('horizon',640+side*32*p+j*cos(age*52),y+side*gap,1.17-.09*p)
    fill('#02294528')
    c.restore()
    c.beginPath()
    c.moveTo(edge[0],edge[1])
    for(let i=2;i<edge.length;i+=2)c.lineTo(edge[i],edge[i+1])
    c.save()
    c.shadowColor='#ffad31'
    c.shadowBlur=25
    c.strokeStyle=gold
    c.lineWidth=11
    c.stroke()
    c.strokeStyle='#fffbd1'
    c.lineWidth=5
    c.stroke()
    c.restore()
    for(let i=0;i<65;i++){
      const x=rand(i+22)*1440-81+side*p*64
      const vy=(rand(i+65)-.45)*171
      const dy=vy*age+32*age**2
      const py=y+slope*(x-640)+side*(gap-dy)
      at(x,py,i+side*age*3,(2+rand(i+2)**3*18)*p,()=>{
        poly([0,-1,.82,-.6,.6,.66,-.5,.96,-1,-.26],i%4===0?'#215170':'#ffd567')
        poly([0,-1,.82,-.6,.6,.66],paper)
      })
    }
  }
  fade(1-step(age,0,1),()=>rays(721,353,329,1400,113,'#fff4c9',Math.floor(age*12)))
  const pos=out(step(age,0,1.56))
  const x=483-pos*182
  const h=540-pos*162
  const py=357+84*pos+8*sin(t*4)
  if (t<5.37) {
    sprite(t<3.43?'cut':'finish',x,py,h,-.14+pos*.09)
  } else {
    const hit=out(step(t,5.37,5.7))
    sprite('flinch',x-70*hit,py+29*hit,407,-.18*hit)
  }
  petals(t+1.6*pos,29,1.9)
  fade(1-out(step(age,0,.54)),()=>fill('#fff9dc'))
  fade(.23*dim,()=>fill('#471431'))
  if (t>=5.18) {
    const p=pop(step(t,5.18,5.55))
    const l=step(t,5.95,6.52)**3
    const x=832-192*l+sin(t*49)*3, y=301-30*sin(t*7)+57*l
    const r=181*p+14*sin(t*20)*p+802*l
    glow(x,y,r*1.66,'#ffc844')
    fade(.75*p,()=>rays(x,y,881,1580,104,'#fff7b9',Math.floor(t*13)))
    at(x,y,-.055+.06*sin(t*18),r/200,()=>{
      burstRing(g)
      // 圆球与婶婶共用同一对眉眼、嘴和脸颊。
      oval(0,0,200,200,'#ff9553',ink,10)
      c.save()
      oval(0,0,194,194)
      c.clip()
      c.drawImage(g.images.aunt,205,395,400,400,-200,-200,400,400)
      fill('#ff461040')
      c.restore()
      oval(-110,-120,22,14,'#fff6c0')
      oval(-68,-150,10,8,paper)
    })
    at(399,224,.19,pop(step(t,5.4,5.59))*(1-l),()=>{
      g.text('?!',0,0,99,red,paper,12)
    })
  }
}

function burstRing({t,at,poly}) {
  for(let i=0;i<28;i++) {
    at(0,0,PI*i/14,1,()=>{
      const p=219+rand(i)*22+14*sin(i+t*27)
      poly([-24,-190,-8,-p,17,-185],'#ff7136')
      poly([-20,-195,5,-p+6,22,-193],gold)
    })
  }
}

module.exports = g => {
  if(g.t<1.64) entrance(g)
  else if(g.t<2.66) closeup(g)
  else if(g.t<3.16) strike(g)
  else cleave(g)
}
