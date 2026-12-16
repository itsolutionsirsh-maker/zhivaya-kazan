// Личные встречи живут в сохранении игрока. Время берём из тех же часов, что и расписания жителей.
(function(root){
  'use strict';
  const notes=root.residentNotes,meet=root.residentMeet;
  if(!notes||!meet)return;
  const phases=new Set(['waiting','later','invite','accepted','met','done','friendly','declined','hurt']);
  let people={},lastSent=0,meeting=null,seeded=false;
  const retryCafe=new Map();
  const day=()=>Math.max(1,Math.floor(clock.day));
  const date=n=>Number.isSafeInteger(n)&&n>0&&n<1e6?n:0;
  const idOf=w=>w?.folk||w?.p?.folk||w?.companionOf?.folk;
  const active=()=>Object.keys(people).find(id=>people[id].phase==='accepted');
  const current=id=>people[id]||null;
  const label=id=>notes.get(id)?.name||'';
  const live=id=>typeof FOLK!=='undefined'&&FOLK.list.find(f=>f.id===id);
  function cleanVenue(v){
    if(!v||v.kind!=='cafe'||typeof v.name!=='string'||!v.name.trim()||v.name.length>160||
       !Number.isFinite(v.x)||!Number.isFinite(v.y)||Math.max(Math.abs(v.x),Math.abs(v.y))>100000||
       typeof v.room!=='string'||!v.room||v.room.length>90)return null;
    if(root.VenueRoom&&!meet.isHere({kind:'cafe',room:v.room},v))return null;
    return {room:v.room,kind:'cafe',name:v.name,x:v.x,y:v.y};
  }
  function record(phase,at=day()){
    return {phase,day:at,first:at,topic:'',metAt:0,metPlace:'',introduced:false,through:'',muted:false,unread:false};
  }
  function load(raw){
    if(meeting)meet.leave(meeting.it);
    people={};lastSent=0;meeting=null;seeded=false;retryCafe.clear();
    if(raw?.v===1&&raw.people){
      seeded=true;lastSent=Math.min(day(),date(raw.lastSent));
      for(const id of notes.ids){
        const s=raw.people[id];
        if(!s||!phases.has(s.phase))continue;
        const p=record(s.phase,Math.min(day(),date(s.day)||day()));
        p.first=Math.min(p.day,date(s.first)||p.day);
        p.topic=typeof s.topic==='string'&&notes.validTopic(id,s.topic)?s.topic:'';
        p.muted=s.muted===true;p.unread=s.unread===true&&!p.muted;
        p.again=s.again===true;p.introduced=s.introduced===true;p.metAt=Math.min(day(),date(s.metAt));
        if(p.metAt&&typeof s.metPlace==='string')p.metPlace=s.metPlace.slice(0,160);
        if(s.through===notes.get(id).friend){p.through=s.through;p.throughAgain=s.throughAgain===true;}
        p.apologized=s.apologized===true;
        if(p.phase==='invite'||p.phase==='accepted'){
          p.venue=cleanVenue(s.venue);
          if(!p.venue||p.muted){p.phase='friendly';p.unread=false;delete p.venue;}
          else if(p.phase==='accepted'&&active())p.phase='invite';
        }
        people[id]=p;
      }
    }
    root.cityPhone?.refreshPeople?.();
  }
  function dump(){
    return seeded||Object.keys(people).length?{v:1,lastSent,people}:undefined;
  }
  function save(){
    if(!root.zkNoSave&&typeof saveState==='function')saveState();
    root.cityPhone?.refreshPeople?.();
  }
  function hint(t){if(typeof setHint==='function')setHint(t,6);}
  function setPhase(p,phase){
    p.phase=phase;p.day=day();p.unread=false;
    if(phase!=='accepted'&&phase!=='invite')delete p.venue;
    if(phase!=='friendly')delete p.apologized;
  }
  function line(id,kind){
    const p=current(id);
    return notes.line(id,kind,{again:!!p?.again,topic:p?.topic||'',place:p?.venue?.name||p?.metPlace||'',days:Math.max(0,(p?.day||day())-(p?.first||day()))});
  }
  function message(id){
    const p=current(id);if(!p)return '';
    switch(p.phase){
      case 'invite': return line(id,'invite');
      case 'accepted': return 'Договорились! Встретимся в кафе «'+p.venue.name+'». Ищи меня за столиком.';
      case 'later': return 'Хорошо, спишемся завтра.';
      case 'declined': return 'Понимаю. Если захочешь встретиться, дай знать.';
      case 'hurt': return line(id,'hurt');
      case 'met': return line(id,'meet');
      case 'done': return line(id,'followup');
      case 'friendly': return p.apologized?line(id,'apology'):p.through?notes.line(p.through,'friend',{again:p.throughAgain}):'';
      default: return '';
    }
  }
  // Никаких обещаний за простое открытие окна, платных запросов по таймеру или цитат из переписки.
  function meaningful(text){
    const s=String(text||'').trim();
    return s.length>=4&&s[0]!=='['&&!/^(?:пока|стоп|отмена|передумал[аи]?|до свидания|отстань|откажусь|нет|не хочу|не надо)[.!?\s]*$/i.test(s);
  }
  function reaction(text){
    const t=String(text||'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L} ]/gu,' ').replace(/\s+/g,' ').trim();
    if(/^(?:пожалуйста )?(?:больше )?не пиши(?: мне)?(?: больше)?(?: пожалуйста)?$/.test(t))return 'mute';
    if(/^(?:ну |я |очень )?(?:прости(?:те)?|извини(?:те)?|прошу прощения|был не прав|была не права)(?: |$)/.test(t))return 'apology';
    if(/^(?:ты |ты такая |ты такой |ну ты и )?(?:дура|дурак|идиот|идиотка|тупая|тупой|бестолочь|придурок|мерзавец|мерзавка|хамло)$/.test(t)||
       /^(?:замолчи|заткнись|ненавижу тебя|ты меня бесишь|отвали)$/.test(t))return 'hurt';
    return '';
  }
  function introAnswer(w,text,prev=w.p.memory.at(-1)?.role==='user'?w.p.memory.at(-2):w.p.memory.at(-1)){
    if(!meeting?.started||meeting.host!==w||meeting.friend||meeting.passed||!meeting.offer)return '';
    if(prev?.role!=='assistant'||prev.content!==meeting.offer)return '';
    const answer=text.toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}]+/gu,' ').trim();
    if(/^(?:да|давай|конечно|ага|хочу|позови|познакомь|да позови|да давай|с удовольствием|буду рад[а]?)$/.test(answer))return 'yes';
    if(/^(?:нет|нет спасибо|не надо|не сейчас|лучше вдвоем|давай вдвоем|в другой раз)$/.test(answer))return 'no';
    return '';
  }
  function quickReply(w,text){
    const id=idOf(w);if(!notes.get(id))return '';
    const p=current(id),r=reaction(text);
    const intro=w.residentMeet?introAnswer(w,text):'';
    if(intro==='yes')return 'Сейчас позову!';
    if(intro==='no')return 'Хорошо, посидим вдвоём.';
    if(r==='mute')return 'Хорошо, больше писать не буду.';
    if(r==='hurt')return line(id,'hurt');
    if(r==='apology'&&p?.phase==='hurt')return line(id,'apology');
    if(p?.phase==='hurt'&&/^(?:привет|салам|как дела|пойдем|пойдём|давай|пошли|идём|идем)(?:[\s!,.?]|$)/i.test(text.trim()))return line(id,'hurt');
    if(p?.metAt&&/^(?:ты )?помнишь,? где мы (?:были|сидели|встречались|виделись)(?: вчера)?[?!. ]*$/i.test(text.trim())){
      return 'Конечно. Мы с тобой сидели в «'+p.metPlace+'».'+(p.introduced?' Помнишь, кто к нам подсел? '+label(notes.get(id).friend)+'!':'');
    }
    return '';
  }
  function onTurn(w,text,reply){
    const id=idOf(w);
    if(!notes.get(id)||!reply||!text||root.zkNoSave)return;
    const r=reaction(text);let p=current(id);
    if(!p&&!r&&!meaningful(text))return;
    if(!p)p=people[id]=record('waiting');
    if(r==='mute'){
      p.muted=true;setPhase(p,'declined');
    }else if(r==='hurt'){
      setPhase(p,'hurt');
    }else if(r==='apology'&&p.phase==='hurt'){
      setPhase(p,'waiting');p.first=day();
    }else if(!p.muted&&p.phase!=='hurt'&&p.phase!=='declined'){
      if((p.phase==='done'&&day()-p.day>=3||p.phase==='friendly'&&(!w.residentMeet||w.residentMeet==='friend'))&&meaningful(text)){
        setPhase(p,'waiting');p.first=day();
      }
      if(p.phase==='waiting')p.topic=notes.topic(id,text)||p.topic;
    }
    if(w.residentMeet&&meeting?.host===w&&meeting.offer){
      const recent=w.p.memory.slice(-3);
      if(recent[0]?.role==='assistant'&&recent[0].content===meeting.offer){
        const answer=introAnswer(w,text,recent[0]);
        meeting.offer='';
        if(answer==='yes')introduce(meeting,w);
        else if(answer==='no')meeting.passed=true;
      }
    }
    if(w.residentMeet)updateChat(w);
    save();
  }
  function migrate(){
    if(seeded||typeof FOLK==='undefined'||!FOLK.ready)return;
    seeded=true;
    for(const id of notes.ids){
      if(current(id))continue;
      const f=live(id)||FOLK.save?.[id],mem=f?.p?.memory||f?.mem;
      if(!f?.met||!date(f.last)||!Array.isArray(mem)||day()-f.last>7)continue;
      const turns=mem.filter(m=>m?.role==='user'&&typeof m.content==='string'&&meaningful(m.content));
      if(!turns.length||!mem.some(m=>m?.role==='assistant'))continue;
      const p=people[id]=record('waiting',Math.min(day(),f.last));
      for(const m of turns){
        const r=reaction(m.content);
        if(r==='mute'){p.muted=true;p.phase='declined';break;}
        if(r==='hurt')p.phase='hurt';
        if(r==='apology')p.phase='waiting';
        p.topic=notes.topic(id,m.content)||p.topic;
      }
    }
  }
  function queue(){
    return Object.keys(people).filter(id=>{
      const p=current(id);
      return !p.muted&&p.day<day()&&['met','later','waiting'].includes(p.phase);
    }).sort((a,b)=>{
      const x=current(a),y=current(b),rank=p=>p.phase==='later'?0:p.phase==='met'?1:2;
      return rank(x)-rank(y)||x.day-y.day;
    });
  }
  function tick(){
    if(root.zkNoSave||typeof document!=='undefined'&&document.hidden||
       typeof gameStarted!=='undefined'&&!gameStarted||typeof player!=='undefined'&&player.busy)return;
    migrate();
    if(lastSent>=day()||meeting||active()||Object.values(people).some(p=>p.phase==='invite'))return;
    let searched=false;
    for(const id of queue()){
      const p=current(id);
      if(p.phase==='met')setPhase(p,'done');
      else{
        // Один поиск за тик. Если кафе закрыты, пропускаем жителя, но доставляем другие новости.
        const retry=retryCafe.get(id);
        if(searched||retry?.day===day()&&Date.now()<retry.until)continue;
        searched=true;
        const venue=cleanVenue(meet.pick(id));
        if(!venue){retryCafe.set(id,{day:day(),until:Date.now()+30000});continue;}
        retryCafe.delete(id);
        setPhase(p,'invite');p.venue=venue;p.again=!!p.metAt;
      }
      p.unread=true;lastSent=day();save();
      hint(label(id)+' пишет вам · Сегодня → Люди');
      break;
    }
  }
  function read(){
    let changed=false;
    for(const p of Object.values(people))if(p.unread){changed=true;p.unread=false;}
    if(changed&&!root.zkNoSave&&typeof saveState==='function')saveState();
  }
  function list(){
    const rank=p=>p.unread?0:p.phase==='accepted'?1:p.phase==='invite'?2:p.muted?6:p.phase==='hurt'?3:4;
    return Object.keys(people).sort((a,b)=>{
      const x=current(a),y=current(b);return rank(x)-rank(y)||y.day-x.day;
    });
  }
  function reply(id,action){
    const p=current(id);if(!p||root.zkNoSave)return false;
    const pending=['invite','accepted'].includes(p.phase);
    if(action==='unmute'&&p.muted){p.muted=false;}
    else if(action==='mute'&&!p.muted){
      p.muted=true;p.unread=false;if(pending||p.phase==='later')setPhase(p,'declined');
    }else if(action==='accept'&&p.phase==='invite'&&!active()&&!p.muted){
      setPhase(p,'accepted');
    }else if(action==='later'&&pending)setPhase(p,'later');
    else if(action==='decline'&&pending)setPhase(p,'declined');
    else if(action==='apology'&&p.phase==='hurt'){
      setPhase(p,'friendly');p.apologized=true;
      const f=live(id);
      if(f)remember(f.p,'Прости за резкость.',line(id,'apology'));
    }else if(action==='invite'&&!p.muted&&['declined','friendly','done','later'].includes(p.phase)&&!active()&&!meeting){
      const venue=cleanVenue(meet.pick(id));
      if(!venue){hint('Не удалось подобрать открытое кафе поблизости. Попробуйте чуть позже.');return false;}
      setPhase(p,'accepted');p.venue=venue;p.again=!!p.metAt;
    }else if(action==='change'&&pending&&!meeting){
      const next=cleanVenue(meet.pick(id,p.venue.room));
      if(!next||next.room===p.venue.room)return false;
      p.venue=next;
    }else if(action==='route'&&p.phase==='accepted'){
      root.cityPhone?.close?.();
      if(typeof interior!=='undefined'&&interior&&meet.isHere(interior,p.venue)){
        if(!meeting)onEnter(interior);
        if(meeting&&!meet.seat(interior,id))hint('Подойдите к столику. Там вас ждёт '+label(id)+'.');
        return !!meeting;
      }
      return meet.route(p.venue);
    }else return false;
    if(p.phase!=='accepted'&&meeting?.id===id&&!meeting.started)leave(meeting.it);
    save();return true;
  }
  function remember(person,question,answer){
    if(!Array.isArray(person.memory))person.memory=[];
    if(question)person.memory.push({role:'user',content:question});
    if(answer)person.memory.push({role:'assistant',content:answer});
    if(person.memory.length>16)person.memory.splice(0,person.memory.length-16);
  }
  function onEnter(it,src){
    const id=active();if(!id||meeting||!it)return;
    const p=current(id);
    if(!meet.isHere(it,p.venue))return;
    const result=meet.enter(it,src,{id,venue:p.venue});
    if(!result?.ok){if(result?.message)hint(result.message);return;}
    meeting={it,id,host:result.host,friend:null,started:false};
    hint(label(id)+' уже за столиком. Подойдите и выберите «Сесть рядом».');
  }
  function leave(it){
    if(!meeting||it!==meeting.it)return;
    meeting=null;meet.leave(it);save();
  }
  function introduce(m,w){
    const p=current(m.id),other=notes.get(m.id).friend;
    if(meeting!==m||m.host!==w||m.friend||m.passed||p.phase==='hurt'||p.muted||
       current(other)?.muted||current(other)?.phase==='hurt')return;
    const friend=meet.addFriend(m.it,other);
    if(!friend){appendMsg('sys',label(other)+' пока не может подойти. Попробуйте чуть позже.');return;}
    m.friend=friend;
    const first=!p.introduced;p.introduced=true;
    const f=people[other]||(people[other]=record('friendly'));
    if(!f.through){f.through=m.id;f.throughAgain=!!p.again;}
    if(typeof folkOnChat==='function')folkOnChat(friend);
    const hello=first?line(m.id,'friend'):'Привет! Вот мы и в сборе.';
    remember(friend.p,'[За общим столом. Общий знакомый — '+label(m.id)+'.]',hello);
    remember(w.p,'[К столику подходит '+label(other)+'.]','Давайте посидим вместе!');
    appendMsg('sys',label(other)+' теперь за вашим столиком.');
    appendMsg('npc',label(other)+' · '+hello);
  }
  function updateChat(w){
    if(!meeting||!w?.residentMeet||typeof document==='undefined')return;
    const m=meeting,p=current(m.id),other=notes.get(m.id).friend;
    const log=document.getElementById('chatLog');if(!log||!p||!m.started)return;
    log.querySelector('.resident-options')?.remove();
    if(p.phase==='hurt'||p.muted||m.passed)return;
    const opts=document.createElement('div');opts.className='resident-options';
    function add(text,kind,fn){
      const b=document.createElement('button');b.type='button';b.className='btn';b.dataset.reply=kind;b.textContent=text;
      b.onclick=()=>{
        if(meeting!==m||chatNpc!==w||typeof chatRequest!=='undefined'&&chatRequest)return;
        fn();
      };opts.append(b);
    }
    const switchTo=n=>{if(n&&m.it.npcs.includes(n))openChat(n);};
    if(w===m.host&&!m.friend){
      const otherState=current(other);
      if(otherState?.phase==='hurt'||otherState?.muted)return;
      add((p.introduced?'Позвать':'Познакомиться')+' · '+label(other),'introduce',()=>{
        introduce(m,w);
        save();updateChat(w);
      });
    }else if(m.friend){
      const next=w===m.host?m.friend:m.host;
      add('Поговорить · '+next.p.name,'talk',()=>switchTo(next));
    }
    if(opts.childNodes.length){log.append(opts);log.scrollTop=log.scrollHeight;}
  }
  function onChat(w){
    if(!meeting||w!==meeting.host&&w!==meeting.friend)return;
    const m=meeting,p=current(m.id);
    if(w===m.host&&!m.started&&p.phase==='accepted'){
      m.started=true;p.metAt=day();p.metPlace=p.venue.name;setPhase(p,'met');
      const opening=line(m.id,'meet');
      remember(w.p,'[Встреча в кафе «'+p.metPlace+'»]',opening);
      appendMsg('npc',opening);
      const friend=current(notes.get(m.id).friend);
      if(!p.introduced&&!friend?.muted&&friend?.phase!=='hurt'){
        const invite=line(m.id,'intro');m.offer=invite;remember(w.p,null,invite);appendMsg('npc',invite);
      }
      save();
    }
    updateChat(w);
  }
  function context(w){
    const id=idOf(w),p=current(id);
    if(!p)return '';
    const out=[];
    if(p.phase==='hurt')out.push('Тебя задела резкость собеседника. Держи дистанцию, не зови гулять, спокойно прими извинение.');
    if(p.muted)out.push('Не предлагай переписку.');
    if(p.phase==='declined')out.push('Встречу отменили без обид.');
    if(p.phase==='invite'||p.phase==='accepted')out.push((p.phase==='accepted'?'Вы договорились встретиться':'Ты предлагаешь встречу')+' в кафе «'+p.venue.name+'».');
    if(p.metAt)out.push('У вас была встреча в «'+p.metPlace+'»'+(p.metAt===day()?' сегодня':p.metAt===day()-1?' вчера':'')+'.');
    if(p.through)out.push('Ваш общий знакомый — '+label(p.through)+'.');
    if(p.introduced)out.push('Вы знакомы за общим столом. Общий знакомый — '+label(notes.get(id).friend)+'.');
    if(meeting&&(meeting.host===w||meeting.friend===w)){
      out.push('Вы за столом в кафе, '+(meeting.friend?'с вами '+(w===meeting.host?meeting.friend:meeting.host).p.name:'пока вдвоём')+'.');
      if(w.tableF?.ordered)out.push('Заказ: '+w.tableF.ordered+'.');
    }
    return out.join(' ');
  }
  function boundary(w){
    if(current(idOf(w))?.phase==='hurt')return 'Я пока не хочу никуда идти. Мне было неприятно это слышать.';
    if(w?.residentMeet)return 'Давай пока посидим здесь, за нашим столиком.';
    return '';
  }
  function goal(){
    const id=active();if(!id||meeting)return null;
    const p=people[id];
    return {id:'resident-'+id,context:'Встреча в кафе',title:label(id)+' · '+p.venue.name,
      text:'Подойдите к столику. Изменить договорённость можно в «Сегодня» → «Люди».',
      label:'К месту встречи',run:()=>reply(id,'route')};
  }
  root.residentLife={load,dump,read,tick,onTurn,onChat,onEnter,leave,quickReply,context,boundary,reply,list,current,message,active,label,
    atTable:id=>meeting?.id===id,unread:()=>list().filter(id=>current(id).unread)};
  root.cityObjectives?.register({priority:105,read:goal});
})(window);
