'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const sources=['rally','talk','folk-acts'].map(name=>fs.readFileSync(path.join(__dirname,'../../site/js',name+'.js'),'utf8'));
const flush=()=>new Promise(setImmediate);
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}
function resident(name,x=1){return {x,y:0,state:'idle',p:{name,job:'бариста',trait:'любопытный',memory:[]}};}
function fixture(){
  const elements=new Map(),defs={},timers=new Map(),spoken=[],actions=[],calls=[];
  function elem(){return {hidden:false,value:'',children:[],addEventListener(){},focus(){},append(x){this.children.push(x);}};}
  function $(id){if(!elements.has(id))elements.set(id,elem());return elements.get(id);}
  let time=0,timerId=0;
  const g={$,AbortController,document:{hidden:false,querySelectorAll:()=>[],createElement:elem},defSit:(id,d)=>{defs[id]=d;},defWatch(){},
    setTimeout:(f,ms)=>{const id=++timerId;timers.set(id,{f,ms});return id;},clearTimeout:id=>timers.delete(id),
    performance:{now:()=>time},scene:'city',player:{name:'Игрок',x:0,y:0,mood:50},walkers:[],chatNpc:null,interior:null,peerRender:new Map(),SIT:{card:null},
    rnd:(a,b)=>(a+b)/2,pick:a=>a[0],dist:(x,y,px,py)=>Math.hypot(x-px,y-py),clamp:(n,a,b)=>Math.max(a,Math.min(n,b)),
    faceTo(){},drunkify:s=>s,modClean:s=>s,tooMuchTatar:()=>false,sharedRoomId:()=>'',pushPresence(){},nearLine:(name,text)=>spoken.push([name,text]),
    say:(w,text,ttl)=>{w.say={t:text,ttl};spoken.push([w.p.name,text]);},applyNpcAction:(w,a)=>{actions.push(a.action);},
    scriptedThink:()=>({reply:'Секунду, я здесь.',action:'none',sure:false}),addEvent(){},sampleFn:()=>{},
    npcThink:async(w,_extra,signal)=>{calls.push({kind:'dialogue',w,signal});return {reply:'Да, слушаю.',action:'none'};}};
  g.sampleFn.json=async(input,opts)=>{calls.push({input,...opts});return {reply:'Пообедаем здесь?'};};
  g.window=g;const ctx=vm.createContext(g);
  const run=code=>vm.runInContext(code,ctx);
  sources.forEach(run);
  function meeting(act='ask_food'){
    const w=resident('Ильдар'),s={w,f:{id:'guest'},act,phase:'talk'};w.sitBy=s;g.walkers.push(w);g.SIT.card={s};return s;
  }
  function rally(names){
    const r={sq:{n:'Площадь'},kind:'meet',title:'Встреча',people:names.map(name=>resident(name))};
    r.people.forEach(w=>{w.rally=r;w.state='rally';});g.openSpeech(r);return r;
  }
  return {g,$,defs,timers,spoken,actions,calls,run,meeting,rally,advance:ms=>{time+=ms;}};
}

