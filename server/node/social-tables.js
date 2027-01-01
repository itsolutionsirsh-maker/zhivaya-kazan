'use strict';
const {randomBytes,randomInt}=require('node:crypto');
const VenueRoom=require('../../site/js/venue-room.js');
const stories=require('../../site/js/cafe-stories-data.js');
const storyRules=require('../../site/js/cafe-stories-rules.js');

const kinds=new Set(['cafe','bar','club']);
const moods=new Set(['meet','talk','dance']);
const gestures=new Set(['hello','toast','dance','order']);
const CAP=4;
const TTL=45*60*1000;
const WAIT_MS=90_000, PLAY_MS=120_000, RESULT_MS=210_000;
const venueName=name=>name.normalize('NFC').trim().toLowerCase();
const storiesByVenue=new Map(Object.values(stories).map(story=>[venueName(story.venue),story]));

function location(room,name){
  if(typeof name!=='string'||!name.trim()||name.length>60)return null;
  const m=/^v1:([a-z]+):(-?\d{1,7}):(-?\d{1,7}):[a-f0-9]{8}$/.exec(room||'');
  if(!m||!kinds.has(m[1]))return null;
  const place={kind:m[1],x:Number(m[2])/10,y:Number(m[3])/10,name};
  return VenueRoom.key(place.kind,place,name)===room?place:null;
}

