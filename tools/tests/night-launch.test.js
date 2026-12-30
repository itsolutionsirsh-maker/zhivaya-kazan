'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../../site/js',name+'.js'),'utf8');

function setup(){
  let seed=0,entered=0,card=null;
  const ctx=vm.createContext({
    clock:{day:10,minutes:22*60},cityDate:()=>new Date('2026-12-26T12:00:00Z'),
    document:{getElementById:id=>id==='clubBtn'?{}:null},localStorage:{getItem:()=>String(seed)},
    setTimeout(){},setHint(){},addEvent(){},scene:'city',Net:{rooms:new Map()},
    player:{state:'ok',x:0,y:0},VenueRoom:require('../../site/js/venue-room'),
    poiDist:(p,x,y)=>Math.hypot(p.x-x,p.y-y),
    sitCard:o=>card=o,interior:null,enterInterior(){entered++;}
  });
  ctx.window=ctx;
  for(const name of ['rhythm','clubs','night-life'])vm.runInContext(read(name),ctx);
  const names=vm.runInContext('CLUBS.map(c=>c.n)',ctx);
  const src={kind:'club',name:names[0],venueAt:{x:0,y:0}};
  return {ctx,names,src,set:h=>ctx.clock.minutes=h*60,card:()=>card,entered:()=>entered,seed:n=>seed=n};
}

test('Клубы · дверь и программа совпадают в 17:00, полночь и 06:00',()=>{
  const {ctx,set}=setup(),p={t:'club'};
  for(const [hour,open] of [[16.99,false],[17,true],[22,true],[23.99,true],[0,true],[3,true],[5.99,true],[6,false],[6.01,false]]){
    set(hour);
    assert.equal(ctx.poiOpen(p),open);
    assert.equal(ctx.clubShift().open,open);
    if(!open)assert.equal(ctx.opensText(p),'откроется в 17:00');
  }
  set(5.5);assert.equal(ctx.clubShift().closing,true);
  set(17);assert.equal(ctx.clubShift().closing,false);
  assert.match(ctx.cityNightLife.cards(true)[0].title,/Клубы/);
  assert.equal(ctx.cityNightLife.cards().length,0,'вкладка «Ночь» имеет свою кнопку клубов');
});

test('Клубы · две строгие двери на вечер, смена не обнуляется в полночь',()=>{
  const {ctx,seed,names}=setup();
  const strict=(h,d)=>names.filter(n=>ctx.clubRefused(n,ctx.clubShift(h,d)));
  for(let i=0;i<10;i++){
    seed(i);
    const eve=strict(22,10);
    assert.equal(eve.length,2);
    assert.deepEqual(strict(.1,11),eve);
    assert.notDeepEqual(strict(17,11),eve);
  }
});

test('Клубы · устаревшее подтверждение возраста, отказ, полный зал и уход от двери',()=>{
  const {ctx,src,card,entered,set,seed}=setup();
  const gate=()=>{ctx.clubGate(src);return card().choices[0].run;};
  seed(7);
  ctx.clubGate(src);card().choices[1].run();
  assert.equal(entered(),0);
  const stale=gate();set(6);stale();assert.equal(entered(),0);
  set(22);
  const far=gate();ctx.player.x=25;far();assert.equal(entered(),0);
  ctx.player.x=0;
  const busy=gate();ctx.Net.rooms.set(ctx.VenueRoom.key('club',src.venueAt,src.name),40);
  busy();assert.equal(entered(),0);
  ctx.Net.rooms.clear();
  seed(0);gate()();assert.equal(entered(),0);
  assert.match(card().choices[0].t,/Другие клубы/);
  seed(7);gate()();assert.equal(entered(),1);
});