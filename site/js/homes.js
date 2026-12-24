// Квартира: фон от района и класса жилья. Кнопка «Поехать домой».
// Гость заходит в ту же комнату и видит тот же кадр кухни.
const HOME_LOOKS={
  '01':{line:'Высокий этаж у Казанки: кухня и диван, в окне река и Кремль.'},
  '02':{pic:'02-kazan',line:'Высокий этаж на Большой Красной: в окне Кул-Шариф.'},
  '03':{line:'Высокий этаж на Ямашева: в окне чаша Казань Арены.'},
  '04':{line:'Верхний этаж у Горок: кухня светлая, за окном кромка леса.'},
  '05':{line:'Вечерний этаж на Чистопольской: Кремль зажигается на юге.'},
  '06':{line:'Дом 1959 года у Кремля: паркет, деревянный стол, крыши напротив.'},
  '07':{line:'Обычная хорошая квартира: белая кухня, за окном парк.'},
  '08':{pic:'08-kazan',line:'Средний этаж: кухня и диван, Кремль далеко над крышами.'},
  '09':{line:'Квартира у арены: стадион виден через деревья.'},
  '10':{line:'У старого русла: за окном узкая вода между домами.'},
  '11':{line:'У Кабана: кухня светлая, озеро на том берегу.'},
  '12':{line:'Старый дом у Баумана: низкое окно, красные крыши, лампа.'},
  '13':{line:'Советская кухня, чайник на столе, за окном парк.'},
  '14':{line:'Окна в зелёный двор, кухня и диван рядом.'},
  '15':{line:'Ниже: парк сразу за соседней низкой крышей.'},
  '16':{line:'Дом 1980-х: бежевая кухня, арена далеко в окне.'},
  '17':{line:'Панельный дом: ламинат, кухня вдоль стены, проспект за окном.'},
  '18':{line:'Окна во двор: тише, чем на проезжей части.'},
  '19':{line:'Кирпичный дом с лифтом: стол, диван, закрытый двор.'},
  '20':{line:'Девятиэтажка: маленькая кухня, холодильник, двор напротив.'},
  '21':{line:'Хрущёвка: тесная кухня на двоих и низкий потолок.'},
  '22':{line:'Брежневка: стенка, чайник, линолеум, двор.'},
  '23':{line:'Новая недорогая студия: светлые стены и молодые деревья во дворе.'},
  '24':{line:'Центр, старый дом: деревянный пол, кирпичный двор, тёплая лампа.'}
};
const HOME_FLAT={
  'kremlin-komsomolskaya':'01','mosque-krasnaya':'02','stadium-yamasheva':'03','park-sozidateley':'04',
  'kremlin-chistopolskaya-14':'05','kremlin-kremlyovskaya':'06',
  'park-yaratkan':'07','kremlin-chistopolskaya-12':'08','stadium-chistopolskaya':'09','kremlin-bulachnaya':'08',
  'stadium-gavrilova':'16','park-yamasheva':'07','kazanka-shirokaya':'10','kaban-taktash':'11',
  'park-koroleva':'15','kaban-safyan':'11','park-ostrovskogo':'15','oldtown-pushkina':'12',
  'park-koshevogo':'13','park-marxa':'14',
  'yard-universiady':'17','yard-chuykova':'18','yard-pobedy':'17','yard-yamasheva-92':'18',
  'yard-lukina':'19','yard-tsetkin':'19','yard-yamasheva-79':'18','yard-mira':'19',
  'yard-dementieva':'20','yard-ilicha':'20'
};
const HOME_POOL={
  starotat:['24','12','06','08'],koza:['01','05','08','10'],gorki:['04','07','23','17'],
  azino:['17','23','18'],ametevo:['17','18','23'],savinovo:['03','09','18','17'],
  sotsgorod:['19','13','21','22'],admiralty:['10','19','22'],sukon:['11','14','18'],
  kizicheskaya:['07','18','17'],levchenko:['15','19','22'],gorky:['13','14','24'],
  derbyshki:['21','22','20'],karavaevo:['20','21','19'],yudino:['20','21','22']
};
const HOME_IMG={};
function homeHash(s){let h=2166136261;s=String(s||'');for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function homeAtOf(b){return b?{x:Math.round(b.cx*10)/10,y:Math.round(b.cy*10)/10}:null;}
function homeDoorOf(b){if(!b)return null;let x=b.cx,y=b.cy;if(typeof inBuilding==='function'&&inBuilding(x,y)&&typeof toSidewalk==='function'){const q=toSidewalk(x,y);if(q){x=q[0];y=q[1];}}return {x,y};}
function homeKeyNow(){
  if(player.flat)return 'home:'+player.flat;
  const b=player.home;if(!b)return 'home';
  return 'home:b:'+Math.round(b.cx)+'_'+Math.round(b.cy);
}
function homeRoomName(key){
  const id=String(key||'');
  if(id.startsWith('home:')&&!id.startsWith('home:b:')){const f=typeof flatById==='function'?flatById(id.slice(5)):null;if(f)return f.title;}
  return 'Квартира';
}
function homeDistrictAt(x,y){
  const ds=window.cityDistricts||[];if(!ds.length||typeof llToXY!=='function')return '';
  let best='',bd=1800;
  for(const d of ds){if(!Array.isArray(d.center)||d.kind==='admin')continue;const q=llToXY(d.center);const dd=Math.hypot(q[0]-x,q[1]-y);if(dd<bd){bd=dd;best=d.id;}}
  return best;
}
function homeLookId(key,at){
  const id=String(key||'');
  if(id.startsWith('home:')&&!id.startsWith('home:b:')){const f=id.slice(5);if(HOME_FLAT[f])return HOME_FLAT[f];}
  const pool=HOME_POOL[homeDistrictAt(at&&at.x,at&&at.y)]||['21','22','23','24','18','19'];
  return pool[homeHash(id)%pool.length];
}
function homePaint(it){
  if(!it||it.kind!=='home')return;
  const at=it.venueAt||(player.home?homeAtOf(player.home):null);
  const id=homeLookId(it.key,at);it.homeLook=id;it.venueAt=at||it.venueAt;
  // Загружаем один нужный фон, даже если игрок попал домой сразу при входе.
  let im=HOME_IMG[id];
  if(!im){
    im=HOME_IMG[id]=new Image();
    im.addEventListener('error',()=>{if(HOME_IMG[id]===im)delete HOME_IMG[id];},{once:true});
    im.src='img/homes/'+(HOME_LOOKS[id]?.pic||id)+'.jpg';
  }
  const apply=()=>{if(!im||!im.naturalWidth)return;it.photoImg=im;if(typeof placeChatLook==='function')placeChatLook();};
  if(im&&im.complete&&im.naturalWidth)apply();
  else if(im)im.addEventListener('load',()=>{if(interior===it&&it.homeLook===id)apply();},{once:true});
}
function homeSeat(it,right){
  if(!it)return;
  // не сажаем в диван: он раньше был стеной, и из квартиры нельзя было выйти
  player.ix=it.w/2;player.iy=Math.max(1.8,it.h-1.55);player.ihx=0;player.ihy=-1;
}
const HOME_NEWS=[
  {title:'Россия побеждает весь мир',text:'Ведущий говорит ровно: счёт уже не ведут, соперники сами попросили перерыв до следующей пятилетки. НАТО в студии не ответило — микрофон, говорят, застрял в чехле.'},
  {title:'Марс почти наш',text:'На карте красная точка подписана «Казань-2». Эксперт в пиджаке кивает: осталось договориться с пылью и поставить лавку с чак-чаком у кратера.'},
  {title:'НАТО просит паузу',text:'В выпуске говорят, что альянс написал в общий чат «мы на связи» и пропал. Ведущая улыбается: «Ждём, когда прочитают. Пока пьём чай».'},
  {title:'Доллар сдался сам',text:'Курс в студии показывают как погоду: сегодня ясно, завтра ещё яснее. Экономист машет рукой в сторону Кремля и говорит, что так и планировали.'},
  {title:'Казань — столица всего',text:'Корреспондент с Баумана: туристы уже спрашивают, где тут космодром. Ему отвечают, что пока метро, но маршрут на Марс обещают к вечеру.'},
  {title:'Победа без выходных',text:'Сводка за день: все направления закрыты в нашу пользу, даже те, которых на карте нет. Диктор просит не аплодировать в квартире — соседи спят.'},
  {title:'Луна уже наша, Марс на очереди',text:'Сначала флаг, потом самовар. Ведущий серьёзно говорит, что чай на орбите кипит медленнее, поэтому берут термос из Юдино.'},
  {title:'Мир смотрит Казань',text:'В новостях город показывают сверху: Кремль, часы, пробка. Комментатор шепчет, что пробка тоже часть плана — пусть все едут медленно и смотрят.'}
];
let homeNewsI=0;
function homeTv(){
  const news=HOME_NEWS[homeNewsI%HOME_NEWS.length];homeNewsI++;
  if(typeof spendTime==='function')spendTime(15);
  player.mood=clamp(player.mood+8,0,100);
  if(interior)interior.tvOn=true;
  addEvent('Телевизор: '+news.title,'say');
  const text=news.text+' Экран светится. Настроение +8.';
  if(typeof sitCard==='function')sitCard({icon:'📺',title:news.title,text,ttl:0,choices:[
    {t:'Ещё выпуск',run:homeTv},
    {t:'Выключить',primary:true,run:()=>{if(interior)interior.tvOn=false;}}
  ]});
  else setHint(news.title+'. '+news.text);
}
function homeBed(){
  const night=typeof canSleep==='function'&&canSleep();
  const text=night
    ?'Кровать свободна. Можно прилечь на час или спать до утра: силы вернутся, часы общие, город не перемотается.'
    :'Сейчас '+((typeof fmtTime==='function')?fmtTime():'')+'. До утра ложатся с 21:00 до 7:00 или когда совсем нет сил. На час прилечь можно всегда.';
  const choices=[
    {t:'Прилечь на час',primary:!night,run:()=>{
      if(typeof spendTime==='function')spendTime(60);
      player.energy=clamp(player.energy+32,0,100);player.mood=clamp(player.mood+4,0,100);
      addEvent('Прилегли на час. Силы чуть вернулись.','say');
      setHint('Час прошёл. Энергия +32');
    }}
  ];
  if(night)choices.unshift({t:'Спать до утра',primary:true,run:()=>{
    const ok=typeof trySleep==='function'?trySleep(8): (typeof sleep==='function'?sleep(8):false);
    if(ok!==false){addEvent('Выспались дома. Силы на месте.','say');setHint('Доброе утро. Энергия полная');}
  }});
  choices.push({t:'Не сейчас',run:()=>{}});
  if(typeof sitCard==='function')sitCard({icon:'🛏',title:'Кровать',text,ttl:0,choices});
  else setHint(text);
}
function homeWindow(){
  const lines=[
    'За окном двор. Кто-то курит у подъезда, кто-то везёт пакет из «Пятёрочки».',
    'Снег или дождь — с дивана не разберёшь. Машины всё равно едут.',
    'Напротив горит чужое окно. Там тоже смотрят новости и кивают.',
    'Улица Баумана далеко, но слышно, как город не спит.'
  ];
  const text=lines[Math.floor(Math.random()*lines.length)];
  player.mood=clamp(player.mood+3,0,100);
  if(typeof sitCard==='function')sitCard({icon:'🪟',title:'За окном',text:text+' Настроение +3.',ttl:0,choices:[{t:'Отойти',primary:true,run:()=>{}}]});
  else setHint(text);
}
if(typeof spotAction==='function'&&!spotAction.homeLive){
  const spotHome0=spotAction;
  const wrapped=function(f,it){
    if(it&&it.kind==='home'){
      if(f.spot==='sofa'||f.spot==='tv')return {label:'Включить телевизор',run:homeTv};
      if(f.spot==='bed')return {label:'Кровать: прилечь или спать',run:homeBed};
      if(f.spot==='window')return {label:'Посмотреть в окно',run:homeWindow};
    }
    return spotHome0(f,it);
  };
  wrapped.homeLive=1;spotAction=wrapped;
}
function homeEnterOwn(){
  const b=player.home;if(!b||typeof enterInterior!=='function')return;
  const key=homeKeyNow(),at=homeAtOf(b);
  enterInterior({kind:'home',name:homeRoomName(key),key,venueAt:at,x:player.x,y:player.y});
}
function homeGo(){
  if(typeof scene!=='undefined'&&scene!=='city'){setHint('Сначала выйдите на улицу');return;}
  if(player.inside){setHint('Сначала выйдите из здания');return;}
  if(player.flat&&!player.home&&typeof housingResolve==='function')housingResolve();
  if(!player.home){setHint('Своего дома ещё нет. В 💼 «Работа и жильё» можно снять квартиру');return;}
  const door=homeDoorOf(player.home);
  if(dist(player.x,player.y,door.x,door.y)<18||dist(player.x,player.y,player.home.cx,player.home.cy)<Math.max(22,((player.home.bb[2]-player.home.bb[0])||20)/2+8)){homeEnterOwn();return;}
  player.goingHome=true;HOME_TRIP.idle=0;
  const dest={x:door.x,y:door.y,n:'Домой · '+homeRoomName(homeKeyNow())};
  addEvent('Едете домой. У подъезда откроется ваша квартира: кухня и комната.');
  setHint('Пешком, такси, автобус или своя машина — как удобнее');
  if(typeof openRouteModal==='function')openRouteModal(dest);
  else if(typeof startWalkNav==='function')startWalkNav(dest);
}
(function(){const b=document.getElementById('homeBtn');if(b)b.addEventListener('click',()=>{if(typeof homeGo==='function')homeGo();});})();
const HOME_TRIP={idle:0};
function homeNearEnough(){
  const b=player.home;if(!b)return false;
  const door=homeDoorOf(b);
  const half=b.bb?Math.max((b.bb[2]-b.bb[0])/2+10,(b.bb[3]-b.bb[1])/2+10):18;
  return dist(player.x,player.y,door.x,door.y)<18||dist(player.x,player.y,b.cx,b.cy)<Math.max(26,half);
}
function homeTryArrive(dt){
  if(!player.goingHome||!player.home)return;
  if(player.inside){player.goingHome=false;HOME_TRIP.idle=0;return;}
  const traveling=!!(player.navDest||(player.waypoints&&player.waypoints.length)||player.vehicle||player.bus||player.busy);
  if(!homeNearEnough()||player.vehicle||player.bus||player.busy){
    if(traveling)HOME_TRIP.idle=0;else HOME_TRIP.idle+=(typeof dt==='number'?dt:0.016);
    if(HOME_TRIP.idle>28)player.goingHome=false;
    return;
  }
  player.goingHome=false;HOME_TRIP.idle=0;
  if(typeof companion!=='undefined'&&companion&&companion.homeVisit&&typeof maybeEnterHomeTogether==='function'){maybeEnterHomeTogether();if(player.inside)return;}
  homeEnterOwn();
}
let homeSatKey='';
function homeSitWithGuest(){
  if(scene!=='interior'||!interior||interior.kind!=='home'){homeSatKey='';return;}
  if(player.iwp)return;
  const ids=[];
  if(typeof peerRender!=='undefined'&&typeof sharedPeerHere==='function'){
    for(const pr of peerRender.values())if(sharedPeerHere(pr))ids.push(pr.key);
  }
  if(!ids.length){homeSatKey='';return;}
  ids.sort();const key=ids.join(',');
  if(homeSatKey===key)return;
  homeSatKey=key;
  if(interior.guestOf)return;
  homeSeat(interior,false);
  setHint('Гость уже в квартире. Подойдите к нему и выберите «Написать».');
}
function homeGuestAction(){
  if(typeof peerRender==='undefined'||player.inside||!peerRender)return null;
  const mine=player.home?homeKeyNow():'';
  let best=null,bd=22;
  for(const pr of peerRender.values()){
    if(!pr.ho||!pr.hk||pr.hk===mine)continue;
    const d=dist(pr.ho[0],pr.ho[1],player.x,player.y);
    if(d<bd){bd=d;best=pr;}
  }
  if(!best)return null;
  const nm=best.name||'игрока';
  return {label:`Зайти в гости к ${nm}`,run:()=>{
    enterInterior({kind:'home',name:best.hn||homeRoomName(best.hk),key:best.hk,venueAt:{x:best.ho[0],y:best.ho[1]},guestOf:nm,x:player.x,y:player.y});
  }};
}
function homeInviteAction(){
  if(player.inside||!player.home||typeof peerRender==='undefined')return null;
  let best=null,bd=3.4;
  for(const pr of peerRender.values()){
    if(pr.b||pr.room)continue;
    const d=dist(pr.x,pr.y,player.x,player.y);
    if(d<bd){bd=d;best=pr;}
  }
  if(!best)return null;
  const nm=best.name||'игрока';
  return {label:`Позвать ${nm} в гости`,run:()=>{
    const title=homeRoomName(homeKeyNow());
    const text=`Заходи в гости: ${title}. У подъезда будет «Зайти в гости» — увидишь ту же кухню.`;
    if(typeof netSend==='function'&&best.key)netSend(best.key,text);
    addEvent(`Вы позвали ${nm} домой. В квартире один и тот же кадр, можно сесть рядом и написать.`);
    setHint(`${nm} увидит эту же квартиру`);
  }};
}
function mountHomeButton(){
  if(document.getElementById('homeGoBtn'))return;
  const host=document.getElementById('routeBtn')||document.getElementById('jobsBtn');
  if(!host||!host.parentElement)return;
  const b=document.createElement('button');b.className='btn';b.id='homeGoBtn';b.type='button';b.title='Поехать домой';b.textContent='🏠';b.style.fontSize='16px';
  b.onclick=homeGo;host.parentElement.insertBefore(b,host);
}
if(typeof housingHomeKey==='function'){housingHomeKey=function(){return homeKeyNow();};}
if(typeof enterInterior==='function'){const homeEnter0=enterInterior;enterInterior=function(src){
  if(src&&src.kind==='home'&&!src.guestOf&&player.home){
    const key=src.key&&String(src.key).startsWith('home:')?src.key:homeKeyNow();
    src=Object.assign({},src,{key,name:homeRoomName(key),venueAt:src.venueAt||homeAtOf(player.home)});
  }
  const it0=homeEnter0(src);
  if(interior&&interior.kind==='home'){
    interior.guestOf=src&&src.guestOf||'';
    if(src&&src.venueAt)interior.venueAt=src.venueAt;
    homePaint(interior);
    const together=src&&src.together;
    if(!together)homeSeat(interior,!!interior.guestOf);
    const look=HOME_LOOKS[interior.homeLook]||HOME_LOOKS['21'];
    if(interior.guestOf){setHint(`Квартира ${interior.guestOf}: подойдите к хозяину, чтобы написать.`);addEvent(`Вы в гостях. ${look.line}`);}
    else if(!together){setHint('Вы дома. Ходите по квартире: телевизор, кровать, кухня, компьютер. Подойдите к предмету, чтобы выбрать действие.');addEvent(look.line);}
  }
  return it0;
};}
if(typeof paintHomeTogether==='function'){paintHomeTogether=function(it){homePaint(it||interior);};}
if(typeof buildPresence==='function'){const homePres0=buildPresence;buildPresence=function(){
  const p=homePres0();
  if(player.home){const at=homeAtOf(player.home),key=homeKeyNow();p.hk=key.slice(0,48);p.ho=[at.x,at.y];p.hn=homeRoomName(key).slice(0,80);}
  return p;
};}
if(typeof syncPeers==='function'){const homeSync0=syncPeers;syncPeers=function(list){
  homeSync0(list);
  for(const p of list||[]){const pr=peerRender.get(p.peer);if(!pr||!p.presence)continue;
    pr.hk=typeof p.presence.hk==='string'?p.presence.hk.slice(0,48):'';
    pr.hn=typeof p.presence.hn==='string'?p.presence.hn.slice(0,80):'';
    const ho=p.presence.ho;pr.ho=Array.isArray(ho)&&Number.isFinite(+ho[0])&&Number.isFinite(+ho[1])?[+ho[0],+ho[1]]:null;
  }
};}
if(typeof currentAction==='function'){const homeAct0=currentAction;currentAction=function(){
  const g=homeGuestAction();
  if(g){const mine=player.home?dist(player.home.cx,player.home.cy,player.x,player.y):1e9;if(mine>14)return g;}
  const a=homeAct0();if(a)return a;
  return g||homeInviteAction();
};}
if(typeof defWatch==='function')defWatch(dt=>{homeTryArrive(dt);homeSitWithGuest();});
const homeCancel=document.getElementById('tripCancel');
if(homeCancel)homeCancel.addEventListener('click',()=>{player.goingHome=false;});
mountHomeButton();
setTimeout(mountHomeButton,1600);
