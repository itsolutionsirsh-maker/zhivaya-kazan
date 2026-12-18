'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=name=>fs.readFileSync(path.join(__dirname,'../../site/js',name+'.js'),'utf8');
function part(name,start,end){
  const text=source(name),a=text.indexOf(start),b=text.indexOf(end,a+1);
  assert.ok(a>=0&&b>a,name+': '+start);
  return text.slice(a,b);
}
function game(iso,save){
  let now=Date.parse(iso);
  const nodes={},news=[],storage=new Map(),ready=[],watch=[];
  if(save)storage.set('zk.prog',JSON.stringify(save));
  const element=()=>({style:{},dataset:{},hidden:true,classList:{toggle(){}},addEventListener(){},
    setAttribute(){},append(){},querySelectorAll:()=>[],querySelector:node});
  function node(id){return nodes[id]??=element();}
  const document={readyState:'loading',querySelector:node,createElement:name=>{
    const el=element();if(name==='section')nodes.phone=el;return el;
  },addEventListener(type,fn){if(type==='DOMContentLoaded')ready.push(fn);}};
  const ctx=vm.createContext({Date:class extends Date{static now(){return now;}},document,
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    matchMedia:()=>({matches:false}),isNight:()=>false,addEvent:text=>news.push(text),
    scene:'city',setTimeout(){},clearTimeout(){},setBar(){},findAction:()=>null,
    defSit(){},defWatch:fn=>watch.push(fn),startRally(){},sitCard(){},world:{squares:[{n:'Площадь Свободы'}]}});
  ctx.window=ctx;
  const run=code=>vm.runInContext(code,ctx);
  for(const name of ['util','rhythm','events','phone','engine'])run(source(name));
  run(part('render','let seasonLookNow','function seasonSnowing'));
  run(part('main','const GAME_SCALE','const cam='));
  run(part('main','function fmtTime()','const touchControls='));
  run(part('main','function updateNeeds(','let last=performance.now()'));
  run(part('main','function updateHud()','function setBar('));
  run(part('realworld','const RW=','function rwSay('));
  ready.forEach(fn=>fn());
  run('daysTick();updateHud();cityPhone.open("feed")');
  return {run,nodes,news,storage,watch,advance(ms){now+=ms;run('updateClock(0);updateHud()');}};
}

test('новичок в день города №79 видит день 1, актуальную дату и зимнюю сводку до первого кадра',()=>{
  const {run,nodes,news}=game('2026-12-18T10:21:00Z');
  assert.equal(run('clock.day'),79);
  assert.equal(nodes['#dayLbl'].textContent,'день 1');
  assert.equal(run('mskDate()'),'2026-12-18');
  assert.equal(run('gameDow()'),5);
  assert.equal(run('cityWeekday()'),5);
  assert.equal(run('poiOpen({t:"office"})'),true);
  assert.equal(run('seasonLookNow'),'summer');
  run('rwWeather({kind:"snow",t:-2});updateHud()');
  assert.equal(news.at(-1),'Погода в Казани сейчас: снег −2° · зима');
  assert.match(nodes['#weatherLbl'].textContent,/снег −2° · зима/);
  assert.equal(nodes['[data-city-weather]'].textContent,nodes['#weatherLbl'].textContent);
  assert.match(nodes.phone.innerHTML,/18 декабря, пт · 13:21/);
});

test('полночь по Москве обновляет открытый телефон и засчитывается ровно один раз после перезапуска',()=>{
  const g=game('2026-12-18T20:58:30Z');
  g.advance(60000);
  assert.match(g.nodes['[data-city-date]'].textContent,/18 декабря, пт · 23:59/);
  g.advance(30000);
  assert.match(g.nodes.phone.innerHTML,/19 декабря, сб · 00:00/);
  assert.equal(g.run('mskDate()'),'2026-12-19');
  assert.equal(g.run('gameDow()'),6);
  assert.equal(g.run('openAt({t:"office"},clock.day,12)'),false);
  assert.equal(g.nodes['#dayLbl'].textContent,'день 2');
  const again=game('2026-12-19T13:00:00Z',JSON.parse(g.storage.get('zk.prog')));
  assert.equal(again.nodes['#dayLbl'].textContent,'день 2');
  assert.equal(again.run('PROG.days.streak'),2);
});

test('старое сохранение сохраняет счётчик посещений и значки даже после перерыва',()=>{
  const g=game('2026-12-18T08:00:00Z',{days:{total:16,last:'2026-12-12',streak:3},ach:{metro:42}});
  assert.equal(g.nodes['#dayLbl'].textContent,'день 17');
  assert.equal(g.run('PROG.days.streak'),1);
  assert.equal(g.run('PROG.ach.metro'),42);
  assert.equal(g.run('clock.day'),79);
});

test('общий календарь учитывает поправку серверных часов, Новый год и смену сезона',()=>{
  const g=game('2026-12-31T20:59:30Z');
  g.run('clockOff=60000');
  g.advance(0);
  assert.equal(g.run('mskDate()'),'2027-01-01');
  assert.equal(g.nodes['#dayLbl'].textContent,'день 1');
  assert.equal(g.run('PROG.days.last'),'2027-01-01');
  assert.match(g.nodes.phone.innerHTML,/1 января, пт · 00:00/);
  assert.match(g.nodes.phone.innerHTML,/Новый год/);
  assert.equal(g.run('cityWeekday(clock.day+1)'),6);
  for(const [month,season] of [[3,'весна'],[5,'весна'],[6,'лето'],[9,'осень'],[12,'зима']]){
    g.run('zkSetTime((Date.UTC(2027,'+(month-1)+',1)-GAME_T0)/60000);updateHud()');
    assert.ok(g.nodes['#weatherLbl'].textContent.endsWith(season));
    assert.equal(g.run('cityMonthReal()'),month);
  }
});

test('если часы телефона спешат, поправка за полночь не засчитывает тот же день дважды',()=>{
  const g=game('2026-12-18T21:00:30Z',{days:{total:9,last:'2026-12-18',streak:3}});
  g.run('clockOff=-60000');
  g.advance(0);
  assert.equal(g.run('mskDate()'),'2026-12-18');
  assert.equal(g.nodes['#dayLbl'].textContent,'день 9');
  assert.match(g.nodes.phone.innerHTML,/18 декабря, пт · 23:59/);
  g.advance(30000);
  assert.equal(g.nodes['#dayLbl'].textContent,'день 10');
  assert.equal(g.run('PROG.days.streak'),4);
});

test('анонс матча в телефоне и событие на улице приходятся на одно воскресенье',()=>{
  const g=game('2026-12-20T16:00:00Z');
  assert.match(g.nodes.phone.innerHTML,/20 декабря, вс · 19:00/);
  assert.match(g.nodes.phone.innerHTML,/Ак Барс/);
  g.watch.forEach(fn=>fn());
  assert.match(g.news.at(-1),/Матч «Ак Барса»/);
});
