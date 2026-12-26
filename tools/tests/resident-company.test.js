'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../../server/node/social-tables.js');
const VenueRoom=require('../../site/js/venue-room.js');
const cafe={name:'Paloma',x:-81.9,y:44.8},room=VenueRoom.key('cafe',cafe,cafe.name);
const p=id=>({id,account:'user-'+id,name:'Name '+id,room});
const a=p('a'),b=p('b'),c=p('c');
function scenario(){
  let now=0;
  const replies=new Map(),blocks=new Set(),cooldown=new Set(),muted=new Set();
  const api=create({now:()=>now,clean:s=>s,send:(id,o)=>replies.set(id,o),canTalk:id=>!muted.has(id),
    hidden:(u,v)=>blocks.has(u+v),denied:(u,v)=>cooldown.has(u+v)});
  const req=(actor,k,more={})=>{replies.delete(actor.id);api.request(actor,{k,...more});return replies.get(actor.id);};
  const preview=actor=>req(actor,'list',{company:true});
  const open=(actor,args={})=>req(actor,'open',{name:cafe.name,mood:'meet',...args});
  return {replies,api,blocks,cooldown,muted,req,preview,open,later:()=>{now+=110000;}};
}
test('a café preview neither seats the player nor exposes names, messages, private tables or tickets',()=>{
  const {api,replies,req,preview,open}=scenario();
  const first=preview(a);
  assert.ok(first.ticket);assert.equal(api.seated(a.id),false);
  const table=open(a,{ticket:first.ticket}).table;
  assert.equal(table.ticket,first.ticket);
  req(a,'say',{text:'Мой секрет'});
  const offer=preview(b);
  assert.equal(offer.table.id,table.id);assert.equal(offer.table.count,1);
  assert.equal(offer.table.people,undefined);assert.equal(offer.table.messages,undefined);
  assert.equal(offer.table.ticket,undefined);assert.notEqual(offer.ticket,first.ticket);
  assert.equal(api.seated(b.id),false);
  assert.equal(req(b,'join',{id:table.id,ticket:offer.ticket}).table.count,2);
  assert.equal(replies.get('a').table.ticket,first.ticket);
  assert.equal(JSON.stringify(replies.get('a')).includes(offer.ticket),false);
  req(a,'leave');req(b,'leave');
  const privateId=open(a,{private:true}).table.id;
  assert.deepEqual(preview(b),{t:'social',k:'company',room});
  assert.equal(req(b,'join',{id:privateId,ticket:offer.ticket}).e,'gone');
  assert.equal(req(b,'join',{id:privateId}).table.count,2);
});
test('cancellation and a changed café or account invalidate delayed approvals and old table actions',()=>{
  const {api,req,preview,open,later}=scenario();
  const id=open(a).table.id;
  const join=(ticket,person=b)=>req(person,'join',{ticket,id});
  let ticket=preview(b).ticket;
  assert.equal(join(ticket,c).e,'gone');
  assert.equal(join(ticket,{...b,account:'other'}).e,'gone');
  assert.equal(open(b,{ticket}).e,'gone');
  req(b,'cancelCompany',{ticket});
  assert.equal(join(ticket).e,'gone');
  ticket=preview(b).ticket;api.moved('b',null);
  assert.equal(join(ticket).e,'gone');
  ticket=preview(b).ticket;later();
  assert.equal(join(ticket).e,'gone');
  ticket=preview(b).ticket;join(ticket);
  assert.equal(api.seated('b'),true);
  req(b,'cancelCompany',{ticket:'wrong'});
  assert.equal(api.seated('b'),true);
  req(b,'cancelCompany',{ticket});
  assert.equal(api.seated('b'),false);
  assert.equal(join(ticket).e,'gone');
});
test('blocks or a cooling off period in either direction prevent a suggested meeting at preview and commit',()=>{
  for(const key of ['ab','ba'])for(const mode of ['blocks','cooldown']){
    const s=scenario(),{api,preview,req,open}=s;
    const id=open(a,{ticket:preview(a).ticket}).table.id;
    const ticket=preview(b).ticket;
    s[mode].add(key);
    assert.equal(req(b,'join',{id,ticket}).e,'unavailable');
    assert.equal(req(b,'join',{id}).e,'unavailable');
    assert.deepEqual(preview(b),{t:'social',k:'company',room});
    assert.equal(api.seated('b'),false);
    assert.equal(req(c,'join',{id}).table.count,2);
  }
});
test('the offer respects privacy, moderation, capacity, and seat rechecks at ordinary tables',()=>{
  const {api,preview,req,open,muted,blocks}=scenario();
  assert.equal(preview({...b,account:null}).ticket,undefined);
  assert.equal(preview({...b,room:null}).ticket,undefined);
  const id=open(a).table.id;
  const ticket=preview(b).ticket;
  blocks.add('ab');
  assert.equal(req(b,'join',{id,ticket}).e,'unavailable');
  blocks.clear();muted.add(a.id);
  assert.equal(req(b,'join',{id,ticket}).e,'unavailable');assert.equal(preview(b).ticket,undefined);
  muted.delete(a.id);muted.add(b.id);
  assert.equal(preview(b).ticket,undefined);
  muted.clear();
  const next=preview(b);req(c,'join',{id});req(p('d'),'join',{id});req(p('e'),'join',{id});
  assert.equal(req(b,'join',{id,ticket:next.ticket}).e,'full');
  assert.equal(preview(b).ticket,undefined);assert.equal(api.seated(b.id),false);
});
