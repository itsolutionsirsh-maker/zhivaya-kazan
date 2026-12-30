'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const script=n=>fs.readFileSync(require.resolve('../../site/js/'+n+'.js'),'utf8');

function city(known=false){
  const w={role:'resident',p:{name:known?'Ленар':'Олег',job:'художник',age:29,memory:[]},
    x:3,y:4,state:known?'folkStay':'walk',path:[2,3],folk:known?'lenar':null};
  const v={x:5,y:12,kind:'cafe',name:'Уют',room:'c1'};
  const f={id:'lenar',w,p:w.p},SIT={card:null,queue:[]};
  const player={state:'ok',x:0,y:0},clock={day:3,minutes:3250};
  let goal=null,current=null,advance=null,free=true;
  const c=vm.createContext({
    w,world:{},player,clock,gameStarted:true,scene:'city',SIT,chatNpc:null,cine:null,
    Net:{syncReady:true},companion:null,walkers:[w],FOLK:{list:known?[f]:[]},
    document:{hidden:false,querySelector:()=>null},clearLine:()=>true,hashStr:()=>123,
    onCarriageway:()=>false,cityHour:()=>14,faceTo(){},say:(w,t)=>w.say={t,ttl:5},
    saveState(){},setHint(){},followPlayer(){},openChat:x=>c.chatNpc=x,
    startCompanion:(actor,mode,name)=>c.companion={w:actor,mode,dest:name&&v},
    resolvePlace:()=>({x:v.x,y:v.y,poi:{t:'cafe'}}),
    residentMeet:{pick:()=>v,available:()=>free,route:(v,walk)=>{c.travel={v,walk};return true;}},
    cityObjectives:{active:()=>current,register:p=>{if(p.priority===25)goal=p;},refresh:()=>{current=goal.read();}},
    defWatch:fn=>advance=fn,
    sitCard:o=>SIT.card=o,closeSitCardObj:()=>SIT.card=null
  });
  c.window=c;
  for(const n of ['resident-notes','resident-director','resident-life','resident-initiative'])vm.runInContext(script(n),c,{filename:n+'.js'});
  const tick=(s=13)=>{advance(s);c.cityObjectives.refresh();};
  const choice=i=>{const fn=SIT.card.choices[i].run;SIT.card=null;fn();return fn;};
  return {c,w,clock,SIT,player,tick,api:c.residentLife,choice,goal:()=>current,show:()=>current.run(),close:()=>{free=false;}};
}

test('street initiative · no autoplay, no AI requests or new relationship for looking. Explicit yes reaches the real venue',()=>{
  const {tick,api,w,goal,SIT,c,show,choice}=city(true);
  tick(10);assert.equal(goal(),null);
  tick(3);assert.equal(goal().id,'street-hello');assert.match(goal().text,/сол[оа]/i);
  assert.equal(SIT.card,null);assert.equal(c.companion,null);show();
  assert.match(SIT.card.title,/Персонаж игры/);
  assert.equal(api.current(w.folk),null);
  const old=choice(0);
  assert.equal(api.current(w.folk).phase,'accepted');
  assert.ok(c.travel.walk);assert.equal(c.travel.v.room,'c1');
  const n=w.p.memory.length;old();assert.equal(w.p.memory.length,n);
  api.load(JSON.parse(JSON.stringify(api.dump())));
  assert.equal(api.active(),'lenar');assert.equal(api.current('lenar').venue.name,'Уют');
});
test('street initiative · ordinary local can walk, chat or be left alone without generation',()=>{
  const a=city();a.tick();assert.equal(a.w.state,'gather');a.show();a.choice(0);
  assert.equal(a.c.companion.w,a.w);assert.equal(a.c.companion.dest.name,'Уют');assert.ok(a.c.companion.autoIn);
  const b=city();b.tick();b.show();b.choice(1);
  assert.equal(b.c.chatNpc,b.w);assert.equal(b.c.companion,null);
  assert.match(b.w.p.memory.at(-1).content,/нарисовать Казань/);
  const d=city();d.c.residentMeet.pick=()=>null;d.tick();d.show();d.choice(0);
  assert.equal(d.c.companion.mode,'follow');assert.ok(!d.c.companion.dest);
});
test('street initiative · decline persists in player.cool after reload, no repeated greeting that day',()=>{
  const a=city(true);a.tick();a.show();a.choice(2);
  assert.equal(a.api.current('lenar'),null);
  const b=city(true);b.player.cool=JSON.parse(JSON.stringify(a.player.cool));b.clock.minutes+=45;b.tick();
  assert.equal(b.goal(),null);b.clock.minutes+=1440;b.tick();assert.ok(b.goal());
});
test('street initiative · no competing start, route, meeting, crisis, modal, or blocked person',()=>{
  for(const lock of [
    a=>a.c.zkStarterRoute={done:false},a=>a.c.document.querySelector=()=>({}),a=>a.c.rwAlertOn=()=>true,
    a=>a.c.companion={},a=>a.player.navDest={},a=>a.SIT.card={},a=>a.w.p.age=16,
    a=>a.c.clearLine=()=>false,a=>a.c.onCarriageway=()=>true,a=>a.c.chatNpc=a.w,
    a=>a.api.load({v:1,people:{lenar:{muted:true,phase:'friendly'}}}),
    a=>a.api.load({v:1,people:{caliya:{phase:'waiting'}}})
  ]){
    const a=city(true);lock(a);a.tick();assert.equal(a.goal(),null,String(lock));
  }
});
test('street initiative · stale actions, closed venues and other situational cards cannot trigger a trip',()=>{
  for(const change of [a=>a.c.walkers=[],a=>a.w.x=70,a=>a.c.rwAlertOn=()=>true,a=>a.close()]){
    const a=city(true);a.tick();a.show();change(a);a.choice(0);
    assert.equal(a.c.travel,undefined);assert.equal(a.api.active(),undefined);
  }
  const a=city();a.tick();a.show();const old=a.SIT.card;a.SIT.queue.unshift(old);
  const urgent=a.SIT.card={urgent:true};a.tick(1);
  assert.equal(a.SIT.card,urgent);assert.equal(a.SIT.queue.length,0);assert.equal(a.w.state,'walk');
  assert.deepEqual(a.w.path,[2,3]);assert.equal(a.goal(),null);
});
