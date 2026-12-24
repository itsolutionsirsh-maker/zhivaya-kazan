// Приветственное видео-интро Казани, 3 живых маршрута, «Пульс Казани» и блок «Кто рядом».
(function(root){
  'use strict';
  const INTRO_KEY='zk.introSeen.v1';
  const BAUMAN_LL=[55.7916,49.1135];
  const STATUE_LL=[55.7924,49.1118];

  function isMobileViewport(win){
    const w=win||root;
    if(!w)return false;
    try{
      if(w.innerWidth&&w.innerHeight)return w.innerHeight>w.innerWidth&&w.innerWidth<=820;
      if(w.matchMedia)return w.matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
    }catch(e){}
    return false;
  }

  function pickIntroVideo(mobile){
    const suf=mobile?'-mobile':'';
    return {
      mobile:!!mobile,
      src:'img/video/arrival-intro'+suf+'.mp4',
      poster:'img/video/arrival-intro'+suf+'.webp'
    };
  }

  function formatPulseText(data){
    const n=Math.max(0,Number(data&&data.online)||0);
    if(n>0){
      const hot=Array.isArray(data.hotspots)&&data.hotspots[0]&&data.hotspots[0].name;
      const people=n===1?'1 игрок':(n>=2&&n<=4?n+' игрока':n+' игроков');
      return hot?('В городе сейчас: '+people+' · '+hot):('В городе сейчас: '+people+' · живой центр Казани');
    }
    return 'Казань на связи · Баумана, Кремль и дворы открыты';
  }

  function formatHudPulse(n){
    const cnt=Math.max(0,Number(n)||0);
    return cnt>0?(cnt+' в городе'):'Кто рядом';
  }

  function peerCoords(p){
    const pr=p&&p.presence;
    if(!pr||!Number.isFinite(pr.x)||!Number.isFinite(pr.y))return null;
    return {x:pr.x,y:pr.y,room:pr.room||'',name:(p.profile&&p.profile.name)||pr.name||'Игрок'};
  }

  function nearbyPeers(peersList,me){
    if(!Array.isArray(peersList)||!me)return [];
    const out=[];
    for(const p of peersList){
      const c=peerCoords(p);
      if(!c)continue;
      const d=Math.hypot(c.x-me.x,c.y-me.y);
      out.push({name:c.name,x:c.x,y:c.y,room:c.room,dist:Math.round(d)});
    }
    out.sort((a,b)=>a.dist-b.dist);
    return out;
  }

  const api={
    INTRO_KEY:INTRO_KEY,
    isMobileViewport:isMobileViewport,
    pickIntroVideo:pickIntroVideo,
    formatPulseText:formatPulseText,
    formatHudPulse:formatHudPulse,
    nearbyPeers:nearbyPeers
  };
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(!root||!root.document)return;
  root.CityPulse=api;

  const doc=root.document;
  let lastPulse={online:0,hotspots:[],events:0};
  let introTimer=null;

  function introSeen(){
    try{return localStorage.getItem(INTRO_KEY)==='1';}catch(e){return false;}
  }
  function markIntroSeen(){
    try{localStorage.setItem(INTRO_KEY,'1');}catch(e){}
  }

  function stopIntroVideo(v){
    if(!v)return;
    try{v.pause();}catch(e){}
    v.removeAttribute('src');
    try{v.load();}catch(e){}
  }

  function closeIntro(){
    const modal=doc.getElementById('arrivalIntroModal');
    const v=doc.getElementById('arrivalIntroVideo');
    clearTimeout(introTimer);
    stopIntroVideo(v);
    markIntroSeen();
    if(modal)modal.hidden=true;
    if(typeof root.player==='object'&&root.player)root.player.busy=false;
  }

  function showIntroRoutes(){
    const stage=doc.getElementById('arrivalVideoStage');
    const routes=doc.getElementById('arrivalRoutesStage');
    const v=doc.getElementById('arrivalIntroVideo');
    clearTimeout(introTimer);
    stopIntroVideo(v);
    if(stage)stage.hidden=true;
    if(routes)routes.hidden=false;
  }

  function goToLL(ll,label){
    if(typeof root.llToXY==='function'&&typeof root.walkTo==='function'){
      const xy=root.llToXY(ll);
      if(xy&&Number.isFinite(xy[0])&&Number.isFinite(xy[1])){
        root.walkTo(xy[0],xy[1]);
        if(typeof root.setHint==='function'&&label)root.setHint(label);
        return true;
      }
    }
    return false;
  }

  function chooseRoute(kind){
    closeIntro();
    if(kind==='bauman'){
      const live=nearbyPeers(root.Net&&root.Net.peers,root.player);
      if(live.length&&typeof root.walkTo==='function'){
        root.walkTo(live[0].x,live[0].y);
        if(typeof root.setHint==='function')root.setHint('Идём к '+live[0].name+' ('+live[0].dist+' м)');
        if(typeof root.addEvent==='function')root.addEvent('Маршрут к живому игроку: '+live[0].name,'say');
      }else{
        goToLL(BAUMAN_LL,'Идём на улицу Баумана — сердце Казани. Нажмите «Кто рядом», чтобы видеть игроков.');
        if(typeof root.addEvent==='function')root.addEvent('Вы выбрали маршрут на Баумана — центр живой Казани.','say');
      }
    }else if(kind==='yards'){
      const btn=doc.getElementById('territoryBtn');
      if(btn&&!btn.hidden){
        btn.click();
      }else{
        if(typeof root.setHint==='function')root.setHint('Дворы и районы открыты — выбирайте свой район в меню.');
      }
      if(typeof root.addEvent==='function')root.addEvent('Дворы и районы Казани открыты с первого дня.','say');
    }else if(kind==='statue'){
      goToLL(STATUE_LL,'Улица Баумана — здесь ставят именные статуи игроков.');
      const stBtn=doc.getElementById('statueBtn');
      if(stBtn&&!stBtn.hidden){
        setTimeout(()=>{try{stBtn.click();}catch(e){}},350);
      }
      if(typeof root.addEvent==='function')root.addEvent('Цель: собрать имя в городе и поставить свою статую в Казани.','say');
    }
  }

  function openIntro(force){
    if(!force&&introSeen())return false;
    const modal=doc.getElementById('arrivalIntroModal');
    const stage=doc.getElementById('arrivalVideoStage');
    const routes=doc.getElementById('arrivalRoutesStage');
    const v=doc.getElementById('arrivalIntroVideo');
    if(!modal||!stage||!routes||!v)return false;
    markIntroSeen();
    modal.hidden=false;
    if(typeof root.player==='object'&&root.player)root.player.busy=true;
    const reduce=root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce){
      stage.hidden=true;
      routes.hidden=false;
      return true;
    }
    const pick=pickIntroVideo(isMobileViewport(root));
    stage.hidden=false;
    routes.hidden=true;
    v.poster=pick.poster;
    v.src=pick.src;
    v.currentTime=0;
    v.onended=showIntroRoutes;
    v.onerror=showIntroRoutes;
    clearTimeout(introTimer);
    introTimer=setTimeout(showIntroRoutes,14500);
    const p=v.play();
    if(p&&p.catch)p.catch(()=>{});
    return true;
  }

  function renderPulseUI(){
    const peersCnt=Array.isArray(root.Net&&root.Net.peers)?root.Net.peers.length:0;
    const online=Math.max(lastPulse.online||0,peersCnt>0?peersCnt+1:0);
    const merged={online:online,hotspots:lastPulse.hotspots||[],events:lastPulse.events||0};
    const wEl=doc.getElementById('welcomePulseText');
    if(wEl)wEl.textContent=formatPulseText(merged);
    const hudLbl=doc.getElementById('cityPulseLabel');
    if(hudLbl)hudLbl.textContent=formatHudPulse(online);
  }

  function renderNearbyModal(){
    const listEl=doc.getElementById('nearbyPlayersList');
    const sumEl=doc.getElementById('nearbyPulseSummary');
    if(!listEl||!sumEl)return;
    const peers=nearbyPeers(root.Net&&root.Net.peers,root.player);
    const online=Math.max(lastPulse.online||0,peers.length>0?peers.length+1:0);
    sumEl.textContent=formatPulseText({online:online,hotspots:lastPulse.hotspots||[]});
    listEl.innerHTML='';
    if(peers.length){
      for(const p of peers.slice(0,12)){
        const row=doc.createElement('div');
        row.className='nearby-peer-row';
        const info=doc.createElement('div');
        info.className='nearby-peer-info';
        const nm=doc.createElement('b');
        nm.textContent=p.name;
        const meta=doc.createElement('small');
        meta.textContent=p.room?(p.room+' · '+p.dist+' м'):(p.dist+' м от вас');
        info.append(nm,meta);
        const go=doc.createElement('button');
        go.type='button';
        go.className='btn primary';
        go.textContent='Подойти';
        go.addEventListener('click',()=>{
          const m=doc.getElementById('nearbyPlayersModal');
          if(m)m.hidden=true;
          if(typeof root.player==='object'&&root.player)root.player.busy=false;
          if(typeof root.walkTo==='function')root.walkTo(p.x,p.y);
          if(typeof root.setHint==='function')root.setHint('Идём к '+p.name+' ('+p.dist+' м)');
        });
        row.append(info,go);
        listEl.append(row);
      }
    }else{
      const empty=doc.createElement('p');
      empty.className='nearby-empty';
      empty.textContent='Сейчас рядом пока тихо — вы первый в этом районе. Загляните на Баумана, откройте свой двор или позовите друга.';
      listEl.append(empty);
    }
  }

  function openNearbyModal(){
    const m=doc.getElementById('nearbyPlayersModal');
    if(!m)return;
    fetchPulse().finally(()=>{
      renderNearbyModal();
      m.hidden=false;
      if(typeof root.player==='object'&&root.player)root.player.busy=true;
    });
  }

  function closeNearbyModal(){
    const m=doc.getElementById('nearbyPlayersModal');
    if(m)m.hidden=true;
    if(typeof root.player==='object'&&root.player)root.player.busy=false;
  }

  function fetchPulse(){
    if(typeof fetch!=='function')return Promise.resolve(lastPulse);
    return fetch('api.php?a=pulse',{cache:'no-store'})
      .then(r=>r.ok?r.json():null)
      .then(d=>{
        if(d&&d.ok){lastPulse={online:Number(d.online)||0,hotspots:Array.isArray(d.hotspots)?d.hotspots:[],events:Number(d.events)||0};}
        renderPulseUI();
        return lastPulse;
      })
      .catch(()=>{renderPulseUI();return lastPulse;});
  }

  function init(){
    const skipBtn=doc.getElementById('arrivalSkipBtn');
    const toRoutesBtn=doc.getElementById('arrivalToRoutesBtn');
    const routesCloseBtn=doc.getElementById('arrivalRoutesClose');
    if(skipBtn)skipBtn.addEventListener('click',showIntroRoutes);
    if(toRoutesBtn)toRoutesBtn.addEventListener('click',showIntroRoutes);
    if(routesCloseBtn)routesCloseBtn.addEventListener('click',closeIntro);
    for(const b of doc.querySelectorAll('[data-arrival-route]')){
      b.addEventListener('click',()=>chooseRoute(b.dataset.arrivalRoute));
    }
    const pulseBtn=doc.getElementById('cityPulseBtn');
    const nearbyClose=doc.getElementById('nearbyPlayersClose');
    const nearbyBauman=doc.getElementById('nearbyGoBauman');
    const nearbyYards=doc.getElementById('nearbyOpenYards');
    if(pulseBtn)pulseBtn.addEventListener('click',openNearbyModal);
    if(nearbyClose)nearbyClose.addEventListener('click',closeNearbyModal);
    if(nearbyBauman)nearbyBauman.addEventListener('click',()=>{closeNearbyModal();chooseRoute('bauman');});
    if(nearbyYards)nearbyYards.addEventListener('click',()=>{closeNearbyModal();chooseRoute('yards');});
    doc.addEventListener('keydown',e=>{
      if(e.key!=='Escape')return;
      const nm=doc.getElementById('nearbyPlayersModal');
      if(nm&&!nm.hidden){closeNearbyModal();return;}
      const im=doc.getElementById('arrivalIntroModal');
      if(im&&!im.hidden){
        const stage=doc.getElementById('arrivalVideoStage');
        if(stage&&!stage.hidden)showIntroRoutes();else closeIntro();
      }
    });
    fetchPulse();
    setInterval(()=>{if(!doc.hidden)fetchPulse();},25000);
    setInterval(renderPulseUI,4000);
  }

  api.openIntro=openIntro;
  api.closeIntro=closeIntro;
  api.showIntroRoutes=showIntroRoutes;
  api.openNearbyModal=openNearbyModal;
  api.fetchPulse=fetchPulse;

  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init);
  else init();
})(typeof window!=='undefined'?window:null);
