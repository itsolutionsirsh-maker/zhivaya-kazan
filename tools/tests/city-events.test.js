'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.resolve(__dirname,'../../site/js',file+'.js'),'utf8');
function part(file,from,to){
  const src=read(file),a=src.indexOf(from),b=src.indexOf(to,a+1);
  assert.ok(a>=0&&b>a, file+' · '+from);return src.slice(a,b);
}

function game(){
  const nodes={},timers=[],hints=[];
  const node=()=>({hidden:true,children:[],style:{},listeners:{},classList:new Set(),
    addEventListener(k,f){this.listeners[k]=f;},after(){},append(...a){this.children.push(...a);},focus(){}});
  const $=id=>nodes[id]??=node();
  const c=vm.createContext({$,document:{createElement:node,createTextNode:t=>t,getElementById:$},
    window:{addEventListener(){}},setTimeout:f=>timers.push(f),performance:{now:()=>c.now},now:0,
    scene:'city',player:{x:0,y:0,state:'ok'},chatNpc:null,walkers:[],world:{},acct:null,fmtMoney:String,
    dist:(x,y,a,b)=>Math.hypot(x-a,y-b),setHint:t=>hints.push(t),appendMsg(){},cancelChatReply(){},
    rnd:a=>a,nearestNode:()=>0,sidewalkPos:()=>[1,0],inBuilding:()=>false,Walker:class{p={};},
    PROG:{firstNeighbor:{stage:'invite',home:{x:1,y:0}}},cityObjectives:{register(){},refresh(){}}});
  const run=code=>vm.runInContext(code,c);
  run(part('situations','const SIT=','// ---------- рисование'));
  run(part('main','let pressedPerson=',"$('#chatCancelReply').addEventListener"));
  run(part('main','function openChat(w)','function cancelChatReply('));
  run(part('bars','function barAsk(','function barEnter('));
  run(part('chains','function chainAsk(','function chainPaint('));
  run(read('first-neighbor'));
  return {c,$,run,hints,flush(){while(timers.length)timers.shift()();}};
}

test('Amina story replaces an outstanding bar/shop entry question without approving entry',()=>{
  const {c,$,run,flush}=game();
  run('SIT.watchers[0](1)');
  c.barAsk({name:'Бар'},assert.fail);c.chainAsk({name:'Магазин'},assert.fail);
  assert.match($('#scTitle').textContent,/Бар.*18\+/);
  const a=c.sitAction();assert.match(a.label,/Аминой/);
  const button=$('#actBtn').listeners;c.currentAction=a;button.pointerdown({isPrimary:true});
  c.currentAction={tk:'poi',at:{},run:assert.fail};button.click({detail:1});flush();
  assert.match($('#scTitle').textContent,/^Амина/);
  assert.match($('#scText').textContent,/я Амина/);
  run('closeSitCardObj(SIT.card)');flush();
  assert.equal(run('SIT.card'),null);assert.equal(run('SIT.queue.length'),0);
});

test('a deliberate entry still requires the age choice and unrelated cards keep their order',()=>{
  const {c,$,run,flush}=game();c.addEvent=()=>{};let entered=0;
  c.chainAsk({name:'Магазин'},()=>entered++);
  assert.match($('#scTitle').textContent,/Магазин.*18\+/);
  run('pickChoice(SIT.card,SIT.card.choices[1])');assert.equal(entered,0);
  c.barRemember=()=>{};c.barAsk({name:'Бар'},()=>entered++);
  c.sitCard({title:'Соседи'});c.sitCard({title:'Двор'});
  run('pickChoice(SIT.card,SIT.card.choices[0])');flush();
  assert.equal(entered,1);assert.equal($('#scTitle').textContent,'Соседи');
  run('closeSitCardObj(SIT.card)');flush();assert.equal($('#scTitle').textContent,'Двор');
});

test('tapping a passerby cannot enter a venue if the nearest action changes before click',()=>{
  const {c,$,run,flush,hints}=game();
  const w={x:2,y:0,p:{name:'Амина',age:26,memory:[]}};c.walkers.push(w);
  const button=$('#actBtn').listeners;
  const press=()=>{c.currentAction={tk:'person',at:w,run:()=>c.openChat(w)};button.pointerdown({isPrimary:true});
    c.currentAction={tk:'poi',at:{},run:assert.fail};button.click({detail:1});};
  c.sitCard({title:'Событие'});c.chainAsk({name:'Магазин'},assert.fail);
  run('closeSitCardObj(SIT.card)');press();flush();
  assert.equal($('#chatModal').hidden,false);assert.equal($('#npcName').textContent,'Амина, 26');
  assert.equal($('#scTitle').textContent,'');assert.equal(run('SIT.card'),null);
  c.player.busy=false;w.x=40;press();assert.equal(hints.length,1);
});

test('road notices stay in the journal and cannot push a story out of the HUD',()=>{
  const {c,$,run}=game();c.fmtTime=()=>'';$('#logModal').hidden=false;
  run(part('main','const feedEl=',"setInterval(()=>{if(feedEl.childElementCount)"));
  c.syncFeedRows=(node,rows)=>{node.rows=[...rows];};
  c.addEvent('Камера переехала','traffic');
  assert.equal($('#logBtn').classList.has('ping'),false);assert.equal($('#feed').hidden,true);
  c.addEvent('Амина','say');c.addEvent('Срочно','alert');c.addEvent('ДПС','traffic');
  assert.deepEqual($('#feed').rows.map(e=>e.text),['Срочно','Амина']);
  assert.equal($('#logList').rows.length,4);assert.ok($('#logBtn').classList.has('ping'));
});

test('nearby patrol updates share a 90-second limit, missing street names never reach the player',()=>{
  const {c,run,hints,$}=game();const events=[];
  c.addEvent=(...e)=>events.push(e);c.nearestRoadName=()=>'улица Баумана';
  run(part('sit-transport','function trafficRoadName(','let speedCams='));
  run(read('patrols').replace('  mount();','  window.testPatrol={note,fineCam,curbAt,park};mount();'));
  const {note,fineCam,curbAt,park}=c.window.testPatrol;
  c.nearestRoadSeg=()=>({px:0,py:0,seg:{ax:0,ay:0,bx:1,by:0,L:1,r:{n:''}}});
  const unit={};park(unit,curbAt(0,0));assert.equal(unit.road,'ориентир — улица Баумана');
  c.nearestRoadName=()=>'';assert.equal(c.trafficRoadName('улица',0,0),'');
  const u={x:20,y:0,kind:'cam',lim:60,fined:-100,road:''};
  c.now=90001;note(u);assert.equal(events.length,0);
  u.road=c.trafficRoadName('  улица Баумана  ',0,0);note({...u,x:400});note(u);
  assert.deepEqual(events,[['Камера переехала · улица Баумана · 60 км/ч','traffic']]);
  for(const kind of ['rg','pps','gai']){
    c.now+=89999;note({...u,kind});const n=events.length;c.now++;note({...u,kind});
    assert.equal(events.length,n+1);
  }
  assert.equal(events.length,4);
  c.player.vehicle={kind:'own',speed:25};fineCam(u);fineCam(u);
  assert.deepEqual(hints,['Камера · лимит 60 км/ч']);
  u.x=10;u.kind='gai';u.road='';fineCam(u);run("const post=sitActive('gaipost');post.def.update(post,2)");
  assert.match($('#scText').textContent,/90 км\/ч/);assert.doesNotMatch($('#scText').textContent,/на улица|undefined/);
});