function create({now=Date.now,code=()=>randomBytes(8).toString('hex'),send,clean,canTalk,hidden=()=>false,denied=()=>false,signals}){
  const tables=new Map(), byRoom=new Map(), byUser=new Map(), byAccount=new Map();
  const view=t=>({id:t.id,...t.place,room:t.room,mood:t.mood,count:t.people.size,cap:CAP,expires:t.expires});
  const roomState=t=>({...view(t),host:t.host,people:[...t.people.values()].map(({id,name,seat})=>({id,name,seat})),messages:t.messages});
  const dispatch=(id,data)=>send(id,{t:'social',...data});
  const storyAt=t=>t.place.kind==='cafe'&&storiesByVenue.get(venueName(t.place.name));
  const cannotShare=(a,b)=>a!==b&&(hidden(a,b)||hidden(b,a)||denied(a,b)||denied(b,a));

  // Предложение из личной встречи. Не отправляем имён, истории или состава
  // до пересадки. При смене комнаты или отмене отложенное согласие охраны
  // больше не даёт права посадить игрока за стол.
  const offers=new Map();
  const compatible=(t,id)=>![...t.people.keys()].some(other=>cannotShare(id,other));
  function preview(p){
    const t=byRoom.get(p.room),previous=offers.get(p.id);
    const reply={k:'company',room:p.room};
    if(!p.account||!canTalk(p.id)||!p.room?.startsWith('v1:cafe:')||byAccount.has(p.account)||
       t&&(t.private||!compatible(t,p.id)||![...t.people.keys()].some(canTalk)||
         t.story&&[...t.storyAuthors].some(id=>cannotShare(id,p.id)))){
      offers.delete(p.id);
    }else{
      if(t)reply.table=view(t);
      if(!t||t.people.size<CAP){
        const same=previous&&previous.room===p.room&&previous.account===p.account&&previous.table===t?.id;
        reply.ticket=same?previous.ticket:randomBytes(8).toString('hex');
        offers.set(p.id,{account:p.account,room:p.room,table:t?.id,ticket:reply.ticket,expires:now()+100000});
      }else offers.delete(p.id);
    }
    dispatch(p.id,reply);
  }

  // «Подыграй мне». В очереди максимум четыре места. Весь раунд живёт
  // только на этом столе. Публичный список столов и чат его не содержат.
  function pruneDuets(t,at){
    if(!t.duets?.size)return false;
    const before=t.duets.size;
    for(const [id,d] of t.duets){
      if(d.expires<=at||!t.people.has(id)||!canTalk(id)||
         (d.other!=null&&(!t.people.has(d.other)||!canTalk(d.other)||cannotShare(id,d.other)))){
        t.duets.delete(id);
      }
    }
    return before!==t.duets.size;
  }
  function waitingFor(t,id){
    const available=[];
    if(canTalk(id))for(const [other,d] of t.duets){
      if(other!==id&&d.phase==='waiting'&&!cannotShare(id,other))available.push(other);
    }
    return available;
  }
  function duetView(t,id,at){
    const d=t.duets.get(id);
    const view={phase:d?.phase||'idle',waiting:waitingFor(t,id).length};
    if(!d)return view;
    view.remaining=Math.ceil((Math.min(t.expires,d.expires)-at)/1000);
    if(d.phase==='waiting')return view;
    view.round=d.round;view.other=d.other;
    if(d.mine!=null)view.mine=d.mine;
    if(d.phase==='result'){view.theirs=d.theirs;view.tale=d.tale;}
    return view;
  }
  function duet(t,id,d){
    const active=t.duets.get(id);
    if(d.action==='ready'){
      if(active||d.round!=null)return;
      const other=waitingFor(t,id)[0];
      if(other==null){
        t.duets.set(id,{phase:'waiting',expires:now()+WAIT_MS});
      }else{
        const round=randomBytes(8).toString('hex'),expires=now()+PLAY_MS;
        t.duets.set(id,{phase:'playing',round,expires,other});
        t.duets.set(other,{phase:'playing',round,expires,other:id});
      }
      sync(t);return;
    }
    if(!active||active.round!==d.round)return;
    if(d.action==='cancel'||(d.action==='done'&&active.phase==='result')){
      t.duets.delete(id);
      if(active.phase==='playing')t.duets.delete(active.other);
      sync(t);return;
    }
    if(d.action!=='pick'||active.phase!=='playing'||active.mine!=null||
       !Number.isInteger(d.value)||d.value<0||d.value>2)return;
    const peer=t.duets.get(active.other);
    if(peer?.round!==active.round||peer.phase!=='playing')return;
    active.mine=d.value;
    // Даже само подтверждение первого ответа отправляем только его автору.
    if(peer.mine==null){sync(t,id);return;}
    const result={phase:'result',expires:now()+RESULT_MS,tale:randomInt(6)};
    Object.assign(active,result,{theirs:peer.mine});
    Object.assign(peer,result,{theirs:active.mine});
    sync(t);
  }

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

  const sync=(t,only)=>{
    const at=now();
    if(pruneDuets(t,at))only=undefined;
    const state=roomState(t);
    const roles=storyRoles(t);
    for(const id of t.people.keys()){
      if(only!=null&&id!==only)continue;
      const wants=[...(t.waves.get(id)||[])].filter(target=>!denied(id,target)&&!denied(target,id)), mutual=wants.filter(target=>t.waves.get(target)?.has(id));
      const story=roles.has(id)?{story:t.story||null,storyRole:roles.get(id)}:{};
      const table={...state,...story,people:state.people.filter(p=>!hidden(p.id,id)),messages:state.messages.filter(m=>!hidden(m.from,id)),wants,mutual};
      if(t.people.get(id).ticket)table.ticket=t.people.get(id).ticket;
      if(t.duets)table.duet=duetView(t,id,at);
      dispatch(id,{k:'table',table});
    }
  };
  function leave(id,notify=true){
    offers.delete(id);
    const t=byUser.get(id);if(!t)return;
    const person=t.people.get(id);
    byUser.delete(id);byAccount.delete(person.account);t.people.delete(id);t.waves.delete(id);
    for(const waves of t.waves.values())waves.delete(id);
    if(notify)dispatch(id,{k:'table',table:null});
    if(!t.people.size){tables.delete(t.id);byRoom.delete(t.room);return;}
    if(t.host===id)t.host=t.people.keys().next().value;
    sync(t);
  }
  function purge(actor){
    const at=now();
    for(const [id,offer] of offers)if(offer.expires<=at)offers.delete(id);
    for(const t of tables.values())if(t.expires<=at){
      tables.delete(t.id);byRoom.delete(t.room);
      for(const {id,account} of t.people.values()){byUser.delete(id);byAccount.delete(account);dispatch(id,{k:'table',table:null});}
    }else if((actor==null||t.people.has(actor))&&pruneDuets(t,at))sync(t);
  }
  function add(t,p,ticket){
    offers.delete(p.id);
    const used=new Set([...t.people.values()].map(person=>person.seat));
    let seat=0;while(used.has(seat))seat++;
    t.people.set(p.id,{id:p.id,account:p.account,name:clean(p.name,24)||'Игрок',seat,ticket});
    byUser.set(p.id,t);byAccount.set(p.account,p.id);sync(t);
  }
  function moved(id,room){
    if(offers.get(id)?.room!==room)offers.delete(id);
    const t=byUser.get(id);if(t&&t.room!==room)leave(id);
  }
  function request(p,d){
    const err=e=>dispatch(p.id,{k:'error',e});
    purge(p.id);
    if(d.k==='cancelCompany'){
      if(!d.ticket)return;
      if(offers.get(p.id)?.ticket===d.ticket)offers.delete(p.id);
      if(byUser.get(p.id)?.people.get(p.id)?.ticket===d.ticket)leave(p.id);
      return;
    }
    if(d.k==='list'&&d.company===true)return preview(p);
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
      let ticket;
      if(d.ticket!=null){
        const offer=offers.get(p.id);
        if(!offer||offer.ticket!==d.ticket||offer.account!==p.account||offer.room!==p.room||
           (d.k==='join'?offer.table!==d.id:!!offer.table))return err('gone');
        ticket=offer.ticket;
      }
      if(d.k==='join'){
        const t=tables.get(d.id);if(!t)return err('gone');
        if(t.room!==p.room)return err('near');
        if(t.people.size>=CAP)return err('full');
        if(t.story&&[...t.storyAuthors,...t.people.keys()].some(id=>cannotShare(id,p.id)))return err('unavailable');
        if(ticket&&(t.private||![...t.people.keys()].some(canTalk)))return err('unavailable');
        if((ticket||[...t.people.values()].some(person=>person.ticket))&&!compatible(t,p.id))return err('unavailable');
        add(t,p,ticket);return;
      }
      const place=location(p.room,d.name);
      if(!place)return err('near');
      if(!moods.has(d.mood)||(d.mood==='dance'&&place.kind!=='club'))return err('choice');
      if(byRoom.has(p.room))return err('existing');
      const id=code();
      const t={id,room:p.room,place,mood:d.mood,host:p.id,private:d.private===true,expires:now()+TTL,people:new Map(),waves:new Map(),messages:[]};
      if(place.kind==='bar'||place.kind==='club')t.duets=new Map();
      tables.set(id,t);byRoom.set(t.room,t);add(t,p,ticket);return;
    }
    if(!current||current.room!==p.room)return err('near');
    if(!canTalk(p.id))return err('unavailable');
    if(d.k==='duet'){
      if(!p.account||current.people.get(p.id).account!==p.account)return err('account');
      if(!current.duets||d.id!==current.id)return err('choice');
      return duet(current,p.id,d);
    }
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
      current.waves.set(p.id,wants);sync(current);
      if(signals&&wants.has(d.to)&&current.waves.get(d.to)?.has(p.id)&&!cannotShare(p.id,d.to)){
        signals.accepted(p.id,d.to);
      }
      return;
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
    // Только новая реплика, без текста, жестов, заказов и повторной рассылки истории.
    if(signals&&d.k==='say'&&current.people.size>1){
      const others=[...current.people.keys()].filter(id=>id!==p.id&&!cannotShare(id,p.id));
      signals.table(p.id,others,current.id,current.people.size===2);
    }
  }
  function idsIn(room){const t=byRoom.get(room);return t?[...t.people.keys()]:[];}
  return {request,leave,moved,purge,refresh(id){const t=byUser.get(id);if(t)sync(t);},seated:id=>byUser.has(id),idsIn};
}
module.exports={create,location};
