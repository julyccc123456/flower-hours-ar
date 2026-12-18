/* 十二花时 · 桂花入笺 | 本地相机、花笺与交互场景。 */
(() => {
'use strict';

const $=id=>document.getElementById(id), scene=$('scene'), c=scene.getContext('2d',{alpha:false}), world=$('world'), modal=$('modal'), video=$('camera');
const {abs,PI,sin,cos,min,max,hypot,sqrt,pow}=Math, tau=2*PI, clamp=(x,a=0,b=1)=>min(b,max(a,x)), mix=(a,b,t)=>a+(b-a)*t, ease=x=>(x=clamp(x),x*x*(3-2*x)),smooth=(a,b,t)=>ease((t-a)/(b-a));
const pic={letter:document.querySelector('img.paper'),flower:document.querySelector('#loading img'),hug:document.querySelector('img.hare')};
let waitingForPet=false, teaPending=false, sequence=0, retryPortraitAt=0;
const inWeChat=/MicroMessenger/i.test(navigator.userAgent);
// The inline card is already usable. Restore the full wordmark when available.
function fullCard(){
 const im=new Image();
 im.onload=()=>{pic.letter=im;document.querySelector('img.paper').src=im.src};
 im.src='assets/letter.svg';
}
let W,H,R,mode='paper',phase='wait',time=0,lastTick=0,birth=0,tea=-30,heart=-30,hop=-30,tilt=-30,pop=-30,toast=-30,toastText='',audio=true;
let stream=null, sourcePhoto=null, request=0, seen=-99, quad=null, detectionAt=-100, camReady=false;
let pX=0,pY=0,lookX=0,lookY=0,lookTime=-9, press=null,clickAt=-9999,centerX=0,centerY=0,unit=1, actorSpot=null,bunnySpot=null, focus=false;
const buffer=document.createElement('canvas'),scan=buffer.getContext('2d',{willReadFrequently:true});
let manual=false,candidate=null,sourceRect=null,autoStart=-1,autoHits=0,flight=-1,scanStart=0,photoScanned=false,deviceId='',automatic=true;
function resize(){
 const old=sourceRect;
 W=innerWidth;H=innerHeight;R=min(devicePixelRatio||1,2.5,sqrt(3400000/(W*H)));
 scene.width=Math.round(W*R);scene.height=Math.round(H*R);
 c.setTransform(R,0,0,R,0,0);
 if(!quad||!old){clearAnchor();return}
 // The address bar may change the viewport height in the middle of a summon.
 const dst=fitFrame(old.w,old.h);
 quad=quad.map(p=>({x:dst.x+(p.x-old.x)*dst.w/old.w,y:dst.y+(p.y-old.y)*dst.h/old.h}));
 sourceRect=dst;candidate=null;detectionAt=-100;photoScanned=false;
}
addEventListener('resize',resize);resize();
function put(el,text){if(el.textContent!==text)el.textContent=text}
function setPhase(s){phase=s;world.dataset.phase=s}
function sound(n){Chime.unlock();Chime.play(n)}
function note(msg,d=2.6){toast=time+d;toastText=msg}
function reset(){
 waitingForPet=false;teaPending=false;sequence++;
 flight=-1;autoStart=quad?time:-1;autoHits=0;scanStart=time;
 Chime.clear();press=null;tea=heart=hop=tilt=pop=toast=-30;clickAt=-9999;actorSpot=bunnySpot=null;setPhase('wait');lastTick=performance.now()
}
function oval(x,y,a,b,color,lw=0){
 if(a<=0||b<=0)return;c.beginPath();c.ellipse(x,y,a,b,0,0,tau);
 if(lw){c.strokeStyle=color;c.lineWidth=lw;c.stroke()}else{c.fillStyle=color;c.fill()}
}
function sprite(img,x,y,w,rot=0,h=w){if(!img.naturalWidth)return;c.save();c.translate(x,y);c.rotate(rot);c.drawImage(img,-w/2,-h/2,w,h);c.restore()}
// Keep the same upright paper, proportions and flower centre as the desktop.
function paperBoard(progress){
 const w=min(W*.86,H*.64,510),h=w*468/720,x=W/2;
 const y=mix(H*.465,H*(H<480?.547:.603),clamp(progress));
 c.fillStyle='#e4ebe0';c.fillRect(0,0,W,H);
 if(pic.letter.naturalWidth)c.drawImage(pic.letter,x-w/2,y-h/2,w,h);
 return {x,y,w,h}
}
function quadPoint(q,u,v){
 let [a,b,d,e]=q,U=d.x-b.x,V=d.y-b.y,B=e.x-d.x,C=e.y-d.y,X=a.x-b.x+d.x-e.x,Y=a.y-b.y+d.y-e.y;
 let det=(-U)*C-(-V)*B, k=abs(det)<.001?0:(X*C-Y*B)/det,l=abs(det)<.001?0:((-U)*Y-(-V)*X)/det;
 let z=1+k*u+l*v;return {x:(a.x+(b.x-a.x+k*b.x)*u+(e.x-a.x+l*e.x)*v)/z,y:(a.y+(b.y-a.y+k*b.y)*u+(e.y-a.y+l*e.y)*v)/z}
}
/* The camera and the detector share one uncropped frame. Letterboxing belongs
   to the display only, never to the pixels used for matching. */
function fitFrame(w,h) {
 const scale=min(W/w,H/h);
 const width=w*scale,height=h*scale;
 return {x:(W-width)/2,y:(H-height)*.455,w:width,h:height};
}
function clearAnchor(){
 quad=null;seen=-99;detectionAt=-100;manual=false;candidate=null;sourceRect=null;
 autoStart=-1;autoHits=0;flight=-1;scanStart=time;photoScanned=false;
}
function accept(q,soft){
 const dist=(a,b)=>hypot(a.x-b.x,a.y-b.y);
 const mid=a=>quadPoint(a,.5,.5), side=a=>max(dist(a[0],a[1]),dist(a[1],a[2]));
 const close=(a,b)=>dist(mid(a),mid(b))<max(28,side(b)*.31)&&abs(side(a)-side(b))<side(b)*.45;
 const stable=!!(quad&&!manual&&close(q,quad));
 // Weak first detections require a second nearby hit. Once acquired, a
 // partially washed-out border is enough to continue following the card.
 if(!sourcePhoto&&!stable&&(soft||(quad&&!manual&&time-seen<.55))){
   if(!candidate||time-candidate.t>.52||!close(q,candidate.q)){candidate={q,t:time};return}
 }
 candidate=null;
 if(stable&&time-seen<1.8){
   // A reflected or unreadable dot must not spin the anchor through 90°.
   let first=0;
   for(let i=1;i<4;i++)if(dist(quad[0],q[i])<dist(quad[0],q[first]))first=i;
   if(first)q=q.slice(first).concat(q.slice(0,first));
   q=q.map((p,i)=>{
     const old=quad[i],d=dist(p,old),v=clamp(.19+d/(min(W,H)*.058),.19,.94);
     return {x:mix(old.x,p.x,v),y:mix(old.y,p.y,v)}
   });
 }
 if(!stable||time-seen>.62){autoStart=-1;autoHits=0}
 manual=false;seen=time;quad=q;autoHits++;
 if(autoStart<0)autoStart=time;
}
function drawSource(s,w,h){
 const box=fitFrame(w,h),{x,y,w:rw,h:rh}=box;
 sourceRect=box;
 // Do not zoom to fill the screen. Keep all four edges of the sensor visible.
 c.fillStyle='#e4ebe0';c.fillRect(0,0,W,H);
 c.drawImage(s,x,y,rw,rh);
 if((sourcePhoto&&photoScanned)||time-detectionAt<(quad&&!manual ? .082 : .105))return;
 detectionAt=time;
 const d=min(520/min(w,h),940/max(w,h),1),ww=Math.round(w*d),hh=Math.round(h*d);
 if(buffer.width!==ww||buffer.height!==hh){buffer.width=ww;buffer.height=hh;scan.imageSmoothingQuality='medium'}
 // Always inspect the entire sensor, even when its aspect ratio is different
 // from the viewport's. The recognition guide is a cue, not a crop window.
 scan.drawImage(s,0,0,ww,hh);
 let result=null;
 try{result=FlowerTracker.detect(scan.getImageData(0,0,ww,hh))}catch(_){}
 if(sourcePhoto)photoScanned=true;
 if(result&&result.corners&&result.corners.length===4){
  const q=result.corners.map(p=>({x:x+p.x*rw/ww,y:y+p.y*rh/hh}));
  if(q.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)))accept(q,!!result.soft)
 }
}
function tracked(t){
 if(mode==='photo'&&sourcePhoto){drawSource(sourcePhoto,sourcePhoto.naturalWidth,sourcePhoto.naturalHeight);if(quad)seen=t}
 else if(camReady&&video.videoWidth&&video.videoHeight&&video.readyState>=2)drawSource(video,video.videoWidth,video.videoHeight);
 else {c.fillStyle='#e4ebe0';c.fillRect(0,0,W,H)}
 if(!quad)return null;
 const lost=t-seen;
 if(phase==='wait'&&!manual&&flight<0&&lost>1.9){
   quad=null;autoStart=-1;autoHits=0;scanStart=t-2;return null
 }
 const center=quadPoint(quad,.5,.5),dist=(a,b)=>hypot(a.x-b.x,a.y-b.y);
 const xspan=dist(quadPoint(quad,0,.5),quadPoint(quad,1,.5)),yspan=dist(quadPoint(quad,.5,0),quadPoint(quad,.5,1));
 let s=max(xspan,yspan);
 if(phase==='wait'&&!manual&&lost<.95){
  c.save();c.globalAlpha=1-smooth(.5,.95,lost);
  const r=clamp(s*.16,20,59);
  oval(center.x,center.y,r,r,'#f6ae3e',2);c.restore();
 }
 return {x:center.x,y:center.y,w:s,h:min(xspan,yspan)}
}
function locateAt(x,y){
 const a=sourceRect;if(!a||x<a.x||y<a.y||x>a.x+a.w||y>a.y+a.h)return;
 const d=min(a.w,a.h)*.225;
 quad=[{x:x-d,y:y-d},{x:x+d,y:y-d},{x:x+d,y:y+d},{x:x-d,y:y+d}];
 manual=true;seen=time;candidate=null;autoHits=0;autoStart=flight=-1;toast=-30;
 sound('tap')
}
function autoMove(t) {
 if(flight>=0)return clamp((t-flight)/.46);
 if(mode!=='camera'||!automatic||manual||autoStart<0||autoHits<2||time-seen>.53||t-autoStart<.90)return -1;
 flight=t; sound('dew');return 0
}
function petals(o,age){
 if(age<0||age>1.25||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const w=min(o.w,342);
 c.save();
 for(let i=0;i<7;i++){
  const u=(age-.04*(i%3))/1.15;
  if(u<=0||u>=1)continue;
  const a=i*2.4;
  c.globalAlpha=sin(PI*u);
  sprite(pic.flower,o.x+cos(a)*w*(.14+.32*u),o.y+w*(.38*u*u-(.35+.35*abs(sin(a)))*u),w*(.043+.016*(i%2)),a+u*3);
 }
 c.restore()
}
function spiritScale(o){
 return mode==='paper'?min(W/366,H/710,1.6):
  min(max(.41,o.w/266),H/464,W/312,max(.3,(o.y-113)/269));
}
function drawHeart(x,y,r,a){c.save();c.translate(x,y);c.scale(r,r);c.globalAlpha=a;c.fillStyle='#fa7c75';c.strokeStyle='#ffefe3';c.lineWidth=.15;c.beginPath();c.moveTo(0,.86);c.bezierCurveTo(-2,-.54,-.56,-1.76,0,-.77);c.bezierCurveTo(.64,-1.76,1.9,-.54,0,.86);c.fill();c.stroke();oval(-.5,-.53,.16,.12,'#ffd2c9');c.restore()}
function character(o,t,age){
 actorSpot=null;bunnySpot=null;if(age<3.12)return;
 const x=o.x,y=o.y,scale=spiritScale(o);
 const w=scale*256;
 let size=scale*70, bx=clamp(x+w*.427,size*.53,W-size*.53),by=y+4*scale;
 let bounce=t-hop;
 const intro=smooth(3.12,3.76,age);by-=sin(intro*PI)*64*scale;
 if(bounce<.89)by-=abs(sin(bounce*2*PI/.89))*61*scale*(1-bounce*.78);
 let bH=size*intro*(.8+.035*sin(t*3.1));
 oval(bx,y+4,size*.37,3*scale,'#7e694121');
 if(age>=3.86){
  const k=smooth(3.86,4.91,age),
   jump=sin(smooth(4.2,5.6,age)*PI)*scale*46,land=age>5.6&&age<6?sin((age-5.6)*PI/.4):0,
   Y=y+scale*10-jump+scale*14*(1-k),s=scale*(.12+.88*k),sy=s*(1-.066*land),sx=s*(1+.05*land);
  oval(x,y+scale*12,s*72,s*6,'#7e694123');
  if(lookTime+2.7<t){pX=.42*sin(t*1.2);pY=.24*cos(t*.73)}
  lookX=mix(lookX,pX,.11);lookY=mix(lookY,pY,.11);
  const teaTime=t-tea, tiltTime=t-tilt, q=tiltTime<1.5?sin(PI*tiltTime/1.5):0;
  const talk=(age>5.68&&age<8.7&&t-heart>1.6&&t-tea>5)||teaTime>2.67&&teaTime<4.45;
  c.save();c.globalAlpha=k;c.translate(x,Y);c.scale(sx,sy);c.translate(-128,-316);
  FlowerActor.draw(c,t,{lookX:clamp(lookX,-1,1),lookY:clamp(lookY,-1,1),smile:1-smooth(.6,1,t-heart),tilt:q,tea:teaTime<5?teaTime:-1,greet:abs(sin(smooth(5.42,6.2,age)*PI)),talk:talk?.13+.65*pow(sin(11*t),2):0});
  c.restore();actorSpot={x,y:Y,w:220*s,h:273*s,s};
  if(t-heart<1.65)for(let i=0;i<4;i++){
   let m=(t-heart-.13*i)/1.2;if(m<0||m>1)continue;
   drawHeart(x+scale*(sin(5*m+3.2*i)*15+(i%2?1:-1)*i*10),Y-s*(244+73*m),s*(9+(i?1:4)+4*sin(m*PI)),1-smooth(.6,1,m))
  }
 }
 c.save();c.globalAlpha=intro;
 sprite(pic.hug,bx,by-bH*.48,size*intro,sin(t*2)*.042+.25*sin(smooth(0,.9,bounce)*tau),bH);
 c.restore();bunnySpot={x:bx,y:by-bH*.47,r:.57*size};
 if(age>5.65&&age<8.78&&t-tea>5&&t-pop>1.15&&t-heart>1.6)bubble(x,y-302*scale,'桂花开了，来喝杯茶吧');
 else if(t-tea>2.66&&t-tea<4.79)bubble(x,y-308*scale,'小心烫，慢慢喝');
 else if(t-pop<1.15)bubble(x,y-307*scale,'嗯？');
}
function bubble(x,y,text){let b=$('message');put(b,text);b.style.left=clamp(x,min(133,W/2),W-min(133,W/2))+'px';b.style.top=max(H<480?38:88,y)+'px';focus=true}
function render(t){
 if(inLobby)return;
 
 if(waitingForPet&&FlowerActor.ready)awaken();
 const live=mode!=='paper',age=phase==='wait'?-100:t-birth;
 c.setTransform(R,0,0,R,0,0);focus=false;
 if(phase==='wake'&&age>=2.55)setPhase('pet');
 const o=live?tracked(t):paperBoard(smooth(0,.48,age));
 world.classList.toggle('scanning',!!(live&&!o&&sourceRect));
 let msg='';
 if(o){
  centerX=o.x;centerY=o.y;unit=o.w;
  if(phase==='wait'){
   const progress=waitingForPet?-1:autoMove(t);
   if(progress>=1)awaken();
   else if(mode==='camera'&&automatic&&!manual)msg='稍停一下';
  }else{
   petals(o,age);character(o,t,age+3.12);
   if(mode==='camera'&&!manual&&t-seen>2&&t-seen<6&&age>=2.55)msg='对准花笺继续跟随';
  }
 }else{
  press=null;actorSpot=bunnySpot=null;
  msg=mode==='photo'?'轻点照片里的花心':camReady?(t-scanStart>3.7?'轻点花心手动定位':'让一张花笺的蓝框完整入镜'):'正在开启相机';
 }
 if(!focus)put($('message'),'');
 if(waitingForPet&&o){
   msg='正在接花神';
   if(t>retryPortraitAt){retryPortraitAt=t+7;FlowerActor.backup()}
 }else if(!o)waitingForPet=false;
 const waiting=phase==='wait',confirm=waiting&&!!o&&(manual||!automatic||mode!=='camera');
 $('pairAgain').hidden=!confirm;
 $('usePaper').hidden=!waiting||confirm||mode!=='camera';
 if(teaPending)msg='正在备茶';
 $('pour').disabled=teaPending||!o||t-tea<5;$('shot').disabled=!o;
 $('repick').hidden=!(mode==='photo'&&!o);put($('guidance'),toast>t?toastText:msg);
}
function loop(stamp){
 requestAnimationFrame(loop);if(document.hidden||modal.open){lastTick=stamp;return;}
 if(stamp-lastTick<1000/61)return;
 time+=Math.max(0,(stamp-lastTick)*.001);lastTick=stamp;
 if(press&&!press.long&&stamp-press.start>=505&&press.type==='actor'){press.long=true;tilt=pop=time;sound('tap')}
 render(time);
}
function awaken(){
 if(inLobby||phase!=='wait'||(mode!=='paper'&&!quad))return;
 if(!FlowerActor.ready){waitingForPet=true;return}
 waitingForPet=false;FlowerActor.eyes();FlowerActor.prepareTea();
 flight=-1;birth=time;toast=-9;setPhase('wake');sound('awaken')
}
async function teaTime(){
 if(time-tea<5||!actorSpot||teaPending)return;
 if(!FlowerActor.teaReady){
  const id=sequence;teaPending=true;
  const ok=await FlowerActor.prepareTea();
  if(id!==sequence)return;
  teaPending=false;
  if(!ok){note('茶还没备好，请再点一次');return}
 }
 tea=time;heart=-30;clickAt=-9999;sound('tea')
}
function watch(e){
 if(actorSpot){let s=actorSpot;lookTime=time;pX=clamp((e.clientX-s.x)/s.w*2,-1,1);pY=clamp((e.clientY-s.y+s.h*.6)/s.h*2,-1,1)}
}
function down(e){
 if(!e.isPrimary||e.button>0)return;Chime.unlock();watch(e);let x=e.clientX,y=e.clientY;
 
 if(phase==='pet'&&actorSpot){
  let a=actorSpot,b=bunnySpot;
  let type=b&&hypot(x-b.x,y-b.y)<max(26,b.r)?'bunny':
   abs(x-a.x)<a.w*.56&&y>a.y-a.h-12&&y<a.y+17?'actor':'';
  if(type){press={type,start:performance.now(),x,y,long:false};e.currentTarget.setPointerCapture(e.pointerId)}
 } else if(phase==='wait'&&sourceRect){
  if(quad&&hypot(x-centerX,y-centerY)<max(38,unit*.28))awaken();
  else if((!quad||manual)&&(sourcePhoto||time-scanStart>1.5))locateAt(x,y)
 }
}
function up(e){
 if(press&&!press.long&&phase==='pet'&&hypot(e.clientX-press.x,e.clientY-press.y)<40){
  if(press.type==='actor'&&performance.now()-press.start>=505){tilt=pop=time;sound('tap')}
  else if(press.type==='bunny'){hop=time;sound('rabbit')}
  else if(performance.now()-clickAt<355)teaTime();
  else {clickAt=performance.now();heart=time;sound('heart')}
 }
 press=null
}
scene.addEventListener('pointerdown',down);
scene.addEventListener('pointerup',up);
scene.addEventListener('pointermove',watch);
scene.addEventListener('pointercancel',()=>{press=null});
function stopCamera(keepChoices=false){
 ++request;const old=stream;stream=null;camReady=false;video.srcObject=null;sourcePhoto=null;clearAnchor();
 if(old)old.getTracks().forEach(track=>{track.onended=null;track.stop()});
 if(!keepChoices){$('lensLabel').hidden=true;$('lens').options.length=0;deviceId=''}
}
function change(m){
 mode=m;world.classList.toggle('live',m!=='paper');world.classList.toggle('useCam',m==='camera');
 world.classList.remove('scanning');reset()
}
function paper(){stopCamera();change('paper')}
function error(msg){mobileError(msg)}
function stopStream(s){for(const track of s.getTracks())track.stop()}
async function wideZoom(track){
 // No digital scaling or additional PTZ prompt. Use the lowest zoom already
 // exposed to this page. Some browsers provide only the camera's default.
 try{
  const range=track.getCapabilities&&track.getCapabilities().zoom;
  const curr=track.getSettings&&track.getSettings().zoom;
  if(range&&Number.isFinite(range.min)&&range.min>0&&(!Number.isFinite(curr)||curr>range.min+.001)){
    await track.applyConstraints({advanced:[{zoom:range.min}]})
  }
 }catch(_){}
}
async function lenses(track,key){
 try{
  const all=await navigator.mediaDevices.enumerateDevices();
  if(key!==request)return;
  const opts=$('lens'),list=all.filter(d=>d.kind==='videoinput'&&d.deviceId);
  const items=list.filter((a,i)=>list.findIndex(d=>d.deviceId===a.deviceId)===i);
  const id=track.getSettings&&track.getSettings().deviceId;
  const current=items.find(d=>id?d.deviceId===id:d.label===track.label);
  if(current)deviceId=current.deviceId;
  opts.options.length=0;
  if(!current)opts.add(new Option('当前镜头','',true,true));
  for(const [i,d] of items.entries()){
   const front=/front|facetime|前置|前置き|avant|frontal|전면/i.test(d.label);
   const wide=/ultra[ -]?wide|超广角|超廣角|超広角|0[.,][56]×|울트라 와이드/i.test(d.label);
   const kind=wide?'超广角':front?'前置':/telephoto|长焦|望遠|長焦/i.test(d.label)?'长焦':/back|rear|environment|后置|後置|背面|arrière|rück/i.test(d.label)?'后置':'镜头';
   const label=(i+1)+' · '+kind+(d.label?'  '+d.label:'');
   opts.add(new Option(label,d.deviceId,d===current,d===current))
  }
  $('lensLabel').hidden=items.length<2;opts.disabled=false;
 }catch(_){$('lensLabel').hidden=true}
}
async function camera(requested=''){
 const previous=deviceId;
 stopCamera(!!requested);change('camera');const key=request;
 $('lens').disabled=true;
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.isSecureContext){error(inWeChat?'请点右上角「···」，在浏览器中打开':'请用系统浏览器打开 HTTPS 网页');return}
 // A WebView can leave a permission prompt unresolved indefinitely.
 const timeout=setTimeout(()=>{if(key===request&&!camReady)error(inWeChat?'请点右上角「···」，在浏览器中打开':'相机启动超时，请重试')},15000);
 const open=async(id,plain=false)=>{
  const v=id?{deviceId:{exact:id}}:{facingMode:{ideal:'environment'}};
  if(!plain)Object.assign(v,{width:{ideal:1280},height:{ideal:960},resizeMode:{ideal:'none'}});
  return navigator.mediaDevices.getUserMedia({audio:false,video:v})
 };
 try{
  let s;
  try{s=await open(requested)}
  catch(e){
   if(key!==request)return;
   if(e.name==='NotAllowedError'||e.name==='SecurityError')throw e;
   if(!requested&&e.name!=='OverconstrainedError'&&e.name!=='TypeError')throw e;
   try{s=await open(requested?previous:'',true)}
   catch(err){
    if(!requested||!previous||key!==request||err.name==='NotAllowedError')throw err;
    s=await open('',true)
   }
   if(requested)note('已切回原镜头')
  }
  if(key!==request){stopStream(s);return}
  const track=s.getVideoTracks()[0];stream=s;video.srcObject=s;
  video.muted=true;video.playsInline=true;
  track.onended=()=>{if(key===request)error('取景已中断')};
  await video.play();if(key!==request)return;
  await Promise.race([wideZoom(track),new Promise(resolve=>setTimeout(resolve,430))]);if(key!==request)return;
  scanStart=time;camReady=true;lenses(track,key);
 }catch(e){
  if(key!==request)return;
  error(e.name==='NotAllowedError'||e.name==='SecurityError'?'请在浏览器中允许相机权限':e.name==='NotFoundError'?'未找到摄像头':'请先关闭其他占用相机的应用')
 }finally{clearTimeout(timeout)}
}
$('lens').onchange=e=>{if(e.target.value&&e.target.value!==deviceId)camera(e.target.value)};
$('auto').onclick=()=>{
 automatic=!automatic;$('auto').setAttribute('aria-pressed',String(automatic));
 flight=-1;autoStart=quad?time:-1;autoHits=0;toast=-30;sound('tap')
};
$('leave').onclick=()=>{paper();showLobby('桂花入笺')};
$('repick').onclick=$('pick').onclick=$('fromPhoto').onclick=()=>{$('file').value='';$('file').click()};
$('file').onchange=()=>{let f=$('file').files[0];if(!f)return;
 let img=new Image(),src=URL.createObjectURL(f);
 img.onload=()=>{URL.revokeObjectURL(src);modal.close();stopCamera();change('photo');sourcePhoto=img;detectionAt=-99;reveal()};
 img.onerror=()=>{URL.revokeObjectURL(src);error('请换用 JPG 或 PNG 图片')};img.src=src};
