// Связь личной встречи с добровольными встречами за общим столом.
// Все подсказки фиксированы. В открытый чат не попадают реплики, выбор и имя жителя.
(function(root){
  'use strict';
  const starters={
    caliya:'Если бы можно было отправить другу одну открытку из Казани, что было бы на ней?',
    ctimur:'Откуда в Казани лучше всего рисовать закат?',
    alsu:'Где в Казани вы в последний раз слышали живую музыку?',
    lenar:'Какой звук вы бы записали для человека, который скучает по Казани?',
    aliya:'Куда в Казани мог бы спрятаться Зилант на выходные?',
    zulfiya:'Какое татарское слово вы бы первым объяснили друзьям из другого города?',
    marat:'На какой матч в Казани вы бы взяли с собой всю компанию?',
    ildar:'Какую дворовую игру стоит вернуть этим летом?',
    gulnara:'Где вы встречали самый уютный дворик Казани?',
    fidania:'Какой цветок вам напоминает о доме?',
    rinat:'Какую книгу вы бы взяли в кафе для обмена?',
    aigul:'С какого блюда вы бы начали знакомство с Казанью?',
    cnail:'Что бы вы достали из волшебной шляпы, чтобы удивить весь Кремль?',
    crobert:'Какой казанский силуэт вы бы узнали даже по тени?',
    cgleb:'Где в Казани можно стереть подошвы и даже не заметить?',
    cedgar:'Какая у вас любимая короткая дорога через дворы?'
  };
  function present(w,it){
    if(!w?.residentMeet||!it||it.kind!=='cafe'||!it.room||typeof interior==='undefined'||
        interior!==it||scene!=='interior'||!it.npcs.includes(w))return false;
    const host=it.npcs.find(n=>n.residentMeet==='host');
    if(!host||!root.residentLife?.atTable(host.folk)||!it.furn.some(f=>f.socialSeat))return false;
    return [host,w].every(n=>{
      const p=root.residentLife.current(n.folk);
      return p&&!p.muted&&p.phase!=='hurt';
    });
  }
  function available(w){
    return typeof chatNpc!=='undefined'&&chatNpc===w&&root.socialEvenings?.canPreview?.()&&present(w,interior);
  }
  function open(w){
    if(!available(w)||typeof chatRequest!=='undefined'&&chatRequest)return false;
    const it=interior,valid=()=>present(w,it);
    const preview={
      room:it.room,name:w.p.name,question:starters[w.folk],valid,
      back(){if(valid()&&!chatNpc&&!player.busy)openChat(w);}
    };
    closeChat();
    if(root.socialEvenings.openCompany(preview))return true;
    preview.back();return false;
  }
  function render({body,offer,pending,enabled,confirm,close,button,line,actions}){
    const card=document.createElement('section');card.className='social-card';body.append(card);
    line('strong','Общий стол · '+interior.name,card);
    const t=offer?.table;
    if(!enabled)line('p','Сейчас подключиться к столу не получится. Можно продолжить встречу здесь.',card);
    else if(pending)line('p','Ждём подтверждения. Пока можно передумать.',card);
    else if(!offer)line('p','Проверяем свободные места…',card);
    else if(t&&t.count>=t.cap)line('p','Все места за общим столом заняты. Посидим пока здесь?',card);
    else if(!offer.ticket)line('p','Сейчас в этом кафе нет доступной встречи.',card);
    else{
      line('p',t?'За столом '+t.count+' из '+t.cap+'. Можно присоединиться к другим игрокам.':
        'В кафе пока нет открытых встреч. Можно собрать свою компанию и дождаться других игроков.',card);
      line('p','Вы пересядете за общий стол. Участники увидят ваше игровое имя и аватар. Личная беседа останется здесь.',card);
      actions(card).append(button(t?'Пересесть к игрокам':'Открыть стол для всех',confirm,true));
    }
    actions(card).append(button(pending?'Отменить переход':'Продолжить личную беседу',close));
  }
  root.residentCompany={available,open,render};
})(window);
