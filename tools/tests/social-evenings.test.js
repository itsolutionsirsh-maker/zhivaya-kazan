'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const VenueRoom=require('../../site/js/venue-room.js');
const {create,location}=require('../../server/node/social-tables.js');

const venue={kind:'bar',name:'Top Hop',x:-257.9,y:5.7};
const room=VenueRoom.key(venue.kind,venue,venue.name);
const player=(id,changes={})=>({id,account:id,name:id,room,x:venue.x,y:venue.y,...changes});
const fixed='a'.repeat(16);
function setup(options={}){
  let time=1000;
  const seen=new Map(),quiet=new Set();let serial=0;
  const api=create({now:()=>time,code:()=>serial++===0?fixed:serial.toString(16).padStart(16,'0'),send(id,data){if(!seen.has(id))seen.set(id,[]);seen.get(id).push(data);},
    clean:(s,n)=>String(s||'').trim().slice(0,n),canTalk:id=>!quiet.has(id),...options});
  const req=(p,k,d={})=>api.request(p,{k,...d});
  const last=id=>seen.get(id)?.at(-1);
  return {api,req,last,quiet,forward:ms=>{time+=ms;}};
}

test('open tables let strangers discover the venue and take separate seats',()=>{
  const {api,req,last}=setup();
  const a=player('Алия'),b=player('Руслан'),c=player('Лена',{room:null});
  assert.deepEqual(location(room,venue.name),venue);
  req(a,'open',{name:venue.name,mood:'meet'});
  assert.equal(last(a.id).table.people[0].seat,0);
  req(c,'list');
  assert.equal(last(c.id).tables[0].id,fixed);
  assert.equal(last(c.id).tables[0].people,undefined);
  req(c,'join',{id:fixed});
  assert.equal(last(c.id).e,'near');
  req(b,'join',{id:fixed});
  assert.deepEqual(last(a.id).table.people.map(p=>p.seat),[0,1]);
  assert.ok(api.seated(b.id));
});

test('invitation-only tables stay hidden until a player follows their link',()=>{
  const {req,last}=setup();
  const a=player('Алия'),b=player('Лена');
  req(a,'open',{name:venue.name,mood:'talk',private:true});
  req(b,'list',{venue:room});
  assert.deepEqual(last(b.id).tables,[]);
  assert.equal(last(b.id).here,null);
  req(b,'list',{id:fixed});
  assert.equal(last(b.id).tables[0].id,fixed);
  req(b,'join',{id:fixed});
  assert.equal(last(b.id).table.count,2);
});

test('a selected venue is included ahead of nearer results with a full list',()=>{
  const {req,last}=setup();
  const guest=player('Гость',{x:0,y:0,room:null});
  const far={kind:'club',name:'Дальний клуб',x:3000,y:0};
  const farRoom=VenueRoom.key(far.kind,far,far.name);
  req(player('Хост',{room:farRoom}),'open',{name:far.name,mood:'dance'});
  for(let n=0;n<21;n++){
    const cafe={kind:'cafe',name:'Кафе '+n,x:n,y:0};
    req(player('Хост '+n,{room:VenueRoom.key(cafe.kind,cafe,cafe.name)}),'open',{name:cafe.name,mood:'talk'});
  }
  req(guest,'list');
  assert.equal(last(guest.id).tables.length,20);
  assert.equal(last(guest.id).tables.some(t=>t.room===farRoom),false);
  req(guest,'list',{venue:farRoom});
  assert.equal(last(guest.id).tables[0].room,farRoom);
});

test('table chat stays at the table, and moderation also applies here',()=>{
  const {req,last,quiet}=setup();
  const a=player('Алия'),b=player('Руслан'),c=player('Лена');
  req(a,'open',{name:venue.name,mood:'talk'});
  req(b,'join',{id:fixed});
  req(b,'say',{text:'Привет! Кто из Казани?'});
  assert.equal(last(a.id).table.messages[0].text,'Привет! Кто из Казани?');
  assert.equal(last(c.id),undefined);
  req(b,'react',{what:'toast'});
  assert.equal(last(a.id).table.messages[1].what,'toast');
  quiet.add(b.id);
  req(b,'say',{text:'Сообщение при муте'});
  assert.equal(last(b.id).e,'unavailable');
  assert.equal(last(a.id).table.messages.length,2);
});

