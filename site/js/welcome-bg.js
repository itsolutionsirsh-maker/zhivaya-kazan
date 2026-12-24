// Живой видеофон экрана входа: днём (06:00–18:59 МСК) — день, иначе — вечер; desktop 16:9 / mobile 9:16.
(function(root){
  'use strict';
  function mskHour(d){
    try{
      const h=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hour:'2-digit',hourCycle:'h23'}).format(d||new Date());
      const n=parseInt(h,10);
      if(n>=0&&n<24)return n;
    }catch(e){}
    const t=(d||new Date()).getTime();
    return Math.floor(((t/3600000)+3)%24+24)%24;
  }
  function isMobileViewport(win){
    const w=win||root;
    if(!w)return false;
    try{
      if(w.innerWidth&&w.innerHeight)return w.innerHeight>w.innerWidth&&w.innerWidth<=820;
      if(w.matchMedia)return w.matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
    }catch(e){}
    return false;
  }
  function pickWelcomeVideo(d,mobile){
    const h=mskHour(d);
    const k=(h>=6&&h<19)?'day':'night';
    const suf=mobile?'-mobile':'';
    return {
      kind:k,
      mobile:!!mobile,
      src:'img/video/welcome-'+k+suf+'.mp4',
      poster:'img/video/welcome-'+k+suf+'.webp'
    };
  }
  const api={mskHour:mskHour,isMobileViewport:isMobileViewport,pickWelcomeVideo:pickWelcomeVideo};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(!root||!root.document)return;
  root.WelcomeBg=api;
  const doc=root.document;
  function init(){
    const modal=doc.getElementById('profileModal');
    const v=doc.getElementById('welcomeBgVideo');
    const wrap=doc.getElementById('welcomeBg');
    if(!modal||!v||!wrap)return;
    const pick=pickWelcomeVideo(new Date(),isMobileViewport(root));
    const trailer=doc.getElementById('cityTrailerModal');
    const rev=pick.kind==='night'?'?v=rt1':'';
    let done=false,shown=false;
    wrap.dataset.kind=pick.kind;
    wrap.dataset.mobile=pick.mobile?'1':'0';
    wrap.hidden=true;
    // Не запускаем видео повторно через autoplay, пока открыта другая сцена.
    v.autoplay=false;
    const reduce=root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function markReady(){v.classList.add('is-ready');}
    v.addEventListener('loadeddata',markReady,{once:true});
    v.addEventListener('canplay',markReady,{once:true});
    function stop(){
      if(done)return;
      done=true;
      try{v.pause();}catch(e){}
      v.removeAttribute('src');
      try{v.load();}catch(e){}
      wrap.hidden=true;
      obs.disconnect();
      doc.removeEventListener('visibilitychange',sync);
    }
    function sync(){
      if(done)return;
      if(modal.hidden){
        if(shown)stop();
        return;
      }
      if(!shown){
        shown=true;
        wrap.style.backgroundImage='url("'+pick.poster+rev+'")';
        wrap.hidden=false;
      }
      if(reduce)return;
      if(doc.hidden||trailer?.open){
        v.pause();
        return;
      }
      if(!v.getAttribute('src'))v.src=pick.src+rev;
      const p=v.play();
      if(p&&p.catch)p.catch(function(){});
    }
    const obs=new MutationObserver(sync);
    obs.observe(modal,{attributes:true,attributeFilter:['hidden']});
    if(trailer)obs.observe(trailer,{attributes:true,attributeFilter:['open']});
    doc.addEventListener('visibilitychange',sync);
    api.stop=stop;
    sync();
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init);
  else init();
})(typeof window!=='undefined'?window:null);
