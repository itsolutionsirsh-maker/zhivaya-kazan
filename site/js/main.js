// ===== Игрок, ввод, HUD, диалоги, цикл =====
// ---------- общие часы: у всех одно время, и это время Казани (МСК) ----------
// Полночь в городе — полночь по Москве. Небо, фонари, вывески и часы наверху идут вместе с настоящими сутками.
// Смена, ожидание метро и голод тикают быстрее, пока вы в игре: иначе двухчасовая смена заняла бы два реальных часа.
const GAME_SCALE=1,PLAY_SCALE=4,GAME_T0=Date.UTC(2026,8,30,21,0);   // 01.10.2026 00:00 МСК
let clockOff=0;
function gameMinutesNow(){return (Date.now()+clockOff-GAME_T0)/60000*GAME_SCALE;}
function playMinutesNow(){return (Date.now()+clockOff-GAME_T0)/60000*PLAY_SCALE;}
// для проверок: перевести игровые часы на минуту min (от начала отсчёта); меняет только свою вкладку
function zkSetTime(min){clockOff+=(min-gameMinutesNow())*60000/GAME_SCALE;clock.minutes=gameMinutesNow();clock.day=Math.floor(clock.minutes/1440)+1;}
const player={x:0,y:0,hx:0,hy:1,phase:0,name:'Гость',desc:'',role:'resident',avatar:null,avatarImg:null,thumb:null,clothes:'#2F9E6B',skin:'#F1D3B5',hair:'#2B1B12',energy:92,food:80,mood:70,money:20000,pantry:0,waypoints:null,home:null,bus:null,waitingStop:null,exitNext:false,busy:false,state:'ok',vehicle:null,talkTarget:null,inside:false,ix:0,iy:0,ihx:0,ihy:-1,iwp:null,hasCar:true,carColor:'#C62828',hurtT:0};
const clock={minutes:gameMinutesNow(),scale:PLAY_SCALE};
clock.day=Math.floor(clock.minutes/1440)+1;
const weather={kind:'clear',ttl:400,rain:[],real:false,t:null,ice:false,wind:null,flakes:false};
const cam={x:0,y:0,z:5.5,zt:5.5,free:false};let LOD=1;
const keys={};const flags={};
let roomNs=null,sampleFn=null,peers=[],peerRender=new Map();
const feedEl=$('#feed');const feed=[];const FEED_LIFE=7000;
function addEvent(text,kind){const t=fmtTime();feed.unshift({t,text,kind,at:performance.now()});if(feed.length>40)feed.pop();renderFeed();if(kind!=='traffic')$('#logBtn').classList.add('ping');}
function evEl(e){const d=document.createElement('div');d.feedEntry=e;d.className='ev'+(e.kind==='alert'?' alert':e.kind==='rally'?' rally':e.kind==='say'?' say':'');const tm=document.createElement('span');tm.className='tm';tm.textContent=e.t;const tx=document.createElement('span');tx.className='ev-text';tx.textContent=e.text;d.append(tm,tx);return d;}
// Keep existing rows: the expiry timer must not restart animations or move a reader.
function syncFeedRows(parent,entries){
  const old=new Map(Array.from(parent.children,n=>[n.feedEntry,n]));let next=parent.firstChild;
  for(const entry of entries){const row=old.get(entry)||evEl(entry);if(row!==next)parent.insertBefore(row,next);next=row.nextSibling;}
  while(next){const n=next.nextSibling;next.remove();next=n;}
}
function renderFeed(){
  const now=performance.now(),recent=feed.filter(e=>e.kind!=='traffic'&&now-e.at<FEED_LIFE).slice(0,2);
  syncFeedRows(feedEl,recent);feedEl.hidden=!recent.length;
  if(!$('#logModal').hidden){const l=$('#logList'),top=l.scrollTop,height=l.scrollHeight;
    syncFeedRows(l,feed);if(top>0)l.scrollTop=top+l.scrollHeight-height;}
}
setInterval(()=>{if(feedEl.childElementCount)renderFeed();},1000);
$('#logBtn').addEventListener('click',()=>{$('#logBtn').classList.remove('ping');$('#logModal').hidden=false;player.busy=true;renderFeed();$('#logList').scrollTop=0;});
$('#logClose').addEventListener('click',()=>{$('#logModal').hidden=true;player.busy=false;});
function fmtTime(){const h=Math.floor(clock.minutes/60)%24,m=Math.floor(clock.minutes%60);return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');}
const touchControls=matchMedia('(max-width:640px), (pointer:coarse)');
let hintTtl=0;function setHint(t,ttl){const h=$('#hint');h.textContent=t;h.hidden=false;hintTtl=ttl||5;}

// ---------- старт мира ----------
// точка старта новичка: середина улицы Баумана (если её нет на карте — центр карты)
function startPoint(){const bb=world.bbox;const cx=(bb[0]+bb[2])/2,cy=(bb[1]+bb[3])/2;
  const bauman=world.roads.filter(r=>/Баумана/i.test(r.n)&&r.c===9).sort((a,b)=>(b.bb[2]-b.bb[0])+(b.bb[3]-b.bb[1])-((a.bb[2]-a.bb[0])+(a.bb[3]-a.bb[1])));const br=bauman.length?bauman[0]:null;
  let spawn=[cx,cy];if(br){let tot=0;const cum=[0];for(let i=0;i<br.p.length-1;i++){const a=world.nodes[br.p[i]],b=world.nodes[br.p[i+1]];tot+=dist(a[0],a[1],b[0],b[1]);cum.push(tot);}let k=0;while(k<cum.length-1&&cum[k]<tot/2)k++;spawn=world.nodes[br.p[k]];}
  return spawn;}
function spawnAll(){
  const spawn=startPoint();
  player.x=spawn[0];player.y=spawn[1];cam.x=player.x;cam.y=player.y;
  spawnPopulation(spawn);
  const homes=world.buildings.filter(b=>(b.t===''||b.t==='apartments'||b.t==='residential')&&b.h>=3&&dist(b.cx,b.cy,player.x,player.y)<400);player.home=homes.length?pick(homes):null;
  spawnRentals(player.x,player.y);}
// ---------- свой район: в анкете игрок выбирает, где живёт, и начинает во дворе жилого дома там ----------
// Точка — двор из home-spots.js данных города (cityHomeSpots, district — id жилого района) или центр района из districts.js; дом — ближайший жилой.
const HOME_T=new Set(['','apartments','residential','house','detached','semidetached_house','terrace','dormitory']);
function homeDistricts(){const ds=window.cityDistricts||[],bb=world.bbox,admin={};for(const d of ds)if(!d.parent)admin[d.id]=d.name;
  return ds.filter(d=>d.parent&&Array.isArray(d.center)).map(d=>{const q=llToXY(d.center);return {id:d.id,name:d.name,parent:admin[d.parent]||'',x:q[0],y:q[1]};}).filter(d=>d.x>bb[0]-500&&d.x<bb[2]+500&&d.y>bb[1]-500&&d.y<bb[3]+500);}
function fillDistricts(cur){const sel=$('#pDistrict');if(!sel)return;sel.innerHTML='';const o0=document.createElement('option');o0.value='';o0.textContent='В центре, у Баумана';sel.append(o0);
  const groups={};for(const d of homeDistricts())(groups[d.parent]=groups[d.parent]||[]).push(d);
  for(const g of Object.keys(groups).sort((a,b)=>a.localeCompare(b,'ru'))){const og=document.createElement('optgroup');og.label=g||'Казань';
    for(const d of groups[g].sort((a,b)=>a.name.localeCompare(b.name,'ru'))){const o=document.createElement('option');o.value=d.id;o.textContent=d.name;og.append(o);}sel.append(og);}
  sel.value=cur||'';if(sel.value!==(cur||''))sel.value='';}
function homeAt(x,y){let hit=null;world.bgrid.query(x,y,x,y,b=>{if(Math.abs(b.cx-x)<2&&Math.abs(b.cy-y)<2){hit=b;return false;}});return hit;}
async function settleInDistrict(id){const d=id?homeDistricts().find(q=>q.id===id):null;if(id&&!d)return null;
  if(player.vehicle||player.bus||cine)return {busy:true};   // за рулём, в автобусе, в сцене — переезд потом, иначе следующий кадр вернёт к машине
  if(scene==='interior'&&typeof exitInterior==='function')exitInterior();   // из квартиры (шкаф «Сменить персонажа») — сначала на улицу
  // точка двора дальше 2,5 км от центра своего района — скорее ошибка в данных (попала в соседний район): такую не берём
  const spots=d?(window.cityHomeSpots||[]).filter(s=>s.district===id&&Array.isArray(s.ll)&&(q=>dist(q[0],q[1],d.x,d.y)<2500)(llToXY(s.ll))):[];const at=d?(spots.length?llToXY(pick(spots).ll):[d.x,d.y]):startPoint();
  if(world.meta.chunks){setHint(d?`Строим дома: ${d.name}…`:'Строим дома вокруг…');await loadChunksAround([at],1200);}
  // Ближайший дом может оказаться за оградой без доступного выхода. Сохраняем
  // приоритет жилых домов, но проверяем тротуар до выбора места и записи профиля.
  const candidates=[],radius=d?900:400;
  for(const b of world.buildings){
    if(!HOME_T.has(b.t||''))continue;
    const k=dist(b.cx,b.cy,at[0],at[1])+((b.t===''||b.t==='apartments'||b.t==='residential')&&b.h>=3?0:250);
    if(k<radius)candidates.push({b,k});
  }
  let best,q;
  for(const {b} of candidates.sort((a,b)=>a.k-b.k)){
    const n=nearestNode(b.cx,b.cy,world.pedAdj,250);if(n<0)continue;
    const pos=sidewalkPos(n);
    if(inBuilding(...pos)||inWater(...pos))continue;
    best=b;q=pos;break;
  }
  if(!best)return null;
  player.x=q[0];player.y=q[1];cam.x=q[0];cam.y=q[1];player.waypoints=null;player.home=best;player.homeAt=null;
  populationJump(q[0],q[1]);spawnRentals(q[0],q[1]);if(player.hasCar)placeOwnCar();if(typeof folkReanchor==='function')folkReanchor();saveState();
  return d||{name:'',parent:''};}
var pickingHome=false;
function claimHomeAt(wx,wy){pickingHome=false;canvas.style.cursor='';
  if((player.debt||0)>0){setHint('Сначала закройте долг за квартиру');return;}
  if(player.flat){setHint('Сейчас у вас квартира с адресом. Другой дом — в «Работа и жильё»');return;}
  let best=null,bd=22;world.bgrid.query(wx-24,wy-24,wx+24,wy+24,b=>{if(!HOME_T.has(b.t||''))return;const d=pointInPoly(b.p,wx,wy)?0:polyEdgeDist(b.p,wx,wy);if(d<bd){bd=d;best=b;}});
  if(!best){pickingHome=true;canvas.style.cursor='crosshair';setHint('Это не жилой дом. Нажмите на многоэтажку или частный дом');return;}
  const old=player.home,carHome=ownCar&&ownCar.parked&&old&&dist(ownCar.x,ownCar.y,old.cx,old.cy)<90,pin=!flags.homePinned;
  player.home=best;player.homeAt=null;player.flat=null;
  if(player.hasCar&&(pin||carHome||!ownCar))placeOwnCar();
  if(pin)flags.homePinned=true;
  const street=nearestRoadName(best.cx,best.cy)||'этот двор';
  mark(null,'home',best.cx,best.cy,'🏠','Дом',{arrow:true,color:'#2BB062'});
  addEvent(`🏠 Теперь вы живёте здесь: ${street}`);setHint(player.hasCar&&(pin||carHome||!ownCar)?`Дом: ${street}. Машина стоит у подъезда`:`Дом: ${street}${player.hasCar?'. Машина осталась там, где вы её оставили':''}`);saveState();if(typeof pendingHomeGo==='function')pendingHomeGo();}
// Дом уже выбран при появлении в городе. Касания карты меняют его только по явной просьбе.
function settleHome(){
  if(player.home&&!player.flat)flags.homePinned=true;
}

// ---------- автобус ----------
function boardBus(bus,stop){if(player.vehicle||player.bus||player.inside)return false;journeyHint('boarding',bus,player.x,player.y,bus.x,bus.y);player.fare=null;player.bus=bus;startSit('fare');player.waitingStop=null;player.exitNext=false;if(window.citySaveShot)citySaveShot(/трамва/i.test(busWord(bus.route.type))?'Трамвай':'Автобус');addEvent(`Вы сели в ${busWord(bus.route.type).toLowerCase()} ${bus.route.ref} на «${stop.n}»`);const nx=bus.upcoming();setHint(`Следующая: «${nx?nx.n:'конечная'}». Выход — на следующей остановке.`);}
function leaveBus(stop){const b=player.bus;if(player.busPlan&&!busPlanExit(b,stop))player.busPlan=null;player.bus=null;player.fare=null;player.exitNext=false;player.x=b.x-b.hy*4;player.y=b.y+b.hx*4;journeyHint('exiting',b,b.x,b.y,player.x,player.y);addEvent(`Вы вышли на «${stop.n}»`);}

// ---------- действия ----------
let currentAction=null;
function resetSceneAction(){
  currentAction=null;hudTimer=0;
  const btn=$('#actBtn');if(btn)btn.hidden=true;
}
// у действия E есть цель: at — объект с x,y (живой: человек, машина, место), tk — что это, bld — здание (для входа).
// Рисование может подсветить цель; в интерьере at — в координатах помещения.
// скорость игрока пешком, м/с (было 3 и 5,5 — по городу ходить скучно): от неё же — попутчик, погоня, собака
const WALK_SPEED=6.0,RUN_SPEED=10.0;
function actTarget(a,at,tk,bld){if(a&&at){a.at=at;a.tk=tk;if(bld)a.bld=bld;}return a;}
function findAction(){
  if(scene==='interior')return findActionInterior();
  if(player.state==='hurt')return {label:accidents.some(a=>a.victim==='player'&&a.amb&&a.amb.state==='scene')?'Врачи скорой осматривают вас…':'Ждём скорую…',run:()=>{}};
  if(player.bus)return {label:'Выйти на следующей остановке',run:()=>{player.exitNext=true;setHint('Выйдем на следующей остановке');}};
  if(player.vehicle&&player.vehicle.kind==='taxi')return {label:player.vehicle.fixedFare!=null?`Выйти здесь (${fmtMoney(player.vehicle.fixedFare)}, как договорились)`:'Выйти здесь (оплата по счётчику)',run:exitVehicle};
  {const ja=journeyAction();if(ja)return ja;}
  if(taxiCall&&taxiCall.state==='here'&&dist(taxiCall.car.x,taxiCall.car.y,player.x,player.y)<9)return actTarget({label:`Сесть в такси и ехать ${typeof taxiRideWhere==='function'?taxiRideWhere(taxiCall.dest):'по адресу'}`,run:boardTaxi},taxiCall.car,'taxi');
  if(taxiCall&&taxiCall.car&&!player.vehicle){const d=dist(taxiCall.car.x,taxiCall.car.y,player.x,player.y),where=typeof taxiRideWhere==='function'?taxiRideWhere(taxiCall.dest):'по адресу';
    if(taxiCall.state==='here')return {label:`Такси ждёт · ${fmtDist(d)} · ${where}`,run:()=>setHint('Подойдите к жёлтой метке. Появится действие «Сесть в такси».')};
    return {label:`Ждём ваше такси · ${typeof taxiEta==='function'?taxiEta(d):''} · ${fmtDist(d)}. Как подъедет, сядете сами и поедете ${where}`,run:()=>setHint('Машина остановится рядом и вы сядете сами')};}
  if(player.vehicle){const v=player.vehicle;if(v.damaged>0)return {label:`Ждём ГИБДД… ${Math.ceil(v.damaged)} с`,run:()=>{}};
    if(v.kind==='own'&&v.speed<1&&typeof ECON!=='undefined'&&ECON.carCond<95&&world.pois.some(p=>p.t==='fuel'&&dist(p.x,p.y,v.x,v.y)<18))return repairAction(false);
    if(v.kind==='own'&&player.home&&dist(player.home.cx,player.home.cy,v.x,v.y)<40)return {label:'Припарковать у дома и выйти',run:exitVehicle};
    return {label:isLightVehicle(v.kind)?`Оставить ${v.spec.label} здесь`:'Припарковать и выйти',run:exitVehicle};}
  {const sa=sitAction();if(sa)return sa;}
  {const ca=window.cityCourtyard&&cityCourtyard.action();if(ca)return ca;}
  if(player.waitingStop)return {label:`Ждём транспорт на «${player.waitingStop.n}» · отменить`,run:()=>{player.waitingStop=null;if(player.busPlan)cancelTrip(true);setHint('Вы передумали ехать');}};
  // пришли с жителем к месту, о котором договорились — E заводит внутрь обоих (а не открывает разговор с ним)
  if(companion&&companion.dest&&companion.dest.poi&&poiDist(companion.dest.poi,player.x,player.y)<11){const a=poiAction(companion.dest.poi);if(a)return actTarget({label:`${a.label} (${companion.w.p.name} с вами)`,run:a.run},companion.dest.poi,'poi',poiBuilding(companion.dest.poi));}
  const ra=rallyAction();if(ra&&!/^Собрать/.test(ra.label))return ra;
  {const ma=typeof metroAction==='function'?metroAction():null;if(ma&&ma.d<3.5)return ma;}   // у самого знака «М» вход важнее разговора
  let best=null,bd=1e9;
  for(const w of walkers){if(w.bus||w.state==='hurt'||w.inside||(companion&&w===companion.w))continue;if(typeof alignPersonaGender==='function')alignPersonaGender(w.p);const d=dist(w.x,w.y,player.x,player.y);if(w.role==='guard'&&d>2.2)continue;if(d<5&&d<bd){bd=d;best={label:`Поговорить: ${w.p.name}, ${w.role==='police'?'полиция':w.role==='guard'?'охранник':w.role==='courier'?'курьер':w.p.job}`,run:()=>openChat(w)};actTarget(best,w,'person');}}
  if(best)return best;
  for(const r of rentals){const d=dist(r.x,r.y,player.x,player.y);if(d<4&&d<bd){bd=d;best={label:`Взять ${VEH[r.kind].label} · ${VEH[r.kind].start} ₽ + ${VEH[r.kind].perMin} ₽/игр. мин`,run:()=>enterVehicle(r)};actTarget(best,r,isLightVehicle(r.kind)?r.kind:'share');}}
  if(ownCar&&ownCar.parked){const d=dist(ownCar.x,ownCar.y,player.x,player.y);if(d<4.5&&d<bd){bd=d;best=(typeof ECON!=='undefined'&&ECON.carCond<12)?repairAction(true):{label:`Сесть в ${ownCar.model||'свою машину'}${typeof ECON!=='undefined'&&ECON.carCond<60?' · '+Math.round(ECON.carCond)+'%':''}`,run:()=>enterVehicle(ownCar)};actTarget(best,ownCar,'own');}}
  if(best)return best;
  {const ma=typeof metroAction==='function'?metroAction():null;if(ma&&!world.stops.some(q=>dist(q.x,q.y,player.x,player.y)<ma.d-0.5&&routesAtStop(q).length))return ma;}
  for(const s of world.stops){const d=dist(s.x,s.y,player.x,player.y);if(d<9&&d<bd){const rts=routesAtStop(s);if(!rts.length)continue;bd=d;best={label:`Остановка «${s.n}»: ждать ${rts.map(r=>r.ref).join(', ')}`,run:()=>{player.waitingStop=s;player.x=s.x;player.y=s.y;setHint('Ждём транспорт… первый подошедший — ваш');}};actTarget(best,s,'stop');}}
  if(best)return best;
  if(typeof stayLive==='function'){const s=stayLive();if(s&&Math.hypot((s.x||0)-player.x,(s.y||0)-player.y)<22)return actTarget({label:`В свой номер · ${s.name}`,run:()=>openOwnRoom()},{x:s.x,y:s.y},'building');}
  const nearHome=player.home&&dist(player.home.cx,player.home.cy,player.x,player.y)<Math.max(24,(player.home.bb[2]-player.home.bb[0])/2+8,(player.home.bb[3]-player.home.bb[1])/2+8);
  for(const poi of world.pois){if(Math.abs(poi.x-player.x)>120||Math.abs(poi.y-player.y)>120)continue;const d=poiDist(poi,player.x,player.y);if(nearHome&&d>4)continue;if(d<11&&d<bd){const door=typeof stayDoor==='function'?stayDoor(poi.n,player.x,player.y):null;const a=door||poiAction(poi);if(!a)continue;bd=d;best=actTarget(a,poi,'poi',poiBuilding(poi));}}
  if(best)return best;
  if(ra)return ra;
  if(player.home&&dist(player.home.cx,player.home.cy,player.x,player.y)<Math.max(24,(player.home.bb[2]-player.home.bb[0])/2+8,(player.home.bb[3]-player.home.bb[1])/2+8)){return actTarget({label:'Зайти домой',run:()=>enterInterior({kind:'home',name:typeof housingHomeName==='function'?housingHomeName():'Ваша квартира',key:typeof housingHomeKey==='function'?housingHomeKey():'home',x:player.x,y:player.y})},{x:player.home.cx,y:player.home.cy},'home',player.home);}
  for(const ac of accidents){if(dist(ac.x,ac.y,player.x,player.y)<14&&!ac.reported&&!ac.playerCar){return actTarget({label:'Помочь на месте ДТП',run:()=>{ac.reported=true;player.mood=clamp(player.mood+12,0,100);addEvent('Вы помогли пострадавшим и дали показания. Настроение +12');}},ac,'accident');}}
  if(companion&&!companion.w.inside&&dist(companion.w.x,companion.w.y,player.x,player.y)<6&&!inBuildingNear(player.x,player.y))return actTarget({label:`Поговорить: ${companion.w.p.name}`,run:()=>openChat(companion.w)},companion.w,'person');
  const b=inBuildingNear(player.x,player.y);if(b&&b.n){const ca=closedAction({t:kindFromBuilding(b),n:b.n,i:b.i},'b'+b.i);if(ca)return actTarget(ca,{x:b.cx,y:b.cy},'building',b);}if(b&&b.n){const own=typeof stayDoor==='function'?stayDoor(b.n,player.x,player.y):null;if(own)return actTarget(own,{x:b.cx,y:b.cy},'building',b);const src={kind:kindFromBuilding(b),name:b.n,key:'b'+b.i,x:player.x,y:player.y,venueAt:{x:b.cx,y:b.cy},place:b.t||''};return actTarget(venueDoor(`Зайти в «${b.n}»`,src),{x:b.cx,y:b.cy},'building',b);}
  return null;}
// заведение внутри здания (бар в подвале, магазин во дворе): зайти можно от любой стены этого дома, а не только с точки на карте
function poiBuilding(poi){
  if(poi._b===undefined||poi._bVersion!==world.bseq){
    poi._b=inBuilding(poi.x,poi.y)||null;poi._bVersion=world.bseq;
  }
  return poi._b;
}
function polyEdgeDist(p,x,y){let m=1e9;for(let k=0;k<p.length;k+=2){const ax=p[k],ay=p[k+1],bx=p[(k+2)%p.length],by=p[(k+3)%p.length];const vx=bx-ax,vy=by-ay,L2=vx*vx+vy*vy||1;const t=clamp(((x-ax)*vx+(y-ay)*vy)/L2,0,1);const d=Math.hypot(ax+vx*t-x,ay+vy*t-y);if(d<m)m=d;}return m;}
function poiDist(poi,x,y){let d=dist(poi.x,poi.y,x,y);if(d>9&&d<45){const b=poiBuilding(poi);if(b&&b!==player.home&&!(player.home&&b.i===player.home.i)&&x>b.bb[0]-5&&x<b.bb[2]+5&&y>b.bb[1]-5&&y<b.bb[3]+5&&polyEdgeDist(b.p,x,y)<4)d=Math.min(d,9+d*0.01);}return d;}
function kindFromBuilding(b){const t=String(b.t||''),n=String(b.n||'').toLowerCase().replace(/ё/g,'е');
  if(/church|mosque|cathedral|worship|presbytery|chapel/.test(t)||/мечет|церков|собор|храм/.test(n))return 'worship';
  if(/library/.test(t)||/библиотек/.test(n))return 'library';
  if(/museum|arts_centre/.test(t)||/музей|галере|выставк|занимательн/.test(n))return 'museum';
  if(/theatre|cinema/.test(t)||/театр|кино|опера|дворец культуры/.test(n))return 'theatre';
  if(/bank/.test(t)||/банк/.test(n))return 'bank';
  if(/marketplace|market/.test(t)||/рынок|базар/.test(n))return 'market';
  if(/university|college/.test(t)||/университет|институт|колледж|академи/.test(n))return 'university';
  if(/school|kindergarten|music_school|dancing_school/.test(t)||/школ|лицей|гимназ|детск/.test(n))return 'school';
  if(/hospital|clinic|doctors|nursing/.test(t)||/больниц|поликлиник|клиник/.test(n))return 'hospital';
  if(/hotel/.test(t)||/гостиниц|отель/.test(n))return 'hotel';
  if(/police/.test(t)||/полици|мвд/.test(n))return 'police';
  if(/sports_centre|stadium/.test(t)||/фитнес|спортзал|манеж|баскет|единобор|бассейн|уникс|водных видов|ледов|дворец спорта/.test(n))return 'sports';
  if(/train_station|bus_station/.test(t)||/вокзал/.test(n))return 'station';
  if(/courthouse/.test(t)||/(^|[^а-яё])суд([^а-яё]|$)|арбитраж/.test(n))return 'court';
  if(/townhall/.test(t)||/ратуш|мэри|госсовет|министерств|администрац|загс|консульств|казначей/.test(n))return 'townhall';
  if(/fire/.test(t)||/пожар/.test(n))return 'fire';
  if(/^(nightclub|club)$/.test(t))return 'club';
  if(/^(pub|biergarten)$/.test(t)||/bar/.test(t)||/бар\b/.test(n))return 'bar';
  if(/cafe|restaurant|fast_food|ice_cream/.test(t))return 'cafe';
  if(/retail|shop|commercial|mall|supermarket/.test(t))return 'shop';
  if(/dormitory|apartments|residential|house|mansion|detached/.test(t))return 'hotel';
  if(/industrial|warehouse|garages|manufacture|parking|service|fuel/.test(t))return 'workshop';
  if(/office|public|civic|community|government/.test(t))return 'townhall';
  return 'office';}
function inBuildingNear(x,y){
  let hit=null,best=11;
  world.bgrid.query(x-11,y-11,x+11,y+11,b=>{
    if(!b.n||x<b.bb[0]-11||x>b.bb[2]+11||y<b.bb[1]-11||y>b.bb[3]+11)return;
    const d=polyEdgeDist(b.p,x,y);
    if(d<best){hit=b;best=d;}
  });
  return hit;
}
// Маршруты загружаются вместе с базовой картой и не меняются при подгрузке кварталов.
const stopRoutes=new WeakMap();
function routesAtStop(stop){
  const cached=stopRoutes.get(stop);
  if(cached?.source===world.routes)return cached.matches;
  const matches=world.routes.filter(r=>r.stops.some(st=>{
    const p=routePoint(r,st.s);
    return dist(p[0],p[1],stop.x,stop.y)<32;
  }));
  stopRoutes.set(stop,{source:world.routes,matches});
  return matches;
}
function routePoint(r,s){
  let lo=0,hi=r.cum.length-2;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(r.cum[mid+1]<s)lo=mid+1;else hi=mid;
  }
  const a=r.pts[lo],b=r.pts[lo+1],length=r.cum[lo+1]-r.cum[lo]||1;
  const t=(s-r.cum[lo])/length;
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}
const ENTERABLE=/^(cafe|bar|shop|bank|office|theatre|museum|hotel|pharmacy|hospital|university|library|worship|police|market|school|prosecutor)$/;
function poiAction(poi){const n=poi.n?`«${poi.n}»`:'';
  if(ENTERABLE.test(poi.t)){if(poi.t==='office'&&!poi.n)return null;const nm=poi.n||KIND_RU[poi.t];{const ca=closedAction(poi,poiKey(poi));if(ca)return poi.t==='bank'?{label:`Банкомат у «${poi.n||'банка'}»: карта и вклад (отделение ${opensText(poi)})`,run:()=>openBank('atm')}:ca;}const src={kind:poi.t,name:nm,key:poiKey(poi),x:player.x,y:player.y,venueAt:{x:poi.x,y:poi.y},st:poi.st||''};return venueDoor(`Зайти в ${poi.n?n:KIND_RU[poi.t]}`,src);}
  switch(poi.t){
    case 'atm':return {label:`Банкомат ${n}: карта и вклад`,run:()=>openBank('atm')};
    case 'sight':return {label:`Осмотреть ${n||'достопримечательность'}`,run:()=>{spendTime(30);player.mood=clamp(player.mood+8,0,100);addEvent(`Вы осмотрели ${n||'достопримечательность'}. Настроение +8`);}};
    case 'fuel':if(player.vehicle&&player.vehicle.kind==='own'&&typeof ECON!=='undefined'&&ECON.carCond<95)return repairAction(false);return player.vehicle&&player.vehicle.kind==='own'?{label:`Заправиться ${n} · 2 500 ₽`,run:()=>spend(2500,()=>addEvent('Полный бак'))}:null;
    default:return null;}}