test('свободная реплика слышна игрокам; у проходящего жителя сохраняются маршрут и память',()=>{
  const {g,calls,spoken}=fixture(),w=resident('Лена');w.path=[3,4];w.state='walk';g.walkers.push(w);
  g.sayAloud('Я буду у фонтана.');
  assert.deepEqual(spoken,[['Игрок','Я буду у фонтана.']]);assert.equal(calls.length,0);
  assert.deepEqual(w.p.memory,[]);assert.deepEqual(w.path,[3,4]);assert.equal(w.state,'walk');
});
test('житель узнаёт своё имя за спиной ближайшего прохожего и слышит его без учёта ё',async()=>{
  const {g,calls,actions}=fixture(),near=resident('Лена',1),named=resident('Алёна',4);
  g.walkers.push(near,named);g.npcTurnAction=(_w,_txt,act)=>({...act,reply:'Я вас слышу.',action:'none'});
  g.sayAloud('Алена, послушайте.');await flush();
  assert.equal(calls.length,1);assert.equal(calls[0].w,named);assert.equal(calls[0].kind,'dialogue');
  assert.equal(named.say.t,'Я вас слышу.');assert.equal(near.say,undefined);assert.deepEqual(actions,['none']);
});
test('двойная отправка одного вопроса делает один запрос; более свежий ответ побеждает',async()=>{
  const {g,spoken,actions}=fixture(),w=resident('Лена');g.walkers.push(w);
  const pending=[];g.npcThink=(_w,_extra,signal)=>{const d=deferred();pending.push({...d,signal});return d.promise;};
  const first=g.npcReply(w,'Что слышно?');await g.npcReply(w,'Что слышно?');
  const second=g.npcReply(w,'Когда концерт?');assert.equal(pending.length,2);assert.equal(pending[0].signal.aborted,true);
  pending[1].resolve({reply:'В семь вечера.',action:'none'});await second;
  pending[0].resolve({reply:'Идём!',action:'follow'});await first;
  assert.deepEqual(spoken,[['Лена','В семь вечера.']]);assert.deepEqual(actions,['none']);
  assert.deepEqual(w.p.memory.map(m=>m.content),['Когда концерт?','В семь вечера.']);
});
test('разговор, начало сцены, уход из кафе или из радиуса слышимости отменяют запоздавшие слова и действие',async()=>{
  for(const mode of ['chat','story','card','room','distance']){
    const {g,spoken,actions}=fixture(),w=resident('Алсу'),late=deferred();let signal;
    if(mode==='room'){g.scene='interior';g.interior={npcs:[w]};w.isInterior=true;g.player.ix=0;g.player.iy=0;}else g.walkers.push(w);
    g.npcThink=(_w,_extra,s)=>{signal=s;return late.promise;};
    const turn=g.npcReply(w,'Позовёшь друзей?');
    if(mode==='chat')g.chatNpc=w;else if(mode==='room')g.interior={npcs:[]};else if(mode==='story')w.sitBy={};else if(mode==='card')g.SIT.card={};else w.x=50;
    g.updateSay(.016);assert.equal(signal.aborted,true,mode);
    late.resolve({action:'follow',reply:'Пошли.'});await turn;
    assert.deepEqual(spoken,[],mode);assert.deepEqual(actions,[],mode);assert.equal(w.say,null,mode);
    assert.deepEqual(w.p.memory,[],mode);
  }
});
test('просроченный уличный ответ убирает только свой вопрос и не засчитывает знакомство',async()=>{
  for(const mode of ['timeout','bubble','memory','person','distance']){
    const {g,timers,spoken,actions}=fixture(),w=resident('Алия'),late=deferred();
    w.folk='caliya';g.walkers.push(w);
    const memory=w.p.memory,prior={role:'user',content:'Алия, как твои голуби?'},other={role:'assistant',content:'Новое сообщение'};
    memory.push(prior);
    const saved=[];g.residentLife={quickReply(){return '';},onTurn(){saved.push('turn');}};
    g.folkOnChat=()=>saved.push('met');g.npcThink=()=>late.promise;
    const turn=g.npcReply(w,prior.content);
    if(mode==='timeout')[...timers.values()].find(t=>t.ms===6500).f();
    if(mode==='bubble')w.say={t:'Другая фраза'};
    if(mode==='memory')memory.push(other);
    if(mode==='person')w.p=resident('Лена').p;
    if(mode==='distance')w.x=30;
    late.resolve({reply:'Идём!',action:'follow'});await turn;
    assert.deepEqual(memory,mode==='memory'?[prior,other]:[prior],mode);
    assert.equal(memory[0],prior,mode);assert.deepEqual(saved,[],mode);
    assert.deepEqual(actions,[],mode);assert.deepEqual(spoken,[],mode);
    if(mode==='bubble')assert.equal(w.say.t,'Другая фраза');
  }
});
test('прямая просьба на улице отключает письма Алии без модели и остановки на маршруте',async()=>{
  for(const line of ['Алия, не пиши мне','АЛИЯ не пиши мне']){
    const {g,run,calls}=fixture(),w=resident('Алия'),seen=[];
    g.clock={day:2};g.residentMeet={};g.folkOnChat=who=>seen.push(who);
    for(const n of ['resident-notes','resident-life'])run(fs.readFileSync(path.join(__dirname,'../../site/js',n+'.js'),'utf8'));
    if(line.includes(','))w.folk='caliya';else w.p.folk='caliya';
    w.state='walk';w.path=[1,2];g.walkers.push(w);
    g.sayAloud(line);await flush();
    assert.equal(g.residentLife.current('caliya').muted,true);
    assert.equal(w.say.t,'Хорошо, больше писать не буду.');assert.equal(calls.length,0);
    assert.deepEqual(w.path,[1,2]);assert.equal(w.state,'walk');assert.deepEqual(seen,[w]);
  }
});
test('личная реплика достаётся адресату в начале фразы, без сюжетной развилки',async()=>{
  const {g}=fixture(),near=resident('Лена',1),w=resident('Алия',3),called=[];
  near.folk='lena';w.folk='caliya';g.walkers.push(near,w);
  g.npcThink=async()=>({reply:'У галереи.',action:'none',beat:'a'});
  g.residentLife={quickReply:(who,txt)=>{called.push([who,txt]);return '';},onTurn:(...args)=>called.push(args)};
  g.sayAloud('Алия, где Лена?');await flush();
  assert.deepEqual(called,[[w,'где Лена?'],[w,'где Лена?','У галереи.']]);
  assert.equal(near.say,undefined);
});
test('упоминание жителя, обрывок обращения и разговор с прохожим не запускают личные действия',async()=>{
  const {g}=fixture(),w=resident('Алия'),saved=[];
  w.folk='caliya';g.walkers.push(w);
  g.residentLife={quickReply(){saved.push('quick');},onTurn(){saved.push('turn');}};
  g.folkOnChat=()=>saved.push('met');
  for(const line of ['Как думаешь, Алия любит кофе?','Алия любит кофе','Алия, ...','Алия?!','Алияна, не пиши мне','не пиши мне']){
    g.sayAloud(line);await flush();assert.deepEqual(saved,[],line);
  }
  delete w.folk;g.sayAloud('Алия, не пиши мне');await flush();assert.deepEqual(saved,[]);
});
test('сценарная реплика с ценой появляется сразу и не обращается к модели',async()=>{
  const f=fixture(),s=f.meeting('offer_ride');await f.g.faSay(s,'','До вокзала за 150 ₽.');
  assert.equal(f.calls.length,0);assert.deepEqual(f.spoken,[['Ильдар','До вокзала за 150 ₽.']]);
});
test('первая свободная реплика звучит один раз, с ambient и общим интервалом для необязательных обращений',async()=>{
  const f=fixture(),s=f.meeting();await f.g.faSay(s,'просишь еды',null);
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].kind,'ambient');assert.equal(f.calls[0].modelTier,'quick');
  assert.deepEqual(f.spoken,[['Ильдар','Пообедаем здесь?']]);assert.equal(f.timers.size,0);
  await f.g.faSay(s,'просишь еды',null);assert.equal(f.calls.length,1);assert.match(f.spoken[1][1],/поесть/);
  f.advance(21000);await f.g.faSay(s,'просишь еды',null);assert.equal(f.calls.length,2);
});
test('смена карточки блокирует ответ фонового актёра; тайм-аут оставляет реплику по смыслу сцены',async()=>{
  const f=fixture(),s=f.meeting(),late=deferred();let signal;
  f.g.sampleFn.json=(_prompt,opts)=>{signal=opts.signal;return late.promise;};
  const first=f.g.faSay(s,'просишь еды',null);await flush();
  f.g.SIT.card={s:{}};f.g.chatNpc=s.w;f.defs.folkAct.update(s,.016);
  assert.equal(signal.aborted,true);late.resolve({reply:'Старый ответ'});await first;assert.equal(f.spoken.length,0);
  f.advance(21000);f.g.chatNpc=null;f.g.SIT.card={s};f.g.sampleFn.json=()=>new Promise(()=>{});
  const again=f.g.faSay(s,'просишь еды',null);await flush();
  [...f.timers.values()].find(x=>x.ms===3000).f();await again;assert.match(f.spoken[0][1],/поесть/);assert.equal(f.timers.size,0);
});
test('толпа отвечает одним запросом, от имени реальных участников с разными номерами',async()=>{
  const f=fixture(),r=f.rally(['Алсу','Алсу','Ильдар']),req=[];
  f.g.sampleFn.json=async(_input,opts)=>{req.push(opts);return {lines:[{seat:2,text:'Хочу узнать подробности.'},{seat:1,text:'Я приду.'},{seat:12,text:'Лишний ответ'}]};};
  f.$('#speechText').value='Встречаемся здесь завтра';await f.g.sayToCrowd();
  assert.equal(req.length,1);assert.equal(req[0].kind,'ambient');assert.equal(r.people[0].say.t,'Я приду.');
  assert.equal(r.people[1].say.t,'Хочу узнать подробности.');assert.equal(f.$('#speechLog').children.length,3);
});
test('после закрытия микрофона опоздавшие слушатели не говорят в новой сцене',async()=>{
  const f=fixture(),r=f.rally(['Алсу']),late=deferred();let signal;
  f.g.sampleFn.json=(_input,opts)=>{signal=opts.signal;return late.promise;};
  f.$('#speechText').value='Вопрос с площади';const speech=f.g.sayToCrowd();
  f.g.closeSpeech();const other=f.rally(['Марат']);assert.equal(signal.aborted,true);
  late.resolve([{seat:1,text:'Ответ из старой сцены.'}]);await speech;
  assert.equal(other.people[0].say,undefined);assert.equal(r.people[0].say,undefined);
  f.$('#speechText').value='Новая встреча';await f.g.sayToCrowd();assert.ok(other.people[0].say);
});
