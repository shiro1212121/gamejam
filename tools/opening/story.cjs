const {tools, step, smooth, ink} = require('./ink.cjs')
const dream = require('./dream.cjs')
const wake = require('./wake.cjs')
const launch = require('./launch.cjs')

// 6.53 秒从圆球切到她的梦醒视角，由上下眼睑遮切。
function paint(ctx,images,t) {
  ctx.lineJoin='round'
  const g=tools(ctx,images,t)
  if(t<6.54) dream(g)
  else if(t<10.25) wake(g)
  else launch(g)
  if(t>6.32 && t<6.94) {
    const p=t<6.54?smooth(step(t,6.32,6.53)):1-smooth(step(t,6.60,6.94))
    for(const s of [-1,1]) g.oval(640,360+s*(380+750*(1-p)),1290,405+55*p,ink)
  }
}
module.exports={paint}
