'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const VenueRoom=require('../../site/js/venue-room');
const read=name=>fs.readFileSync(path.join(__dirname,'../../site/js',name+'.js'),'utf8');
const src=read('resident-meet');

function setup(){
  const f={id:'caliya',name:'Алия',p:{name:'Алия',folk:'caliya',memory:[]},places:{}};
  const cafe={t:'cafe',n:'Сказка',x:37.748,y:-12.415,i:1};
  const logs=[],visits=[],trips=[];
  const table=(x,y)=>({spot:'table',x,y,w:1.2,h:1.2,taken:false});
  const c=vm.createContext({
    VenueRoom,Net:{rooms:new Map()},scene:'city',world:{pois:[cafe]},clock:{day:10,minutes:745},
    FOLK:{ready:true,list:[f],save:{}},player:{name:'Лейла',state:'ok',x:0,y:0,money:1250},
    interior:null,chatNpc:null,companion:null,walkers:[],myPid:()=>1,
    cityHour:()=>12.4,poiOpen:p=>!p.closed,openAt:p=>!p.closing,opensText:()=> 'откроется в 9:00',
    cityNearbyPlaces:{visitRoom:v=>visits.push(v)},openRouteModal:v=>trips.push(v),
    setHint:text=>logs.push(text),openChat:n=>{c.chatNpc=n;c.player.busy=true;},
    folkPersona:src=>({name:src.name,folk:src.id,memory:[]}),
    cityFolkColor:[{id:'ctimur',name:'Тимур',district:'vahitovsky'}]
  });
  c.window=c;
  const folk=read('folk');
  vm.runInContext(folk.slice(folk.indexOf('function folkId('),folk.indexOf('function folkClearJoin(')),c);
  vm.runInContext(src,c);
  const api=c.residentMeet,venue=api.pick(f.id),plan={id:f.id,venue};
  const social=Object.assign(table(2,7),{socialSeat:true}),t=table(6,7),spare=table(10,4);
  const it={kind:'cafe',name:cafe.n,room:venue.room,door:{x:7,y:11},ret:{x:32,y:-10},furn:[social,t,spare],npcs:[]};
  const enter=()=>{
    c.scene='interior';c.interior=it;
    Object.assign(c.player,{inside:true,ix:7,iy:10,busy:false});
    return api.enter(it,{},plan);
  };
  return {c,f,cafe,it,plan,venue,api,logs,visits,trips,enter,t,social,spare};
}

test('meeting chooses an open cafe with time for the trip, avoiding full rooms, work and other venues',()=>{
  const {c,f,api,cafe,venue}=setup();
  const poi=(x,n,more)=>({x,y:1,n,t:'cafe',...more});
  const work=poi(1,'Работа'),full=poi(2,'Аншлаг'),closing=poi(3,'Закрываемся',{closing:true});
  f.places.work={...work,inside:true};
  c.Net.rooms.set(VenueRoom.key(full.t,full,full.n),40);
  c.world.pois=[work,full,closing,poi(4,'Где-то',{t:'bar'}),poi(5,'Сон',{closed:true}),cafe];
  assert.equal(api.pick(f.id).room,venue.room);
  c.world.pois.splice(2,1);cafe.closed=true;
  assert.equal(api.pick(f.id),null);
  assert.equal(api.available(venue),false);assert.equal(api.route(venue),false);
  cafe.closed=false;c.Net.rooms.set(venue.room,40);assert.equal(api.route(venue),false);
});

test('rounded coordinates survive reload, unloaded districts retain the exact POI in the transport plan',()=>{
  const {c,api,venue,visits,trips,it}=setup();
  const saved={...venue,x:Math.round(venue.x),y:Math.round(venue.y)};
  assert.equal(api.route(saved),true);assert.equal(visits.length,1);
  assert.equal(visits[0].room,venue.room);assert.equal(api.isHere(it,saved),true);
  c.world.pois=[];
  assert.equal(api.route(saved),true);assert.equal(trips.length,1);
  const target=trips[0].venue;
  assert.equal(VenueRoom.key(target.t,target,target.n),venue.room);
  assert.equal(api.route({...saved,name:'Другой филиал'}),false);
  assert.equal(api.route({...saved,x:9999}),false);
  c.player.vehicle={kind:'taxi'};
  assert.equal(api.route(saved),false);
  assert.equal(trips.length,1);assert.equal(c.player.money,1250);
});

