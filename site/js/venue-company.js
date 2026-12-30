// В зале разговаривают местные жители. Их реплики остаются в этой игре.
// Список игроков и свободные места проверяются отдельно, только по желанию гостя.
(function(root){
  'use strict';
  const scenes={
    breakfast:{
      lines:['На завтрак кыстыбый. С чем?','С картошкой! Хотя у бабушки был другой…'],
      question:'А у вас дома с чем делали кыстыбый?',
      choices:[['С пшённой кашей','Точно! И маслом смазывали с обеих сторон. Теперь скучаю по бабушкиной кухне.'],
        ['С картошкой и луком','Тогда надо уговорить повара сделать лук хрустящим. Сразу две порции!']]},
    river:{
      lines:['Сколько мостов на Кабане?','Смотря считать ли тот, что в отражении.'],
      question:'Мы рисуем Казань по памяти. С чего начать?',
      choices:[['С отражений на Кабане','Давай перевернём лист! Рисуем только отражение, а в небе пусть плывёт лодка.'],
        ['С облаков над Кремлём','Видишь, облако за окном похоже на Зиланта? Вот его и нарисуем.']]},
    walk:{
      lines:['На Баумана потерялся кот!','Бронзовый? Он же на месте лежал!'],
      question:'Это загадка для друзей. Куда бы сбежал Казанский кот?',
      choices:[['За кулисы театра кукол','В «Экият»! Тогда в последнем акте можно выпустить на сцену обыкновенную мышь.'],
        ['В рыбный отдел на рынке','Ага, и на весах он бы точно притворился гирей. Записываю!']]},
    night:{
      lines:['Закроют кафе, а мы так и не решили.','Ждать трамвай или пойти пешком?'],
      question:'Как закончить идеальный вечер в Казани?',
      choices:[['Первым трамваем','У окна займём места. Первый, кто уснёт, покупает остальным завтрак.'],
        ['Встретить рассвет у воды','На Казанке так тихо под утро, что слышно каждый взмах вёсел. Решено!']]},
    bar:{
      lines:['Есть название для нашей группы!','Только не «Ещё пять минут»!'],
      question:'Нам через минуту объявлять группу. Как назвать?',
      choices:[['«Последний трамвай»','Весь зал побежит на остановку. Начнём со звона, а там пусть разбираются!'],
        ['«Соседи с Профсоюзной»','О, наш барабанщик сверху живёт. Он и по батарее умеет.']]},
    hosts:{
      lines:['Проигравший показывает город гостям.','Тогда я сдаюсь. У меня уже есть маршрут.'],
      question:'Друзья впервые в Казани. Что покажем вечером?',
      choices:[['Огни у Чаши','Договорились. Снимем их на ладони так, будто каждый несёт полгорода в чашке.'],
        ['Тихие дворики за Баумана','Оставим большую улицу на десерт. Начнём с моего двора, там целый музей старых велосипедов.']]},
    dance:{
      lines:['Диджей просит придумать движение.','Я умею только ловить уходящий автобус!'],
      question:'Нам нужен новый танец. Как покажем Казань?',
      choices:[['Изобразим поворот трамвая','Держимся за воображаемый поручень. Налево! Ползала уже качнулось за нами.'],
        ['Взмахнём крыльями, как Зилант','Локти в стороны, голову выше! А хвостом в такт будет вилять диджей.']]},
    club:{
      lines:['Слышишь? Это же стук колёс!','Похоже на ночной поезд до Казани.'],
      question:'Каким звуком города продолжить этот ритм?',
      choices:[['Часы на Баумана','Один удар, и весь танцпол замирает. А на второй все вместе прыгают!'],
        ['Шум трибун на хоккее','Одну половину зала просим хлопать, вторую топать. Только чур без свистка!']]}
  };

  function scenario(kind,h,p){
    const quiet=/стеснитель|мечтател|философ|уставш|задумчив/.test([p.trait,p.mood].join(' '));
    if(kind==='club')return h<5||quiet?scenes.club:scenes.dance;
    if(kind==='bar')return h>=18||h<5?quiet?scenes.hosts:scenes.bar:scenes.hosts;
    if(h<5||h>=21)return scenes.night;
    if(h<11)return scenes.breakfast;
    return quiet?scenes.river:scenes.walk;
  }
  function regular(n){
    return n.role==='resident'&&n.seated&&!n.residentMeet&&!n.folk&&!n.p?.folk&&
      !n.sitBy&&!n.tableF&&!n.companionOf&&!n.say&&n.p?.name&&!n.p.memory?.length;
  }
  // Два собеседника за одним столиком предпочтительнее случайных соседей.
  function cast(it){
    const guests=it.npcs.filter(regular);
    let pair=null,best=Infinity;
    for(const a of guests)for(const b of it.npcs){
      if(!b.p?.name||a.p.name===b.p.name||b.say||b.companionOf||b.residentMeet||b.folk||b.p.folk)continue;
      const staff=b.role==='staff'&&!b.p.memory?.length;
      if(!staff&&!regular(b))continue;
      const d=Math.hypot(a.x-b.x,a.y-b.y);
      if(d>(staff?6:3.6))continue;
      const together=it.furn?.some(f=>f.spot==='table'&&[a,b].every(n=>Math.hypot(n.x-f.x,n.y-f.y)<1.3));
      const rank=d+(staff?10:0)+(b.wander?6:0)-(together?4:0)+(/стеснитель|спешит/.test(a.p.trait)?2:0);
      if(rank<best){pair=[a,b];best=rank;}
    }
    return pair;
  }

  if(typeof module!=='undefined'&&module.exports){module.exports={scenario,cast};return;}
  const lastDay=new WeakMap();
  const bubble=document.createElement('section'),who=document.createElement('strong'),
    line=document.createElement('span'),join=document.createElement('button');
  bubble.id='venueCompany';bubble.hidden=true;bubble.setAttribute('aria-live','polite');
  bubble.style.cssText='position:fixed;z-index:14;pointer-events:none;width:min(236px,calc(100vw - 20px));box-sizing:border-box;padding:10px 12px;border:1px solid #6b9282;border-radius:15px;box-shadow:0 6px 20px #06130d44;background:#112b24f5;color:#fff;font:500 14px/1.35 system-ui';
  who.style.cssText='display:block;font-size:12px;color:#a0e7c0;margin-bottom:4px';
  join.type='button';join.className='btn primary';join.textContent='Вступить в разговор';
  join.style.cssText='pointer-events:auto;min-height:44px;width:100%;margin-top:9px;border-radius:10px;font-size:14px';
  bubble.append(who,line,join);document.body.append(bubble);

  let current=null,room=null,elapsed=0,timer=0;
  function here(it){
    return it&&scene==='interior'&&interior===it&&player.inside&&player.state==='ok'&&
      !player.job&&!it.clubWalk&&!it.npcs.some(n=>n.companionOf||n.residentMeet)&&
      (it.kind!=='club'||typeof clubShift!=='function'||clubShift().open)&&
      !root.socialEvenings?.seated(myPid(),it);
  }
  function clear(it){
    return here(it)&&!player.busy&&!chatNpc&&!document.hidden&&!player.say&&!SIT.queue.length&&
      !(typeof rwAlertOn==='function'&&rwAlertOn())&&
      !it.npcs.some(n=>n.say)&&!document.querySelector('.modal:not([hidden]),#arrivalIntroModal:not([hidden]),#zkTodayPanel:not([hidden]),#vibeShot:not([hidden]),#alertBar:not([hidden])')&&
      !root.cityTrailerOpen?.();
  }
  function peers(it){
    if(!it.room||sharedRoomId()!==it.room||Net.mode!=='ws'||!root.CityPulse?.nearbyPeers)return false;
    return root.CityPulse.nearbyPeers(Net.peers,player,it.room).some(p=>p.key&&p.key!==Net.pid&&p.key!==Net.me);
  }
  function stop(){
    bubble.hidden=true;
    if(current?.card)closeSitCard(current);
    current=null;
  }
  function valid(s){
    return current===s&&clear(s.it)&&!SIT.card&&s.pair.every(n=>s.it.npcs.includes(n));
  }
  function show(s,title,text,choices){
    s.card=sitCard({s,tone:'good',icon:'💬',title,text,choices,
      onTimeout(){if(current===s)stop();}});
  }
  function connect(s,table){
    if(!valid(s))return;
    stop();
    if(!peers(s.it)){setHint('Компания уже ушла. Загляните в «Кто рядом» чуть позже.');return;}
    if(!table){root.CityPulse.openNearbyModal();return;}
    if(root.socialEvenings.canPreview?.()){
      const preview={room:s.it.room,name:s.pair[0].p.name,question:s.story.question,
        valid:()=>here(s.it)&&s.it.npcs.includes(s.pair[0]),back(){}};
      if(root.socialEvenings.openCompany(preview))return;
    }
    root.socialEvenings.open();
  }
  function reply(s,choice){
    if(!valid(s))return;
    const speaker=s.pair[0].p;
    // Личный ответ остаётся только у жителя. Другие игроки его не получают.
    speaker.memory??=[];
    speaker.memory.push({role:'assistant',content:s.story.question},{role:'user',content:choice[0]},{role:'assistant',content:choice[1]});
    const choices=[];
    let text=choice[1];
    if(peers(s.it)){
      text+=' Хочешь познакомиться с кем-нибудь из игроков в зале?';
      choices.push({t:'Посмотреть игроков',primary:true,run:()=>connect(s,false)});
      if(typeof acct!=='undefined'&&acct&&root.socialEvenings?.available?.()){
        choices.push({t:'Посмотреть общие столы',run:()=>connect(s,true)});
      }
    }
    choices.push({t:'Вернуться в зал',run:stop});
    show(s,speaker.name+' · '+(speaker.female?'жительница игры':'житель игры'),text,choices);
  }
  join.onclick=()=>{
    const s=current;
    if(!s||bubble.hidden||join.hidden||!valid(s))return;
    bubble.hidden=true;
    show(s,s.pair.map(n=>n.p.name).join(' и ')+' · жители игры',s.story.question,
      s.story.choices.map((c,i)=>({t:c[0],primary:i===0,run:()=>reply(s,c)})));
  };

  function speak(s,i){
    const n=s.pair[i];s.turn=i;elapsed=0;
    who.textContent=n.p.name+' · '+(n.p.female?'жительница игры':'житель игры');
    line.textContent=s.story.lines[i];join.hidden=!i;
    bubble.hidden=false;place(s);
  }
  function place(s){
    const {it,pair,turn}=s,n=pair[turn];
    const x=it.ox+n.x*it.iz,y=it.oy+n.y*it.iz;
    if(!Number.isFinite(x+y))return;
    const w=bubble.offsetWidth,h=bubble.offsetHeight;
    const low=innerHeight<=510;
    const top=low?65:112;
    const side=low?(x<innerWidth/2?innerWidth*.65-w/2:innerWidth*.35-w/2):x-w/2;
    bubble.style.left=Math.round(Math.max(10,Math.min(innerWidth-w-10,side)))+'px';
    bubble.style.top=Math.round(Math.max(top,Math.min(innerHeight-h-(low?90:180),y-h-it.iz*.7)))+'px';
  }
  defWatch(dt=>{
    if(scene!=='interior'&&!room)return;
    const it=scene==='interior'?interior:null;
    if(it!==room){stop();room=it;timer=elapsed=0;}
    if(!it||!['cafe','bar','club'].includes(it.kind)||(!current&&lastDay.get(it)===clock.day))return;
    timer+=dt;if(timer<.25)return;
    const delta=timer;timer=0;
    if(current){
      const s=current;
      if(s.card){
        if(SIT.card!==s.card||!clear(it)||!s.pair.every(n=>it.npcs.includes(n)))stop();
        return;
      }
      if(!valid(s)){stop();return;}
      elapsed+=delta;
      if(!s.turn&&elapsed>=3.6)speak(s,1);
      else if(s.turn&&elapsed>=12)stop();
      else if(innerWidth!==s.w||innerHeight!==s.h){s.w=innerWidth;s.h=innerHeight;place(s);}
      return;
    }
    if(!clear(it)||SIT.card){elapsed=0;return;}
    elapsed+=delta;
    if(elapsed<1.8)return;
    lastDay.set(it,clock.day);
    const pair=cast(it);if(!pair)return;
    current={it,pair,story:scenario(it.kind,cityHour(),pair[0].p),w:innerWidth,h:innerHeight};
    speak(current,0);
  });
})(typeof window!=='undefined'?window:null);