function venueDoor(label,src){
  const id=typeof sharedVenueKey==='function'?sharedVenueKey(src):null;
  const cap=id&&typeof VenueRoom!=='undefined'?VenueRoom.capacity(id):0;
  if(!cap)return {label,run:()=>enterInterior(src)};
  const n=typeof Net!=='undefined'&&Net.rooms?Net.rooms.get(id)||0:0;
  const free=Math.max(0,cap-n);
  if(free<=0)return {label:label+' · мест нет',run:()=>{const msg='Пока нет места: внутри уже '+cap+'. Подождите на улице.';addEvent(msg);setHint(msg);}};
  return {label:label+' · свободно '+free,run:()=>enterInterior(src)};
}
function spend(amount,fn){if(typeof ferzOn==='function'&&ferzOn()){fn();return;}if(player.money<amount){setHint(`Не хватает денег: нужно ${amount} ₽`);return;}player.money-=amount;fn();}
// спать — вечером и ночью (с 21:00 до 7:00) или когда совсем устали; часы общие, поэтому сон не перематывает время, а возвращает силы
function canSleep(){const h=(clock.minutes/60)%24;return h>=21||h<7||player.energy<35;}
function sleep(h){if(!canSleep()){setHint('Спать пока рано: лечь можно с 21:00 до 7:00 или когда совсем нет сил');return false;}
  player.drunk=0;player.energy=100;player.food=clamp(player.food-25,0,100);player.mood=clamp(player.mood+5,0,100);addEvent('Вы выспались — силы вернулись');return true;}