test('entry leaves player at the door and does not displace other customers, companions or social tables',()=>{
  const {c,api,enter,it,plan,f,t,spare,social}=setup();
  const rush={seated:true,extra:true,x:t.x-1.05,y:t.y,p:{}};it.npcs.push(rush);
  const a=enter();
  assert.equal(a.ok,true);assert.equal(a.table,spare);assert.equal(a.table.comp,a.host);
  assert.equal(a.host.p,f.p);assert.equal(a.host.tableF,spare);
  assert.equal(c.player.ix,7);assert.equal(c.player.iy,10);
  assert.equal(api.enter(it,{},plan).host,a.host);assert.equal(api.action(it),null);
  assert.equal(api.seat(it),false);assert.equal(c.chatNpc,null);
  assert.equal(it.npcs.length,2);assert.equal(social.taken,false);
  assert.equal(api.leave(it),true);assert.equal(api.leave(it),false);
  assert.equal(spare.comp,null);assert.equal(spare.taken,false);
  assert.equal(it.npcs.length,1);assert.equal(it.npcs[0],rush);
  assert.equal(f.residentMeeting,undefined);assert.equal(f.away,true);
  assert.equal(f.returnPos.x,it.ret.x);assert.equal(c.player.money,1250);
  spare.comp={p:{name:'Спутник'}};assert.equal(enter().reason,'full');
  assert.equal(spare.comp.p.name,'Спутник');
});

test('a taxi driver, a busy walker or a staff member is never duplicated at the table',()=>{
  const {c,api,enter,it,f,t}=setup();
  f.driving={};assert.equal(enter().reason,'busy');delete f.driving;
  f.w={state:'hurt'};c.walkers.push(f.w);
  assert.equal(enter().reason,'busy');assert.equal(c.walkers.length,1);
  f.w.state='walk';it.npcs.push({folk:f.id,p:f.p,role:'staff'});
  assert.equal(enter().reason,'busy');assert.equal(it.npcs.length,1);
  it.npcs[0]={folk:f.id,p:f.p,role:'resident',folkGuest:true,seated:true,x:t.x-1.05,y:t.y};
  t.taken=true;
  const a=enter();assert.equal(a.ok,true);
  assert.equal(it.npcs.length,1);assert.equal(it.npcs[0],a.host);
  assert.equal(c.walkers.length,0);assert.equal(f.w,null);
  api.leave(it);assert.equal(it.npcs.length,0);
});

test('manual seat rechecks proximity and stale actions, and never charges for the meeting',()=>{
  const {c,api,enter,it,f,t}=setup();const a=enter();
  Object.assign(c.player,{ix:t.x-1.7,iy:t.y,iwp:[8,2]});
  const action=api.action(it);assert.match(action.label,/Сесть рядом/);assert.equal(action.at,a.host);
  c.player.ix+=7;assert.equal(action.run(),false);assert.equal(c.chatNpc,null);
  c.player.ix=t.x-1.7;c.socialEvenings={seated:()=>true};
  assert.equal(api.action(it),null);c.socialEvenings=null;
  assert.equal(action.run(),true);assert.equal(c.chatNpc,a.host);
  assert.equal(c.player.ix,t.x-1.05);assert.equal(c.player.iwp,null);
  assert.equal(c.player.money,1250);assert.equal(a.host.x,t.x+1.05);
  c.player.busy=false;c.chatNpc=null;
  assert.equal(api.seat(it,'not-there'),false);
  assert.equal(api.seat(it,f.id),true);api.leave(it);
  c.player.busy=false;c.chatNpc=null;assert.equal(action.run(),false);
});

