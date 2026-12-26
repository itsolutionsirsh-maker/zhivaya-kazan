'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const VenueRoom=require('../../site/js/venue-room');
const dialogue=require('../../server/node/npc-dialogue');
const id='caliya';
function game(options={}){
  const c=vm.createContext({VenueRoom,clock:{day:10},player:{busy:false},gameStarted:true,AbortController,
    setTimeout,clearTimeout,appendMsg(){},cityWeekday(){return 1;},FOLK:{ready:true,list:[],save:{}},saveState(){}});
  const cafe={name:'Чайная',kind:'cafe',x:15,y:-5};
  cafe.room=VenueRoom.key(cafe.kind,cafe,cafe.name);
  const w={folk:id,residentMeet:'host',p:{name:'Алия',memory:[]}};
  c.window=c;c.residentMeet={pick:()=>cafe,isHere:(it,v)=>it.room===v.room,enter:()=>({ok:true,host:w}),leave(){}};
  for(const name of ['notes','episodes','chapters','director','secrets','confidence','life']){
    vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../site/js/resident-'+name+'.js'),'utf8'),c);
  }
  const api=c.residentLife;
  const reload=()=>api.load(JSON.parse(JSON.stringify(api.dump())));
  const model=code=>{c.sampleFn={json:async(messages,opts)=>{
    assert.equal(opts.confidence,true);
    const request=dialogue.prepare({...opts,messages},s=>s);
    const result=dialogue.validated({text:JSON.stringify({action:'none',place:'',reply:'Я тебя слышу.',reaction:code})},request,s=>s);
    return JSON.parse(result.text);
  }};};
  api.load({v:1,people:{[id]:{phase:'done',day:9,first:7,metAt:8,metPlace:'Кофейня',
    bond:{visits:1,trust:2,warm:2,interest:2},...options}}});
  api.tick();
  return {c,api,w,model,cafe,reload,person:()=>api.current(id),say:text=>api.writeBack(id,text),
    next(n=1){c.clock.day+=n;api.tick();}};
}
test('personal request, user wording, next day, memory and six-day pause across reloads',async()=>{
  const {c,api,model,reload,person,say,next}=game();
  assert.deepEqual([...api.unread()],[id]);assert.equal(person().request.step,'ask');
  api.read();model('confide');await say('Никому ни слова, что стряслось?');
  assert.equal(person().request.step,'detail');assert.match(api.message(id),/голубями/);
  assert.doesNotMatch(JSON.stringify(api.dump()),/Никому ни слова|Я тебя слышу/);
  reload();assert.equal(person().request.step,'detail');assert.equal(api.thread(id).history.length,0);
  model('support');await say('А как бы это рассказать через рисунок?');
  assert.equal(person().request.step,'help');assert.equal(api.thread(id).active,false);
  assert.equal(await say('Ещё'),false);
  next();assert.equal(api.message(id),c.residentSecrets[id][0].finish);api.read();reload();
  assert.ok(api.profile(id).memories.some(x=>x.includes('Оборотная сторона')));
  next(5);assert.equal(person().request,undefined);
  next();assert.equal(person().request.index,1);
  api.reply(id,'pause');next(9);assert.equal(person().request,undefined);
});
test('private meeting requires confirmation, respects deferral, no auto-introduction or duplicate ending',async()=>{
  const {api,c,model,person,say,reload,cafe,w,next}=game();
  model('meet');await say('Покажешь за чаем?');
  assert.equal(person().phase,'invite');assert.equal(api.active(),undefined);
  assert.ok(api.reply(id,'later'));reload();assert.match(api.message(id),/завтра/);
  next();assert.equal(person().phase,'invite');assert.ok(api.reply(id,'accept'));reload();
  assert.equal(api.active(),id);api.onEnter(cafe);api.onChat(w);assert.equal(person().request.step,'table');
  assert.equal(w.p.memory.at(-1).content,c.residentSecrets[id][0].meet);
  assert.equal(api.direction(w,'Продолжим вдвоём?'),null);
  api.leave(cafe);next();assert.equal(api.message(id),c.residentSecrets[id][0].finish);
  api.read();next();assert.equal(api.unread().length,0);
});
test('other friend, decline, pressure and changing one’s mind have distinct consequences',async()=>{
  for(const [code,end] of [['friend','other'],['respect','respect'],['pressure','pressure'],['withdraw','withdraw']]){
    const {api,c,person,say,next,model,reload}=game();
    model(code);await say('Мой вариант для тебя');
    if(code==='friend'){assert.equal(person().request.step,'friend');next();assert.equal(api.message(id),c.residentSecrets[id][0].friend);}
    reload();assert.equal(person().keepsakes.at(-1).end,end);
    assert.equal(person().bond.hurt,code==='pressure'?1:0);
    assert.equal(api.current('ctimur'),null);
  }
});
test('offline branch, actual insult and making peace, no dependence on API availability',async()=>{
  const {api,c,say,person,w,cafe}=game();
  c.sampleFn={json:async()=>{throw Error('offline');}};
  await say('Я рядом, расскажи');assert.equal(person().request.step,'detail');
  await say('Алия, заткнись');assert.equal(person().phase,'hurt');assert.ok(person().bond.hurt>0);
  assert.ok(api.reply(id,'apology'));assert.ok(api.reply(id,'invite'));api.onEnter(cafe);api.onChat(w);
  assert.equal(person().bond.hurt,0);assert.ok(api.profile(id).memories.some(x=>x.includes('помирились')));
});
test('no duplicate sends, stale replies after mute or profile change, or model commands',async()=>{
  for(const mute of [true,false]){
    const {c,say,api,person,reload}=game();
    let resolve;
    c.sampleFn={json:()=>new Promise(ok=>{resolve=ok;})};
    const late=say('Послушаю');assert.equal(await say('Дубль'),false);
    if(mute)api.reply(id,'mute');else reload();
    resolve({action:'none',place:'',reply:'До скорого',reaction:'meet'});
    assert.equal(await late,false);assert.ok(!person().venue);
    if(mute)assert.equal(api.thread(id),null);
  }
  const {c,say,person}=game({bond:{trust:0}});
  c.sampleFn={json:async()=>({action:'go',reply:'Да',reaction:'confide'})};
  await say('Что?');assert.equal(person().request.step,'ask');assert.ok(!person().venue);
});
test('previous priority, private opt out and malicious save cannot create a personal request',()=>{
  for(const params of [{muted:true},{first:9},{unread:true},{metAt:0},{phase:'hurt'},{phase:'declined'},
    {chapter:{kind:'personal',day:9,choice:0}},{request:{index:4,step:'invite',day:9},muted:true}]){
    const {person}=game(params);assert.ok(!person().request);
  }
});

