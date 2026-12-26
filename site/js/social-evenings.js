// Общие столы для кафе, баров и клубов. Состав и реплики подтверждает сервер.
(function(){
  'use strict';
  const labels={meet:'Открыты к знакомству',talk:'Посидеть и поболтать',dance:'Вместе на танцпол'};
  const kinds={cafe:'Кафе · ресторан',bar:'Бар',club:'Клуб'};
  const gestures={hello:'👋 Приветствует компанию',toast:'🥂 Поднимает тост',dance:'🎵 Зовёт на танцпол',order:'🍽 Сделал заказ'};
  const errors={account:'Войдите в аккаунт, чтобы сесть за общий стол.',unavailable:'Сейчас вы не можете отправлять сообщения за столом.',
    device:'Вы уже за столом на другом устройстве.',gone:'Встреча уже закончилась.',near:'Сначала зайдите в заведение.',
    duetBusy:'Слишком много попыток. Подождите несколько секунд и повторите.',
    full:'Все места за столом заняты.',choice:'Выберите формат встречи.',existing:'В зале уже есть встреча. Проверьте приглашение или выберите другое заведение.'};
  const get=id=>document.getElementById(id);
  const el=get('socialModal'), body=get('socialList'), form=get('socialForm'), input=get('socialText'), status=get('socialStatus');
  const insideBtn=get('socialInsideBtn');
  const duet=window.createBarDuet({host:el,send,share,close});
  const eveningFilm=el.querySelector('[data-film="02"]'),clubFilm=window.cityStoryTrailer?.('12');
  const hint=el.querySelector('.hint'),defaultHint=hint.textContent;
  const q=new URLSearchParams(location.search);
  const tgInvite=typeof TG==='object'?/^st_([0-9a-f]{16})$/.exec(TG.startParam)?.[1]:null;
  const code=tgInvite||q.get('table');
  let invited=/^[0-9a-f]{16}$/.test(code||'')?code:null,notifyInvite=!!invited;
  let previousBusy=false, tables=[], here=null, table=null, lastRoom=null, signature='', refreshAt=0, motionAt=0;
  let seatedRoom=null,activeSeat=null,leaving=false,focus=null,listed=false;
  let company=null,offer=null,pending=null,starter=null;
  const canPreview=()=>el.hidden&&!table&&!leaving&&online()&&!!acct&&interior?.kind==='cafe'&&!!room();
  function openCompany(preview){
    if(!canPreview()||!preview.valid()||preview.room!==room())return false;
    company=preview;offer=pending=null;
    input.value='';open();return true;
  }
  function confirmCompany(choice){
    if(!company||!choice?.ticket||choice!==offer||pending||el.hidden||!acct||!online()||
       company.room!==room()||!company.valid())return;
    const ticket=choice.ticket;
    const submitted=choice.table?send('join',{id:choice.table.id,ticket}):
      send('open',{name:interior.name,mood:'meet',ticket});
    if(!submitted)return;
    pending=ticket;status.textContent='';render(true);
  }
  const music=()=>button(window.clubBeat.playing()?'🔇 Выключить музыку':'🎵 Включить музыку',async e=>{
    e.target.disabled=true;
    try{await window.clubBeat.toggle();}catch{status.textContent='Не удалось включить звук. Попробуйте ещё раз.';}
    render(true);
  });

  const online=()=>Net.socialTables&&Net.mode==='ws'&&wsSock?.readyState===1;
  const room=()=>sharedRoomId();
  const hereSupported=()=>!!room()&&Object.hasOwn(kinds,interior.kind);
  const inClub=()=>scene==='interior'&&interior?.kind==='club';
  const placeRoom=place=>Object.hasOwn(kinds,place.t)?VenueRoom.key(place.t,place,place.n):null;
  function send(k,data={}){
    if(!online())return false;
    wsSock.send(JSON.stringify({t:'social',k,...data}));
    return true;
  }
  function button(label,run,primary=false){
    const b=document.createElement('button');b.type='button';b.className=primary?'btn primary':'btn';b.textContent=label;b.onclick=run;return b;
  }
  function line(tag,label,parent){
    const n=document.createElement(tag);n.textContent=label;parent.append(n);return n;
  }
  function actions(parent){
    const row=document.createElement('div');row.className='social-actions';parent.append(row);return row;
  }

  function seatPoint(it){
    return it.furn.find(f=>f.spot==='table');
  }
  function seating(it,slot){
    const f=seatPoint(it);if(!f)return null;
    const offsets=[[-1.05,0],[1.05,0],[0,1.05],[0,-1.05]];
    const [dx,dy]=offsets[slot]||offsets[0];
    return {f,x:f.x+dx,y:f.y+dy,hx:-Math.sign(dx),hy:-Math.sign(dy)};
  }
  function socialSeated(key,it){
    if(!table||table.room!==it.room)return false;
    const s=table.people.find(p=>p.id===key);if(!s)return false;
    const pos=seating(it,s.seat);if(!pos)return false;
    if(key===myPid())return Math.hypot(player.ix-pos.x,player.iy-pos.y)<.5;
    const peer=peerRender.get(key);
    return !!peer&&Math.hypot(peer.ix-pos.x,peer.iy-pos.y)<.55;
  }
  function prepareRoom(it,roomId){
    if(!Net.socialTables||!roomId||!Object.hasOwn(kinds,it.kind))return;
    const f=seatPoint(it);if(!f)return;
    f.socialSeat=true;f.taken=false;
    it.npcs=it.npcs.filter(n=>!n.seated||Math.hypot(n.x-f.x,n.y-f.y)>1.25);
  }
  function state(next){
    const old=table;
    // При отмене уже отправленного запроса не пересаживаем игрока по запоздалому ответу.
    if(next?.ticket&&next.ticket!==old?.ticket&&next.ticket!==pending)return;
    table=next?.room===room()?next:null;
    duet.sync(table);
    const person=table?.people.find(p=>p.id===myPid());
    if(!person){
      if(old){status.textContent='Вы вышли из-за общего стола.';seatedRoom=null;activeSeat=null;}
      starter=null;input.value='';
      leaving=false;return;
    }
    window.cityCafeStories?.rememberTable(table);
    const first=!old||old.id!==table.id;
    if(first){
      input.value='';
      starter=company;
      company=offer=pending=null;
      const p=seating(interior,person.seat);
      if(p){
        player.ix=p.x;player.iy=p.y;player.ihx=p.hx;player.ihy=p.hy;player.iwp=null;
        activeSeat=p;seatedRoom=table.room;pushPresence();
      }
      invited=null;notifyInvite=false;
      status.textContent='Вы за общим столом.';
    }else if(table.messages.length){
      const last=table.messages.at(-1),before=old.messages.at(-1);
      if(last.from!==myPid()&&!modIgnored(last.from)&&(last.at!==before?.at||last.from!==before?.from)&&el.hidden){
        setHint('За столом · '+modName(last.name)+': '+messageText(last));
      }
    }
  }
  function messageText(m){
    if(!m.what)return m.text;
    return gestures[m.what]+(m.text?' · '+m.text:'');
  }

  function share(t){
    const url=new URL(location.pathname,location.origin);url.searchParams.set('table',t.id);
    const telegram=typeof TG==='object'&&TG.on&&typeof TG_BOT==='string'&&typeof TG_APP==='string';
    const link=telegram?'https://t.me/'+TG_BOT+'/'+TG_APP+'?startapp=st_'+t.id:url.href;
    const text='Собираемся в «'+t.name+'» в Живой Казани. Присоединяйся к нашему столу.';
    if(telegram&&TG.W?.openTelegramLink){
      TG.W.openTelegramLink('https://t.me/share/url?url='+encodeURIComponent(link)+'&text='+encodeURIComponent(text));
    }else if(navigator.share){navigator.share({title:'Вечер вместе',text,url:link}).catch(()=>copyLink(link));}
    else copyLink(link);
  }
  function copyLink(link){
    if(!navigator.clipboard){showLink(link);return;}
    navigator.clipboard.writeText(link).then(()=>{status.textContent='Ссылка скопирована. Отправьте её компании.';}).catch(()=>showLink(link));
  }
  function showLink(link){
    const wrap=get('socialCopy');wrap.hidden=false;
    const field=wrap.querySelector('input');field.value=link;field.focus();field.select();
  }

  function visit(t){
    invited=t.id;
    close();
    if(scene==='interior')exitInterior();
    window.cityNearbyPlaces.visitRoom(t);
  }
  function venueCard(t,parent){
    const c=document.createElement('section');c.className='social-card';parent.append(c);
    line('strong',t.name,c);
    const same=t.room===room();
    const publicType=labels[t.mood]||labels.meet;
    line('p',publicType+' · '+kinds[t.kind],c);
    line('p',t.count+' из '+t.cap+' за столом'+(same?' · Вы в заведении':' · '+Math.round(Math.hypot(player.x-t.x,player.y-t.y))+' м'),c);
    const b=same?button('Присоединиться',()=>{if(!send('join',{id:t.id}))status.textContent='Подключаемся к городу…';},true)
      :button(scene==='interior'?'Выйти и построить маршрут':'К заведению',()=>visit(t),true);
    b.disabled=t.count>=t.cap&&same;
    if(b.disabled)b.textContent='Стол занят';
    c.append(b);
  }
  function drawTable(){
    const c=document.createElement('section');c.className='social-card';body.append(c);
    line('strong',table.name,c);
    const members=table.people.filter(p=>p.id===myPid()||!modIgnored(p.id));
    line('p',table.count+' из '+table.cap+' за столом',c);
    if(starter?.question&&!table.messages.length){
      const question=starter.question;
      if(members.length===1)line('p','Вы за столом. Когда кто-нибудь сядет рядом, появится тема для знакомства.',c);
      else{
        line('p',starter.name+' подсказывает тему для разговора',c);
        line('p',question,c);
        actions(c).append(button('Вставить в черновик',()=>{
          if(input.value.trim()){input.focus();return;}
          input.value=question;input.focus();
        }));
      }
    }
    if(members.length){
      const people=document.createElement('div');people.className='social-people';c.append(people);
      for(const p of members){
        const self=p.id===myPid(),name=self?'Вы':modName(p.name);
        const row=document.createElement('div');row.className='social-person';people.append(row);
        row.append(self?playerPhotos.avatar('me'):playerPhotos.button(p.id,name));
        const identity=document.createElement('div');row.append(identity);line('b',name,identity);
        if(self)continue;
        const buttons=actions(identity);
        if(Net.contacts&&!starter&&!table.mutual.includes(p.id))buttons.append(button('Лично',()=>{close();openChatPanel('dm',p.id,false);}));
        if(table.mutual.includes(p.id))buttons.append(button('Написать: '+name,()=>{close();openChatPanel('dm',p.id,false);},true));
        else{
          const active=table.wants.includes(p.id);
          const b=button((active?'✓ ':'')+'Пообщаться: '+name,()=>send('contact',{to:p.id}));
          b.setAttribute('aria-pressed',String(active));buttons.append(b);
        }
      }
      if(members.some(p=>p.id!==myPid()&&!table.mutual.includes(p.id)))line('p','Личный чат откроется, если оба захотят пообщаться.',c);
    }
    const row=actions(c);
    row.append(button('👋 Поздороваться со столом',()=>send('react',{what:'hello'})),button('🥂 Тост',()=>send('react',{what:'toast'})),
      button('Позвать друга',()=>share(table)));
    row.append(button('Меню',()=>{
      const f=seatPoint(interior);
      if(f){close();openOrder(f,interior);}
    }));
    if(table.kind==='club')row.append(button('Позвать танцевать',()=>send('react',{what:'dance'})),music());
    if(typeof window.citySaveShot==='function')row.append(button('📷 Снимок',()=>{
      close();requestAnimationFrame(()=>window.citySaveShot('Вечер вместе · '+interior?.name));
    }));
    row.append(button('Встать из-за стола',leave));
    window.cityCafeStories?.renderTable(c,table,send);
    const log=document.createElement('div');log.className='social-log';log.setAttribute('role','log');log.setAttribute('aria-label','Разговор за столом');c.append(log);
    const messages=table.messages.filter(m=>m.from===myPid()||!modIgnored(m.from));
    if(!messages.length)line('p','За столом пока тихо. Поздоровайтесь или начните разговор.',log);
    for(const m of messages){
      const self=m.from===myPid(),name=self?'Вы':modName(m.name);
      const entry=document.createElement('div');entry.className='social-message';log.append(entry);
      entry.append(self?playerPhotos.avatar('me'):playerPhotos.button(m.from,name));
      const text=document.createElement('p');entry.append(text);line('b',name,text);
      text.append(document.createTextNode(' · '+messageText(m)));
    }
    log.scrollTop=log.scrollHeight;
  }
  function showRendezvous(place,hours){
    const card=document.createElement('section');card.className='social-card social-rendezvous';body.append(card);
    const info=document.createElement('div');card.append(info);
    line('small','Место встречи сегодня',info);
    line('h3',place.n,info);
    line('p',hours,info);
    line('p',acct?'Это место сегодня предложено всем. В зале можно открыть стол для знакомства.':'Это место сегодня предложено всем. Чтобы открыть стол в зале, понадобится вход в аккаунт.',info);
    info.append(button('Посмотреть место',()=>{
      close();
      if(!window.cityNearbyPlaces.showRestaurant(place.n))get('nearbyPlacesBtn').click();
    },true));
  }
  // Кнопка вне обновляемого списка: новые сообщения не сбивают фокус плеера.
  function showFilm(club){
    if(!clubFilm)return;
    eveningFilm.hidden=club||!!table;
    if(!club){
      clubFilm.remove();
      hint.textContent=defaultHint;
      return;
    }
    if(!clubFilm.isConnected)body.before(clubFilm);
    if(table)hint.textContent=table.count>1?'«Позвать танцевать» отправит приглашение в чат стола.':
      'Кому отдадите второй браслет? Нажмите «Позвать друга» и отправьте ссылку.';
    else if(online()&&acct&&listed&&hereSupported()&&!here)hint.textContent='«Потанцевать» откроет общий стол. Для своих выберите «Только по ссылке».';
    else hint.textContent='Осталась пара браслетов. Кого возьмёте с собой?';
  }
  function render(force=false){
    const currentRoom=room(),inside=hereSupported();
    const club=inClub()&&(!focus||focus.room===currentRoom);
    form.hidden=!table;
    const name=listed&&!focus&&!inside&&!table&&!tables.length&&scene==='city'&&window.eveningMatch?.venueToday();
    const place=name&&RESTS.find(r=>r.n===name)?.pin;
    const hours=place?(poiOpen(place)?'Сейчас открыто':opensText(place)):'';
    const key=JSON.stringify([currentRoom,club,online(),!!acct,company?.room,offer,pending,table,here,tables,invited,focus?.room,listed,name,hours]);
    if(!force&&signature===key)return;
    const activeStoryControl=body.contains(document.activeElement)&&document.activeElement?.dataset.cafeAction;
    signature=key;body.replaceChildren();
    showFilm(club);
    duet.render((club||scene==='interior'&&interior?.kind==='bar'&&(!focus||focus.room===currentRoom))?currentRoom||interior.name:null);
    if(company&&!table){
      eveningFilm.hidden=true;
      hint.textContent=company.name+' предлагает познакомиться с другими игроками.';
      const choice=offer;
      window.residentCompany.render({body,offer,pending,enabled:online()&&!!acct&&company.valid()&&company.room===currentRoom,
        confirm:()=>confirmCompany(choice),close,button,line,actions});return;
    }
    if(!online()){line('p',club?'Для встреч за столом нужно подключение к городу.':'Подключаемся к городу…',body);return;}
    if(table){
      drawTable();
      if(activeStoryControl){
        const storyControl=body.querySelector('[data-cafe-action="'+CSS.escape(activeStoryControl)+'"]')||
          body.querySelector('[data-cafe-action="passage"]')||body.querySelector('[data-cafe-action="table"]');
        storyControl?.focus({preventScroll:true});
      }
      return;
    }
    if(!listed){line('p','Ищем открытые столы…',body);return;}
    const source=here&&!tables.some(t=>t.id===here.id)?[here,...tables]:tables;
    const sorted=source.filter(t=>!focus||t.room===focus.room)
      .sort((a,b)=>(b.id===invited)-(a.id===invited)||(b.room===currentRoom)-(a.room===currentRoom));
    if(focus){
      const c=document.createElement('section');c.className='social-card';body.append(c);
      line('strong',focus.place.n,c);
      const row=actions(c);
      if(focus.room!==currentRoom)row.append(button('К заведению',()=>{
        const {place}=focus;
        close();
        window.cityNearbyPlaces.visit(place);
      },true));
      row.append(button('Все встречи',()=>open()));
      if(!sorted.length&&focus.room!==currentRoom){
        line('p','Открытых встреч пока нет. В зале можно собрать свою компанию.',c);
      }
    }
    if(inside&&(!focus||focus.room===currentRoom)){
      if(!acct)line('p','Войдите в аккаунт в меню игры, чтобы присоединиться или открыть стол.',body);
      else if(!here){
        const c=document.createElement('section');c.className='social-card';body.append(c);
        line('strong','Открыть стол в «'+interior.name+'»',c);
        const row=actions(c);
        const open=(mood,privateTable=false)=>{status.textContent='';send('open',{name:interior.name,mood,private:privateTable});};
        row.append(button('Познакомиться',()=>open('meet'),true),button('Поболтать',()=>open('talk')),
          button('Только по ссылке',()=>open('talk',true)));
        if(interior.kind==='club')row.append(button('Потанцевать',()=>open('dance')),music());
        line('p','Открытый стол появится в списке встреч. Можно встать в любой момент.',c);
      }
    }
    if(!focus&&!sorted.length){
      line('p',invited?'Компания по этой ссылке уже разошлась. Можно открыть новый стол.':
        inside?'Пока нет открытых столов. Откройте свой и позовите знакомых или подождите гостей.':
          'Пока нет открытых столов.',body);
      if(place)showRendezvous(place,hours);
      if(window.eveningMatch)body.append(button('Сравнить планы с другом',()=>{close();window.eveningMatch.open();}));
      if(!inside)body.append(button('Выбрать заведение',()=>{close();get('nearbyPlacesBtn').click();}));
    }
    for(const t of sorted)venueCard(t,body);
  }
  function request(){
    if(company){
      refreshAt=performance.now()+3500;
      if(!pending&&company.room===room()&&company.valid())send('list',{company:true});
      return;
    }
    const query={};
    if(invited)query.id=invited;
    if(focus)query.venue=focus.room;
    refreshAt=performance.now()+(send('list',query)?3500:500);
  }
  function open(place=null){
    focus=place?{place,room:placeRoom(place)}:null;
    if(el.hidden){previousBusy=player.busy;player.busy=true;el.hidden=false;listed=false;}
    status.textContent='';get('socialCopy').hidden=true;request();render(true);
  }
  function close(){
    if(el.hidden)return;
    duet.hide();
    el.hidden=true;player.busy=previousBusy;
    const previous=company;
    if(pending)send('cancelCompany',{ticket:pending});
    company=offer=pending=null;
    previous?.back();
  }
  function leave(){
    if(leaving)return;
    leaving=send('leave');
    if(!leaving)state(null);
  }
  function receive(d){
    if(d.k==='company'){
      if(!company||pending||company.room!==d.room||room()!==d.room)return;
      if(offer?.ticket!==d.ticket||offer?.table?.count!==d.table?.count||!offer)offer=d;
    }
    else if(d.k==='list'){listed=true;tables=d.tables||[];here=d.here||null;}
    else if(d.k==='table'){
      const oldId=table?.id;
      state(d.table);
      if(oldId!==table?.id)request();
    }
    else if(d.k==='error'){
      if(company)pending=offer=null;
      leaving=false;
      status.textContent=errors[d.e]||'Попробуйте ещё раз.';
      if(el.hidden)setHint(status.textContent);
      request();
    }
    if(!el.hidden)render();
  }
  function disconnect(){
    pending=offer=null;
    listed=false;tables=[];here=null;state(null);
    if(!el.hidden)render(true);
  }
  function tick(){
    const now=performance.now();
    const current=room();
    if(now-motionAt>250){
      motionAt=now;
      insideBtn.hidden=!(online()&&hereSupported()||scene==='interior'&&['bar','club'].includes(interior?.kind));
      insideBtn.textContent=table?'Общий стол':invited?'Приглашение за стол':'Вечер вместе';
      if(seatedRoom&&seatedRoom!==current)state(null);
      if(activeSeat&&Math.hypot(player.ix-activeSeat.x,player.iy-activeSeat.y)>2.1)leave();
      if(lastRoom!==current){
        lastRoom=current;here=null;
        if(!el.hidden)request();
      }
      if(notifyInvite&&online()&&world&&!player.busy&&scene==='city'&&!SIT.card&&
          !document.querySelector('.modal:not([hidden])')){
        notifyInvite=false;open();
      }
    }
    if(!el.hidden&&now>=refreshAt){request();render();}
  }
  get('socialClose').onclick=close;
  insideBtn.onclick=()=>open();
  form.onsubmit=e=>{
    e.preventDefault();
    if(!table||table.room!==room()||form.hidden)return;
    const text=modOutgoing(input.value.trim().slice(0,140));
    if(text&&send('say',{text}))input.value='';
  };
  input.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation();});
  defWatch(tick);
  window.socialEvenings={open,openCompany,canPreview,openVenue:open,canMeetAt:place=>online()&&!!placeRoom(place),
    receive,disconnect,prepareRoom,seated:socialSeated,available:online,
    order(name){if(table&&table.room===room())send('react',{what:'order',text:name});}};
})();
