// Actual classic scripts with isolated per-tab stores, synthetic launch data and a stub API.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto').webcrypto;
const script=name=>fs.readFileSync(path.join(__dirname,'../../site/js',name+'.js'),'utf8');
const net=script('net'),tg=script('tg');
function store(){
  const entries=new Map();
  return {getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,String(v)),removeItem:k=>entries.delete(k)};
}
function element(){
  return {children:[],dataset:{},hidden:false,append(a){this.children.push(a);},addEventListener(){},
    querySelector(){return this.children.find(x=>Object.hasOwn(x.dataset,'tgwLink'));}};
}
function page({hash='',sdk=null,local=store(),session=store(),navigation='navigate',request}={}){
  const calls=[],scripts=[],windowEvents={},docEvents={},elements={'#acctMsg':element(),'#shopAfter':element()};
  const doc={hidden:false,readyState:'complete',documentElement:{classList:{add(){}}},head:{append:s=>scripts.push(s)},
    querySelectorAll:()=>[],getElementById:id=>elements['#'+id],createElement:element,addEventListener:(k,fn)=>{docEvents[k]=fn;}};
  const g={document:doc,performance:{getEntriesByType:()=>[{type:navigation}]},Telegram:sdk&&{WebApp:sdk},
    URLSearchParams,URL,TextEncoder,crypto,localStorage:local,sessionStorage:session,location:{hash,search:'',reload(){g.reloads++;}},
    addEventListener:(k,fn)=>{windowEvents[k]=fn;},$:s=>elements[s]||null,open:()=>null,
    setInterval(){},setTimeout(){},clearTimeout(){},paySync(){g.paints++;},reloads:0,paints:0,
    fetch:async(_,init)=>{const body=JSON.parse(init.body);calls.push(body);return {json:()=>request(body)};}};
  g.window=g;const ctx=vm.createContext(g);
  const run=s=>vm.runInContext(s,ctx);
  run(net);run(tg);
  return {g,run,calls,scripts,session,local,docEvents,windowEvents,elements};
}
const raw=new URLSearchParams({user:JSON.stringify({id:12345,first_name:'Тест'}),auth_date:'123',hash:'fixture'}).toString();
const hash='#'+new URLSearchParams({tgWebAppData:raw,tgWebAppVersion:'8.1'}).toString();
const login={ok:1,tg:true,token:'signed-fixture',name:'Тест',created:true};
const challenge={ok:1,poll:'pollFixture00000001',link:'https://t.me/fixture_bot?start=login_fixtureCode',ttl:300};

test('one Mini App session for an immediate shop open and slow SDK; raw data stays intact',async()=>{
  const p=page({hash,request:()=>({...login})});
  const a=p.g.zkTg.ensureSession(),b=p.g.zkTg.ensureSession();
  assert.equal(a,b);assert.equal(await a,true);assert.equal(await p.g.zkTg.ensureSession(),true);
  assert.equal(p.calls.length,1);assert.equal(p.calls[0].a,'tglogin');assert.equal(p.calls[0].initData,raw);
  assert.equal(p.run('acct.tgId'),'12345');assert.ok(p.g.paints>0);
});
test('preloaded SDK without URL markers works; rejected data stays unauthenticated and supports retry',async()=>{
  let valid=false;
  const p=page({sdk:{initData:raw,initDataUnsafe:{user:{id:99}}},request:()=>valid?{...login}:{err:'tg_bad'}});
  assert.equal(await p.g.zkTg.ensureSession(),false);assert.equal(p.run('acct'),null);
  valid=true;assert.equal(await p.g.zkTg.ensureSession(),true);assert.equal(p.run('acct.tgId'),'12345');
});
test('a different cached web player cannot sync or pay during Mini App login; their revision cannot override the server',async()=>{
  const local=store();local.setItem('zk.acct',JSON.stringify({name:'Другой',token:'old'}));local.setItem('zk.syncRev','9000');
  local.setItem('zk.photos','["old"]');local.setItem('zk.errand','{"old":1}');
  const p=page({hash,local,request:()=>({...login,created:false,updated:12,state:{t:3,money:70}})});
  assert.equal(p.run('acct'),null);await p.run('acctSyncOnBoot()');assert.equal(await p.g.zkTg.ensureSession(),false);
  assert.equal(p.g.reloads,1);assert.equal(local.getItem('zk.syncRev'),'12');assert.equal(JSON.parse(local.getItem('zk.state')).money,70);
  assert.equal(local.getItem('zk.photos'),null);assert.equal(local.getItem('zk.errand'),null);
  assert.deepEqual(p.calls.map(c=>c.a),['tglogin']);
});
test('same signed launch rechecks stored token; expired token falls back to signed data',async()=>{
  const p=page({hash,request:()=>({...login})});assert.equal(await p.g.zkTg.ensureSession(),true);
  for(const valid of [true,false]){
    const restored=page({hash,local:p.local,session:p.session,navigation:'reload',request:b=>b.a==='load'?
      valid?{ok:1,tg:true,name:login.name}:{err:'auth'}:{...login}});
    assert.equal(await restored.g.zkTg.ensureSession(),true);
    assert.deepEqual(restored.calls.map(c=>c.a),valid?['load']:['load','tglogin']);
  }
});
test('a normal site navigation stays web even after a previous Mini App; no signed launch means no account',async()=>{
  const session=store();session.setItem('zk.tgMini','1');
  const web=page({session});assert.equal(web.g.zkTg,undefined);
  assert.equal(page({session,navigation:'reload'}).g.zkTg,undefined);
  const mini=page({hash:'#tgWebAppPlatform=android'});mini.scripts[0].onerror();
  assert.equal(await mini.g.zkTg.ensureSession(),false);assert.equal(mini.g.zkTg.state,'nodata');assert.equal(mini.calls.length,0);
});
test('blocked browser popup has a manual link; same tab resumes one pending bot confirmation after reload',async()=>{
  const p=page({request:()=>challenge});
  await Promise.all([p.run('acctTgStart()'),p.run('acctTgStart()')]);
  assert.deepEqual(p.calls.map(c=>c.a),['tgweb']);assert.equal(p.elements['#shopAfter'].children[0].href,challenge.link);
  let answer;const restored=page({local:p.local,session:p.session,request:()=>new Promise(resolve=>{answer=resolve;})});
  restored.windowEvents.pageshow();restored.docEvents.visibilitychange();await new Promise(setImmediate);assert.equal(restored.calls.length,1);
  answer({...login,tgId:'12345'});await new Promise(setImmediate);
  assert.equal(restored.run('acct.token'),login.token);assert.equal(p.session.getItem('zk.tgWebPending'),null);assert.ok(restored.g.paints>0);
});
test('expired, declined and unrelated browser sessions cannot resume a checkout login',async()=>{
  const p=page({request:()=>challenge});await p.run('acctTgStart()');
  const unrelated=page();unrelated.windowEvents.pageshow();assert.deepEqual(unrelated.calls,[]);
  const denied=page({session:p.session,request:()=>({err:'denied'})});denied.windowEvents.pageshow();await new Promise(setImmediate);
  assert.equal(denied.run('acct'),null);assert.equal(p.session.getItem('zk.tgWebPending'),null);
  p.session.setItem('zk.tgWebPending',JSON.stringify({...challenge,until:Date.now()-1}));
  const expired=page({session:p.session});expired.windowEvents.pageshow();assert.equal(expired.calls.length,0);
  assert.equal(expired.session.getItem('zk.tgWebPending'),null);
});
test('a late web boot error cannot clear a newly selected account',async()=>{
  const local=store();local.setItem('zk.acct',JSON.stringify({token:'old'}));
  let answer;const p=page({local,request:()=>new Promise(resolve=>{answer=resolve;})});
  const pending=p.run('acctSyncOnBoot()');p.run("acct={token:'current'}");await new Promise(setImmediate);answer({err:'auth'});await pending;
  assert.equal(p.run('acct.token'),'current');
});

