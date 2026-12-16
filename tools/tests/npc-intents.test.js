const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../../site/js/companion.js'),'utf8');
function city(){
  const c=vm.createContext({
    $:()=>({addEventListener(){}}),Image:class{},world:{pois:[
      {n:'Штофъ',t:'bar',x:0,y:2},{n:'ReLab',t:'bar',x:40,y:20},
      {n:'Сказка',t:'cafe',x:28,y:0},{n:'Казанское ашханэ Дом чая',t:'cafe',x:35,y:0}
    ],squares:[]},player:{x:0,y:0},interior:null,chatNpc:null,guestHomeOk:()=>true,
    qName:n=>'«'+n+'»',dist:(a,b,x,y)=>Math.hypot(a-x,b-y),
    w:{x:0,y:0,p:{name:'Алия',female:true,age:26,memory:[]},role:'resident'}
  });
  c.window=c;vm.runInContext(source,c);
  const run=s=>vm.runInContext(s,c);
  return {c,run,say:text=>c.scriptedThink(c.w,text),guard:(text,action,place='',reply='Иду!')=>c.npcTurnAction(c.w,text,{action,place,reply})};
}

test('named invitations use the requested nearby place; unknown names never select a neighbour',()=>{
  const {say,guard}=city();
  assert.equal(say('Пойдём в бар ReLab?').place,'ReLab');
  assert.equal(say('Ты пойдёшь со мной в ReLab?').place,'ReLab');
  assert.equal(say('Пойдём в «Сказку»?').place,'Сказка');
  assert.equal(say('Пойдём в Дом чая?').place,'Казанское ашханэ Дом чая');
  assert.equal(say('Пойдём в бар «Пятый угол»').action,'none');
  assert.equal(guard('Пойдём в ReLab?','go','Штофъ').action,'none');
  assert.equal(guard('Пойдём в ReLab?','go','ReLab').action,'go');
  assert.equal(guard('Пойдём в ReLab?','go','ReLab','Не могу, я занята.').action,'none');
});

test('questions, future plans and incidental words cannot initiate a walk',()=>{
  const {say,guard}=city();
  for(const text of ['Покажи, где бар','Пока работаю','Ты любишь бары?','Как пройти в Сказку?','Не пойду в бар','Если пойдём в бар, когда лучше?','Давай поговорим о кофе','Пойдём завтра в бар?','Почему ты выбрала эту работу?']){
    assert.ok(!['go','follow','home'].includes(say(text).action),text);
    assert.ok(!['go','follow','home'].includes(guard(text,'go','Штофъ').action),text);
  }
  assert.equal(say('Покажи дорогу в бар').action,'none');
  assert.match(say('Где бар?').reply,/Штофъ/);
  assert.equal(say('Пока!').action,'stop');
  assert.equal(say('Остановись').action,'stop');
  assert.equal(guard('Остановись','none','','Хорошо').action,'stop');
  assert.equal(say('Привет, почему ты решила остаться в Казани?').sure,false);
  assert.equal(say('Где ты впервые попробовала кофе и почему запомнила это место?').sure,false);
});

test('a different outing is a new decision even after a route offer',()=>{
  const {c,say}=city();
  c.w.folk='caliya';
  c.w.p.memory.push({role:'assistant',content:say('Где бар?').reply});
  const yes=say('Да');
  assert.equal(yes.place,'Штофъ');assert.equal(yes.sure,true);
  const next=say('Алия, пойдём в кафе?');
  assert.equal(next.place,'Сказка');assert.equal(next.sure,false);
});

test('returning residents greet by name without a new introduction or model request',()=>{
  const {c,say}=city();c.player.name='Лейла';
  assert.match(say('Привет').reply,/Я Алия/);
  c.w.p.memory.push({role:'assistant',content:'Увидимся завтра!'});
  const back=say('Привет');
  assert.match(back.reply,/Лейла/);assert.doesNotMatch(back.reply,/Я Алия/);assert.equal(back.sure,true);
  c.w.p.memory.push({role:'assistant',content:back.reply});
  assert.notEqual(say('Привет').reply,back.reply);
  c.w.p.memory=[];c.folkOf=()=>({met:2});
  assert.match(say('Привет').reply,/Лейла/);
});

test('only an adjacent invitation can be accepted by да',()=>{
  const {c,say,guard}=city();
  const turn=(role,content)=>({role,content});
  c.w.p.memory=[turn('assistant','Рядом «ReLab». Хочешь, покажу дорогу?'),turn('user','Да')];
  assert.equal(say('Да').place,'ReLab');
  assert.equal(guard('Да','go','ReLab').action,'go');
  c.w.p.memory.splice(1,0,turn('user','Как настроение?'),turn('assistant','Нормально, а у тебя?'));
  assert.equal(say('Да').action,'none');
  assert.equal(guard('Да','go','ReLab').action,'none');
  c.w.p.memory=[turn('assistant','Кофе люблю. А ты?'),turn('user','Да')];
  assert.equal(say('Да').action,'none');
});

test('rendered model commands need a current invitation and never inherit an old home offer',()=>{
  const {c,run,say}=city();
  c.w.p.memory=[{role:'user',content:'У меня дома сломался кран'},{role:'assistant',content:'Понятно'},{role:'user',content:'Ты любишь театр?'}];
  assert.equal(c.homeDeal(c.w,'Пойду!',{action:'go'}),false);
  assert.equal(c.applyNpcAction(c.w,{action:'go',place:'ReLab',reply:'Пойду!'}),null);
  assert.equal(run('companion'),null);
  c.w.p.homeOffer=true;c.noteHomeOffer(c.w,'Люблю!',{action:'none'});assert.equal(c.w.p.homeOffer,false);
  c.w.p.memory=[{role:'user',content:'Пойдём ко мне домой, поможешь с краном?'}];
  assert.equal(say(c.w.p.memory[0].content).action,'follow');
  assert.equal(c.homeDeal(c.w,'Сегодня не могу.',{action:'none'}),false);
  c.w.p.age=16;assert.equal(say(c.w.p.memory[0].content).action,'none');
  assert.equal(say('Пойдём в ReLab?').action,'none');
  assert.equal(say('Пойдём в Сказку выпить пива?').action,'none');
  assert.equal(say('Пойдём в Сказку?').action,'go');
  c.w.p.age=25;c.w.role='police';assert.equal(say('Пойдём в бар?').action,'none');
});

test('café, hotel and home describe their own setting and actual order',()=>{
  const {c,run}=city();
  run("companion={w,arrived:true};const seated={p:w.p,companionOf:w,isInterior:true,seated:true,tableF:{ordered:'чай и губадия'}};interior={kind:'cafe',name:'Сказка',furn:[]}");
  const table=run('companionContext(seated)');assert.match(table,/Сказка/);assert.match(table,/чай и губадия/);assert.doesNotMatch(table,/дома|диван/);
  assert.match(run("scriptedThink(seated,'Что мы заказали?').reply"),/губадия/);
  c.interior={kind:'hotelroom',name:'Гостиница',furn:[]};assert.match(run('companionContext(seated)'),/номере гостиницы/);
  c.interior={kind:'home',name:'Ваша квартира',furn:[]};assert.match(run('companionContext(seated)'),/квартире/);
});
