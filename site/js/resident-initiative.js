// Уличное знакомство. Персонаж сначала окликает с тротуара, а игрок сам
// решает, отвечать ли. Карта и управление при оклике остаются свободными.
(function(root){
  'use strict';
  const life=root.residentLife,goals=root.cityObjectives;
  if(!life?.street||!goals||typeof defWatch!=='function')return;
  const distance=p=>Math.hypot(player.x-p.x,player.y-p.y);
  const blocked=()=>root.zkNoSave||!gameStarted||!world||document.hidden||scene!=='city'||
    player.state!=='ok'||player.busy||player.inside||player.bus||player.vehicle||player.navDest||
    player.waitingStop||player.escort||player.talkTarget||player.job||companion||chatNpc||cine||
    SIT.queue.length||root.zkStarterRoute&&!root.zkStarterRoute.done||
    typeof rwAlertOn==='function'&&rwAlertOn()||
    typeof acct!=='undefined'&&acct&&!Net.syncReady||!life.street.free()||
    !!document.querySelector('.modal:not([hidden]), #arrivalIntroModal:not([hidden]), #vibeShot:not([hidden]), #zkTodayPanel:not([hidden])');
  const key=w=>'hello.'+(w.folk||hashStr([w.p.name,w.p.age,w.p.job].join('/')));
  function free(w,held=false){
    if(!w?.p?.name||!(w.p.age>=18)||w.role!=='resident'||w.temp||w.rally||w.rallySlot||w.sitBy!=null||
       w.bus||w.inside||w.companion||w.keep||w.isInterior||w.sideStep||w.filming)return false;
    if(w.folk||w.p.folk)return !!w.folk&&!!life.street.offer(w);
    return held?w.state==='gather':(w.state==='idle'||w.state==='walk')&&!w.say?.ttl;
  }
  function find(){
    let best=null,score=Infinity;
    for(const w of walkers){
      const d=distance(w);
      if(!(d>=.7&&d<=13)||!free(w)||player.cool?.[key(w)]>clock.minutes)continue;
      const rank=d-(w.folk?15:0);
      if(rank>=score||onCarriageway(w.x,w.y)||!clearLine(player.x,player.y,w.x,w.y))continue;
      best=w;score=rank;
    }
    return best;
  }
  function line(w){
    if(w.folk)return life.street.offer(w);
    const job=String(w.p.job||'');
    if(/водител|такси|курьер/i.test(job))return 'Слушай, весь день по городу, а чаю так и не попил'+(w.p.female?'а':'')+'. Составишь компанию?';
    if(/учител|педагог|библиотек/i.test(job))return 'Собираю истории про наш город. Какая улица в Казани тебе больше всего запомнилась?';
    if(/фотограф|дизайн|худож/i.test(job))return 'Хочу нарисовать Казань без Кремля, чтобы всё равно узнали. Есть идея?';
    if(cityHour()<5)return 'Тоже не спится? Спорим, ты знаешь в Казани место, где уже пекут первый хлеб?';
    if(cityHour()>=18)return 'Как тебе вечер? Давай придумаем, куда ещё заглянуть, пока город не уснул.';
    if(w.p.age>=55)return 'В детстве мы загадывали желание на мосту через Булак. А у тебя есть такое место?';
    return ['У нас спор. Где лучше гулять, у Кабана или у Казанки? Поможешь рассудить?',
      'У меня полчаса до встречи. Составишь компанию? Покажу, куда люблю заглядывать.',
      'Считаю, сколько сегодня встречу тёзок. Как тебя зовут?'][hashStr(w.p.name)%3];
  }
  function placeFor(w){
    const v=root.residentMeet.pick(w.folk);
    if(!v||distance(v)>240)return null;
    if(w.folk)return v;
    // Сопровождающий идёт по названию. У сетевых кафе бывают одноимённые точки.
    const dest=resolvePlace(v.name,w.x,w.y);
    return dest?.poi?.t==='cafe'&&Math.hypot(dest.x-v.x,dest.y-v.y)<.1?v:null;
  }
  let offer=null,elapsed=0,scan=0;
  function valid(a){
    return a.cool===player.cool&&walkers.includes(a.w)&&a.w.p===a.person&&distance(a.w)<16&&
      free(a.w,true)&&clearLine(player.x,player.y,a.w.x,a.w.y);
  }
  function release(a){
    if(a!==offer)return;
    offer=null;
    const w=a.w;
    if(w.say===a.bubble)w.say=null;
    if(w.state==='gather'&&w.p===a.person&&!w.rally)w.state=a.state;
    if(a.card){
      if(SIT.card===a.card)closeSitCardObj(a.card);
      else if(SIT.queue.includes(a.card))SIT.queue=SIT.queue.filter(c=>c!==a.card);
    }
  }
  function answer(a,what){
    if(offer!==a)return;
    const ok=!blocked()&&!SIT.card&&valid(a);
    release(a);
    if(!ok)return;
    const w=a.w,v=a.venue;
    if(what==='pass'){
      player.cool[key(w)]=clock.minutes+1440;
      player.cool.helloAfter=clock.minutes+30;
      saveState();say(w,'Хорошо. Приятной прогулки!',3);return;
    }
    if(what==='cafe'){
      if(!root.residentMeet.available(v)||(!w.folk&&placeFor(w)?.room!==v.room)){
        setHint('Здесь уже не получится встретиться. Можно поговорить на улице.');return;
      }
      if(w.folk){
        if(life.street.accept(w,v))life.reply(w.folk,distance(v)<=180?'walk':'route');
        return;
      }
    }
    w.p.memory??=[];
    w.p.memory.push({role:'assistant',content:a.text});
    if(what==='talk'){openChat(w);return;}
    const go=what==='cafe';
    w.p.memory.push({role:'user',content:go?'[Идём вместе в «'+v.name+'».]':'[Гуляем вместе.]'});
    startCompanion(w,go?'go':'follow',go?v.name:null);
    if(go&&companion?.w===w&&companion.dest){
      companion.autoIn=true;followPlayer();
    }
  }
  function show(a){
    if(a!==offer||a.card||blocked()||SIT.card||!valid(a))return;
    const w=a.w,v=a.venue=placeFor(w);
    const choices=[];
    if(v)choices.push({t:(w.folk?'Встретиться в «':'Пойти вместе в «')+v.name+'» · '+Math.round(distance(v))+' м',primary:true,run:()=>answer(a,'cafe')});
    else if(!w.folk)choices.push({t:'Пройтись вместе',primary:true,run:()=>answer(a,'walk')});
    choices.push({t:'Поговорить здесь',primary:!choices.length,run:()=>answer(a,'talk')},
      {t:'Не сегодня',run:()=>answer(a,'pass')});
    a.left=45;
    a.card=sitCard({title:w.p.name+' · Персонаж игры',icon:'👋',tone:'good',text:a.text,choices});
  }
  goals.register({priority:25,read(){
    if(!offer||offer.card)return null;
    const a=offer;
    return {id:'street-hello',title:a.person.name+' обращается к вам',context:'Персонаж игры · рядом',
      text:a.text,label:'Ответить',run:()=>show(a)};
  }});
  defWatch(dt=>{
    scan+=dt;if(scan<.6)return;
    const delta=scan;scan=0;
    if(offer){
      const a=offer;a.left-=delta;
      if(a.left<0||SIT.card!==(a.card||null)||blocked()||!valid(a))release(a);
      return;
    }
    if(player.cool?.helloAfter>clock.minutes||SIT.card)return;
    const goal=goals.active();
    if(goal&&!String(goal.id).startsWith('tut-')||blocked())return;
    elapsed+=delta;if(elapsed<12)return;
    const w=find();if(!w)return;
    // player.cool восстанавливается с прогрессом. Даже при повторном входе
    // один и тот же прохожий не окликает игрока чаще раза в сутки.
    const text=line(w),cool=player.cool??={};
    for(const k of Object.keys(cool))if(k.startsWith('hello.')&&cool[k]<=clock.minutes)delete cool[k];
    cool.helloAfter=clock.minutes+8;cool[key(w)]=clock.minutes+1440;
    offer={w,person:w.p,cool,text,state:w.state,left:20};
    if(!w.folk){w.state='gather';w.gatherTtl=90;}
    faceTo(w,player.x,player.y);say(w,'Можно тебя на минутку?',5);offer.bubble=w.say;
    goals.refresh();
  });
})(window);
