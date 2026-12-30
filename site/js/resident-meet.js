// Личная встреча живёт только в текущем интерьере. Серверный стол игроков не занимаем.
(function(){
  'use strict';
  let active=null;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const known=id=>FOLK.list.find(f=>f.id===id);
  const full=room=>typeof Net!=='undefined'&&(Net.rooms?.get(room)||0)>=VenueRoom.capacity(room);
  const toVenue=p=>({room:VenueRoom.key('cafe',p,p.n),kind:'cafe',name:p.n,x:p.x,y:p.y});

  // В сохранении координаты могли округлиться до метра. В идентификаторе они точнее.
  function pin(v){
    if(!v||v.kind!=='cafe'||typeof v.name!=='string'||!v.name.trim()||!v.room)return null;
    const m=/^v1:cafe:(-?\d+):(-?\d+):[0-9a-f]{8}$/.exec(v.room);
    if(!m||![v.x,v.y].every(Number.isFinite))return null;
    const p={t:'cafe',n:v.name,x:Number(m[1])/10,y:Number(m[2])/10};
    return distance(v,p)<1&&VenueRoom.key(p.t,p,p.n)===v.room?p:null;
  }
  function loaded(v,p){
    const points=typeof poisAround==='function'?poisAround(p.x,p.y,1):world.pois;
    return points.find(q=>q.t==='cafe'&&distance(q,p)<.12&&VenueRoom.key(q.t,q,q.n)===v.room);
  }
  function isHere(it,venue){
    return !!(it&&it.kind==='cafe'&&pin(venue)&&it.room===venue.room);
  }
  function available(venue){
    const p=pin(venue);
    if(!p||!world||full(venue.room))return false;
    const local=loaded(venue,p);
    // В другом районе часы работы повторно проверит штатная дверь после загрузки.
    return !local||poiOpen(local);
  }
  function pick(id,exclude){
    if(!world?.pois||!player)return null;
    const work=known(id)?.places?.work;
    let best=null,score=Infinity;
    for(const p of world.pois){
      if(p.t!=='cafe'||typeof p.n!=='string'||!p.n.trim()||p.n.length>160)continue;
      const d=distance(p,player);
      if(!Number.isFinite(d)||d>=score||!poiOpen(p))continue;
      if(work?.inside&&distance(work,p)<.12)continue;
      const v=toVenue(p);
      if(!v.room||v.room===exclude||full(v.room))continue;
      // При прочих равных выбираем кафе с запасом времени на дорогу.
      const later=cityHour()+.75;
      const closing=!openAt(p,clock.day+Math.floor(later/24),later%24);
      const penalty=closing?5000:/шаурм|донер|кебаб|фастфуд|киоск/i.test(p.n)?250:0;
      if(d+penalty<score){score=d+penalty;best=v;}
    }
    return best;
  }
  function route(venue,walk=false){
    const p=pin(venue);
    const stop=text=>{setHint(text);return false;};
    if(!world||!p)return stop('Адрес кафе не найден. Выберите другое место.');
    if(scene!=='city'||player.inside)return stop('Выйдите на улицу, чтобы проложить маршрут.');
    if(player.bus||player.vehicle?.kind==='taxi'||player.state!=='ok')return stop('Сначала завершите поездку и выйдите на улицу.');
    if(full(venue.room))return stop('В кафе пока нет свободных мест. Попробуйте чуть позже.');
    const local=loaded(venue,p);
    if(local&&!poiOpen(local))return stop('«'+local.n+'» '+opensText(local)+'.');
    if(local&&!player.vehicle){
      // Используем настоящую точку входа, проверки расстояния и стандартный выбор транспорта.
      window.cityNearbyPlaces.visitRoom(toVenue(local),walk);
    }else{
      const target=local||p;
      openRouteModal({x:target.x,y:target.y,n:target.n,kind:'кафе',
        venue:{x:target.x,y:target.y,t:'cafe',n:target.n}});
    }
    return true;
  }

  // Друзья из другого района могут ещё не входить в FOLK.list. Только на время
  // встречи подключаем ту же персону, без фиктивного дома в районе игрока.
  function resident(id,venue){
    if(!id||!FOLK.ready)return null;
    const current=known(id);
    if(current)return current;
    const src=[window.cityFolk2,window.cityFolk3,window.cityFolkColor]
      .map(list=>list?.find(f=>f.id===id)).find(Boolean);
    if(!src)return null;
    const saved=FOLK.save[id]||{},p=folkPersona(src);
    if(Array.isArray(saved.mem))p.memory=saved.mem.slice(-12);
    return {...src,p,met:saved.met||0,last:saved.last||0,greet:saved.greet||0,
      ward:src.district,places:{meet:{...venue,inside:true}},at:'meet',meetingGuest:true};
  }
  function release(f,it){
    delete f.residentMeeting;
    if(f.meetingGuest){
      FOLK.save[f.id]={met:f.met,last:f.last,greet:f.greet,mem:f.p.memory.slice(-12)};
      const i=FOLK.list.indexOf(f);
      if(i!==-1)FOLK.list.splice(i,1);
    }else{
      // Дальше с тротуара у двери житель продолжит свой обычный распорядок.
      if(it.ret)f.returnPos={x:it.ret.x,y:it.ret.y};
      f.retry=null;f.away=true;
    }
  }
  function occupant(it,f){
    return it.npcs.find(n=>n.folk===f.id||n.p===f.p);
  }
  function busy(it,f){
    const n=occupant(it,f);
    return f.residentMeeting||folkPersonBusy(f)||(n&&(!n.folkGuest||n===chatNpc||n.sitBy!=null||n.companionOf));
  }
  function atTable(n,t){return n.seated&&distance(n,t)<1.37;}
  function tableFor(it,f,arriving){
    const existing=occupant(it,f);
    const tables=it.furn.filter(t=>t.spot==='table'&&!t.socialSeat&&!t.comp&&!t.ordered)
      .sort((a,b)=>distance(a,it.door)-distance(b,it.door));
    let spare=null;
    for(const table of tables){
      // Учитываем массовку часа пик, у которой taken может не выставляться.
      const guests=it.npcs.filter(n=>n!==existing&&atTable(n,table));
      if(!guests.length){
        if(!table.taken||existing&&atTable(existing,table))return table;
        continue;
      }
      if(!arriving||spare&&spare.guests.length<=guests.length)continue;
      // Если весь зал заполнен, при формировании толпы до первого кадра оставляем
      // одну бронь. Не трогаем настоящие встречи и уже знакомых посетителей.
      if(guests.every(n=>(it.patrons?.includes(n)||it.extras?.includes(n))&&
        n.role==='resident'&&!n.p?.memory?.length&&!n.folk&&!n.p?.folk&&!n.companionOf&&
        n.sitBy==null&&!n.tableF&&n!==chatNpc))spare={table,guests};
    }
    if(!spare)return null;
    it.npcs=it.npcs.filter(n=>!spare.guests.includes(n));
    return spare.table;
  }
  function place(meet,f,role){
    const {it,table,venue}=meet,host=role==='host';
    const old=occupant(it,f);
    if(old){
      it.npcs.splice(it.npcs.indexOf(old),1);
      const prev=it.furn.find(t=>t.spot==='table'&&atTable(old,t));
      if(prev&&prev!==table&&!prev.comp&&!it.npcs.some(n=>atTable(n,prev)))prev.taken=false;
    }
    if(f.meetingGuest)FOLK.list.push(f);
    else if(f.w||f.trip)folkDrop(f);
    f.residentMeeting=venue;
    const n={p:f.p,folk:f.id,role:'resident',isInterior:true,state:'idle',seated:true,phase:0,
      memory:f.p.memory,tableF:table,residentMeet:role,
      x:table.x+(host?1.05:0),y:table.y-(host?0:1.05),hx:host?-1:0,hy:host?0:1,
      say:{t:host?'Я здесь! Садись рядом.':'Привет!',ttl:7}};
    it.npcs.push(n);
    if(host){table.comp=n;table.taken=true;}
    meet.people.push(f);
    return n;
  }
  function enter(it,src,plan){
    const fail=(reason,message)=>({ok:false,reason,message});
    if(!plan||scene!=='interior'||interior!==it||!isHere(it,plan.venue))return fail('room','Встреча в другом кафе.');
    if(active){
      if(active.it===it&&active.host.folk===plan.id)return active;
      return fail('elsewhere','Сначала завершите текущую встречу.');
    }
    const f=resident(plan.id,plan.venue);
    if(!f)return fail('missing','Подождите, пока загрузятся жители.');
    if(busy(it,f))return fail('busy',f.name+' пока не может подойти. Загляните позже.');
    const table=tableFor(it,f,src?.kind==='cafe');
    if(!table)return fail('full','Все столики заняты. Попробуйте вернуться попозже.');
    active={ok:true,it,venue:plan.venue,people:[],table,friend:null};
    active.host=place(active,f,'host');
    if(walkButton)walkButton.textContent='К столику · '+f.name;
    return active;
  }
  function addFriend(it,id){
    if(!active||active.it!==it||interior!==it||scene!=='interior'||id===active.host.folk)return null;
    if(active.friend)return active.friend.folk===id?active.friend:null;
    const me={x:player.ix,y:player.iy};
    if(!(distance(me,active.table)<=2.1||distance(me,active.host)<1.6))return null;
    const f=resident(id,active.venue);
    if(!f||busy(it,f))return null;
    active.friend=place(active,f,'friend');
    return active.friend;
  }
  // Внутри небольшого зала строим путь один раз по нажатию. Те же препятствия
  // и радиус, что у moveInside. Финиш возле свободного стула, разговор — отдельно.
  function chairPath(it,table){
    const step=.36,dx=player.ix,dy=player.iy;
    const nodes=[{i:0,j:0,from:null}],seen=new Set(['0,0']);
    const axes=[[1,0],[-1,0],[0,-1],[0,1]];
    for(let k=0;k<nodes.length&&k<4096;k++){
      const n=nodes[k],x=dx+n.i*step,y=dy+n.j*step;
      if(Math.min(Math.hypot(x-table.x+1.05,y-table.y),Math.hypot(x-table.x,y-table.y-1.05))<.75){
        const path=[];
        for(let p=n;p.from;p=p.from){
          if(p===n||p.axis!==p.next)path.push([dx+p.i*step,dy+p.j*step]);
          p.from.next=p.axis;
        }
        return path.reverse();
      }
      for(const axis of axes){
        const i=n.i+axis[0],j=n.j+axis[1],key=i+','+j;
        if(seen.has(key))continue;
        seen.add(key);
        const nx=dx+i*step,ny=dy+j*step;
        if(ny>it.h-.45||blockedInside(nx,ny,.32))continue;
        nodes.push({i,j,from:n,axis});
      }
    }
    return [];
  }
  function guide(){
    if(!active||active.it!==interior||scene!=='interior'||player.busy||player.state!=='ok'||
       window.socialEvenings?.seated(myPid(),interior))return;
    const path=chairPath(interior,active.table);
    if(!path.length){setHint('Подойдите к свободному стулу сбоку или снизу от столика.');return;}
    active.path=path;
    player.iwp=path[0];
  }
  const walkButton=typeof document!=='undefined'&&document.getElementById('residentWalk');
  if(walkButton&&typeof defWatch==='function'){
    walkButton.onclick=guide;
    defWatch(()=>{
      if(!active)return;
      const m=active;
      const ready=m.it===interior&&scene==='interior'&&!player.busy&&player.state==='ok'&&
        !window.socialEvenings?.seated(myPid(),interior)&&!m.greeted;
      if(m.path){
        const point=m.path[0],d=Math.hypot(player.ix-point[0],player.iy-point[1]);
        // Ручное движение, клик на полу или открытие окна прерывают автопуть.
        if(!ready||player.iwp!==point&&(player.iwp||d>=.16)){
          if(player.iwp===point)player.iwp=null;
          m.path=null;
        }else if(!player.iwp){
          m.path.shift();player.iwp=m.path[0]||null;
          if(!player.iwp)m.path=null;
        }
      }
      const hide=!ready||!!m.path||!!nearby(m.it);
      if(walkButton.hidden!==hide)walkButton.hidden=hide;
    });
  }

  function leave(it){
    if(!active||active.it!==it)return false;
    const {table,host,friend,people}=active;
    if(walkButton)walkButton.hidden=true;
    if(active.path&&player.iwp===active.path[0])player.iwp=null;
    active=null;
    it.npcs=it.npcs.filter(n=>n!==host&&n!==friend);
    if(table.comp===host){table.comp=null;table.ordered=null;table.taken=false;}
    for(const f of people)release(f,it);
    return true;
  }

  function nearby(it,id){
    if(!active||active.it!==it||scene!=='interior'||interior!==it||player.busy||player.state==='hurt')return null;
    if(window.socialEvenings?.seated(myPid(),it))return null;
    const {table,host,friend}=active,me={x:player.ix,y:player.iy};
    if(distance(me,table)>2.1)return null;
    const left={x:table.x-1.05,y:table.y},bottom={x:table.x,y:table.y+1.05};
    const chair=distance(me,left)<=distance(me,bottom)?left:bottom;
    const reach=distance(me,chair);
    const actor=id?(id===host.folk?host:friend?.folk===id?friend:null):
      friend&&distance(me,friend)<1.25&&distance(me,friend)<distance(me,host)?friend:host;
    if(!actor||!it.npcs.includes(actor)||reach>1.05&&distance(me,actor)>1.55)return null;
    return {actor,chair:reach<=1.05?chair:null,sit:reach<=1.05&&reach>.1};
  }
  function seat(it,id){
    const spots=nearby(it,id);
    if(!spots)return false;
    const {actor,chair}=spots;
    if(chair){
      player.ix=chair.x;player.iy=chair.y;
      player.ihx=chair.x<active.table.x?1:0;player.ihy=player.ihx?0:-1;
    }
    player.iwp=null;
    active.greeted=true;
    openChat(actor);
    return true;
  }
  function action(it){
    const near=nearby(it);
    if(!near)return null;
    const {actor,sit}=near;
    return {label:(sit?'Сесть рядом · ':'Поговорить · ')+actor.p.name,
      at:actor,tk:'person',run:()=>seat(it,actor.folk)};
  }
  window.residentMeet={pick,route,available,isHere,enter,addFriend,action,seat,leave};
})();