// «потратить время» на дело: часы не двигаются (они общие), а силы и сытость уходят, как за это время
function spendTime(min){if(min>0)updateNeeds(min);}
// заработок «за N часов»: повторить можно, когда эти игровые часы пройдут
function busyFor(key,min){const T=player.cool||(player.cool={});const left=(T[key]||0)-clock.minutes;if(left>1){const h=Math.floor(left/60),m=Math.round(left%60);setHint(`Пока рано: ещё ${h?h+' ч ':''}${m} мин по игровым часам`);return false;}T[key]=clock.minutes+min;return true;}

// ---------- диалог ----------
let chatNpc=null,chatRequest=null;
const SCRIPTED={police:['Проходите, не задерживайтесь. Всё под контролем.','Документы при себе? Шучу. Хорошего дня.','Если видели ДТП — сообщите, пригодится.'],guard:['Сюда нельзя, пропуск нужен.','Стою тут с восьми. Погода ничего.','Камеры всё видят, имейте в виду.'],courier:['Извините, заказ стынет, бегу!','Весь день на самокате — ноги уже не чувствую.','На Баумана опять не проехать…'],staff:['Что будете заказывать?','Сегодня свежие эчпочмаки, рекомендую.','Минутку, сейчас подойду.'],resident:['Исәнмесез! Как сами?','Говорят, на Кольце пробка. Опять.','Вы не знаете, где тут нормальный кофе? Хотя я сама знаю, пойдёмте покажу.','Казань — лучший город, не спорьте.','Автобус десятый уже полчаса жду.','Рәхмәт за беседу, но я спешу.','Слышали, на набережной вечером салют?']};
function openChat(w){cancelEntryPrompt();cancelChatReply();if(typeof cancelStreetTurn==='function')cancelStreetTurn();chatNpc=w;if(typeof folkOnChat==='function')folkOnChat(w);player.busy=true;$('#chatModal').hidden=false;if(typeof paintNpcFace==='function')paintNpcFace(w.p);else{const f=$('#npcFace');f.style.background=w.p.clothes;f.textContent=w.p.name[0];}$('#npcName').textContent=w.p.name+', '+w.p.age;$('#npcJob').textContent='Персонаж игры · '+w.p.job+' · настроение '+w.p.mood;const log=$('#chatLog');log.innerHTML='';
  $('#chatOrder').hidden=!(w.tableF&&(w.companionOf&&w.tableF.ordered||w.residentMeet==='host'));
  $('#chatOrder').textContent=w.tableF?.ordered?'🍽 Заказать ещё':'🍽 Меню';
  if(w.p.memory.length){for(const m of w.p.memory){const sys=m.role==='user'&&m.content[0]==='[';appendMsg(sys?'sys':m.role==='user'?'me':'npc',sys?m.content.slice(1,-1):m.content);}}else{appendMsg('sys',`${w.p.name} ${w.seated?'поднимает глаза':'останавливается и смотрит на вас'}`);}
  globalThis.residentLife?.onChat(w);
  $('#brainLbl').hidden=true;$('#brainLbl').textContent='';
  if(!w.isInterior&&!w.companion){w.state='idle';w.ttl=9e9;w.path=null;}if(typeof placeChatLook==='function')placeChatLook();if(typeof syncChatGo==='function')syncChatGo();setTimeout(()=>{if(chatNpc===w&&!$('#chatModal').hidden)$('#chatInput').focus();},50);}
function cancelChatReply(){
  if(!chatRequest)return;
  const current=chatRequest;chatRequest=null;
  current.abort();current.undo?.();chatPending(false);
}
function chatPending(busy){
  const send=$('#chatSend'),cancel=$('#chatCancelReply');
  if(send){send.disabled=busy;send.hidden=busy&&!!cancel;}
  if(cancel)cancel.hidden=!busy;
}
function editChatReply(){
  const current=chatRequest;
  cancelChatReply();
  current?.edit?.();
  if(chatNpc)globalThis.residentLife?.paintStory?.(chatNpc);
}
function closeChat(){cancelChatReply();if(!chatNpc)return;if(!chatNpc.isInterior&&!chatNpc.companion)chatNpc.ttl=rnd(2,6);chatNpc=null;player.busy=false;$('#chatModal').hidden=true;if(typeof placeChatLook==='function')placeChatLook();}
function placeChatLook(){const box=$('#chatModal')&&$('#chatModal').querySelector('.box');if(!box)return;
  const im=scene==='interior'&&interior&&typeof interiorPhoto==='function'?interiorPhoto(interior):null;
  const face=!im&&chatNpc&&chatNpc.p&&typeof npcFaceUrl==='function'?npcFaceUrl(chatNpc.p):'';
  const src=im&&typeof lookUrl==='function'?lookUrl(im):face;
  if(src){const veil=im instanceof HTMLCanvasElement?'rgba(14,24,20,.42),rgba(14,24,20,.62)':'rgba(14,24,20,.78),rgba(14,24,20,.9)';box.style.backgroundImage=`linear-gradient(${veil}),url("${src}")`;box.style.backgroundSize='cover';box.style.backgroundPosition='center';}
  else if(!(typeof GUEST!=='undefined'&&GUEST.visit)){box.style.backgroundImage='';box.style.backgroundSize='';box.style.backgroundPosition='';}
  const me=$('#meFace');if(me){const on=!!$('#chatModal')&&!$('#chatModal').hidden&&!!player.avatar;me.hidden=!on;if(on){me.style.backgroundImage=`url(${player.avatar})`;me.style.backgroundSize='cover';me.style.backgroundPosition='center';me.textContent='';}}}
function appendMsg(cls,text){const log=$('#chatLog');const d=document.createElement('div');d.className='m '+cls;d.textContent=text;log.append(d);log.scrollTop=log.scrollHeight;return d;}
async function sendChat(){
  const input=$('#chatInput'),text=input.value.trim(),w=chatNpc;
  if(!text||chatRequest||!w)return;
  if(globalThis.residentLife?.typedChoice?.(w,text)){input.value='';return;}
  const request=new AbortController();
  chatRequest=request;input.value='';
  $('#chatLog')?.querySelector?.('.episode-options')?.remove();
  const active=()=>chatRequest===request&&chatNpc===w&&!$('#chatModal').hidden;
  const timeout=setTimeout(()=>request.abort(),8000);
  let bubble=null;
  try{
    const outgoing=appendMsg('me',text),turn={role:'user',content:text};
    w.p.memory.push(turn);
    const personal=globalThis.residentLife?.quickReply(w,text);
    const local=personal?{reply:personal,action:'none',sure:true}:typeof scriptedThink==='function'?scriptedThink(w,text):null;
    let reply=local;
    if(sampleFn&&(!local||local.sure===false)){
      bubble=appendMsg('npc',w.p.name+' отвечает…');
      chatPending(true);
      request.undo=()=>{
        const i=w.p.memory.indexOf(turn);if(i!==-1)w.p.memory.splice(i,1);
      };
      request.edit=()=>{
        outgoing.remove();bubble.remove();
        if(!input.value)input.value=text;
        input.focus();
      };
      try{
        const abort=new Promise(resolve=>request.signal.addEventListener('abort',()=>resolve(null),{once:true}));
        const answer=await Promise.race([npcThink(w,null,request.signal),abort]);
        if(answer?.reply)reply=answer;
      }
      catch(e){if(!active())return;if(e?.code==='not_granted')sampleFn=null;}
    }
    if(!active())return;
    reply=globalThis.residentLife?.fallback?.(w,text,local,reply)||reply;
    if(!reply?.reply)reply={reply:pick(w.p.lines?.length?w.p.lines:SCRIPTED[w.role]||SCRIPTED.resident),action:'none'};
    if(typeof npcTurnAction==='function')reply=npcTurnAction(w,text,reply);
    if(bubble){bubble.textContent=reply.reply;const log=$('#chatLog');if(log)log.scrollTop=log.scrollHeight;}
    else appendMsg('npc',reply.reply);
    const note=applyNpcAction(w,reply);
    if(note)appendMsg('sys',note);
    w.p.memory.push({role:'assistant',content:reply.reply});
    if(w.p.memory.length>16)w.p.memory.splice(0,w.p.memory.length-16);
    if(typeof noteHomeOffer==='function')noteHomeOffer(w,reply.reply,reply);
    const passive=reply.action==='none';
    globalThis.residentLife?.onTurn(w,text,reply.reply,passive?reply.beat:undefined,passive?reply.direction:undefined,reply!==local&&!!bubble);
    globalThis.residentLife?.paintStory?.(w,passive?reply.advice:undefined);
  }finally{
    clearTimeout(timeout);
    if(chatRequest===request){chatRequest=null;chatPending(false);}
  }
}
function contextForNpc(w){
  const p=w.p;
  const role=({tourist:'турист',courier:'курьер',student:'студент'})[player.role]||'местный житель';
  const street=w.isInterior?'':nearestRoadName(w.x,w.y);
  const where=w.isInterior&&interior?'внутри «'+interior.name+'» ('+(KIND_RU[interior.kind]||'помещение')+')':street?'на улице '+street:'на улице в Казани';
  const state=[player.vehicle?.kind==='scooter'?'на самокате':player.vehicle?'в машине':'',player.drunk>=20?'навеселе':''].filter(Boolean).join(', ');
  const folk=typeof folkContext==='function'?folkContext(w):'';
  const situation=typeof sitContextFor==='function'?sitContextFor(w):'';
  const question=String(p.memory?.at(-1)?.content||'');
  const news=/новост|нового в городе|что происходит|афиш|событи[яй]/i.test(question)&&typeof cityNewsForNpc==='function'?cityNewsForNpc():'';
  const details=[p.name,p.age&&p.age+' лет',p.female===true?'женщина':p.female===false?'мужчина':'',p.job,p.trait,p.mood&&'настроение '+p.mood].filter(Boolean).join(', ');
  const who=[player.name,role,state].filter(Boolean).join(', ');
  return ['Ты — '+details+'.',where+', '+fmtTime()+', '+weatherText()+'.','Собеседник — '+who+'.',globalThis.residentLife?.context(w),situation,p.ctx,folk,news].filter(Boolean).join(' ');
}
function weatherText(){return ({rain:'дождь',snow:'снег',fog:'туман',cloudy:'пасмурно'}[weather.kind]||'ясно')+(weather.t!=null?', '+(weather.t>0?'+':weather.t<0?'−':'')+Math.abs(weather.t)+'°':'')+(weather.ice?', гололёд':'');}
function tooMuchTatar(s){const words=String(s||'').split(/[^\p{L}]+/u).filter(w=>w.length>1);if(!words.length)return false;const bad=words.filter(w=>/[әөүңһҗҫӘӨҮҢҺҖҪ]/.test(w));return bad.length>=3||(bad.length>=2&&bad.length/words.length>0.3);}

// ---------- профиль ----------
function loadProfile(){try{return JSON.parse(localStorage.getItem('zk.profile')||'null');}catch(e){return null;}}
function saveProfile(p){try{localStorage.setItem('zk.profile',JSON.stringify(p));}catch(e){}}
function applyProfile(p){player.name=p.name||'Гость';player.desc=p.desc||'';player.role=p.role||'resident';player.mapPortrait=p.mapPortrait===true;player.avatar=p.avatar||null;player.thumb=p.thumb||null;player.clothes=p.clothes||'#2F9E6B';player.hasCar=p.hasCar!==false;player.carColor=p.carColor||'#C62828';player.district=p.district||'';player.avatarImg=null;if(player.avatar){const im=new Image();im.onload=()=>{if(player.avatar!==p.avatar)return;player.avatarImg=im;if(!player.thumb)player.thumb=fitProfilePhoto(im,36,.65,2350);};im.src=player.avatar;}$('#nameLbl').textContent=player.name;playerPhotos.refresh();
  if(ownCar){ownCar.color=wornCarColor()||player.carColor;if(!player.hasCar){ownCar=null;}}else if(player.hasCar&&world)placeOwnCar();}
let pendingAvatar=null,pendingThumb=null,portraitBusy=false,photoRequest=0;
function updatePortraitControls(message){
  const owned=ownsMapPortrait(),buy=$('#portraitBuy');
  if(buy&&window.citySpend)buy.textContent='Фото вместо фигурки · '+fmtGame(citySpend.PORTRAIT.price);
  buy.hidden=owned;buy.disabled=portraitBusy||!acct||!pendingAvatar||!Net.syncReady||Net.portraitToken!==acct.token;
  $('#portraitOption').hidden=!owned;$('#pMapPortrait').disabled=!owned||!pendingAvatar;
  $('#portraitHint').textContent=message||(owned?'Портрет открыт. Фото и вид на карте можно менять бесплатно.':
    !acct?'Фото профиля бесплатно. Для портрета на карте войдите в аккаунт.':
    !pendingAvatar?'Сначала загрузите фото. Портрет на карте открывается один раз на аккаунт.':
    Net.portraitToken!==acct.token?'Проверяем кошелёк…':'Разовая покупка для аккаунта. Менять фото можно бесплатно.');
}
$('#portraitBuy').addEventListener('click',async()=>{
  if(portraitBusy||!acct||!pendingAvatar||ownsMapPortrait())return;
  const token=acct.token;portraitBusy=true;$('#startBtn').disabled=true;updatePortraitControls('Проверяем покупку…');
  try{
    const wallet=await acctSave(true);
    if(acct?.token!==token)return;
    if(wallet?.portraitOwned){$('#pMapPortrait').checked=true;updatePortraitControls('Портрет открыт. Сохраните профиль, чтобы применить фото.');}
    else updatePortraitControls(wallet?.portraitError==='funds'?'Для покупки нужно '+fmtGame(window.citySpend?citySpend.PORTRAIT.price:1000)+'. Средств пока мало.':'Кошелёк синхронизируется. Попробуйте ещё раз.');
  }finally{portraitBusy=false;$('#startBtn').disabled=false;if(!ownsMapPortrait())$('#portraitBuy').disabled=!acct||!pendingAvatar;}
});
$('#avFile').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;
  const request=++photoRequest;const rd=new FileReader();
  const failed=()=>{if(request===photoRequest)updatePortraitControls('Не удалось прочитать фото. Попробуйте JPG или PNG.');};
  rd.onerror=failed;rd.onload=()=>{const im=new Image();im.onerror=failed;im.onload=()=>{
    if(request!==photoRequest)return;
    pendingAvatar=fitProfilePhoto(im,128,.86,7750);pendingThumb=fitProfilePhoto(im,36,.65,2350);
    updateProfilePhoto();updatePortraitControls();
  };im.src=rd.result;};rd.readAsDataURL(f);});