test('the invited friend uses the same table and retains the history of a distant district after leaving',()=>{
  const {c,f,enter,api,it,t}=setup();
  const mem={role:'assistant',content:'Помню твой рисунок.'};
  c.FOLK.save.ctimur={met:2,last:3,mem:[mem]};
  const a=enter();assert.equal(api.addFriend(it,f.id),null);assert.equal(api.addFriend(it,'unknown'),null);
  assert.equal(api.addFriend(it,'ctimur'),null);
  c.player.ix=t.x-1.05;c.player.iy=t.y;
  const friend=api.addFriend(it,'ctimur');
  assert.equal(friend.tableF,a.table);assert.equal(friend.p.memory[0],mem);
  assert.equal(friend.residentMeet,'friend');assert.equal(friend.y,t.y-1.05);
  assert.equal(api.addFriend(it,'ctimur'),friend);assert.equal(it.npcs.length,2);
  assert.equal(c.FOLK.list.length,2);
  assert.equal(api.seat(it,friend.folk),true);assert.equal(c.chatNpc,friend);
  friend.p.memory.push({role:'user',content:'Увидимся.'});
  api.leave(it);
  assert.equal(c.FOLK.list.length,1);assert.equal(c.FOLK.save.ctimur.mem.length,2);
  assert.equal(c.FOLK.save.ctimur.met,2);assert.equal(it.npcs.length,0);
});

test('a duplicate cafe name in a different room cannot complete an invitation',()=>{
  const {c,api,enter,it,plan,t}=setup();
  it.room=VenueRoom.key('cafe',{x:58,y:12},plan.venue.name);
  assert.equal(enter().reason,'room');assert.equal(t.taken,false);
  assert.equal(api.addFriend(it,'ctimur'),null);
  assert.equal(c.player.money,1250);
});

test('rush-hour reservation happens before the first frame and preserves familiar and active guests',()=>{
  const {c,f,api,plan,it,t,spare}=setup();
  const customer=(table,memory)=>({role:'resident',p:{memory},x:table.x-1.05,y:table.y,seated:true});
  const old=customer(t,[{role:'user',content:'Помнишь меня?'}]),extra=customer(spare,[]);
  it.patrons=[old];it.extras=[extra];it.npcs=[old,extra];t.taken=true;
  c.scene='interior';c.interior=it;
  assert.equal(api.enter(it,null,plan).reason,'full');
  assert.equal(it.npcs.length,2);
  const a=api.enter(it,plan.venue,plan);
  assert.equal(a.table,spare);assert.equal(it.npcs.includes(old),true);
  assert.equal(it.npcs.includes(extra),false);assert.equal(it.extras.includes(extra),true);
  assert.equal(c.folkPersonBusy(f),true);
  assert.equal(api.leave(it),true);assert.equal(c.folkPersonBusy(f),false);
});

test('the ordinary cafe menu keeps the friend seated and charges for one dish only by default',()=>{
  const {c,it,enter,api,t}=setup();
  const controls={},a=enter();
  Object.assign(c.player,{food:40,mood:60,energy:40,ix:t.x-1.05,iy:t.y});
  const friend=api.addFriend(it,'ctimur');
  Object.assign(c,{$:id=>controls[id]||(controls[id]={}),pick:list=>list[0],clamp:(n,a,b)=>Math.max(a,Math.min(n,b)),
    spendTime(){},nearLine(){},addEvent(){},renderOrder(){}});
  const script=read('interior');
  const code=(from,to)=>script.slice(script.indexOf(from),script.indexOf(to,script.indexOf(from)+1));
  vm.runInContext(code('let orderCtx=null;','function renderOrder()')+code('function closeOrder()',"$('#orderTreat').addEventListener"),c);
  c.openOrder(t,it);
  assert.equal(controls['#orderTreat'].checked,false);
  assert.equal(c.player.money,1250);
  c.placeOrder({n:'Чай',p:90,food:1,mood:2,en:1,min:5},controls['#orderTreat'].checked);
  assert.equal(c.player.money,1160);assert.equal(t.ordered,'Чай');
  assert.equal(a.host.x,t.x+1.05);assert.equal(c.player.ix,t.x-1.05);
  assert.equal(friend.tableF.ordered,'Чай');assert.equal(friend.y,t.y-1.05);
  api.leave(it);assert.equal(t.ordered,null);
});
