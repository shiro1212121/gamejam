const {step,out,smooth,pop,rand,ink,paper,gold,red}=require('./ink.cjs')
const {PI,sin,cos}=Math

function porch(g,z,x,y) {
  // 以门槛为镜头中心，拉远时角色脚底和台阶一起移动。
  const {wide,oval}=g
  wide('home',x+(640-306)*z,y+(360-520)*z,z)
  oval(x,y-2,89*z,13*z,'#51234b63')
}

function windup(g) {
  const {t,at,sprite,glow,oval,rays,poly,spark,text}=g
  const p=out(step(t,10.25,10.67))
  const q=step(t,10.7,10.96)**2
  const y=640
  porch(g,2.17+.18*p,449,y)
  g.fill('#ee775112')
  oval(766,y-5,142,24,'#6936564f')
  sprite('yawn',785-36*p,y-239,488,-.08)
  sprite('brace',435-49*p+71*q,y-287-15*p,581+31*p,-.07*p+q*.21)
  rays(570,385,530,1440,112,'#441736bd',Math.floor(t*18),11)
  glow(534,419,144,'#ffaf44')
  spark(534,420,55*p,-.21)
  // 右上破格特写加强出脚前的停顿。
  const v=out(step(t,10.28,10.52))
  at(690*(1-v),0,0,1,()=>{
    const crop=[714,-16,1340,-16,1340,223,596,142]
    poly([698,-16,1340,-16,1340,241,568,156],paper)
    g.panel(crop,()=>{
      g.fill('#ee5541')
      sprite('brace',967,286,1060,.10)
      rays(961,98,241,703,75,'#571335aa',0,9)
    })
  })
  at(1042,341,.19,pop(step(t,10.38,10.54)),()=>{
    text('？',0,0,113,ink,paper,13)
  })
}

function hit(g) {
  const {t,at,fill,burst,glow,poly,rays,sprite,text,fade,spark}=g
  const p=out(step(t,10.92,11.29))
  const j=1-p
  fill('#fc6344')
  glow(685,350,700,'#ffff89')
  burst(697,338,511,301,36,.81,'#ffb332')
  rays(690,336,378,1470,145,ink,15,18)
  rays(686,338,236,1383,112,paper,0,10)
  burst(697,340,133,148,17,1.25,'#fff9bb',ink,8)
  burst(697,340,109,86,21,1.13,'white')
  const x=461+20*sin(t*101)*j
  sprite('kick',x,355,635,-.037)
  sprite('flying',877+144*p*p,274-61*p,322,-.31)
  spark(701,344,91*j+42,.32)
  for(let i=0;i<28;i++) {
    const a=i*PI/14, r=119+rand(i)*260*p
    at(691+cos(a)*r,330+sin(a)*r,a,1,()=>poly([-21,0,19,-8,9,6],paper))
  }
  at(923+24*j,524+15*cos(90*t)*j,-.24,.88+j*.21,()=>{
    text('嘭！',62,11,237,ink,ink,31,'STXingkai')
    text('嘭！',62,3,237,paper,paper,18,'STXingkai')
    text('嘭！',62,1,237,red,ink,6,'STXingkai')
  })
  if(t<10.96) fade(.48,()=>fill(paper))
}

function bottle(g,x,y,p) {
  const {c,at,poly,oval,text,spark,t}=g
  at(x,y,.24+.47*(1-p)+.065*sin(t*8),p,()=>{
    // 酒坛式陶壶、红布封口和纸签均按桃源图标的线条绘制。
    c.beginPath()
    c.moveTo(-34,-92)
    c.lineTo(-34,-60)
    c.bezierCurveTo(-109,-31,-93,76,-65,110)
    c.quadraticCurveTo(0,129,65,110)
    c.bezierCurveTo(93,76,109,-31,34,-60)
    c.lineTo(34,-92)
    c.closePath()
    c.lineWidth=24
    c.strokeStyle='white'
    c.stroke()
    g.finish('#5d3231',ink,8)
    oval(0,53,71,59,'#452939')
    poly([-42,-127,40,-127,55,-77,24,-86,11,-71,-15,-78,-48,-69],red,'white',21)
    g.finish(red,ink,8)
    poly([-48,-112,44,-112,44,-96,-48,-96],gold,ink,6)
    oval(-56,-2,9,17,'#df9750')
    poly([-37,-33,37,-33,37,96,-37,96],'#ffde76',ink,6)
    poly([-31,-27,31,-27,31,90,-31,90],paper,red,3)
    text('酱',0,5,53,ink)
    text('油',0,58,53,ink)
    spark(60,-99,24+8*sin(16*t),.2)
  })
}

