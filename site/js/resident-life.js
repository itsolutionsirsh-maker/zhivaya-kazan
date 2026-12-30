// Личные встречи живут в сохранении игрока. Время берём из тех же часов, что и расписания жителей.
(function(root){
  'use strict';
  const notes=root.residentNotes,meet=root.residentMeet,director=root.residentDirector;
  if(!notes||!meet)return;
  const phases=new Set(['waiting','later','invite','accepted','met','done','friendly','declined','hurt']);
  let people={},lastSent=0,meeting=null,seeded=false;
  const retryCafe=new Map(),requests=root.residentConfidence;
  const day=()=>Math.max(1,Math.floor(clock.day));
  const date=n=>Number.isSafeInteger(n)&&n>0&&n<1e6?n:0;
  const idOf=w=>w?.folk||w?.p?.folk||w?.companionOf?.folk;
  const active=()=>Object.keys(people).find(id=>people[id].phase==='accepted');
  const current=id=>people[id]||null;
  const label=id=>notes.get(id)?.name||'';
  const live=id=>typeof FOLK!=='undefined'&&FOLK.list.find(f=>f.id===id);
  // Ветка принадлежит конкретному человеку. Пара делит две истории и не повторяет рассказ от другого лица.
  const bits={a:1,b:2};
  function episode(id,key){
    const rows=notes.get(id)&&root.residentEpisodes?.[id];
    return Array.isArray(rows)&&(key==='a'||key==='b')?rows[key==='a'?0:1]:null;
  }
  function arcOf(id,arc=current(id)?.arc){
    const e=episode(id,arc?.key);
    return e?{e,choice:e.choices[arc.choice-1]}:null;
  }
  function restoreArc(id,p,s){
    if(Number.isInteger(s.told)&&s.told>0&&s.told<=3)p.told=s.told;
    if(episode(id,s.lastArc?.key)&&[1,2].includes(s.lastArc.choice)){
      p.lastArc={key:s.lastArc.key,choice:s.lastArc.choice};
      p.told=(p.told||0)|bits[p.lastArc.key];
    }
    const key=s.arc?.key,choice=s.arc?.choice;
    if(!episode(id,key)||![0,1,2].includes(choice))return;
    if(p.muted||!['waiting','later','invite','accepted','met','done'].includes(p.phase))return;
    if(!choice&&p.phase!=='waiting')return;
    p.told=(p.told||0)|bits[key];
    p.arc={key,choice};
  }
  function available(w){
    const id=idOf(w),card=notes.get(id),p=current(id);
    if(!card||root.zkNoSave||w.residentMeet||w.isInterior||w.companion||w.sitBy||w.rally||p?.muted||p?.arc&&p.phase!=='done')return null;
    if(p?.request||p?.plan||p?.chapter&&!p.chapter.delivered)return null;
    if(p&&p.phase!=='waiting'&&!(p.phase==='done'&&day()-p.day>=3)&&p.phase!=='friendly')return null;
    const used=(p?.told||0)|(current(card.friend)?.told||0);
    const choices={};
    for(const key of ['a','b']){
      const e=episode(id,key);
      if(e&&!(used&bits[key]))choices[key]=e.hint;
    }
    return Object.keys(choices).length?choices:null;
  }
  const opener='Расскажешь, что у тебя случилось?';
  function askedForStory(text){
    return text===opener||/^(?:а |ну |слушай,? )?(?:расскаж(?:и|ешь),? (?:мне )?(?:историю|что-нибудь|что у тебя|про себя)|что (?:у тебя )?(?:случилось|интересного|новенького|нового)|есть (?:какая-нибудь )?история)(?:[ ,.!?]|$)/i.test(text.trim());
  }
  function offers(w,text){
    if(root.cityBrief?.topic?.(w,text)||!meaningful(text)||reaction(text)||/^(?:не |хватит|откаж|нет|никак|закончи|пока|до свидания)/i.test(text.trim()))return null;
    return available(w);
  }
  function fallback(w,text,local,answer=local){
    // При прямой просьбе история доступна и со старым сервером, который ещё не присылает beat.
    if(answer?.beat||answer?.action!=='none'||local?.sure!==false||local.action!=='none'||(answer!==local&&text!==opener))return answer;
    const topics=offers(w,text);
    if(!topics||!askedForStory(text)&&!notes.topic(idOf(w),text))return answer;
    return {action:'none',reply:'Тут как раз нужен твой совет.',beat:Object.keys(topics)[0]};
  }
  function storyLine(id,kind){
    const p=current(id),arc=arcOf(id);
    if(!arc?.choice)return '';
    const {choice,e}=arc;
    if(kind==='invite'){
      const cafe=p.venue.name.replace(/^кафе\s+/i,'').replace(/^[«"]|[»"]$/g,'');
      return choice.invite+' '+(cafe&&cafe.length<=52?'Встретимся в кафе «'+cafe+'»?':'Встретимся в кафе?');
    }
    if(kind==='meet')return choice.meet;
    if(kind==='followup')return choice.after;
    if(kind==='intro')return 'А ещё об этом знает '+label(notes.get(id).friend)+'. Позвать к нам?';
    if(kind==='friend')return 'Привет! Я '+label(notes.get(id).friend)+'. '+e.guest;
    return '';
  }
  // Явный выбор доступен и за пределами чата. Любое постороннее «да» остаётся обычным ответом.
  function decisions(id){
    const p=current(id),arc=arcOf(id);
    if(p?.phase!=='waiting'||p.muted||!arc||arc.choice)return [];
    return [['story1',arc.e.choices[0].label],['story2',arc.e.choices[1].label],['pass','Не сейчас']];
  }
  function advice(w,text){
    if(root.zkNoSave||!w||w.residentMeet||w.companion||w.isInterior||w.sitBy||w.rally||
       !meaningful(text)||reaction(addressed(w,text))||/^(нет|не хочу|не знаю|отстань|пока)(?:[,.!?\s]|$)/i.test(text))return null;
    const id=idOf(w),options=decisions(id);
    if(!options.length)return null;
    return {ask:arcOf(id).e.ask,first:options[0][1],second:options[1][1]};
  }
  function direction(w,text){
    if(!meeting?.started||meeting.host!==w||current(meeting.id)?.request||root.zkNoSave||!meaningful(text)||reaction(addressed(w,text)))return null;
    const id=meeting.id;
    return director?.directions(id,current(id),current(notes.get(id).friend),!!meeting.friend&&!meeting.passed)||null;
  }
  function profile(id){
    const p=current(id),b=director?.profile(id,p);
    return requests?.profile(id,p,b)||b;
  }
  function canAsk(id){
    return !root.zkNoSave&&!meeting&&!active()&&!!requests?.canAsk(id,current(id),people,day());
  }
  function thread(id){return requests?.thread(id,current(id));}
  function refusal(id,isDate){
    return director?.invitation?.(id,current(id),day(),isDate)||'';
  }
  async function writeBack(id,text){
    const p=current(id);
    if(!requests||!p?.request||!thread(id)?.active||thread(id).busy||root.zkNoSave)return false;
    const r=reaction(addressed({p:{name:label(id)}},String(text)));
    if(r==='mute')return reply(id,'mute');
    if(r==='hurt'){
      director.mark(p,'hurt',day());setPhase(p,'hurt');save();return true;
    }
    const canMeet=()=>!active()&&!meeting&&!Object.values(people).some(q=>q.phase==='invite')&&!refusal(id,false);
    return requests.answer(id,p,text,{
      current:()=>current(id)===p,day,save,canMeet,other:()=>current(notes.get(id).friend),
      visible:()=>root.cityPhone?.viewingPeople?.(),
      description(){
        const f=live(id),who=f?.p||f||{},bio=profile(id);
        return [label(id),who.age,who.job,who.trait,bio.preferences,bio.stage,
          bio.scores.map(([k,v])=>k+' '+v+'/3').join(', '),director.context(id,p)].filter(Boolean).join('. ');
      },
      offer(){
        const venue=cleanVenue(meet.pick(id));
        if(!venue)return false;
        setPhase(p,'invite');p.venue=venue;p.again=true;return true;
      }
    });
  }
  function chapterActions(id){return director?.actions(id,current(id))||[];}
  function canDate(id){
    if(current(id)?.request||!director?.dateEligible(current(id))||active()||meeting||root.zkNoSave)return false;
    const f=live(id)||[root.cityFolk,root.cityFolk2,root.cityFolk3,root.cityFolkColor]
      .map(rows=>rows?.find(r=>r.id===id)).find(Boolean);
    return Number(f?.p?.age||f?.age)>=18;
  }
  function typedChoice(w,text){
    if(w.residentMeet)return false;
    const id=idOf(w),options=decisions(id);
    if(!options.length)return false;
    const norm=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[.!\s]+$/,'').trim();
    const key=norm(text);
    const choice=options.find(([,label])=>norm(label)===key)?.[0]||
      (/^(1|первое|первый вариант)$/.test(key)?'story1':/^(2|второе|второй вариант)$/.test(key)?'story2':'');
    return !!choice&&decide(id,choice,w);
  }
  function decide(id,action,w){
    const choice=decisions(id).find(([k])=>k===action);
    if(!choice||root.zkNoSave)return false;
    const p=current(id);
    let answer;
    if(action==='pass'){
      delete p.arc;setPhase(p,'friendly');answer='Хорошо, поговорим о другом.';
    }else{
      director?.mark(p,'advice',day());
      p.arc.choice=action==='story1'?1:2;
      setPhase(p,'waiting');p.first=day();answer=arcOf(id).choice.reply;
    }
    const person=w?.p||live(id)?.p;
    if(person)remember(person,choice[1],answer);
    if(w){
      if(typeof document!=='undefined')document.getElementById('chatLog')?.querySelector('.episode-options')?.remove();
      appendMsg('me',choice[1]);appendMsg('npc',answer);
      if(action!=='pass')appendMsg('sys','Продолжение придёт в «Сегодня» → «Люди» в один из следующих дней.');
    }
    save();return true;
  }
  // Публичный вопрос Алии в начале игры. В историю попадает лишь явный ответ.
  // Обычные приглашения и встречи продолжают ту же ветку, в том числе после перезагрузки.
  const openingId='caliya';
  function canInviteNow(){
    return !meeting&&!active()&&!Object.values(people).some(p=>p.phase==='invite');
  }
  const opening={
    offer(){
      if(current(openingId)||!canInviteNow()||!available({folk:openingId})?.a)return null;
      return episode(openingId,'a');
    },
    answer(action){
      if(!['story1','story2'].includes(action)||!opening.offer())return false;
      const p=people[openingId]=record('waiting');
      p.told=bits.a;p.arc={key:'a',choice:0};p.opening=true;
      director?.mark(p,'talk',day());
      return decide(openingId,action);
    },
    invite(){
      const p=current(openingId);
      if(root.zkNoSave||!p?.opening||p.phase!=='waiting'||p.muted||p.request||p.chapter||!canInviteNow())return false;
      const venue=cleanVenue(meet.pick(openingId));
      if(!venue)return false;
      setPhase(p,'invite');p.venue=venue;p.unread=true;lastSent=day();save();
      return true;
    }
  };

  // Ответ на оклик на улице использует ту же бронь, встречу и продолжение,
  // что и переписка. Сам оклик и просмотр вариантов не начинают отношения.
  const street={
    free(){
      return !root.zkNoSave&&canInviteNow()&&!Object.values(people).some(p=>
        !p.muted&&(p.opening||p.phase==='later'||p.phase==='met'||p.phase==='waiting'||
          p.request||p.plan||p.chapter&&!p.chapter.delivered));
    },
    offer(w){
      const id=idOf(w),card=notes.get(id),p=current(id),f=live(id);
      if(!card||!f||f.w!==w||f.p!==w.p||w.state!=='folkStay'||!street.free()||
        p&&(p.muted||p.phase!=='friendly'||p.day>=day()||p.chapter))return null;
      return card.invite;
    },
    accept(w,v){
      const text=street.offer(w),venue=cleanVenue(v);
      if(!text||!venue||!meet.available(venue))return false;
      const id=idOf(w),p=people[id]??=record('friendly');
      setPhase(p,'accepted');p.venue=venue;
      director?.mark(p,'talk',day());
      if(typeof folkOnChat==='function')folkOnChat(w);
      remember(w.p,null,text);
      remember(w.p,'[Договорились встретиться в кафе «'+venue.name+'».]',message(id));
      save();return true;
    }
  };

  function paintStory(w,suggestion){
    if(typeof document==='undefined'||typeof chatNpc==='undefined'||chatNpc!==w||w.residentMeet)return;
    const log=document.getElementById('chatLog');if(!log)return;
    log.querySelector('.episode-options')?.remove();
    const id=idOf(w),items=decisions(id),pending=items.length>0;
    const p=current(id);
    if(p&&director){
      const job=document.getElementById('npcJob');
      if(job)job.textContent=['Персонаж игры',w.p.job,director.status(p)].filter(Boolean).join(' · ');
    }
    if(!pending&&!available(w))return;
    const box=document.createElement('div');box.className='episode-options';
    const add=(key,text,fn)=>{
      const b=document.createElement('button');b.className='btn';b.type='button';b.textContent=text;b.dataset.reply=key;
      b.onclick=()=>{
        if(!box.isConnected||chatNpc!==w||chatRequest)return;
        fn();
      };
      box.append(b);
    };
    if(pending){
      const arc=arcOf(id);
      const guess=suggestion==='first'?items[0]:suggestion==='second'?items[1]:null;
      if(guess){
        const offered=p.arc;
        const title=document.createElement('span');title.textContent='Твой совет — «'+guess[1]+'»';box.append(title);
        add('confirmAdvice','Да, так и сделаем',()=>{
          if(current(id)?.arc===offered)decide(id,guess[0],w);
          else paintStory(w);
        });
        add('otherAdvice','Другой вариант',()=>paintStory(w));
        log.append(box);log.scrollTop=log.scrollHeight;return;
      }
      if(w.p.memory.at(-1)?.content!==arc.e.ask){
        const title=document.createElement('span');title.textContent=arc.e.ask;box.append(title);
      }
      for(const [key,caption] of items)add(key,caption,()=>{
        box.remove();decide(id,key,w);
      });
    }else add('episode','Что у тебя случилось?',()=>{
      const input=document.getElementById('chatInput');
      if(input.value.trim()){input.focus();return;}
      input.value=opener;sendChat();
    });
    if(pending){
      const note=document.createElement('small');note.textContent='Можно ответить своими словами';box.append(note);
    }
    log.append(box);log.scrollTop=log.scrollHeight;
  }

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
    requests?.cancelAll();people={};lastSent=0;meeting=null;seeded=false;retryCafe.clear();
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
        if(s.through===notes.get(id).friend){
          p.through=s.through;p.throughAgain=s.throughAgain===true;
          if(episode(s.through,s.throughKey))p.throughKey=s.throughKey;
        }
        p.apologized=s.apologized===true;
        if(p.phase==='invite'||p.phase==='accepted'){
          p.venue=cleanVenue(s.venue);
          if(!p.venue||p.muted){p.phase='friendly';p.unread=false;delete p.venue;}
          else if(p.phase==='accepted'&&active())p.phase='invite';
        }
        restoreArc(id,p,s);
        if(id===openingId&&s.opening===true&&p.arc?.key==='a'&&p.arc.choice&&['invite','waiting'].includes(p.phase))p.opening=true;
        director?.restore(p,s,day());requests?.restore(id,p,s,day());people[id]=p;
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
    if(['hurt','declined','waiting'].includes(phase)){
      requests?.dismiss(p,day());director?.clear(p);
    }
    if(p.phase==='done'&&p.arc?.choice&&phase!=='done')p.lastArc=p.arc;
    if(p.arc&&(!p.arc.choice&&phase!=='waiting'||p.phase==='done'&&phase!=='done'||phase==='hurt'||phase==='declined'))delete p.arc;
    if(phase!=='waiting'&&phase!=='invite'||!p.arc)delete p.opening;
    p.phase=phase;p.day=day();p.unread=false;
    if(phase!=='accepted'&&phase!=='invite')delete p.venue;
    if(phase!=='friendly')delete p.apologized;
  }
  function line(id,kind){
    const p=current(id);
    if(p?.request&&kind==='meet')return requests.describe(id,p);
    if(p?.date&&kind==='meet')return 'Как хорошо, что мы выбрались вдвоём. Знаешь, что мне запомнилось с нашей первой встречи? Давай угадаем по очереди.';
    if(p?.date&&kind==='followup')return 'Спасибо за свидание. По дороге домой весь город казался чуть тише. В следующий раз место выбираю я?';
    return storyLine(id,kind)||notes.line(id,kind,{again:!!p?.again,topic:p?.topic||'',place:p?.venue?.name||p?.metPlace||'',days:Math.max(0,(p?.day||day())-(p?.first||day()))});
  }
  function message(id){
    const p=current(id);if(!p)return '';
    const arc=arcOf(id);
    const personal=requests?.describe(id,p);
    if(personal)return personal;
    if(p.chapter&&director)return director.chapterText(id,p);
    if(p.date&&p.phase==='invite')return 'Всё в силе? Можно встретиться вдвоём в «'+p.venue.name+'».';
    if(p.date&&p.phase==='accepted')return 'Тогда это свидание! Жду тебя в кафе «'+p.venue.name+'». Будем вдвоём.';
    switch(p.phase){
      case 'waiting': return arc?(arc.choice?arc.choice.reply:arc.e.ask):'';
      case 'invite': return line(id,'invite');
      case 'accepted': return 'Договорились! Встретимся в кафе «'+p.venue.name+'». Ищи меня за столиком.';
      case 'later': return 'Хорошо, спишемся завтра.';
      case 'declined': return 'Понимаю. Если захочешь встретиться, дай знать.';
      case 'hurt': return line(id,'hurt');
      case 'met': return line(id,'meet');
      case 'done': return line(id,'followup');
      case 'friendly':
        if(p.apologized)return line(id,'apology');
        if(p.throughKey)return episode(p.through,p.throughKey).guest;
        return p.through?notes.line(p.through,'friend',{again:p.throughAgain}):'';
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
  function addressed(w,text){
    const name=w.p?.name||'';
    return name&&text.toLowerCase().startsWith(name.toLowerCase())&&/^[,\s!]/.test(text.slice(name.length))?
      text.slice(name.length).replace(/^[,\s!]+/,''):text;
  }
  function quickReply(w,text){
    const city=root.cityBrief?.reply?.(w,text);if(city)return city;
    const id=idOf(w);if(!notes.get(id))return '';
    text=addressed(w,text);
    const p=current(id),r=reaction(text);
    const intro=w.residentMeet?introAnswer(w,text):'';
    if(intro==='yes')return 'Сейчас позову!';
    if(intro==='no')return 'Хорошо, посидим вдвоём.';
    if(r==='mute')return 'Хорошо, больше писать не буду.';
    if(r==='hurt')return line(id,'hurt');
    if(r==='apology'&&p?.phase==='hurt')return line(id,'apology');
    if(p?.phase==='hurt'&&/^(?:привет|салам|как дела|пойдем|пойдём|давай|пошли|идём|идем)(?:[\s!,.?]|$)/i.test(text.trim()))return line(id,'hurt');
    if((p?.arc?.choice||p?.lastArc)&&/^(?:ты )?помнишь,? (?:мой совет|что я (?:тебе )?(?:по)?советовал[аи]?|что я (?:тебе )?предложил[аи]?)[?!. ]*$/i.test(text.trim())){
      const remembered=arcOf(id,p.arc?.choice?p.arc:p.lastArc);
      return 'Помню! Твой совет — «'+remembered.choice.label+'».';
    }
    if(p?.through&&!p.muted&&p.phase!=='hurt'&&/^(?:ты )?(?:откуда (?:ты )?меня знаешь|где мы познакомились|кто нас познакомил|как мы познакомились)[?!. ]*$/i.test(text.trim())){
      const shared=p.throughKey&&episode(p.through,p.throughKey);
      return 'Мы же сидели за одним столиком! Помнишь, с нами '+label(p.through)+'?'+(shared?' Тогда ещё была история «'+shared.title+'».':'');
    }
    if(p?.metAt&&/^(?:ты )?помнишь,? где мы (?:были|сидели|встречались|виделись)(?: вчера)?[?!. ]*$/i.test(text.trim())){
      return 'Конечно. Мы с тобой сидели в «'+p.metPlace+'».'+(p.introduced?' Помнишь, кто к нам подсел? '+label(notes.get(id).friend)+'!':'');
    }
    return '';
  }
  function onTurn(w,text,reply,beat,plan,liveAnswer=false){
    const id=idOf(w);
    if(!notes.get(id)||!reply||!text||root.zkNoSave||root.cityBrief?.topic?.(w,text))return;
    const r=reaction(addressed(w,text));let p=current(id);
    if(!p&&!r&&!meaningful(text))return;
    if(!p)p=people[id]=record('waiting');
    if(r==='mute'){
      p.muted=true;setPhase(p,'declined');
    }else if(r==='hurt'){
      if(p.phase!=='hurt')director?.mark(p,'hurt',day());
      setPhase(p,'hurt');
    }else if(r==='apology'&&p.phase==='hurt'){
      director?.mark(p,'apology',day());setPhase(p,'waiting');p.first=day();
    }else if(!p.muted&&p.phase!=='hurt'&&p.phase!=='declined'){
      if(meaningful(text)&&!r)director?.mark(p,'talk',day());
      if(meeting?.started&&meeting.host===w&&p.phase==='met'){
        if(liveAnswer&&direction(w,text))meeting.considered=true;
        if((plan==='personal'||plan==='circle')&&direction(w,text)?.[plan])p.plan=plan;
        // Без запроса к модели можно прямо попросить продолжить разговор.
        if(!plan&&!liveAnswer&&!reaction(text)){
          const t=text.toLowerCase().replace(/ё/g,'е').trim();
          const explicit=/^(?:давай |хочу |хочется )?(?:встретимся |пообщаться |продолжим )?(?:вдвоем|наедине|без компании)[.! ]*$/.test(t)?'personal':
            /^(?:давай |люблю |хочу )?(?:всей компанией|вместе с друзьями|общаться с друзьями)[.! ]*$/.test(t)?'circle':'';
          if(explicit&&direction(w,text)?.[explicit])p.plan=explicit;
        }
        if(/^(?:больше )?(?:не надо продолжения|не будем продолжать|не хочу продолжения|без продолжения)[.! ]*$/i.test(text.trim())){
          meeting.skip=true;delete p.plan;
        }
      }
      const free=!p.request&&!p.plan&&(!p.chapter||p.chapter.delivered);
      const again=p.phase==='done'&&day()-p.day>=3||p.phase==='friendly'&&!w.residentMeet;
      if(free&&again&&meaningful(text)){
        setPhase(p,'waiting');p.first=day();
      }
      if(p.phase==='waiting'){
        p.topic=notes.topic(id,text)||p.topic;
        if((beat==='a'||beat==='b')&&offers(w,text)?.[beat]){
          p.arc={key:beat,choice:0};p.told=(p.told||0)|bits[beat];
          const ask=arcOf(id).e.ask;
          remember(w.p,null,ask);
          if(typeof chatNpc!=='undefined'&&chatNpc===w)appendMsg('npc',ask);
        }
      }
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
      return !p.muted&&(!p.arc||p.arc.choice)&&p.day<day()&&['met','later','waiting'].includes(p.phase);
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
    const ready=queue();
    // Обещанные на завтра встречи и весточки после встречи идут первыми.
    const author=(!ready.length||current(ready[0]).phase==='waiting')&&
      (director?.advance(people,day())||requests?.advance(people,day()));
    if(author){
      current(author).unread=true;lastSent=day();save();
      hint(label(author)+' пишет вам · Сегодня → Люди');
      return;
    }
    let searched=false;
    for(const id of ready){
      const p=current(id);
      if(p.phase==='met'){
        setPhase(p,'done');
        if(p.request?.step==='table')requests.dismiss(p,day(),'finish');
      }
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
    const rank=p=>p.unread?0:p.phase==='accepted'?1:p.phase==='invite'?2:p.request?3:p.muted?6:p.phase==='hurt'?4:5;
    return Object.keys(people).sort((a,b)=>{
      const x=current(a),y=current(b);return rank(x)-rank(y)||y.day-x.day;
    });
  }
  function reply(id,action){
    if(['story1','story2','pass'].includes(action))return decide(id,action);
    const p=current(id);if(!p||root.zkNoSave)return false;
    if(action==='ask'&&canAsk(id)){requests.begin(id,p,day());save();return true;}
    if(action==='pause'&&thread(id)?.active){requests.dismiss(p,day(),'respect');p.unread=false;save();return true;}
    if(p.request&&(action==='invite'||action==='date'))return false;
    if(director?.respond(id,p,action,day())){save();return true;}
    if(action==='date'&&!canDate(id))return false;
    const pending=['invite','accepted'].includes(p.phase);
    if(action==='unmute'&&p.muted){p.muted=false;}
    else if(action==='mute'&&!p.muted){
      p.muted=true;p.unread=false;requests?.dismiss(p,day());director?.clear(p);
      const friend=current(notes.get(id).friend);
      if(friend?.plan==='circle')delete friend.plan;
      if(pending||p.phase==='later'||p.arc)setPhase(p,'declined');
    }else if(action==='accept'&&p.phase==='invite'&&!active()&&!p.muted){
      setPhase(p,'accepted');
    }else if(action==='later'&&pending)setPhase(p,'later');
    else if(action==='decline'&&pending)setPhase(p,'declined');
    else if(action==='apology'&&p.phase==='hurt'){
      director?.mark(p,'apology',day());setPhase(p,'friendly');p.apologized=true;
      const f=live(id);
      if(f)remember(f.p,'Прости за резкость.',line(id,'apology'));
    }else if((action==='invite'||action==='date')&&(!p.chapter||p.chapter.delivered)&&!p.muted&&['declined','friendly','done','later'].includes(p.phase)&&!active()&&!meeting){
      const no=refusal(id,action==='date');
      if(no){hint(label(id)+' · '+no);return false;}
      const venue=cleanVenue(meet.pick(id));
      if(!venue){hint('Не удалось подобрать открытое кафе поблизости. Попробуйте чуть позже.');return false;}
      director?.clear(p);
      if(action==='date')p.date=true;
      setPhase(p,'accepted');p.venue=venue;p.again=!!p.metAt;
    }else if(action==='change'&&pending&&!meeting){
      const next=cleanVenue(meet.pick(id,p.venue.room));
      if(!next||next.room===p.venue.room)return false;
      p.venue=next;
    }else if((action==='route'||action==='walk')&&p.phase==='accepted'){
      root.cityPhone?.close?.();
      if(typeof interior!=='undefined'&&interior&&meet.isHere(interior,p.venue)){
        if(!meeting)onEnter(interior);
        if(meeting&&!meet.seat(interior,id))hint('Подойдите к столику. Там вас ждёт '+label(id)+'.');
        return !!meeting;
      }
      return meet.route(p.venue,action==='walk');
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
    hint(label(id)+' уже здесь. Подойдите к столику и нажмите «Сесть рядом».');
  }
  function leave(it){
    if(!meeting||it!==meeting.it)return;
    const p=current(meeting.id);
    if(meeting.started&&!meeting.skip&&!meeting.considered&&!p.plan&&p.arc?.choice){
      const routes=direction(meeting.host,'До встречи!');
      if(routes?.circle)p.plan='circle';
      else if(routes?.personal)p.plan='personal';
    }
    meeting=null;meet.leave(it);save();
  }
  function introduce(m,w){
    const p=current(m.id),other=notes.get(m.id).friend;
    if(meeting!==m||m.host!==w||m.friend||m.passed||p.date||p.phase==='hurt'||p.muted||
       current(other)?.muted||current(other)?.phase==='hurt')return;
    const friend=meet.addFriend(m.it,other);
    if(!friend){appendMsg('sys',label(other)+' пока не может подойти. Попробуйте чуть позже.');return;}
    m.friend=friend;
    const first=!p.introduced;p.introduced=true;
    const f=people[other]||(people[other]=record('friendly'));
    if(first)director?.mark(p,'introduced',day());
    if(!f.through){director?.mark(f,'introduced',day());f.through=m.id;f.throughAgain=!!p.again;}
    if(p.arc?.choice)f.throughKey=p.arc.key;
    if(typeof folkOnChat==='function')folkOnChat(friend);
    const hello=first||p.arc?.choice?line(m.id,'friend'):'Привет! Вот мы и в сборе.';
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
    const speaker=current(idOf(w));
    if(p.phase==='hurt'||p.muted||speaker?.phase==='hurt'||speaker?.muted||m.passed||p.date||p.request)return;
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
    if(root.residentCompany?.available(w))add('Общий стол игроков','company',()=>root.residentCompany.open(w));
    if(opts.childNodes.length){log.append(opts);log.scrollTop=log.scrollHeight;}
  }
  function onChat(w){
    paintStory(w);
    if(!meeting||w!==meeting.host&&w!==meeting.friend)return;
    const m=meeting,p=current(m.id);
    if(w===m.host&&!m.started&&p.phase==='accepted'){
      if(p.request?.step==='invite'){p.request.step='table';p.request.day=day();}
      if(p.bond?.hurt&&p.bond.history?.filter(m=>['apology','hurt','pressure'].includes(m.event)).at(-1)?.event==='apology')director?.mark(p,'reconcile',day());
      director?.mark(p,'table',day());
      root.CityPulse?.recordMeeting?.();
      m.started=true;p.metAt=day();p.metPlace=p.venue.name;setPhase(p,'met');
      const opening=line(m.id,'meet');
      remember(w.p,'[Встреча в кафе «'+p.metPlace+'»]',opening);
      appendMsg('npc',opening);
      const friend=current(notes.get(m.id).friend);
      if(!p.request&&!p.date&&!p.introduced&&!friend?.muted&&friend?.phase!=='hurt'){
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
    const arc=arcOf(id);
    if(arc){
      const result=arc.choice;
      out.push('Общая история «'+arc.e.title+'». '+(result?
        'Совет игрока — «'+result.label+'». '+(p.phase==='done'?result.after:p.phase==='met'?result.meet:result.reply+' Развязка пока неизвестна, не придумывай её.'):
        'Твой вопрос — «'+arc.e.ask+'». Не решай за игрока. Игрок может нажать кнопку или написать номер варианта.'));
    }
    if(p.lastArc&&!p.arc&&!p.muted){
      const last=arcOf(id,p.lastArc);
      out.push('Раньше в истории «'+last.e.title+'» игрок подсказал «'+last.choice.label+'». Итог — '+last.choice.after);
    }
    if(director)out.push(director.context(id,p));
    if(requests&&(!meeting||!meeting.friend)){
      out.push(requests.context(id,p));
      // Общий знакомый помнит только разрешённое обращение, без переписки и советов.
      const other=notes.get(id).friend,source=current(other);
      const shared=source?.keepsakes?.find(m=>m.end==='other');
      if(shared&&!p.muted&&!source.muted&&p.phase!=='hurt'){
        const issue=root.residentSecrets[other][shared.index];
        out.push('Твой знакомый — '+label(other)+'. Вспомни только если спросят про «'+issue.title+'». Со слов знакомого: '+issue.friend);
      }
    }
    if(p.phase==='hurt')out.push('Тебя задела резкость собеседника. Держи дистанцию, не зови гулять, спокойно прими извинение.');
    if(p.muted)out.push('Не предлагай переписку.');
    if(p.phase==='declined')out.push('Встречу отменили без обид.');
    if(p.phase==='invite'||p.phase==='accepted')out.push((p.phase==='accepted'?'Вы договорились встретиться':'Ты предлагаешь встречу')+' в кафе «'+p.venue.name+'».');
    if(p.metAt)out.push('У вас была встреча в «'+p.metPlace+'»'+(p.metAt===day()?' сегодня':p.metAt===day()-1?' вчера':'')+'.');
    if(p.through)out.push('Ваш общий знакомый — '+label(p.through)+'.');
    if(p.throughKey){
      const e=episode(p.through,p.throughKey);
      out.push('За столиком вы познакомились на истории «'+e.title+'». Твои слова о ней — «'+e.guest+'».');
    }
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
    const id=active();
    if(!id&&!meeting&&current(openingId)?.opening&&current(openingId).phase==='invite'){
      return {id:'opening-invite',context:'Приглашение в кафе',title:'Алия ждёт ответа',
        text:message(openingId),label:'Открыть приглашение',run:()=>root.cityPhone?.open('people')};
    }
    if(!id||meeting)return null;
    const p=people[id];
    return {id:'resident-'+id,context:'Встреча в кафе',title:label(id)+' · '+p.venue.name,
      text:'Подойдите к столику. Изменить договорённость можно в «Сегодня» → «Люди».',
      label:'К месту встречи',run:()=>reply(id,'route')};
  }
  root.residentLife={opening,street,canAsk,writeBack,thread,refusal,advice,direction,profile,chapterActions,canDate,offers,fallback,decisions,typedChoice,paintStory,load,dump,read,tick,onTurn,onChat,onEnter,leave,quickReply,context,boundary,reply,list,current,message,active,label,
    atTable:id=>meeting?.id===id,unread:()=>list().filter(id=>current(id).unread)};
  root.cityObjectives?.register({priority:105,read:goal});
})(window);
