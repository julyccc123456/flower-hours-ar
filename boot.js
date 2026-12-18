(function(){
 var el=document.getElementById('loading'),slow=document.getElementById('slow');
 slow.querySelector('input').value=location.href;
 window.offerRetry=function(error){
   if(el.hidden)return;
   slow.hidden=false;
   document.getElementById('waiting').textContent=error?'花笺未能展开':'仍在加载花笺';
 };
 setTimeout(function(){window.offerRetry(false)},12000);
 document.getElementById('reload').onclick=function(){location.reload()};
 slow.querySelector('input').onclick=function(){this.select()};
})();
