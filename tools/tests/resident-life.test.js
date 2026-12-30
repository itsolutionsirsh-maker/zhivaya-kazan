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
  for(const name of ['resident-notes','resident-episodes','resident-chapters','resident-director','resident-life'])vm.runInContext(read(name),c,{filename:name+'.js'});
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
function meetingWithAdvice(){
  const fixture=city(),{api,w,next,c,cafe}=fixture;
  api.onTurn(w,'Кремль и мой секрет 7392','Я слушаю.','b');
  assert.equal(api.reply(w.folk,'story2'),true);
  next();assert.equal(api.reply(w.folk,'accept'),true);
  c.interior={...cafe};api.onEnter(c.interior);api.onChat(w);
  return fixture;
}
test('all second chapters have two consequences and span every resident pair',()=>{
  const {c}=city(),titles=new Set();
  for(const id of c.residentNotes.ids){
    const chapters=c.residentChapters[id];
    assert.equal(chapters,c.residentChapters[c.residentNotes.get(id).friend]);
    for(const mode of ['personal','circle']){
      const e=chapters[mode];titles.add(e.title);
      assert.ok(e.ask&&e.title);assert.equal(e.choices.length,2);
      for(const key of ['label','after']){
        assert.ok(e.choices.every(row=>row[key]));assert.notEqual(e.choices[0][key],e.choices[1][key]);
      }
    }
  }
  assert.equal(titles.size,16);
});
test('advice classification on its own is not a choice and no model output can forge a meeting',()=>{
  const {api,c,w,next,restore,calls}=city();
  api.onTurn(w,'Хочу послушать историю','Расскажу!','b');
  const text='Я бы поискал у кремлёвской стены';
  const advice=api.advice(w,text);
  assert.match(advice.second,/Кремля/);assert.equal(api.direction(w,text),null);
  assert.equal(api.advice({...w,companion:true},text),null);
  assert.equal(api.advice(w,'Нет, не надо'),null);
  api.onTurn(w,text,'Проверим?','a','circle');
  assert.equal(api.current('caliya').arc.choice,0);
  assert.equal(api.current('caliya').plan,undefined);
  next(2);restore();assert.equal(calls.pick,0);
  assert.ok(api.reply('caliya','story2'));assert.equal(api.advice(w,text),null);
  c.zkNoSave=true;assert.equal(api.reply('caliya','date'),false);
});
test('a new chapter respects sender, prior consent, the daily cap, reload and one final answer',()=>{
  for(const plan of ['personal','circle'])for(const choice of [1,2]){
    const {api,c,w,turn,next,friend,restore}=meetingWithAdvice();
    const id=w.folk,sender=plan==='circle'?friend.folk:id;
    assert.equal(api.direction(w,'Какую историю ты хочешь?').circle,undefined);
    turn('да');assert.match(api.quickReply(friend,'Кто нас познакомил?'),/Алия/);
    assert.ok(api.direction(w,'Какую историю ты хочешь?')[plan]);
    api.onTurn(w,'Общение с друзьями','Договорились.',null,plan);
    assert.equal(api.current(id).plan,plan);
    api.leave(c.interior);restore();next();
    assert.equal(api.current(id).phase,'done');assert.equal(api.current(sender).chapter,undefined);
    next();assert.equal(api.current(sender).chapter,undefined,'do not overwrite unread ending');
    api.read();api.tick();restore();
    const e=c.residentChapters[sender][plan];
    assert.equal(api.message(sender),e.ask);assert.equal(api.chapterActions(sender).length,3);
    assert.equal(api.reply(sender,'invite'),false);
    assert.ok(api.reply(sender,'chapter'+choice));assert.equal(api.reply(sender,'chapter1'),false);
    api.tick();assert.notEqual(api.message(sender),e.choices[choice-1].after);
    restore();next();assert.equal(api.message(sender),e.choices[choice-1].after);
    assert.ok(api.context(plan==='circle'?friend:w).includes(e.choices[choice-1].after));
    assert.doesNotMatch(JSON.stringify(api.dump()),/7392/);
    api.read();restore();next(8);assert.equal(api.unread().length,0);
  }
});
test('no unsolicited chapter after decline, hurt or mute and no friend substitution',()=>{
  for(const action of ['mute','hurt','decline','skip']){
    const {api,c,w,friend,next,turn,restore}=meetingWithAdvice();
    if(action==='decline')turn('Нет, спасибо');
    else turn('да');
    if(action==='decline')turn('Не хочу продолжения');
    else api.onTurn(w,'Давай всей компанией','Как скажешь.',null,'circle');
    api.leave(c.interior);
    if(action==='hurt')turn('Ты дура');
    if(action==='mute')api.reply(friend.folk,'mute');
    next();api.read();restore();next();
    if(action==='skip')assert.ok(api.reply(friend.folk,'skipChapter'));
    restore();next(3);
    assert.equal(api.current(w.folk)?.chapter,undefined);assert.equal(api.current(friend.folk)?.chapter,undefined);
  }
});
test('trust reflects actions, a greeting loop and apologies do not earn friendship, date requires an adult and consent',()=>{
  const basic=city();
  for(let i=0;i<10;i++)basic.turn('Привет!');
  assert.equal(basic.api.profile('caliya').stage,'Знакомы');
  assert.equal(basic.api.current('caliya').bond.warm,1);
  const {api,c,w,next,restore,turn,cafe,calls}=meetingWithAdvice();
  api.leave(c.interior);next();restore();
  assert.equal(api.profile(w.folk).stage,'Друзья');
  assert.equal(api.reply(w.folk,'date'),false);
  const resident={id:w.folk,p:{age:17}};c.FOLK.list.push(resident);
  assert.equal(api.canDate(w.folk),false);
  resident.p.age=25;assert.ok(api.canDate(w.folk));
  assert.equal(api.current(w.folk).date,undefined);
  assert.equal(api.reply(w.folk,'date'),true);restore();assert.match(api.message(w.folk),/свидание/);
  next();c.interior={...cafe};api.onEnter(c.interior);api.onChat(w);turn('да');
  assert.equal(calls.friend,0);assert.match(api.context(w),/свидани/);
  assert.equal(api.direction(w,'Хочу встречу с друзьями'),null);
  api.leave(c.interior);next();assert.equal(api.current(w.folk).bond.dates,1);
  const before=api.current(w.folk).bond.trust;
  turn('Ты дура');assert.equal(api.profile(w.folk).stage,'В ссоре');
  turn('Извини');assert.ok(api.current(w.folk).bond.trust<before);
  assert.equal(api.canDate(w.folk),false);
});
test('bad persisted director states cannot manufacture unknown senders or text',()=>{
  const {api,restore}=city();
  api.load({v:1,people:{caliya:{phase:'friendly',plan:'random',bond:{warm:912,trust:-5,visits:'a'},chapter:{kind:'other',choice:1,day:1},lastChapter:{kind:'circle',choice:-2}}}});
  restore();
  const p=api.current('caliya');
  assert.equal(p.bond.warm,3);assert.equal(p.bond.trust,0);
  assert.equal(p.plan,undefined);assert.equal(p.chapter,undefined);assert.equal(p.lastChapter,undefined);
});

