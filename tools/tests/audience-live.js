// node tools/tests/audience-live.js (Node 22+ с node:sqlite и зависимости server/node).
// Три клиента и настоящий сервер на случайном локальном порту, без ключей игры и внешних API.
'use strict';
const assert=require('node:assert/strict');
const {fork}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const {once}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {setTimeout:pause}=require('node:timers/promises');
const entry=require.resolve('../../server/node/server.js');
const WebSocket=require('node:module').createRequire(entry)('ws');
const VenueRoom=require('../../site/js/venue-room.js');
const rand=()=>randomBytes(8).toString('hex');

function serve(){
  // Привязать только тестовый процесс к loopback. ОС выбирает свободный порт.
  const proto=require('node:http').Server.prototype,listen=proto.listen;
  proto.listen=function(port,ready){
    return listen.call(this,0,'127.0.0.1',()=>{
      ready();
      process.send(this.address().port);
    });
  };
  process.once('disconnect',()=>process.exit(0));
  require(entry);
}

async function check(){
  require.resolve('node:sqlite');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kazan-audience-'));
  const token=randomBytes(24).toString('hex'),sockets=[];
  let child;
  try{
    // Белый список переменных исключает наследование серверных ключей из окружения.
    child=fork(__filename,['--serve'],{
      env:{NODE_PATH:process.env.NODE_PATH,SystemRoot:process.env.SystemRoot,RW_OFF:'1',
        DATA_DIR:dir,MOD_TOKEN:token,GAME_DIR:path.resolve(__dirname,'../../site')},
      stdio:['ignore','ignore','inherit','ipc'],windowsHide:true
    });
    const [port]=await Promise.race([
      once(child,'message',{signal:AbortSignal.timeout(8000)}),
      once(child,'exit').then(()=>{throw Error('Тестовый сервер не запустился');})
    ]);
    assert.ok(Number.isInteger(port)&&port>0);
    const base='http://127.0.0.1:'+port;
    const venue={kind:'bar',name:'Top Hop',x:-257.9,y:5.7};
    const room=VenueRoom.key(venue.kind,venue,venue.name);
    async function api(body,mod=false){
      const res=await fetch(base+'/api.php',{method:'POST',signal:AbortSignal.timeout(5000),
        headers:{'Content-Type':'application/json',...(mod?{'X-Mod-Token':token}:{})},body:JSON.stringify(body)});
      return res.json();
    }
    const report={a:'mod',do:'audience',days:30};
    assert.equal((await api(report)).err,'forbidden');

    async function client(prefix,test=false){
      const name=prefix+' guest '+rand().slice(0,6);
      const {token:tok}=await api({a:'login',name,pin:'467812'});
      assert.ok(tok,'Не удалось войти в тестовый аккаунт');
      const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws');
      sockets.push(ws);
      const events=[];
      ws.on('message',raw=>events.push(JSON.parse(raw)));
      async function wait(match){
        for(let i=0;i<100;i++){
          const event=events.find(match);
          if(event)return event;
          await pause(40);
        }
        throw Error('Нет ожидаемого ответа для '+prefix+' · '+match);
      }
      const send=data=>ws.send(JSON.stringify(data));
      await once(ws,'open',{signal:AbortSignal.timeout(5000)});
      send({t:'hello',id:rand(),tok,p:{n:name,x:venue.x,y:venue.y,room,b:1,ix:2,iy:3,ihx:0,ihy:1},
        analytics:{sid:rand(),test,active:true,stage:'venue',src:'web:pilot',venue:{name:venue.name,kind:venue.kind}}});
      const {pid}=await wait(m=>m.t==='hist');
      const social=(k,data)=>send({t:'social',k,...data});
      const table=fn=>wait(m=>m.t==='social'&&m.k==='table'&&m.table&&fn(m.table));
      async function dm(to,text){
        send({t:'msg',to:to.pid,text});
        await to.wait(m=>m.t==='msg'&&m.m.from===pid&&m.m.t===text);
      }
      return {pid,name,dm,social,table,wait};
    }

    const a=await client('A'),b=await client('B'),qa=await client('Q',true);
    a.social('open',{name:venue.name,mood:'meet'});
    const {table}=await a.table(t=>t.count===1);
    b.social('join',{id:table.id});
    await b.table(t=>t.count===2);
    b.social('say',{text:'marker one'});await a.table(t=>t.messages.length===1);
    a.social('say',{text:'marker two'});await b.table(t=>t.messages.length===2);
    a.social('contact',{to:b.pid});
    b.social('contact',{to:a.pid});
    await b.table(t=>t.mutual.includes(a.pid));
    await a.dm(b,'marker three');
    await b.dm(a,'marker four');
    await qa.dm(a,'marker QA');
    const stats=await api(report,true);
    assert.equal(stats.ok,1,stats.err);
    assert.equal(stats.accounts,2);
    assert.equal(stats.guests,0);
    assert.equal(stats.excluded,1);
    assert.deepEqual(stats.venues,[{label:venue.name,n:2,people:2}]);
    assert.equal(stats.messages,4);
    assert.equal(stats.meetings,1);
    assert.equal(stats.conversations,1);
    assert.equal(stats.sources.find(r=>r.src==='web:pilot')?.meeting,2);
    const output=JSON.stringify(stats);
    for(const s of ['marker',a.pid,b.pid,qa.pid,a.name,b.name,qa.name])assert.ok(!output.includes(s));
    console.log('OK · 2 аккаунта, 1 исключённый тест, 2 визита, 1 знакомство, 1 диалог, 4 сообщения.');
    // Резервный HTTP-канал. Гость входит, затем тот же аккаунт открывается
    // на другом устройстве. Первое размещение должно сохраниться.
    const id=rand(),sid=rand();
    const guest={a:'sync',id,p:{x:1,y:2},analytics:{sid,active:true,src:'web:vk_pilot',stage:'route',steps:['start']}};
    await api(guest);
    const pending=await api(report,true);
    assert.equal(pending.guests,1);
    const account=await api({a:'login',name:'HTTP '+rand(),pin:'772611'});
    assert.ok(account.token);
    await api({...guest,token:account.token});
    await api({a:'story',id,s:'startflow',st:'choice'});
    await api({a:'story',id,s:'plates',st:'start'});
    await api({...guest,id:rand(),token:account.token,analytics:{sid:rand(),active:true,src:'tg:second'}});
    const combined=await api(report,true);
    assert.deepEqual([combined.accounts,combined.guests,combined.sessions],[3,0,4]);
    assert.equal(combined.sources.find(s=>s.src==='web:vk_pilot')?.choice,1);
    assert.ok(!combined.sources.find(s=>s.src==='tg:second'));
    assert.equal(combined.stories[0].label,'Тарелочница');
    console.log('OK · HTTP, гость → вход → второе устройство, первая метка и выбор сохранены.');
  }finally{
    for(const ws of sockets)ws.terminate();
    if(child&&child.exitCode===null&&child.signalCode===null){
      const closed=once(child,'exit');
      child.kill();
      await closed;
    }
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:4});
  }
}

if(process.send&&process.argv[2]==='--serve')serve();
else check().catch(e=>{console.error(e);process.exitCode=1;});