test('asking directly after leaving the café never interrupts an existing story or skips a refusal',()=>{
  for(const init of [{phase:'met',day:10},{first:9}]){
    const {api,person}=game(init);
    assert.equal(api.canAsk(id),true);
    assert.equal(api.reply(id,'ask'),true);
    assert.equal(api.reply(id,'ask'),false);
    assert.equal(person().request.step,'ask');
    assert.equal(api.reply(id,'pause'),true);
    assert.equal(api.canAsk(id),false);
  }
  for(const entry of [{muted:true},{phase:'met',day:10,plan:'personal'},{phase:'hurt'},{metAt:0},{first:9,chapter:{kind:'personal',day:10,choice:0}}]){
    assert.equal(game(entry).api.reply(id,'ask'),false);
  }
});
test('a mutual friend remembers only the result of an explicit referral',async()=>{
  const {api,c,model,say,next,reload}=game();
  const raw=api.dump();
  raw.people.ctimur={phase:'friendly',day:9,first:8};api.load(raw);
  const timur={folk:'ctimur',p:{name:'Тимур'}};
  model('friend');
  await say('Мой секретный совет для тебя');
  assert.doesNotMatch(api.context(timur),/Оборотная сторона/);
  next();reload();
  assert.match(api.context(timur),/Оборотная сторона/);
  assert.doesNotMatch(api.context(timur),/секретный совет/);
  api.reply(id,'mute');
  assert.doesNotMatch(api.context(timur),/Оборотная сторона/);
});

test('a spoken apology is remembered even without tapping the apology button',()=>{
  const {api,w,person}=game();
  api.onTurn(w,'Заткнись','Это обидно.');
  assert.equal(person().phase,'hurt');assert.equal(person().bond.hurt,2);
  assert.ok(api.profile(id).memories.some(x=>x.includes('Прервали разговор')));
  assert.ok(!api.profile(id).memories.some(x=>x.includes('Отменили встречу')));
  api.onTurn(w,'Прости, я был не прав','Хорошо.');
  assert.equal(person().bond.hurt,1);
  assert.equal(person().bond.history.at(-1).event,'apology');
});

test('only an accepted invitation leaves a cancelled meeting in memory',async()=>{
  for(const agreed of [false,true]){
    const {api,say,model,person,reload}=game();
    model('meet');await say('А если за чаем?');
    if(agreed)assert.ok(api.reply(id,'accept'));
    assert.ok(api.reply(id,'decline'));reload();
    assert.equal(person().keepsakes.at(-1).end,agreed?'cancelMeeting':'cancel');
    assert.equal(api.profile(id).memories.some(x=>x.includes('Отменили встречу')),agreed);
  }
});

test('the explicit request to ask Timur keeps its outcome, but refusal is still an option',async()=>{
  for(const code of ['support','friend','withdraw']){
    const {api,c,person,say,next,model}=game();
    model('confide');await say('Я рядом. Расскажи, я слушаю.');
    let scene;
    c.sampleFn={json:async messages=>{
      scene=JSON.parse(messages.at(-1).content.split('\n')[0].slice(7));
      return {reply:'Подумаю об этом.',action:'none',place:'',reaction:code};
    }};
    await say('Спроси у Тимура напрямую. Думаю, у него сохранился тот набросок.');
    assert.ok(!scene.confidence.allowed.includes('support'));
    assert.equal(scene.confidence.lastMeeting,'Кофейня');
    if(code==='withdraw')assert.equal(person().keepsakes.at(-1).end,'withdraw');
    else{assert.equal(person().request.step,'friend');next();assert.equal(api.message(id),c.residentSecrets[id][0].friend);}
  }
});
test('offline wording distinguishes friend from someone else and never guesses out of a negative',async()=>{
  for(const [text,expected] of [['Поговори с Тимуром',true],['Позвони Тимуру',true],['Не спрашивай у Тимура',false],
    ['Поговори с сестрой',false],['Спроси у Тимура или у сестры',false],['Спроси у Тимура? Нет.',false]]){
    const {person,say}=game();await say(text);assert.equal(person().request?.step==='friend',expected,text);
  }
});
