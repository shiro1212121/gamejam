const {step,out,smooth,pop,ink,paper,red,gold} = require('./ink.cjs')
const {cos,sin}=Math

function bed(g) {
  const {t,fade,oval,sprite,panel,spark,text}=g
  const p=smooth(step(t,7.03,7.55))
  panel([-8+32*p,-8+32*p,1288-p*600,-8+32*p,1288-679*p,728-416*p,-8+32*p,728-352*p],()=>{
    const h=764-375*p+7*sin(t*8)
    const x=573-257*p, y=352-159*p
    sprite('asleep',x,y,h)
    // 鼻涕泡随呼吸变大，在第二格出现时破掉。
    const u=step(t,6.64,7.42)
    const bx=x+.236*h,by=y+.213*h
    if(t<7.42){
      const r=(.04+u*.046)*h
      oval(bx,by,r,r,'#d5f4faab','#86b5c3',2)
      oval(bx+r*.33,by-r*.53,r*.2,r*.13,'#ffffff')
    } else {
      const f=step(t,7.42,7.64)
      fade(1-f,()=>spark(bx,by,82*f,.13))
    }
    for(let i=0;i<3;i++){
      const d=(i+.5+u*.53)/3.6
      text('Z',x-h*(.36+.25*d),y+h*(.1-.45*d),h*(.07+.056*d),ink,paper,5)
    }
  })
}

function reaction(g) {
  const {t,at,poly,sprite,oval,panel,rays,text}=g
  const q=out(step(t,7.39,7.69))
  if(!q)return
  const j=out(step(t,8.84,9.06))
  at(-682*(1-q),55*(1-q),0,1,()=>{
    panel([24,402,602,337,518,696,24,696],()=>{
      const h=378+40*step(t,7.64,8.85)+83*j
      sprite('wake',203+19*q-10*j,523-j*3,h)
      if(j)rays(355,545,281,716,50,'#862039ae',0,5)
      if(t>7.81 && t<9.05){
        at(133,486,-.1,pop(step(t,7.81,8.02)),()=>{
          oval(0,0,88,53,'white',ink,5)
          oval(84,55,11,10,'white',ink,4)
          oval(112,71,5,5,'white',ink,3)
          text('唔……',3,-1,42,ink)
        })
      }
    })
    if(t>=9.05){
      at(159,435,-.14,pop(step(t,9.05,9.29)),()=>{
        poly([46,35,116,115,85,29],'white',ink,5)
        oval(0,0,127,69,'white',ink,5)
        text('婶婶?!',5,-2,57,ink)
      })
      at(453,430,0,pop(step(t,9.02,9.15)),()=>{
        for(let i=0;i<3;i++){
          at(0,0,.15+i*.54,1,()=>poly([-6,-29,-17,-82,12,-87,6,-29],gold,ink,4))
        }
      })
    }
  })
}

function reveal(g){
  const {t,at,fill,panel,oval,fade,rays,burst,sprite,glow,text}=g
  if(t<=7.72) return
  const j=1-out(step(t,8.84,9.2))
  const pull=out(step(t,8.22,8.76))
  const p=out(step(t,7.72,8.08))
  const open=smooth(step(t,7.82,8.05))*.41-.41*smooth(step(t,8.05,8.19))+smooth(step(t,8.18,8.56))
  const yell=step(t,8.82,9)
  at(803*(1-p),0,0,1,()=>{
    panel([712,24,1256,24,1256,696,545,696],()=>{
      fill('#fb7543')
      glow(950,418,563,'#fff788')
      rays(947,438,248,950,86,'#c02132b8',Math.floor(t*14),18)
      rays(947,438,236,1048,53,'#ffd370b8',0,23)
      const shake=t<8.84?0:(24*j+3)
      const h=1600-822*pull+90*yell
      sprite('head',924+shake*cos(t*91),383-88*(1-pull)+shake*sin(t*104)+41*yell,h,.05-.089*pull)
      fade(.63*(1-pull),()=>fill('#ffe1ac'))
      // 视野先睁开一条缝，眨一次眼才完全看清。
      if(open<1) for(const sign of [-1,1]){
        oval(928,389+sign*(384+516*open),1090,412,ink)
      }
    })
  })
  if(t>=8.82) {
    at(905,154+8*j*cos(t*67),-.075,pop(yell),()=>{
      burst(4,7,258,99,25,.26,ink,ink,8)
      burst(0,0,258,99,25,.26,'#fffef3',ink,6)
      text('起床啦！',24,3,112,ink,ink,6)
      text('起床啦！',22,-2,112,red,'#fff9e5',3)
    })
  }
}

module.exports = g => {
  g.fill(paper)
  bed(g)
  reaction(g)
  reveal(g)
}
