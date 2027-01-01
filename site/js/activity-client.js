// Сводка для своего сервера передаётся рядом с координатами, но не в публичном присутствии.
// Каждый запуск открывает свой сеанс. Личность и длительность определяет сервер.
(function(root){
  'use strict';
  const q=new URLSearchParams(location.search);
  const sid=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('');
  const steps=new Set(),allowedSteps=new Set(['start','route','choice','finish']);
  const tagged=s=>/(?:^|[-_])(?:qa|test|e2e|dev|smoke|perf|playwright|autotest)(?:$|[-_])/i.test(s||'');
  const auto=navigator.webdriver===true||q.get('staff')==='1'||q.get('test')==='1'||
    ['from','utm_source','utm_campaign'].some(k=>tagged(q.get(k)));
  let qa=q.get('qa')==='1';
  try{
    if(q.get('qa')==='0')localStorage.removeItem('zk.qa');
    else if(qa)localStorage.setItem('zk.qa','1');
    else qa=localStorage.getItem('zk.qa')==='1';
  }catch(_){} // В приватном режиме переключатель работает хотя бы в текущей вкладке.
  root.addEventListener('storage',e=>{if(e.key==='zk.qa')qa=e.newValue==='1';});

  // Не записываем реферер, код частного приглашения, произвольную строку запуска или UTM с адресом.
  const code=s=>s&&/^[a-z][a-z0-9_-]{1,47}$/i.test(s)&&!/(?:\d{7}|[a-f\d]{16}|^(?:ref|r|st)_)/i.test(s)?s.toLowerCase():'';
  const tag=code(q.get('from'))||code(q.get('utm_source')),campaign=code(q.get('utm_campaign'));
  function source(){
    const tg=root.zkTg;
    if(tg?.on){
      const start=tg.startParam;
      if(/^st_[a-f0-9]{16}$/i.test(start))return 'tg:evening';
      if(/^(?:ref|r)_/.test(start))return 'ref';
      const label=code(start);
      return label?'tg:'+label:'tg';
    }
    if(tag||campaign){
      const src='web:'+(tag||'campaign');
      return campaign&&src.length+1+campaign.length<=64?src+':'+campaign:src;
    }
    if(/^[a-f0-9]{16}$/.test(q.get('table')||''))return 'web:evening';
    return /^(?:r_[a-f0-9]{10}|ref_\d{3,15})$/.test(q.get('ref')||'')?'ref':'web';
  }

  let inputAt=-Infinity;
  function note(e){
    if(e.isTrusted&&!document.hidden)inputAt=performance.now();
  }
  for(const type of ['pointerdown','keydown','touchstart','wheel','click']){
    root.addEventListener(type,note,{capture:true,passive:true});
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)inputAt=-Infinity;});

  const open=id=>document.getElementById(id)?.hidden===false;
  function storyCode(){
    if(open('arrivalIntroModal')&&open('arrivalStory'))return 'resident';
    if(open('yardModal'))return 'foreignyard';
    if(open('eveningMatchModal'))return 'eveningmatch';
    if(open('entranceStoryModal'))return 'entrance';
    if(open('socialModal')&&document.getElementById('socialModal').classList?.contains('in-duet'))return 'duet';
    if(open('cafeStoryModal')||open('socialModal')&&document.querySelector('#socialModal .cafe-story-table[open]')){
      const kind=root.cityCafeStories?.venueStory(interior?.name);
      return kind==='wedding'||kind==='phone'?kind:'cafe';
    }
    if(open('chatModal')&&typeof chatNpc!=='undefined'&&chatNpc?.residentMeet)return 'resident';
    if(typeof SIT!=='undefined'&&SIT.card){
      if(SIT.card.s?.def?.id==='firstNeighbor')return 'neighbor';
      if(['bauman','yards','statue'].includes(SIT.card.starter))return SIT.card.starter;
    }
    const sit=typeof sitActive==='function'&&sitActive('story');
    if(sit&&['chat','ask','go','inside'].includes(sit.phase)&&['plates','clofelin'].includes(sit.id))return sit.id;
    return '';
  }
  function stageOf(story){
    if(open('loginModal'))return 'account';
    if(open('shopModal'))return 'payment';
    if(open('arrivalIntroModal')){
      if(open('arrivalStory'))return 'story';
      return open('arrivalRoutesStage')?'route':'welcome';
    }
    if(open('profileModal')||open('howtoModal'))return 'welcome';
    if(open('chatPanel')||open('socialModal')&&!story)return 'chat';
    if(open('chatModal'))return 'npc';
    if(open('routeModal'))return 'route';
    if(story)return 'story';
    if(scene==='interior')return 'venue';
    if(player.vehicle||player.bus)return 'transport';
    return player.navDest?'route':'city';
  }
  function publicVenue(){
    if(scene!=='interior'||!interior)return null;
    const {room,kind,name}=interior;
    if(!room||kind==='home'||!room.startsWith('v1:'+kind+':')||!root.VenueRoom?.bounds(room))return null;
    if(typeof name!=='string'||!name.trim()||name.length>90||/[@<>/\\\u0000-\u001f]|\d{6}|https?:/i.test(name))return null;
    return {kind,name:name.trim()};
  }
  let last='',lastAt=-Infinity;
  function take(force=false){
    try{
      const now=performance.now(),started=typeof gameStarted!=='undefined'&&gameStarted;
      const active=!!started&&!document.hidden&&now-inputAt<60000;
      const story=started?storyCode():'',stage=started?stageOf(story):'welcome';
      const venue=started?publicVenue():null,src=source(),test=auto||qa||tagged(root.zkTg?.startParam);
      const key=[active,stage,story,venue?.kind,venue?.name,src,test,steps.size].join('|');
      if(!force&&last===key&&now-lastAt<5000)return;
      last=key;lastAt=now;
      return {sid,active,stage,venue,story,src,test,steps:[...steps]};
    }catch(_){return undefined;} // Сбой счётчика не должен останавливать игру и сеть.
  }
  root.cityActivity={take,source,step(s){if(allowedSteps.has(s))steps.add(s);}};
})(window);
