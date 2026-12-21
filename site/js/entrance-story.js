// Вечер у подъезда. Участие добровольное, путь домой и обычная кнопка входа остаются свободны.
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const endings={
    bag:{
      label:'Пошуршать пакетом Бари',
      result:'Рыжий отпускает ключи и целиком залезает в пустой пакет. Фидания забирает связку. Бари заглядывает внутрь. «А я думал, ему рыба нужна. Ему недвижимость нужна».',
      memory:'На лавке лежит пакет с вырезанным окошком. Бари приподнимает край. «Председатель дома. Приём по записи».'
    },
    vote:{
      label:'Кто за возврат ключей? Поднимите лапу!',
      result:'Борис поднимает руку. Бари тоже. Рыжий тянет лапу к пуговице на рукаве Бориса. Фидания тут же забирает ключи. «Единогласно», — объявляет Борис.',
      memory:'Борис подвигается на лавке. «О, секретарь собрания! Записывай. Первым вопросом у нас сметана».'
    },
    owner:{
      label:'Спросить у Фидании, как его зовут',
      result:'«Рыжик!» Кот даже ухом не ведёт. «Ринат Маратович, домой!» Кот вскакивает, Фидания подбирает ключи. Бари кивает. «Субординация».',
      memory:'Рыжий клюёт носом у домофона. Стоит шепнуть «Ринат Маратович», как одно ухо поворачивается к вам.'
    }
  };
  const memory=()=>Object.hasOwn(endings,PROG.entranceStory)?endings[PROG.entranceStory]:null;
  const travelling=()=>player.escort||player.busPlan||taxiCall||JOURNEY.rental||
    (player.navDest&&!player.navPaused)||(typeof TP!=='undefined'&&TP.ride);
  const walking=()=>world&&scene==='city'&&!player.inside&&!player.vehicle&&!player.bus&&!player.waitingStop&&!player.goingHome&&!travelling()&&player.state==='ok';
  const atBench=()=>walking()&&homeNearEnough()&&!SIT.card&&!cine&&(!acct||Net.syncReady);
  const available=()=>gHour()>=18&&atBench();
  let offeredDay=-1;
  const modal=document.createElement('div');
  modal.id='entranceStoryModal';modal.className='modal';modal.hidden=true;
  modal.innerHTML='<div class="box"><h2>У подъезда · Председатель</h2>'+
    '<div class="stack" id="entranceStoryBody"></div>'+
    '<div class="row"><button id="entranceStoryClose" type="button" class="btn">Пройти мимо</button></div></div>';
  document.body.append(modal);
  const body=$('entranceStoryBody'),leave=$('entranceStoryClose');
  function button(label,run,id){
    const b=document.createElement('button');b.type='button';b.className='btn';
    b.textContent=label;b.onclick=run;if(id)b.id=id;return b;
  }
  function line(text,id){
    const p=document.createElement('p');p.textContent=text;if(id)p.id=id;
    body.append(p);return p;
  }
  function close(){
    if(modal.hidden)return;
    modal.hidden=true;player.busy=false;body.replaceChildren();
    cityObjectives.refresh();
  }
  leave.onclick=close;
  function benchPoint(home){
    const door=homeDoorOf(home);
    if(folkPointOk(door.x,door.y)&&!onCarriageway(door.x,door.y))return door;
    // У некоторых домов стандартная точка внутри стены. Ищем место со стороны
    // игрока, оставляя 3 м запаса к границе homeNearEnough() для пешего маршрута.
    const {cx,cy,bb}=home,limit=bb?Math.max(22,(bb[2]-bb[0])/2+6,(bb[3]-bb[1])/2+6):22;
    const from=Math.atan2(player.y-cy,player.x-cx);
    for(let r=4;r<=limit;r+=2)for(let k=0;k<16;k++){
      const angle=from+Math.ceil(k/2)*(k%2?1:-1)*Math.PI/8;
      const x=cx+Math.cos(angle)*r,y=cy+Math.sin(angle)*r;
      if(folkPointOk(x,y)&&!onCarriageway(x,y))return {x,y};
    }
    return null;
  }
  function route(){
    if(!walking())return;
    // У дальнего дома может ещё не быть загруженного контура. Поездка ведёт
    // на улицу и не включает автоматический вход в квартиру через homeGo().
    const home=player.home||(player.homeAt&&homeAt(...player.homeAt));
    const dest=home?benchPoint(home):player.homeAt&&{x:player.homeAt[0],y:player.homeAt[1]};
    if(!dest){
      $('entranceStoryHint').textContent='К лавке нет прямой дороги. Вернитесь домой и выйдите из квартиры во двор.';
      $('entranceStoryRoute').remove();return;
    }
    close();
    openRouteModal({x:dest.x,y:dest.y,n:'Лавка у подъезда',kind:'Соседи',door:!inBuilding(dest.x,dest.y)});
  }
  function directions(){
    body.replaceChildren();leave.textContent='Закрыть';
    line('Борис и Бари собираются на лавке у вашего подъезда с 18:00 до полуночи. Подойдите пешком и откройте «У подъезда» в меню.','entranceStoryHint');
    if(!player.home&&!player.homeAt){
      line('Нужен свой дом. Выбрать жильё можно в разделе «Работа и жильё».');
    }else if(player.escort){
      line('Вы идёте за спутником. Чтобы задержаться у лавки, выберите «Идти самому».');
    }else if(travelling()&&!player.goingHome){
      line('Завершите поездку или поставьте пеший маршрут на паузу у лавки.');
    }else if(!walking()){
      line(player.goingHome?'После возвращения домой выйдите из квартиры во двор.':'К лавке можно подойти только пешком со двора.');
    }else if(SIT.card||cine){
      line('Сначала завершите текущую встречу.');
    }else if(acct&&!Net.syncReady){
      line('Дождитесь подключения к городу.');
    }else if(!homeNearEnough()){
      body.append(button('Показать маршрут к лавке',route,'entranceStoryRoute'));
    }
  }
  function choose(key){
    if(!atBench()){directions();return;}
    const ending=endings[key];
    PROG.entranceStory=key;progSave();
    body.replaceChildren();
    line(ending.result,'entranceStoryResult');
    leave.textContent='До встречи';leave.focus();
  }
  function choices(video){
    if(!(video?atBench():available())){directions();return;}
    body.replaceChildren();
    if(!video?.ended)line('Борис кивает на кота. «Ты за ключами? Они у председателя». Бари добавляет: «Он сегодня только рыбой берёт».');
    line('Под лапой у рыжего кота звенят ключи с красным брелоком. Фидания узнаёт свою связку. «Мне бы домой, пока суп не выкипел!»');
    for(const [key,ending] of Object.entries(endings)){
      const b=button(ending.label,()=>choose(key));
      b.dataset.entranceChoice=key;body.append(b);
    }
    leave.textContent='Пройти мимо';
    body.querySelector('button').focus();
  }
  function open(){
    if(!modal.hidden)return;
    if(!$('menuModal').hidden)$('menuClose').click();
    if(player.busy)return;
    player.busy=true;modal.hidden=false;
    if(!available()){directions();return;}
    // У лавки останавливаем только обычную ходьбу по клику на карту.
    // Поездки не прерываем, пеший маршрут на паузе можно продолжить.
    if(player.waypoints){
      player.waypoints=null;player.route=null;player.crossWait=false;player.talkTarget=null;
    }
    offeredDay=clock.day;
    const past=memory(),film=window.cityStoryTrailer?.('16');
    // Проверяем время при запуске. Уже начатый разговор можно закончить и после полуночи.
    if(film)film.addEventListener('click',e=>{
      if(!available()){e.stopImmediatePropagation();directions();}
    },true);
    if(past){
      line(past.memory,'entranceStoryMemory');
      if(film)body.append(film);
      body.append(button('Сыграть иначе',()=>choices(),'entranceStoryReplay'));
      leave.textContent='До встречи';return;
    }
    if(!film){choices();return;}
    line('У домофона Фидания в третий раз проверяет карманы. На лавке рядом с Бари сидит Борис, слегка навеселе. Он заговорщически подмигивает вам.');
    film.addEventListener('click',()=>{
      if(!window.cityTrailerOpen('16'))return;
      // В фазе захвата видео ещё на месте, даже после повтора. При ошибке
      // или досрочном выходе показываем пропущенные реплики текстом.
      $('cityTrailerModal').addEventListener('close',e=>{
        if(body.contains(film))choices(e.currentTarget.querySelector('video'));
      },{once:true,capture:true});
    });
    body.append(film,button('Играть без видео',()=>choices(),'entranceStorySkip'));
    leave.textContent='Пройти мимо';
  }
  const entry=button('🐈 У подъезда · Председатель',open,'entranceStoryBtn');
  entry.setAttribute('aria-haspopup','dialog');entry.setAttribute('aria-controls',modal.id);
  $('courtyardBtn').after(entry);
  cityObjectives.register({priority:35,read(){
    if(player.busy||clock.day===offeredDay||memory()||!available())return null;
    return {id:'entrance-story',context:'У подъезда',title:'Куда делись ключи Фидании?',
      text:'Борис и Бари на лавке у вашего дома явно что-то знают.',label:'Подойти к лавке',run:open};
  }});
})();
