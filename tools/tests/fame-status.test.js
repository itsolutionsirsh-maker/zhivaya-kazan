'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const fame=require('../../site/js/fame.js');
const {goalOpen}=require('../../site/js/objectives.js');
const VenueRoom=require('../../site/js/venue-room');
const SocialTables=require('../../server/node/social-tables');
const Contacts=require('../../server/node/contacts');

function server(){
  let time=100;const timers=[];
  const s={VenueRoom,SocialTables,Contacts,path,DATA:path.join(require('node:os').tmpdir(),require('node:crypto').randomUUID()),Map,Set,Math,JSON,Number,now:()=>time,
    setInterval:fn=>{timers.push(fn);return {unref(){}};},
    VIEW_R:350,VIEW_K:80,VIEW_K_CROWD:50,NEAR_R:120,CELL:50,Mod:{clean:s=>s,name:s=>s},clean:(s,n)=>String(s).slice(0,n),
    modBlocked:()=>false,modMuted:()=>false,allow:()=>true,barSend:()=>{},rolePl:p=>p,roles:{moved:()=>[],gone:()=>[],onShift:()=>false},
    taxiSend:()=>{},taxiPl:p=>p,taxi:{moved:()=>[],gone:()=>[]},process:{hrtime:{bigint:()=>0n}},stats:{tickMs:0},wsSend(){}};
  vm.createContext(s);
  const source=read('server/node/server.js');
  s.Signals=require('../../server/node/activity-signals');
  s.audience=require('../../server/node/audience').create();
  vm.runInContext(source.slice(source.indexOf('const players=new Map()'),source.indexOf('// ---------- чат ----------')),s);
  return {s,add:(id,p)=>{const a=s.addPlayer(id,{readyState:1,close(){}});s.setPresence(a,p);return a;}};
}

test('fame from either save is kept, and both stores then match',()=>{
  const prev={player:global.player,PROG:global.PROG,progSave:global.progSave,addEvent:global.addEvent};
  const saved=[];const events=[];
  global.player={fame:4};global.PROG={fame:11};global.progSave=()=>saved.push(global.PROG.fame);global.addEvent=(t)=>events.push(t);
  try{
    assert.equal(fame.merge(4,11),11);
    assert.equal(fame.merge(undefined,7),7);
    assert.equal(fame.merge('9',4),9);
    assert.equal(fame.merge(-3,2),2);
    assert.equal(fame.merge(NaN,5),5);
    assert.equal(fame.merge(1e9,3),1000000);
    assert.equal(fame.unify(),11);
    assert.equal(global.player.fame,11);
    assert.equal(global.PROG.fame,11);
    assert.equal(fame.add(5,'митинг'),16);
    assert.equal(global.player.fame,16);
    assert.equal(global.PROG.fame,16);
    assert.equal(events[0],'+5 известности · митинг');
    const before=events.length;
    assert.equal(fame.add(1,false),17);
    assert.equal(events.length,before);
    assert.equal(saved.at(-1),17);
  }finally{
    global.player=prev.player;global.PROG=prev.PROG;global.progSave=prev.progSave;global.addEvent=prev.addEvent;
  }
});

test('fame ranks are short, ordered, and only known ids travel',()=>{
  assert.deepEqual(fame.RANKS.map(r=>r.min),fame.RANKS.map(r=>r.min).slice().sort((a,b)=>a-b));
  let prev=-1;
  for(const r of fame.RANKS){
    assert.ok(r.min>=prev);prev=r.min;
    assert.match(r.id,/^[a-z]{2,12}$/);
    assert.ok(r.tag.length<=12);assert.ok(r.title.length<=18);
    assert.equal(fame.rankOf(r.min).id,r.id);
    assert.equal(fame.tag(r.id),r.tag);
    assert.equal(fame.title(r.id),r.title);
  }
  assert.equal(fame.rankOf(0).id,'new');
  assert.equal(fame.rankOf(14).id,'street');
  assert.equal(fame.rankOf(15).id,'bauman');
  assert.equal(fame.rankOf(500).id,'legend');
  assert.equal(fame.keep('bauman'),'bauman');
  assert.equal(fame.keep('mayor'),'');
  assert.equal(fame.keep(12),'');
  assert.equal(fame.tag('mayor'),'');
  const ids=(read('server/node/server.js').match(/const FAME_IDS=\[([^\]]+)\]/)||[])[1];
  assert.deepEqual(ids.match(/[a-z]+/g),fame.IDS.slice());
});

