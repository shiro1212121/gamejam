// 坐标按 1280 × 720 排版。所有随机扰动都由帧时刻和图元编号决定，能直接跳帧出图。
const { PI, cos, sin } = Math
const ink = '#201d35', paper = '#fffbeb', gold = '#ffc74f', red = '#e8442d'
const unit = x => Math.min(1,Math.max(0,x))
const step = (t,a,b) => unit((t-a)/(b-a))
const out = t => 1-(1-t)**3
const smooth = t => t*t*(3-2*t)
const pop = t => 1+(t-1)**2*(2.9*t-1)
const rand = n => Math.abs(sin(n*87.44+3)*5343.76)%1
// 图集中各姿势的源矩形 (x, y, width, height)。
const poses = {
  still:['slash',72,0,455,628], draw:['slash',612,39,550,567],
  cut:['slash',0,637,629,606], finish:['slash',631,635,623,619],
  flinch:['sword',533,1045,420,478],
  asleep:['sleep',4,4,1246,618], wake:['sleep',4,632,1246,618],
  head:['aunt',30,47,698,951], kick:['aunt',729,105,805,896],
  brace:['ready',0,92,543,884], shout:['ready',549,89,484,887], yawn:['ready',1043,90,483,886],
  flying:['flight',132,0,1000,600], dizzy:['flight',35,602,1180,652]
}

function tools(c,images,t) {
  function at(x,y,angle,scale,fn) {
    if (scale<=0) return
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    c.scale(scale,scale)
    fn()
    c.restore()
  }
  function fade(a,fn) {
    if (a<=0) return
    c.save()
    c.globalAlpha *= unit(a)
    fn()
    c.restore()
  }
  function fill(color) {
    c.fillStyle=color
    c.fillRect(-1280,-720,3840,2160)
  }
  function finish(color,stroke,w) {
    if(color) { c.fillStyle=color; c.fill() }
    if(stroke) { c.lineWidth=w; c.strokeStyle=stroke; c.stroke() }
  }
  function path(points) {
    c.beginPath()
    c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1])
    c.closePath()
  }
  function poly(p,...style) {
    path(p)
    finish(...style)
  }
  function oval(x,y,rx,ry,...style) {
    c.beginPath()
    c.ellipse(x,y,rx,ry,0,0,PI*2)
    finish(...style)
  }
  function glow(x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,color.slice(0,7)+'00')
    oval(x,y,r,r,g)
  }
  function sprite(pose,x,y,h,rot=0) {
    const [src,l,u,w,b]=poses[pose]
    at(x,y,rot,h/b,()=>c.drawImage(images[src],l,u,w,b,-w/2,-b/2,w,b))
  }
  function wide(name,x=640,y=360,z=1) {
    c.drawImage(images[name],x-640*z,y-360*z,1280*z,720*z)
  }
  function text(s,x,y,size,fg,edge,weight=4,font='Microsoft YaHei') {
    c.font=(font==='Microsoft YaHei'?'bold ':'')+size+'px "'+font+'"'
    c.textAlign='center'
    c.textBaseline='middle'
    if(edge) { c.lineWidth=weight; c.strokeStyle=edge; c.strokeText(s,x,y) }
    c.fillStyle=fg
    c.fillText(s,x,y)
  }
  function spark(x,y,r,a=0,color='#fffddd') {
    at(x,y,a,r,()=>{
      poly([-1,0,-.14,-.13,0,-1.3,.14,-.13,1,0,.14,.13,0,1.3,-.14,.13],color)
    })
  }
  function petals(time,count,wind=1) {
    for(let i=1;i<=count;i++) {
      const s=.28+1.3*rand(i+52)
      const x=((rand(i+88)*1540-time*112*wind*s)%1540+1540)%1540-105
      const y=((rand(i+22)*964+time*60*s+36*sin(time*2+i))%964)-116
      at(x,y,i-.9*time*s,s,()=>{
        c.scale(.22+.78*Math.abs(cos(3*time+i)),1)
        c.beginPath()
        c.moveTo(-7,-10)
        c.bezierCurveTo(-9,4,-5,13,5,12)
        c.quadraticCurveTo(8,12,5,8)
        c.bezierCurveTo(15,11,8,-1,-7,-10)
        finish(i%2?'#ffbad0':'#ff8eaf','#f57c96',.8)
      })
    }
  }
  function rays(x,y,inner,outer,n,color,phase=0,width=8) {
    for(let i=0;i<n;i++) {
      const a=(i+rand(i)*.9)*PI*2/n
      const r=inner*(.72+.55*rand(i+34+phase))
      const w=width*(.16+rand(i+7)) / outer
      poly([x+r*cos(a),y+r*sin(a),x+outer*cos(a-w),y+outer*sin(a-w),
        x+outer*cos(a+w),y+outer*sin(a+w)],color)
    }
  }
  function burst(x,y,rx,ry,n,depth,...style) {
    const points=[]
    for(let i=0;i<n*2;i++) {
      const a=i*PI/n
      const r=i%2?1:1+depth*(.45+rand(i))
      points.push(x+rx*r*cos(a),y+ry*r*sin(a))
    }
    poly(points,...style)
  }
  function panel(points,fn) {
    c.save()
    path(points)
    c.clip()
    fn()
    c.restore()
    poly(points,null,ink,7)
  }
  return {c,images,t,at,fade,fill,finish,poly,oval,glow,sprite,wide,text,spark,petals,rays,burst,panel}
}
module.exports = {tools,step,out,smooth,pop,rand,ink,paper,gold,red}
