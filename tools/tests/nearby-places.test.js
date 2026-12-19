const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const VenueRoom=require('../../site/js/venue-room.js');
const {nextOpening}=require('../../site/js/errand-run.js');
const code=fs.readFileSync(path.join(__dirname,'../../site/js/nearby-places.js'),'utf8');

class Element {
  constructor(){this.children=[];this.hidden=false;}
  append(...children){this.children.push(...children);}
  prepend(child){this.children.unshift(child);}
  replaceChildren(){this.children.length=0;}
  addEventListener(_name,fn){this.click=fn;}
  buttons(){return this.children.flatMap(e=>[...(e.click?[e]:[]),...e.buttons()]);}
}

function setup(){
  const ids=new Map(['nearbyPlacesModal','nearbyPlacesList','nearbyPlacesHint','nearbyPlacesTitle','nearbyPlacesClose','nearbyPlacesBtn'].map(id=>[id,new Element()]));
  ids.get('nearbyPlacesModal').hidden=true;
  const events=[];
  const places=[];
  const building={cx:9,cy:0,n:'Галерея',i:4,t:'retail',bb:[4,-4,14,4],p:[4,-4,14,-4,14,4,4,4]};
  const dist=(x,y,a,b)=>Math.hypot(x-a,y-b);
  const player={x:0,y:0,state:'ok',busy:false};
  const c={
    world:{pedAdj:{},bgrid:{query(){}}},VenueRoom,player,scene:'city',cam:{z:3},SIT:{},
    ENTERABLE:/^(cafe|shop)$/,KIND_RU:{cafe:'кафе',shop:'магазин'},POI_RU:{},
    document:{getElementById:id=>ids.get(id),createElement:()=>new Element()},
    dist,poiDist:(p,x,y)=>dist(p.x,p.y,x,y),clamp:(n,a,b)=>Math.min(b,Math.max(a,n)),
    inBuilding:(x,y)=>x>=4&&x<=14&&Math.abs(y)<4?building:null,
    polyEdgeDist:()=>4,poiBuilding:p=>p.x>=4&&p.x<=14?building:null,
    poiAction:p=>({label:p.closed?'Закрыто':'Зайти в '+p.n,run:()=>events.push(p.closed?'closed':p.n)}),
    poiOpen:p=>!p.closed,closedAction:()=>null,nearby:null,kindFromBuilding:()=> 'shop',
    venueDoor:(_label,src)=>({label:'Зайти внутрь',run:()=>events.push(src.name)}),
    poisAround:(x,y,r)=>places.filter(p=>dist(p.x,p.y,x,y)<r),
    clearLine:()=>true,openRouteModal:d=>events.push(d),
    norm:s=>s.toLowerCase(),opensText:()=> 'откроется в 8:00',hideLook(){},setHint:t=>events.push(t),
    eveningsToday:()=>[]
  };
  c.window=c;
  vm.runInNewContext(code,c);
  return {c,places,events,buttons:()=>ids.get('nearbyPlacesList').buttons(),modal:ids.get('nearbyPlacesModal')};
}

test('a map tap chooses one of the co-located venues and rechecks its door on click',()=>{
  const {c,places,events,buttons,modal}=setup();
  const cafe={x:8,y:0,t:'cafe',n:'Чайная'};
  places.push(cafe,{x:8.5,y:0,t:'shop',n:'Книжная'});
  assert.equal(c.cityNearbyPlaces.mapTap(8,0),true);
  assert.equal(modal.hidden,false);
  assert.equal(c.player.busy,true);
  assert.deepEqual(buttons().map(b=>b.textContent),['Зайти в Чайная','Зайти в Книжная']);
  cafe.closed=true;
  buttons()[0].click();
  assert.deepEqual(events,['closed']);
  assert.equal(c.player.busy,false);
  assert.equal(modal.hidden,true);
});

test('farther venue uses the existing route picker and a nearby public building can open directly',()=>{
  const {c,places,events,buttons}=setup();
  places.push({x:8,y:1,t:'cafe',n:'Чайная'});
  c.player.x=-35;
  assert.equal(c.cityNearbyPlaces.mapTap(8,1),true);
  assert.equal(buttons()[0].textContent,'Маршрут ко входу');
  buttons()[0].click();
  assert.equal(events[0].x,2);
  assert.equal(events[0].door,true);
  assert.equal(c.player.x,-35);
  c.player.x=0;places.length=0;
  c.cityNearbyPlaces.mapTap(9,0);
  buttons()[0].click();
  assert.equal(events[1],'Галерея');
  c.player.vehicle={};
  assert.equal(c.cityNearbyPlaces.mapTap(9,0),false);
});

test('venue cards open meetings for the selected place and restore the HUD state',()=>{
  const {c,places,events,buttons,modal}=setup();
  const cafe={x:8,y:0,t:'cafe',n:'Чайная'};
  places.push(cafe);
  c.socialEvenings={canMeetAt:p=>p.t==='cafe',openVenue:p=>events.push(p)};
  assert.equal(c.cityNearbyPlaces.mapTap(8,0),true);
  buttons().find(b=>b.textContent==='Встречи здесь').click();
  assert.equal(events[0],cafe);
  assert.equal(modal.hidden,true);
  assert.equal(c.player.busy,false);
});

