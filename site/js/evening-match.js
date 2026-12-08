// The v1 question order is part of every shared link. Keep it stable for old evenings.
(function(){
  'use strict';
  const sets=[
    [
      ['Где встретимся?', 'У часов на Баумана', 'У озера Кабан'],
      ['С чего начнём?', 'Чай с эчпочмаком', 'Кофе с собой'],
      ['Где дождёмся друзей?', 'За столиком у окна', 'На Кремлёвской набережной'],
      ['Куда сначала?', 'В маленькое кафе', 'На прогулку по Старо-Татарской слободе'],
      ['Есть свободный час. Куда?', 'К фонтанам на Булаке', 'На чай с кыстыбыем']
    ],[
      ['Как проведём первый час?', 'Поговорим за столом', 'Пойдём слушать музыку'],
      ['Какой стол выберем?', 'На двоих у окна', 'Большой, чтобы подсели ещё'],
      ['Компания только собралась. Что предложишь?', 'Угадать песню с трёх нот', 'Рассказать историю про Казань'],
      ['Освободился микрофон. Твой ход?', 'Спеть дуэтом', 'Загадать песню друзьям'],
      ['К компании подсел новичок. Как познакомимся?', 'Сыграем в две правды и одну ложь', 'Спросим про любимое место в городе'],
      ['Хочется сменить обстановку. Куда?', 'На танцпол', 'В тихую чайную'],
      ['Как будем выбирать музыку?', 'Каждый ставит свой трек', 'Вместе ищем знакомую песню']
    ],[
      ['Чем закончим вечер?', 'Пешком вдоль Кабана', 'Десертом на двоих'],
      ['До такси ещё полчаса. Успеем…', 'Зайти за чак-чаком', 'Пройтись по ночной Баумана'],
      ['Что оставим на память?', 'Общее фото', 'Плейлист нашей компании'],
      ['Кто решит, куда в следующий раз?', 'Позовём друга выбрать место', 'Вернёмся за этот же столик'],
      ['Последняя остановка?', 'Посмотреть на огни Кремля', 'Взять по чаю на дорогу'],
      ['Что повторим завтра?', 'Встречу с той же компанией', 'Прогулку по другому району']
    ]
  ];
  const dayAt=ms=>Math.floor((ms+10800000)/86400000);
  const questions=day=>sets.map(group=>group[day%group.length]);
  const venues=['Дом чая','Татарская усадьба','Биляр','Чирэм','Умай'];
  const venueFor=day=>venues[day%venues.length];
  function decode(token){
    const match=/^ev1_([1-9]\d{4})_([0-7])(?:_([0-7]))?$/.exec(token||'');
    if(!match)return null;
    const result={day:Number(match[1]),mask:Number(match[2])};
    if(match[3]!==undefined)result.original=Number(match[3]);
    return result;
  }
  const maskOf=picks=>parseInt(picks,2);
  const encode=(day,picks,original)=>'ev1_'+day+'_'+maskOf(picks)+(original===undefined?'':'_'+original);
  const labelDay=day=>new Date(day*86400000).toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
  if(typeof module==='object'&&module.exports)module.exports={dayAt,questions,decode,encode,venueFor};
  if(typeof document==='undefined')return;
  const get=id=>document.getElementById(id);
  const modal=get('eveningMatchModal'), body=get('eveningMatchBody');
  if(!body)return;
  const standalone=!modal;
  const incoming=standalone?decode(location.hash.slice(1)):null;
  let day, picks, previousBusy=false, memory={}, stages=new Set();
  const storageKey='zk.evening.v1';
  function loadRounds(){
    try{
      const data=JSON.parse(localStorage.getItem(storageKey));
      if(data&&typeof data==='object'&&!Array.isArray(data))return {...memory,...data};
    }catch{}
    return memory;
  }
  function save(){
    const rounds=loadRounds();
    delete rounds[day];
    memory=Object.fromEntries([...Object.entries(rounds).slice(-29),[day,picks]]);
    try{localStorage.setItem(storageKey,JSON.stringify(memory));}catch{}
  }
  function count(stage){
    if(stages.has(stage)||!/^https?:$/.test(location.protocol))return;
    stages.add(stage);
    try{
      let id=localStorage.getItem('zk.evening.metrics');
      if(!id){id=crypto.randomUUID().replace(/-/g,'');localStorage.setItem('zk.evening.metrics',id);}
      fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
        body:JSON.stringify({a:'story',s:'eveningmatch',st:stage,id})}).catch(()=>{});
    }catch{}
  }
  function node(tag,text,parent){
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  }
  function button(label,fn,primary=false){
    const b=node('button',label,body);b.type='button';b.className='em-button'+(primary?' em-primary':'');b.onclick=fn;return b;
  }
  function heading(text,focus){
    const h=node('h3',text,body);
    if(focus){h.tabIndex=-1;h.focus({preventScroll:true});}
  }
  function shareUrl(){
    const link=new URL('evening.html',location.href);
    link.hash=incoming?.original!==undefined?location.hash:encode(day,picks,incoming?.mask);return link.href;
  }
  async function share(status,copyOnly=false){
    const url=shareUrl(), title='Совпадём в Казани?', text=incoming?'Вот мой выбор на вечер в Казани. Сравним?':'Я придумал вечер в Казани. Выбери свой и посмотрим, где мы совпали.';
    count('shareintent');
    try{
      if(!copyOnly&&typeof TG==='object'&&TG.on&&TG.W?.openTelegramLink){
        TG.W.openTelegramLink('https://t.me/share/url?'+new URLSearchParams({url,text}));return;
      }
      if(!copyOnly&&navigator.share){await navigator.share({title,text,url});return;}
    }catch(e){if(e.name==='AbortError')return;}
    try{await navigator.clipboard.writeText(url);status.textContent='Ссылка скопирована. Отправьте её другу.';}
    catch{
      status.replaceChildren();
      const label=node('label','Ссылка для друга',status),field=node('input','',label);
      field.type='url';field.readOnly=true;field.value=url;field.focus();field.select();
    }
  }
  function goOut(place){
    count('city');
    if(standalone){
      const url=new URL('./',location.href);url.searchParams.set('from','evening-match');
      url.searchParams.set('meet',place||'1');location.assign(url);return;
    }
    close();openPlaces(place);
  }
  function openPlaces(place){
    if(venues.includes(place)&&window.cityNearbyPlaces?.showRestaurant(place))return;
    if(window.socialEvenings?.available())window.socialEvenings.open();
    else get('nearbyPlacesBtn').click();
  }
  function render(focus=false){
    const all=questions(day);
    body.replaceChildren();
    node('p',labelDay(day)+' · '+(picks.length<3?'Выбор '+(picks.length+1)+' из 3':'Три выбора'),body).className='em-step';
    if(picks.length<3){
      heading(all[picks.length][0],focus);
      if(!picks.length)node('p',incoming?'Друг уже выбрал свой вечер. Ответьте на три вопроса, чтобы сравнить.':'Три вопроса про вечер в Казани. Выберите ответы и позовите друга сравнить планы.',body);
      all[picks.length].slice(1).forEach((label,i)=>button(label,()=>{
        picks+=String(i);save();render(true);
      }));
      return;
    }
    const other=incoming?.mask.toString(2).padStart(3,'0');
    const score=other?[...picks].filter((v,i)=>v===other[i]).length:0;
    count('finish');if(other)count('compare');
    heading(other?'Совпали в '+score+' из 3':'Ваш план на вечер',focus);
    const returned=incoming?.original!==undefined;
    const list=node('ul','',body);
    all.forEach((q,i)=>{
      const li=node('li','',list),mine=q[1+Number(picks[i])];
      if(!other)node('strong',mine,li);
      else if(other[i]===picks[i]){node('small','Оба выбрали',li);node('strong',mine,li);}
      else{node('small',returned?'Автор приглашения':'Вы',li);node('strong',mine,li);node('small',returned?'Ответ друга':'Друг',li);node('span',q[1+Number(other[i])],li);}
    });
    if(!returned)node('p',other?'Отправьте свой ответ обратно, чтобы друг тоже увидел сравнение.':'Друг может ответить по ссылке, даже когда вы вышли из игры.',body);
    const status=document.createElement('div');status.setAttribute('role','status');
    button(returned?'Поделиться сравнением':other?'Отправить свой ответ':'Отправить другу',()=>share(status),!returned);
    button('Скопировать ссылку',()=>share(status,true));
    body.append(status);
    if(other){
      const place=venueFor(day);
      button('Встретиться в «'+place+'»',()=>goOut(place),returned);
    }else button('К встречам в городе',()=>goOut());
  }
  function open(){
    if(modal&&!modal.hidden)return;
    day=incoming?.day??dayAt(Date.now());
    const saved=loadRounds()[day];picks=typeof saved==='string'&&/^[01]{0,3}$/.test(saved)?saved:'';
    if(incoming?.original!==undefined)picks=incoming.original.toString(2).padStart(3,'0');
    if(modal){previousBusy=player.busy;player.busy=true;modal.hidden=false;}
    count(incoming?'invited':'start');render();
  }
  function close(){if(!modal||modal.hidden)return;modal.hidden=true;player.busy=previousBusy;}
  if(standalone){open();return;}
  get('eveningMatchClose').onclick=close;
  const venueToday=()=>venueFor(dayAt(Date.now()));
  window.eveningMatch={open,venueToday};
  const meet=new URLSearchParams(location.search).get('meet');
  if(meet==='1'||meet==='today'||venues.includes(meet)){
    let pending=true;
    defWatch(()=>{
      if(!pending||!world||player.busy||scene!=='city'||SIT.card||document.querySelector('.modal:not([hidden])'))return;
      pending=false;const url=new URL(location.href);url.searchParams.delete('meet');history.replaceState(null,'',url);
      openPlaces(meet==='today'?venueToday():meet);
    });
  }
})();
