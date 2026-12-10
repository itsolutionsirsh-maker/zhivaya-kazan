'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

function chat(){
  const nodes={'#chatInput':{value:''},'#chatModal':{hidden:false}};
  const replies=[],actions=[],timers=new Map();
  const c=vm.createContext({
    AbortController,chatRequest:null,chatNpc:null,$:key=>nodes[key],
    SCRIPTED:{resident:['Запасная реплика']},pick:a=>a[0],sampleFn:{},
    appendMsg(kind,text){const m={kind,textContent:text,remove(){}};replies.push(m);return m;},
    applyNpcAction:(w,r)=>{actions.push([w.p.name,r.action]);},
    setTimeout(fn){const key=Symbol();timers.set(key,fn);return key;},clearTimeout:key=>timers.delete(key)
  });
  const main=read('site/js/main.js');
  const reply=main.slice(main.indexOf('async function sendChat()'),main.indexOf('function contextForNpc('));
  const cancel=main.slice(main.indexOf('function cancelChatReply()'),main.indexOf('function closeChat()'));
  vm.runInContext(cancel+reply,c);
  return {c,replies,actions,timers,say(name){
    if(c.chatNpc?.p.name!==name)c.chatNpc={role:'resident',p:{name,memory:[]}};
    nodes['#chatInput'].value='Привет';
    return c.sendChat();
  }};
}
test('a late response from a closed NPC chat cannot appear or start an action in a new chat',async()=>{
  const {c,replies,actions,say}=chat();let late,firstSignal;
  c.npcThink=(w,_,signal)=>w.p.name==='Амина'?
    new Promise(resolve=>{late=resolve;firstSignal=signal;}):Promise.resolve({reply:'Второй ответ',action:'go'});
  const first=say('Амина');
  c.cancelChatReply();assert.equal(firstSignal.aborted,true);
  await say('Марат');const displayed=replies.at(-1);
  late({reply:'Устаревший ответ',action:'follow'});await first;
  assert.equal(displayed.textContent,'Второй ответ');
  assert.ok(replies.every(m=>m.textContent!=='Устаревший ответ'));
  assert.deepEqual(actions,[['Марат','go']]);
  assert.equal(c.chatRequest,null);
});
test('timeout falls back to character dialogue and frees the next send',async()=>{
  const {c,replies,timers,say}=chat();
  c.npcThink=(w,_,signal)=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
  const waiting=say('Марат');
  c.chatNpc.p.lines=['Ну что, сосед, как город?'];
  for(const fire of [...timers.values()])fire();
  await waiting;
  assert.equal(replies.at(-1).textContent,'Ну что, сосед, как город?');
  assert.equal(c.chatRequest,null);
});
test('36 documented visualizations resolve to distinct cells in the game catalog',()=>{
  const c=vm.createContext({});
  for(const script of ['restaurants-data','nightlife-data','interior-look'])
    vm.runInContext(read('site/js/'+script+'.js'),c);
  const registry=vm.runInContext('[...venueVisuals]',c),used=new Set();
  for(const [key,asset] of registry){
    const [kind,name]=key.split('|');
    const profile=c.Restaurants.get(kind,name)||c.Nightlife.get(kind,name);
    assert.ok(profile,name);assert.equal(c.visualForVenue({kind,name,restaurant:kind==='cafe'?profile:null}),asset);
    assert.ok(fs.existsSync(path.join(root,'site/img/venue-photos',asset.sheet.file)));
    used.add(asset.sheet.file+':'+asset.index);
  }
  assert.equal(registry.length,36);assert.equal(used.size,36);
  assert.equal(c.visualForVenue({kind:'shop',name:'Чирэм'}),null);
});
