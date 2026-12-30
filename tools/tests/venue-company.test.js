'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {scenario,cast}=require('../../site/js/venue-company.js');
const CityPulse=require('../../site/js/city-pulse.js');
const source=fs.readFileSync(require.resolve('../../site/js/venue-company.js'),'utf8');
function guest(name,x){
  return {p:{name,memory:[],trait:'скептик'},x,y:6,seated:true,role:'resident',isInterior:true};
}
function fixture(kind='cafe'){
  const a=guest('Марат',4),b=guest('Диляра',6),calls=[],room='roomA';
  const it={kind,room,npcs:[a,b],ox:0,oy:100,iz:15};
  const el=()=>({style:{},offsetWidth:200,offsetHeight:130,setAttribute(){},append(...children){this.children=children;}});
  const body=el(),ctx={
    document:{body,createElement:el,querySelector:()=>null},scene:'interior',interior:it,player:{ix:4,iy:2,inside:true,state:'ok'},
    myPid:()=>'self',sharedRoomId:()=>ctx.interior?.room,chatNpc:null,
    clock:{day:1},cityHour:()=>21,innerWidth:390,innerHeight:844,
    SIT:{queue:[],card:null},Net:{mode:'ws',pid:'self',peers:[]},acct:{},
    defWatch:fn=>ctx.tick=fn,sitCard:o=>ctx.SIT.card=o,closeSitCard:s=>{if(ctx.SIT.card?.s===s)ctx.SIT.card=null;},
    setHint:t=>calls.push(['hint',t]),CityPulse:{...CityPulse,openNearbyModal:()=>calls.push('nearby')},
    socialEvenings:{seated:()=>false,available:()=>true,canPreview:()=>kind==='cafe',openCompany:p=>{calls.push(p);return true;},open:()=>calls.push('open')}
  };
  ctx.window=ctx;vm.runInNewContext(source,ctx);
  const bubble=body.children[0],button=bubble.children[2];
  const run=(secs=7)=>{for(let i=0;i<secs*4;i++)ctx.tick(.25);};
  const pick=i=>{const card=ctx.SIT.card;ctx.SIT.card=null;card.choices[i].run();};
  const peer=(id='guest',here=room)=>({peer:id,presence:{room:here,ix:3,iy:2}});
  const join=()=>{run();assert.equal(bubble.hidden,false);button.onclick();assert.ok(ctx.SIT.card);};
  return {ctx,bubble,button,run,join,pick,a,b,peer,calls};
}

test('У гостей своя тема в зависимости от заведения, времени и характера',()=>{
  const p=guest('Марат',2).p;
  const cafe=h=>scenario('cafe',h,p);
  assert.notEqual(cafe(9),cafe(14));
  assert.notEqual(cafe(14),cafe(23));
  assert.notEqual(cafe(14),scenario('cafe',14,{trait:'мечтатель'}));
  assert.notEqual(scenario('club',23,p),scenario('bar',23,p));
  const busy=guest('Друг',5);busy.residentMeet='host';
  assert.equal(cast({npcs:[guest('Гость',6),busy]}),null);
});

test('Локальная беседа по согласию, выбор меняет ответ. Жители не попадают в список игроков',()=>{
  const answers=[];
  for(const i of [0,1]){
    const {join,pick,a,calls,ctx,bubble,run}=fixture('club');
    run(2);assert.match(bubble.children[0].textContent,/Марат/);assert.equal(ctx.SIT.card,null);
    run(4);assert.match(bubble.children[0].textContent,/Диляра/);assert.equal(a.p.memory.length,0);
    join();pick(i);
    assert.equal(ctx.SIT.card.choices.length,1);
    answers.push(a.p.memory[2].content);
    assert.equal(a.p.memory[2].content,ctx.SIT.card.text);
    pick(0);run(30);
    assert.equal(bubble.hidden,true);assert.deepEqual(calls,[]);
  }
  assert.notEqual(...answers);
});

test('Участников за другим столом не выдумываем. Себя, другой зал и блокировку исключаем',()=>{
  const {ctx,peer,join,pick,calls}=fixture();
  ctx.Net.peers=[peer('self'),peer('distant','other'),{...peer('hidden'),blocked:true}];
  join();pick(0);
  assert.equal(ctx.SIT.card.choices.length,1);assert.deepEqual(calls,[]);
});

test('Когда гость вышел из комнаты, переход отменяется, старое предложение не действует',()=>{
  const {ctx,peer,join,pick,calls}=fixture();
  ctx.Net.peers=[peer()];join();pick(1);
  assert.equal(ctx.SIT.card.choices.length,3);
  ctx.Net.peers=[];pick(1);
  assert.equal(calls.length,1);assert.equal(calls[0][0],'hint');
});

test('Приглашение к игрокам только открывает предпросмотр, без автопосадки и сообщений',()=>{
  for(const kind of ['bar','cafe','club']){
    const {ctx,peer,join,pick,calls}=fixture(kind);
    ctx.Net.peers=[peer()];join();pick(0);
    assert.deepEqual(calls,[]);pick(1);
    assert.equal(calls.length,1);
    if(kind==='cafe'){
      assert.equal(calls[0].valid(),true);
      ctx.interior=null;assert.equal(calls[0].valid(),false);
    }else assert.equal(calls[0],'open');
  }
});
test('Сценка не мешает личному приглашению, диалогу и карточке другой ситуации',()=>{
  const {ctx,run,bubble,join,a}=fixture();
  a.residentMeet='host';run();assert.equal(bubble.hidden,true);
  delete a.residentMeet;ctx.chatNpc=a;run();assert.equal(bubble.hidden,true);
  ctx.chatNpc=null;ctx.SIT.card={};run();assert.equal(bubble.hidden,true);
  ctx.SIT.card=null;join();
  ctx.scene='city';run();assert.equal(ctx.SIT.card,null);
  assert.equal(a.p.memory.length,0);
});
test('Сцена не прерывает танец, закрытие клуба и реальные предупреждения',()=>{
  const {ctx,run,bubble}=fixture('club');
  ctx.clubShift=()=>({open:false});run();assert.equal(bubble.hidden,true);
  ctx.clubShift=()=>({open:true});ctx.interior.clubWalk=true;
  run();assert.equal(bubble.hidden,true);
  ctx.interior.clubWalk=false;ctx.rwAlertOn=()=>true;
  run();assert.equal(bubble.hidden,true);
  ctx.rwAlertOn=()=>false;run();assert.equal(bubble.hidden,false);
  ctx.rwAlertOn=()=>true;run();assert.equal(bubble.hidden,true);
});
