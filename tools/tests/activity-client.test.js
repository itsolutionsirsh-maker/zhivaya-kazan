'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const vm=require('node:vm');
const VenueRoom=require('../../site/js/venue-room');
const read=name=>fs.readFileSync(path.join(__dirname,'../../site/js',name+'.js'),'utf8');
const src=read('activity-client'), net=read('net');
function app({search='',store=new Map(),webdriver=false,tg,denied=false}={}){
  const opened=new Set(), handlers={}, sent=[];
  function listen(k,f){(handlers[k]??=[]).push(f);}
  let t=1000;
  const c={
    URLSearchParams,crypto:require('node:crypto').webcrypto,addEventListener:listen,
    location:{protocol:'https:',host:'game.example',search},navigator:{webdriver},zkTg:tg,
    performance:{now:()=>t},scene:'city',interior:null,gameStarted:true,player:{name:'Тест'},
    VenueRoom,sitActive:()=>null,
    localStorage:{getItem(k){if(denied)throw Error('storage');return store.get(k);},
      setItem(k,v){if(denied)throw Error('storage');store.set(k,v);},removeItem:k=>store.delete(k)},
    document:{hidden:false,referrer:'https://private.example/?personal=meta',addEventListener:listen,
      getElementById:id=>opened.has(id)?{hidden:false}:null,querySelector:()=>null},
    Net:{},syncPeers(){},setNetStatus(){},myCid:'0123456789abcdef',acct:{token:'test-token'},
    buildPresence:()=>({x:1,y:2,b:0,n:c.player.name}),wsPhotoRev:null,
    WebSocket:class{readyState=1;send(data){sent.push(JSON.parse(data));}}
  };
  c.window=c;
  vm.createContext(c);
  function run(code){return vm.runInContext(code,c);}
  run(src);
  const emit=(type,e={isTrusted:true})=>{for(const f of handlers[type]||[])f(e);};
  return {c,opened,emit,advance:dt=>{t+=dt;},run,sent,
    snapshot:()=>JSON.parse(JSON.stringify(c.cityActivity.take(true))),
    connect(){
      run(net.slice(0,net.indexOf('// ===== Сеть:')));
      run(net.slice(net.indexOf('let wsSock='),net.indexOf('function venueFull(')));
      run('wsConnect(); wsSock.onopen();');
    }};
}
test('activity opens only after trusted input and stops in background or on timeout',()=>{
  const {c,emit,advance,snapshot}=app();
  assert.match(snapshot().sid,/^[a-f0-9]{16}$/);
  assert.equal(snapshot().active,false);
  emit('click',{isTrusted:false});assert.equal(snapshot().active,false);
  c.gameStarted=false;emit('touchstart');assert.equal(snapshot().active,false);
  c.gameStarted=true;assert.equal(snapshot().active,true);
  advance(60000);assert.equal(snapshot().active,false);
  emit('keydown');assert.equal(snapshot().active,true);
  c.document.hidden=true;emit('visibilitychange');emit('click');
  assert.equal(snapshot().active,false);
  c.document.hidden=false;emit('visibilitychange');assert.equal(snapshot().active,false);
  emit('pointerdown');assert.equal(snapshot().active,true);
  assert.notEqual(snapshot().sid,app().snapshot().sid);
});
test('QA persists only with explicit toggle and page still works without storage',()=>{
  const store=new Map();
  assert.equal(app({store,search:'?qa=1'}).snapshot().test,true);
  assert.equal(app({store}).snapshot().test,true);
  assert.equal(app({store,search:'?qa=0'}).snapshot().test,false);
  assert.equal(app({store}).snapshot().test,false);
  assert.equal(app({denied:true,search:'?qa=1'}).snapshot().test,true);
  assert.equal(app({webdriver:true,search:'?qa=0'}).snapshot().test,true);
  for(const search of ['?from=qa_launch','?utm_campaign=autotest','?test=1','?staff=1','?from=vk-test-ad']){
    assert.equal(app({store,search}).snapshot().test,true);
  }
  assert.equal(app({store,search:'?from=devon'}).snapshot().test,false);
  assert.equal(app({tg:{on:true,startParam:'qa_mobile'}}).snapshot().test,true);
});
test('only public tags reach activity, no referral IDs, personal URL fields or private links',()=>{
  const from=search=>app({search}).snapshot().src;
  assert.equal(from('?from=VK_pro_1501&utm_source=ignored'),'web:vk_pro_1501');
  assert.equal(from('?utm_source=vk&utm_campaign=kzn_jan-01'),'web:vk:kzn_jan-01');
  assert.equal(from('?from=cat@private.example&utm_term=Alice'),'web');
  assert.equal(from('?from=A123456789'),'web');
  assert.equal(from('?from=foo&ref=r_1234567890'),'web:foo');
  assert.equal(from('?ref=r_1234567890'),'ref');
  assert.equal(from('?table=0123456789abcdef'),'web:evening');
  const tg=startParam=>app({tg:{on:true,startParam}}).snapshot().src;
  assert.equal(tg('ref_1234567890'),'ref');
  assert.equal(tg('st_0123456789abcdef'),'tg:evening');
  assert.equal(tg('kzn_winter'),'tg:kzn_winter');
  assert.equal(tg('url?secret=1'),'tg');
  assert.equal(tg(''), 'tg');
});
test('fixed exit stage and story codes, no card texts or names of private rooms',()=>{
  const {opened,c,snapshot}=app();
  for(const [id,stage,story=''] of [
    ['profileModal','welcome'],['loginModal','account'],['shopModal','payment'],['routeModal','route'],
    ['yardModal','story','foreignyard'],['cafeStoryModal','story','cafe'],['eveningMatchModal','story','eveningmatch'],
    ['entranceStoryModal','story','entrance'],['chatPanel','chat'],['chatModal','npc']
  ]){
    opened.clear();opened.add(id);
    assert.equal(snapshot().stage,stage);assert.equal(snapshot().story,story);
  }
  c.chatNpc={residentMeet:true};assert.equal(snapshot().story,'resident');
  opened.clear();opened.add('cafeStoryModal');
  c.cityCafeStories={venueStory:()=> 'wedding'};assert.equal(snapshot().story,'wedding');
  c.cityCafeStories.venueStory=()=> 'unlisted';assert.equal(snapshot().story,'cafe');
  opened.clear();c.SIT={card:{s:{def:{id:'firstNeighbor'}},text:'секрет'}};
  assert.equal(snapshot().story,'neighbor');
  c.SIT.card={starter:'bauman'};assert.equal(snapshot().story,'bauman');
  c.SIT.card=null;c.sitActive=()=>({id:'строка из диалога',phase:'inside'});
  assert.equal(snapshot().story,'');
  c.sitActive=()=>({id:'plates',phase:'inside'});assert.equal(snapshot().story,'plates');
  c.sitActive=()=>null;
  c.scene='interior';
  function enter(kind,name){c.interior={kind,name,room:VenueRoom.key(kind,{x:10,y:20},name)};}
  enter('home','Дом игрока');assert.equal(snapshot().venue,null);
  enter('bar','Тестовый бар');assert.deepEqual(snapshot().venue,{kind:'bar',name:'Тестовый бар'});
  assert.equal(snapshot().stage,'venue');
  enter('office','person@email.test');assert.equal(snapshot().venue,null);
  c.scene='city';c.player.bus={};assert.equal(snapshot().stage,'transport');
  assert.doesNotMatch(JSON.stringify(snapshot()),/Дом|строка|секрет|email|Тест|token|referrer/);
});
test('WS hello, changes and stationary heartbeat include private activity separately from game presence',()=>{
  const {c,opened,connect,run,emit,sent,advance}=app({search:'?from=vk_one'});
  emit('pointerdown');opened.add('profileModal');
  c.cityActivity.step('start');c.cityActivity.step('start');c.cityActivity.step('untrusted');
  connect();
  const hello=sent[0];
  assert.equal(hello.t,'hello');assert.equal(hello.tok,'test-token');assert.equal(hello.analytics.src,'web:vk_one');
  assert.deepEqual(hello.analytics.steps,['start']);assert.equal(hello.analytics.active,true);
  assert.equal(hello.analytics.stage,'welcome');assert.equal('analytics' in hello.p,false);
  run('wsPush()');sent.length=0;
  advance(200);run('wsPush()');assert.equal(sent.length,0);
  opened.clear();c.cityActivity.step('choice');run('wsPush()');
  assert.equal(sent.length,1);assert.equal(sent[0].t,'p');assert.equal(sent[0].analytics.stage,'city');
  assert.deepEqual(sent[0].analytics.steps,['start','choice']);sent.length=0;
  advance(3000);run('wsPush()');assert.equal(sent[0].analytics,undefined);
  advance(2100);run('wsPush()');assert.equal(sent[1].analytics.sid,hello.analytics.sid);
  c.document.hidden=true;emit('visibilitychange');
  assert.equal(sent.at(-1).analytics.active,false);
});
test('existing WS watcher refreshes account on sign-in, replacement and sign-out separately from analytics',()=>{
  const {c,run,connect,emit,sent}=app();
  c.Net.roles=true;c.acct=null;
  let authTick;
  c.defWatch=fn=>{authTick=fn;};
  run(read('barista'));
  connect();authTick();
  c.acct={token:'first-token'};authTick();authTick();
  c.acct={token:'next-token'};authTick();
  c.acct=null;authTick();
  emit('keydown');run('wsPush()');
  assert.deepEqual(sent.filter(m=>m.t==='auth').map(m=>m.tok),['','first-token','next-token','']);
  const last=sent.find(m=>m.t==='p');
  assert.ok(last.analytics.active);
  assert.doesNotMatch(JSON.stringify(last),/token|acct/);
});
test('HTTP sync uses identical activity format without sending an extra request',async()=>{
  const {c,run,snapshot,emit}=app();emit('keydown');
  run(net.slice(0,net.indexOf('// ===== Сеть:')));
  c.httpOut=[];c.httpContacts=[];c.httpSince=0;c.httpPhotoRev=null;c.httpFirst=true;
  const calls=[];c.fetch=async(path,opt)=>{calls.push(JSON.parse(opt.body));return {json:async()=>({})};};
  c.setTimeout=()=>{}; // Stop after one poll.
  run(net.slice(net.indexOf('async function httpLoop('),net.indexOf('function makeHttpSample(')));
  run('httpLoop()');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,1);assert.equal(calls[0].a,'sync');assert.equal(calls[0].token,'test-token');
  assert.deepEqual(calls[0].analytics,snapshot());assert.equal('analytics' in calls[0].p,false);
});
