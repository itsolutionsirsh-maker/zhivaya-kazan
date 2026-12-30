// Карманная лента «сегодня». Не чат и не квесты: что город уже делает без вас.
// <script src="js/phone.js"></script> — после events.js и people.js.
(function(){
  if(window.__cityPhone) return;
  window.__cityPhone=true;
  const WD=['вс','пн','вт','ср','чт','пт','сб'];
  const MONTH=['','января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  const WARD={bauman:'На Баумана',yard:'Во дворах',stadium:'У арены',kremlin:'У Кремля',freedom:'На площади Свободы'};

  function when(){
    const date=cityDate();
    if(typeof clock==='undefined') return {day:null,h:date.getUTCHours(),m:date.getUTCMinutes(),date};
    const mins=((clock.minutes%1440)+1440)%1440;
    return {day:clock.day,h:Math.floor(mins/60),m:Math.floor(mins%60),date};
  }
  function pad(n){return (n<10?'0':'')+n;}
  function life(){try{return JSON.parse(localStorage.getItem('zk.citylife')||'{}')||{};}catch(e){return {};}}
  function shotSrc(p){
    if(!p||typeof p.src!=='string')return '';
    if(p.src.indexOf('data:image/')===0&&p.src.length<120000)return p.src;
    if(p.src.length<120&&p.src.indexOf('..')<0&&/^img\/[a-z0-9/_-]+\.(gif|jpe?g|png|webp)$/i.test(p.src))return p.src;
    return '';
  }

  let seenInbox=0;
  function pushInbox(msg){
    const from=String(msg&&msg.from||'Город').slice(0,40);
    const text=String(msg&&msg.text||'').slice(0,240);
    const kind=String(msg&&msg.kind||'note').slice(0,24);
    if(!text) return null;
    const item={from:from, text:text, kind:kind, day:(typeof clock!=='undefined'&&clock.day)||1, at:Date.now()};
    const live=window.cityLife;
    if(live&&typeof live.save==='function'){
      if(!Array.isArray(live.inbox)) live.inbox=[];
      live.inbox.push(item);
      if(live.inbox.length>30) live.inbox.splice(0, live.inbox.length-30);
      live.save();
    }else{
      const raw=life();
      if(!Array.isArray(raw.inbox)) raw.inbox=[];
      raw.inbox.push(item);
      if(raw.inbox.length>30) raw.inbox=raw.inbox.slice(-30);
      try{localStorage.setItem('zk.citylife', JSON.stringify(raw));}catch(e){}
    }
    if(panel.hidden||tab!=='feed')updateBadge();
    else draw();
    return item;
  }
  function updateBadge(){
    const api=window.residentLife,unread=api?.unread()||[];
    const fresh=Math.max(0,(life().inbox||[]).length-seenInbox);
    const compact=typeof matchMedia==='function'&&matchMedia('(max-width:640px)').matches;
    btn.textContent=compact?'📅':(unread.length?'Сегодня · '+api.label(unread[0]):'Сегодня'+(fresh?' · '+fresh:''));
    btn.setAttribute('aria-label',unread.length?'Сегодня. Вам пишет '+api.label(unread[0]):(fresh?'Сегодня · '+fresh:'Сегодня'));
    btn.classList.toggle('has-letter',!!unread.length);
  }
  function contactInfo(id){
    const live=typeof FOLK!=='undefined'&&FOLK.list.find(f=>f.id===id);
    if(live)return live;
    for(const source of [window.cityFolk,window.cityFolk2,window.cityFolk3,window.cityFolkColor]){
      const f=source?.find(p=>p.id===id);if(f)return f;
    }
  }
  function item(tag,cls,text){
    const el=document.createElement(tag);el.className=cls;if(text)el.textContent=text;return el;
  }
  function showBond(summary){
    const box=item('details','life-bond');
    box.append(item('summary','',summary.stage+' · Что нас связывает'));
    const list=item('div','bond-scores');
    for(const [name,n] of summary.scores){
      const row=item('div','',name),scale=item('span','bond-scale');
      scale.setAttribute('aria-label',n+' из 3');
      if(name==='Обида')row.className='bond-hurt';
      for(let i=0;i<3;i++)scale.append(item('i',i<n?'lit':''));
      row.append(scale);list.append(row);
    }
    box.append(list);
    if(summary.preferences)box.append(item('p','bond-preference',summary.preferences));
    for(const memory of summary.memories)box.append(item('p','bond-memory',memory));
    if(!summary.memories.length)box.append(item('p','bond-memory','Встречи и совместные дела сближают.'));
    return box;
  }
  // Привязываем черновик к текущей просьбе. После смены аккаунта он никому не достанется.
  const drafts=new WeakMap();
  function personalNote(card,id,p,thread,api){
    const r=p.request;
    const log=item('div','life-exchange');
    log.setAttribute('aria-live','polite');
    for(const line of thread.history.slice(-2)){
      log.append(item('p',line.role==='user'?'life-mine':'life-answer',line.content));
    }
    const text=api.message(id);
    if(text&&text!==thread.history.at(-1)?.content)log.append(item('p','life-speech',text));
    card.append(log);
    if(!thread.active){
      if(thread.awaiting)card.append(item('p','life-note','Продолжение придёт в другой день.'));
      return;
    }
    const form=item('form','life-compose');
    const input=item('input','life-text'),send=item('button','life-send','Отправить');
    input.type='text';input.maxLength=240;input.autocomplete='off';input.placeholder='Ответить своими словами';
    input.setAttribute('aria-label','Личный ответ · '+api.label(id));input.value=drafts.get(r)||'';
    input.addEventListener('input',()=>drafts.set(r,input.value));
    input.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation();});
    const note=item('p','life-reply-note');note.setAttribute('role','status');
    const busy=value=>{
      send.disabled=input.disabled=value;
      note.textContent=value?api.label(id)+' отвечает…':'';
    };
    busy(thread.busy);
    send.type='submit';
    form.onsubmit=async event=>{
      event.preventDefault();
      const value=input.value.trim();
      if(!value||input.disabled||!form.isConnected)return;
      busy(true);drafts.delete(r);
      try{
        if(await api.writeBack(id,value)){
          if(!panel.hidden&&tab==='people'){
            const next=panel.querySelector('[data-resident="'+id+'"] .life-exchange');
            next?.scrollIntoView({block:'nearest'});
          }
          return;
        }
      }catch{}
      if(p.request===r)drafts.set(r,value);
      if(form.isConnected){busy(false);note.textContent='Не удалось ответить. Текст остался здесь.';}
    };
    form.append(input,send,note);card.append(form);
    if(thread.offline)card.append(item('p','life-note','Без связи с ИИ. Попробуйте «Я рядом» или «Встретимся в кафе?»'));
  }
  function drawPeople(){
    const api=window.residentLife,box=panel.querySelector('#residentList');
    if(!box||!api)return;
    const contacts=api.list(),wasNew=api.unread();
    if(!panel.hidden)api.read();
    if(!contacts.length){
      box.append(item('h3','life-title','Знакомые в Казани'),item('p','life-empty','Заговорите с жителями на улице. Например, спросите Алию на Баумана про голубей. На следующий день она сможет написать сюда.'));
      return;
    }
    const statuses={waiting:'На связи',invite:'Зовёт в кафе',accepted:'Встреча назначена',later:'Спишемся завтра',
      declined:'Без планов',hurt:'Хочет побыть в тишине',met:'Встретились',done:'После встречи',friendly:'На связи'};
    for(const id of contacts){
      const p=api.current(id),who=contactInfo(id),card=item('article','life-person');
      card.dataset.resident=id;card.dataset.phase=p.phase;
      const head=item('div','life-person-head'),identity=item('div','life-who');
      const name=api.label(id),face=item('span','life-face',name[0]);
      const url=typeof npcFaceUrl==='function'&&who?npcFaceUrl(who.p||who):'';
      if(url&&/^img\/faces\/[\w/.-]+\.(?:jpg|jpeg|png|webp)$/i.test(url)&&!url.includes('..')){
        const pic=item('img','');pic.alt='';pic.loading='lazy';pic.onerror=()=>pic.remove();pic.src=url;face.append(pic);
      }
      const title=item('strong','life-name',name);
      if(wasNew.includes(id))title.append(item('span','life-dot','Новое'));
      identity.append(title,item('span','life-job',who?.job||who?.p?.job||'Житель Казани'));
      head.append(face,identity);
      const advice=api.decisions?.(id)||[];
      const bond=api.profile?.(id),chapters=api.chapterActions?.(id)||[];
      const state=item('span','life-status',p.muted?'Сообщения выключены':bond?.chapter||
        (p.date&&p.phase==='accepted'?'Свидание вдвоём':advice.length?'Ждёт совета':statuses[p.phase]));
      card.append(head,state);
      const thread=api.thread?.(id);
      const text=api.message(id);
      if(thread&&!p.muted)personalNote(card,id,p,thread,api);
      else if(text&&!p.muted)card.append(item('p','life-speech',text));
      if(p.venue){
        const d=typeof player!=='undefined'?Math.round(Math.hypot(p.venue.x-player.x,p.venue.y-player.y)):NaN;
        const distance=!Number.isFinite(d)?'':d<1000?' · '+d+' м':' · '+(d/1000).toFixed(1).replace('.',',')+' км';
        card.append(item('div','life-place','⌖  '+p.venue.name+distance));
      }else if(p.metPlace&&!p.muted&&!thread&&!p.keepsakes?.length){
        card.append(item('div','life-place','Встреча · '+p.metPlace));
      }
      if(bond&&!p.muted)card.append(showBond(bond));
      const buttons=item('div','life-buttons');
      function button(key,caption,primary=false){
        const b=item('button',primary?'life-primary':'life-secondary',caption);
        b.type='button';b.dataset.reply=key;
        b.onclick=()=>{
          if(!card.isConnected)return;
          if(!api.reply(id,key)&&!panel.hidden){
            let error=card.querySelector('.life-note');
            if(!error){error=item('p','life-note');error.setAttribute('role','status');card.append(error);}
            const no=(key==='invite'||key==='date')&&api.refusal?.(id,key==='date');
            error.textContent=no?name+' · '+no:'Не нашли свободное кафе рядом. Попробуйте чуть позже.';
          }
          if(!panel.hidden){
            const next=box.isConnected?card:panel.querySelector('[data-resident="'+id+'"]');
            if(key==='ask')next?.querySelector('.life-text')?.focus();
            else next?.querySelector('button')?.focus({preventScroll:true});
          }
        };
        buttons.append(b);
      }
      if(p.muted)button('unmute','Включить сообщения');
      else{
        for(const [key,caption] of chapters)button(key,caption,key!=='skipChapter');
        for(const [key,caption] of advice)button(key,caption,key!=='pass');
        if(api.canAsk?.(id))button('ask','Спросить, как дела');
        if(thread?.active)button('pause','Сейчас не могу');
        else if(p.phase==='invite'||p.phase==='accepted'){
          if(p.phase==='invite'&&!api.active())button('accept','Давай встретимся',true);
          if(p.phase==='accepted')button('route',api.atTable(id)?'К столику':'Как добраться',true);
          if(!api.atTable(id)&&!window.residentMeet.available(p.venue))button('change','Другое кафе');
          button('later','Завтра');button('decline',p.phase==='invite'?'Отказаться':'Отменить встречу');
        }else if(p.phase==='hurt')button('apology','Прости за резкость',true);
        else if(!p.request&&(!p.chapter||p.chapter.delivered)&&['declined','friendly','done','later'].includes(p.phase)&&!api.active()&&!api.atTable(id)){
          button('invite','Позвать в кафе',true);
          if(api.canDate?.(id)){
            const details=item('details','life-date');
            details.append(item('summary','','Предложить свидание · 18+'),
              item('p','life-note','Это личная встреча с персонажем в кафе. Участвовать можно с 18 лет.'));
            button('date','Мне есть 18 · Пригласить');
            details.append(buttons.lastElementChild);
            buttons.append(details);
          }
        }
        button('mute','Не писать мне');
      }
      if(buttons.childNodes.length)card.append(buttons);
      box.append(card);
    }
  }
  function showTab(next){
    const api=window.residentLife;
    tab=next||(api?.unread().length?'people':'feed');
    if(tab==='people'&&!api)tab='feed';
    panel.hidden=false;draw();panel.scrollTop=0;
  }
  function refreshPeople(){
    if(!panel.hidden&&tab==='people')draw();else updateBadge();
  }
  window.cityPhone={viewingPeople:()=>!panel.hidden&&tab==='people'&&!document.hidden,push:pushInbox,open:showTab,close(){panel.hidden=true;},refreshPeople,refreshTime};

  function agenda(t){
    const m=t.date.getUTCMonth()+1, d=t.date.getUTCDate(), wd=t.date.getUTCDay();
    const out=[];
    if(m===6&&d===21) out.push('Сабантуй. Днём площадь заполняется, вокруг полиция.');
    if(m===8&&d===30) out.push('День города. Площадь Свободы вечером перекрыта.');
    if(m===1&&d===1) out.push('Новый год. К полуночи все стекаются на площадь Свободы.');
    if(m===9&&d===5) out.push('Ярмарка на площади. Лучше пешком.');
    if(m===3&&d===8) out.push('8 марта. На Баумана не протолкнуться.');
    if(m===3&&d===9) out.push('Ураза-байрам. Утром у мечетей, центр полный.');
    if(m===3&&d===14) out.push('Масленица, прощёное воскресенье. Блины на площади.');
    if(m===5&&d===9) out.push('9 мая. Парад и перекрытия у Кремля.');
    if(m===5&&d===16) out.push('Курбан-байрам. Утром намаз, днём столы во дворах.');
    if(wd===6&&m>=4&&m<=11) out.push('Вечером матч «Рубина». К арене лучше пешком.');
    if(wd===0&&(m>=9||m<=4)) out.push('Вечером «Ак Барс». Оцепление и пробки у арены.');
    if(!out.length){
      if(t.h<7) out.push('Центр ещё спит. Дворы тише Баумана.');
      else if(t.h<10) out.push('Утренний час. Автобусы полные, в кафе очередь за кофе.');
      else if(t.h<17) out.push('Обычный день. На Баумана туристы, во дворах свои.');
      else if(t.h<22) out.push('Вечер. Город вышел. В толпе легче и потеряться, и встретить своего.');
      else out.push('Ночь. Баумана ещё светится, дворы уже нет.');
    }
    return out;
  }
  function memory(L){
    const wards=L.wards||{};
    let id='', v=-999;
    for(const k in wards){if(wards[k]>v){v=wards[k]; id=k;}}
    if(!id||v<=0) return 'Пока вас нигде толком не запомнили. Один хороший поступок — и район начинает узнавать.';
    return (WARD[id]||'В городе')+' о вас уже говорят'+(v>=8?' как о своём.':'.');
  }
  function personal(L){
    const notes=(L.notes||[]).slice(-3).reverse();
    if(notes.length) return notes.map(function(n){return n.text;});
    return ['Телефон молчит. Так и бывает, пока город вас не знает.'];
  }

  const btn=(typeof document.getElementById==='function'&&document.getElementById('zkToday'))||document.createElement('button');
  btn.type='button'; btn.id='zkToday'; if(!btn.textContent)btn.textContent='Сегодня';
  if(btn.classList&&typeof btn.classList.contains==='function'){if(!btn.classList.contains('btn'))btn.className=(btn.className?btn.className+' ':'')+'btn';}
  else if(!btn.className)btn.className='btn';
  const panel=document.createElement('section');
  panel.id='zkTodayPanel';
  panel.hidden=true;
  panel.style.cssText='position:fixed;left:16px;top:78px;z-index:19;width:min(360px,calc(100vw - 32px));max-height:70vh;overflow:auto;overflow-wrap:anywhere;word-break:break-word;background:#f6f1e6;color:#1c241f;border-radius:18px;padding:14px 14px 12px;box-shadow:0 16px 40px rgba(0,0,0,.28);font:15px/1.45 "IBM Plex Sans",system-ui';
  const fit=document.createElement('style');
  fit.textContent='@media (max-width:640px){#zkTodayPanel{top:auto!important}}';
  let tab='feed';
  function mount(){
    if(!document.body||panel.parentNode) return;
    document.head.append(fit);
    if(!btn.parentNode){
      const clock=document.querySelector&&document.querySelector('#hud .clock');
      if(clock&&clock.append)clock.append(btn);
      else ((document.querySelector&&document.querySelector('#hud .mid'))||document.body).append(btn);
    }
    document.body.append(panel);
  }
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function tabBtn(id,label){
    const on=tab===id;
    return '<button type="button" aria-pressed="'+on+'" data-tab="'+id+'" style="min-height:44px;min-width:44px;padding:10px 14px;border-radius:999px;border:1px solid rgba(0,0,0,.12);font:600 14px/1.2 inherit;cursor:pointer;background:'+(on?'#132019':'transparent')+';color:'+(on?'#f6f1e6':'#1c241f')+'">'+label+'</button>';
  }

  function dateLabel(t){return t.date.getUTCDate()+' '+MONTH[t.date.getUTCMonth()+1]+', '+WD[t.date.getUTCDay()]+' · '+pad(t.h)+':'+pad(t.m);}
  let shownDay,shownMinute,shownWeather;
  function refreshTime(sky){
    if(panel.hidden||tab==='people')return;
    if(clock.day!==shownDay){draw();return;}
    // Не перестраиваем список каждую минуту, чтобы сохранить прокрутку и фокус.
    const minute=Math.floor(clock.minutes);
    if(minute!==shownMinute){panel.querySelector('[data-city-date]').textContent=dateLabel(when());shownMinute=minute;}
    if(sky!==shownWeather){panel.querySelector('[data-city-weather]').textContent=sky;shownWeather=sky;}
  }
  function draw(){
    const dock=typeof document.getElementById==='function'?document.getElementById('todayStoryDock'):null;
    if(dock&&document.body&&dock.parentNode!==document.body)document.body.append(dock);
    const t=when(), L=life();
    const sky=typeof weatherLabel==='function'?weatherLabel():'ясно';
    const head=dateLabel(t);
    shownDay=t.day;shownMinute=typeof clock==='undefined'?null:Math.floor(clock.minutes);shownWeather=sky;
    const richInbox=window.storyUI&&typeof storyUI.inbox==='function';
    const inbox=(richInbox?[]:(L.inbox||[]).slice(-6).reverse()).map(function(m){return (m.from?m.from+': ':'')+m.text;});
    let folk=[];
    if(typeof cityFolkAll==='function'){
      try{folk=cityFolkAll().filter(function(f){return f&&f.known&&f.text;}).slice(0,4).map(function(f){return f.text;});}catch(e){folk=[];}
    }
    const rows=inbox.concat(folk).concat(agenda(t)).concat(personal(L));
    if(tab==='feed')seenInbox=(L.inbox||[]).length;
    const badges=badgeHtml();
    const shots=tab==='shots';
    const body=tab==='badges'?badges:shots?'<div id="shotList"></div>':rows.map(function(s){return '<div style="padding:8px 0;border-top:1px solid rgba(0,0,0,.08);font-size:15px">'+esc(s)+'</div>';}).join('');
    const people=window.residentLife;
    const tabs='<div class="life-tabs">'+tabBtn('feed','Сегодня')+
      (people?tabBtn('people',tab!=='people'&&people.unread().length?'Люди •':'Люди'):'')+tabBtn('shots','Снимки')+tabBtn('badges','Значки')+'</div>';
    panel.dataset.tab=tab;
    panel.innerHTML=tabs+(tab==='people'?'<div id="residentList"></div>':''
      +'<div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline"><strong>Казань сегодня</strong><span data-city-date style="opacity:.6;font-size:14px">'+esc(head)+'</span></div>'
      +'<div data-city-weather style="margin:6px 0 10px;color:#3d5c4a;font-size:15px">'+esc(sky)+'</div>'
      +(tab==='feed'?'<div style="font-size:15px;margin-bottom:8px">'+esc(memory(L))+'</div>':'')
      +(tab==='feed'&&richInbox?'<div id="storyPhoneInbox"></div>':'')+body);
    if(tab==='people')drawPeople();
    updateBadge();
    if(tab==='feed'&&richInbox)panel.querySelector('#storyPhoneInbox').append(storyUI.inbox(L.inbox||[]));
    if(tab==='feed'){
      const dock=typeof document.getElementById==='function'?document.getElementById('todayStoryDock'):null;
      if(dock){
        dock.hidden=false;
        dock.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:10px 0';
        panel.append(dock);
      }
      if(window.cityOnboard?.paintToday)window.cityOnboard.paintToday(panel);
      if(window.cityLocalGoal?.paintToday)window.cityLocalGoal.paintToday(panel);
      if(window.cityNightLife?.paintToday)window.cityNightLife.paintToday(panel);
      window.cityBrief?.paint(panel);
    }
    if(shots){
      const box=panel.querySelector('#shotList');
      let list=[];try{list=JSON.parse(localStorage.getItem('zk.photos')||'[]')||[];}catch(e){list=[];}
      const live=document.createElement('button');live.type='button';live.textContent='Открытка с этого места';
      live.style.cssText='width:100%;min-height:44px;margin:8px 0 4px;padding:8px 12px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;font:600 14px inherit;cursor:pointer';
      live.addEventListener('click',function(){if(window.cityPostcard)cityPostcard.open({live:true});});
      const liveNote=document.createElement('div');liveNote.style.cssText='font-size:13px;opacity:.7;margin:0 0 8px';
      liveNote.textContent='Кадр улицы, вас и того, что рядом, с подписью «Живая Казань».';
      box.append(live,liveNote);
      if(!list.length){const empty=document.createElement('div');empty.style.cssText='padding:8px 0;font-size:15px';empty.textContent='Пока пусто. Снимки сами падают сюда: фотограф, голуби, шаурма, бабушка, кортеж, вечерняя ярмарка.';box.append(empty);}
      list.slice().reverse().forEach(function(p){
        const src=shotSrc(p);if(!src)return;
        const img=document.createElement('img');img.src=src;img.alt=p.title||'снимок';img.style.cssText='width:100%;border-radius:12px;margin-top:8px;display:block';
        const cap=document.createElement('div');cap.textContent=p.title||'Баумана';cap.style.cssText='font-size:13px;opacity:.7;margin-top:2px';
        const row=document.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 10px';
        const share=document.createElement('button');share.type='button';share.textContent='Показать рядом';
        const open=document.createElement('button');open.type='button';open.textContent='Открытка';
        const btnCss='flex:1 1 140px;min-height:44px;padding:8px 12px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;font:600 14px inherit;cursor:pointer';
        share.style.cssText=btnCss;open.style.cssText=btnCss;
        share.addEventListener('click',function(){
          const line='Смотрите снимок: '+(p.title||'Казань');
          if(typeof sayAloud==='function')sayAloud(line);
          const text='Живая Казань — '+(p.title||'снимок');
          if(navigator.share)navigator.share({title:'Живая Казань',text:text}).catch(function(){});
          else if(typeof setHint==='function')setHint('Фраза ушла тем, кто стоит рядом');
        });
        open.addEventListener('click',function(){if(window.cityPostcard)cityPostcard.open({shot:p});});
        row.append(share,open);
        box.append(img,cap,row);
      });
    }
    panel.querySelectorAll('[data-tab]').forEach(function(b){
      b.addEventListener('click',function(){showTab(b.getAttribute('data-tab'));panel.querySelector('[data-tab="'+tab+'"]')?.focus({preventScroll:true});});
    });
  }
  function badgeHtml(){
    const list=window.cityAchievements;
    if(!Array.isArray(list)||!list.length) return '<div style="padding:8px 0;font-size:15px">Значки появятся, когда подключится список.</div>';
    let st={};
    if(typeof window.cityAchievementsState==='function'){try{st=window.cityAchievementsState()||{};}catch(e){st={};}}
    return list.map(function(a){
      const s=st[a.id]||{};
      const done=!!s.done;
      const n=s.n||0;
      const need=a.n||1;
      return '<div style="padding:8px 0;border-top:1px solid rgba(0,0,0,.08);font-size:15px;opacity:'+(done?'1':'.55')+'"><b>'+esc((a.icon?a.icon+' ':'')+a.title)+'</b> '+(done?'· есть':'· нет, '+n+'/'+need)+'<div style="opacity:.75">'+esc(a.text||'')+'</div></div>';
    }).join('');
  }
  btn.addEventListener('click',function(){if(panel.hidden)showTab();else panel.hidden=true;});
  document.addEventListener('keydown',function(e){if(e.key==='Escape') panel.hidden=true;});

  function start(){mount(); draw();}
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
