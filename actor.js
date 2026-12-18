/* Flower portrait with a fixed gaze and a separate closed-eye frame. */
(() => {
 'use strict';
 let portrait=null, blink=null, retrying=false, skin=null,failed=false;
 function mount(url,closed){
  const frame=new Image();
  frame.onload=()=>{blink=frame};
  frame.src=closed;
  const img=new Image();
  img.onload=()=>{portrait=img};
  img.onerror=backup;
  img.src=url;
 }
 // The portrait is in the same HTML response. Only request the standalone
 // copy if that response was interrupted before the portrait arrived.
 function backup(){
  if(portrait||retrying)return;
  retrying=true;
  const img=new Image();
  const timer=setTimeout(done,7000);
  function done(){
   clearTimeout(timer);img.onload=img.onerror=null;retrying=false
  }
  img.onload=()=>{portrait=img;done()};
  img.onerror=done;
  img.src='assets/img_kid7.png'
 }
 // Only the head and the supporting hand lean. The cup stays anchored.
 // Keep the open and closed poses cached, with no pointer-dependent gaze.
 function makeSkin(){
  const temp=document.createElement('canvas');
  temp.width=256;temp.height=328;
  const g=temp.getContext('2d',{willReadFrequently:true});
  g.drawImage(portrait,0,0);
  const open=g.getImageData(0,0,256,328);
  if(blink)g.drawImage(blink,84,136,104,40);
  const shut=g.getImageData(0,0,256,328);
  const out=g.createImageData(256,328);
  const smooth=k=>{k=Math.min(1,Math.max(0,k));return k*k*(3-2*k)};
  const weight=new Float32Array(256*220);
  for(let y=0;y<220;y++)for(let x=0;x<256;x++){
   const cheek=smooth((x-145)/18)*smooth((204-x)/23)*smooth((205-y)/23);
   weight[y*256+x]=Math.max(1-smooth((y-165)/55),cheek);
  }
  let last=-1,wasClosed=false;
  return (amount,closed)=>{
   if(last===amount&&closed===wasClosed)return temp;
   last=amount;wasClosed=closed;
   const buf=closed?shut.data:open.data, dst=out.data;
   dst.set(buf);
   const angle=amount*.109, a=Math.cos(angle)-1,b=Math.sin(angle);
   for(let y=0;y<220;y++)for(let x=0;x<256;x++){
    const i=256*y+x,r=weight[i],offset=i*4;
    const u=x+r*((x-136)*a+(y-177)*b), v=y+r*((y-177)*a-(x-136)*b);
    if(u<0||v<0||u>=255){dst[offset+3]=0;continue}
    const ix=u|0,iy=v|0,dx=u-ix,dy=v-iy,p=(iy*256+ix)*4,q=p+1024;
    const m0=(1-dx)*(1-dy)*buf[p+3],m1=dx*(1-dy)*buf[p+7],
          m2=(1-dx)*dy*buf[q+3],m3=dx*dy*buf[q+7],alpha=m0+m1+m2+m3;
    dst[offset+3]=alpha;
    if(alpha>.5)for(let k=0;k<3;k++)dst[offset+k]=(buf[p+k]*m0+buf[p+4+k]*m1+buf[q+k]*m2+buf[q+4+k]*m3)/alpha;
   }
   g.putImageData(out,0,0);
   return temp;
  };
 }
 function draw(ctx,closed,lean){
  if(!portrait)return;
  if(lean>0&&!failed){
   try{
    if(!skin)skin=makeSkin();
    ctx.drawImage(skin(lean,closed),0,0);return
   }catch(_){failed=true}
  }
  ctx.drawImage(portrait,0,0,256,328);
  if(closed&&blink)ctx.drawImage(blink,84,136,104,40)
 }
 setTimeout(backup,6500);
 window.FlowerActor=Object.freeze({mount,backup,draw,get ready(){return !!portrait}});
})();
