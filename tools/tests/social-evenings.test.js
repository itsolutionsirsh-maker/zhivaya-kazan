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
function setup(){
  let time=1000;
  const seen=new Map(),quiet=new Set();let serial=0;
  const api=create({now:()=>time,code:()=>serial++===0?fixed:serial.toString(16).padStart(16,'0'),send(id,data){if(!seen.has(id))seen.set(id,[]);seen.get(id).push(data);},
    clean:(s,n)=>String(s||'').trim().slice(0,n),canTalk:id=>!quiet.has(id)});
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

test('real WebSocket service: opening, joining, chat, seating and exit',{skip:!process.env.SOCIAL_TEST_URL},async()=>{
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
    assert.ok(!outside.seen.some(m=>m.k==='table'));
    b.send({t:'p',x:venue.x,y:venue.y,b:0});
    await wait(()=>msg(b,'table',m=>m.table===null));
    await wait(()=>msg(a,'table',m=>m.table?.messages.length===1&&m.table.count===1));
  }finally{for(const socket of clients)socket.close();}
});
