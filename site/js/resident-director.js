// Решения модели — подсказки. Результаты зависят только от состоявшихся встреч и выбора игрока.
(function(root){
  'use strict';
  const chapters=root.residentChapters,notes=root.residentNotes;
  if(!chapters||!notes)return;
  const kinds=['personal','circle'];
  const level=n=>Math.max(0,Math.min(3,n));
  const number=(n,max=3)=>Number.isSafeInteger(n)&&n>0?Math.min(max,n):0;
  const from=(id,kind)=>kind==='circle'?notes.get(id).friend:id;
  const bit=k=>k==='personal'?1:2;
  function bond(p){
    if(!p.bond){
      const met=p.metAt?1:0,help=p.arc?.choice||p.lastArc?1:0;
      p.bond={warm:met,trust:met+help,interest:help,visits:met,talk:0,table:p.metAt||0,seen:0,dates:0};
    }
    return p.bond;
  }
  function restore(p,s,day){
    const b=s.bond;
    if(b&&typeof b==='object'){
      p.bond={warm:number(b.warm),trust:number(b.trust),interest:number(b.interest),
        visits:number(b.visits,99),dates:number(b.dates,99),talk:number(b.talk,day),table:number(b.table,day),seen:number(b.seen)};
    }
    if(p.muted||p.phase==='hurt'||p.phase==='declined')return;
    if(s.date===true&&['accepted','later','invite','met','done'].includes(p.phase))p.date=true;
    if(kinds.includes(s.plan)&&['met','done'].includes(p.phase))p.plan=s.plan;
    const c=s.chapter;
    if(c&&kinds.includes(c.kind)&&[0,1,2].includes(c.choice)&&number(c.day,day)&&
        ['friendly','done'].includes(p.phase)){
      p.chapter={kind:c.kind,day:number(c.day,day),choice:c.choice,delivered:!!c.choice&&c.delivered===true};
    }
    if(kinds.includes(s.lastChapter?.kind)&&[1,2].includes(s.lastChapter.choice)){
      p.lastChapter={kind:s.lastChapter.kind,choice:s.lastChapter.choice};
    }
  }
  function mark(p,event,day){
    const b=bond(p);
    switch(event){
      case 'talk':
        if(b.talk>=day)return;
        b.talk=day;b.warm=level(b.warm+1);break;
      case 'advice':
        b.interest=level(b.interest+1);b.trust=level(b.trust+1);break;
      case 'table':
        if(b.table>=day)return;
        b.table=day;b.visits=number(b.visits+1,99);b.warm=level(b.warm+1);
        b.trust=level(b.trust+1);b.interest=level(b.interest+1);
        if(p.date)b.dates=number(b.dates+1,99);
        break;
      case 'introduced':
        b.warm=level(b.warm+1);b.interest=level(b.interest+1);break;
      case 'hurt':
        b.warm=level(b.warm-1);b.trust=level(b.trust-2);break;
      case 'chapter':
        b.interest=level(b.interest+1);b.trust=level(b.trust+1);break;
    }
  }
  function status(p){
    if(!p)return '';
    if(p.phase==='hurt')return 'В ссоре';
    const b=bond(p);
    if(b.visits>=2&&b.trust===3&&b.warm===3)return 'Близкие друзья';
    if(b.visits&&b.trust>=2&&b.warm>=2)return 'Друзья';
    if(b.visits||b.warm>=2||b.interest)return 'Приятели';
    return 'Знакомы';
  }
  function chapterText(id,p){
    const c=p.chapter;
    if(!c)return '';
    const e=chapters[id][c.kind];
    if(!c.choice)return e.ask;
    if(!c.delivered)return 'Попробую! Напишу, как всё пройдёт.';
    return e.choices[c.choice-1].after;
  }
  function profile(id,p){
    if(!p)return null;
    const b=bond(p),memories=[];
    const arc=p.arc?.choice?p.arc:p.lastArc;
    if(arc){
      const e=root.residentEpisodes[id][arc.key==='a'?0:1];
      memories.push(e.title+' · '+e.choices[arc.choice-1].label);
    }
    if(p.metPlace)memories.push((p.date&&p.phase==='done'?'Свидание':'За столиком')+' · '+p.metPlace);
    if(p.introduced||p.through)memories.push('Общий друг · '+notes.get(notes.get(id).friend).name);
    const c=p.chapter?.choice?p.chapter:p.lastChapter;
    if(c){
      const e=chapters[id][c.kind];
      memories.push(e.title+' · '+e.choices[c.choice-1].label);
    }
    if(b.dates)memories.push('Свиданий вдвоём · '+b.dates);
    return {stage:status(p),scores:[['Тепло',b.warm],['Доверие',b.trust],['Интерес',b.interest]],memories,
      chapter:p.chapter&&chapters[id][p.chapter.kind].title};
  }
  function context(id,p){
    const b=bond(p);
    const out=['Связь с игроком — '+status(p).toLowerCase()+'.'];
    if(b.trust>=2)out.push('Ты доверяешь собеседнику, можешь поделиться личным.');
    else if(!b.trust)out.push('Пока не откровенничай.');
    if(b.warm>=2&&b.interest>=2)out.push('Отвечай тепло, вспоминай общие дела к месту.');
    if(p.date&&['accepted','met'].includes(p.phase))out.push('Вы договорились о свидании в кафе вдвоём.');
    const c=p.chapter||p.lastChapter;
    if(c){
      const e=chapters[id][c.kind];
      out.push('Письмо «'+e.title+'». '+(!c.choice?e.ask:'Совет — «'+e.choices[c.choice-1].label+'». '+
        (c.delivered===false?'Итог пока неизвестен.':e.choices[c.choice-1].after)));
    }
    return out.join(' ');
  }
  function directions(id,p,friend,group){
    if(!p||p.muted||p.phase!=='met'||p.date)return null;
    const b=bond(p),out={};
    const shared=b.seen|(friend?.bond?.seen||0);
    if(b.trust>=2&&!(shared&1))out.personal=chapters[id].personal.title;
    if(group&&p.introduced&&friend&&!friend.muted&&!friend.chapter&&!friend.plan&&
       friend.phase==='friendly'&&b.interest>=2&&!(shared&2))out.circle=chapters[id].circle.title;
    return Object.keys(out).length?out:null;
  }
  function actions(id,p){
    const c=p?.chapter;
    if(!c||c.choice||p.muted)return [];
    const rows=chapters[id][c.kind].choices;
    return [['chapter1',rows[0].label],['chapter2',rows[1].label],['skipChapter','Не сейчас']];
  }
  function respond(id,p,key,day){
    if(!actions(id,p).some(row=>row[0]===key))return false;
    if(key==='skipChapter')delete p.chapter;
    else{
      const c=p.chapter;c.choice=key==='chapter1'?1:2;c.day=day;
      mark(p,'chapter',day);
    }
    p.unread=false;
    return true;
  }
  function clear(p){
    if(p.chapter?.delivered)p.lastChapter={choice:p.chapter.choice,kind:p.chapter.kind};
    delete p.chapter;delete p.plan;delete p.date;
  }
  // Один новый контакт в день через общую очередь. Письма не генерируются в фоне.
  function advance(people,day){
    for(const [id,p] of Object.entries(people)){
      const c=p.chapter;
      if(c?.choice&&!c.delivered&&c.day<day&&!p.muted){
        c.delivered=true;return id;
      }
    }
    for(const [id,p] of Object.entries(people)){
      if(!p.plan||p.day>=day||p.phase!=='done'||p.muted||p.unread)continue;
      const kind=p.plan,target=from(id,kind),to=people[target];
      delete p.plan;
      if(!to||to.muted||to.chapter||to.plan||!chapters[target]?.[kind]||
         kind==='circle'&&(!p.introduced||to.through!==id||to.phase!=='friendly'))continue;
      const b=bond(p);
      if((b.seen|bond(to).seen)&bit(kind))continue;
      b.seen|=bit(kind);
      bond(to).seen|=bit(kind);
      to.chapter={kind,day,choice:0,delivered:false};
      return target;
    }
    return '';
  }
  function dateEligible(p){
    if(!p||p.muted||p.phase!=='done'||p.chapter&&!p.chapter.delivered||p.date&&p.day>=Math.floor(clock.day))return false;
    const b=bond(p);
    return b.trust>=2&&b.interest>=2&&b.warm>=2&&b.visits>=1;
  }
  root.residentDirector={restore,mark,profile,context,status,directions,advance,actions,respond,clear,chapterText,dateEligible};
})(window);
