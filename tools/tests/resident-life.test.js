'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../../site/js',n+'.js'),'utf8');
const VenueRoom=require('../../site/js/venue-room');
function city(){
  const place=(name,x)=>({kind:'cafe',name,x,y:5,room:VenueRoom.key('cafe',{x,y:5},name)});
  const cafe=place('Сказка',11),alternate=place('Чайная',28);
  const c=vm.createContext({VenueRoom,clock:{day:45},player:{busy:false,money:300},FOLK:{ready:true,list:[],save:{}},
    gameStarted:true,appendMsg(){},setHint(){},saveState(){},interior:null});
  const w={folk:'caliya',p:{name:'Алия',memory:[]}},friend={folk:'ctimur',p:{name:'Тимур',memory:[]},residentMeet:'friend'};
  const calls={pick:0,route:0,leave:0,friend:0};
  c.window=c;c.residentMeet={
    pick(id,except){calls.pick++;return except?alternate:cafe;},
    route(){calls.route++;return true;},isHere(it,v){return it.room===v.room&&it.room===VenueRoom.key('cafe',v,v.name);},
    enter(it){w.residentMeet='host';it.npcs=[w];return {ok:true,host:w};},
    leave(it){calls.leave++;it.npcs=[];},addFriend(it){calls.friend++;it.npcs.push(friend);return friend;}
  };
  for(const name of ['resident-notes','resident-episodes','resident-life'])vm.runInContext(read(name),c,{filename:name+'.js'});
  const api=c.residentLife;
  function turn(text,person=w,override){
    const mem=person.p.memory;mem.push({role:'user',content:text});
    const answer=override||api.quickReply(person,text)||'Поговорим?';
    mem.push({role:'assistant',content:answer});api.onTurn(person,text,answer);return answer;
  }
  function next(n=1){c.clock.day+=n;api.tick();}
  function start(){turn('Как твои голуби?');next();assert.ok(api.reply(w.folk,'accept'));c.interior={...cafe};api.onEnter(c.interior,{});api.onChat(w);}
  return {c,api,calls,w,cafe,friend,turn,next,start,phase:()=>api.current(w.folk)?.phase,
    restore:()=>api.load(JSON.parse(JSON.stringify(api.dump())))};
}
test('invitations use the last known topic without copying private messages or asking a model',()=>{
  const {c,api,w,turn,next,phase,restore,calls}=city();
  api.onTurn(w,'Разговор отменён','');assert.equal(phase(),undefined);
  turn('Привет!');turn('А как твои голуби, мой код 234567?');turn('Спасибо!');
  api.tick();assert.equal(phase(),'waiting');assert.equal(calls.pick,0);
  next();assert.equal(phase(),'invite');assert.match(api.message(w.folk),/вчера/i);
  assert.match(api.message(w.folk),/голуб/i);assert.equal(api.unread().length,1);
  assert.doesNotMatch(JSON.stringify(api.dump()),/код|234567|Спасибо/);
  restore();api.tick();assert.equal(calls.pick,1);api.read();restore();assert.equal(api.unread().length,0);
  assert.equal(api.reply(w.folk,'accept'),true);assert.equal(api.reply(w.folk,'accept'),false);
  assert.equal(calls.route,0);assert.equal(c.player.money,300);restore();
  assert.ok(api.reply(w.folk,'route'));assert.equal(calls.route,1);
  assert.ok(api.reply(w.folk,'change'));assert.equal(api.current(w.folk).venue.name,'Чайная');
});
test('daily limit survives reload, absence and outstanding decisions do not create a burst',()=>{
  const {api,c,w,turn,next,restore,phase,calls}=city();
  turn('Привет!');turn('Расскажи о музыке',{folk:'alsu',p:{memory:[]}});
  c.player.busy=true;next();assert.equal(calls.pick,0);
  c.player.busy=false;next(5);assert.equal(phase(),'invite');assert.doesNotMatch(api.message(w.folk),/вчера/i);
  next(1);assert.equal(calls.pick,1);api.reply(w.folk,'later');restore();
  api.tick();assert.equal(calls.pick,2);assert.equal(api.current('alsu').phase,'invite');
  api.reply('alsu','decline');restore();api.tick();assert.equal(calls.pick,2);
  next();assert.equal(phase(),'invite');api.reply(w.folk,'decline');next(10);
  assert.equal(calls.pick,3);assert.equal(phase(),'declined');
});
test('closed cafés cause at most one scan per tick, with backoff and no lost followup',()=>{
  const {c,api,turn,next,calls}=city();
  turn('Привет!');turn('Расскажи о музыке',{folk:'alsu',p:{memory:[]}});
  const pick=c.residentMeet.pick;
  c.residentMeet.pick=()=>{calls.pick++;return null;};
  next();assert.equal(calls.pick,1);
  api.tick();api.tick();assert.equal(calls.pick,2);
  assert.equal(api.unread().length,0);
  c.residentMeet.pick=pick;next();assert.equal(calls.pick,3);assert.equal(api.unread().length,1);
  const saved=JSON.parse(JSON.stringify(api.dump()));
  saved.people.caliya.phase='later';saved.people.alsu.phase='met';
  api.load(saved);c.residentMeet.pick=()=>null;next();
  assert.equal(api.current('alsu').phase,'done');
});
test('silencing is reversible but does not silently rebook a cancelled invitation',()=>{
  const {api,w,turn,next,restore,phase}=city();
  turn('Привет');next();api.reply(w.folk,'accept');
  assert.ok(api.reply(w.folk,'mute'));restore();next(4);
  assert.equal(phase(),'declined');assert.equal(api.active(),undefined);assert.equal(api.reply(w.folk,'invite'),false);
  assert.ok(api.reply(w.folk,'unmute'));next();assert.equal(phase(),'declined');
  assert.ok(api.reply(w.folk,'invite'));assert.equal(phase(),'accepted');
  turn('Больше не пиши мне');assert.equal(api.current(w.folk).muted,true);
});
test('a direct insult changes the conversation, declining or quoting a word does not',()=>{
  const {api,w,turn,next,restore,phase}=city();
  turn('Я не хочу в кафе');turn('Почему слово «дурак» звучит грубо?');assert.notEqual(phase(),'hurt');
  assert.match(turn('Ты дура!'),/обидно/i);next();restore();assert.equal(phase(),'hurt');
  assert.ok(api.boundary(w));assert.ok(api.reply(w.folk,'apology'));assert.equal(phase(),'friendly');assert.equal(api.boundary(w),'');
  turn('Ты идиотка');assert.equal(phase(),'hurt');assert.match(turn('Прости меня'),/мир/i);assert.equal(phase(),'waiting');
});
test('wrong café, a busy resident or leaving early never consume the appointment',()=>{
  const {api,w,c,cafe,turn,next,calls,phase}=city();turn('Привет');next();api.reply(w.folk,'accept');
  api.onEnter({room:'another'});assert.equal(api.atTable(w.folk),false);
  const enter=c.residentMeet.enter;c.residentMeet.enter=()=>({ok:false,reason:'busy'});
  api.onEnter(cafe);assert.equal(phase(),'accepted');c.residentMeet.enter=enter;
  api.onEnter(cafe);api.leave(cafe);assert.equal(phase(),'accepted');assert.equal(calls.leave,1);
  api.onEnter(cafe);api.onChat(w);api.onChat(w);assert.equal(phase(),'met');
  assert.match(api.context(w),/Сказка/);api.leave(cafe);next();assert.equal(phase(),'done');
  next(4);turn('Как твои голуби?');next();assert.equal(phase(),'invite');assert.ok(api.current(w.folk).again);
});
test('only an adjacent explicit yes can add a friend; model text cannot provide consent',()=>{
  for(const [text,model] of [['Нет, спасибо',null],['А ты часто рисуешь?','Сейчас позову!']]){
    const {calls,turn,start}=city();start();turn(text,undefined,model);turn('Да');assert.equal(calls.friend,0);
  }
  const {api,c,w,calls,turn,start,restore,next}=city();start();turn('Да');turn('Да');
  assert.equal(calls.friend,1);assert.equal(api.current(w.folk).introduced,true);
  assert.equal(api.current('ctimur').through,w.folk);assert.match(api.context(w),/Тимур/);
  assert.equal(c.player.money,300);restore();assert.equal(calls.leave,1);next();
  assert.equal(api.current(w.folk).phase,'done');assert.ok(api.current('ctimur'));
});
test('tampered history is bounded, unknown contacts and malformed locations are ignored',()=>{
  const {api,w,cafe}=city();
  api.load({v:1,people:{unknown:{phase:'waiting'},caliya:{phase:'accepted',venue:{...cafe,x:150},topic:'bad',day:1000,unread:true}}});
  assert.equal(api.list().length,1);assert.equal(api.active(),undefined);assert.equal(api.current(w.folk).topic,'');
  assert.equal(api.message(w.folk),'');assert.equal(api.reply(w.folk,'route'),false);
});
test('earlier saves keep unloaded residents and can start with one recent conversation',()=>{
  const {c,api,w}=city();
  c.FOLK.save.caliya={met:1,last:44,mem:[{role:'user',content:'Привет, как твои голуби?'},{role:'assistant',content:'Всё хорошо.'}]};
  const folk=read('folk');vm.runInContext(folk.slice(folk.indexOf('function folkDump('),folk.indexOf('function folkPersona(')),c);
  assert.ok(c.folkDump().caliya);api.tick();assert.equal(api.current(w.folk).phase,'invite');
  assert.equal(api.current(w.folk).topic,'birds');
});
test('each resident has two shared stories with distinct choices, continuations and outcomes',()=>{
  const {c}=city(),stories=new Set();
  const ids=c.residentNotes.ids;
  assert.deepEqual(Object.keys(c.residentEpisodes).sort(),[...ids].sort());
  for(const id of ids){
    const rows=c.residentEpisodes[id],other=c.residentNotes.get(id).friend;
    assert.equal(rows,c.residentEpisodes[other]);assert.equal(rows.length,2);
    for(const e of rows){
      stories.add(e.title);
      assert.ok(e.hint&&e.guest&&e.ask.endsWith('?'),e.title);
      assert.equal(e.choices.length,2);
      for(const key of ['label','reply','invite','meet','after']){
        const [a,b]=e.choices;assert.ok(a[key]&&b[key]&&a[key]!==b[key],e.title+' '+key);
      }
    }
  }
  assert.equal(stories.size,16);
});
test('advice changes the next days, introduction and followup after a reload, without a second choice',()=>{
  for(const key of ['a','b'])for(const i of [1,2]){
    const {api,c,turn,w,cafe,friend,next,restore,calls,phase}=city(),id=w.folk;
    const e=c.residentEpisodes[id][key==='a'?0:1],advice=e.choices[i-1];
    assert.equal(api.offers(w,'Расскажи историю')[key],e.hint);
    api.onTurn(w,'Расскажи историю','Ох, как раз нужна помощь.',key);
    assert.equal(w.p.memory.at(-1).content,e.ask);restore();next(3);
    assert.equal(calls.pick,0);assert.equal(api.decisions(id).length,3);
    assert.equal(api.typedChoice(w,'да'),false);assert.equal(api.typedChoice(w,'что дальше?'),false);
    assert.equal(api.offers(w,'Ещё историю'),null);assert.ok(!api.context(w).includes(advice.meet));
    if(i===1)assert.ok(api.typedChoice(w,key==='a'?'1':advice.label));
    else assert.ok(api.reply(id,'story2'));
    assert.equal(api.reply(id,'story1'),false);restore();
    assert.equal(api.message(id),advice.reply);assert.ok(api.context(w).includes(advice.label));
    assert.ok(api.quickReply(w,'Алия, помнишь, что я тебе посоветовал?').includes(advice.label));
    assert.equal(api.offers({...friend,residentMeet:null},'Расскажи что-нибудь')[key],undefined);
    next();assert.equal(phase(),'invite');assert.ok(api.message(id).includes(advice.invite));
    assert.ok(api.reply(id,'accept'));restore();
    c.interior={...cafe};api.onEnter(c.interior,{});api.onChat(w);
    assert.ok(w.p.memory.some(m=>m.content===advice.meet));assert.equal(calls.friend,0);
    turn('да');assert.equal(calls.friend,1);assert.ok(friend.p.memory.at(-1).content.includes(e.guest));
    api.leave(c.interior);restore();next();assert.equal(phase(),'done');
    assert.equal(api.message(id),advice.after);assert.equal(api.message(friend.folk),e.guest);
    assert.ok(api.context(friend).includes(e.title));assert.equal(c.player.money,300);
    assert.ok(api.reply(id,'invite'));restore();
    assert.ok(api.quickReply(w,'Помнишь мой совет?').includes(advice.label));
    assert.ok(api.context(w).includes(advice.after));assert.equal(api.current(id).arc,undefined);
  }
});
test('stories are optional, constrained to the current resident and safe with older clients and offline play',()=>{
  const {api,w,c,next,restore,turn,calls}=city(),id=w.folk;
  const prompt='Расскажешь, что у тебя случилось?',local={action:'none',reply:'Я слушаю.',sure:false};
  const old={action:'none',reply:'Слушаю.'};
  for(const s of ['Не хочу','Не пиши мне','Заткнись','Извини'])assert.equal(api.offers(w,s),null);
  assert.equal(api.fallback(w,'Где театр?',local),local);
  assert.equal(api.fallback(w,prompt,local,old).beat,'a');
  assert.equal(api.fallback(w,prompt,{...local,sure:true}).beat,undefined);
  assert.equal(api.offers({...w,companion:true},prompt),null);
  assert.equal(api.offers({...w,folk:'stranger'},prompt),null);
  api.onTurn(w,prompt,local.reply,'c');assert.equal(api.decisions(id).length,0);
  api.onTurn(w,prompt,local.reply,'a');assert.equal(api.reply(id,'pass'),true);
  restore();next(4);assert.equal(calls.pick,0);
  assert.equal(api.offers(w,prompt).a,undefined);assert.equal(api.fallback(w,prompt,local).beat,'b');
  api.onTurn(w,prompt,local.reply,'a');assert.equal(api.decisions(id).length,0);
  api.onTurn(w,prompt,local.reply,'b');assert.ok(api.decisions(id).length);
  turn('Алия, больше не пиши мне');restore();next(3);
  assert.equal(api.reply(id,'story2'),false);assert.equal(api.offers(w,prompt),null);
  assert.equal(calls.pick,0);assert.equal(api.current(id).muted,true);
  api.load({v:1,people:{[id]:{phase:'waiting',arc:{key:'bogus',choice:22},told:17}}});
  assert.equal(api.current(id).arc,undefined);assert.ok(api.offers(w,prompt).a);
  c.zkNoSave=true;assert.equal(api.offers(w,prompt),null);
});
