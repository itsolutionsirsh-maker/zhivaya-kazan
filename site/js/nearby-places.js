// One place picker for the map and the mobile HUD. The normal door action still decides entry.
(function(){
  const extraKinds=new Set(['arena','bath','bazaar','club','mall','spa']);
  const publicBuilding=/^(cafe|bar|restaurant|fast_food|retail|shop|commercial|mall|supermarket|museum|theatre|cinema|library|hotel|marketplace|sports_centre|stadium|church|cathedral|mosque|place_of_worship|station|train_station|bank|pharmacy|school|university|hospital)$/;
  const $=id=>document.getElementById(id);
  const modal=$('nearbyPlacesModal'), list=$('nearbyPlacesList');
  let wasBusy=false;

  function onFoot(){
    return world&&scene==='city'&&!player.bus&&!player.vehicle&&!player.inside&&player.state==='ok';
  }
  function isVenue(p){
    return !!p.n&&(ENTERABLE.test(p.t)||extraKinds.has(p.t));
  }
  function kindName(place){if(window.Restaurants?.get(place.t,place.n))return 'ресторан';return KIND_RU[place.t]||POI_RU[place.t]||lookKind(place.t)||'заведение';}
  function fromBuilding(b){
    if(!b||!b.n||b===player.home||!publicBuilding.test(b.t||''))return null;
    return {n:b.n,t:kindFromBuilding(b),x:b.cx,y:b.cy,building:b};
  }
  function doorDistance(place,x=player.x,y=player.y){
    return place.building?polyEdgeDist(place.building.p,x,y):poiDist(place,x,y);
  }
  function doorAction(place){
    if(!onFoot()||doorDistance(place)>=11)return null;
    const b=place.building;
    if(b){
      const key='b'+b.i;
      return closedAction(place,key)||venueDoor('Зайти внутрь',{kind:place.t,name:place.n,key,x:player.x,y:player.y,venueAt:place,place:b.t});
    }
    return (typeof stayDoor==='function'&&stayDoor(place.n,player.x,player.y))||poiAction(place);
  }
  function routeTo(place){
    const target={x:place.x,y:place.y,n:place.n,kind:kindName(place),door:true};
    const b=place.building||poiBuilding(place);
    if(b&&inBuilding(target.x,target.y)){
      const candidates=[],poly=b.p;
      for(let i=0;i<poly.length;i+=2){
        const ax=poly[i],ay=poly[i+1],dx=poly[(i+2)%poly.length]-ax,dy=poly[(i+3)%poly.length]-ay;
        const len=Math.hypot(dx,dy);
        if(len<.1)continue;
        const t=clamp(((player.x-ax)*dx+(player.y-ay)*dy)/(len*len),.05,.95);
        for(const side of [-2,2]){
          const x=ax+t*dx-side*dy/len,y=ay+t*dy+side*dx/len;
          if(inBuilding(x,y)||doorDistance(place,x,y)>=9)continue;
          const distance=dist(player.x,player.y,x,y),direct=distance<=120&&clearLine(player.x,player.y,x,y);
          candidates.push({x,y,score:distance+(direct?0:100)});
        }
      }
      const approach=candidates.sort((a,b)=>a.score-b.score)[0];
      if(approach){target.x=approach.x;target.y=approach.y;}
      else delete target.door;
    }
    openRouteModal(target);
  }
  function close(){
    if(modal.hidden)return;
    modal.hidden=true;
    player.busy=wasBusy;
  }
  function open(){
    if(modal.hidden)wasBusy=player.busy;
    hideLook();
    modal.hidden=false;
    player.busy=true;
  }
  function button(label,run,primary=false){
    const b=document.createElement('button');
    b.className=primary?'btn primary':'btn';
    b.type='button';
    b.textContent=label;
    b.addEventListener('click',run);
    return b;
  }
  function heading(title,description){
    $('nearbyPlacesTitle').textContent=title;
    $('nearbyPlacesHint').textContent=description;
    list.replaceChildren();
  }
  function row(title,detail,parent=list){
    const el=document.createElement('section'),name=document.createElement('b'),note=document.createElement('p');
    el.className='nearby-place';
    if(title){name.textContent=title;el.append(name);}
    note.textContent=detail;
    el.append(note);
    parent.append(el);
    return el;
  }
  function placeCard(place,title,parent=list){
      const action=doorAction(place);
      const status=poiOpen(place)?'Открыто':opensText(place);
      const detail=kindName(place)+' · '+Math.max(1,Math.round(doorDistance(place)))+' м · '+status;
      const item=row(title,detail,parent);
      const restaurant=window.Restaurants?.get(place.t,place.n);
      const profile=restaurant||window.Nightlife?.get(place.t,place.n);
      if(profile){
        const description=document.createElement('p');
        description.textContent=profile.description;
        item.classList.add('night-venue');
        item.style.setProperty('--night-accent',profile.accent);
        item.append(description);
        if(restaurant){
          const dish=document.createElement('p');
          dish.textContent=restaurant.menu[0].e+' '+restaurant.menu[0].n;
          item.append(dish);
        }
      }
      if(action){
        item.append(button(action.label,()=>{
          close();
          const current=doorAction(place);
          if(current)current.run();
          else setHint('Подойдите ближе ко входу');
        },true));
      }else{
        const near=dist(place.x,place.y,player.x,player.y)<200;
        item.append(button(near?'Маршрут ко входу':'Как добраться',()=>{close();routeTo(place);}));
      }
      if(window.socialEvenings?.canMeetAt(place)){
        item.append(button('Встречи здесь',()=>{close();window.socialEvenings.openVenue(place);}));
      }
  }
  function showPlaces(places,fromHud){
    heading(fromHud?'Куда сходить':places.length===1?places[0].n:'Заведения рядом с точкой',
      fromHud?'Заведения рядом':'Можно войти, когда вы у двери.');
    for(const place of places)placeCard(place,places.length===1&&!fromHud?null:place.n);
    if(fromHud){
      if(!places.length)row('Рядом пока пусто','Можно поискать место по названию в навигаторе.');
      const group=document.createElement('div'),directory=document.createElement('details'),summary=document.createElement('summary');
      group.className='nearby-shortcuts';
      directory.className='nearby-directory';
      summary.textContent='Все разделы';
      directory.append(summary,group);
      for(const [id,title] of [
        ['routeBtn','Поиск по городу'],['errandBtn','Поручения'],['questBtn','Задания'],
        ['jobsBtn','Работа и жильё'],['homeBtn','Домой'],['sayBtn','Сказать вслух'],
        ['logBtn','Журнал'],['arenaBtn','Арены'],['bathBtn','Бани'],['spaBtn','Спа и массаж'],
        ['showBtn','Театры'],['bazaarBtn','Рынки'],['clubBtn','Ночные клубы'],
        ['mallBtn','Торговые центры'],['motoBtn','Мотосалон'],['analyticsBtn','Аналитика']
      ]){
        const original=$(id);
        if(original&&!original.hidden&&!original.disabled)group.append(button(title,()=>{close();original.click();}));
      }
      list.prepend(directory);
      const featured=document.createElement('div');
      featured.className='nearby-featured';
      if(window.socialEvenings?.available())featured.append(button('☕ Вечер вместе',()=>{close();window.socialEvenings.open();},true));
      if(window.eveningMatch)featured.append(button('Совпадём в Казани?',()=>{close();window.eveningMatch.open();}));
      featured.append(button('🍽 Рестораны Казани',openRestaurants,true));
      if(window.Nightlife)featured.append(button('🌙 Ночная Казань',openNightlife,true));
      list.prepend(featured);
    }
    open();
  }
  function openRestaurants(){
    const entries=RESTS.filter(r=>r.pin).map(r=>({profile:Restaurants.get('cafe',r.n),place:r.pin}));
    openCollection(entries,'Рестораны Казани',Restaurants.themes,'Все кухни','Кухня ресторана','Найти ресторан');
  }
  function openNightlife(){
    const catalogue=[...BARS.map(p=>({...p,kind:'bar'})),...CLUBS.map(p=>({...p,kind:'club'}))];
    const mapped=new Map(world.pois.map(p=>[p.t+'|'+p.n,p]));
    const entries=Nightlife.profiles.map(profile=>{
      const key=profile.kind+'|'+profile.name;
      const mappedPlace=mapped.get(key);
      if(mappedPlace)return {profile,place:mappedPlace};
      const data=catalogue.find(p=>p.kind===profile.kind&&p.n===profile.name);
      if(!data)return null;
      const [x,y]=llToXY(data.ll);
      return {profile,place:{n:data.n,t:data.kind,x,y}};
    }).filter(Boolean);
    openCollection(entries,'Ночная Казань',Nightlife.themes,'Все форматы','Тип ночного заведения','Найти ночное заведение');
  }
  function openCollection(entries,title,themes,all,filterLabel,searchLabel){
    entries.sort((a,b)=>Number(poiOpen(b.place))-Number(poiOpen(a.place))||doorDistance(a.place)-doorDistance(b.place));
    heading(title,entries.length+' мест в игровой подборке · расписание по часам игры');
    const filters=document.createElement('div'),select=document.createElement('select'),search=document.createElement('input');
    const results=document.createElement('div'),count=document.createElement('p');
    filters.className='night-filters';
    select.setAttribute('aria-label',filterLabel);
    search.type='search';search.placeholder='Название';search.setAttribute('aria-label',searchLabel);
    for(const [id,title] of [['',all],...Object.entries(themes).map(([id,t])=>[id,t.title])]){
      const option=document.createElement('option');option.value=id;option.textContent=title;select.append(option);
    }
    count.setAttribute('role','status');count.className='hint';
    filters.append(select,search);
    list.append(button('← Куда сходить',openNearby),filters,count,results);
    function render(){
      const query=norm(search.value);
      const visible=entries.filter(({profile})=>(!select.value||profile.theme===select.value)&&norm(profile.name).includes(query));
      count.textContent=visible.length?'В подборке '+visible.length+' из '+entries.length:'По такому запросу мест нет';
      results.replaceChildren();
      for(const {place} of visible)placeCard(place,place.n,results);
    }
    select.addEventListener('change',render);
    search.addEventListener('input',render);
    render();open();
  }
  function placesAround(x,y,radius){
    return poisAround(x,y,radius).filter(isVenue);
  }
  function unique(places){
    const names=new Set();
    return places.filter(p=>{
      const key=norm(p.n)+'|'+Math.round(p.x/8)+'|'+Math.round(p.y/8);
      if(names.has(key))return false;
      names.add(key);
      return true;
    });
  }
  function openNearby(){
    if(!world)return;
    const x=player.x,y=player.y;
    const nearby=placesAround(x,y,120);
    world.bgrid.query(x-95,y-95,x+95,y+95,b=>{
      const place=fromBuilding(b);
      if(place&&dist(x,y,place.x,place.y)<=95&&!nearby.some(p=>poiBuilding(p)===b))nearby.push(place);
    });
    const places=unique(nearby.sort((a,b)=>doorDistance(a)-doorDistance(b))).slice(0,12);
    showPlaces(places,true);
  }
  function mapTap(x,y){
    if(!onFoot()||cam.z<.75||SIT.card)return false;
    const b=inBuilding(x,y);
    const radius=clamp(18/cam.z,2.1,9);
    const closePins=placesAround(x,y,radius).sort((a,q)=>dist(x,y,a.x,a.y)-dist(x,y,q.x,q.y));
    const chosen=closePins[0];
    const building=b||(chosen&&poiBuilding(chosen));
    const samePin=chosen?closePins.filter(p=>dist(chosen.x,chosen.y,p.x,p.y)<3):[];
    const entries=samePin.slice();
    if(building){
      const reach=Math.min(100,Math.max(10,...building.bb.map((n,i)=>Math.abs(n-(i%2?y:x))))+1);
      for(const p of placesAround(x,y,reach))if(poiBuilding(p)===building)entries.push(p);
    }
    if(!entries.length){
      const place=fromBuilding(b);
      if(place)entries.push(place);
    }
    if(!entries.length)return false;
    // A precise tap on a pin goes straight to its venue. A facade tap can offer several tenants.
    showPlaces(unique(chosen?samePin:entries).sort((a,q)=>doorDistance(a)-doorDistance(q)),false);
    return true;
  }
  function eveningSuggestion(){
    if(!world)return null;
    const evening=eveningsToday().filter(e=>e.t>=0&&e.t<2)
      .map(e=>({name:e.d.title,place:evPlace(e.d)}))
      .filter(e=>e.place&&dist(player.x,player.y,e.place.x,e.place.y)<2500)
      .sort((a,b)=>dist(player.x,player.y,a.place.x,a.place.y)-dist(player.x,player.y,b.place.x,b.place.y))[0];
    if(evening)return {text:evening.name,label:'Маршрут на событие',run:()=>openRouteModal(evening.place)};
    const open=placesAround(player.x,player.y,450).filter(p=>/^(cafe|bar|club|bath)$/.test(p.t)&&poiOpen(p))
      .sort((a,b)=>doorDistance(a)-doorDistance(b))[0];
    if(open)return {text:'Сейчас открыто: '+open.n,label:'Посмотреть место',run:()=>showPlaces([open],false)};
    return {text:'Проверьте, что сейчас происходит в городе.',label:'Открыть «Сегодня»',run:()=>$('zkToday')?.click()};
  }
  $('nearbyPlacesClose').addEventListener('click',close);
  $('nearbyPlacesBtn').addEventListener('click',openNearby);
  function visit(place){
    if(!onFoot()){setHint('Сначала выйдите на улицу пешком.');return;}
    const action=doorAction(place);
    if(action)action.run();else routeTo(place);
  }
  function visitRoom({room,kind,x,y,name}){
    if(!onFoot()){setHint('Сначала выйдите на улицу пешком.');return;}
    const target={x,y,t:kind,n:name};
    if(!room||VenueRoom.key(kind,target,name)!==room){setHint('Заведение из приглашения не найдено.');return;}
    const matches=p=>p&&p.t===kind&&Math.hypot(p.x-x,p.y-y)<.12&&VenueRoom.key(p.t,p,p.n)===room;
    const pin=placesAround(x,y,1).find(matches);
    if(pin){visit(pin);return;}
    let venue=null;
    world.bgrid.query(x-1,y-1,x+1,y+1,b=>{
      const place=fromBuilding(b);
      if(matches(place))venue=place;
    });
    if(venue){visit(venue);return;}
    // An invite can arrive before the district's map tiles are loaded.
    openRouteModal({x,y,n:name,kind:kindName(target)});
  }
  function showRestaurant(name){
    const place=RESTS.find(r=>r.n===name)?.pin;
    if(!place)return false;
    showPlaces([place],false);return true;
  }
  window.cityNearbyPlaces={mapTap,eveningSuggestion,visit,visitRoom,showRestaurant};
})();
