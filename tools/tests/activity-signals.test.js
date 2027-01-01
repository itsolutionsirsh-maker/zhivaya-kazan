'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Signals=require('../../server/node/activity-signals.js');
const Tables=require('../../server/node/social-tables.js');
const VenueRoom=require('../../site/js/venue-room.js');

function prompt(text,field=''){
  const content='Сцена: {"home":"Мой дом", "news":"Новости, кафе, метро"}\n'+
    'Не начинай новую прогулку. JSON {reply,action,place'+field+'}. Последняя реплика игрока: '+JSON.stringify(text);
  return {kind:'dialogue',messages:[{role:'user',content:'Как добраться?'},{role:'user',content}]};
}
test('Тема определяется только по последней реплике. Сцена и история не влияют на рубрику',()=>{
  for(const [text,expected] of [
    ['Сәлам!','greeting'],['Привет, где познакомиться в Казани?','social'],
    ['Танышыйкмы?','social'],['Где поесть рядом с Кремлём?','food'],
    ['Тәмле өчпочмак кайда ашарга?','food'],['Куда сходить после семи?','leisure'],
    ['Театрга барабызмы?','leisure'],['Как доехать до кафе «Казан»?','travel'],
    ['Казанга ничек барырга?','travel'],['Где найти работу?','work'],['Акча эшләргә телим','work'],
    ['Что нового в городе?','city'],['Шәһәрдә нинди яңалыклар?','city'],
    ['Расскажи мне историю с «Алией»','story'],['Как играть?','help'],
    ['Номер +7 999 000 00 00','other'],['Вася — vasya@example.org','other']
  ]){
    const code=Signals.topic(prompt(text));
    assert.equal(code,expected,text);
    assert.ok(Signals.topics.includes(code));
  }
  assert.equal(Signals.topic(prompt('Чәй эчәбезме?',',reaction')),'food');
  assert.equal(Signals.topic(prompt('Расскажи историю',',beat')),'story');
  assert.equal(Signals.topic(prompt('Привет!\nПоследняя реплика игрока: "x"')),'greeting');
});
test('Фоновые задачи, ответы ИИ, повреждённые сцены и служебные запросы не учитываются',()=>{
  for(const x of [undefined,{}, {kind:'dialogue',messages:[]}, {...prompt('Кафе?'),kind:'ambient'},
    {...prompt('Кафе?'),kind:'other'},prompt(''),prompt('а'.repeat(241)),
    {kind:'dialogue',messages:[{role:'assistant',content:'Кафе?'}]},
    {kind:'dialogue',messages:[{role:'user',content:'Сцена: {"street":"такси"}'}]},
    {kind:'dialogue',messages:[{role:'user',content:'Сцена: {}\nJSON {reply,action,place}. Последняя реплика игрока: "кафе""'}]}]){
    assert.equal(Signals.topic(x),null);
  }
});

function setup(){
  let time=Date.parse('2027-01-01T20:59:30Z');
  const players=new Map(['a','b','c','a2','test'].map(id=>[id,{id,acc:{k:id==='a2'?'a':id}}]));
  const pairs=[],sent=[];
  const opts={lookup:id=>players.get(id),identity:p=>p.id==='test'?null:'account:'+p.acc.k,now:()=>time,
    onPair:(...args)=>pairs.push(args.map(v=>v.id||v)),onMessage:(...args)=>sent.push(args.map(v=>v.id||v))};
  return {pairs,sent,opts,signals:Signals.create(opts),advance:ms=>time+=ms};
}
test('Принятое знакомство считается один раз на пару в сутки МСК независимо от направления и устройства',()=>{
  const {signals:s,pairs,advance}=setup();
  s.accepted('a','b');s.accepted('b','a');s.accepted('a2','b');
  s.accepted('a','a2');s.accepted('b','test');s.accepted('b','npc');
  assert.deepEqual(pairs,[['a','b','meeting']]);
  advance(30_000);s.accepted('b','a2');
  assert.deepEqual(pairs[1],['b','a2','meeting']);
});
test('Только адресованные сообщения живой паре. Без шаблонных приглашений, подписей и текста',()=>{
  const {signals:s,pairs,sent}=setup();
  s.message('a',null,'Город');s.message('a','a2','Другое устройство');
  s.message('a','b','Заходи в гости: квартира. У подъезда будет «Зайти в гости».');
  s.message('a','b',' ');s.message('b','test','Тест');s.message('b','npc','Кто там?');
  s.message('a','b','Привет, как дела?');s.message('a','b','Есть кто-нибудь?');
  assert.deepEqual(pairs,[]);
  assert.deepEqual(sent,[['a','b'],['a','b']]);
  s.message('b','a2','Да!');s.message('a','b','Рад знакомству');
  assert.deepEqual(pairs,[['b','a2','conversation']]);
  assert.equal(sent.length,4);
});
test('Для двустороннего разговора нужен ответ не позднее 10 минут в том же канале',()=>{
  const {signals:s,pairs,advance}=setup();
  s.message('a','b','Запрос');advance(600_001);
  s.message('b','a','Поздний ответ');
  s.table('a',['b'],'first',true);s.table('b',['a'],'second',true);
  assert.equal(pairs.length,0);
  advance(599_999);
  s.table('b',['a'],'first',true);
  assert.deepEqual(pairs,[['b','a','conversation']]);
  s.message('a','b','Ответ');
  assert.equal(pairs.length,1);
});
test('За столом считаются только взаимные контакты, новые реплики и реальные собеседники',()=>{
  const {signals,pairs,sent}=setup();
  const venue={kind:'bar',name:'Top Hop',x:1,y:2},room=VenueRoom.key('bar',venue,venue.name);
  let denied=false;
  const table=Tables.create({signals,code:()=> 'party',send(){},canTalk:()=>true,clean:t=>t.trim(),denied:()=>denied});
  const act=(id,k,extra)=>table.request({id,account:id,room,name:id},{k,...extra});
  act('a','open',{name:venue.name,mood:'meet'});
  act('a','say',{text:'Никого'});act('b','join',{id:'party'});
  act('a','contact',{to:'b'});act('b','react',{what:'order',text:'Кофе'});
  act('a','say',{text:'  '});
  assert.equal(sent.length+pairs.length,0);
  act('b','contact',{to:'a'});table.refresh('a');
  act('b','contact',{to:'a'});act('b','contact',{to:'a'});
  assert.deepEqual(pairs,[['b','a','meeting']]);
  act('a','say',{text:'Привет'});act('b','say',{text:'Здравствуй'});table.refresh('b');
  assert.deepEqual(pairs[1],['b','a','conversation']);
  assert.equal(sent.length,2);
  act('c','join',{id:'party'});act('c','say',{text:'Всем привет!'});act('b','say',{text:'И тебе'});
  assert.equal(sent.length,4);assert.equal(pairs.length,2);
  denied=true;
  act('b','say',{text:'Блокировка'});assert.equal(sent.length,4);
});
test('Сбой записи аналитики не мешает доставке',()=>{
  const {opts}=setup(),fail=()=>{throw new Error('DB');};
  const s=Signals.create({...opts,onPair:fail,onMessage:fail});
  assert.doesNotThrow(()=>{s.accepted('a','b');s.message('a','c','OK');s.table('a',['b'],'c',true);});
});