function updateProfilePhoto(){
  const pv=$('#avPreview');
  pv.style.backgroundImage=pendingAvatar?'url("'+pendingAvatar+'")':'';
  pv.textContent=pendingAvatar?'':'?';
  $('#avRemove').hidden=!pendingAvatar;
}
$('#avRemove').addEventListener('click',()=>{
  photoRequest++;pendingAvatar=pendingThumb=null;
  $('#avFile').value='';$('#pMapPortrait').checked=false;
  updateProfilePhoto();updatePortraitControls();
});
function fitProfilePhoto(im,size,q,max){
  let data=cropSquare(im,size,q);
  while(data.length>max){size=Math.max(12,Math.floor(size*.8));q=Math.max(.35,q-.1);data=cropSquare(im,size,q);}
  return data;
}
function cropSquare(im,size,q){const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');const s=Math.min(im.width,im.height);x.drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,size,size);return c.toDataURL('image/jpeg',q);}
function showProfile(){const saved=loadProfile(),p=saved||{};const intro=$('#profileIntro');if(intro)intro.hidden=!!saved;$('#profileExtras').open=!!saved;$('#pName').value=p.name||(typeof tgDefaultName==='function'?tgDefaultName():'');$('#pDesc').value=p.desc||'';$('#pRole').value=p.role||'resident';$('#pCar').checked=p.hasCar!==false;$('#pCarColor').value=p.carColor||'#C62828';fillDistricts(p.district);pendingAvatar=p.avatar||null;pendingThumb=p.thumb||null;photoRequest++;$('#avFile').value='';$('#pMapPortrait').checked=p.mapPortrait===true;updatePortraitControls();if(acct&&Net.portraitToken!==acct.token)acctSave();updateProfilePhoto();
  document.querySelectorAll('#clothes .sw').forEach(el=>el.classList.toggle('on',el.dataset.c===(p.clothes||'#2F9E6B')));$('#profileModal').hidden=false;player.busy=true;if(Net.acct)renderAcct();
  if(matchMedia('(min-width: 700px) and (hover: hover) and (pointer: fine)').matches){
    setTimeout(()=>{if(!$('#profileModal').hidden)$('#pName').focus();},50);
  }
}
document.querySelectorAll('#clothes .sw').forEach(el=>el.addEventListener('click',()=>{document.querySelectorAll('#clothes .sw').forEach(q=>q.classList.remove('on'));el.classList.add('on');}));
$('#startBtn').addEventListener('click',()=>{const nm0=$('#pName').value.trim();if(nm0&&window.ModCore&&ModCore.bad(nm0)){setHint('Такое имя не подойдёт: без мата и ссылок');$('#pName').focus();return;}const sw=document.querySelector('#clothes .sw.on');const prev=loadProfile();const first=!prev;const ds=$('#pDistrict');const p={name:(nm0||'Гость').slice(0,24),desc:modClean($('#pDesc').value.trim()).slice(0,160),role:$('#pRole').value,avatar:pendingAvatar,thumb:pendingThumb,mapPortrait:$('#pMapPortrait').checked&&!!pendingAvatar,clothes:sw?sw.dataset.c:'#2F9E6B',hasCar:$('#pCar').checked,carColor:$('#pCarColor').value,district:ds?ds.value:''};saveProfile(p);applyProfile(p);if(p.avatar!==prev?.avatar||p.mapPortrait||prev?.mapPortrait)acctSave();pushPresence();$('#profileModal').hidden=true;player.busy=false;if(first&&typeof zkMarkEntry==='function')zkMarkEntry();
  const ready=()=>{
    settleHome();
    const introOpened=first&&window.CityPulse&&window.CityPulse.openIntro&&window.CityPulse.openIntro();
    if(!introOpened&&(first||!flags.howtoSeen))showWalkTip();
    saveState();
  };
  // новый игрок из района или сменил район — переезжает во двор там (и обратно к Баумана, если выбрал центр)
  if((first&&p.district)||(!first&&p.district!==(prev.district||'')))settleInDistrict(p.district).then(d=>{if(!d||d.busy){p.district=prev?prev.district||'':'';saveProfile(p);applyProfile(p);ready();setHint(d&&d.busy?'Сменить район можно пешком на улице или дома':'Не нашли дом с выходом на улицу. Попробуйте ещё раз или выберите другой район.');return;}
    addEvent(d.name?`${player.name} вышел во двор: ${d.name}${d.parent?' · '+d.parent:''}`:`${player.name} вышел в город на улицу Баумана`);ready();});
  else {if(first)addEvent(`${player.name} вышел в город на улицу Баумана`);ready();}});
// подсказка в поле имени — каждый раз другой пример
{const ex=['Айдар', 'Алина', 'Рустем', 'Гульназ', 'Тимур', 'Камила', 'Артём', 'Диляра', 'Ильдар', 'Анастасия', 'Марат', 'Эльвира', 'Булат', 'Регина', 'Никита', 'Лейсан', 'Азат', 'Софья', 'Ринат', 'Аделя'];let k;try{k=crypto.getRandomValues(new Uint32Array(1))[0]%ex.length;}catch(e){k=Math.floor(Math.random()*ex.length);}$('#pName').placeholder='Например, '+ex[k];}
$('#pName').addEventListener('keydown',e=>{if(e.key==='Enter')$('#startBtn').click();});
// самое сильное отдаление: чтобы вся карта помещалась на экран (для старой маленькой карты — как раньше, 0,22)
function zMin(){const bb=world&&world.bbox;if(!bb||typeof W==='undefined')return 0.22;return Math.min(0.22,Math.max(0.01,0.9*Math.min(W/(bb[2]-bb[0]),H/(bb[3]-bb[1]))));}
// Короткая подсказка не захватывает фокус и не останавливает движение.
let walkTipTimer,howtoOrigin;
function closeWalkTip(){
  if(!howtoOrigin)return;
  clearTimeout(walkTipTimer);
  const close=$('#howtoClose');
  $('#walkTip').hidden=true;
  close.textContent=howtoOrigin.text;close.removeAttribute('aria-label');
  howtoOrigin.row.append(close);howtoOrigin=null;
}
function showWalkTip(){
  flags.howtoSeen=true;
  try{localStorage.setItem('zk.howto','1');}catch{}
  const tip=$('#walkTip'),close=$('#howtoClose');
  if(howtoOrigin||!tip||!close)return;
  howtoOrigin={row:close.parentElement,text:close.textContent};
  close.textContent='×';close.setAttribute('aria-label','Скрыть подсказку');
  tip.append(close);tip.hidden=false;
  walkTipTimer=setTimeout(closeWalkTip,10000);
}
function showHowto(){
  closeWalkTip();
  if(typeof TG!=='undefined'&&TG.on&&typeof tgIntroShow==='function')return tgIntroShow();
  $('#howtoModal').hidden=false;player.busy=true;
}
$('#neighbourStoryBtn').addEventListener('click',()=>{$('#menuModal').hidden=true;if(window.cityPhone)window.cityPhone.close();player.busy=false;neighbourStoryOpen();});
$('#howtoClose').addEventListener('click',()=>{
  if(howtoOrigin)return closeWalkTip();
  $('#howtoModal').hidden=true;player.busy=false;
});
for(const el of [$('#map'),$('#joy')])el.addEventListener('pointerdown',closeWalkTip,{passive:true});

// ---------- сохранение ----------
function saveState(){if(window.zkNoSave)return;try{const v=player.vehicle;const position=world?.resumeAt||player;localStorage.setItem('zk.state',JSON.stringify({t:Date.now(),x:position.x,y:position.y,energy:player.energy,food:player.food,mood:player.mood,money:player.money,startPocket:player.startPocket||20000,pantry:player.pantry,drunk:Math.round(player.drunk||0),rep:player.rep||0,dossier:SIT.dossier,debt:player.debt||0,purseDay:player.purseDay||0,purseN:player.purseN||0,ferzTill:player.ferzTill||0,cosmetics:player.cosmetics||undefined,fame:player.fame||0,homePinned:!!flags.homePinned,cold:!!player.cold,umbrella:!!player.umbrella,job:player.job?Object.assign({},player.job,{task:null}):null,minutes:clock.minutes,cool:player.cool||undefined,z:cam.zt,econ:typeof econDump==='function'?econDump():undefined,folk:typeof folkDump==='function'?folkDump():undefined,residentLife:globalThis.residentLife?.dump(),journey:journeyDump(),journeySettled:JOURNEY.settled.length?JOURNEY.settled:undefined,wal:typeof walletDump==='function'?walletDump():undefined,flat:player.flat||undefined,home:player.home?{x:player.home.cx,y:player.home.cy}:(player.homeAt?{x:player.homeAt[0],y:player.homeAt[1]}:null),homeless:!player.home&&!player.homeAt,bills:typeof bills!=='undefined'?{rent:bills.rent,util:bills.util,call:bills.call,era:bills.era}:undefined,delayAsked:!!player.delayAsked,stay:(player.stay&&player.stay.until>clock.minutes)?player.stay:undefined,bath:(player.bathAt&&player.bathTill>clock.minutes)?{n:player.bathAt,until:player.bathTill,use:player.bathUse||{}}:undefined,own:(ownCar&&(ownCar.parked||ownCar.towed))?{x:ownCar.x,y:ownCar.y,hx:ownCar.hx,hy:ownCar.hy,towed:!!ownCar.towed,lot:ownCar.lot||null,paidTill:ownCar.paidTill||0,rate:ownCar.rate||0,color:ownCar.color||'',model:ownCar.model||'',brand:ownCar.brand||'',price:ownCar.price||0,len:ownCar.len||0,wid:ownCar.wid||0}:(v&&v.kind==='own'?{x:v.x,y:v.y,hx:v.hx,hy:v.hy,color:v.color||(ownCar&&ownCar.color)||'',model:(ownCar&&ownCar.model)||'',brand:(ownCar&&ownCar.brand)||'',price:(ownCar&&ownCar.price)||0,len:(v.spec&&v.spec.len)||0,wid:(v.spec&&v.spec.wid)||0}:null),carLoan:player.carLoan&&player.carLoan.left>0?{left:player.carLoan.left,daily:player.carLoan.daily,name:player.carLoan.name||'',over:player.carLoan.over||0}:undefined}));}catch(e){}}
// В старых сохранениях встречались строки и координаты за пределами карты.
// Нельзя пускать их в расчёт сетки: для очень больших чисел cx++ перестаёт менять cx.
function savedPoint(p,bounds=world.bbox){
  if(!Number.isFinite(p?.x)||!Number.isFinite(p.y))return false;
  return bounds?p.x>=bounds[0]&&p.x<=bounds[2]&&p.y>=bounds[1]&&p.y<=bounds[3]:
    Math.abs(p.x)<50000&&Math.abs(p.y)<50000;
}
function loadState(){try{const s=JSON.parse(localStorage.getItem('zk.state')||'null');if(!s)return;JOURNEY.settled=journeyReceipts(s);
  // Резервная карта охватывает только центр. Не затираем позицию в другом районе автосохранением.
  if(savedPoint(s)){
    if(!inBuilding(s.x,s.y)){player.x=s.x;player.y=s.y;cam.x=s.x;cam.y=s.y;}
  }else if(world.meta&&!world.meta.chunks&&savedPoint(s,null))world.resumeAt={x:s.x,y:s.y};
  player.energy=s.energy??player.energy;player.food=s.food??player.food;player.mood=s.mood??player.mood;player.money=s.money??player.money;if(typeof walletLoad==='function')walletLoad(s.wal);if(s.startPocket!==20000&&(player.money||0)<20000){const add=20000-player.money;player.money=20000;if(typeof WAL!=='undefined'&&Number.isFinite(WAL.base))WAL.base+=add;if(typeof ECON!=='undefined')ECON.last=player.money;}player.startPocket=20000;player.pantry=s.pantry||0;player.drunk=s.drunk||0;player.rep=s.rep||0;player.debt=s.debt||0;player.purseDay=s.purseDay||0;player.purseN=s.purseN||0;player.ferzTill=s.ferzTill||0;if(s.cosmetics&&typeof s.cosmetics==='object')player.cosmetics=s.cosmetics;if(Number.isFinite(s.fame))player.fame=s.fame;if(s.homePinned)flags.homePinned=true;player.cold=!!s.cold;player.umbrella=!!s.umbrella;if(s.job&&typeof s.job==='object'){player.job=s.job;if(/^poi\d+$/.test(player.job.key||'')&&isFinite(player.job.x)&&isFinite(player.job.y))player.job.key=poiKey(player.job);}/* старый ключ работы — по номеру, переводим на постоянный */if(Array.isArray(s.dossier))SIT.dossier=s.dossier.slice(-30);if(s.econ&&typeof econApply==='function')econApply(s.econ);if(s.folk)window.__folkSaved=s.folk;globalThis.residentLife?.load(s.residentLife);if(Number.isFinite(s.z)&&s.z>0){cam.z=clamp(s.z,zMin(),16);cam.zt=cam.z;}if(savedPoint(s.home,null)){const b=homeAt(s.home.x,s.home.y);if(b){player.home=b;player.homeAt=null;}else{player.home=null;player.homeAt=[s.home.x,s.home.y];}}else if(s.homeless){player.home=null;player.homeAt=null;}if(s.bills&&typeof bills!=='undefined')Object.assign(bills,s.bills);if(s.cool&&typeof s.cool==='object')player.cool=s.cool;player.delayAsked=!!s.delayAsked;if(s.stay&&s.stay.name&&s.stay.until>clock.minutes)player.stay={name:String(s.stay.name).slice(0,80),x:+s.stay.x||0,y:+s.stay.y||0,title:String(s.stay.title||'номер').slice(0,40),id:String(s.stay.id||'std').slice(0,24),style:String(s.stay.style||'classic').slice(0,24),until:+s.stay.until||0,fed:s.stay.fed?1:0,plate:s.stay.plate?1:0,tea:s.stay.tea?1:0};if(s.bath&&s.bath.n&&s.bath.until>clock.minutes){player.bathAt=String(s.bath.n).slice(0,80);player.bathTill=+s.bath.until||0;player.bathUse=s.bath.use&&typeof s.bath.use==='object'?{steam:s.bath.use.steam?1:0,pool:s.bath.use.pool?1:0,tea:s.bath.use.tea?1:0}:{};}if(s.own&&!savedPoint(s.own,null))s.own={...s.own,x:player.x,y:player.y};if(s.own&&s.own.model){player.hasCar=true;player.carName=String(s.own.model).slice(0,48);player.carBrand=String(s.own.brand||'').slice(0,24);player.carPrice=+s.own.price||0;player.carLen=+s.own.len||0;player.carWid=+s.own.wid||0;if(s.own.color)player.carColor=s.own.color;if(!ownCar)ownCar={kind:'own',x:+s.own.x||player.x,y:+s.own.y||player.y,hx:+s.own.hx||1,hy:+s.own.hy||0,color:s.own.color||player.carColor||'#C62828',parked:!s.own.towed,towed:!!s.own.towed,lot:s.own.lot||null,paidTill:s.own.paidTill||0,rate:s.own.rate||0,model:player.carName,brand:player.carBrand,price:player.carPrice,len:player.carLen,wid:player.carWid};}if(s.own&&ownCar){ownCar.x=s.own.x;ownCar.y=s.own.y;ownCar.hx=s.own.hx||1;ownCar.hy=s.own.hy||0;ownCar.towed=!!s.own.towed;ownCar.parked=!s.own.towed;ownCar.lot=s.own.lot||null;ownCar.paidTill=s.own.paidTill||0;ownCar.rate=s.own.rate||0;if(s.own.model){ownCar.model=String(s.own.model).slice(0,48);ownCar.brand=String(s.own.brand||'').slice(0,24);ownCar.price=+s.own.price||0;if(+s.own.len)ownCar.len=+s.own.len;if(+s.own.wid)ownCar.wid=+s.own.wid;if(s.own.color)ownCar.color=s.own.color;}if(s.own.towed&&typeof startSit==='function')startSit('impound',{lot:s.own.lot||{x:s.own.x,y:s.own.y,name:'штрафстоянке'},fine:1500});}if(s.carLoan&&s.carLoan.left>0)player.carLoan={left:+s.carLoan.left||0,daily:+s.carLoan.daily||0,name:String(s.carLoan.name||'').slice(0,48),over:+s.carLoan.over||0};flags.howtoSeen=!!localStorage.getItem('zk.howto');player.flat=typeof s.flat==='string'&&typeof flatById==='function'&&flatById(s.flat)?s.flat:null;if(player.flat&&!player.home&&!player.homeAt&&typeof llToXY==='function'){const q=llToXY(flatById(player.flat).ll);player.homeAt=[q[0],q[1]];}journeyRestore(s.journey,s);}catch(e){}}

// ---------- ввод ----------
window.addEventListener('keydown',e=>{if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT')){if(e.key==='Escape')e.target.blur();return;}
  if(document.body.classList.contains('ui-dialog-open')||((e.key==='Enter'||e.key===' ')&&e.target.closest?.('button,a[href]')))return;
  if(/^(Arrow|Key[WASD]|Escape)/.test(e.code)&&typeof closeWalkTip==='function')closeWalkTip();
  keys[e.key.toLowerCase()]=true;keys[e.code]=true;
  if(e.key==='Escape'){if(!$('#chatModal').hidden)closeChat();if($('#bankModal')&&!$('#bankModal').hidden)closeBank();if(!$('#menuModal').hidden){$('#menuModal').hidden=true;player.busy=false;}if(!$('#howtoModal').hidden)$('#howtoClose').click();if(!$('#rallyModal').hidden)closeRallyModal();if(!$('#speechModal').hidden)closeSpeech();if(!$('#logModal').hidden)$('#logClose').click();if(!$('#routeModal').hidden)closeRouteModal();if(!$('#orderModal').hidden)closeOrder();if(!$('#jobsModal').hidden)closeJobs();if(!$('#questModal').hidden)closeQuests();if(!$('#seasonModal').hidden)closeSeason();if(pickingDest){pickingDest=false;canvas.style.cursor='';}if(pickingHome){pickingHome=false;canvas.style.cursor='';}if(chatOpen())closeChatPanel();}
  if(e.key==='Enter'&&!player.busy&&!chatOpen()){e.preventDefault();openChatPanel('near');return;}
  if((e.key==='e'||e.key==='E'||e.key==='у'||e.key==='У')&&!player.busy){if(currentAction){currentAction.run();e.preventDefault();}}
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();});
window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;keys[e.code]=false;});
// Пока палец на кнопке, прохожий может сдвинуться и уступить действие входу в бар.
let pressedPerson=null;
$('#actBtn').addEventListener('pointerdown',e=>{
  if(e.isPrimary!==false)pressedPerson=currentAction?.tk==='person'?currentAction:null;
});
$('#actBtn').addEventListener('pointercancel',()=>{pressedPerson=null;});
$('#actBtn').addEventListener('click',e=>{
  const pressed=e.detail?pressedPerson:null;pressedPerson=null;
  if(player.busy)return;
  if(pressed&&(currentAction?.tk!=='person'||pressed.at!==currentAction.at)){
    const w=pressed.at;
    if(scene==='city'&&!player.bus&&!player.vehicle&&player.state==='ok'&&w){
      // У сюжетного действия собственная проверка близости. Обычный прохожий должен остаться рядом.
      const near=pressed.stillNear?pressed.stillNear():walkers.includes(w)&&!w.inside&&!w.bus&&
        w.state!=='hurt'&&dist(w.x,w.y,player.x,player.y)<(w.role==='guard'?2.2:5);
      if(near){pressed.run();return;}
    }
    setHint('Собеседник отошёл. Подойдите ближе.');return;
  }
  if(currentAction)currentAction.run();
});
$('#chatCancelReply').addEventListener('click',editChatReply);
$('#chatSend').addEventListener('click',sendChat);$('#chatInput').addEventListener('keydown',e=>{if(e.key==='Enter')sendChat();});
$('#chatClose').addEventListener('click',closeChat);
$('#menuBtn').addEventListener('click',()=>{$('#menuModal').hidden=false;player.busy=true;{const il=$('#ignList');if(il){il.innerHTML='';il.append(modIgnoredList());}$('#ignBox').hidden=!MOD.ignore.size;}$('#statsLbl').textContent=`Жителей: ${walkers.length} · машин: ${cars.length} · транспорта на линии: ${buses.length} · зданий: ${world.buildings.length} · улиц: ${world.roads.length} · переходов: ${world.crossings.length}${roomNs?' · игроков онлайн: '+(peers.length+1):''}`;});
$('#menuClose').addEventListener('click',()=>{$('#menuModal').hidden=true;player.busy=false;});
$('#howtoBtn').addEventListener('click',()=>{$('#menuModal').hidden=true;showHowto();});
$('#changeChar').addEventListener('click',()=>{$('#menuModal').hidden=true;showProfile();});
// «Начать заново»: второе нажатие подтверждает. Стирает только своё: прогресс здесь и в аккаунте на сервере (имя и вход остаются)
let resetArm=0;$('#resetBtn').addEventListener('click',async()=>{const b=$('#resetBtn');if(Date.now()-resetArm>4000){resetArm=Date.now();b.textContent='Точно? Всё сбросится — нажмите ещё раз';setTimeout(()=>{if(Date.now()-resetArm>=4000)b.textContent='Начать заново';},4100);return;}
  // с аккаунтом — только если сервер сбросил (иначе старая копия и деньги на сервере остались бы, а здесь — новая игра)
  window.zkNoSave=true;let done=true;try{if(typeof acct!=='undefined'&&acct&&typeof acctCall==='function'){done=false;const r=await acctCall('reset',{token:acct.token});if(r&&(r.ok||r.err==='auth')){done=true;if(r.updated&&typeof setRev==='function')setRev(r.updated);}}}catch(e){}
  if(!done){window.zkNoSave=false;b.textContent='Начать заново';resetArm=0;setHint('Нет связи с сервером — игра не сброшена. Попробуйте ещё раз');return;}
  // zk.prog — задания, значки, обучение; zk.invq — приглашения: тоже с начала (раньше оставались и гасили вечерние события новой игры)
  try{for(const k of ['zk.state','zk.profile','zk.howto','zk.citylife','zk.folk','zk.prog','zk.invq','zk.bar18'])localStorage.removeItem(k);}catch(e){}location.reload();});

