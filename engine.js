/* EV 배기음 — 엔진 소리 합성기. 페이지와 AudioWorklet이 같은 파일을 씁니다. */
class EngineDSP{
  constructor(sr){this.sr=sr;this.seed=22222;this.rpm=800;this.tr=800;this.th=0;this.tt=0;this.vol=.7;this.pops=1;this.cut=0;
    this.e=0;this.pop=0;this.bov=0;this.boost=0;this.wp=0;this.nl=0;this.lp1=0;this.lpd=0;this.lp2=0;this.lp3=0;this.hx=0;this.hy=0;this.p=null}
  rnd(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
  bp(f,q){const w=2*Math.PI*f/this.sr,a=Math.sin(w)/(2*q),a0=1+a;return{b0:a/a0,b2:-a/a0,a1:-2*Math.cos(w)/a0,a2:(1-a)/a0,x1:0,x2:0,y1:0,y2:0}}
  run(s,x){const y=s.b0*x+s.b2*s.x2-s.a1*s.y1-s.a2*s.y2;s.x2=s.x1;s.x1=x;s.y2=s.y1;s.y1=y;return y}
  profile(p){this.p=p;this.r1=this.bp(p.f1,p.q1);this.r2=this.bp(p.f2,p.q2);this.rh=this.bp(2600,.9);this.rp=this.bp(1100,1.1);this.rb=this.bp(3800,1.4);this.rr=this.bp(p.f2*3.2,1.3);
    this.fa=p.ang.map((a,i)=>({a:a+p.off[i],m:p.amp[i]})).sort((x,y)=>x.a-y.a);this.ni=0;this.ph=this.fa[0].a}
  set(m){const ok=x=>typeof x==='number'&&isFinite(x);if(m.p)this.profile(m.p);
    if(ok(m.th)){if(this.p&&this.p.turbo&&m.th<.1&&this.tt>.45&&this.boost>.3)this.bov=Math.max(this.bov,.6*this.boost);this.tt=m.th}
    if(ok(m.rpm))this.tr=Math.max(300,Math.min(12000,m.rpm));if(ok(m.vol))this.vol=m.vol;if(m.pops!=null)this.pops=m.pops;if(m.cut!=null)this.cut=m.cut}
  fire(m){const p=this.p,r=this.rnd();
    if(this.cut){if(r<.7){if(this.pops&&this.rnd()<.3)this.pop=Math.max(this.pop,.6+this.rnd()*.6);return}}
    if(this.rpm>p.red*.985&&r<.6)return;
    if(this.th<.03&&this.rpm>2400){if(r<.18){if(this.pops&&this.rnd()<.12+.25*Math.min(1,(this.rpm-2400)/4000))this.pop=Math.max(this.pop,.45+this.rnd()*.9);return}}
    this.e+=(.3+.7*this.th)*m*(.93+this.rnd()*.14)}
  render(out){const n=out.length,sr=this.sr,p=this.p;if(!p){out.fill(0);return}
    const kr=1-Math.exp(-1/(sr*.035)),kt=1-Math.exp(-1/(sr*.02));
    const fp=Math.max(5,this.rpm/60*p.cyl/2),tau=Math.min(.011,Math.max(.0016,.32/fp)),dec=Math.exp(-1/(sr*tau));
    const fc=Math.min(9500,(450+3300*this.th+this.rpm*.35)*p.bright),a=1-Math.exp(-2*Math.PI*fc/sr);
    const pd=Math.exp(-1/(sr*.011)),bd=Math.exp(-1/(sr*.22)),kl=.12,kd=1-Math.exp(-2*Math.PI*35/sr),hp=Math.exp(-2*Math.PI*28/sr);
    const drive=1.2+3.2*this.th,nd=Math.tanh(drive),load=.55+.45*Math.min(1,this.rpm/p.red*1.3);
    if(p.turbo){const bt=this.th*Math.min(1,this.rpm/(p.red*.55));this.boost+=(bt-this.boost)*(1-Math.exp(-n/sr/(bt>this.boost?.7:.25)))}
    for(let i=0;i<n;i++){
      this.rpm+=(this.tr-this.rpm)*kr;this.th+=(this.tt-this.th)*kt;
      this.ph+=this.rpm/60*360/sr;
      while(this.ph>=this.fa[this.ni].a){this.fire(this.fa[this.ni].m);if(++this.ni>=this.fa.length){this.ni=0;this.ph-=720}}
      const w=this.rnd()*2-1;this.nl+=(w-this.nl)*.35;
      const ex=this.e*(1+.5*this.nl);this.e*=dec;
      const pp=this.pop*w;this.pop*=pd;
      this.lp1+=(ex-this.lp1)*kl;this.lpd+=(this.lp1-this.lpd)*kd;
      let s=(this.lp1-this.lpd)*p.g0+this.run(this.r1,ex+pp*.4)*p.g1*6+this.run(this.r2,ex)*p.g2*4;
      s+=this.run(this.rp,pp)*2.2+this.run(this.rr,ex*this.nl)*(.5+1.5*this.th)*p.rasp*5;
      s+=this.run(this.rh,w)*(.01+.05*this.th)*(this.rpm/p.red);
      if(p.turbo){this.wp+=2*Math.PI*(1500+6500*this.boost)/sr;if(this.wp>6.2832)this.wp-=6.2832;
        s+=Math.sin(this.wp)*.035*this.boost*this.boost+this.run(this.rb,w)*this.bov*1.4;this.bov*=bd}
      s=Math.tanh(s*drive)/nd;
      this.lp2+=(s-this.lp2)*a;this.lp3+=(this.lp2-this.lp3)*a;
      const y=hp*(this.hy+this.lp3-this.hx);this.hx=this.lp3;this.hy=y;
      out[i]=Math.tanh(y*p.gain*this.vol*load*1.15)*.9}
    if(!isFinite(this.lp3+this.e+this.rpm+this.th+this.pop+this.bov)){this.reset();out.fill(0)}
  }
  reset(){if(!isFinite(this.rpm))this.rpm=this.tr=800;if(!isFinite(this.th))this.th=this.tt=0;this.e=this.pop=this.bov=this.boost=this.nl=this.lp1=this.lpd=this.lp2=this.lp3=this.hx=this.hy=0;if(this.p)this.profile(this.p)}
}
if(typeof AudioWorkletProcessor!=='undefined'&&typeof registerProcessor==='function'){
  class EP extends AudioWorkletProcessor{constructor(){super();this.d=new EngineDSP(sampleRate);this.port.onmessage=e=>this.d.set(e.data)}
    process(i,o){const c=o[0];if(c&&c[0]){this.d.render(c[0]);for(let k=1;k<c.length;k++)c[k].set(c[0])}return true}}
  registerProcessor('ev-engine',EP)}
