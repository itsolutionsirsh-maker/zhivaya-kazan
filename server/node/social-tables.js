'use strict';
const {randomBytes}=require('node:crypto');
const VenueRoom=require('../../site/js/venue-room.js');
const stories=require('../../site/js/cafe-stories-data.js');
const storyRules=require('../../site/js/cafe-stories-rules.js');

const kinds=new Set(['cafe','bar','club']);
const moods=new Set(['meet','talk','dance']);
const gestures=new Set(['hello','toast','dance','order']);
const CAP=4;
const TTL=45*60*1000;
const venueName=name=>name.normalize('NFC').trim().toLowerCase();
const storiesByVenue=new Map(Object.values(stories).map(story=>[venueName(story.venue),story]));

function location(room,name){
  if(typeof name!=='string'||!name.trim()||name.length>60)return null;
  const m=/^v1:([a-z]+):(-?\d{1,7}):(-?\d{1,7}):[a-f0-9]{8}$/.exec(room||'');
  if(!m||!kinds.has(m[1]))return null;
  const place={kind:m[1],x:Number(m[2])/10,y:Number(m[3])/10,name};
  return VenueRoom.key(place.kind,place,name)===room?place:null;
}

function create({now=Date.now,code=()=>randomBytes(8).toString('hex'),send,clean,canTalk,hidden=()=>false,denied=()=>false}){
  const tables=new Map(), byRoom=new Map(), byUser=new Map(), byAccount=new Map();
  const view=t=>({id:t.id,...t.place,room:t.room,mood:t.mood,count:t.people.size,cap:CAP,expires:t.expires});
  const roomState=t=>({...view(t),host:t.host,people:[...t.people.values()].map(({id,name,seat})=>({id,name,seat})),messages:t.messages});
  const dispatch=(id,data)=>send(id,{t:'social',...data});
  const storyAt=t=>t.place.kind==='cafe'&&storiesByVenue.get(venueName(t.place.name));
  const cannotShare=(a,b)=>a!==b&&(hidden(a,b)||hidden(b,a)||denied(a,b)||denied(b,a));

  function storyRoles(t){
    const roles=new Map();
    if(!storyAt(t))return roles;
    const seats=[...t.people.values()];
    if(seats.some((person,i)=>seats.slice(i+1).some(other=>cannotShare(person.id,other.id))))return roles;
    const active=seats.filter(person=>canTalk(person.id));
    const counts=[0,0];
    for(const person of active)if(person.storyRole!=null)counts[person.storyRole]++;
    for(const person of active){
      if(person.storyRole==null){
        person.storyRole=counts[0]<=counts[1]?0:1;
        counts[person.storyRole]++;
      }
    }
    // Keep existing roles through seat changes unless an entire side has left.
    const missing=counts.indexOf(0);
    if(missing>=0&&active.length>1)active.at(-1).storyRole=missing;
    for(const person of active)roles.set(person.id,active.length===1?null:person.storyRole);
    return roles;
  }

  const sync=t=>{
    const state=roomState(t);
    const roles=storyRoles(t);
    for(const id of t.people.keys()){
      const wants=[...(t.waves.get(id)||[])].filter(target=>!denied(id,target)&&!denied(target,id)), mutual=wants.filter(target=>t.waves.get(target)?.has(id));
      const story=roles.has(id)?{story:t.story||null,storyRole:roles.get(id)}:{};
      dispatch(id,{k:'table',table:{...state,...story,people:state.people.filter(p=>!hidden(p.id,id)),messages:state.messages.filter(m=>!hidden(m.from,id)),wants,mutual}});
    }
  };
  function leave(id,notify=true){
    const t=byUser.get(id);if(!t)return;
    const person=t.people.get(id);
    byUser.delete(id);byAccount.delete(person.account);t.people.delete(id);t.waves.delete(id);
    for(const waves of t.waves.values())waves.delete(id);
    if(notify)dispatch(id,{k:'table',table:null});
    if(!t.people.size){tables.delete(t.id);byRoom.delete(t.room);return;}
    if(t.host===id)t.host=t.people.keys().next().value;
    sync(t);
  }
  function purge(){
    const at=now();
    for(const t of tables.values())if(t.expires<=at){
      tables.delete(t.id);byRoom.delete(t.room);
      for(const {id,account} of t.people.values()){byUser.delete(id);byAccount.delete(account);dispatch(id,{k:'table',table:null});}
    }
  }
  function add(t,p){
    const used=new Set([...t.people.values()].map(person=>person.seat));
    let seat=0;while(used.has(seat))seat++;
    t.people.set(p.id,{id:p.id,account:p.account,name:clean(p.name,24)||'Игрок',seat});
    byUser.set(p.id,t);byAccount.set(p.account,p.id);sync(t);
  }
  function moved(id,room){
    const t=byUser.get(id);if(t&&t.room!==room)leave(id);
  }
  function request(p,d){
    const err=e=>dispatch(p.id,{k:'error',e});
    purge();
    if(d.k==='list'){
      const visible=[...tables.values()].filter(t=>t.id===d.id||!t.private);
      const priority=t=>t.id===d.id?2:t.room===d.venue?1:0;
      const distance=t=>Math.hypot(t.place.x-p.x,t.place.y-p.y);
      visible.sort((a,b)=>priority(b)-priority(a)||distance(a)-distance(b));
      const here=byRoom.get(p.room);
      dispatch(p.id,{k:'list',tables:visible.slice(0,20).map(view),here:here&&(!here.private||here.id===d.id)?view(here):null});
      return;
    }
    const current=byUser.get(p.id);
    if(d.k==='leave'){leave(p.id);return;}
    if(d.k==='open'||d.k==='join'){
      if(!p.account)return err('account');
      if(!canTalk(p.id))return err('unavailable');
      if(current){sync(current);return;}
      if(byAccount.has(p.account))return err('device');
      if(d.k==='join'){
        const t=tables.get(d.id);if(!t)return err('gone');
        if(t.room!==p.room)return err('near');
        if(t.people.size>=CAP)return err('full');
        if(t.story&&[...t.storyAuthors,...t.people.keys()].some(id=>cannotShare(id,p.id)))return err('unavailable');
        add(t,p);return;
      }
      const place=location(p.room,d.name);
      if(!place)return err('near');
      if(!moods.has(d.mood)||(d.mood==='dance'&&place.kind!=='club'))return err('choice');
      if(byRoom.has(p.room))return err('existing');
      const id=code();
      const t={id,room:p.room,place,mood:d.mood,host:p.id,private:d.private===true,expires:now()+TTL,people:new Map(),waves:new Map(),messages:[]};
      tables.set(id,t);byRoom.set(t.room,t);add(t,p);return;
    }
    if(!current||current.room!==p.room)return err('near');
    if(!canTalk(p.id))return err('unavailable');
    if(d.k==='story'){
      if(!p.account||current.people.get(p.id).account!==p.account)return err('account');
      if(typeof d.id!=='string'||!Object.hasOwn(stories,d.id)||stories[d.id]!==storyAt(current))return err('choice');
      const roles=storyRoles(current);
      if(!roles.has(p.id))return err('unavailable');
      if(d.action==='start'){
        if(current.story)return; // Repeated clicks cannot reset the table's choices.
        current.story=storyRules.start(d.id);
        current.storyAuthors=new Set();
      }else{
        if(current.story?.id!==d.id)return err('choice');
        const next=storyRules.step(current.story,d.action,d.value,roles.get(p.id));
        if(next===current.story)return;
        current.story=next;
      }
      current.storyAuthors.add(p.id);
      sync(current);return;
    }
    if(d.k==='contact'){
      if(d.to===p.id||!current.people.has(d.to)||!canTalk(d.to))return;
      if(denied(p.id,d.to))return err('unavailable');
      const wants=current.waves.get(p.id)||new Set();
      if(wants.has(d.to))wants.delete(d.to);else wants.add(d.to);
      current.waves.set(p.id,wants);sync(current);return;
    }
    const person=current.people.get(p.id);
    const message={from:p.id,name:person.name,at:now()};
    if(d.k==='say'){
      const text=clean(d.text,140);
      if(!text)return;
      message.text=text;
    }else if(d.k==='react'&&gestures.has(d.what)){
      if(d.what==='dance'&&current.place.kind!=='club')return;
      message.what=d.what;
      if(d.what==='order')message.text=clean(d.text,60);
    }else return;
    current.messages.push(message);if(current.messages.length>12)current.messages.shift();
    sync(current);
  }
  function idsIn(room){const t=byRoom.get(room);return t?[...t.people.keys()]:[];}
  return {request,leave,moved,purge,refresh(id){const t=byUser.get(id);if(t)sync(t);},seated:id=>byUser.has(id),idsIn};
}
module.exports={create,location};