test('server keeps a known fame step and drops anything else',()=>{
  const {s,add}=server();
  const a=add('a',{x:1,y:2,n:'Алсу',fk:'bauman'});
  assert.equal(s.visibleMeta(a).fk,'bauman');
  s.setPresence(a,{fk:'legend<script>'});
  assert.equal(s.visibleMeta(a).fk,'new');
  s.setPresence(a,{fk:{id:'legend'}});
  assert.equal(s.visibleMeta(a).fk,'new');
  s.setPresence(a,{fk:'legend'});
  const b=add('b',{x:3,y:4,n:'Ильдар',fk:'street'});
  add('c',{x:5,y:6,n:'Гость',fk:'new'});
  add('d',{x:7,y:8,n:'Тихий'});
  assert.deepEqual(JSON.parse(JSON.stringify(s.fameBoard())),[{name:'Алсу',rank:'legend'},{name:'Ильдар',rank:'street'}]);
  assert.equal(b.meta.fk,'street');
  assert.match(read('server/node/server.js'),/fame:fameBoard\(\)/);
});

test('presence sends the fame step the way clothes and worn ids go out',()=>{
  const sent=[];
  const s={player:{x:10.04,y:20,name:'Айдар',role:'resident',hx:0,hy:1,bus:null,inside:false,vehicle:null,thumb:null,avatar:null,mapPortrait:false,cosmetics:{},rally:null},
    Net:{mode:'http',peerPhotos:false},myClothes:()=>'#112233',wornIds:()=>({h:'cap-wool'}),sharedPresence(){},saySent:null,
    validPeerPhoto:()=>null,ownsMapPortrait:()=>false,outbox:[],citySpend:{pack:()=>'aura'},cityFame:fame};
  vm.createContext(s);
  const net=read('site/js/net.js');
  vm.runInContext(net.slice(net.indexOf('let publishedPhoto='),net.indexOf('function pushPresence()')),s);
  const p=s.buildPresence();
  assert.equal(p.fk,'new');
  assert.equal(p.cs,'aura');
  assert.deepEqual(p.w,{h:'cap-wool'});
  global.player={fame:15};global.PROG={fame:15};
  try{
    assert.equal(s.buildPresence().fk,'bauman');
  }finally{delete global.player;delete global.PROG;}
  s.sent=sent;s.wsSock={readyState:1,send:raw=>sent.push(JSON.parse(raw))};s.wsLastP=null;s.wsLastPush=0;s.wsLastMeta='';
  vm.runInContext(net.slice(net.indexOf('function wsPush()'),net.indexOf('function wsConnect()')),s);
  s.performance={now:()=>5000};
  s.wsPush();
  const meta=sent.find(d=>d.t==='m');
  assert.equal(meta.m.fk,'new');
  assert.equal(meta.m.cs,'aura');
  assert.deepEqual(meta.m.w,{h:'cap-wool'});
});

test('a new phone keeps the first goal open, then it can fold',()=>{
  assert.equal(goalOpen({narrow:true,step:0,ended:false,minutes:20,choice:null}),true);
  assert.equal(goalOpen({narrow:true,step:1,ended:false,minutes:1,choice:null}),true);
  assert.equal(goalOpen({narrow:true,step:1,ended:false,minutes:3,choice:null}),false);
  assert.equal(goalOpen({narrow:true,step:0,ended:true,minutes:0,choice:null}),false);
  assert.equal(goalOpen({narrow:false,step:4,ended:true,minutes:40,choice:null}),true);
  assert.equal(goalOpen({narrow:true,step:0,ended:false,minutes:0,choice:true}),false);
  assert.equal(goalOpen({narrow:true,step:8,ended:true,minutes:40,choice:false}),true);
  const html=read('site/zhivaya-kazan.html');
  assert.match(html,/id="profileIntro"><span>Выберите район, познакомьтесь с соседями или встретьтесь с друзьями на Баумана/);
  assert.match(html,/#nextGoal\{[^}]*max-height:min\(168px/);
  assert.match(html,/objectives\.js\?v=/);
  assert.match(html,/fame\.js\?v=/);
  assert.match(read('site/js/objectives.js'),/goalOpen\(goalState\(\)\)/);
});

test('shop fame goes through the single counter when it is loaded',()=>{
  const calls=[];
  const ctx={calls,player:{fame:2},PROG:{fame:9},events:0,
    cityFame:{add(n,why){calls.push([n,why]);const v=Math.max(ctx.player.fame||0,ctx.PROG.fame||0)+n;ctx.player.fame=ctx.PROG.fame=v;}},
    addEvent(){ctx.events++;},
    openInvite(){},
    document:{getElementById:()=>null,createElement:()=>({style:{},append(){},onclick:null})}};
  ctx.window=ctx;
  vm.runInNewContext(read('site/js/shop-plus.js'),ctx);
  ctx.addFame(5,'митинг');
  assert.deepEqual(calls,[[5,'митинг']]);
  assert.equal(ctx.player.fame,14);
  assert.equal(ctx.PROG.fame,14);
  assert.equal(ctx.events,0);
});
