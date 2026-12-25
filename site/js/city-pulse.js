// Приветственное видео-интро Казани, 3 живых маршрута, «Пульс Казани» и блок «Кто рядом».
(function(root){
  'use strict';
  const INTRO_KEY='zk.introSeen.v1';
  const GRACE_MS=180000; // 3 минуты без случайных ссор и звонков мошенников для новичка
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

  function fmtPeople(n){
    const k=n%100;
    if(k>=11&&k<=14)return n+' игроков';
    const r=n%10;
    if(r===1)return n+' игрок';
    if(r>=2&&r<=4)return n+' игрока';
    return n+' игроков';
  }

  function formatPulseText(data){
    const n=Math.max(0,Number(data&&data.online)||0);
    if(n>0){
      const hot=Array.isArray(data.hotspots)&&data.hotspots[0]&&data.hotspots[0].name;
      const people=fmtPeople(n);
      return hot?('В городе сейчас: '+people+' · '+hot):('В городе сейчас: '+people+' · живой центр Казани');
    }
    const today=Math.max(0,Number(data&&data.today)||0);
    const events=Math.max(0,Number(data&&data.events)||0);
    if(today>0){
      return 'Сегодня в Казани: '+fmtPeople(today)+(events>0?' · событий: '+events:' · Баумана и Кремль открыты');
    }
    if(events>0){
      return 'Казань на связи · событий сегодня: '+events+' · Баумана и дворы открыты';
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
  let lastPulse={online:0,hotspots:[],events:0,today:0};
  let introTimer=null;
  let graceUntil=Date.now()+GRACE_MS;

  function markNewcomerEntry(){
    graceUntil=Date.now()+GRACE_MS;
    root.zkNewcomerStartAt=Date.now();
  }
  function inGracePeriod(){
    return Date.now()<graceUntil;
  }
  root.zkGraceActive=inGracePeriod;
  root.zkMarkEntry=markNewcomerEntry;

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

  // player объявлен как const в main.js — он есть в общей области скриптов, но не в window.
  function gamePlayer(){
    try{if(typeof player!=='undefined'&&player&&typeof player==='object')return player;}catch(e){}
    if(root.player&&typeof root.player==='object')return root.player;
    return null;
  }

  function showRewardToast(money,fame){
    const parts=[];
    if(money)parts.push('+'+money+' ₽');
    if(fame)parts.push('+'+fame+' известности');
    if(!parts.length)return;
    let el=doc.getElementById('zkRewardToast');
    if(!el){
      el=doc.createElement('div');
      el.id='zkRewardToast';
      el.setAttribute('role','status');
      el.style.cssText='position:fixed;left:50%;top:14%;transform:translate(-50%,-12px) scale(.92);z-index:2147483000;background:linear-gradient(135deg,#0B7A3B,#12A150);color:#fff;font:800 20px/1.25 system-ui,sans-serif;padding:12px 20px;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.35);border:2px solid rgba(255,255,255,.85);pointer-events:none;opacity:0;transition:opacity .25s,transform .25s;text-align:center;max-width:90vw';
      doc.body.appendChild(el);
    }
    el.textContent='🎉 '+parts.join(' · ');
    clearTimeout(showRewardToast._t);
    requestAnimationFrame(()=>{el.style.opacity='1';el.style.transform='translate(-50%,0) scale(1)';});
    showRewardToast._t=setTimeout(()=>{el.style.opacity='0';el.style.transform='translate(-50%,-12px) scale(.92)';},3400);
  }

  function grantStarterReward(money,fame,mood,why){
    const p=gamePlayer();
    if(p){
      if(money)p.money=(Number(p.money)||0)+money;
      if(mood)p.mood=Math.min(100,(Number(p.mood)||70)+mood);
    }
    if(fame){
      if(root.cityFame&&typeof root.cityFame.add==='function'){
        try{root.cityFame.add(fame,false);}catch(e){if(p)p.fame=(Number(p.fame)||0)+fame;}
      }else if(p){
        p.fame=(Number(p.fame)||0)+fame;
      }
    }
    try{if(typeof updateHud==='function')updateHud();}catch(e){}
    try{if(typeof root.uiUpdateHud==='function')root.uiUpdateHud();}catch(e){}
    try{if(typeof saveState==='function')saveState();}catch(e){}
    showRewardToast(money,fame);
    if(typeof root.addEvent==='function'&&why)root.addEvent(why,'say');
  }

  // ---------- стартовые маршруты: цепочка из 3 шагов ----------
  const PLACES={
    bauman:{ll:BAUMAN_LL,label:'Улица Баумана'},
    embankment:{ll:[55.80384,49.12277],label:'Кремлёвская набережная'},
    kremlin:{ll:[55.79837,49.10524],label:'Казанский Кремль и Кул-Шариф'},
    akbars:{ll:[55.82115,49.16050],label:'Ак Барс Арена'},
    oldtatar:{ll:[55.77890,49.11360],label:'Старо-Татарская слобода'},
    kaban:{ll:[55.77613,49.12374],label:'Озеро Кабан'},
    metro:{ll:[55.79580,49.10780],label:'Метро «Кремлёвская»'},
    rink:{ll:[55.79479,49.11859],label:'Каток на Чёрном озере'}
  };

  const STARTER_STEPS={
    statue:{
      title:'🏛 Путь к своей статуе',
      2:{icon:'🌊',title:'Путь к своей статуе · шаг 2/3',
        text:'Город запоминает тех, кто бывает на его главных местах. Выйдите на Кремлёвскую набережную, к Кремлю или на Ак Барс Арену и осмотритесь.',
        choices:[
          {t:'🌊 Кремлёвская набережная: встретить компанию (+12 известности, +200 ₽)',primary:true,place:'embankment',vibe:'embankfriends',money:200,fame:12,mood:8,why:'Путь к статуе, шаг 2: Кремлёвская набережная'},
          {t:'🕌 К Казанскому Кремлю и Кул-Шарифу (+12 известности, +200 ₽)',place:'kremlin',vibe:'kremlin',money:200,fame:12,mood:8,why:'Путь к статуе, шаг 2: Казанский Кремль'},
          {t:'🏟 На Ак Барс Арену в вечер матча (+12 известности, +200 ₽)',place:'akbars',vibe:'akbars',money:200,fame:12,mood:8,why:'Путь к статуе, шаг 2: Ак Барс Арена'}
        ]},
      3:{icon:'🤝',title:'Путь к своей статуе · шаг 3/3',
        text:'Слава растёт среди людей. Загляните в «Кто рядом» или проведите вечер в баре или клубе — познакомьтесь с городом и игроками.',
        choices:[
          {t:'👥 Открыть «Кто рядом» и найти игроков (+15 известности, +300 ₽)',primary:true,nearby:true,money:300,fame:15,mood:8,why:'Путь к статуе, шаг 3: познакомились с игроками рядом'},
          {t:'🍸 Вечер в баре в центре (+15 известности, +300 ₽)',place:'bauman',vibe:'bar',money:300,fame:15,mood:8,why:'Путь к статуе, шаг 3: вечер в баре'},
          {t:'🪩 Ночной клуб Казани (+15 известности, +300 ₽)',place:'bauman',vibe:'club',money:300,fame:15,mood:8,why:'Путь к статуе, шаг 3: ночной клуб'}
        ],
        finale:'Маршрут пройден! Теперь копи известность на свою статую.'}
    },
    yards:{
      title:'🏘 Свой двор и район',
      2:{icon:'🍵',title:'Свой двор и район · шаг 2/3',
        text:'Район не заканчивается двором. Прогуляйтесь в Старо-Татарскую слободу на чай или к озеру Кабан.',
        choices:[
          {t:'🍵 Чайхана в Старо-Татарской слободе (+10 известности, +180 ₽)',primary:true,place:'oldtatar',vibe:'oldtatartea',money:180,fame:10,mood:8,why:'Свой двор, шаг 2: чайхана Старо-Татарской слободы'},
          {t:'🌅 Прогулка к озеру Кабан (+10 известности, +180 ₽)',place:'kaban',vibe:'kaban',money:180,fame:10,mood:8,why:'Свой двор, шаг 2: озеро Кабан'}
        ]},
      3:{icon:'✨',title:'Свой двор и район · шаг 3/3',
        text:'Вечер — время соседей. Загляните в вечерний двор или прокатитесь на метро или каток.',
        choices:[
          {t:'🎸 Вечерний двор: гитара, чай и соседи (+15 известности, +250 ₽)',primary:true,vibe:'yardevening',money:250,fame:15,mood:10,why:'Свой двор, шаг 3: вечерний двор'},
          {t:'🚇 Поездка на казанском метро (+15 известности, +250 ₽)',place:'metro',vibe:'metro',money:250,fame:15,mood:8,why:'Свой двор, шаг 3: казанское метро'},
          {t:'⛸ Каток на Чёрном озере (+15 известности, +250 ₽)',place:'rink',vibe:'rink',money:250,fame:15,mood:10,why:'Свой двор, шаг 3: каток'}
        ],
        finale:'Маршрут пройден! Ваш двор и район теперь знают вас — зовите соседей и копите известность.'}
    },
    bauman:{
      title:'🚶 В центр на Баумана',
      1:{icon:'🚶',title:'В центр на Баумана · шаг 1/3',
        text:'Вы в самом сердце Казани. Пройдитесь по Баумана и осмотритесь — с чего начнём?',
        choices:[
          {t:'👀 Пройтись по Баумана от первого лица (+8 известности, +100 ₽)',primary:true,place:'bauman',vibe:'baumanpov',money:100,fame:8,mood:6,why:'Баумана, шаг 1: прогулка по Баумана'},
          {t:'🎶 Постоять у уличных музыкантов на Баумана (+8 известности, +100 ₽)',place:'bauman',vibe:'bauman',money:100,fame:8,mood:6,why:'Баумана, шаг 1: уличные музыканты'}
        ]},
      2:{icon:'🍵',title:'В центр на Баумана · шаг 2/3',
        text:'После прогулки хочется тепла. Загляните в чайхану Старо-Татарской слободы или в казанскую кофейню.',
        choices:[
          {t:'🍵 Чайхана в Старо-Татарской слободе (+10 известности, +180 ₽)',primary:true,place:'oldtatar',vibe:'oldtatartea',money:180,fame:10,mood:8,why:'Баумана, шаг 2: чайхана Старо-Татарской слободы'},
          {t:'☕ Казанская кофейня (+10 известности, +180 ₽)',vibe:'cafe',money:180,fame:10,mood:8,why:'Баумана, шаг 2: кофейня'}
        ]},
      3:{icon:'🌇',title:'В центр на Баумана · шаг 3/3',
        text:'Вечерняя набережная у Кул-Шарифа — там всегда что-то происходит.',
        choices:[
          {t:'🌇 Вечерняя набережная у Кул-Шарифа (+15 известности, +250 ₽)',primary:true,place:'embankment',vibe:'bloggers',money:250,fame:15,mood:8,why:'Баумана, шаг 3: вечерняя набережная у Кул-Шарифа'},
          {t:'🌊 Встретить друзей на Кремлёвской набережной (+15 известности, +250 ₽)',place:'embankment',vibe:'embankfriends',money:250,fame:15,mood:8,why:'Баумана, шаг 3: встреча друзей на набережной'}
        ],
        finale:'Маршрут пройден! Центр Казани теперь ваш — продолжайте гулять и знакомиться.'}
    }
  };

  function starterSteps(kind){return STARTER_STEPS[kind]||null;}

  function setStarterRoute(kind,title,goal){
    root.zkStarterRoute={kind,title,goal,step:1,done:false,total:3};
    if(typeof root.updateQuestBtn==='function')try{root.updateQuestBtn();}catch(e){}
  }

  function refreshQuestBtn(){
    if(typeof root.updateQuestBtn==='function')try{root.updateQuestBtn();}catch(e){}
  }

  function showFinale(text){
    if(typeof root.sitCard==='function'){
      root.sitCard({icon:'🏆',tone:'good',title:'Маршрут пройден!',text:text,ttl:0,choices:[
        {t:'Продолжить гулять по Казани',primary:true,run:()=>{}}
      ]});
    }
    if(typeof root.addEvent==='function')root.addEvent('🏆 '+text,'say');
  }

  // Шаг 1 выполнен → переходим к шагу 2 и предлагаем его.
  function completeStarterStep(nextHint){
    const sr=root.zkStarterRoute;
    if(sr&&!sr.done&&(sr.step||1)<=1){
      sr.step=2;
      const st=starterSteps(sr.kind);
      if(st&&st[2])sr.goal=st[2].text;
    }
    if(typeof root.setHint==='function'&&nextHint)root.setHint(nextHint);
    refreshQuestBtn();
    if(sr&&!sr.done&&sr.step===2)setTimeout(()=>openStarterStep(false),5200);
  }

  function finishStarterStep(stepNo,choice,routeKind){
    const sr=root.zkStarterRoute;
    const st=starterSteps(routeKind);
    const step=st&&st[stepNo];
    if(choice.place&&PLACES[choice.place])goToLL(PLACES[choice.place].ll,'Идём: '+PLACES[choice.place].label);
    if(choice.vibe&&typeof root.showVibe==='function')root.showVibe(choice.vibe);
    if(choice.nearby&&typeof openNearbyModal==='function')try{openNearbyModal();}catch(e){}
    const money=choice.money||0,fame=choice.fame||0;
    grantStarterReward(money,fame,choice.mood||0,(choice.why||'Шаг маршрута')+' (+'+fame+' известности, +'+money+' ₽).');
    if(!sr||sr.kind!==routeKind)return;
    if(stepNo>=3){
      sr.step=3;sr.done=true;sr.goal=(step&&step.finale)||'Маршрут пройден!';
      refreshQuestBtn();
      setTimeout(()=>showFinale(sr.goal),5200);
    }else{
      sr.step=stepNo+1;
      const nx=st&&st[sr.step];
      if(nx)sr.goal=nx.text;
      refreshQuestBtn();
      setTimeout(()=>openStarterStep(false),5200);
    }
  }

  // Открыть карточку текущего шага маршрута (из окна заданий или автоматически).
  function openStarterStep(force){
    const sr=root.zkStarterRoute;
    if(!sr||sr.done)return false;
    if((sr.step||1)===1&&sr.kind==='statue'){openStatueStarterScene();return true;}
    if((sr.step||1)===1&&sr.kind==='yards'){openYardGuestScene();return true;}
    const st=starterSteps(sr.kind);
    const stepNo=sr.step||1;
    const step=st&&st[stepNo];
    if(!step)return false;
    if(!force&&typeof root.showVibe==='function'){
      const v=doc.getElementById('vibeShot');
      if(v&&!v.hidden){setTimeout(()=>openStarterStep(false),1200);return true;}
    }
    if(typeof root.sitCard!=='function')return false;
    root.sitCard({
      icon:step.icon,tone:'good',title:step.title,text:step.text,ttl:0,
      choices:step.choices.map(c=>({t:c.t,primary:!!c.primary,run:()=>finishStarterStep(stepNo,c,sr.kind)})).concat([
        {t:'Позже — продолжу из «Заданий» 🧭',run:()=>{if(typeof root.setHint==='function')root.setHint('Шаг '+stepNo+'/3 маршрута ждёт вас в «Заданиях» 🧭');}}
      ])
    });
    return true;
  }
  root.zkOpenStarterStep=openStarterStep;
  root.zkStarterSteps=STARTER_STEPS;

  function openBaumanStarterScene(){
    const sr=root.zkStarterRoute;
    if(sr&&sr.kind==='bauman'&&(sr.step||1)===1&&!sr.done)openStarterStep(true);
  }

  function openYardGuestScene(){
    if(typeof root.showVibe==='function')root.showVibe('courtyard','Свой двор в Казани · соседи у лавочек, окна светятся.');
    if(typeof root.sitCard==='function'){
      root.sitCard({
        icon:'🏘',
        tone:'good',
        title:'Свой двор · знакомство с соседями',
        text:'Вы вышли в живой казанский двор — рядом соседи, свежий чай и новости района. С чего начнёте прямо сейчас?',
        ttl:0,
        choices:[
          {t:'👋 Познакомиться с соседями (+10 известности, +100 ₽)',primary:true,run:()=>{
            grantStarterReward(100,10,8,'Двор: вы познакомились с соседями (+10 известности, +100 ₽).');
            completeStarterStep('Соседи уже вас знают! Пройдитесь по двору или загляните на Баумана.');
          }},
          {t:'🔍 Осмотреть двор и доску района (+6 известности, +80 ₽)',run:()=>{
            grantStarterReward(80,6,5,'Двор: вы осмотрели район и отметили важные точки (+6 известности, +80 ₽).');
            completeStarterStep('Двор изучен! Можно сходить в ближайшую чайхану или на набережную.');
          }},
          {t:'🗺 Открыть карту районов Казани',run:()=>{
            const btn=doc.getElementById('territoryBtn');
            if(btn&&!btn.hidden)btn.click();
          }}
        ]
      });
    }else if(typeof root.setHint==='function'){
      root.setHint('Вы в своём дворе — подойдите к соседям или осмотрите район.');
    }
  }

  function openStatueStarterScene(){
    goToLL(STATUE_LL,'Путь к статуе: идём на площадь Баумана — сделайте первый шаг к славе.');
    if(typeof root.sitCard==='function'){
      root.sitCard({
        icon:'🏛',
        tone:'good',
        title:'Путь к своей статуе · шаг 1',
        text:'Именная статуя в центре Казани открывается тем, кого знает город. Сделайте первый бесплатный шаг прямо сейчас:',
        ttl:0,
        choices:[
          {t:'🍵 Зайти в чайхану на Баумана (+10 известности, +150 ₽)',primary:true,run:()=>{
            if(typeof root.showVibe==='function')root.showVibe('tea','Чайхана на Баумана · горячий чай, эчпочмак и разговоры о городе.');
            grantStarterReward(150,10,8,'Путь к статуе: первый шаг в чайхане на Баумана (+10 известности, +150 ₽).');
            completeStarterStep('Шаг 1 выполнен! Продолжайте набирать известность на Баумана и у Кремля.');
          }},
          {t:'🚶 Выйти на Баумана и познакомиться с городом (+8 известности, +100 ₽)',run:()=>{
            if(typeof root.showVibe==='function')root.showVibe('bauman','Улица Баумана · огни, музыка и сердце Казани.');
            grantStarterReward(100,8,6,'Путь к статуе: вас заметили на Баумана (+8 известности, +100 ₽).');
            completeStarterStep('Шаг 1 выполнен! Загляните к Кремлю или пообщайтесь с жителями.');
          }},
          {t:'🧭 Пройдусь к месту будущей статуи сам',run:()=>{
            completeStarterStep('Идём к площади на Баумана — знакомьтесь с жителями и копите известность.');
          }}
        ]
      });
    }
  }


  function chooseRoute(kind){
    closeIntro();
    markNewcomerEntry();
    if(kind==='bauman'){
      setStarterRoute('bauman','🚶 Прогулка по Баумана','Дойдите до Баумана и познакомьтесь с городом');
      const live=nearbyPeers(root.Net&&root.Net.peers,root.player);
      if(live.length&&typeof root.walkTo==='function'){
        root.walkTo(live[0].x,live[0].y);
        if(typeof root.setHint==='function')root.setHint('Идём к '+live[0].name+' ('+live[0].dist+' м)');
        if(typeof root.addEvent==='function')root.addEvent('Маршрут к живому игроку: '+live[0].name,'say');
      }else{
        goToLL(BAUMAN_LL,'Идём на улицу Баумана — сердце Казани. Нажмите «Кто рядом», чтобы видеть игроков.');
        if(typeof root.showVibe==='function')root.showVibe('bauman','Улица Баумана · сердце живой Казани.');
        if(typeof root.addEvent==='function')root.addEvent('Вы выбрали маршрут на Баумана — центр живой Казани.','say');
      }
      setTimeout(openBaumanStarterScene,4800);
    }else if(kind==='yards'){
      setStarterRoute('yards','🏘 Свой двор и район','Познакомьтесь с соседями и осмотрите свой двор');
      if(typeof root.addEvent==='function')root.addEvent('Дворы и районы Казани открыты с первой минуты — знакомьтесь с соседями.','say');
      setTimeout(openYardGuestScene,150);
    }else if(kind==='statue'){
      setStarterRoute('statue','🏛 Путь к своей статуе','Сделайте первый бесплатный шаг к славе на Баумана');
      if(typeof root.addEvent==='function')root.addEvent('Цель: собрать имя в городе и поставить свою статую в Казани — начинаем с первого шага на Баумана.','say');
      setTimeout(openStatueStarterScene,150);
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
    v.muted=true;
    syncMuteBtn(v);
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

  function syncMuteBtn(v){
    const btn=doc.getElementById('arrivalMuteBtn');
    if(!btn||!v)return;
    const muted=!!v.muted;
    btn.setAttribute('aria-pressed',muted?'true':'false');
    btn.setAttribute('aria-label',muted?'Включить звук':'Выключить звук');
    btn.textContent=muted?'🔇 Звук':'🔊 Звук';
  }

  function renderPulseUI(){
    const peersCnt=Array.isArray(root.Net&&root.Net.peers)?root.Net.peers.length:0;
    const online=Math.max(lastPulse.online||0,peersCnt>0?peersCnt+1:0);
    const merged={online:online,hotspots:lastPulse.hotspots||[],events:lastPulse.events||0,today:lastPulse.today||0};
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
        if(d&&d.ok){lastPulse={online:Number(d.online)||0,hotspots:Array.isArray(d.hotspots)?d.hotspots:[],events:Number(d.events)||0,today:Number(d.today)||0};}
        renderPulseUI();
        return lastPulse;
      })
      .catch(()=>{renderPulseUI();return lastPulse;});
  }

  function init(){
    const skipBtn=doc.getElementById('arrivalSkipBtn');
    const muteBtn=doc.getElementById('arrivalMuteBtn');
    const toRoutesBtn=doc.getElementById('arrivalToRoutesBtn');
    const routesCloseBtn=doc.getElementById('arrivalRoutesClose');
    if(skipBtn)skipBtn.addEventListener('click',showIntroRoutes);
    if(muteBtn)muteBtn.addEventListener('click',()=>{
      const v=doc.getElementById('arrivalIntroVideo');
      if(!v)return;
      v.muted=!v.muted;
      syncMuteBtn(v);
      if(!v.muted&&v.paused){const pr=v.play();if(pr&&pr.catch)pr.catch(()=>{});}
    });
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
  api.inGracePeriod=inGracePeriod;
  api.markNewcomerEntry=markNewcomerEntry;

  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init);
  else init();
})(typeof window!=='undefined'?window:null);