test('a real neutral reply overrules the local continuation, an explicit refusal also stops it',()=>{
  for(const decline of [true,false]){
    const {api,c,w,next,turn}=meetingWithAdvice();
    turn('да');
    if(decline)api.onTurn(w,'Не хочу продолжения','Хорошо',null,'circle',true);
    else api.onTurn(w,'Сегодня очень холодно','Да, мороз.',null,undefined,true);
    api.leave(c.interior);next();api.read();next();
    assert.equal(api.chapterActions('ctimur').length,0);
    assert.equal(api.chapterActions('caliya').length,0);
  }
});

test('Вопрос о городе не тратит сюжет или встречу, личный вопрос по-прежнему открывает историю Алии',()=>{
  const {c,api,w,turn,next,calls,phase}=city();
  vm.runInContext(read('city-brief'),c);
  const now=Date.now(),item={at:now,until:now+120000,title:'В Казани открылся каток',id:'456789',kind:'culture',url:'https://www.tatar-inform.ru/news/post-456789'};
  c.cityBrief.apply({checked:now,rows:[item]},now);
  const local={action:'none',sure:false,reply:'Я слушаю.'};
  const q='Алия, что нового в Казани?';
  assert.match(turn(q),/Татар-информ.*каток/);
  assert.equal(api.offers(w,q),null);assert.equal(api.fallback(w,q,local).beat,undefined);
  api.onTurn(w,q,'Как раз нужен совет','a');
  assert.equal(phase(),undefined);
  assert.doesNotMatch(turn('Что нового в городе?'),/каток/);
  next();assert.equal(calls.pick,0);
  c.clubShift=()=>({open:false});assert.match(turn('Когда открываются клубы?'),/17:00/);
  c.clubShift=()=>({open:true,closing:true});assert.match(turn('Клубы ещё работают?'),/06:00/);
  assert.equal(phase(),undefined);
  const q2='А что у тебя нового?';
  const result=api.fallback(w,q2,local);
  assert.equal(result.beat,'a');api.onTurn(w,q2,result.reply,result.beat);
  const before=api.decisions(w.folk);
  assert.ok(before.length);turn('Что случилось в Казани?');assert.deepEqual(api.decisions(w.folk),before);
});
test('Знакомый житель остаётся подписан как персонаж игры при повторном открытии диалога',()=>{
  const {c,w,turn,api}=city();
  w.p.job='Дизайнер';turn('Как твои голуби?');
  const job={},el=()=>({dataset:{},append(){},querySelector(){return null;}});
  c.chatNpc=w;c.document={getElementById:id=>id==='npcJob'?job:el(),createElement:el};
  api.paintStory(w);
  assert.match(job.textContent,/Персонаж игры · Дизайнер · Знакомы/);
  job.textContent='';api.onChat(w);assert.match(job.textContent,/Персонаж игры · Дизайнер/);
});