$('#centerBtn').addEventListener('click',findMe);
mini.addEventListener('click',e=>{if(scene!=='city')return;const rc=mini.getBoundingClientRect();const mx=(e.clientX-rc.left)*mini.width/rc.width,my=(e.clientY-rc.top)*mini.height/rc.height;const bb=world.bbox;const s=Math.min(mini.width/(bb[2]-bb[0]),mini.height/(bb[3]-bb[1]));const ox=(mini.width-(bb[2]-bb[0])*s)/2,oy=(mini.height-(bb[3]-bb[1])*s)/2;cam.x=(mx-ox)/s+bb[0];cam.y=(my-oy)/s+bb[1];cam.free=true;clampCam();});
$('#zin').addEventListener('click',()=>{cam.zt=clamp(cam.zt*1.3,zMin(),16);});$('#zout').addEventListener('click',()=>{cam.zt=clamp(cam.zt/1.3,zMin(),16);});
canvas.addEventListener('wheel',e=>{e.preventDefault();const nz=clamp(cam.zt*(e.deltaY<0?1.12:0.89),zMin(),16);if(scene==='city'&&cam.free){const wx=cam.x+(e.clientX-W/2)/cam.z,wy=cam.y+(e.clientY-H/2)/cam.z;cam.z=cam.zt=nz;cam.x=wx-(e.clientX-W/2)/nz;cam.y=wy-(e.clientY-H/2)/nz;}else cam.zt=nz;},{passive:false});
let pdown=null,dragging=false,pinch=null;const ptrs=new Map();
function followPlayer(){cam.free=false;}
function findMe(){
  if(player.inside){setHint('Вы внутри. На улице кнопка «Я» сразу покажет вас вблизи');return;}
  followPlayer();
  const who=player.bus||player;
  cam.x=who.x;cam.y=who.y;
  cam.zt=Math.max(cam.zt,10);
  cam.z=cam.zt;
  clampCam();
}
function clampCam(){const bb=world.bbox;cam.x=clamp(cam.x,bb[0],bb[2]);cam.y=clamp(cam.y,bb[1],bb[3]);}
canvas.addEventListener('pointerdown',e=>{try{canvas.setPointerCapture(e.pointerId);}catch(_){}ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1])||1,z:cam.zt};pdown=null;dragging=false;return;}
  pdown={x:e.clientX,y:e.clientY,lx:e.clientX,ly:e.clientY,t:performance.now()};dragging=false;});
canvas.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(pinch&&ptrs.size>=2){const [a,b]=[...ptrs.values()];cam.zt=cam.z=clamp(pinch.z*Math.hypot(a[0]-b[0],a[1]-b[1])/pinch.d,zMin(),16);return;}
  if(!pdown||scene!=='city')return;if(!dragging&&Math.hypot(e.clientX-pdown.x,e.clientY-pdown.y)>6){dragging=true;cam.free=true;canvas.style.cursor='grabbing';hideLook();}
  if(dragging){cam.x-=(e.clientX-pdown.lx)/cam.z;cam.y-=(e.clientY-pdown.ly)/cam.z;pdown.lx=e.clientX;pdown.ly=e.clientY;clampCam();}});
function cancelMapGesture(){pinch=null;pdown=null;dragging=false;canvas.style.cursor='';}
canvas.addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);cancelMapGesture();});
canvas.addEventListener('lostpointercapture',e=>{if(ptrs.delete(e.pointerId))cancelMapGesture();});
canvas.addEventListener('pointerup',e=>{ptrs.delete(e.pointerId);if(pinch){if(ptrs.size<2)pinch=null;pdown=null;return;}if(!pdown)return;if(dragging){dragging=false;pdown=null;canvas.style.cursor='';return;}const moved=Math.hypot(e.clientX-pdown.x,e.clientY-pdown.y);pdown=null;if(moved>8||player.busy||player.bus||player.state==='hurt')return;
  if(scene==='interior'){const it=interior,x=(e.clientX-it.ox)/it.iz,y=(e.clientY-it.oy)/it.iz,pr=sharedTappedPeer(it,e.clientX,e.clientY)||sharedPeerAt(x,y,.8);if(pr){openChatPanel('dm',pr.key,false);return;}
    const prop=it.storyProp;
    if(prop&&Math.abs(x-prop.x)<.65&&Math.abs(y-prop.y)<.65&&dist(player.ix,player.iy,prop.x,prop.y)<1.9){
      player.iwp=null;window.cityCafeStories.openSolo(prop.story);return;
    }
    if(typeof ferzTapInside==='function'&&ferzTapInside(x,y))return;
    player.iwp=[x,y];return;}
  const wx=cam.x+(e.clientX-innerWidth/2)/cam.z,wy=cam.y+(e.clientY-innerHeight/2)/cam.z;
  if(scene==='city'&&!pickingDest&&!(typeof pickingHome!=='undefined'&&pickingHome)&&window.cityBrief?.tap(e.clientX,e.clientY))return;
  if(scene==='city'&&window.cityStatues?.tap(wx,wy))return;
  if(scene==='city'&&typeof ferzTap==='function'&&ferzTap(wx,wy))return;
  if(scene==='city')showLook(e.clientX,e.clientY,1600);
  if(pickingDest){pickDestAt(wx,wy);return;}
  if(typeof pickingHome!=='undefined'&&pickingHome){claimHomeAt(wx,wy);return;}
  followPlayer();
  if(player.vehicle){if(player.vehicle.kind==='taxi')return;if(driveTo(wx,wy)){player.vehicle.dest=journeyDest({x:wx,y:wy,n:'Точка на карте'});updateTripBox();}return;}
  for(const [key,pr] of peerRender){if(pr.b||pr.room||modIgnored(key))continue;if(dist(pr.x,pr.y,wx,wy)<Math.max(2.5,16/cam.z)){openChatPanel('dm',key,false);setHint(`Личные сообщения: ${pr.name}. Подойдите ближе — сможете говорить вслух`);return;}}
  let hitW=null,hd=Math.max(2.2,14/cam.z);for(const w of walkers){if(w.bus||w.state==='hurt')continue;const d=dist(w.x,w.y,wx,wy);if(d<hd){hd=d;hitW=w;}}
  if(hitW&&companion?.w===hitW){
    if(dist(hitW.x,hitW.y,player.x,player.y)<5){openChat(hitW);return;}
    player.escort=false;companion.trail=null;companion.joinPlan=null;player.talkTarget=hitW;
    if(!walkTo(hitW.x,hitW.y,true))player.talkTarget=null;
    updateCompBox();return;
  }
  if(hitW){player.talkTarget=hitW;hitW.state='idle';hitW.ttl=Math.max(hitW.ttl,dist(hitW.x,hitW.y,player.x,player.y)/2.5+4);hitW.path=null;setHint(`Идём к ${hitW.p.name}`);walkTo(hitW.x,hitW.y,true);return;}
  player.talkTarget=null;
  if(window.cityNearbyPlaces?.mapTap(wx,wy))return;
  if(ownCar&&ownCar.parked&&!ownCar.towed&&player.hasCar&&!player.vehicle&&dist(player.x,player.y,ownCar.x,ownCar.y)<=35&&dist(player.x,player.y,wx,wy)>18&&typeof startRentalPlan==='function'){
    const nearPlace=typeof placesNear==='function'?placesNear(wx,wy,40,1)[0]:null;
    const d=nearPlace?{x:nearPlace.x,y:nearPlace.y,n:nearPlace.n}:{x:wx,y:wy,n:(typeof nearestRoadName==='function'&&nearestRoadName(wx,wy))||'точка на карте'};
    if(startRentalPlan(ownCar,d))return;}
  if(dist(player.x,player.y,wx,wy)>1200&&typeof openRouteModal==='function'&&journeyAvailable()){
    const near=typeof placesNear==='function'?placesNear(wx,wy,50,1)[0]:null;
    openRouteModal(near?{x:near.x,y:near.y,n:near.n,kind:(typeof POI_RU!=='undefined'&&POI_RU[near.t])||'место'}:{x:wx,y:wy,n:(typeof nearestRoadName==='function'&&nearestRoadName(wx,wy))||'точка на карте',kind:'точка'});
    return;}
  walkTo(wx,wy);});
