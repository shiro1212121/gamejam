/**
 * 单次演出只展示已确定的骰面或结算结果。自然结束、跳过、超时走同一个收尾。
 * 每次更换界面都取消上一场动画，避免它盖住新窗口。
 */
export class Playback {
  private id=0;
  private timeout=0;
  private finish:(()=>void)|null=null;
  get playing(){return this.finish!==null;}
  run(duration:number, paint:(time:number)=>void, done:()=>void) {
    this.cancel();
    const start=performance.now();
    const finish=()=>{
      if(this.finish!==finish)return;
      this.cancel();
      done();
    };
    this.finish=finish;
    const draw=(now:number)=>{
      if(this.finish!==finish)return;
      const t=Math.max(0,now-start);
      if(t>=duration){finish();return;}
      paint(t);
      this.id=requestAnimationFrame(draw);
    };
    draw(start);
    this.timeout=window.setTimeout(finish,duration+140);
  }
  skip(){this.finish?.();}
  cancel(){
    this.finish=null;
    if(this.id)window.cancelAnimationFrame(this.id);
    if(this.timeout)window.clearTimeout(this.timeout);
    this.id=this.timeout=0;
  }
}