test('wrong PIN returns focus to the PIN field for a retry',async()=>{
  const p=page({request:()=>({err:'wrong_pin'})});
  let focused=false;
  p.elements['#acctPin']={focus(){focused=true;}};
  await p.run("acctLogin('Алия','1234')");
  assert.equal(focused,true);
  assert.match(p.elements['#acctMsg'].textContent,/Неверный PIN/);
  assert.equal(p.run('acct'),null);
});

test('switching away from PIN ignores its late success',async()=>{
  let release;
  const p=page({request:()=>new Promise(resolve=>{release=resolve;})});
  const pending=p.run("acctLogin('Алия','1234')");
  await new Promise(setImmediate);
  p.run('pinAttempt++');
  release({...login,tg:false});
  await pending;
  assert.equal(p.run('acct'),null);
  assert.equal(p.local.getItem('zk.acct'),null);
  assert.equal(p.g.reloads,0);
});

test('cancelling while the bot confirmation is in flight ignores its late success',async()=>{
  let release;
  const p=page({request:b=>b.a==='tgweb'?challenge:new Promise(resolve=>{release=resolve;})});
  await p.run('acctTgStart()');
  const pending=p.run('tgwPoll()');
  await new Promise(setImmediate);
  p.run('tgwClear()');
  release({...login,tgId:'12345'});
  await pending;
  assert.deepEqual(p.calls.map(c=>c.a),['tgweb','tgwebpoll']);
  assert.equal(p.run('acct'),null);
  assert.equal(p.local.getItem('zk.acct'),null);
  assert.equal(p.session.getItem('zk.tgWebPending'),null);
});

test('cancelling before a bot challenge arrives never opens the bot or resumes polling',async()=>{
  let release;const visits=[];
  const p=page({request:()=>new Promise(resolve=>{release=resolve;})});
  const tab={closed:false,document:{body:{}},location:{replace:url=>visits.push(url)},close(){this.closed=true;}};
  p.g.open=url=>{visits.push(url);return tab;};
  const pending=p.run('acctTgStart()');
  await new Promise(setImmediate);
  p.run('tgwClear()');
  release(challenge);
  await pending;
  p.windowEvents.pageshow();
  assert.deepEqual(visits,['about:blank']);
  assert.equal(tab.closed,true);
  assert.equal(p.run('TGW.poll'),null);
  assert.equal(p.session.getItem('zk.tgWebPending'),null);
  assert.deepEqual(p.calls.map(c=>c.a),['tgweb']);
});

test('early login cannot save the starting purse as a spend before loadState',async()=>{
  const local=store();local.setItem('zk.state',JSON.stringify({money:50000}));
  const p=page({local,request:()=>({...login})});
  p.run("let gameStarted=false; acct={token:'early'}; Net.syncReady=true; let spent=0; function walletOut(){spent+=20000-50000;} function saveState(){localStorage.setItem('zk.state','{}');}");
  await p.run('acctSave()');
  assert.equal(p.run('acctSnapshot()'),null);
  assert.equal(p.run('spent'),0);assert.equal(p.calls.length,0);
  assert.equal(JSON.parse(local.getItem('zk.state')).money,50000);
  assert.ok(p.run('gameStarted=true; acctSnapshot()'));
});