const LOOK_KIND={cafe:'кафе',bar:'бар',shop:'магазин',police:'отдел полиции',hospital:'больница',pharmacy:'аптека',bank:'банк',atm:'банкомат',school:'школа',university:'университет',theatre:'театр',museum:'музей',worship:'храм',fuel:'заправка',market:'рынок',hotel:'гостиница',library:'библиотека',office:'офис',sight:'достопримечательность',prosecutor:'прокуратура',mall:'торговый центр',stadium:'стадион',park:'парк',station:'станция',univ:'университет',apartments:'жилой дом',house:'дом',residential:'жилой дом',yes:'здание',commercial:'торговое здание',retail:'магазин',industrial:'производство',warehouse:'склад',garage:'гараж',garages:'гаражи',church:'церковь',cathedral:'собор',mosque:'мечеть',chapel:'часовня',public:'общественное здание',government:'учреждение',civic:'учреждение',train_station:'вокзал',transportation:'транспорт',kiosk:'киоск',supermarket:'супермаркет',dormitory:'общежитие',monument:'памятник',memorial:'мемориал',statue:'памятник',castle_tower:'башня',tower:'башня',ruins:'руины',kindergarten:'детский сад',place_of_worship:'храм',college:'колледж'};
function lookKind(t){if(!t)return '';const s=String(t).toLowerCase();if(LOOK_KIND[s])return LOOK_KIND[s];for(const k in LOOK_KIND)if(s.includes(k))return LOOK_KIND[k];return '';}
function lookCap(s){return s?s.charAt(0).toUpperCase()+s.slice(1):'';}
let poiBuck=null,poiList=null,poiN=-1,lookTimer=0,lookRaf=0,lookXY=null;
function poisAround(x,y,r){
  if(!world||!world.pois?.length)return [];
  if(poiList!==world.pois||poiN!==world.pois.length){
    poiList=world.pois;poiN=world.pois.length;poiBuck=new Map();
    for(const p of world.pois){
      const key=Math.floor(p.x/80)+':'+Math.floor(p.y/80);
      if(!poiBuck.has(key))poiBuck.set(key,[]);
      poiBuck.get(key).push(p);
    }
  }
  const found=[];
  for(let cx=Math.floor((x-r)/80);cx<=Math.floor((x+r)/80);cx++){
    for(let cy=Math.floor((y-r)/80);cy<=Math.floor((y+r)/80);cy++){
      for(const p of poiBuck.get(cx+':'+cy)||[]){
        if(p.n&&dist(p.x,p.y,x,y)<r)found.push(p);
      }
    }
  }
  return found;
}
function poiAt(x,y,r){
  let best=null,closest=r;
  for(const p of poisAround(x,y,r)){
    const d=dist(p.x,p.y,x,y);
    if(d<closest){closest=d;best=p;}
  }
  return best;
}
function landmarkAt(x,y,r){const list=window.cityLandmarks;if(!list||typeof llToXY!=='function')return null;let best=null,bd=r;for(const l of list){if(!l.xy){if(!l.ll)continue;l.xy=llToXY(l.ll);}const d=dist(l.xy[0],l.xy[1],x,y);if(d<bd){bd=d;best=l;}}return best;}
function busLook(b){const word=busWord(b.route.type),ref=b.route.ref||'';let name=b.route.name||'';if(name&&ref&&name.indexOf(String(ref))===0)name=name.slice(String(ref).length).replace(/^[:\s·—-]+/,'');const nx=b.upcoming&&b.upcoming();return `${word} ${ref}${name?' · '+name:''}${nx?' · едет к «'+nx.n+'»':''}`;}
function lookText(wx,wy){if(!world||scene!=='city')return '';const statueTip=window.cityStatues?.look?.(wx,wy);if(statueTip)return statueTip;const z=Math.max(0.2,cam.z),near=Math.max(4,16/z);
  for(const pr of (typeof peerRender!=='undefined'&&peerRender?peerRender:[]).values()){if(pr.b)continue;if(dist(pr.x,pr.y,wx,wy)<near)return pr.name||'Игрок';}
  let who=null,wd=near;for(const w of walkers){if(w.bus||w.inside||w.state==='hurt')continue;const d=dist(w.x,w.y,wx,wy);if(d<wd){wd=d;who=w;}}
  if(who&&who.p&&who.p.name)return who.p.name;
  let bus=null,bd=Math.max(near,8);for(const b of buses){const d=dist(b.x,b.y,wx,wy);if(d<bd){bd=d;bus=b;}}
  if(bus)return busLook(bus);
  for(const c of cars){if(c.kind!=='taxi'&&c.kind!=='police'&&c.kind!=='amb')continue;if(dist(c.x,c.y,wx,wy)<near)return c.kind==='taxi'?'Такси':c.kind==='police'?'Полицейская машина':'Скорая помощь';}
  for(const r of rentals){if(dist(r.x,r.y,wx,wy)<near)return r.kind==='bike'?'Велосипед проката':r.kind==='scooter'?'Самокат проката':'Каршеринг';}
  let stop=null,sd=Math.max(near,6);for(const s of world.stops){const d=dist(s.x,s.y,wx,wy);if(d<sd){sd=d;stop=s;}}
  if(stop){if(!stop._refs){const rts=routesAtStop(stop);stop._refs=rts.slice(0,8).map(r=>r.ref).join(', ');}return `Остановка «${stop.n}»`+(stop._refs?` · ${stop.k==='tram'?'трамвай':'маршруты'} ${stop._refs}`:'');}
  const poi=poiAt(wx,wy,Math.max(near,10)),b=typeof inBuilding==='function'?inBuilding(wx,wy):null,lm=landmarkAt(wx,wy,Math.max(36,80/z));
  if(poi&&poi.n&&(!b||!b.n)){const k=lookKind(poi.t);return k&&k!==String(poi.n).toLowerCase()?`${poi.n} · ${k}`:poi.n;}
  if(b){const k=lookKind(b.t);if(b.n)return k?`${b.n} · ${k}`:b.n;if(lm)return lm.name;if(k)return lookCap(k);}
  if(lm)return lm.name;
  const road=typeof nearestRoadSeg==='function'?nearestRoadSeg(wx,wy,Math.max(8,14/z)):null;
  if(road&&road.seg.r.n)return road.seg.r.n;
  return '';}
function hideLook(){clearTimeout(lookTimer);const el=$('#look');if(el)el.hidden=true;}
function showLook(x,y,hold){clearTimeout(lookTimer);const el=$('#look');if(!el||!world)return;const statueBox=document.getElementById('statuePanel');if(statueBox&&!statueBox.hidden){el.hidden=true;return;}const wx=cam.x+(x-innerWidth/2)/cam.z,wy=cam.y+(y-innerHeight/2)/cam.z;const text=lookText(wx,wy);if(!text){el.hidden=true;el.classList.remove('rich');return;}const rich=text.includes('\n');el.classList.toggle('rich',rich);el.textContent=text;el.hidden=false;const w=rich?340:280,h=rich?112:48;let left=x+14,top=y+16;if(left+w>innerWidth-8)left=Math.max(8,x-w-8);if(top+h>innerHeight-8)top=Math.max(8,y-h-8);el.style.left=left+'px';el.style.top=top+'px';if(hold)lookTimer=setTimeout(()=>{el.hidden=true;},hold);}
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&(dragging||e.buttons))return;if(scene!=='city'||dragging){hideLook();return;}lookXY=[e.clientX,e.clientY];if(lookRaf)return;lookRaf=requestAnimationFrame(()=>{lookRaf=0;if(!lookXY||dragging)return;showLook(lookXY[0],lookXY[1],e.pointerType==='touch'?1600:0);});});
canvas.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')hideLook();});
function walkTo(wx,wy,keepTarget,avoid){player.replans=avoid?.length||0;if(!keepTarget){if(player.navDest){player.navDest=null;player.navPaused=false;updateTripBox();}}if(!keepTarget&&inBuilding(wx,wy)){setHint('Туда не пройти: это здание');return false;}
  if(player.escort&&(!keepTarget||player.navDest)){
    player.escort=false;if(companion){companion.trail=null;companion.joinPlan=null;}updateCompBox();
  }
  // близко и по прямой ничего не мешает (через парк, двор, площадь) — напрямик, без крюка по дорожкам
  const smart=!(player.replans>0);   // застряли и ищем путь заново — только по дорожкам
  if(smart&&Math.hypot(wx-player.x,wy-player.y)<450&&clearLine(player.x,player.y,wx,wy)){player.waitingStop=null;player.waypoints=[[wx,wy]];return true;}
  const s=avoid?resumeWalkNode(player.x,player.y):nearestNode(player.x,player.y,world.pedAdj,120),g=nearestNode(wx,wy,world.pedAdj,120);if(s<0||g<0){player.waypoints=null;setHint('Пеший маршрут не найден');return false;}player.waitingStop=null;
  // предел шагов поиска — по расстоянию (раньше 30 000 на любой путь: дальше ~8 км маршрут не находился)
  const ps=world.nodes[s],pg=world.nodes[g],D=dist(ps[0],ps[1],pg[0],pg[1]),cap=Math.max(30000,Math.min(400000,Math.round(D*8)));player.route=null;
  // далеко — ищем по частям, несколько миллисекунд за кадр (routeTick). Пока ищем, waypoints — пустой список этого поиска:
  // всё, что останавливает игрока (waypoints=null или новый путь), заодно отменяет и поиск
  if(avoid||D>ROUTE_NEAR){
    // Ищем обход по частям. Удорожаем застрявшие участки только для этого пути, без изменений графа города.
    const job=new Search(),cost=avoid?r=>avoid.includes(r.i)?1000:pedCost(r):pedCost;
    job.begin(world.pedAdj,s,g,cost,cap);player.waypoints=[];player.route={job,wps:player.waypoints,wx,wy,smart,avoid};setHint('Прокладываем маршрут…');return true;}
  const path=astar(world.pedAdj,s,g,pedCost,cap);if(!path||!path.length||(path.length===1&&!clearLine(player.x,player.y,wx,wy))){player.waypoints=null;setHint('Пеший маршрут не найден');return false;}
  setWalkPath(path,wx,wy,smart);return true;}
const ROUTE_NEAR=2500;
function setWalkPath(path,wx,wy,smart,avoid){
  const wps=pathToWaypoints(path,world.pedAdj,'ped',true);wps.push([wx,wy]);
  player.waypoints=smart?cutCorners(wps,player.x,player.y):wps;
  if(avoid)player.waypoints.avoid=avoid;
}
// После упора в стену ближайший узел может быть за ней. Выбираем видимую точку входа в граф у игрока.
function resumeWalkNode(x,y){
  let s=nearestNode(x,y,world.pedAdj,120);
  if(s<0||clearLine(x,y,...world.nodes[s]))return s;
  let best=25;
  world.ngrid.query(x-25,y-25,x+25,y+25,i=>{
    if(!hasAdj(world.pedAdj,i))return;
    const p=world.nodes[i],d=dist(x,y,...p);
    if(d<best&&clearLine(x,y,...p)){s=i;best=d;}
  });
  return s;
}
// дальний маршрут: до 4 мс поиска за кадр; не нашли — как раньше, «не найден» (а идущий по навигатору встаёт на паузу)
function routeTick(){const r=player.route;if(!r)return;
  if(player.waypoints!==r.wps||player.vehicle||player.bus||player.state==='hurt'||scene!=='city'){player.route=null;return;}
  const t0=performance.now();let res;do res=r.job.run(1000);while(res===undefined&&performance.now()-t0<4);
  if(res===undefined)return;player.route=null;
  if(!res){player.waypoints=null;setHint('Пеший маршрут не найден');navPause();return;}
  setWalkPath(res,r.wx,r.wy,r.smart,r.avoid);if($('#hint').textContent==='Прокладываем маршрут…')$('#hint').hidden=true;}
// по прямой можно пройти: нет домов, стен, воды и проезжей части больших улиц (маленькую улицу перейти можно — подождём машины)
let _water=null;
function inWater(x,y){if(!_water||_water.src!==world.areas){_water=world.areas.filter(a=>a.k==='water');_water.src=world.areas;}for(const a of _water){if(x<a.bb[0]||x>a.bb[2]||y<a.bb[1]||y>a.bb[3])continue;if(pointInPoly(a.p,x,y))return true;}return false;}
function clearLine(x0,y0,x1,y1){if(typeof wallBlocks==='function'&&wallBlocks(x0,y0,x1,y1))return false;const L=Math.hypot(x1-x0,y1-y0),n=Math.max(1,Math.ceil(L/1.5));
  for(let i=1;i<=n;i++){const t=i/n,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t;if(inBuilding(x,y)||inWater(x,y))return false;const ns=nearestRoadSeg(x,y,12);if(ns&&ns.seg.r.c<=4&&ns.d<ns.seg.r.hw)return false;}return true;}
