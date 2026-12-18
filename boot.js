(function(){
 var el=document.getElementById('loading'),slow=document.getElementById('slow');
 var field=slow.querySelector('input');
 field.value=location.href;
 var timer=setTimeout(function(){offerRetry(false)},6500);
 function offerRetry(error){
   if(el.hidden)return;
   clearTimeout(timer);
   slow.hidden=false;
   document.getElementById('waiting').textContent=error?'花笺未能展开':'加载有点慢';
   if(/MicroMessenger/i.test(navigator.userAgent)){
     document.getElementById('openHint').hidden=false;
   }
 }
 window.addEventListener('error',function(event){if(event.message)offerRetry(true)});
 window.finishBoot=function(){clearTimeout(timer);el.hidden=true};
 document.getElementById('reload').onclick=function(){
   var url=new URL(location.href);
   url.searchParams.set('retry',String(Date.now()));
   location.replace(url.href);
 };
 field.onclick=function(){this.select()};
})();