function message(g) {
  const {t,at,poly,burst,text}=g
  at(327,167,-.09,pop(step(t,12.43,12.7)),()=>{
    poly([2,86,-17,183,69,74],paper,ink,7)
    burst(0,0,239,117,21,.23,paper,ink,6)
    text('快去买',-5,-46,67,ink)
    text('酱油！',29,42,100,red,ink,4)
  })
}

function fly(g) {
  const {t,at,poly,fill,panel,oval,sprite,fade,spark,rays,text,glow,petals}=g
  const u=step(t,11.28,13.29)
  const zoom=out(step(t,11.28,12.16))
  const z=2.34-1.31*zoom
  const q=step(t,12.62,13.31)
  const x=421-142*zoom,y=642-101*zoom
  porch(g,z,x,y)
  if (t<11.58) sprite('kick',x+24*z,y-128*z,264*z,-.025)
  else sprite('shout',x,y-127*z,265*z+.8*sin(34*t))
  const trajectory=f=>[x+z*(258+642*f),y-z*(181+502*f-567*f*f)]
  // 分段抛物线和透视拉镜共同决定飞出的速度，云团留在身后慢慢散开。
  for(let i=0;i<26;i++){
    const age=u-i/30
    if(age<=0||age>.64)continue
    const [a,b]=trajectory(i/30)
    const r=z*(18+37*age+rand(i)*17)
    fade(.74*(1-age/.64),()=>{
      oval(a-20*z,b+25*z+rand(i+12)*34*z,r,r*.73,'#fff5db','#daa077',2)
    })
  }
  const [fx,fy]=trajectory(u)
  const h=z*(142+100*u+137*q*q)
  if(t<12.97) {
    fade(.5*(1-q),()=>rays(fx,fy,802,1740,86,'#fff8d1',Math.floor(t*12),11))
    sprite('flying',fx,fy,h,-.34+.61*u+.086*sin(12*t))
    at(fx-11,fy-h*.70-.04*h*sin(17*t),.1,pop(step(t,11.62,11.8))*(1-q),()=>{
      text('啊——',0,0,59,ink,paper,8,'STXingkai')
    })
  }
  petals(t+zoom,35,2.9)
  // 最后一格从右侧楔入，人物、酱油壶和对白越过墨线。
  const arrive=out(step(t,12.97,13.22))
  if(arrive){
    at((1-arrive)*950,0,0,1,()=>{
      poly([704,-9,1310,-9,1310,760,443,760],paper)
      panel([721,-10,1310,-10,1310,750,463,750],()=>{
        fill('#1bafa8')
        glow(994,377,578,'#c3fff0')
        rays(945,337,342,920,101,'#fff8dbdc',Math.floor(t*7),14)
        rays(945,337,468,923,73,'#1385a9ab',0,13)
      })
    })
  }
  if(t>=12.97) {
    const land=pop(step(t,12.96,13.39))
    const b=sin((t-13.35)*6)
    sprite('dizzy',1030-140*land,340+43*land+11*b,269+154*land,-.11+.028*b)
    // 晕乎乎的星星。
    for(let i=0;i<4;i++){
      const a=i*1.57+4*t
      at(964+166*cos(a),135+36*sin(a),.22*sin(3*t+i),land,()=>{
        const p=[]
        for(let k=0;k<10;k++){
          const r=k%2?11:25
          p.push(r*sin(k*PI/5),-r*cos(k*PI/5))
        }
        poly(p,gold,ink,4)
      })
    }
  }
  message(g)
  const jar=pop(step(t,13.40,13.83))
  if(jar){
    const jx=285+320*jar,jy=451-113*sin(PI*jar)
    bottle(g,jx,jy,jar*1.06)
    const p=step(t,14.35,14.81)
    spark(jx-68,jy-105,65*sin(p*PI),.22)
  }
}

module.exports=g=>{
  const {t,at,panel,fill,fade}=g
  fill(paper)
  const p=step(t,10.92,11.30)
  const m=t<10.92?1:1-smooth(step(p,.13,.93))
  const top=24*m
  const j=t<10.92?0:21*(1-p)*sin(t*108)
  at(j,0,0,1,()=>{
    panel([top-6,top*2-6,1286-top,top-6,1286-top,726-2*top,top-6,726-top],()=>{
      if(t<10.92) windup(g)
      else if(t<11.28) hit(g)
      else fly(g)
    })
  })
  fade(smooth(step(t,14.81,15)),()=>fill('#fff7df'))
}