// срезать крюк в начале и в конце пути: от игрока — к самой дальней точке пути, до которой можно дойти по прямой (до 400 м), так же у цели
function cutCorners(wps,px,py){if(wps.length<3)return wps;const far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const run=[0];for(let i=1;i<wps.length;i++)run.push(run[i-1]+far(wps[i-1],wps[i]));const lenTo=i=>run[i]+far([px,py],wps[0]);
  for(let i=wps.length-2;i>=1;i--){const d=far([px,py],wps[i]);if(d>400||lenTo(i)<d*1.3)continue;if(clearLine(px,py,wps[i][0],wps[i][1])){wps=wps.slice(i);break;}}
  if(wps.length<3)return wps;const run2=[0];for(let i=1;i<wps.length;i++)run2.push(run2[i-1]+far(wps[i-1],wps[i]));const end=wps[wps.length-1],tot=run2[run2.length-1];
  for(let j=0;j<wps.length-2;j++){const d=far(wps[j],end);if(d>400||tot-run2[j]<d*1.3)continue;if(clearLine(wps[j][0],wps[j][1],end[0],end[1])){wps=wps.slice(0,j+1).concat([end]);break;}}
  return wps;}
const joy=$('#joy'),joyKnob=joy.querySelector('i');let joyVec=[0,0],joyId=null,joyOrigin=null;
joy.addEventListener('pointerdown',e=>{if(joyId!==null)return;joyId=e.pointerId;joyOrigin=[e.clientX,e.clientY];joy.setPointerCapture(e.pointerId);});
joy.addEventListener('pointermove',e=>{if(e.pointerId!==joyId)return;let dx=e.clientX-joyOrigin[0],dy=e.clientY-joyOrigin[1];const m=Math.hypot(dx,dy);const radius=joy.clientWidth*.37;if(!radius)return;if(m>radius){dx*=radius/m;dy*=radius/m;}joyVec=[dx/radius,dy/radius];joyKnob.style.transform=`translate(${dx}px,${dy}px)`;});
function clearJoy(){joyId=null;joyOrigin=null;joyVec=[0,0];joyKnob.style.transform='';}
const joyEnd=e=>{if(e.pointerId===joyId)clearJoy();};
for(const event of ['pointerup','pointercancel','lostpointercapture'])joy.addEventListener(event,joyEnd);
function clearHeldInput(){
  for(const key in keys)keys[key]=false;
  clearJoy();ptrs.clear();cancelMapGesture();
}
window.addEventListener('blur',clearHeldInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearHeldInput();});

function walkInputX(){return joyVec[0]+Number(!!(keys.d||keys['в']||keys.ArrowRight))-Number(!!(keys.a||keys['ф']||keys.ArrowLeft));}
function walkInputY(){return joyVec[1]+Number(!!(keys.s||keys['ы']||keys.ArrowDown))-Number(!!(keys.w||keys['ц']||keys.ArrowUp));}

// ---------- обновление игрока ----------
function updatePlayer(dt){routeTick();player.stepping=false;
  if(player.state==='hurt'){player.hurtT+=dt;if(player.hurtT>60&&!cine&&!window.ambRideOn){player.hurtT=0;addEvent('Скорая доставила вас в больницу');playerToHospital(null);}return;}
  if(player.bus){player.x=player.bus.x;player.y=player.bus.y;return;}
  if(player.vehicle){updateVehicle(dt);return;}
  if(chatNpc)return;
  if(player.talkTarget){const t=player.talkTarget;if(t.bus||player.busy||t.state==='hurt'){player.talkTarget=null;}else if(dist(t.x,t.y,player.x,player.y)<5){player.talkTarget=null;player.waypoints=null;openChat(t);return;}}
  let mx=player.busy?0:walkInputX(),my=player.busy?0:walkInputY();
  const m=Math.hypot(mx,my);const run=keys.shift||keys.ShiftLeft;
  if(typeof cityBenchHold==='function'&&cityBenchHold(m>0.08))return;
  if(m>0.05&&player.escort){player.escort=false;if(companion){companion.trail=null;companion.joinPlan=null;}updateCompBox();}
  if(m<=0.05&&player.escort&&companion&&escortStep(dt))return;
  if(m>0.05){if(cam.free)followPlayer();if(player.waypoints)navPause();player.waypoints=null;player.waitingStop=null;player.talkTarget=null;mx/=m;my/=m;let dk=1;[mx,my,dk]=drunkSway(mx,my);const wetK=player.inside?1:(weather.kind==='rain'&&!player.umbrella?1.12:(weather.kind==='snow'||weather.ice)?0.84:1);const sp=(run?RUN_SPEED:WALK_SPEED)*Math.min(1,m)*(player.energy<10?0.6:1)*dk*SIT.speedMul*wetK;tryMove(mx*sp*dt,my*sp*dt);player.hx=mx;player.hy=my;player.stepping=true;player.phase+=dt*(run?15:12);if(run)player.energy=clamp(player.energy-dt*0.12,0,100);}
  else if(player.waypoints&&player.waypoints.length){const w=player.waypoints[0];const d=dist(w[0],w[1],player.x,player.y);if(d<0.6){player.waypoints.shift();if(!player.waypoints.length)player.waypoints=null;}else{let [sx,sy,dk]=drunkSway((w[0]-player.x)/d,(w[1]-player.y)/d);const sp=WALK_SPEED*dt*dk;let dx=(w[0]-player.x)/d,dy=(w[1]-player.y)/d;const step=Math.min(sp,d);if(!inBuilding(player.x+sx*step,player.y+sy*step)){dx=sx;dy=sy;}const nx=player.x+dx*step,ny=player.y+dy*step;player.hx=dx;player.hy=dy;
    if(unsafeStep(player.x,player.y,nx+dx*1.2,ny+dy*1.2)){if(!player.crossWait){player.crossWait=true;setHint('Ждём, пока проедут машины');}return;}player.crossWait=false;
    if(blockedStep(player.x,player.y,nx,ny)){const px=player.x,py=player.y;tryMove(dx*step,dy*step);player.stepping=true;player.phase+=dt*12;if(dist(px,py,player.x,player.y)<step*0.3){player.stuckT=(player.stuckT||0)+dt;if(player.stuckT>1.2){player.stuckT=0;
      const path=player.waypoints,last=path[path.length-1],avoid=(path.avoid||[]).concat(w.road??-1);
      player.waypoints=null;
      if(avoid.length<=3){if(!walkTo(last[0],last[1],true,avoid))navPause();}
      else{player.replans=0;setHint('Сюда не пройти — мешает здание');navPause();}}}return;}
    player.stuckT=0;player.x=nx;player.y=ny;player.stepping=true;player.phase+=dt*12;}}}
// шаг упирается в стену дома или кремля (если уже внутри контура — например, вышли из помещения — выпускаем)
function blockedStep(x0,y0,x1,y1){if(wallBlocks(x0,y0,x1,y1))return true;return !!inBuilding(x1,y1)&&!inBuilding(x0,y0);}
function tryMove(dx,dy){const bb=world.bbox;let nx=clamp(player.x+dx,bb[0]+5,bb[2]-5),ny=clamp(player.y+dy,bb[1]+5,bb[3]-5);const ok=(x,y)=>!blockedStep(player.x,player.y,x,y);if(ok(nx,ny)){player.x=nx;player.y=ny;return;}if(ok(nx,player.y)){player.x=nx;return;}if(ok(player.x,ny)){player.y=ny;}}
function checkPlayerHit(){if(player.inside||player.state==='hurt'||cine||player.bus)return;if(player.vehicle&&!isLightVehicle(player.vehicle.kind))return;
  for(const v of cars.concat(buses)){if(v.crashed||v.speed<2.2||v.remove)continue;const ox=player.x-v.x,oy=player.y-v.y;if(Math.abs(ox)>9||Math.abs(oy)>9)continue;const f=ox*v.hx+oy*v.hy;const s=Math.abs(-ox*v.hy+oy*v.hx);if(Math.abs(f)<v.len*0.5+0.35&&s<v.wid*0.5+0.5){playerHitByCar(v);return;}}}
function updateNeeds(gameMin){player.energy=clamp(player.energy-gameMin*0.085,0,100);player.food=clamp(player.food-gameMin*0.12,0,100);let target=55;if(player.food<25)target-=20;if(player.energy<20)target-=20;if(weather.kind==='rain')target-=5;if(weather.kind==='snow'||weather.ice)target-=4;player.mood=lerp(player.mood,target,Math.min(1,gameMin*0.004));}
let dayPhaseAnnounced={},appliedClockOff=clockOff;
function updateClock(dt){const before=clock.minutes,corrected=appliedClockOff!==clockOff;appliedClockOff=clockOff;
  clock.minutes=gameMinutesNow();
  // Сглаживаем небольшой сдвиг назад только в пределах тех же московских суток.
  if(clock.minutes<before&&before-clock.minutes<30&&Math.floor(clock.minutes/1440)+1===clock.day)clock.minutes=before;
  updateNeeds(dt*clock.scale/60);   // силы и сытость тратятся, только пока играете
  const d=Math.floor(clock.minutes/1440)+1;if(d!==clock.day){clock.day=d;dayPhaseAnnounced={};daysTick(corrected);questsRoll();updateQuestBtn();}
  const h=(clock.minutes/60)%24;const key=Math.floor(h);const we=typeof isWeekend==='function'&&isWeekend();const marks=we?{7:'Выходной. Город просыпается не спеша',11:'Выходной: на Баумана и у Кремля всё больше гуляющих',14:'Кафе и набережная полны',23:'Поздний вечер выходного: на Баумана ещё гуляют',2:'Ночь. Такси развозят из баров'}:{8:'Утренний час пик: на Кольце и Татарстан плотно, на остановках очереди',12:'Обед. Кафе на Баумана заполняются',17:'Вечерний час пик',23:'Ночь. Кафе закрываются, остались бары, таксисты и полиция'};
  if(marks[key]&&!dayPhaseAnnounced[key]&&Math.floor(before/60)%24!==key){dayPhaseAnnounced[key]=true;addEvent(marks[key]);}
  if(typeof sunBookFor==='function'&&Math.floor(before/60)%24!==key){const s=sunBookFor(clock.minutes);const dawn=Math.round(s.rise),dusk=Math.round(s.set);
    if(key===dawn&&!dayPhaseAnnounced.dawn){dayPhaseAnnounced.dawn=true;addEvent('Рассвет над Казанкой. Город просыпается');}
    if(key===dusk&&!dayPhaseAnnounced.dusk){dayPhaseAnnounced.dusk=true;addEvent(we?'Зажглись фонари, бары заполняются':'Зажглись фонари');}}}
// своя случайная погода — только пока нет настоящей (realworld.js: weather.real)
function updateWeather(dt){
  if(!weather.real&&typeof skySlot==='function'){const k=skySlot(clock.minutes,cityMonthReal());
    if(k!==weather.kind){weather.kind=k;addEvent(k==='rain'?'Пошёл дождь. Пешеходы ускорились, водители — наоборот':k==='snow'?'Пошёл снег. Идти тяжелее':k==='cloudy'?'Небо затянуло':'Распогодилось');}}
  else if(!weather.real){weather.ttl-=dt;if(weather.ttl<=0){const r=Math.random();const k=r<0.5?'clear':r<0.8?'cloudy':'rain';if(k!==weather.kind){weather.kind=k;addEvent(k==='rain'?'Пошёл дождь. Пешеходы ускорились, водители — наоборот':k==='cloudy'?'Небо затянуло':'Распогодилось');}weather.ttl=rnd(180,420);}}
  const fall=weather.kind==='rain'||weather.kind==='snow';
  if(fall&&!reduceMotion&&scene==='city'){const snow=weather.kind==='snow';weather.flakes=snow;while(weather.rain.length<(snow?120:160))weather.rain.push([Math.random(),Math.random(),rnd(0.5,1)]);if(weather.rain.length>(snow?120:160))weather.rain.length=snow?120:160;
    for(const r of weather.rain){if(snow){r[1]+=dt*0.16*r[2];r[0]+=dt*0.03*Math.sin(r[1]*9+r[2]*20);}else{r[1]+=dt*1.2*r[2];r[0]+=dt*0.15*r[2];}if(r[1]>1.05){r[1]=-0.05;r[0]=Math.random();}}}else weather.rain.length=0;}
function weatherLabel(){const k=weather.kind,t=weather.t;const ic=k==='rain'?'🌧':k==='snow'?'❄️':k==='fog'?'🌫':k==='cloudy'?'☁️':isNight()?'🌙':'☀️';
  // Первая сводка приходит ещё до первого кадра, когда палитра карты не обновлена.
  const season=({winter:'зима',thaw:'весна',spring:'весна',early:'осень',gold:'осень',bare:'осень',summer:'лето'})[seasonLookKey()];
  return ic+' '+({rain:'дождь',snow:'снег',fog:'туман',cloudy:'пасмурно'}[k]||'ясно')+(t!=null?' '+(t>0?'+':t<0?'−':'')+Math.abs(t)+'°':'')+(weather.ice?' · гололёд':'')+(season?' · '+season:'');}

