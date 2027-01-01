'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../../site/mod.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const fixture={
  ok:1,days:30,from:'2026-12-03',today:'2027-01-01',since:'2026-12-30',
  accounts:10,guests:11,sessions:30,activeSec:4140,avgSec:138,engaged:8,online:2,
  meetings:5,conversations:3,messages:19,excluded:4,d1:{n:1,base:3},d7:{n:0,base:0},
  sources:[{src:'web:vk_kazan_01',n:8,accounts:3,guests:5,start:8,choice:5,finish:3,engaged:2,meeting:1,d1:{n:1,base:2},d7:{n:0,base:0}}],
  daily:[{day:'2027-01-01',accounts:2,guests:5,sessions:11,activeSec:650},{day:'2026-12-29',accounts:0,guests:0,sessions:0,activeSec:0}],
  venues:[{label:'<b>Кофейня</b>',n:7,people:4}],stories:[{label:'Чужой двор',n:8,people:4}],
  topics:[{label:'Досуг и клубы',n:3,people:2}],exits:[{label:'В пути',n:5,people:4}]
};
const list={ok:1,reports:[],mutes:[],bans:{},online:[]};
function moderator(){
  const nodes=new Map(),requests=[],replies=[];
  const make=tag=>({
    tag,children:[],attrs:{},value:'',textContent:'',hidden:false,events:{},
    append(...parts){this.children.push(...parts);},replaceChildren(...parts){this.children=parts;},
    addEventListener(name,fn){this.events[name]=fn;},setAttribute(name,value){this.attrs[name]=value;},
    set innerHTML(value){assert.equal(value,'','Данные отчёта должны выводиться только текстом');this.children=[];}
  });
  const find=id=>{if(!nodes.has(id))nodes.set(id,make(id));return nodes.get(id);};
  const read=n=>typeof n!=='object'?String(n):[n.textContent,...n.children.map(read)].join(' ');
  const ctx=vm.createContext({
    document:{querySelector:find,createElement:make},
    localStorage:{getItem:()=>''},location:{href:'https://game.example/mod.html?preview=1#settings'},URL,
    fetch:async(url,options)=>{
      assert.equal(url,'api.php?a=mod');assert.equal(options.method,'POST');
      requests.push(JSON.parse(options.body));
      const response=replies.shift();if(response instanceof Error)throw response;
      return {json:()=>response};
    }
  });
  vm.runInContext(script,ctx);
  return {ctx,find,requests,replies,read:id=>read(find(id))};
}

test('Игроки · запрашиваем только после входа, при смене ключа скрываем отчёт',async()=>{
  const {ctx,requests,replies,read,find}=moderator();
  assert.deepEqual(requests,[]);
  replies.push({err:'forbidden'});
  await ctx.load();
  assert.equal(requests.length,1);
  assert.equal(find('#audience').hidden,true);
  replies.push(list,fixture);await ctx.load();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(requests[2],{a:'mod',do:'audience',days:30});
  assert.equal(find('#audience').hidden,false);
  assert.equal(find('#aud30').attrs['aria-pressed'],'true');
  assert.match(read('#audData'),/web:vk_kazan_01/);
  find('#tok').events.input();
  assert.equal(find('#audience').hidden,true);
  assert.ok(!read('#audData').includes('web:vk_kazan_01'));
});

test('Игроки · видны знаменатели, помеченные проверки, время, сообщения, источники и последние состояния',async()=>{
  const {ctx,read,replies}=moderator();
  replies.push(fixture);await ctx.loadAudience();
  const text=read('#audData');
  for(const s of ['Аккаунты 10','Гости 11','Сеансы 30','2 мин 18 с','1 ч 9 мин','33,3%','1 из 3',
    'Возврат на D7 —','Исключено тестовых сеансов — 4','web:vk_kazan_01','62,5%','1 из 2','50%',
    '5 3 19','01.01','10 мин 50 с','<b>Кофейня</b>','Чужой двор','Досуг и клубы','В пути'])
    assert.ok(text.includes(s),s);
  assert.match(read('#audStatus'),/30\.12\.2026/);
  assert.doesNotMatch(text,/NaN|undefined|Infinity|29\.12/);
});

test('Игроки · последний выбранный период побеждает, пустой, старый и недоступный сервер различаются',async()=>{
  const {ctx,read,replies,find,requests}=moderator();
  let finish;
  replies.push(new Promise(resolve=>{finish=resolve;}),{...fixture,sessions:0,accounts:0,guests:0,avgSec:null,sources:[],since:null,d1:{n:0,base:0}});
  const old=find('#aud7').onclick();
  await find('#aud1').onclick();
  finish(fixture);await old;
  assert.deepEqual(requests.map(r=>r.days),[7,1]);
  assert.equal(find('#aud1').attrs['aria-pressed'],'true');
  assert.doesNotMatch(read('#audData'),/web:vk_kazan_01|NaN|undefined|Infinity/);
  assert.match(read('#audData'),/В среднем —/);
  assert.match(read('#audStatus'),/Сегодня/);
  for(const [response,expected] of [[list,/версию сервера/],[{err:'no_sqlite'},/SQLite/],[new Error('offline'),/Не удалось загрузить/]]){
    replies.push(response);await ctx.loadAudience();
    assert.equal(read('#audData'),'');assert.match(read('#audStatus'),expected);
  }
});

test('Игроки · ссылка на публикацию без адреса панели, параметров и меток тестовых запусков',()=>{
  const {ctx,find}=moderator();
  for(const s of ['test','dev_1','qa-smoke','perf','playwright','e2e_x','vk_test_01','vk-autotest','Тест','test#2',
    'vk_1234567','vk_abcdef012345abcdef','r_01','st_one','ref_abc','a'.repeat(49),'a&qa=1','@example'])assert.equal(ctx.promoLink(s),'',s);
  const tag=find('#audTag');tag.value='vk_kazan_01';tag.oninput();
  assert.equal(find('#audLink').value,'https://game.example/?from=vk_kazan_01');
  assert.equal(find('#audCopy').disabled,false);
  tag.value='';tag.oninput();
  assert.equal(find('#audLink').value,'');
  assert.equal(find('#audCopy').disabled,true);
});

test('Игроки · расходы в браузере, для неполного D1 не выдаём цену, деление на ноль исключено',()=>{
  const {ctx,requests}=moderator(),row=fixture.sources[0];
  const partial=ctx.adCost(row,'1 500,50');
  assert.match(partial,/За новичка 187,56 ₽/);
  assert.match(partial,/за 3\+ мин в первый день 750,25 ₽/);
  assert.match(partial,/за возврат на D1 ждём/);
  const mature={...row,d1:{base:8,n:3}};
  assert.match(ctx.adCost(mature,'1000'),/за возврат на D1 333,33 ₽/);
  assert.match(ctx.adCost(mature,'0'),/За новичка 0 ₽/);
  const noReturn=ctx.adCost({...row,engaged:0,d1:{base:8,n:0}},'320');
  assert.match(noReturn,/3\+ мин в первый день — · за возврат на D1 —/);
  assert.doesNotMatch(ctx.adCost({n:0,engaged:0},'200'),/NaN|Infinity|₽/);
  for(const bad of ['-10','2,500.00','1e5','тест'])assert.match(ctx.adCost(row,bad),/Введите сумму/);
  assert.deepEqual(requests,[]);
});