test('private chat suggestion is shown only when interest is mutual',()=>{
  const {req,last}=setup();
  const a=player('Алия'),b=player('Руслан'),c=player('Лена');
  req(a,'open',{name:venue.name,mood:'meet'});
  req(b,'join',{id:fixed});req(c,'join',{id:fixed});
  req(a,'contact',{to:b.id});
  assert.deepEqual(last(a.id).table.wants,[b.id]);
  assert.deepEqual(last(a.id).table.mutual,[]);
  assert.deepEqual(last(b.id).table.wants,[]);
  req(b,'contact',{to:a.id});
  assert.deepEqual(last(a.id).table.mutual,[b.id]);
  assert.deepEqual(last(b.id).table.mutual,[a.id]);
  assert.deepEqual(last(c.id).table.mutual,[]);
  req(b,'leave');
  assert.deepEqual(last(a.id).table.wants,[]);
});

test('capacity, one seat per account, host handover and expiration',()=>{
  const {req,last,api,forward}=setup();
  const a=player('Алия'),b=player('Руслан'),c=player('Лена'),d=player('Тимур'),e=player('Гость');
  req(a,'open',{name:venue.name,mood:'meet'});
  req(player('Алия с телефона',{account:a.account}),'join',{id:fixed});
  assert.equal(last('Алия с телефона').e,'device');
  for(const p of [b,c,d])req(p,'join',{id:fixed});
  req(e,'join',{id:fixed});assert.equal(last(e.id).e,'full');
  api.moved(a.id,null);assert.equal(last(b.id).table.host,b.id);
  assert.equal(last(a.id).table,null);
  req(e,'join',{id:fixed});assert.equal(last(e.id).table.people.at(-1).seat,0);
  forward(46*60*1000);api.purge();assert.equal(last(e.id).table,null);
  req(c,'list');assert.equal(last(c.id).tables.length,0);
});

test('only registered club rooms can host a dance meet',()=>{
  const {req,last}=setup(),a=player('Алия');
  req(a,'open',{name:'Другое заведение',mood:'meet'});assert.equal(last(a.id).e,'near');
  req(a,'open',{name:venue.name,mood:'dance'});assert.equal(last(a.id).e,'choice');
  const club={kind:'club',x:10,y:15,name:'Клуб'};
  req({...a,room:VenueRoom.key('club',club,club.name)},'open',{name:club.name,mood:'dance'});
  assert.equal(last(a.id).table.mood,'dance');
  assert.equal(last(a.id).table.cap,4);
});

function seated(kind='bar',options={}){
  const ctx=setup(options);
  const who=id=>player(id,{room:VenueRoom.key(kind,venue,venue.name)});
  ctx.req(who('a'),'open',{name:venue.name,mood:'talk'});
  for(const id of ['b','c','d'])ctx.req(who(id),'join',{id:fixed});
  const play=(id,action,round,value)=>ctx.req(who(id),'duet',{id:fixed,action,round,value});
  const state=id=>ctx.last(id).table.duet;
  return {...ctx,play,state};
}

test('duet needs two opt-ins, acknowledges picks privately and reveals both together',()=>{
  const {req,play,state,last}=seated();
  play('a','ready');play('a','ready');
  assert.deepEqual(state('a'),{phase:'waiting',waiting:0,remaining:90});
  assert.deepEqual(state('b'),{phase:'idle',waiting:1});
  play('b','ready');
  const {round}=state('b');
  assert.ok(round);
  assert.deepEqual(state('b'),{phase:'playing',waiting:0,other:'a',round,remaining:120});
  const partner=last('b'),bystander=last('c');
  play('a','pick',round,0);play('a','pick',round,1);
  assert.equal(state('a').mine,0);
  assert.equal(last('b'),partner);assert.equal(last('c'),bystander);
  req(player('d'),'say',{text:'Привет'});
  assert.deepEqual(state('b'),partner.table.duet);
  assert.deepEqual(state('c'),{phase:'idle',waiting:0});
  play('b','pick',round,2);
  const {tale}=state('a');
  assert.ok(Number.isInteger(tale)&&tale>=0&&tale<6);
  assert.deepEqual(state('a'),{phase:'result',waiting:0,other:'b',round,mine:0,theirs:2,tale,remaining:210});
  assert.deepEqual(state('b'),{phase:'result',waiting:0,other:'a',round,mine:2,theirs:0,tale,remaining:210});
  assert.ok(!JSON.stringify(last('c')).includes(round));
  req(player('x'),'list');
  assert.ok(!('duet' in last('x').tables[0]));
  play('a','done',round);
  assert.equal(state('a').phase,'idle');assert.equal(state('b').phase,'result');
  play('a','ready');play('c','ready');play('b','done',round);
  assert.equal(state('a').other,'c');
});