let last=performance.now(),hudTimer=0,saveTimer=0,presTimer=0;
// следующий кадр заказываем сразу: если в кадре что-то упадёт, игра не замрёт (раньше ошибка останавливала весь цикл — экран вставал)
const FRAME_ERR=new Set();
let gameStarted=false;
let walkTimer=0,lastNativeFrame=last;
const WALK_FRAME_GAP=180;
function wantsWalkFrames(){
  return gameStarted&&!document.hidden&&world?.meta&&scene==='city'&&!player.busy&&!window.cityTrailerOpen?.()&&!player.inside&&!player.bus&&!player.vehicle&&
    player.state!=='hurt'&&!cine&&(player.waypoints?.length||player.route||player.escort||Math.hypot(walkInputX(),walkInputY())>.05);
}
function watchWalkFrames(){
  if(!walkTimer&&wantsWalkFrames())walkTimer=setTimeout(checkWalkFrames,WALK_FRAME_GAP);
}
function checkWalkFrames(){
  walkTimer=0;
  if(!wantsWalkFrames())return;
  const now=performance.now(),gap=now-lastNativeFrame;
  if(gap>=WALK_FRAME_GAP)advanceGameFrame(now);
  // Один таймер только на время ходьбы. Дорогому кадру оставляем время на отрисовку.
  const delay=gap>=WALK_FRAME_GAP?Math.max(45,(performance.now()-now)*3):Math.max(45,WALK_FRAME_GAP-gap);
  walkTimer=setTimeout(checkWalkFrames,delay);
}
function frame(now){
  requestAnimationFrame(frame);lastNativeFrame=performance.now();
  advanceGameFrame(now);watchWalkFrames();
}
function advanceGameFrame(now){
  // Один шаг симуляции на временную метку, в том числе при возвращении штатных кадров.
  if(now-last<15.5)return;
  try{
    // У статуи нет своей паузы. Не двигаем героя по маршруту и не сбрасываем
    // его за время просмотра. Онлайн-присутствие остаётся в том же зале.
    if(window.cityTrailerOpen?.()){
      const step=Math.min(0.05,(now-last)/1000);last=now;
      idleBusySince=null;watchedPath=null;
      if(world)tickPresence(step);
      return;
    }
    frameBody(now);
  }catch(e){const k=String(e&&e.message);if(!FRAME_ERR.has(k)){FRAME_ERR.add(k);console.error('кадр:',e);}}
  recoverIdleInput(now);
}
window.addEventListener('keydown',watchWalkFrames);
joy.addEventListener('pointermove',watchWalkFrames);
canvas.addEventListener('pointerup',watchWalkFrames);
document.addEventListener('visibilitychange',()=>{
  clearTimeout(walkTimer);walkTimer=0;lastNativeFrame=performance.now();
  if(!document.hidden)watchWalkFrames();
});
let idleBusySince=null,lastMoveAt=0,watchedPath=null,lastWalkX=NaN,lastWalkY=NaN;
function recoverIdleInput(now){
  const occupied=player.busy&&(cine || (typeof METRO!=='undefined'&&METRO.ride?.phase==='go') ||
    document.querySelector('.modal:not([hidden]), #zkTodayPanel:not([hidden])') ||
    SIT.active.some(s=>!s.done&&(s.aiding||s.busk>0)));
  if(!player.busy||occupied){idleBusySince=null;}
  else{
    idleBusySince??=now;
    if(now-idleBusySince>=1600){player.busy=false;idleBusySince=null;}
  }
  // Отсчёт начинается с команды идти. Ожидание у перехода и сопровождение — штатные остановки.
  const path=player.waypoints;
  if(!path?.length||scene!=='city'||player.busy||player.vehicle||player.bus||player.escort||player.crossWait){
    watchedPath=null;return;
  }
  if(path!==watchedPath||player.x!==lastWalkX||player.y!==lastWalkY){
    watchedPath=path;lastWalkX=player.x;lastWalkY=player.y;lastMoveAt=now;
  }else if(now-lastMoveAt>8000){
    player.waypoints=null;watchedPath=null;
  }
}
function tickPresence(dt){
  presTimer-=dt;if(presTimer<=0){presTimer=0.12;pushPresence();}
}
function frameBody(now){
  const rdt=Math.min(0.05,(now-last)/1000);last=now;
  if(world){const dt=cine?rdt*0.18:rdt;
    updateClock(dt);updateWeather(dt);processPaths(6);updateRoadPeds();chunkTick(rdt);populationFollow(rdt);populationCam(rdt);engineTick(rdt);
    const vehicles=cars.concat(buses);if(player.vehicle&&!player.inside)vehicles.push(vehProxy(player.vehicle));
    for(const w of walkers)w.update(dt);
    for(let i=cars.length-1;i>=0;i--){const c=cars[i];c.update(dt,vehicles);if(c.remove)cars.splice(i,1);}
    for(const b of buses)b.update(dt,vehicles);
    if(typeof unstickTraffic==='function')unstickTraffic(vehicles);
    accidentTimer-=dt;if(accidentTimer<=0){accidentTimer=rnd(90,180);if(accidents.length<3)spawnRandomAccident();}
    updateAccidents(dt);updateRallies(dt);updateTransport(rdt);updateSay(rdt);updateDrunk(rdt);updateSituations(rdt);updateRhythm(rdt);updateFolk(rdt);updateEcon(rdt);updateMetro(rdt);updatePopulation(dt);updateRentals(dt);updateCine(rdt);if(typeof updatePark==='function')updatePark(dt);if(typeof updateCityBits==='function')updateCityBits(dt);
    if(scene==='interior')updateInterior(dt);else{updatePlayer(dt);checkPlayerHit();}updateCompanion(dt);
    if(window.cityGuards){cityGuards.restrain();cityGuards.tick(dt);}
    cam.z=lerp(cam.z,cam.zt,Math.min(1,rdt*5));if(scene==='city'&&(cam.free&&(player.vehicle||player.bus||cine||player.state==='hurt')))followPlayer();if(scene==='city'&&!cam.free){cam.x=lerp(cam.x,player.x,Math.min(1,rdt*6));cam.y=lerp(cam.y,player.y,Math.min(1,rdt*6));}
    hudTimer-=rdt;if(hudTimer<=0){hudTimer=0.25;updateHud();}
    saveTimer-=rdt;if(saveTimer<=0){saveTimer=3;globalThis.residentLife?.tick();saveState();}
    tickPresence(rdt);
    if(hintTtl>0){hintTtl-=rdt;if(hintTtl<=0)$('#hint').hidden=true;}
    if(scene==='interior')renderInterior();else render();}
}
function updateHud(){$('#clock').textContent=fmtTime();$('#dayLbl').textContent='день '+(PROG.days.total||1);{const wl=$('#weatherLbl'),txt=weatherLabel();if(wl.textContent!==txt){wl.textContent=txt;wl.title=weather.real?'Настоящая погода в Казани · MET Norway (CC BY 4.0)':'';}window.cityPhone?.refreshTime?.(txt);}
  setBar('#bEnergy',player.energy);setBar('#bFood',player.food);setBar('#bMood',player.mood);{const dr=player.drunk||0;const on=dr>1;$('#lDrunk').hidden=!on;$('#bDrunk').hidden=!on;if(on){setBar('#bDrunk',dr);$('#lDrunk').textContent='🍺 '+(drunkLabel()||'хмель');}}if(typeof window.uiUpdateHud!=='function')$('#moneyLbl').textContent=fmtGame(player.money);{const r=player.rep||0;const nl=$('#nameLbl');const t=player.name+(r?` · ⭐ ${r>0?'+':''}${r}`:'');if(nl.textContent!==t){nl.textContent=t;nl.title='Репутация в городе: '+r;}}
  if(typeof window.uiUpdateHud==='function')window.uiUpdateHud();
  const v=player.vehicle;const vb=$('#vehBox');if(v){vb.hidden=false;const kmh=Math.round(Math.abs(v.speed)*3.6);const mins=Math.max(0,playMinutesNow()-v.startMin);$('#vehLbl').textContent=`${journeyIcon(v.kind)} ${v.spec.label} · ${kmh} км/ч${v.spec.perMin?' · '+Math.round(mins)+' мин · '+Math.round(v.spec.start+mins*v.spec.perMin)+' ₽':''}${v.onRoad===false&&!isLightVehicle(v.kind)?' · вне дороги':''}${v.auto?' · автопилот':''}`;}else vb.hidden=true;
  currentAction=player.busy?null:findAction();const ab=$('#actBtn');ab.hidden=!currentAction;if(currentAction&&ab.lastElementChild.textContent!==currentAction.label)ab.lastElementChild.textContent=currentAction.label;}
function setBar(sel,v){const b=$(sel),n=Math.round(clamp(v,0,100));b.querySelector('i').style.width=clamp(v,0,100)+'%';b.classList.toggle('low',v<22);b.setAttribute('aria-valuenow',String(n));b.title=b.getAttribute('aria-label')+': '+n+'%';const value=b.parentElement.querySelector('.need-value');if(value&&value.textContent!==n+'%')value.textContent=n+'%';}

// ---------- мультиплеер ----------
function syncPeers(list){peers=list;const seen=new Set();let facesChanged=false;
  for(const p of peers){seen.add(p.peer);let pr=peerRender.get(p.peer);if(!pr){facesChanged=true;pr={key:p.peer,x:p.presence.x,y:p.presence.y,tx:0,ty:0,name:'',img:null,imgSrc:null,hx:0,hy:1,b:0,c:'#4A90E2',veh:null};peerRender.set(p.peer,pr);}
    pr.mapPortrait=p.presence.mp===true;pr.tx=p.presence.x;pr.ty=p.presence.y;if(Math.abs(pr.x-pr.tx)+Math.abs(pr.y-pr.ty)>40){pr.x=pr.tx;pr.y=pr.ty;}pr.name=modName(p.presence.n);pr.rl=p.presence.rl==='barista'?'barista':null;pr.hx=+p.presence.hx||0;pr.hy=+p.presence.hy||0;pr.b=p.presence.b?1:0;pr.gd=(Net.mode==='ws'||Net.mode==='http')&&p.presence.gd===1?1:0;pr.c=/^#[0-9A-Fa-f]{6}$/.test(p.presence.c||'')?p.presence.c:'#4A90E2';{const w=p.presence.w&&typeof p.presence.w==='object'?p.presence.w:{};const wk=JSON.stringify(w);if(pr.wk!==wk){pr.wk=wk;pr.look=lookFromIds(w);}}{const cs=typeof citySpend==='object'&&citySpend.unpack?citySpend.unpack(p.presence.cs):{};const ck=JSON.stringify(cs);if(pr.csk!==ck){pr.csk=ck;pr.cs=cs;}}pr.fk=typeof cityFame==='object'&&cityFame.keep?cityFame.keep(p.presence.fk):'';pr.veh=p.presence.v?{kind:String(p.presence.v),color:/^#[0-9A-Fa-f]{6}$/.test(p.presence.vc||'')?p.presence.vc:'#2E9BD6'}:null;
    syncSharedPeer(pr,p.presence);onPeerSay(pr,p.presence.sy);
    const g=p.presence.g;if(g&&typeof g==='object'&&world.squares[g.s]&&RALLY_KIND[g.k]){const sq=world.squares[g.s];let r=rallyAt(sq);if(!r)r=startRally(sq,g.k,modClean(String(g.t||'').slice(0,60)),'peer');if(r&&r.by==='peer')r.seen=performance.now();}
    const a=validPeerPhoto(p.presence.a,2600),rev=p.presence.av||null;
    if(rev!==pr.photoRev){pr.photoRev=rev;facesChanged=true;}
    if(a!==pr.imgSrc){
      facesChanged=true;pr.imgSrc=a;pr.img=null;
      if(a){const im=new Image();im.onload=()=>{if(pr.imgSrc===a)pr.img=im;};im.src=a;}
    }}
  for(const k of peerRender.keys())if(!seen.has(k)){peerRender.delete(k);facesChanged=true;}
  if(facesChanged)playerPhotos.refresh();
}
function tickPeers(){for(const pr of peerRender.values()){pr.x=lerp(pr.x,pr.tx,0.25);pr.y=lerp(pr.y,pr.ty,0.25);tickSharedPeer(pr);}}
setInterval(tickPeers,33);
function initCaps(){netInit();}

// ---------- старт ----------
// скрипты, без которых город уже можно показать (350 жителей районов, ~100 КБ): качаем, когда игра на экране.
// Они в <template id="zkLater"> — сборка дописывает им ?v= как всем, а браузер их не запускает, пока мы не скажем
function loadLater(){const t=document.getElementById('zkLater');if(!t)return;for(const s of t.content.querySelectorAll('script[src]')){const e=document.createElement('script');e.src=s.getAttribute('src');e.async=false;document.body.append(e);}t.remove();}
async function boot(){
  // замер загрузки (от открытия страницы, мс) — уходит на сервер без имён, на mod.html видно, что тормозит: сеть, телефон или сервер
  const BT={scripts:Math.round(performance.now())};const bt=k=>{BT[k]=Math.round(performance.now());};
  if(document.readyState==='loading')await new Promise(r=>document.addEventListener('DOMContentLoaded',r,{once:true}));
  if(window.zkScriptFailed||gameStarted||boot.busy)return;
  boot.busy=true;
  const loading=$('#loading'),retry=$('#loadRetry'),progress=document.querySelector('#loading .pr');
  retry.hidden=true;retry.disabled=false;loading.classList.remove('load-error');progress.hidden=false;
  let initialized=false;
  try{
    const base=window.zkBase||cityBase();
    window.zkBase=null;
    let data=await base;
    if(!data){
      $('#loadMsg').textContent='Загружаем резервную карту…';
      data=await cityMap('kazan.json','Резервная карта','default');
    }
    $('#loadMsg').textContent='Строим улицы…';bt('base');
    await new Promise(r=>setTimeout(r,30));buildWorld(data);bt('build');
    if(data.meta.chunks){
      $('#loadMsg').textContent='Строим дома вокруг…';
      const pts=[startPoint()];
      try{
        const s=JSON.parse(localStorage.getItem('zk.state')||'null');
        if(savedPoint(s))pts.unshift([s.x,s.y]);
        if(savedPoint(s?.home))pts.push([s.home.x,s.home.y]);
      }catch(e){}
      // Не ждём все окрестности и далёкий дом последовательно. Активные запросы завершит CHUNKS.
      let timer;
      try{await Promise.race([loadChunksAround(pts,1200),new Promise(r=>{timer=setTimeout(r,6000);})]);}
      finally{clearTimeout(timer);}
      bt('chunks');initLandmarks(data);
    }
    $('#loadMsg').textContent='Выпускаем жителей и транспорт…';await new Promise(r=>setTimeout(r,30));
    initialized=true;
    spawnAll();const prof=loadProfile();if(prof)applyProfile(prof);loadState();
    const rl=$('#routesLbl');rl.innerHTML='';for(const r of world.routes){const c=document.createElement('span');c.className='chip '+r.type;c.textContent=(r.type==='tram'?'Т':r.type==='trolleybus'?'Тб':'А')+' '+r.ref;c.title=r.name;rl.append(c);}
    loadLater();
    setTimeout(()=>{if(!Net.acct)return;try{fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,body:JSON.stringify({a:'boot',ms:BT,tg:!!(typeof TG!=='undefined'&&TG.on),conn:navigator.connection&&navigator.connection.effectiveType||''})}).catch(()=>{});}catch(e){}},4000);
    if(prof){addEvent(`${player.name} снова в городе`);settleHome();if(!flags.howtoSeen)showWalkTip();}else showProfile();
    addEvent(world.meta.chunks?'Казань: '+Object.keys(world.meta.chunks).length+' кварталов по 2×2 км, '+world.crossings.length.toLocaleString('ru-RU')+' переходов. Дома вокруг подгружаются, пока вы идёте или едете':'Центр Казани: '+world.buildings.length.toLocaleString('ru-RU')+' зданий, '+world.roads.length.toLocaleString('ru-RU')+' улиц, '+world.crossings.length+' переходов');
    engineInit();initCaps();
    if(Net.syncReady)acctSave(); // Telegram мог подтвердить аккаунт до восстановления кошелька
    render();bt('shown');
    gameStarted=true;loading.hidden=true;requestAnimationFrame(frame);
  }catch(e){
    gameStarted=false;
    loading.hidden=false;loading.classList.add('load-error');progress.hidden=true;
    $('#loadMsg').textContent=initialized?'Не удалось открыть город. Перезапустите игру.':
      'Не удалось загрузить карту. Проверьте соединение и попробуйте снова.';
    retry.onclick=()=>{
      if(retry.disabled||boot.busy||gameStarted)return;
      retry.disabled=true;retry.hidden=true;
      $('#loadMsg').textContent='Загружаем карту заново…';
      // Ошибка сети — повторяем только загрузку. После создания жителей и таймеров нужен чистый мир.
      if(initialized){window.location.reload();return;}
      return boot();
    };
    retry.hidden=false;retry.focus({preventScroll:true});
    console.error('Загрузка города:',e);
  }finally{boot.busy=false;}
}
boot();
