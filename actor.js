/* 桂花 / FlowerActor
 * Original 4.0 portrait, gaze atlas and tea poses. A small 2D lattice rig
 * with multiple overlapping joints. No camera, network or timing loop here.
 * Units are the portrait's design pixels. Pass elapsed time in seconds.
 */
(() => {
  'use strict';
  const TAU = Math.PI * 2, sin = Math.sin, min = Math.min, max = Math.max;
  const clamp = x => max(0, min(1, x));
  const smooth = (a,b,v) => {const k=clamp((v-a)/(b-a));return k*k*(3-2*k)};
  const band = (x,l,r,pad) => smooth(l-pad,l,x)*(1-smooth(r,r+pad,x));
  const interval = (t,a,b,c,d) => smooth(a,b,t)*(1-smooth(c,d,t));
  const curve = (v,p) => Math.exp(-Math.pow(v/p,2));
  const stills = {}, inflight = {};
  // A slow or missing pose never prevents the scanner or the seated portrait.
  function preload(file) {
    if(stills[file])return Promise.resolve(stills[file]);
    if(inflight[file])return inflight[file];
    const task=new Promise((resolve,reject)=>{
      function load(attempt){
        const im=new Image();
        const timer=setTimeout(fail,6500);
        function clear(){clearTimeout(timer);im.onload=im.onerror=null}
        function fail(){
          clear();im.removeAttribute('src');
          if(!attempt)setTimeout(()=>load(1),350);
          else reject(new Error(file));
        }
        im.onerror=fail;
        im.onload=()=>{clear();stills[file]=im;resolve(im)};
        im.src='assets/'+file+(attempt?'?retry='+Date.now():'');
      }
      load(0);
    });
    inflight[file]=task;
    const done=()=>{delete inflight[file]};
    task.then(done,done);
    return task;
  }
  function surface(w,h,read=false){
    const el=document.createElement('canvas');
    el.width=w;el.height=h;
    return el.getContext('2d',read?{willReadFrequently:true}:undefined);
  }
  const pair=(x,y)=>[x,y];
  const jointCount=17;
  // Unit displacements at each mesh vertex. Joint 2 is a head pivot at
  // the nape of the neck; the hand supporting the cheek follows the jaw.
  function seatedSkin(x,y) {
    const cheek=band(x,162,181,17)*band(y,163,184,27);
    const head=max(1-smooth(165,221,y),cheek);
    const center=band(x,100,174,28)*band(y,133,171,24);
    const hat=band(x,70,215,22)*(1-smooth(79,118,y));
    const veilL=(1-smooth(35,68,x))*smooth(100,180,y)*(1-smooth(227,263,y));
    const veilR=smooth(178,212,x)*smooth(106,211,y);
    const lockL=band(x,31,48,13)*smooth(163,249,y);
    const lockR=band(x,180,199,14)*band(y,158,199,21);
    const ribbon=band(x,57,78,12)*smooth(142,197,y)*(1-smooth(198,216,y));
    const fringe=band(x,85,96,10)*band(y,189,215,15);
    const skirt=band(x,159,209,22)*smooth(213,264,y);
    const farLeg=skirt*smooth(169,191,x);
    const nearLeg=skirt*(1-smooth(165,183,x));
    const body=(1-smooth(194,237,y));
    const shoulder=band(y,194,210,23)*band(x,114,176,30);
    const support=band(x,160,191,23)*band(y,183,213,15);
    const stagger=band(x,111,165,27)*band(y,128,154,28);
    const eye=band(x,105,169,10)*band(y,149,166,10);
    return [
      pair(3.1*head+2.7*center-1.1*hat, .35*center), // face turn
      pair(0,2.5*head+2.2*center-1.3*hat),              // nod
      pair((177-y)*head,(x-136)*head),               // roll, in radians
      pair(.36*body+.4*shoulder, -2.35*body-.45*shoulder),
      pair(2.45*body+.45*shoulder,-.36*body),
      pair(3.6*lockL-.72*lockR, -1.1*lockL),         // loose hair
      pair(4.5*veilL, 1.6*veilL),
      pair(4.6*veilR,-2.2*veilR),
      pair(4.15*ribbon, .72*ribbon),                 // tassel pendulum
      pair(1.8*fringe, .56*fringe),
      pair(3.6*farLeg, -5.3*farLeg),
      pair(3.1*nearLeg,-3.3*nearLeg),
      pair(.88*support,-1.4*support),                 // sleeve
      pair(0, -.9*stagger),
      pair(0,(157-y)*eye*.21),                       // eyelid squeeze
      pair((86-y)*hat*.027,(x-136)*hat*.027),
      pair(0,0)
    ];
  }
  function teaSkin(x,y,pour) {
    const head=(1-smooth(217,287,y));
    const face=band(x,154,268,46)*band(y,155,228,34);
    const hat=1-smooth(60,125,y);
    const veilL=(1-smooth(70,123,x))*smooth(137,350,y);
    const veilR=smooth(285,337,x)*smooth(141,321,y);
    const hair=(1-smooth(80,115,x))*smooth(256,393,y)+smooth(274,327,x)*smooth(260,399,y);
    const ribbon=band(x,91,129,19)*smooth(193,268,y)*(1-smooth(273,296,y));
    const body=1-smooth(279,456,y);
    const sleeves=band(y,310,358,55);
    const hem=band(y,425,462,29);
    const kettle=band(x,111,221,56)*band(y,266,336,44);
    const cup=band(x,134,265,64)*band(y,267,386,55);
    return [
      pair(4*head+4*face-2.4*hat, .6*face),
      pair(0, 4*head+3.2*face-1.8*hat),
      pair((239-y)*head,(x-208)*head),
      pair(.8*body,-3.8*body),
      pair(4*body,-.4*body),
      pair(5*hair,-1.6*hair),
      pair(6.3*veilL,2.3*veilL),
      pair(8*veilR,-4*veilR),
      pair(7.2*ribbon,.55*ribbon),
      pair(1.6*hem,0),
      pair(0,0),pair(0,0),
      pair(.8*sleeves, -1.1*sleeves),
      pair(0,0), pair(0,0),
      pair((81-y)*hat*.022,(x-203)*hat*.022),
      pour ? pair((307-y)*kettle,(x-169)*kettle) : pair((x-203)*.085*cup,(y-327)*.083*cup-8*cup)
    ];
  }
  // Source rows used in the Windows build. Frame 31 is centered, 63 is
  // closed. The reader only touches artwork already loaded from this app.
  const TILE=4;
  class Skin {
    constructor(src,pose,atlas) {
      const w=this.w=src.naturalWidth,h=this.h=src.naturalHeight;
      this.pose=pose;
      this.src=src;
      this.gridW=(w/TILE+1)|0;
      this.gridH=(h/TILE+1)|0;
      this.uv=new Float32Array(this.gridW*this.gridH*2);
      this.skin=new Float32Array(this.uv.length*jointCount);
      for(let iy=0,i=0;iy<this.gridH;iy++)for(let ix=0;ix<this.gridW;ix++){
        const x=ix*TILE,y=iy*TILE;
        const entry=pose?teaSkin(x,y,pose===1):seatedSkin(x,y);
        for(let k=0;k<jointCount;k++){
          this.skin[i++]=entry[k][0]; this.skin[i++]=entry[k][1];
        }
      }
      const tmp=surface(w,h,true);
      tmp.drawImage(src,0,0);
      this.tex=tmp.getImageData(0,0,w,h).data;
      this.out=surface(w,h);
      this.dst=this.out.createImageData(w,h);
      this.frame=-1;
      this.mouth=-1;
      this.patch=surface(pose?150:104,pose?58:40,true);
      this.atlas=atlas;
    }
    expression(frame, mouth){
      if(this.pose)frame=frame===63?63:31;
      if(this.frame===frame&&this.mouth===mouth)return;
      const c=this.patch,W=c.canvas.width,H=c.canvas.height;
      const ox=this.pose?139:84,oy=this.pose?177:136;
      c.clearRect(0,0,W,H);
      if(!this.pose)c.drawImage(this.atlas, frame%9*104, Math.floor(frame/9)*40,104,40,0,0,W,H);
      else c.drawImage(this.src,ox,oy,W,H,0,0,W,H);
      c.save();
      c.translate(-ox,-oy);
      if(frame===63&&this.pose){
        c.fillStyle='#fce1d7';
        c.beginPath();c.moveTo(156,193);c.quadraticCurveTo(176,187,197,189);
        c.lineTo(198,214); c.quadraticCurveTo(178,225,157,214);c.closePath();c.fill();
        c.beginPath();c.moveTo(225,189);c.quadraticCurveTo(245,187,266,190);
        c.lineTo(266,212); c.quadraticCurveTo(241,234,224,211);c.closePath();c.fill();
      }
      if(mouth){
        const k=mouth/8;
        c.translate(this.pose?211:142,this.pose?222:170);
        if(this.pose)c.scale(1.9,1.9);
        c.rotate(this.pose?0:-.055);
        c.strokeStyle='#953626';c.lineWidth=.88;
        c.fillStyle='#bb5b4b';
        c.beginPath();c.moveTo(-4,-.58);
        c.quadraticCurveTo(.1,1.35-1.08*k,4,-.58);
        c.bezierCurveTo(3.8,2.15+3.77*k,-3.4,2.15+3.77*k,-4,-.58);c.fill();
        c.stroke();
        c.save();c.clip();c.fillStyle='#ffae93';c.beginPath();
        c.ellipse(.5,2.35+2.1*k,3.35,1.4+.48*k,0,0,TAU);c.fill();c.restore();
      }
      c.restore();
      const patch=c.getImageData(0,0,W,H).data;
      for(let y=0;y<H;y++)this.tex.set(patch.subarray(y*W*4,(y+1)*W*4), ((y+oy)*this.w+ox)*4);
      this.frame=frame;this.mouth=mouth;
    }
    // Deform a shared lattice and interpolate the texture coordinates. A
    // single canvas write keeps the cloth translucent and every seam closed.
    update(joint){
      const uv=this.uv,sk=this.skin;
      for(let n=0,i=0;n<uv.length;n+=2){
        let u=0,v=0;
        for(let k=0;k<jointCount;k++){
          const j=joint[k];
          u+=j*sk[i++]; v+=j*sk[i++];
        }
        uv[n]=-u; uv[n+1]=-v;
      }
    }
    render(){
      const grid=this.gridW*2,uv=this.uv,w=this.w,h=this.h,t=this.tex,out=this.dst.data;
      for(let y=0,idx=0;y<h;y++){
        const gi=(y>>2)*grid,ry=(y&3)*.25,ly=1-ry;
        let u=uv[gi]*ly+uv[gi+grid]*ry,v=uv[gi+1]*ly+uv[gi+grid+1]*ry;
        for(let b=0;b<w;b+=4) {
          const j=gi+(b>>1)+2;
          const endU=uv[j]*ly+uv[j+grid]*ry,endV=uv[j+1]*ly+uv[j+grid+1]*ry;
          const du=(endU-u)*.25,dv=(endV-v)*.25;
          for(let mx=0;mx<4;mx++,idx+=4,u+=du,v+=dv) {
            const xx=b+mx+u,yy=y+v,ix=xx|0,iy=yy|0;
            if(ix<0||iy<0||ix>=w-1||iy>=h-1){out[idx+3]=0;continue}
            const p=((iy*w+ix)<<2),r=p+(w<<2);
            const q0=t[p+3],q1=t[p+7],q2=t[r+3],q3=t[r+7];
            if(!(q0|q1|q2|q3)){out[idx+3]=0;continue}
            const dx=xx-ix,dy=yy-iy,s0=(1-dx)*(1-dy)*q0,s1=dx*(1-dy)*q1,s2=(1-dx)*dy*q2,s3=dx*dy*q3;
            const a=s0+s1+s2+s3;
            out[idx+3]=a;
            if(a<.5)continue;
            const inv=1/a;
            out[idx]=(t[p]*s0+t[p+4]*s1+t[r]*s2+t[r+4]*s3)*inv;
            out[idx+1]=(t[p+1]*s0+t[p+5]*s1+t[r+1]*s2+t[r+5]*s3)*inv;
            out[idx+2]=(t[p+2]*s0+t[p+6]*s1+t[r+2]*s2+t[r+6]*s3)*inv;
          }
        }
      }
      this.out.putImageData(this.dst,0,0);
      return this.out.canvas;
    }
  }

  const files=['img_kid7.png','pour07.png','serve07.png','eyes.webp','tea-cup.png'];
  let loaded=false, teaLoaded=false, skins=[], fallback=false, eyeTask=null, teaTask=null;
  function install(index){
    try{ skins[index]=new Skin(stills[files[index]],index,stills[files[3]]) }
    catch(_){ fallback=true }
  }
  function eyes(){
    if(eyeTask || !loaded)return;
    eyeTask=preload(files[3]).then(()=>install(0)).catch(()=>{eyeTask=null});
  }
  function prepareTea(){
    if(teaLoaded)return Promise.resolve(true);
    if(!teaTask)teaTask=Promise.all([files[1],files[2],files[4]].map(preload)).then(()=>{
      install(1);install(2);teaLoaded=true;return true;
    }).catch(()=>{teaTask=null;return false});
    return teaTask;
  }
  // mount() runs from the HTML tail. If the response is cut short,
  // use the standalone portrait without reloading the camera.
  function usePortrait(im){
    if(loaded)return;
    stills[files[0]]=im;loaded=true;eyes();
  }
  function backup(){
    if(!loaded)preload(files[0]).then(usePortrait,()=>{});
  }
  function mount(url){
    const im=new Image();
    im.onload=()=>usePortrait(im);im.onerror=backup;im.src=url;
  }
  setTimeout(backup,6500);

  function steam(c,x,y,t,width,light) {
    c.save();c.lineCap='round';
    for(let i=0;i<3;i++){
      const q=(.56*t+i*.37)%1, a=sin(q*Math.PI);
      c.save(); c.globalAlpha*=a*(light?.77:.56);
      const px=x+(i-1)*width+2.6*sin(3*t+i*3);
      c.translate(px,y-q*23);c.scale(1,.65+.35*q);
      const g=c.createLinearGradient(0,0,0,-24);
      g.addColorStop(0,light?'#fff9dd':'#c38743');
      g.addColorStop(1,'rgba(255,249,224,0)');
      c.strokeStyle=g;c.lineWidth=1.7;
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-8,-10,8,-12,0,-25);c.stroke();
      c.restore();
    }
    c.restore();
  }
  function teaCup(c,t,flow,dropX,dropY){
    const appear=interval(flow,.24,.69,2.30,2.6);
    if(!appear)return;
    const X=48,Y=316,scale=.395*appear;
    c.save();
    c.translate(X,Y);c.scale(scale,scale);
    c.drawImage(stills['tea-cup.png'],-115,-201);
    const filling=smooth(.75,2.21,flow);
    if(filling>0){
      c.fillStyle='#e2a347';c.beginPath();
      c.ellipse(0,-174-filling*4,30+filling*54,4+4.5*filling,0,0,TAU);c.fill();
      c.strokeStyle='#ffe2a2';c.lineWidth=2.1;c.beginPath();
      c.ellipse(-1,-174-filling*4,21+filling*52,3+4*filling,0,2.65,4.8);c.stroke();
    }
    c.restore();
    if(flow>.64&&flow<2.32) {
      const p=smooth(.64,.86,flow),start=smooth(2.10,2.32,flow);
      // Follow the kettle's moving spout, including its tip and bow.
      const ex=59+1.1*sin(t*5),ey=247.3-filling*1.5;
      const trace=(s)=>[dropX+(ex-dropX)*s,dropY+(ey-dropY)*(s*.3+s*s*.7)];
      c.save();
      c.lineCap='round';c.lineJoin='round';
      for(let k=0;k<3;k++){
        c.lineWidth=[4.8,3.4,.95][k]*(.94+.06*sin(t*24));
        c.strokeStyle=['#a05625','#eead44','#ffe29f'][k];
        c.beginPath();
        for(let i=0;i<=20;i++){
          const q=start+(p-start)*i/20,[x,y]=trace(q);
          c.lineTo(x-(k===2?.52:0),y);
        }
        c.stroke();
      }
      if(p>.98) {
        for(let i=0;i<2;i++){
          const r=(t*2.7+i*.5)%1;
          c.globalAlpha=1-r;c.strokeStyle='#fff5cd';c.lineWidth=.85;
          c.beginPath();c.ellipse(ex,ey,1+6*r,.5+1.5*r,0,0,TAU);c.stroke();
          c.beginPath();c.ellipse(ex+(i?1:-1)*(3+4*r),ey-4.3*sin(Math.PI*r),.75,1,0,0,TAU);c.fillStyle='#efb764';c.fill();
        }
      }
      c.restore();
    }
    if(flow>1.36)steam(c,X-4,Y-183*scale,t,8,false);
  }
  function draw(c,t,opt={}) {
    if(!loaded)return;
    const tea=opt.tea==null?-1:opt.tea;
    const hasTea=teaLoaded&&tea>=0&&tea<5;
    const pose=!hasTea||tea<.27||tea>=4.77?0:tea<2.58?1:2;
    const greet=clamp(+opt.greet||0);
    const touch=clamp(+opt.smile||0);
    const turn=max(-1,min(1,+opt.tilt||0));
    const sx=max(-1,min(1,+opt.lookX||0)),sy=max(-1,min(1,+opt.lookY||0));
    const gaze=1-smooth(0,.32,Math.hypot(sx,sy));
    const loop=(t+1.6)%13.6;
    const glance=interval(loop,3.1,3.42,4.85,5.25)-.7*interval(loop,9.1,9.6,10.5,10.92);
    const lookX=sx+gaze*glance*.6;
    const lookY=sy+gaze*(.19*sin(t*.84)+.26*glance);
    const p= t*1.91;
    const breath=sin(p)+.135*sin(2*p-.24);
    const sway=sin(t*1.16)+.24*sin(t*2.3-.84);
    const blink=(t+.22)%11.8;
    const shut=max(curve(blink-2.2,.096),curve(blink-6.46,.087),curve(blink-6.78,.071),curve(blink-10.58,.119));
    const closed=max(shut,touch, pose===2?interval(tea,3.41,3.62,3.94,4.2):0);
    const frame=closed>.49?63:31+Math.round(lookX*4)+9*Math.round(lookY*3);
    const mou=Math.round(8*clamp(+opt.talk||0));
    const bob=pose===1 ? interval(tea,.37,.94,2.12,2.54) :0;
    const serve=pose===2 ? interval(tea,2.66,3.2,4.26,4.68):0;
    const mood=greet*.84+touch*.66;
    const tilt=.087*turn+.026*sin(t*.92-.76)+.013*sin(p+.6)-.045*mood+.033*lookX;
    const kick=smooth(.1,.9,sin(t*.82+.8));
    const foot=(k)=> .34*sin(1.93*t+k)+(.86*kick+.44*mood)*sin(4.83*t+k);
    const winds=sin(t*2.34-.82)+.3*sin(t*4.6+.93);
    const joint=[
      pose===1?-bob*.72:lookX,
      pose===1?bob*.78:lookY-.55*greet+.65*touch,
      pose===1?tilt*.53-.06*bob:tilt,
      breath+.34*greet,
      sway,
      .8*sin(t*2.15-1.36)+.37*sin(t*3.24+1.2)-.18*turn,
      .78*sin(t*2.1-.3)+.28*sin(t*4+.6)-.25*turn,
      .83*sin(t*2.25-1.12)+.28*sin(t*3.8-1.4)-.23*turn,
      .77*winds+.35*turn+.23*sin(6.5*t)*mood,
      sin(2.13*t-1.5),
      foot(-.18),foot(.88),
      .46*sin(2.1*t-.3)+mood,
      .43*sin(t*2.45)+greet*.5,
      closed>.5?0:1.7*closed,
      .45*sin(p-1.42)+.3*mood,
      pose===1?-.143*bob:serve
    ];
    let image=stills[files[pose]];
    if(skins[pose]){
      const rig=skins[pose];
      rig.expression(frame,mou);
      rig.update(joint);
      image=rig.render();
    }
    c.save();
    if(hasTea){
      // Push-off and landing compress the silhouette, keeping its foot planted.
      const enter=interval(tea,.11,.27,.29,.53);
      const exit=interval(tea,4.58,4.76,4.78,4.98);
      const squash=curve(tea-.105,.077)+curve(tea-.492,.075)+curve(tea-4.56,.065)+curve(tea-4.946,.052);
      const hop=enter+exit;
      const strength=curve(tea-.27,.078)+curve(tea-4.77,.08);
      const wx=1+.042*squash-.086*strength,hy=1-.075*squash+.027*strength;
      c.translate(128,316-12*hop);c.scale(wx,hy);c.translate(-128,-316);
    }
    if(!pose){
      c.drawImage(image,0,0,256,328);
      if(!skins[0]&&stills['eyes.webp'])c.drawImage(stills['eyes.webp'],frame%9*104,Math.floor(frame/9)*40,104,40,84,136,104,40);
    } else {
      const shift=smooth(2.24,2.96,tea);
      const cx=128+23*smooth(.24,.7,tea)*(1-shift);
      const sc=.541+.026*shift+.018*serve;
      const dip=1-.035*curve(tea-2.59,.112);
      const px=x=>cx+(x-204)*sc;
      const py=y=>316+(y-494)*sc*dip;
      c.drawImage(image,px(0),py(0),408*sc,544*sc*dip);
      if(pose===1)teaCup(c,t,tea,px(111+3*bob+4*sway),py(319+8*bob-3*breath));
      else steam(c,px(204),py(274-12*serve-4*breath),t,9,true);
    }
    c.restore();
  }
  window.FlowerActor=Object.freeze({mount,draw,backup,eyes,prepareTea,
    get ready(){return loaded},get teaReady(){return teaLoaded},
    get mesh(){return !!skins[0]&&!fallback}});
})();
