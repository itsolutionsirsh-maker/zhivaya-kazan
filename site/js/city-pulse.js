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
      return hot?('В городе сейчас: '+people+' · '+hot):('В городе сейчас: '+people);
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

  // An explicit room ('' for the street) scopes the live list. The unscoped
  // helper also accepts older map-only profiles without interior coordinates.
  function peerCoords(p,room){
    const pr=p&&p.presence;
    if(!pr||p.blocked||pr.blocked||p.isMe)return null;
    if(typeof modIgnored==='function'&&modIgnored(p.peer))return null;
    if(room!==undefined&&((pr.room||'')!==room||(!room&&(pr.b||pr.v))))return null;
    const x=room?pr.ix:pr.x,y=room?pr.iy:pr.y;
    if(!Number.isFinite(x)||!Number.isFinite(y))return null;
    const raw=pr.n||p.profile?.name||pr.name||'Игрок';
    return {key:p.peer,x,y,room:pr.room||'',name:typeof modName==='function'?modName(raw):String(raw).slice(0,24)};
  }

  function nearbyPeers(peersList,me,room){
    if(!Array.isArray(peersList)||!me)return [];
    const x=room?me.ix:me.x,y=room?me.iy:me.y;
    if(!Number.isFinite(x)||!Number.isFinite(y))return [];
    const out=[];
    for(const p of peersList){
      const c=peerCoords(p,room);
      if(!c)continue;
      const d=Math.hypot(c.x-x,c.y-y);
      out.push({...c,dist:Math.round(d),chat:!!room||!!me.vehicle||d<=15});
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

  // Одна отметка за этап. Никаких текстов диалогов, имён и координат в отчёте.
  const sent=new Set();
  function milestone(st){
    if((st!=='start'&&!sent.has('start'))||sent.has(st)||root.zkNoSave)return;
    if(typeof myCid==='undefined'||!myCid||typeof fetch!=='function')return;
    sent.add(st);
    root.cityActivity?.step(st);
    try{
      fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
        body:JSON.stringify({a:'story',s:'startflow',id:myCid,src:netSrc(),st})}).catch(()=>{});
    }catch(_){}
  }
  function recordStart(){
    if(sent.has('start'))return;
    milestone('start');
    if(!sent.has('start'))return;
    // Считаем видимое время в игре, исключаем видео, анкету и свёрнутую вкладку.
    let elapsed=0,last=performance.now();
    const timer=setInterval(()=>{
      const now=performance.now(),dt=now-last;last=now;
      if(doc.hidden||dt>2500||!doc.getElementById('arrivalIntroModal')?.hidden||
         !doc.getElementById('profileModal')?.hidden||typeof gameStarted==='undefined'||!gameStarted)return;
      elapsed+=dt;
      if(elapsed>=180000){clearInterval(timer);milestone('engaged');}
    },1000);
  }

  function markNewcomerEntry(){
    recordStart();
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

  // Один и тот же эпизод живёт в приветствии, телефоне и за столиком.
  const host='caliya',photo='img/faces/color/aliya.jpg';
  function prepareRoutes(){
    const b=doc.getElementById('arrivalMeet');
    if(b){
      b.hidden=!root.residentLife?.opening?.offer();
      if(!b.hidden)doc.getElementById('arrivalGuestFace').src=photo;
    }
    refreshNearbyButton();
  }

  function refreshNearbyButton(){
    const nearby=doc.getElementById('arrivalNearby');
    if(nearby)nearby.hidden=!livePeers().length;
  }

  function openingCard(text,hint,choices){
    const line=doc.getElementById('openingLine'),actions=doc.getElementById('openingActions');
    line.textContent=text;
    if(hint){const note=doc.createElement('small');note.textContent=hint;line.append(note);}
    actions.replaceChildren();
    choices.forEach(([label,run,style],i)=>{
      const b=doc.createElement('button');b.type='button';
      b.className='btn '+(style||(!i?'primary':''));b.textContent=label;
      b.addEventListener('click',()=>{if(b.isConnected)run();});
      actions.append(b);
    });
    doc.getElementById('arrivalStory').scrollTop=0;
    actions.firstElementChild?.focus({preventScroll:true});
  }

  function startOpening(){
    const life=root.residentLife,episode=life?.opening?.offer();
    if(!episode){prepareRoutes();return;}
    milestone('route');
    const routes=doc.getElementById('arrivalRoutesStage'),box=doc.getElementById('arrivalStory');
    routes.hidden=true;box.hidden=false;
    doc.getElementById('openingPhoto').src=photo;
    const back=()=>{box.hidden=true;routes.hidden=false;prepareRoutes();};
    const people=()=>{closeIntro();root.cityPhone?.open('people');};
    const finish=()=>{
      milestone('finish');
      closeIntro();
      root.cityObjectives?.refresh();
    };
    const invite=()=>{
      if(!life.opening.invite()){
        finish();root.cityPhone?.open('people');return;
      }
      const v=life.current(host).venue,me=gamePlayer();
      const meters=Math.round(Math.hypot(v.x-me.x,v.y-me.y));
      const walk=meters<=180;
      openingCard(life.message(host),'До кафе около '+meters+' м · Алия расскажет за столиком, что было дальше.',[
        [walk?'Встретиться · пойти пешком':'Встретиться · выбрать транспорт',()=>{
          if(!life.reply(host,'accept'))return people();
          finish();life.reply(host,walk?'walk':'route');
        }],
        ['Договориться на завтра',()=>{
          if(!life.reply(host,'later'))return people();
          finish();root.setHint?.('Алия напишет в один из следующих игровых дней · Сегодня → Люди',7);
        }],
        ['Оставить приглашение в телефоне',finish,'defer']
      ]);
    };
    const answer=i=>{
      if(!life.opening.answer('story'+(i+1)))return back();
      milestone('choice');
      openingCard(life.message(host),'Алия запомнила ваш совет. Её ответы — в «Сегодня» → «Люди».',[
        ['Узнать, что попало в кадр',invite],
        ['Пока погулять по городу',finish]
      ]);
    };
    openingCard(episode.ask,'Ваш ответ изменит историю снимка.',[
      ...episode.choices.map((c,i)=>[c.label,()=>answer(i)]),
      ['Выбрать другое занятие',back,'defer']
    ]);
  }

  function stopIntroVideo(v){
    if(!v)return;
    v.onended=v.onerror=v.onplaying=null;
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
    const me=gamePlayer();if(me)me.busy=!!doc.querySelector('.modal:not([hidden]), #zkTodayPanel:not([hidden])');
  }

  function showIntroRoutes(){
    const stage=doc.getElementById('arrivalVideoStage');
    const routes=doc.getElementById('arrivalRoutesStage');
    const v=doc.getElementById('arrivalIntroVideo');
    clearTimeout(introTimer);
    stopIntroVideo(v);
    if(stage)stage.hidden=true;
    if(routes)routes.hidden=false;
    prepareRoutes();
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
    refreshQuestBtn();
  }

  function refreshQuestBtn(){
    if(typeof PROG!=='undefined'&&root.zkStarterRoute){
      const {kind,step,done}=root.zkStarterRoute;
      PROG.starter={kind,step,done};progSave();
    }
    if(typeof root.updateQuestBtn==='function')try{root.updateQuestBtn();}catch(e){}
  }

  // Сохраняем только идентификатор и шаг, а все подписи восстанавливаем из игры.
  function resumeRoute(){
    if(typeof PROG==='undefined')return;
    const s=PROG.starter;
    if(!s||!Object.hasOwn(STARTER_STEPS,s.kind)||![1,2,3].includes(s.step))return;
    const title={bauman:'Прогулка по Баумана',yards:'Свой двор и район',statue:'Путь к своей статуе'}[s.kind];
    root.zkStarterRoute={kind:s.kind,step:s.step,done:s.done===true,total:3,title,
      goal:starterSteps(s.kind)[s.step]?.text||title};
  }

  let nextStepTimer;
  function scheduleStep(ms){
    clearTimeout(nextStepTimer);
    const sr=root.zkStarterRoute,n=sr.step;
    nextStepTimer=setTimeout(()=>{
      if(sr!==root.zkStarterRoute||sr.step!==n||doc.hidden||gamePlayer()?.busy)return;
      if(sr.done)showFinale(sr.goal);
      else openStarterStep(false);
    },ms);
  }

  function showFinale(text){
    if(typeof root.sitCard==='function'){
      root.sitCard({icon:'🏆',tone:'good',title:'Маршрут пройден!',text:text,ttl:0,choices:[
        {t:'Посмотреть, кто рядом',primary:true,run:openNearbyModal},
        {t:'Продолжить прогулку'}
      ]});
    }
    if(typeof root.addEvent==='function')root.addEvent('🏆 '+text,'say');
  }

  // Шаг 1 выполнен → переходим к шагу 2 и предлагаем его.
  function completeStarterStep(nextHint){
    const sr=root.zkStarterRoute;
    if(sr&&!sr.done&&(sr.step||1)<=1){
      milestone('choice');
      sr.step=2;
      const st=starterSteps(sr.kind);
      if(st&&st[2])sr.goal=st[2].text;
    }
    if(typeof root.setHint==='function'&&nextHint)root.setHint(nextHint);
    refreshQuestBtn();
    if(sr&&!sr.done&&sr.step===2)scheduleStep(5200);
  }

  function finishStarterStep(stepNo,choice,routeKind){
    const sr=root.zkStarterRoute;
    if(!sr||sr.done||sr.step!==stepNo||sr.kind!==routeKind)return;
    milestone('choice');
    const st=starterSteps(routeKind);
    const step=st&&st[stepNo];
    if(choice.place&&PLACES[choice.place])goToLL(PLACES[choice.place].ll,'Идём: '+PLACES[choice.place].label);
    if(choice.vibe&&typeof root.showVibe==='function')root.showVibe(choice.vibe);
    if(choice.nearby&&typeof openNearbyModal==='function')try{openNearbyModal();}catch(e){}
    const money=choice.money||0,fame=choice.fame||0;
    grantStarterReward(money,fame,choice.mood||0,(choice.why||'Шаг маршрута')+' (+'+fame+' известности, +'+money+' ₽).');
    if(stepNo>=3){
      milestone('finish');
      sr.step=3;sr.done=true;sr.goal=(step&&step.finale)||'Маршрут пройден!';
      refreshQuestBtn();
      scheduleStep(5200);
    }else{
      sr.step=stepNo+1;
      const nx=st&&st[sr.step];
      if(nx)sr.goal=nx.text;
      refreshQuestBtn();
      scheduleStep(5200);
    }
  }

  // Открыть карточку текущего шага маршрута (из окна заданий или автоматически).
  function openStarterStep(force){
    const sr=root.zkStarterRoute;
    if(!sr||sr.done)return false;
    clearTimeout(nextStepTimer);
    if(typeof SIT!=='undefined'&&(SIT.card||SIT.queue?.length))return false;
    if((sr.step||1)===1&&sr.kind==='statue'){openStatueStarterScene();return true;}
    if((sr.step||1)===1&&sr.kind==='yards'){openYardGuestScene();return true;}
    const st=starterSteps(sr.kind);
    const stepNo=sr.step||1;
    const step=st&&st[stepNo];
    if(!step)return false;
    if(!force&&typeof root.showVibe==='function'){
      const v=doc.getElementById('vibeShot');
      if(v&&!v.hidden){scheduleStep(1200);return true;}
    }
    if(typeof root.sitCard!=='function')return false;
    root.sitCard({
      starter:sr.kind,icon:step.icon,tone:'good',title:step.title,text:step.text,ttl:0,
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
        starter:'yards',icon:'🏘',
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
        starter:'statue',icon:'🏛',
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
    if(root.zkStarterRoute){
      if(!root.zkStarterRoute.done)return openStarterStep(true);
      return;
    }
    milestone('route');
    if(kind==='bauman'){
      setStarterRoute('bauman','🚶 Прогулка по Баумана','Дойдите до Баумана и познакомьтесь с городом');
      // Выбор прогулки не даёт согласия следовать за случайным человеком.
      openBaumanStarterScene();
    }else if(kind==='yards'){
      setStarterRoute('yards','🏘 Свой двор и район','Познакомьтесь с соседями и осмотрите свой двор');
      if(typeof root.addEvent==='function')root.addEvent('Дворы и районы Казани открыты с первой минуты — знакомьтесь с соседями.','say');
      openStarterStep(true);
    }else if(kind==='statue'){
      setStarterRoute('statue','🏛 Путь к своей статуе','Сделайте первый бесплатный шаг к славе на Баумана');
      if(typeof root.addEvent==='function')root.addEvent('Цель: собрать имя в городе и поставить свою статую в Казани — начинаем с первого шага на Баумана.','say');
      openStarterStep(true);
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
    const me=gamePlayer();if(me)me.busy=true;
    doc.getElementById('arrivalStory').hidden=true;
    const reduce=root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce){
      showIntroRoutes();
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
    // Просроченный play() после пропуска не должен открывать выбор поверх диалога.
    const next=()=>{if(v.onended===next&&!stage.hidden&&!modal.hidden)showIntroRoutes();};
    v.onended=v.onerror=next;
    v.onplaying=()=>{
      v.onplaying=null;
      clearTimeout(introTimer);introTimer=setTimeout(next,14500);
    };
    clearTimeout(introTimer);
    introTimer=setTimeout(next,2700);
    try{v.play()?.catch(next);}catch(_){next();}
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

  function gameNet(){
    return typeof Net==='object'&&Net?Net:root.Net;
  }

  function onlineCount(){
    const net=gameNet();
    const count=net?.mode==='ws'&&Number.isFinite(net.online)?net.online:lastPulse.online;
    return Math.max(count||0,net?.peers?.length?net.peers.length+1:0);
  }

  function renderPulseUI(){
    const online=onlineCount();
    const merged={online:online,hotspots:lastPulse.hotspots||[],events:lastPulse.events||0,today:lastPulse.today||0};
    const wEl=doc.getElementById('welcomePulseText');
    if(wEl)wEl.textContent=formatPulseText(merged);
    const hudLbl=doc.getElementById('cityPulseLabel');
    if(hudLbl)hudLbl.textContent=formatHudPulse(online);
    if(doc.getElementById('arrivalRoutesStage')?.hidden===false&&!doc.getElementById('arrivalIntroModal')?.hidden)refreshNearbyButton();
  }

  function livePeers(){
    const net=gameNet(),me=gamePlayer();
    const room=typeof sharedRoomId==='function'?sharedRoomId()||'':me?.room||'';
    if(!me||!net||net.mode==='off'||me.bus||(me.inside&&!room))return [];
    // nearest() on the server removes both sides of a block. Use its latest
    // snapshot, never the chat archive or the interpolated map positions.
    return nearbyPeers(net.peers,me,room).filter(p=>p.key&&p.key!==net.pid&&p.key!==net.me);
  }

  function selectNearby(peer){
    if(doc.getElementById('nearbyPlayersModal')?.hidden)return;
    const now=livePeers().find(p=>p.key===peer.key);
    if(!now||now.room!==peer.room||now.chat!==peer.chat){renderNearbyModal();return;}
    closeNearbyModal();
    if(now.chat){root.openChatPanel('dm',now.key,false);return;}
    if(root.walkTo(now.x,now.y)!==false)root.setHint?.('Идём к '+now.name+' ('+now.dist+' м)');
  }

  let nearbyTimer=null,nearbyLayout='';
  function renderNearbyModal(){
    const listEl=doc.getElementById('nearbyPlayersList');
    const sumEl=doc.getElementById('nearbyPulseSummary');
    if(!listEl||!sumEl)return;
    const peers=livePeers(),online=onlineCount(),me=gamePlayer(),net=gameNet();
    const rows=peers.slice(0,12),canChat=!!net&&net.mode!=='off';
    sumEl.textContent=(online?'В городе '+fmtPeople(online):'Пульс Казани')+
      (peers.length?' · рядом '+fmtPeople(peers.length):'')+
      (peers.length>rows.length?' · показаны 12 ближайших':'');
    for(const id of ['nearbyGoBauman','nearbyOpenYards']){
      const button=doc.getElementById(id);
      if(button)button.hidden=!!(me?.inside||me?.bus||me?.vehicle);
    }
    // Keep the actual buttons under the user's finger when only distances change.
    const layout=JSON.stringify([canChat,!!me?.inside,!!me?.bus,rows.map(p=>[p.key,p.name,p.room,p.chat])]);
    const distance=p=>p.dist?p.dist+' м от вас':'Рядом с вами';
    if(layout===nearbyLayout){
      rows.forEach((p,i)=>{listEl.children[i].querySelector('small').textContent=distance(p);});
      return;
    }
    nearbyLayout=layout;
    listEl.replaceChildren();
    if(peers.length){
      for(const p of rows){
        const row=doc.createElement('div');
        row.className='nearby-peer-row';
        const info=doc.createElement('div');
        info.className='nearby-peer-info';
        const nm=doc.createElement('b');
        nm.textContent=p.name;
        const meta=doc.createElement('small');
        meta.textContent=distance(p);
        info.append(nm,meta);
        const go=doc.createElement('button');
        go.type='button';
        go.className='btn primary';
        go.textContent=p.chat?'Написать':'Подойти';
        go.addEventListener('click',()=>selectNearby(p));
        row.append(info,go);
        listEl.append(row);
      }
    }else{
      const empty=doc.createElement('p');
      empty.className='nearby-empty';
      empty.textContent=!canChat?'Сейчас вы играете без сети. Когда город подключится, здесь появятся игроки.':
        me?.bus?'Выйдите на остановке, чтобы увидеть игроков рядом.':
        me?.inside?'В этом зале пока не с кем познакомиться. Предложите встретиться в городском чате.':
        'Рядом пока тихо. Предложите встретиться на Баумана в городском чате.';
      listEl.append(empty);
      if(canChat){
        const chat=doc.createElement('button');
        chat.type='button';
        chat.className='btn';
        chat.textContent='Открыть городской чат';
        chat.addEventListener('click',()=>{closeNearbyModal();root.openChatPanel('city',null,false);});
        listEl.append(chat);
      }
    }
  }

  function openNearbyModal(){
    const m=doc.getElementById('nearbyPlayersModal');
    if(!m||!m.hidden)return;
    m.hidden=false;
    const me=gamePlayer();
    if(me)me.busy=true;
    nearbyLayout='';
    renderNearbyModal();
    fetchPulse().then(()=>{if(!m.hidden)renderNearbyModal();});
    clearInterval(nearbyTimer);
    nearbyTimer=setInterval(()=>{
      if(m.hidden){clearInterval(nearbyTimer);return;}
      if(!doc.hidden)renderNearbyModal();
    },800);
  }

  function closeNearbyModal(){
    const m=doc.getElementById('nearbyPlayersModal');
    if(!m||m.hidden)return;
    m.hidden=true;
    clearInterval(nearbyTimer);
    const me=gamePlayer();
    if(me)me.busy=!!doc.querySelector('.modal:not([hidden]), #zkTodayPanel:not([hidden])');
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
    resumeRoute();
    root.cityObjectives?.register({priority:85,read(){
      const sr=root.zkStarterRoute;
      if(!sr||sr.done)return null;
      return {id:'starter-'+sr.kind,context:'Маршрут · '+sr.step+' из 3',title:sr.title,
        text:sr.goal,label:'Продолжить маршрут',run:()=>openStarterStep(true)};
    }});
    const skipBtn=doc.getElementById('arrivalSkipBtn');
    const muteBtn=doc.getElementById('arrivalMuteBtn');
    const toRoutesBtn=doc.getElementById('arrivalToRoutesBtn');
    const routesCloseBtn=doc.getElementById('arrivalRoutesClose');
    doc.getElementById('arrivalMeet')?.addEventListener('click',startOpening);
    doc.getElementById('arrivalNearby')?.addEventListener('click',()=>{closeIntro();openNearbyModal();});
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
    if(nearbyBauman)nearbyBauman.addEventListener('click',()=>{closeNearbyModal();goToLL(BAUMAN_LL,'Идём на Баумана');});
    if(nearbyYards)nearbyYards.addEventListener('click',()=>{closeNearbyModal();doc.getElementById('territoryBtn')?.click();});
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

  api.recordMeeting=()=>milestone('meeting');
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
