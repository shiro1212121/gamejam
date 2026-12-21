// 离线输出。游戏只需读取合成的 MP4，不依赖制片工具或原画。
const { createCanvas, loadImage } = require('@napi-rs/canvas')
const { spawn, execFileSync } = require('node:child_process')
const { writeFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { once } = require('node:events')
const { paint } = require('./story.cjs')
const root = join(__dirname, '../..')
const art = join(root, '美术资源/开场动画/原画')
const dist = join(root, 'dist')
const output = join(root, 'public/art/opening')
const master = join(art,'../一剑开天.mp4')
const ffmpeg = process.env.FFMPEG || 'ffmpeg'
const assets = { sword: join(root,'public/art/character/taoyuan-weapons/sword-actions.png') }
for (const name of ['horizon','focus','slash','sleep','aunt','ready','flight','home']) {
  assets[name] = join(art, name+'.png')
}

async function render() {
  mkdirSync(dist, { recursive:true })
  const images = {}
  await Promise.all(Object.keys(assets).map(async id => images[id] = await loadImage(assets[id])))
  const times = process.argv.slice(2).map(Number)
  const frame = createCanvas(1920,1080)
  const ctx = frame.getContext('2d')
  function draw(t) {
    ctx.save()
    ctx.scale(1.5,1.5)
    ctx.imageSmoothingQuality = 'high'
    paint(ctx, images, t)
    ctx.restore()
  }
  // 传入时间点时只输出检查图，不覆盖视频。
  if (times.length) {
    const cols = Math.min(3,times.length)
    const sheet = createCanvas(cols*512,Math.ceil(times.length/cols)*288)
    for (const [i,t] of times.entries()) {
      draw(t)
      sheet.getContext('2d').drawImage(frame, i%cols*512, Math.floor(i/cols)*288,512,288)
    }
    const result = times.length===1 ? frame : sheet
    writeFileSync(join(dist,'opening-preview.jpg'),result.toBuffer('image/jpeg',96))
    return
  }
  mkdirSync(output, { recursive:true })
  const ff = spawn(ffmpeg, [
    '-hide_banner','-loglevel','error','-y',
    '-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080','-framerate','30','-i','pipe:0',
    '-i',join(dist,'intro-audio.wav'),
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
    '-c:v','libx264','-crf','16','-preset','fast','-threads','6','-g','60',
    '-c:a','aac','-b:a','192k','-movflags','+faststart',master
  ], {stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(ff,'close')
  for (let i=0; i<450; i++) {
    draw(i/30)
    if (!ff.stdin.write(frame.data())) await once(ff.stdin,'drain')
    if (i%90===0) console.log(i/30+'s')
  }
  ff.stdin.end()
  if ((await done)[0]!==0) throw new Error('FFmpeg 编码未完成')
  execFileSync(ffmpeg, [
    '-v','error','-y','-i',master,'-vf','scale=1280:720:flags=lanczos',
    '-c:v','libx264','-crf','20','-preset','medium','-threads','6','-g','60',
    '-c:a','copy','-movflags','+faststart',join(output,'intro.mp4')
  ], {windowsHide:true})
  const frames=[35,70,91,127,172,213,249,291,319,333,380,427]
  const select=frames.map(i=>'eq(n,'+i+')').join('+')
  execFileSync(ffmpeg, [
    '-v','error','-y','-i',master,'-vf',
    "select='"+select+"',scale=640:360:flags=lanczos,tile=3x4:padding=6:margin=6:color=0xfff7df",
    '-frames:v','1','-q:v','2',join(art,'../分镜预览.jpg')
  ], {windowsHide:true})
}
render().catch(err=>{ console.error(err); process.exitCode=1 })
