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
    let done=false;
    wrap.dataset.kind=pick.kind;
    wrap.dataset.mobile=pick.mobile?'1':'0';
    wrap.style.backgroundImage='url("'+pick.poster+'")';
    v.poster=pick.poster;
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
    }
    function sync(){
      if(done)return;
      if(modal.hidden){
        if(v.dataset.started)stop();
        return;
      }
      wrap.hidden=false;
      if(reduce)return;
      if(!v.getAttribute('src')){v.src=pick.src;}
      v.dataset.started='1';
      const p=v.play();
      if(p&&p.catch)p.catch(function(){});
    }
    const obs=new MutationObserver(sync);
    obs.observe(modal,{attributes:true,attributeFilter:['hidden']});
    api.stop=stop;
    sync();
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init);
  else init();
})(typeof window!=='undefined'?window:null);
