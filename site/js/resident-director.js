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
  // Свои планы на один день недели. Они действуют только при новом приглашении игрока.
  const habits={
    caliya:{off:3,likes:'Любит тишину. По средам считает голубей на Баумана.',busy:'Я сегодня на Баумана, считаю птиц с волонтёрами. Давай завтра?'},
    ctimur:{off:6,slow:true,likes:'Ценит честные отзывы. По субботам рисует Кремль с натуры.',busy:'Сегодня ловлю свет у Кремля. Завтра могу показать, что получилось.'},
    alsu:{off:5,likes:'Любит шутки и живую музыку. По пятницам ведёт вечер в баре.',busy:'Зай, сегодня весь бар на мне. Напиши завтра!'},
    lenar:{off:2,likes:'Собирает группу. По вторникам репетирует с друзьями.',busy:'Сегодня впервые пробуем новую песню с басом. Давай в другой день?'},
    aliya:{off:4,slow:true,likes:'Замечает заботу о соседях. По четвергам устраивает игры во дворе.',busy:'Сегодня у нас во дворе игра с картой и подсказками. Давай завтра?'},
    zulfiya:{off:1,slow:true,likes:'Собирает татарские слова. По понедельникам ведёт кружок.',busy:'Сегодня встречаюсь с ребятами из кружка. Давайте в другой день.'},
    marat:{off:6,likes:'Ценит пунктуальность. По субботам берёт длинные заказы.',busy:'Сегодня весь день за рулём, ещё заказ за город. Завтра пиши!'},
    ildar:{off:0,likes:'Болеет за «Рубин». По воскресеньям играет в дворовой лиге.',busy:'У меня сегодня игра, я в воротах! Давай завтра?'},
    gulnara:{off:3,slow:true,likes:'Любит неспешный чай. По средам подменяет коллегу в аптеке.',busy:'Сегодня у меня две смены подряд. Давайте лучше завтра.'},
    fidania:{off:0,slow:true,likes:'Любит, когда помнят о соседях. По воскресеньям печёт чак-чак.',busy:'Сегодня родня в гостях, чак-чак уже на столе. Давай в другой день.'},
    rinat:{off:5,likes:'Любит семейные рецепты. По пятницам придумывает новое блюдо.',busy:'Сегодня с кухни не вырвусь. Завтра расскажу, что за начинку придумал.'},
    aigul:{off:2,slow:true,likes:'Любит разговоры о книгах. По вторникам ведёт читательский клуб.',busy:'Сегодня встреча книжного клуба. Как насчёт завтра?'},
    cnail:{off:4,likes:'Ценит умение хранить секреты. По четвергам учит новым фокусам.',busy:'Сегодня показываю ученикам трюк с монетой. Давай завтра?'},
    crobert:{off:6,likes:'Любит сюрпризы. По субботам украшает праздники шарами.',busy:'У меня сегодня заказ на целую арку из шаров. Давай завтра?'},
    cgleb:{off:1,likes:'Любит прогулки без спешки. По понедельникам берёт вторую смену.',busy:'Я сегодня на доставке до самого закрытия. Напиши завтра!'},
    cedgar:{off:3,slow:true,likes:'Ценит терпение. По средам учит подмастерья чинить обувь.',busy:'Сегодня в мастерской ученик, не могу его оставить. Давайте завтра.'}
  };
  const moments={
    hurt:['Ссора из-за резких слов','тебя задели резкие слова игрока'],
    support:['Вы поддержали в трудный момент','игрок тебя поддержал'],
    pressure:['Вы настаивали на своём','игрок на тебя давил'],
    respect:['Вы отнеслись с пониманием','игрок уважил твоё решение'],
    letdown:['Вы подвели в важный момент','игрок тебя подвёл'],
    confide:['Вам доверили личное','у вас был доверительный разговор'],
    apology:['Вы извинились','игрок извинился'],
    reconcile:['Вы помирились','вы помирились']
  };
  const memoryLimit=8;
  function history(raw,day){
    const result=[];
    if(Array.isArray(raw))for(const item of raw.slice(-memoryLimit)){
      if(typeof item?.event!=='string'||!Object.hasOwn(moments,item.event)||
         !Number.isSafeInteger(item.day)||item.day<1||item.day>day||
         item.day<(result.at(-1)?.day||0)||result.some(m=>m.day===item.day&&m.event===item.event))continue;
      result.push({event:item.event,day:item.day});
    }
    return result;
  }
  // В старых сохранениях дружба определялась по встречам, теплу и доверию.
  function friendship(b){
    if(!b.visits)return 0;
    if(b.visits>=2&&b.trust===3&&b.warm===3)return 3;
    return b.trust>=2&&b.warm>=2?2:1;
  }
  function bond(p){
    if(!p.bond){
      const met=p.metAt?1:0,help=p.arc?.choice||p.lastArc?1:0;
      p.bond={warm:met,trust:met+help,interest:help,visits:met,talk:0,table:p.metAt||0,seen:0,dates:0};
    }
    const b=p.bond;
    b.friendship??=friendship(b);
    b.hurt??=p.phase==='hurt'?2:0;
    b.history??=[];
    return b;
  }
  function restore(p,s,day){
    const b=s.bond;
    if(b&&typeof b==='object'){
      p.bond={warm:number(b.warm),trust:number(b.trust),interest:number(b.interest),
        visits:number(b.visits,99),dates:number(b.dates,99),talk:number(b.talk,day),table:number(b.table,day),seen:number(b.seen),
        history:history(b.history,day),hurt:Math.max(p.phase==='hurt'?2:0,number(b.hurt))};
      p.bond.friendship=b.friendship===undefined?friendship(p.bond):number(b.friendship);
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
    if(!p||p.muted||!Number.isSafeInteger(day)||day<1||typeof event!=='string')return;
    const b=bond(p);
    if(Object.hasOwn(moments,event)){
      if((event==='apology'||event==='reconcile')&&!b.hurt)return;
      if(b.history.some(m=>m.event===event&&m.day>=day))return;
      // Несколько тёплых реплик за день оставляют воспоминания, но сближают один раз.
      const kind=e=>e==='support'||e==='respect'||e==='confide';
      if(kind(event)&&p.phase==='hurt')return;
      const already=kind(event)&&b.history.some(m=>m.day===day&&kind(m.event));
      b.history.push({event,day});
      if(b.history.length>memoryLimit)b.history.shift();
      if(already)return;
    }
    switch(event){
      case 'talk':
        if(b.talk>=day)return;
        b.talk=day;b.warm=level(b.warm+1);break;
      case 'advice':
      case 'chapter':
        b.friendship=level(b.friendship+1);b.interest=level(b.interest+1);b.trust=level(b.trust+1);break;
      case 'table':
        if(b.table>=day)return;
        b.table=day;b.visits=number(b.visits+1,99);b.warm=level(b.warm+1);
        b.friendship=level(b.friendship+1);b.hurt=level(b.hurt-1);
        b.trust=level(b.trust+1);b.interest=level(b.interest+1);
        if(p.date)b.dates=number(b.dates+1,99);
        break;
      case 'introduced':
        b.warm=level(b.warm+1);b.interest=level(b.interest+1);break;
      case 'hurt':
        b.warm=level(b.warm-1);b.trust=level(b.trust-2);b.hurt=level(b.hurt+2);break;
      case 'letdown':
        b.friendship=level(b.friendship-1);b.trust=level(b.trust-1);b.hurt=level(b.hurt+1);break;
      case 'pressure':
        b.interest=level(b.interest-1);b.trust=level(b.trust-1);b.hurt=level(b.hurt+1);break;
      case 'apology':
      case 'reconcile':
        b.hurt=level(b.hurt-1);break;
      case 'respect':
        b.warm=level(b.warm+1);b.hurt=level(b.hurt-1);break;
      case 'support':
        b.trust=level(b.trust+1);b.friendship=level(b.friendship+1);break;
      case 'confide':
        b.interest=level(b.interest+1);b.friendship=level(b.friendship+1);break;
    }
  }
  function status(p){
    if(!p)return '';
    if(p.phase==='hurt')return 'В ссоре';
    const b=bond(p);
    if(b.hurt>=2)return 'Напряжённые отношения';
    if(b.visits>=2&&b.friendship===3&&b.trust===3&&b.warm===3&&!b.hurt)return 'Близкие друзья';
    if(b.visits&&b.friendship>=2&&b.trust>=2&&b.warm>=2)return 'Друзья';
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
    for(const m of b.history.slice(-3).reverse())memories.push(moments[m.event][0]);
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
    const scores=[['Симпатия',b.warm],['Доверие',b.trust],['Дружба',b.friendship],['Обида',b.hurt],['Интерес',b.interest]];
    return {stage:status(p),scores,memories,preferences:habits[id]?.likes||'',
      chapter:p.chapter&&chapters[id][p.chapter.kind].title};
  }
  function context(id,p){
    const b=bond(p);
    const out=['Связь с игроком — '+status(p).toLowerCase()+'.'];
    if(habits[id])out.push(habits[id].likes);
    if(b.history.length)out.push('Между вами недавно — '+b.history.slice(-2).map(m=>moments[m.event][1]).join(', затем ')+'.');
    if(p.phase==='hurt'||b.hurt>=2)out.push('Тебе всё ещё обидно. Держи дистанцию, не зови на встречу.');
    else if(b.hurt)out.push('Отвечай бережно. Не всё забыто, не торопись с откровениями.');
    else{
      if(b.trust>=2)out.push('Ты доверяешь собеседнику, можешь поделиться личным.');
      else if(!b.trust)out.push('Пока не откровенничай.');
      if(b.warm>=2&&b.interest>=2)out.push('Отвечай тепло, вспоминай общие дела к месту.');
    }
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
    if(b.hurt>=2)return null;
    const shared=b.seen|(friend?.bond?.seen||0);
    if(b.trust>=2&&!(shared&1))out.personal=chapters[id].personal.title;
    if(group&&p.introduced&&friend&&!friend.muted&&!friend.chapter&&!friend.request&&!friend.plan&&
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
      if(to?.request)continue;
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
  // Ответ на приглашение стабилен весь игровой день. Отказ не портит отношения.
  function invitation(id,p,day,isDate){
    if(!p||p.muted||p.phase==='hurt')return 'Я пока не хочу встречаться.';
    const b=bond(p),habit=habits[id];
    const setback=b.history.filter(m=>['hurt','pressure','letdown'].includes(m.event)).at(-1);
    if(b.hurt>=2&&setback&&day-setback.day<2)return 'Дай мне немного времени. Вернёмся к этому через пару дней.';
    if(isDate){
      if(b.hurt||b.trust<2||b.interest<2||b.warm<2||!b.visits)return 'Мне пока комфортнее общаться по-дружески.';
      if(habit?.slow&&b.visits<2)return 'Мне хочется узнать тебя получше. Давай ещё раз встретимся как друзья?';
    }
    const weekday=typeof cityWeekday==='function'?cityWeekday(day):day%7;
    return habit?.off===weekday?habit.busy:'';
  }
  root.residentDirector={restore,mark,profile,context,status,directions,advance,actions,respond,clear,chapterText,dateEligible,invitation};
})(window);