function dialog(id,title){
 modal.className=id==='cardPane'?'cards':'';put($('modalTitle'),title);
 document.querySelectorAll('.pane').forEach(el=>el.hidden=el.id!==id&&!(el.id==='tipsPane'&&(id==='helpPane')));
 if(!modal.open)modal.showModal()
}
function card(){
 const preview=$('enlarge').querySelector('img');
 if(!preview.hasAttribute('src'))preview.src=preview.dataset.src;
 $('direct').value=new URL('index.html',location.href).href;$('direct').hidden=true;put($('copyURL'),'复制体验链接');dialog('cardPane','八月桂花笺')}
$('copyURL').onclick=async()=>{
 let url=$('direct');
 try{await navigator.clipboard.writeText(url.value);put($('copyURL'),'链接已复制')}
 catch(e){url.hidden=false;url.focus();url.select();put($('copyURL'),'长按下方网址复制')}
};
if(!modal.showModal){
 modal.showModal=()=>{modal.setAttribute('open','');modal.style.display='block';modal.open=true};
 modal.close=()=>{modal.removeAttribute('open');modal.style.display='none';modal.open=false};
}
$('helpCard').onclick=card;
$('enlarge').onclick=()=>modal.classList.toggle('big');
$('close').onclick=()=>modal.close();
$('help').onclick=()=>dialog('helpPane','如何唤醒花神');
$('audio').onclick=()=>{
 audio=!audio;Chime.enable(audio);if(audio)sound('tap');
 $('audio').querySelector('use').setAttribute('href',audio?'#v-audio':'#v-mute');
 $('audio').title=audio?'关闭声音':'打开声音';$('audio').setAttribute('aria-label',$('audio').title)
};
modal.addEventListener('click',e=>{if(e.target===modal){let f=modal.getBoundingClientRect();if(e.clientX<f.left||e.clientX>f.right||e.clientY<f.top||e.clientY>f.bottom)modal.close()}});
$('reset').onclick=()=>{reset();if(mode==='paper')awaken();else sound('tap')};$('pour').onclick=teaTime;
$('shot').onclick=()=>{
 if(!actorSpot)return;sound('photo');
 let snap=document.createElement('canvas'),g=snap.getContext('2d');snap.width=scene.width;snap.height=scene.height;
 g.drawImage(scene,0,0);let z=clamp(min(W,H)*.046,16,33),v=new Date();g.scale(R,R);
 g.fillStyle='#fffbf1';g.fillRect(0,H-4*z,W,4*z);
 g.textAlign='center';g.fillStyle='#4e3223';g.font=z+'px Flora, serif';g.fillText(mode==='paper'?'桂花入笺':'十二花时  ·  桂花入笺',W/2,H-2.12*z);
 g.font=z*.75+'px serif';g.fillText([v.getFullYear(),String(v.getMonth()+1).padStart(2,'0'),String(v.getDate()).padStart(2,'0')].join('  /  '),W/2,H-.89*z);
 const data=snap.toDataURL('image/png');$('memory').src=data;$('savePhoto').href=data;dialog('photoPane','合影')
};
function pauseCamera(){
 Chime.clear();press=null;
 if(mode==='camera'&&(!selecting||camReady)){
  paper();selecting=false;showLobby('桂花入笺')
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseCamera();else lastTick=performance.now()});
addEventListener('pagehide',()=>{
 // Cancel even a pending permission request before the page enters the back/forward cache.
 if(selecting||stream||mode==='camera'){paper();selecting=false;showLobby('桂花入笺')}
 Chime.clear();
});
let inLobby=true,selecting=false;
function showLobby(title,body=''){
 inLobby=true;world.classList.add('lobby');
 if(modal.open)modal.close();
 $('welcome').hidden=false;$('goCam').disabled=$('goPaper').disabled=false;
 $('pick').hidden=false;$('usePaper').hidden=$('pairAgain').hidden=true;
 put($('camText'),'开启相机');
 put($('pairTitle'),title);put($('pairSub'),body)
}
function mobileError(msg){
 paper();selecting=false;
 showLobby('桂花入笺',msg);
 if(!msg.includes('JPG'))put($('camText'),'重开相机')
}
function reveal(){
 inLobby=false;selecting=false;world.classList.remove('lobby');
 $('welcome').hidden=true;scanStart=time;
}
async function enterSolo(useCamera){
 if(selecting)return;
 if(!useCamera){paper();reveal();awaken();return}
 selecting=true;$('goCam').disabled=true;put($('camText'),'正在开启相机');
 const started=camera(),key=request;
 // Let visitors retry by gesture if an embedded browser ignores the automatic prompt.
 const manualRetry=setTimeout(()=>{
  if(key!==request||!selecting||camReady)return;
  put($('camText'),'轻点开启相机');$('goCam').disabled=false;
  if(inWeChat)put($('pairSub'),'也可点右上角「···」，在浏览器中打开')
 },4200);
 await started;clearTimeout(manualRetry);
 if(key!==request||!selecting)return;
 if(camReady)reveal()
}
function choosePaper(){
 if(modal.open)modal.close();
 
 // Invalidate a pending permission request. A late stream will stop itself.
 selecting=false;
 enterSolo(false)
}

$('goCam').onclick=()=>{
 if(selecting){stopCamera();selecting=false}
 put($('pairSub'),'');sound('tap');enterSolo(true)
};
$('goPaper').onclick=$('usePaper').onclick=()=>{sound('tap');choosePaper()};
put($('pairAgain'),'召唤花神');$('pairAgain').onclick=awaken;
function start(){
 if(document.hidden)return;
 document.removeEventListener('visibilitychange',start);
 lastTick=performance.now();showLobby('桂花入笺');
 window.finishBoot();requestAnimationFrame(loop);
 const mobile=/Android|iPhone|iPod|iPad|Mobile|HarmonyOS|OpenHarmony|HUAWEI/i.test(navigator.userAgent)
    || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
    || (navigator.maxTouchPoints>0 && matchMedia('(pointer: coarse)').matches);
 if(mobile)enterSolo(true);
 setTimeout(()=>{if(inLobby||mode==='paper')fullCard()},mobile?1600:0);
}
if(document.hidden)document.addEventListener('visibilitychange',start);
else start();
})();
