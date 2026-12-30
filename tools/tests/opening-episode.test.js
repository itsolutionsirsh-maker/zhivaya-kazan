'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const VenueRoom=require('../../site/js/venue-room');
const id='caliya';

function city(){
  const cafe={kind:'cafe',x:14,y:5,name:'Сказка'};
  cafe.room=VenueRoom.key(cafe.kind,cafe,cafe.name);
  const aliya={folk:id,p:{name:'Алия',memory:[]}},saves=[],picks=[];
  const c=vm.createContext({VenueRoom,clock:{day:45},player:{busy:false},gameStarted:true,
    FOLK:{ready:true,list:[],save:{}},appendMsg(){},interior:null,
    saveState(){saves.push(JSON.parse(JSON.stringify(c.residentLife.dump())));},
    residentMeet:{
      pick(who){picks.push(who);return cafe;},
      isHere(it,v){return it.room===v.room&&it.room===VenueRoom.key(v.kind,v,v.name);},
      enter(){aliya.residentMeet='host';return {ok:true,host:aliya};},leave(){}
    }});
  c.window=c;
  for(const name of ['resident-notes','resident-episodes','resident-chapters','resident-director','resident-life']){
    const file=path.join(__dirname,'../../site/js',name+'.js');
    vm.runInContext(fs.readFileSync(file,'utf8'),c,{filename:file});
  }
  const api=c.residentLife;
  return {c,api,opening:api.opening,cafe,aliya,saves,picks,
    restore:()=>api.load(saves.at(-1)),next(){c.clock.day++;api.tick();}};
}

test('preview, skipping and unknown actions do not start a relationship or save progress',()=>{
  const {c,opening,api,saves,picks}=city();
  const episode=opening.offer();
  assert.equal(episode,c.residentEpisodes[id][0]);
  assert.match(episode.ask,/рам[ау]/i);
  for(const action of ['pass','decline','accept','1','story3',undefined])assert.equal(opening.answer(action),false);
  assert.equal(opening.invite(),false);
  assert.equal(opening.offer(),episode);
  c.zkNoSave=true;
  assert.equal(opening.offer(),null);
  assert.equal(opening.answer('story1'),false);
  assert.equal(api.current(id),null);
  assert.equal(api.dump(),undefined);
  assert.equal(saves.length,0);
  assert.equal(picks.length,0);
});

for(const index of [1,2])test('opening advice '+index+' survives reload through the invitation, table and follow-up',()=>{
  const {c,api,opening,cafe,aliya,saves,picks,restore,next}=city();
  const choice=opening.offer().choices[index-1];
  assert.equal(opening.answer('story'+index),true);
  const saved=saves.at(-1).people[id];
  assert.equal(saved.phase,'waiting');
  assert.deepEqual(saved.arc,{key:'a',choice:index});
  assert.ok(saved.bond.trust>0&&saved.bond.friendship>0);
  assert.equal(picks.length,0);
  restore();
  assert.equal(opening.offer(),null);
  assert.equal(api.message(id),choice.reply);
  const before=JSON.stringify(api.dump()),count=saves.length;
  assert.equal(opening.answer('story1'),false);
  assert.equal(opening.answer('story2'),false);
  assert.equal(api.reply(id,'story1'),false);
  assert.equal(JSON.stringify(api.dump()),before);
  assert.equal(saves.length,count);
  assert.equal(opening.invite(),true);
  assert.equal(opening.invite(),false);
  assert.deepEqual(picks,[id]);
  assert.deepEqual(saves.at(-1).people[id].venue,cafe);
  restore();
  assert.equal(api.current(id).phase,'invite');
  assert.ok(api.message(id).includes(choice.invite));
  assert.deepEqual([...api.unread()],[id]);
  assert.equal(api.active(),undefined);
  assert.equal(api.reply(id,'accept'),true);
  restore();
  assert.equal(api.active(),id);
  c.interior={...cafe};api.onEnter(c.interior);api.onChat(aliya);
  assert.equal(api.message(id),choice.meet);
  api.leave(c.interior);restore();next();
  assert.equal(api.message(id),choice.after);
  assert.equal(opening.offer(),null);
});

test('deferring, a closed café and a postponed invitation all preserve the next-day story',()=>{
  for(const mode of ['defer','closed','later']){
    const {c,api,opening,restore,next,saves}=city();
    const choice=opening.offer().choices[1];
    opening.answer('story2');
    if(mode==='closed'){
      const pick=c.residentMeet.pick,count=saves.length;
      c.residentMeet.pick=()=>null;
      assert.equal(opening.invite(),false);
      assert.equal(saves.length,count);
      c.residentMeet.pick=pick;
    }else if(mode==='later'){
      assert.ok(opening.invite());
      assert.ok(api.reply(id,'later'));
      assert.equal(opening.invite(),false);
    }
    restore();api.tick();
    assert.equal(api.current(id).phase,mode==='later'?'later':'waiting');
    next();restore();
    assert.equal(api.current(id).phase,'invite');
    assert.ok(api.message(id).includes(choice.invite));
  }
});

test('another resident’s pending or accepted invitation takes precedence',()=>{
  for(const phase of ['invite','accepted']){
    const {api,cafe,opening,saves,picks}=city();
    assert.ok(opening.answer('story1'));
    const other={phase,venue:cafe};
    api.load({...saves.at(-1),people:{...saves.at(-1).people,alsu:other}});
    assert.equal(opening.invite(),false);
    assert.equal(api.current(id).phase,'waiting');
    assert.equal(api.current('alsu').phase,phase);
    api.load({v:1,people:{alsu:other}});
    assert.equal(opening.offer(),null);
    assert.equal(opening.answer('story2'),false);
    assert.equal(picks.length,0);
  }
});

test('declining or muting stops both immediate and deferred invitations',()=>{
  for(const action of ['decline','mute']){
    const {api,opening,restore,next}=city();
    opening.answer('story1');
    if(action==='decline')assert.ok(opening.invite());
    assert.ok(api.reply(id,action));
    restore();next();next();
    assert.equal(opening.offer(),null);
    assert.equal(opening.answer('story2'),false);
    assert.equal(opening.invite(),false);
    assert.equal(api.current(id).phase,'declined');
    assert.equal(api.current(id).muted,action==='mute');
    assert.equal(api.unread().length,0);
  }
});

test('an ordinary chat or the same story told by Timur cannot become the opening encounter',()=>{
  for(const who of [id,'ctimur']){
    const {api,opening,restore,picks}=city();
    api.onTurn({folk:who,p:{memory:[]}},'Расскажи историю','Посоветуй мне.','a');
    assert.ok(api.reply(who,'story1'));
    restore();
    assert.equal(opening.offer(),null);
    assert.equal(opening.answer('story2'),false);
    assert.equal(opening.invite(),false);
    assert.equal(api.current(who).arc.choice,1);
    assert.equal(picks.length,0);
  }
});

test('a stale opening flag alone cannot turn an unanswered or different episode into an invitation',()=>{
  const {api,opening,picks,saves}=city();
  for(const arc of [undefined,{key:'a',choice:0},{key:'b',choice:1}]){
    api.load({v:1,people:{[id]:{phase:'waiting',opening:true,arc}}});
    assert.equal(opening.invite(),false);
  }
  assert.equal(picks.length,0);
  assert.equal(saves.length,0);
});
