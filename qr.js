(()=>{
'use strict';
const $=id=>document.getElementById(id);
const field=$('address'), panel=$('ready'), notice=$('notice'), code=$('code');
function reset(){
 panel.hidden=true;notice.textContent='';
 $('save').removeAttribute('href');
}
function show(){
 reset();
 let u;
 try{u=new URL(field.value.trim())}catch(_){}
 if(!u||u.protocol!=='https:'||u.username||u.password){
  notice.textContent='请填入公开的 HTTPS 体验页网址';return
 }
 if(u.hash.startsWith('#join=') || /\/(?:qr\.html|desk|card\.html|print\.pdf)$/.test(u.pathname)){
  notice.textContent='请填写游客入口 index.html 的地址';return
 }
 try{
  drawPairQR(code,u.href);
  $('target').textContent=u.href;
  $('save').href=code.toDataURL('image/png');
  panel.hidden=false
 }catch(_){notice.textContent='请使用较短的体验页网址'}
}
field.addEventListener('input',reset);
$('entry').onsubmit=e=>{e.preventDefault();show()};
if(location.protocol==='https:'){
 field.value=new URL('index.html',location.href).href;
 show()
}else notice.textContent='部署好网站后，把体验页的 HTTPS 网址粘贴到上面。';
})();
