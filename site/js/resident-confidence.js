// Личные просьбы. В сохранении остаются события, но не текст личной переписки.
(function(root){
  'use strict';
  const stories=root.residentSecrets,notes=root.residentNotes,director=root.residentDirector;
  if(!stories||!director||!notes)return;
  const chats=new WeakMap(),pending=new Map();
  const open=['ask','detail'],waiting=['help','friend','table'];
  const endings={finish:'Дело получилось',other:'Помог общий знакомый',respect:'Дали друг другу время',
    withdraw:'Разговор отложили',pressure:'Напряжённый разговор',cancel:'Прервали разговор',cancelMeeting:'Отменили встречу'};
  const clean=t=>(typeof modClean==='function'?modClean(t):String(t)).replace(/\s+/g,' ').trim();
  const date=(v,day)=>Number.isSafeInteger(v)&&v>0?Math.min(day,v):0;
  const story=(id,r)=>stories[id]?.[r?.index];
  const friend=id=>notes.get(notes.get(id).friend).name;
  function restore(id,p,s,day){
    const prior=s.keepsakes;
    if(Array.isArray(prior)){
      for(const m of prior.slice(0,2)){
        if(!m||![0,1].includes(m.index)||typeof m.end!=='string'||!Object.hasOwn(endings,m.end)||!date(m.day,day)||
           !story(id,m)||p.keepsakes?.some(x=>x.index===m.index))continue;
        (p.keepsakes??=[]).push({index:m.index,end:m.end,day:date(m.day,day)});
      }
    }
    const r=s.request;
    if(!r||p.muted||!date(r.day,day)||![0,1].includes(r.index)||!story(id,r)||p.plan||p.date||p.chapter||
       p.keepsakes?.some(x=>x.index===r.index))return;
    if(r.step==='invite'?!['invite','accepted','later'].includes(p.phase):
       r.step==='table'?!['met','done'].includes(p.phase):
       ![...open,...waiting].includes(r.step)||!['done','friendly'].includes(p.phase))return;
    p.request={index:r.index,step:r.step,day:date(r.day,day),turns:Math.min(6,date(r.turns,6))};
  }
  function finish(p,end,day){
    if(!p.request)return;
    (p.keepsakes??=[]).push({index:p.request.index,end,day});
    delete p.request;
  }
  function last(p){return p?.keepsakes?.at(-1);}
  function summary(id,m){return story(id,m).title+' · '+endings[m.end];}
  function describe(id,p){
    const r=p?.request,e=story(id,r);
    if(r){
      if(r.step==='ask')return e.ask;
      if(r.step==='detail')return e.detail;
      if(r.step==='friend')return 'Попробую поговорить лично. Наша переписка останется между нами.';
      if(r.step==='help')return 'Спасибо, теперь есть с чего начать. Напишу, как всё пройдёт.';
      if(r.step==='table')return e.meet;
      if(r.step==='invite'&&p.phase==='later')return 'Давай завтра выберем место.';
      if(r.step==='invite')return p.phase==='accepted'?'Договорились, жду в «'+p.venue.name+'».':'Давай обсудим это без лишних ушей? Можно в «'+p.venue.name+'».';
    }
    const m=last(p);
    if(!m||!['done','friendly'].includes(p.phase)||p.chapter||m.day<p.day||p.apologized)return '';
    const previous=story(id,m);
    return {finish:previous.finish,other:previous.friend,
      respect:'Конечно, не буду отвлекать. Спасибо, что мы можем говорить прямо.',
      withdraw:'Знаешь, пока оставлю это при себе. Мне нужно время.',
      pressure:'Мне неприятно, когда меня торопят. Давай сделаем паузу.'}[m.end]||'';
  }
  function profile(id,p,b){
    if(!b||!p)return b;
    for(const m of p.keepsakes||[])b.memories.push(summary(id,m));
    const r=p.request;
    if(r&&r.step!=='invite')b.chapter=story(id,r).title;
    if(!r&&last(p)&&describe(id,p)){
      const m=last(p);
      b.chapter=story(id,m).title+' · '+endings[m.end].toLowerCase();
    }
    return b;
  }
  function context(id,p){
    if(!p||p.muted)return '';
    const r=p.request,m=last(p);
    if(r)return 'В телефоне личное дело «'+story(id,r).title+'». '+describe(id,p)+' Не разглашай его при других людях.';
    if(!m)return '';
    const e=story(id,m);
    return 'Помнишь «'+summary(id,m)+'». '+(m.end==='finish'?e.finish:m.end==='other'?e.friend:'Не настаивай на продолжении.');
  }
  function canAsk(id,p,people,day){
    if(!p||!stories[id]||p.muted||p.plan||p.date||p.bond?.hurt>=2||!p.metAt||
      !['met','done','friendly'].includes(p.phase)||p.phase==='met'&&p.arc||p.chapter&&!p.chapter.delivered||
      p.keepsakes?.length>=stories[id].length||last(p)&&last(p).day+6>day)return false;
    return !Object.values(people).some(q=>q.request||q.phase==='invite');
  }
  function begin(id,p,day){
    if(p.arc?.choice){p.lastArc=p.arc;delete p.arc;}
    if(p.phase==='met')p.phase='done';
    director.clear(p);
    const index=stories[id].findIndex((e,i)=>!p.keepsakes?.some(m=>m.index===i));
    p.request={index,step:'ask',day,turns:0};
    p.unread=false;
    return id;
  }
  function advance(people,day){
    const rows=Object.entries(people);
    for(const [id,p] of rows){
      const r=p.request;
      if(r&&waiting.includes(r.step)&&r.day<day&&!p.muted&&p.phase!=='met'){
        finish(p,r.step==='friend'?'other':'finish',day);
        return id;
      }
    }
    // В один момент на экране только одна новая личная история.
    if(rows.some(([,p])=>p.request))return '';
    const candidates=rows.filter(([id,p])=>{
      if(p.muted||p.unread||p.date&&p.day>=day||p.plan||p.chapter&&!p.chapter.delivered||
        !['done','friendly'].includes(p.phase)||!p.metAt||!stories[id]||p.bond?.hurt>=2)return false;
      return day>=Math.max(p.first+3,p.metAt+2,p.day+1,(p.chapter?.day||0)+2,
        last(p)?last(p).day+6:0)&&(p.keepsakes?.length||0)<stories[id].length;
    }).sort(([,a],[,b])=>(a.keepsakes?.length||0)-(b.keepsakes?.length||0)||a.metAt-b.metAt);
    if(!candidates.length)return '';
    const [id,p]=candidates[0];
    return begin(id,p,day);
  }
  function allowed(p,other,canMeet){
    const b=p.bond||{},r=p.request;
    const choices=['support','respect','withdraw','pressure'];
    if(r.step==='ask'&&b.trust>=2&&!(b.hurt>=2))choices.push('confide');
    if(canMeet&&b.trust>=1&&!(b.hurt>=2))choices.push('meet');
    if(!other?.muted&&other?.phase!=='hurt')choices.push('friend');
    return choices;
  }
  // Явный совет обратиться к конкретному другу не должен теряться как общая поддержка.
  // «Поговори с сестрой» и «не спрашивай Тимура» не передают дело Тимуру.
  function directAdvice(id,text){
    const t=text.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
    if(/[?«»"“”]|(?:^|[^\p{L}])(?:не|или|если|может|передумал[а]?|лучше нет)(?!\p{L})|\b(?:action|reaction)\b/u.test(t))return false;
    const match=/^(?:(?:лучше|пожалуйста|просто|тогда|все-таки|попробуй)[, ]+)?(?:спроси(?:ть)? (?:у )?|поговори(?:ть)? с |посоветуйся с |обратись к |напиши |позвони |обсуди (?:это )?с )([\p{L}]+)/u.exec(t);
    if(!match)return false;
    const name=friend(id).toLowerCase();
    let forms=[name,name+'а',name+'у',name+'ом'];
    if(name==='алсу')forms=[name];
    if(name.endsWith('ия'))forms=[name,name.slice(0,-1)+'и',name.slice(0,-1)+'ю',name.slice(0,-1)+'ей'];
    if(name.endsWith('а'))forms=[name,name.slice(0,-1)+'ы',name.slice(0,-1)+'е',name.slice(0,-1)+'у',name.slice(0,-1)+'ой'];
    if(name==='айгуль')forms=[name,'айгулью','айгуле','айгули'];
    if(name==='наиль')forms=[name,'наиля','наилю','наилем'];
    return forms.includes(match[1]);
  }
  function offline(text,choices){
    const t=text.toLowerCase().replace(/ё/g,'е');
    if(/^(?:нет[,! .]|не (могу|хочу|буду)|позже|потом|не сейчас|давай потом|занят|извини,? я занят)/.test(t+' '))return 'respect';
    if(/(?:иначе всем расскажу|выкладывай немедленно|говори быстро|хватит ныть)/.test(t))return 'pressure';
    if(/(?:^| )не |[?].*(или|может)|\b(?:action|reaction)\b/.test(t)&&!/(?:не бойся|не переживай|не скажу|не расскажу)/.test(t))return 'none';
    if(choices.includes('meet')&&/встретимся|встретиться|в кафе|за кофе|лично обсудим/.test(t))return 'meet';
    if(choices.includes('friend')&&/^(?:спроси у|поговори с|обратись к|посоветуйся с) (?:друг[аоу]|другом|подругой|подруги|подруге)(?![а-я])/.test(t))return 'friend';
    if(/расскажи|слушаю|что случилось|что такое|не бойся|я рядом|между нами|никому не/.test(t))return choices.includes('confide')?'confide':'support';
    if(/давай помогу|помогу|попробуй|я рядом|справишься|поддерживаю|на твоем месте|предлагаю|верю в тебя/.test(t))return 'support';
    return 'none';
  }
  function thread(id,p){
    if(!p||p.muted)return null;
    const r=p.request,c=chats.get(p);
    const recent=!r&&last(p)?.day>=p.day&&['done','friendly'].includes(p.phase)&&!p.chapter;
    const history=(r||recent)&&c&&c.index===(r||last(p))?.index?c.lines:[];
    if(!r&&!history.length)return null;
    const active=r&&open.includes(r.step);
    return {active:!!active,history,busy:pending.has(id),awaiting:r&&waiting.includes(r.step),
      offline:typeof sampleFn==='undefined'||!sampleFn?.json};
  }
  function cancelAll(){
    for(const call of pending.values())call.abort();
    pending.clear();
  }
  async function answer(id,p,text,env){
    const r=p?.request;
    if(!open.includes(r?.step)||p.muted||pending.has(id)||root.zkNoSave)return false;
    text=clean(String(text||'').slice(0,240));
    if(!text)return false;
    const e=story(id,r),choices=allowed(p,env.other(),env.canMeet());
    const referral=choices.includes('friend')&&directAdvice(id,text);
    const offered=referral?['friend','withdraw','respect','pressure']:choices;
    const data={resident:env.description().slice(0,900),confidence:{allowed:offered,title:e.title,
      memory:'Не выдумывай общие прогулки или другие события. Упоминай только то, что уже известно.',
      ...(referral?{advice:'Игрок прямо предлагает обратиться к другу. При согласии выбирай friend, при отказе withdraw.'}:{}),
      ...(p.metPlace?{lastMeeting:p.metPlace.slice(0,80)}:{}),
      ask:e.ask,known:r.step==='detail'?e.detail:'',friend:friend(id),channel:'Личное сообщение в игре'}};
    const history=thread(id,p).history;
    const turns=history.slice(-4).map(m=>({role:m.role,content:m.content.slice(0,220)}));
    turns.push({role:'user',content:'Сцена: '+JSON.stringify(data)+'\nJSON {reply,action,place,reaction}. Последняя реплика игрока: '+JSON.stringify(text)});
    const ac=new AbortController();
    pending.set(id,ac);
    let result;
    const timer=setTimeout(()=>ac.abort(),8000);
    try{
      if(typeof sampleFn!=='undefined'&&sampleFn?.json){
        result=await Promise.race([sampleFn.json(turns,{kind:'dialogue',confidence:true,cache:false,signal:ac.signal}),
          new Promise(resolve=>ac.signal.addEventListener('abort',()=>resolve(null),{once:true}))]);
      }
    }catch{/* Если город без связи, разговор можно закончить на устройстве. */}
    finally{clearTimeout(timer);}
    if(pending.get(id)!==ac)return false;
    pending.delete(id);
    if(!env.current()||p.muted||p.request!==r||root.zkNoSave)return false;
    const now=env.day(),still=allowed(p,env.other(),env.canMeet());
    const valid=result?.action==='none'&&result.place===''&&typeof result.reply==='string'&&result.reply.length<=380&&
      /[\p{L}\d]/u.test(result.reply)&&(result.reaction==='none'||offered.includes(result.reaction)&&still.includes(result.reaction));
    const referred=referral&&still.includes('friend');
    let code=valid?result.reaction:referred?'friend':offline(text,still);
    const reply=valid?clean(result.reply):'';
    let local='';
    if(code==='meet'&&!env.offer()){
      code='none';local='Сейчас с кафе не выходит. Давай пока здесь?';
    }
    r.day=now;r.turns++;
    if(code==='meet')r.step='invite';
    if(code==='confide'||code==='support'){
      director.mark(p,code,now);
      // Сначала появляется подробность. Следующий совет уже влияет на исход.
      if(r.step==='ask'&&(code==='confide'||p.bond.trust>=2))r.step='detail';
      else if(r.step==='detail'||r.turns>=2)r.step='help';
      else local='Спасибо, что выслушиваешь. Пока не знаю, с чего начать.';
    }
    if(code==='friend')r.step='friend';
    if(['withdraw','pressure','respect'].includes(code)){
      if(code!=='withdraw')director.mark(p,code,now);
      finish(p,code,now);
    }
    if(code==='none'&&!reply&&!local){
      local='Мне бы просто выговориться. Если хочешь помочь, скажи «Я рядом».';
      if(!still.includes('meet')&&/встретимся|в кафе|за кофе/.test(text.toLowerCase()))local='Сегодня не получится встретиться. Давай обсудим тут?';
    }
    if(p.request&&open.includes(r.step)&&r.turns>=6)finish(p,'withdraw',now);
    const response=reply||local;
    const lines=history.concat({role:'user',content:text});
    if(response)lines.push({role:'assistant',content:response});
    chats.set(p,{index:r.index,lines:lines.slice(-6)});
    p.unread=!env.visible();
    env.save();
    return true;
  }
  function dismiss(p,day,reason){
    if(p.request){
      const confirmed=p.request.step==='invite'&&p.phase==='accepted';
      finish(p,reason||(confirmed?'cancelMeeting':'cancel'),day);
    }
    chats.delete(p);
  }
  root.residentConfidence={advance,canAsk,begin,restore,describe,context,profile,thread,answer,dismiss,cancelAll};
})(window);