test('two club duets are isolated, cannot play for each other and cancel independently',()=>{
  const {play,state}=seated('club');
  for(const id of ['b','d','c','a'])play(id,'ready');
  const x=state('b').round,y=state('c').round;
  assert.notEqual(x,y);assert.equal(state('b').other,'d');assert.equal(state('a').other,'c');
  play('a','pick',x,2);play('c','cancel',x);
  assert.equal(state('a').mine,undefined);
  play('d','pick',x,2);play('b','cancel',x);
  assert.equal(state('d').phase,'idle');assert.equal(state('b').phase,'idle');
  play('c','pick',y,1);play('a','pick',y,1);
  assert.equal(state('a').theirs,1);assert.equal(state('c').theirs,1);
  assert.deepEqual(state('d'),{phase:'idle',waiting:0});
});

test('duet rejects the wrong venue, user, table, round or answer',()=>{
  const cafe=seated('cafe');
  assert.equal(cafe.state('a'),undefined);cafe.play('a','ready');
  assert.equal(cafe.last('a').e,'choice');
  const {req,last,play,state}=seated();
  for(const [changes,e] of [[{room:null},'near'],[{account:null},'account'],[{account:'b'},'account']]){
    req(player('a',changes),'duet',{id:fixed,action:'ready'});
    assert.equal(last('a').e,e);
  }
  req(player('a'),'duet',{id:'elsewhere',action:'ready'});
  assert.equal(last('a').e,'choice');
  play('b','ready');assert.equal(state('b').phase,'waiting');
  play('a','ready');
  const {round}=state('a');
  play('b','cancel');play('b','pick',undefined,2);
  for(const bad of [null,'1',true,1.5,-1,3,{}])play('a','pick',round,bad);
  assert.equal(state('a').mine,undefined);assert.equal(state('b').mine,undefined);
  play('b','cancel',round);play('a','ready');play('b','ready');
  play('b','pick',round,2);play('a','cancel',round);
  assert.notEqual(state('b').round,round);
  assert.equal(state('b').phase,'playing');assert.equal(state('b').mine,undefined);
});

test('duet filters blocks and cooldowns in either direction and pairs the oldest eligible seats',()=>{
  const blocked=new Set(['ba']),cooldown=new Set(['ca','bc']);
  const {play,state,api}=seated('bar',{hidden:(a,b)=>blocked.has(a+b),denied:(a,b)=>cooldown.has(a+b)});
  play('c','ready');play('a','ready');play('b','ready');
  assert.equal(state('a').waiting,0);assert.equal(state('c').waiting,0);
  assert.equal(state('d').waiting,3);
  play('d','ready');assert.equal(state('d').other,'c');
  play('c','pick',state('c').round,1);
  blocked.add('dc');api.refresh('d');
  assert.equal(state('c').phase,'idle');assert.equal(state('d').phase,'idle');
  assert.equal(state('c').mine,undefined);
  play('d','ready');assert.equal(state('d').other,'a');
  const {round}=state('d');
  play('a','pick',round,0);cooldown.add('ad');play('d','pick',round,1);
  assert.equal(state('d').phase,'idle');assert.equal(state('a').phase,'idle');
});