test('a table invitation resolves a building-only venue and routes to unloaded districts',()=>{
  const {c,events}=setup();
  const building=c.inBuilding(9,0);
  building.t='restaurant';
  c.kindFromBuilding=()=> 'cafe';
  c.world.bgrid.query=(_x,_y,_a,_b,accept)=>accept(building);
  const local={kind:'cafe',name:'Галерея',x:9,y:0};
  c.cityNearbyPlaces.visitRoom({...local,room:VenueRoom.key(local.kind,local,local.name)});
  assert.equal(events[0],local.name);

  c.world.bgrid.query=()=>{};
  const remote={kind:'cafe',name:'Дальнее кафе',x:4000,y:5000};
  const room=VenueRoom.key(remote.kind,remote,remote.name);
  c.cityNearbyPlaces.visitRoom({...remote,room});
  assert.equal(events[1].x,remote.x);
  assert.equal(events[1].n,remote.name);
  assert.equal(events[1].door,undefined);
  c.cityNearbyPlaces.visitRoom({...remote,name:'Другое кафе',room});
  assert.equal(events[2],'Заведение из приглашения не найдено.');
});

test('the errand board distinguishes later today, tomorrow and exhausted daily quota',()=>{
  const jobs=[{id:'early',hours:[9,17]},{id:'late',hours:[17,22]}];
  assert.deepEqual(nextOpening(jobs,12,j=>j.id==='early',false),{hour:17,tomorrow:false});
  assert.deepEqual(nextOpening(jobs,22.3,()=>false,false),{hour:9,tomorrow:true});
  assert.deepEqual(nextOpening(jobs,12,()=>false,true),{hour:9,tomorrow:true});
  assert.equal(nextOpening([],12,()=>false,false),null);
});

test('overnight errands stay open after midnight and point to the evening start',()=>{
  const jobs=[{id:'night',hours:[22,2]},{id:'dawn',hours:[2,5]}];
  const hourIn=(h,hr)=>hr[0]<hr[1]?h>=hr[0]&&h<hr[1]:h>=hr[0]||h<hr[1];
  assert.equal(hourIn(23,[22,2]),true);
  assert.equal(hourIn(1.5,[22,2]),true);
  assert.equal(hourIn(3,[22,2]),false);
  assert.deepEqual(nextOpening(jobs,21,()=>false,false),{hour:22,tomorrow:false});
});

test('a closed nearby venue stays a card with a route, not a raw closed-door label',()=>{
  const {c,places,buttons}=setup();
  places.push({x:8,y:0,t:'cafe',n:'Полкан',closed:true});
  c.poiAction=p=>({label:p.closed?`${p.n} закрыто · откроется в 9:15`:'Зайти в '+p.n,run(){}});
  c.closedAction=p=>p.closed?{label:`${p.n} закрыто · откроется в 9:15`,run(){}}:null;
  assert.equal(c.cityNearbyPlaces.mapTap(8,0),true);
  const labels=buttons().map(b=>b.textContent);
  assert.equal(labels.some(t=>/закрыто ·/.test(t)),false);
  assert.ok(labels.includes('Маршрут ко входу')||labels.includes('Как добраться'));
});

test('a venue selected across town keeps its identity until the player reaches the door',()=>{
  const {c,places,buttons,events,modal}=setup();
  const cafe={n:'Чайная',t:'cafe',x:8,y:0};
  places.push(cafe);c.player.x=-500;
  let closedSearch=false;
  assert.equal(c.cityNearbyPlaces.showDestination(cafe,()=>{closedSearch=true;}),true);
  assert.equal(closedSearch,true);
  buttons().find(b=>b.textContent==='Как добраться').click();
  const route=events[0];
  assert.equal(route.venue.n,cafe.n);assert.equal(c.player.x,-500);assert.equal(modal.hidden,true);
  assert.equal(c.cityNearbyPlaces.arrived(route),false);
  c.player.x=0;assert.equal(c.cityNearbyPlaces.arrived(route),true);
  assert.equal(events.length,1); // Вход — только вторым, явным нажатием.
  c.player.vehicle={};buttons().find(b=>b.textContent.includes('Зайти')).click();
  assert.equal(events[1],'Подойдите ближе ко входу');
  c.player.vehicle=null;assert.equal(c.cityNearbyPlaces.arrived(route),true);
  buttons().find(b=>b.textContent.includes('Зайти')).click();assert.equal(events[2],cafe.n);
});
test('a ride ending near a venue continues to its door instead of stopping 28 metres away',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../../site/js/journey.js'),'utf8'),calls=[];
  const c={player:{x:0,y:0},dist:(x,y,a,b)=>Math.hypot(x-a,y-b),window:{cityNearbyPlaces:{arrived:()=>false}},
    startWalkNav:d=>calls.push(d)};
  vm.runInNewContext(source.slice(source.indexOf('function journeyDest'),source.indexOf('function journeyAvailable')),c);
  vm.runInNewContext(source.slice(source.indexOf('function journeyFinishFoot'),source.indexOf('function journeyTick')),c);
  const target={x:22,y:0,n:'Бар',door:true,venue:{x:24,y:2,n:'Бар',t:'bar',building:{}}};
  const saved=JSON.parse(JSON.stringify(c.journeyDest(target)));
  assert.deepEqual(saved,{...target,venue:{x:24,y:2,n:'Бар',t:'bar'}});
  c.journeyFinishFoot(saved);assert.deepEqual(calls,[saved]);
  c.window.cityNearbyPlaces.arrived=()=>true;c.journeyFinishFoot(saved);assert.equal(calls.length,1);
});
