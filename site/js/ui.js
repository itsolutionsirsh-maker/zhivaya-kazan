// Только представление: размеры, состояние панелей, лента и жест закрытия.
// Счета, события, пауза и диалоги остаются в своих игровых обработчиках.
function uiViewportMetrics(height,viewport,telegram,editing){
  height=Number.isFinite(height)&&height>0?height:1;
  const stable=telegram&&Number.isFinite(telegram.viewportStableHeight)&&telegram.viewportStableHeight>0?telegram.viewportStableHeight:height;
  const visual=viewport&&viewport.scale===1&&Number.isFinite(viewport.height)&&viewport.height>0?viewport:null;
  const top=visual&&Number.isFinite(visual.offsetTop)?Math.max(0,Math.min(height-1,visual.offsetTop)):0;
  const visible=Math.max(1,Math.min(stable,height-top,visual?visual.height:height));
  return {stable,visible,top,keyboard:!!editing&&stable-visible>100};
}
function uiSwipeCloses(dx,dy){return dy>=72&&Math.abs(dx)<Math.min(50,dy/2);}
function uiFeedRemaining(at,now){return Math.max(0,5500-(now-at));}

(function(){
  if(typeof document==='undefined')return;
  const root=document.documentElement,phone=matchMedia('(max-width:640px), (pointer:coarse) and (max-height:500px)');
  const needs=document.getElementById('needsPanel'),money=document.getElementById('moneyLbl'),debt=document.getElementById('debtLbl');
  const status=document.getElementById('hudStatus'),wallet=document.getElementById('hudWallet');
  const compactMoney=new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1});
  const text=(el,s)=>{if(el&&el.textContent!==s)el.textContent=s;};
  const moneyText=(n,compact)=>compact&&Math.abs(n)>=100000?compactMoney.format(n)+' игровых ₽':fmtGame(n);
  const setExpanded=on=>{if(needs.getAttribute('aria-expanded')===String(on))return;status.setAttribute('aria-expanded',String(on));needs.setAttribute('aria-expanded',String(on));window.uiUpdateHud();};
  window.uiUpdateHud=function(){
    const compact=phone.matches;
    const owed=(player.debt||0)+(typeof ECON!=='undefined'?(ECON.owed||0)+(ECON.loan?ECON.loan.left||0:0):0);
    const full=fmtGame(player.money);
    // В узкой строке название валюты остаётся видно даже с семизначным балансом.
    const short=Math.abs(player.money)>=10000000?compactMoney.format(player.money):Math.round(player.money).toLocaleString('ru-RU');
    text(money,compact?short+'\nигровых ₽':full);
    if(money.title!==full){money.title=full;money.setAttribute('aria-label',full);}
    debt.hidden=owed<=0;text(debt,(compact?'⚖ ':'Долг: ')+moneyText(owed,compact));debt.title='Долг за жильё, по суду и кредиту: '+fmtGame(owed);
    if(phone.matches)status.setAttribute('aria-label',`${fmtTime()} · Состояние персонажа`);
  };
  status.addEventListener('click',()=>setExpanded(status.getAttribute('aria-expanded')!=='true'));
  document.addEventListener('pointerdown',e=>{if(!status.contains(e.target)&&!needs.contains(e.target))setExpanded(false);},{passive:true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')setExpanded(false);});
  // Один общий контейнер для статуса поездки, спутника и скорости.
  const trips=document.createElement('div');trips.className='ui-trip-stack';
  document.getElementById('tripBox').before(trips);
  for(const id of ['tripBox','compBox','vehBox'])trips.append(document.getElementById(id));
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{
    root.style.setProperty('--ui-trip-space',(phone.matches&&trips.offsetHeight?trips.offsetHeight+8:0)+'px');
  }).observe(trips);

  let boundTelegram=null;
  function syncViewport(){
    const telegram=root.classList.contains('tg')&&window.Telegram&&window.Telegram.WebApp;
    const active=document.activeElement,editing=active&&/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
    const v=uiViewportMetrics(innerHeight,window.visualViewport,telegram,editing);
    root.style.setProperty('--ui-height',v.stable+'px');root.style.setProperty('--ui-visible-height',v.visible+'px');root.style.setProperty('--ui-visible-top',v.top+'px');
    root.classList.toggle('ui-keyboard',phone.matches&&v.keyboard);
    for(const side of ['top','bottom','left','right'])for(const [key,field] of [['tg','safeAreaInset'],['content','contentSafeAreaInset']]){
      const n=telegram&&telegram[field]&&telegram[field][side];root.style.setProperty('--ui-'+key+'-'+side,Math.max(0,Number(n)||0)+'px');
    }
    if(telegram&&telegram!==boundTelegram&&telegram.onEvent){
      boundTelegram=telegram;
      for(const event of ['viewportChanged','safeAreaChanged','contentSafeAreaChanged'])telegram.onEvent(event,syncViewport);
    }
  }
  window.addEventListener('resize',syncViewport,{passive:true});
  if(window.visualViewport){visualViewport.addEventListener('resize',syncViewport,{passive:true});visualViewport.addEventListener('scroll',syncViewport,{passive:true});}
  document.addEventListener('focusin',syncViewport);document.addEventListener('focusout',()=>setTimeout(syncViewport,0));
  // SDK Telegram загружается асинхронно в tg.js. Не добавляем опрос и не меняем вход в аккаунт.
  document.addEventListener('load',e=>{if(e.target.tagName==='SCRIPT')syncViewport();},true);

  const feedBox=document.getElementById('feed');let feedTimer;
  function syncFeed(){
    clearTimeout(feedTimer);let next=Infinity;
    [...feedBox.children].forEach((el,i)=>{
      const event=el.feedEntry||(typeof feed!=='undefined'&&feed[i]);
      const left=event?uiFeedRemaining(event.at,performance.now()):0;
      el.hidden=phone.matches&&left<=0;
      el.classList.toggle('call',!!event&&event.kind==='call');
      if(phone.matches&&left>0)next=Math.min(next,left);
    });
    if(Number.isFinite(next))feedTimer=setTimeout(syncFeed,next+1);
  }
  new MutationObserver(syncFeed).observe(feedBox,{childList:true});
  function layout(){
    needs.setAttribute('role','group');needs.setAttribute('aria-label','Состояние персонажа');
    if(phone.matches)status.after(wallet);else debt.before(wallet);
    setExpanded(false);syncViewport();syncFeed();
  }
  phone.addEventListener('change',layout);

  // Проверка подписей карты не читает геометрию DOM в каждом кадре.
  function watchMapLabels(){
    if(typeof ResizeObserver==='undefined')return;
    const elements=['#hud .top','#nextGoal','#feed','#zkToday','#zkTodayPanel'].map(s=>document.querySelector(s)).filter(Boolean);
    const today=document.getElementById('zkToday'),root=document.documentElement;
    const measure=()=>{
      window.cityHudRects=elements.map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
      if(today)root.style.setProperty('--today-y',Math.ceil(today.getBoundingClientRect().bottom+7)+'px');
    };
    const notice=document.getElementById('alertBar');
    if(notice)new ResizeObserver(()=>{
      // Баннер МЧС остаётся поверх игры, а свёрнутая строка не отнимает доступ к шапке.
      document.documentElement.style.setProperty('--notice-height',Math.ceil(notice.getBoundingClientRect().height+6)+'px');
      requestAnimationFrame(measure);
    }).observe(notice);
    const observer=new ResizeObserver(measure);
    for(const el of elements)observer.observe(el);
    window.addEventListener('resize',measure,{passive:true});
    measure();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watchMapLabels,{once:true});else watchMapLabels();
  function enhanceToday(){
    const panel=document.getElementById('zkTodayPanel'),button=document.getElementById('zkToday');if(!panel||!button)return;
    const addClose=()=>{
      if(panel.querySelector('.ui-today-close'))return;
      const close=document.createElement('button');close.type='button';close.className='btn ui-today-close';close.textContent='×';close.setAttribute('aria-label','Закрыть Сегодня');
      close.addEventListener('click',()=>{if(!panel.hidden)button.click();button.focus({preventScroll:true});});panel.prepend(close);
    };
    new MutationObserver(addClose).observe(panel,{childList:true});addClose();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',enhanceToday,{once:true});else enhanceToday();

  // Общий плеер поверх текущего окна. Повтор загружает именно выбранную историю.
  const trailer=document.getElementById('cityTrailerModal');
  if(trailer?.showModal){
    const stage=document.getElementById('cityTrailerStage'),status=document.getElementById('cityTrailerStatus');
    const retry=document.getElementById('cityTrailerRetry'),message=status.querySelector('span');
    const title=document.getElementById('cityTrailerTitle');
    const films={'01':'Сейчас зайду','02':'Здесь занято?','03':'А шапка где?','04':'Звонок из 1996-го','12':'Закрытая вечеринка','15':'Мы тебя ждём','16':'Председатель','17':'Подыграй мне','18':'Разнимай!','19':'Свои во дворе','20':'Погоня на Булаке','21':'Скорая уже в пути'};
    let selected='01',customClip=null;
    window.cityTrailerOpen=id=>trailer.open&&(!id||(!customClip&&selected===id));
    function stopFilm(){
      const video=stage.querySelector('video');
      if(!video)return;
      video.pause();video.remove();video.removeAttribute('src');video.load();
    }
    function playFilm(){
      if(!customClip&&selected==='15'&&!window.cityCourtyard?.canCelebrate()){trailer.close();return;}
      stopFilm();
      // Пока игрок не нажал кнопку, шаблон не загружает ни MP4, ни субтитры.
      const video=stage.querySelector('template').content.querySelector('video').cloneNode(true);
      if(customClip){
        video.setAttribute('aria-label','Сцена «'+customClip.title+'»');
        const tr=video.querySelector('track');if(tr)tr.remove();
        if(customClip.img)video.poster=customClip.img;
        video.loop=true;
        video.src=customClip.clip;
      }else{
        video.setAttribute('aria-label','Трейлер «'+films[selected]+'»');
        video.querySelector('track').src='img/video/intro-'+selected+'.ru.vtt';
        video.src='img/video/intro-'+selected+'.mp4';
      }
      status.hidden=false;retry.hidden=true;message.textContent='Загружаем трейлер…';
      video.onplaying=()=>{if(video.isConnected)status.hidden=true;};
      video.onended=()=>{if(video.isConnected)trailer.close();};
      video.onerror=()=>{
        if(!video.isConnected)return;
        video.hidden=true;status.hidden=false;message.textContent='Не удалось загрузить трейлер.';
        retry.hidden=false;
      };
      stage.prepend(video);
      video.play().catch(error=>{
        if(!video.isConnected||error.name==='AbortError')return;
        if(error.name==='NotAllowedError')message.textContent='Нажмите ▶ на видео';
        else video.onerror();
      });
    }
    function openFilm(id){
      if(trailer.open||!Object.hasOwn(films,id))return;
      customClip=null;selected=id;title.textContent=films[id];
      trailer.showModal();clearHeldInput();playFilm();
    }
    window.openCityClip=function(key){
      const v=window.VIBES&&window.VIBES[key];
      if(!v||!v.clip||trailer.open)return;
      const meta=(window.CITY_CLIPS||[]).find(c=>c.key===key);
      customClip={key,clip:v.clip,img:v.img||'',title:(meta&&meta.title)||v.text||'Казань'};
      title.textContent=customClip.title;
      trailer.showModal();clearHeldInput();playFilm();
    };
    for(const button of document.querySelectorAll('.city-trailer')){
      const id=button.dataset.film||'01';
      if(!Object.hasOwn(films,id))continue;
      button.hidden=false;
      button.onclick=()=>openFilm(id);
    }
    // Сюжетные кнопки создаются заново при обновлении общего стола.
    window.cityStoryTrailer=(id,label)=>{
      if(!Object.hasOwn(films,id))return null;
      const button=document.createElement('button'),duration=document.createElement('small');
      button.type='button';button.className='city-trailer';button.dataset.film=id;
      button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls',trailer.id);
      duration.textContent='Сцена · 10 с';
      button.append((label||films[id])+' ',duration);
      button.onclick=()=>openFilm(id);
      return button;
    };
    // Короткие сцены с улиц города доступны отдельно от сюжетных условий.
    const filmMenu=document.querySelector('#menuModal .city-trailer');
    if(filmMenu){
      const toggle=document.createElement('button'),list=document.createElement('div');
      toggle.id='actionFilmsBtn';toggle.type='button';toggle.className='btn';
      toggle.textContent='Городское кино';
      toggle.setAttribute('aria-controls','actionFilmsList');toggle.setAttribute('aria-expanded','false');
      list.id='actionFilmsList';list.hidden=true;
      const clips=['18','19','20','21'].filter(id=>Object.hasOwn(films,id));
      const count=document.createElement('small');
      const extraCount=Array.isArray(window.CITY_CLIPS)?window.CITY_CLIPS.length:0;
      count.textContent=extraCount?(clips.length+' + '+extraCount+' сцен'):(clips.length+' × 10 с');
      toggle.append(count);
      if(clips.length)filmMenu.after(toggle,list);
      toggle.onclick=()=>{
        list.hidden=!list.hidden;
        toggle.setAttribute('aria-expanded',String(!list.hidden));
        if(list.hidden)return;
        // Не скачиваем даже обложки, пока раздел закрыт.
        if(!list.childElementCount){
          for(const id of clips){
            const button=window.cityStoryTrailer(id);
            const poster=document.createElement('img');poster.alt='';poster.loading='lazy';
            poster.src='img/video/scene-'+id+'.jpg';
            poster.onerror=()=>poster.remove();
            button.prepend(poster);list.append(button);
          }
          const catalog=Array.isArray(window.CITY_CLIPS)?window.CITY_CLIPS:[];
          if(catalog.length){
            const wrap=document.createElement('div');wrap.className='city-clips-wrap';
            const head=document.createElement('div');head.className='city-clips-head';
            head.textContent='Атмосфера и события Казани ('+catalog.length+')';
            const tabs=document.createElement('div');tabs.className='city-clips-tabs';tabs.setAttribute('role','tablist');
            const grid=document.createElement('div');grid.className='city-clips-grid';
            const cats=[['events','События'],['jobs','Подработки'],['locations','Локации'],['atmosphere','Атмосфера']];
            function renderCat(catId){
              grid.replaceChildren();
              for(const tb of tabs.children)tb.setAttribute('aria-selected',String(tb.dataset.cat===catId));
              for(const item of catalog){
                if(item.cat!==catId)continue;
                const v=window.VIBES&&window.VIBES[item.key];if(!v)continue;
                const btn=document.createElement('button');btn.type='button';btn.className='city-trailer';btn.dataset.clip=item.key;
                const sm=document.createElement('small');sm.textContent='Сцена · 6 с';
                const img=document.createElement('img');img.alt='';img.loading='lazy';img.src=v.img;img.onerror=()=>img.remove();
                btn.append(img,item.title+' ',sm);
                btn.onclick=()=>window.openCityClip(item.key);
                grid.append(btn);
              }
            }
            for(const [cid,label] of cats){
              const n=catalog.filter(c=>c.cat===cid).length;
              const tb=document.createElement('button');tb.type='button';tb.className='city-clips-tab';tb.dataset.cat=cid;tb.setAttribute('role','tab');
              tb.textContent=label+' ('+n+')';
              tb.onclick=()=>renderCat(cid);
              tabs.append(tb);
            }
            wrap.append(head,tabs,grid);list.append(wrap);
            renderCat('events');
          }
        }
        toggle.scrollIntoView({block:'start'});
      };
    }
    retry.onclick=playFilm;
    document.getElementById('cityTrailerClose').onclick=()=>trailer.close();
    trailer.addEventListener('close',()=>{if(!trailer.open){customClip=null;stopFilm();}});
    trailer.addEventListener('click',e=>{if(e.target===trailer)trailer.close();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stage.querySelector('video')?.pause();});
  }

  // Анкету и конфликт двух устройств закрывает только их штатное действие: иначе прогресс можно потерять.
  const closes={entranceStoryModal:'entranceStoryClose',cafeStoryModal:'cafeStoryClose',eveningMatchModal:'eveningMatchClose',socialModal:'socialClose',nearbyPlacesModal:'nearbyPlacesClose',errandsModal:'errandsClose',courtModal:'courtClose',courtyardModal:'courtyardClose',yardModal:'yardClose',territoryModal:'territoryClose',territoryMeeting:'territoryMeetingClose',howtoModal:'howtoClose',rallyModal:'rallyCancel',speechModal:'speechClose',questModal:'qClose',seasonModal:'seasonClose',routeModal:'rtClose',hotelModal:'hotelClose',orderModal:'orderClose',jobsModal:'jobsClose',bankModal:'bankClose',logModal:'logClose',chatModal:'chatClose',menuModal:'menuClose',shopModal:'shopClose',loginModal:'loginClose',inviteModal:'inviteClose',postcardModal:'postcardClose',tgIntro:'tgIntroSkip',adminModal:'adminClose'};
  closes.sceneLook='sceneLookClose';
  const modals=[...document.querySelectorAll('.modal')];
  for(const modal of modals){
    const box=modal.querySelector('.box');if(!box)continue;
    const children=[...box.children],last=children[children.length-1];
    const title=box.querySelector('h2,.persona'),head=document.createElement('div');head.className='ui-sheet-head';
    const grip=document.createElement('span');grip.className='ui-sheet-grip';grip.setAttribute('aria-hidden','true');head.append(grip);
    box.prepend(head);if(title){head.append(title);if(!title.id)title.id=modal.id+'Title';modal.setAttribute('aria-labelledby',title.id);}
    const body=document.createElement('div'),foot=document.createElement('div');body.className='ui-sheet-body';foot.className='ui-sheet-foot';
    for(const node of children){if(node===title)continue;
      if((node===last&&node.classList.contains('row'))||(modal.id==='chatModal'&&node.contains(document.getElementById('chatInput'))))foot.append(node);else body.append(node);}
    box.append(body,foot);
    modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');
    const original=document.getElementById(closes[modal.id]);let close=null,start=null;
    grip.hidden=!original;
    if(original){
      close=document.createElement('button');close.type='button';close.className='btn ui-sheet-close';close.textContent='×';close.setAttribute('aria-label','Закрыть окно');head.append(close);
      close.addEventListener('click',()=>{if(!original.disabled)original.click();});
      head.addEventListener('pointerdown',e=>{
        if(!phone.matches||e.button!==0||e.target.closest('button,input,a,select,textarea'))return;
        start={id:e.pointerId,x:e.clientX,y:e.clientY};head.setPointerCapture(e.pointerId);
      });
      head.addEventListener('pointermove',e=>{if(start&&e.pointerId===start.id){const dy=Math.max(0,e.clientY-start.y);box.style.translate='0 '+Math.min(dy,160)+'px';}});
      const finish=e=>{if(!start||e.pointerId!==start.id)return;const go=e.type==='pointerup'&&uiSwipeCloses(e.clientX-start.x,e.clientY-start.y);start=null;box.style.translate='';if(go&&!original.disabled)original.click();};
      head.addEventListener('pointerup',finish);head.addEventListener('pointercancel',finish);
      head.addEventListener('lostpointercapture',()=>{start=null;box.style.translate='';});
    }
    new MutationObserver(()=>{
      if(!modal.hidden){box.scrollTop=0;body.scrollTop=0;setExpanded(false);}
      else{start=null;box.style.translate='';modal.style.pointerEvents='';}
    }).observe(modal,{attributes:true,attributeFilter:['hidden']});
  }
  function bindDialogs(){
    const today=document.getElementById('zkTodayPanel'),todayButton=document.getElementById('zkToday'),chat=document.getElementById('chatPanel');
    const panels=modals.concat([today,chat].filter(Boolean));let active=null,previous=null;
    for(const [panel,label] of [[today,'Казань сегодня'],[chat,'Чат города']])if(panel){panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',label);}
    if(todayButton)todayButton.setAttribute('aria-controls','zkTodayPanel');
    const focusable=panel=>[...panel.querySelectorAll('button,input,textarea,select,a[href],summary,[tabindex="0"]')].filter(el=>!el.disabled&&el.getClientRects().length);
    function topPanel(list){
      // При одинаковом z-index выше тот, что идёт позже в DOM.
      let top=null,level=-Infinity;
      for(const panel of list){
        if(panel.closest('[hidden]'))continue;
        const style=getComputedStyle(panel);
        if(style.display==='none'||style.visibility==='hidden')continue;
        const z=parseInt(style.zIndex)||0;
        if(z>=level){top=panel;level=z;}
      }
      return top;
    }
    function syncDialogs(){
      const next=topPanel(panels),blocked=!!next||!!window.cityTrailerOpen?.();
      const hud=document.getElementById('hud');hud.inert=blocked;document.body.classList.toggle('ui-dialog-open',blocked);
      if(todayButton){todayButton.inert=blocked;todayButton.setAttribute('aria-expanded',String(!!today&&!today.hidden));}
      if(active===next)return;
      if(!active&&next)previous=document.activeElement;active=next;
      if(next){
        for(const key in keys)keys[key]=false;
        if(joyId!==null&&joy.hasPointerCapture(joyId))joy.releasePointerCapture(joyId);
        joyId=null;joyOrigin=null;joyVec=[0,0];joyKnob.style.transform='';
        if(!next.contains(document.activeElement)){const title=next.querySelector('.ui-sheet-head h2,.ui-sheet-head .persona');if(title)title.tabIndex=-1;(title||focusable(next)[0]||next).focus({preventScroll:true});}
      }else if(previous&&previous.isConnected){previous.focus({preventScroll:true});previous=null;}
    }
    // Арены, рынки и другие списки создаются при первом открытии. На Esc и
    // «Назад» берём живой стек, включая нативный просмотр фото поверх беседы.
    const extraCloses={chatPanel:'cpClose',peerPhotoDialog:'peerPhotoClose',guardPanel:'guardClose',
      statuePanel:'statueClose',benchNote:'benchNo',cosModal:'cosX',svcLook:'svcClose'};
    window.uiCloseDialog=function(){
      const panel=document.querySelector('dialog[open]')||topPanel(document.querySelectorAll('.modal,#zkTodayPanel,#chatPanel,#guardPanel,#guardAsk,#statuePanel'));
      if(!panel)return false;
      if(['profileModal','otherDevModal','storyDialog','guardAsk'].includes(panel.id)){
        if(panel.id==='otherDevModal'&&typeof setHint==='function')setHint('Сначала нажмите «Играть здесь»: иначе можно потерять прогресс с другого устройства.');
        return true;
      }
      const id=closes[panel.id]||extraCloses[panel.id]||panel.id.replace(/Modal$/,'')+'Close';
      const close=panel.querySelector('#'+id)||panel.querySelector('.ui-sheet-close,.ui-today-close');
      // Только штатное закрытие освобождает игрока, останавливает видео и таймеры.
      if(close&&!close.disabled)close.click();
      return true;
    };
    const observer=new MutationObserver(syncDialogs);
    for(const panel of panels)observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
    const cinema=document.getElementById('cityTrailerModal');
    if(cinema)observer.observe(cinema,{attributes:true,attributeFilter:['open']});
    syncDialogs();
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        if(e.isComposing||e.keyCode===229){e.stopImmediatePropagation();return;}
        if(e.repeat||window.uiCloseDialog()){e.preventDefault();e.stopImmediatePropagation();}
        return;
      }
      if(window.cityTrailerOpen?.()){e.stopPropagation();return;}
      if(e.key!=='Tab'||!active||document.querySelector('dialog[open]'))return;
      const controls=focusable(active),first=controls[0],last=controls[controls.length-1];
      if(!first){e.preventDefault();return;}
      if(!controls.includes(document.activeElement)){e.preventDefault();(e.shiftKey?last:first).focus();}
      else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    },true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindDialogs,{once:true});else bindDialogs();
  layout();
})();
