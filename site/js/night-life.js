// Night errands live on the board; these are the after-22:30 places and activities.
(function(root){
  'use strict';
  function hour(){return typeof cityHour==='function'?cityHour():12;}
  function night(){const h=hour();return h>=22.5||h<5;}
  function inWindow(a,b){const h=hour();return a<b?h>=a&&h<b:h>=a||h<b;}
  function findHint(hints){
    if(typeof world==='undefined'||!world?.pois)return null;
    const hs=(hints||[]).map(x=>String(x).toLowerCase());
    return world.pois.find(p=>p.n&&hs.some(h=>(p.n+' '+(p.st||'')).toLowerCase().includes(h)))||null;
  }
  function kremlinPoint(){
    if(world&&world.kremlin)return {x:world.kremlin.x,y:world.kremlin.y+80,n:'Кремлёвская набережная'};
    return findHint(['набереж','кремл'])||{x:player.x,y:player.y,n:'Кремлёвская набережная'};
  }
  function teaPoint(){return findHint(['чайхан','бауман'])||findHint(['кафе','бауман']);}
  function roofPoint(){return findHint(['петербург','сукон'])||findHint(['петербург']);}
  function go(place){
    if(!place){if(typeof setHint==='function')setHint('Место ещё не загрузилось.');return;}
    if(typeof openRouteModal==='function')openRouteModal(place);
    else if(typeof startWalkNav==='function')startWalkNav(place);
  }
  function near(place,r){return place&&typeof player!=='undefined'&&Math.hypot(player.x-place.x,player.y-place.y)<(r||28);}
  function mood(n){if(typeof player!=='undefined')player.mood=Math.max(0,Math.min(100,(player.mood||0)+n));}
  function food(n){if(typeof player!=='undefined')player.food=Math.max(0,Math.min(100,(player.food||0)+n));}
  function card(title,text,choices){
    if(typeof sitCard==='function')sitCard({icon:'🌙',title,text,ttl:0,choices,tone:'good'});
    else if(typeof setHint==='function')setHint(text);
  }
  function lights(){
    const place=kremlinPoint();
    if(!near(place,40)){go(place);return;}
    mood(10);
    if(typeof showVibe==='function')showVibe('embankment','Кремлёвская набережная · огни над Казанкой.');
    if(typeof addEvent==='function')addEvent('Огни над Казанкой: Кремль в подсветке. Настроение +10','say');
    card('Огни над Казанкой','Постояли у воды. Кремль светится, Казанка тёмная и тихая.',[
      {t:'Открытка «Ночная Казань»',primary:true,run:()=>{if(root.cityPostcard)cityPostcard.open({live:true,place:'Ночная Казань'});}},
      {t:'Пойти дальше',run:()=>{}}
    ]);
  }
  function tea(){
    const place=teaPoint();
    if(place&&!near(place,40)){go(place);return;}
    mood(8);food(12);
    if(typeof showVibe==='function')showVibe('tea','Чайхана на Баумана · горячий чай и эчпочмак.');
    let rumor='Полуночники говорят, что дворники уже метут Баумана к утру.';
    try{
      const pack=(root.cityGossip||[]).find(g=>g.lines&&g.lines.length);
      if(pack)rumor=pack.lines[Math.floor(Math.random()*pack.lines.length)].replace('{name}',player.name||'сосед').replace('{street}','Баумана');
    }catch(e){}
    if(typeof addEvent==='function')addEvent('Чайхана на Баумана: чак-чак и ночной слух.','say');
    card('Чайхана для полуночников','Чак-чак ещё тёплый. '+rumor,[{t:'Спасибо',primary:true,run:()=>{}}]);
  }
  function taxiNight(){
    if(typeof setHint==='function')setHint('Ночная смена: тариф такси ×1.3 до 3:00. Сядьте в машину или вызовите такси.');
    if(typeof addEvent==='function')addEvent('Такси-разговоры: ночной тариф выше, город не спит.','say');
  }
  function roof(){
    const place=roofPoint()||kremlinPoint();
    if(place&&!near(place,50)){go(place);return;}
    mood(12);
    const snow=typeof weather!=='undefined'&&(weather.kind==='snow'||weather.ice);
    const line=snow?'Снег садится на Суконку, и крыша будто выше облаков.':'Звёзды над Суконкой. Город внизу ещё не спит.';
    if(typeof PROG!=='undefined'){PROG.ach=PROG.ach||{};if(!PROG.ach.owl){PROG.ach.owl=Date.now();if(typeof progSave==='function')progSave();}}
    if(typeof addEvent==='function')addEvent(line+' Настроение +12. Значок «Сова».','say');
    card('Звёзды над Суконкой',line,[{t:'Посидеть ещё',primary:true,run:()=>{}}]);
  }
  function cards(withClubs=false){
    const out=[];
    if(withClubs&&typeof clubShift==='function'&&typeof openClubList==='function'&&typeof scene!=='undefined'&&scene==='city'){
      const shift=clubShift();
      if(shift.open||inWindow(16,17))out.push({title:'Клубы Казани · 18+',
        text:shift.open?shift.show+' · танцпол и общие столы до 06:00':'Сегодня с 17:00 · расписание по часам игры',
        label:'Выбрать клуб',run:openClubList});
    }
    if(!night())return out;
    if(inWindow(22.5,1))out.push({title:'Огни над Казанкой',text:'Кремлёвская набережная · 22:30–01:00 · настроение +10',label:'К воде',run:lights});
    if(inWindow(23,3))out.push({title:'Чайхана на Баумана',text:'Чак-чак и полуночники · 23:00–03:00',label:'Зайти',run:tea});
    if(inWindow(0,3))out.push({title:'Такси-разговоры',text:'Ночная смена · тариф ×1.3 · до 03:00',label:'На линию',run:taxiNight});
    if(inWindow(22.5,2))out.push({title:'Звёзды над Суконкой',text:'Крыша на Петербургской · 22:30–02:00',label:'Подняться',run:roof});
    return out;
  }
  function paintToday(panel){
    if(!panel)return;
    const list=cards(true);if(!list.length)return;
    const box=document.createElement('div');
    box.style.cssText='margin:8px 0;padding:8px 0;border-top:1px solid rgba(0,0,0,.08)';
    const h=document.createElement('b');h.textContent='Ночная Казань';box.append(h);
    for(const c of list){
      const row=document.createElement('div');row.style.cssText='margin-top:6px';
      row.textContent=c.title+' — '+c.text+' ';
      const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=c.label;
      b.addEventListener('click',()=>{if(root.cityPhone)cityPhone.close();c.run();});
      row.append(b);box.append(row);
    }
    panel.append(box);
  }
  function taxiMul(){return inWindow(0,3)?1.3:1;}
  const api={cards,paintToday,night,taxiMul,lights,tea,roof,taxiNight};
  root.cityNightLife=api;
  if(typeof module==='object'&&module.exports)module.exports={nightHours:inWindow,taxiMul};
  if(typeof TAXI!=='undefined'){
    const base=TAXI.base,km=TAXI.km;
    setInterval(()=>{const m=taxiMul();TAXI.base=Math.round(base*m);TAXI.km=Math.round(km*m);},2000);
  }
})(typeof window!=='undefined'?window:globalThis);