test('duet drops an absent or quiet partner, expires all phases and resists late picks',()=>{
  const {api,play,state,forward,quiet}=seated();
  play('a','ready');play('a','cancel');assert.equal(state('a').phase,'idle');
  play('a','ready');forward(90_000);api.purge();
  assert.equal(state('a').phase,'idle');
  play('a','ready');play('b','ready');const {round}=state('a');
  play('a','pick',round,0);forward(120_000);play('b','pick',round,0);
  assert.equal(state('a').phase,'idle');assert.equal(state('b').phase,'idle');
  play('a','ready');play('b','ready');quiet.add('a');api.purge();
  assert.equal(state('b').phase,'idle');
  play('c','ready');play('b','ready');api.moved('c',null);
  assert.equal(state('b').phase,'idle');
  play('d','ready');play('b','ready');const next=state('d').round;
  play('d','pick',next,0);play('b','pick',next,0);
  forward(210_000);api.purge();assert.equal(state('d').phase,'idle');assert.equal(state('b').phase,'idle');
});

test('real WebSocket service: opening, joining, chat, duet, seating and exit',{skip:!process.env.SOCIAL_TEST_URL},async()=>{
  const ws=require('ws'),url=new URL(process.env.SOCIAL_TEST_URL),clients=[];
  assert.equal(url.hostname,'127.0.0.1');
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  async function wait(fn){
    for(let i=0;i<60;i++){const value=fn();if(value)return value;await sleep(60);}
    throw Error('Timed out waiting for social evening');
  }
  async function connect(i,roomId,auth){
    const name=String.fromCharCode(65+i)+' тест '+randomBytes(3).toString('hex');
    let tok;
    if(auth){
      const res=await fetch(new URL('/api.php',url),{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({a:'login',name,pin:'513279'})});
      const result=await res.json();assert.ok(result.token,JSON.stringify(result));tok=result.token;
    }
    const socket=new ws(new URL('/ws',url).href.replace(/^http/,'ws'));
    const seen=[];clients.push(socket);
    socket.on('message',raw=>seen.push(JSON.parse(raw)));
    await wait(()=>socket.readyState===1);
    const send=(obj)=>socket.send(JSON.stringify(obj));
    send({t:'hello',id:randomBytes(8).toString('hex'),tok,p:{n:name,x:venue.x,y:venue.y,room:roomId,b:roomId?1:0,ix:2,iy:3,ihx:0,ihy:1}});
    const hello=await wait(()=>seen.find(m=>m.t==='hist'));
    return {pid:hello.pid,send,seen,social:(k,data={})=>send({t:'social',k,...data})};
  }
  const msg=(c,k,fn=()=>true)=>c.seen.find(m=>m.t==='social'&&m.k===k&&fn(m));
  try{
    const a=await connect(0,room,true),b=await connect(1,room,true),outside=await connect(2,null,false);
    a.social('open',{name:venue.name,mood:'meet'});
    const {table}=await wait(()=>msg(a,'table'));
    outside.social('list');
    assert.equal((await wait(()=>msg(outside,'list'))).tables[0].id,table.id);
    outside.social('join',{id:table.id});assert.equal((await wait(()=>msg(outside,'error'))).e,'account');
    b.social('join',{id:table.id});
    assert.equal((await wait(()=>msg(b,'table'))).table.count,2);
    b.social('say',{text:'Привет из Казани!'});
    await wait(()=>msg(a,'table',m=>m.table?.messages.some(x=>x.text==='Привет из Казани!')));
    await wait(()=>a.seen.some(m=>m.t==='w'&&m.p?.some(p=>p[6]===room&&p[11]===1)));
    const duet=(client,action,round,value)=>client.social('duet',{action,id:table.id,round,value});
    const receive=async(client,check)=>(await wait(()=>msg(client,'table',m=>m.table?.duet&&check(m.table.duet)))).table.duet;
    duet(a,'ready');duet(b,'ready');
    const {round}=await receive(a,d=>d.phase==='playing');
    duet(a,'pick',round,0);
    await receive(a,d=>d.mine===0);
    assert.equal(msg(b,'table',m=>m.table?.duet?.theirs!=null),undefined);
    duet(b,'pick',round,1);
    assert.equal((await receive(a,d=>d.phase==='result')).theirs,1);
    assert.equal((await receive(b,d=>d.phase==='result')).theirs,0);
    assert.ok(!outside.seen.some(m=>m.k==='table'));
    b.send({t:'p',x:venue.x,y:venue.y,b:0});
    await wait(()=>msg(b,'table',m=>m.table===null));
    await wait(()=>msg(a,'table',m=>m.table?.messages.length===1&&m.table.count===1));
  }finally{for(const socket of clients)socket.close();}
});
