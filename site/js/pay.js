// Пополнение через Platega на сайте. Баланс меняет только сервер, после сверки счёта.
(function(){
  const el=id=>document.getElementById(id),shop=()=>el('shopModal');
  const web=()=>window.cityPlatform?.id==='web'&&!window.zkTg?.on&&!window.Telegram?.WebApp?.initData;
  const pricing=window.cityTopup;
  const money=n=>n.toLocaleString('ru-RU'),key='zk.payReturn';
  const query=new URLSearchParams(location.search);
  const entry=query.get('pay'),returned=['back','fail'].includes(entry);
  let saved={};try{saved=JSON.parse(sessionStorage.getItem(key))||{};}catch{}
  if(!(saved.until>Date.now()))saved={};
  const validId=id=>typeof id==='string'&&/^[\w-]{1,80}$/.test(id);
  let order=returned&&validId(query.get('order'))?query.get('order'):validId(saved.order)?saved.order:null;
  let resume=returned||entry==='open'||!!saved.open,booted=false;
  let generation=0,token=null,timer,checking=false,issuing=false,checked=false,pausedPanel=null;
  let savedMail=false,editingMail=false,receipt=false;
  function remember(open){
    try{
      if(!open&&!order)sessionStorage.removeItem(key);
      else sessionStorage.setItem(key,JSON.stringify({order,open,until:Date.now()+(order?86400000:300000)}));
    }catch{}
  }
  function message(text='',kind=''){
    const box=el('shopAfter');box.hidden=!text;box.textContent=text;box.dataset.kind=kind;
  }
  function cancel(){
    generation++;clearTimeout(timer);checking=issuing=checked=false;
  }
  function balance(){
    const who=acct?.name||'Игрок';
    el('shopBal').textContent=acct?who+(acct.tg?' · Telegram':'')+' · '+money(player.money||0)+' игровых ₽':
      web()&&Net.pay?'Войдите, чтобы пополнить баланс персонажа.':'Ваш баланс виден на карте в игре.';
  }
  function amount(){
    const v=el('shopSum').value;
    return /^\d+$/.test(v)&&pricing?.quote(+v)?+v:0;
  }
  // Запрос статуса также возвращает признак сохранённой почты. Сумму можно выбирать сразу.
  const lookingUpMail=()=>!savedMail&&!editingMail&&(!checked||checking);
  // Без ответа для текущего аккаунта не обещаем скидку.
  const introFor={statue:null,guard:null};
  let introSeq=0;
  async function loadIntro(){
    if(typeof acctCall!=='function'||!/^https?:$/.test(location.protocol))return;
    const seq=++introSeq,token=typeof acct!=='undefined'&&acct?acct.token:undefined;
    try{const s=await acctCall('statues',{action:'offer',token});if(seq===introSeq&&s&&typeof s.intro==='boolean')introFor.statue=s.intro;}catch{}
    if(token)try{const g=await acctCall('guards',{action:'mine',token});if(seq===introSeq&&g&&typeof g.intro==='boolean')introFor.guard=g.intro&&!g.on;}catch{}
    if(seq===introSeq&&token===acct?.token&&!shop().hidden)quote();
  }
  function paintAfford(game,rub){
    const box=el('shopAfford'),list=el('shopAffordList');
    if(!box||!list)return;
    const sources=typeof citySpend?.live==='function'?citySpend.live():{};
    sources.intro={statue:introFor.statue,guard:introFor.guard};
    const rows=window.citySpend&&typeof citySpend.afford==='function'?citySpend.afford(game,rub,sources):[];
    list.replaceChildren();
    for(const row of rows){
      if(row.unit==='real'){
        const button=el(row.id==='statue'?'shopStatue':'shopGuard');
        if(button)button.textContent=typeof introFor[row.id]==='boolean'?row.label:row.name;
        continue;
      }
      const li=document.createElement('li');
      li.dataset.fit=row.fit?'yes':'no';
      const name=document.createElement('span');
      name.textContent=row.label;
      const mark=document.createElement('b');
      mark.textContent=row.mark;
      li.append(name,mark);
      list.append(li);
    }
    const open=el('shopGet')&&!el('shopGet').hidden;
    box.hidden=!open||!game||!list.children.length;
  }
  function quote(){
    const n=amount();
    for(const b of el('shopTops').children){b.setAttribute('aria-pressed',String(+b.value===n));b.disabled=issuing;}
    el('shopSum').setAttribute('aria-invalid',String(!n));
    const q=n&&pricing.quote(n);
    el('shopTotal').textContent=q?'На карту +'+money(q.game)+' игровых ₽':
      pricing?'Укажите от 100 до 10 000 настоящих ₽ без копеек.':'Не удалось загрузить курс. Обновите страницу.';
    el('shopBreakdown').textContent=!q?'':q.bonus?
      money(q.base)+' + '+money(q.bonus)+' бонусом ('+q.percent+'%)':
      money(pricing.tariff.rate)+' игровых ₽ за 1 настоящий ₽';
    paintAfford(q?q.game:0,n);
    const go=el('shopGo');go.textContent=issuing?'Готовим счёт…':n?'Оплатить '+money(n)+' настоящих ₽':'Перейти к оплате';
    go.disabled=issuing||lookingUpMail()||!!order||!n||!Net.pay||!Net.syncReady||!web();
    el('shopMail').disabled=el('shopSum').disabled=issuing;
    el('shopGuard').disabled=el('shopStatue').disabled=issuing;
  }
  function show(){
    const site=web(),ready=site&&Net.pay&&acct&&Net.syncReady;
    if(token!==(acct?.token||null)){
      savedMail=editingMail=receipt=false;
      introSeq++;introFor.statue=introFor.guard=null;
      if(acct&&site&&Net.pay)loadIntro();
      cancel();token=acct?.token||null;el('shopMail').value='';el('shopMail').removeAttribute('aria-invalid');message();
    }
    balance();
    el('shopTitle').textContent=!site?'Игровая карта':receipt?'Платёж обработан':order?'Статус платежа':'Пополнить баланс';
    el('shopInfo').hidden=!site||!acct;
    el('shopLogin').hidden=!(site&&Net.acct&&!acct);
    el('shopTg').hidden=!Net.tg;
    const notice=el('shopAvailability');
    notice.textContent=!site?'Пополнение в этом приложении недоступно.':
      !Net.acct?'Нет связи с сервером игры. Проверьте подключение.':
      !Net.pay?'Приём платежей временно выключен.':acct&&!Net.syncReady?'Проверяем аккаунт…':'';
    const form=!!(ready&&!order&&!receipt);
    if(form&&lookingUpMail())notice.textContent='Проверяем, сохранена ли почта…';
    notice.hidden=!notice.textContent;
    for(const id of ['shopSumRow','shopTops','shopGet','shopCurrency','shopAfford','shopServices','shopMailNote','shopGo'])el(id).hidden=!form;
    const guardBtn=el('shopGuard');if(guardBtn)guardBtn.hidden=!form;
    el('shopMailRow').hidden=!form||lookingUpMail()||savedMail&&!editingMail;
    const change=el('shopChangeMail');
    change.hidden=!form||!savedMail;
    change.disabled=issuing;
    change.textContent=editingMail?'Использовать сохранённую почту':'Используем сохранённую почту · Изменить';
    el('shopAgain').hidden=!ready||!receipt;
    el('shopClose').textContent=receipt?'Вернуться в игру':'Закрыть';
    el('shopRetry').hidden=!ready||!order||checking;
    el('shopOther').hidden=!ready||!order||checking;
    if(!acct&&site&&typeof TGW!=='undefined'&&TGW.poll)tgwWait();
    if(!ready)return;
    quote();remember(false);
    if(!checked)check();
  }
  function restorePanel(){
    if(pausedPanel){pausedPanel.hidden=false;pausedPanel=null;player.busy=true;}
  }
  function close(keepPaused=false){
    cancel();resume=receipt=editingMail=false;remember(false);shop().hidden=true;
    el('shopInfo').open=el('shopAfford').open=el('shopServices').open=false;el('shopMail').value='';
    if(!keepPaused)restorePanel();
    player.busy=!!document.querySelector('.modal:not([hidden])');
  }
  function open(){
    resume=false;
    if(!el('menuModal').hidden)el('menuClose').click();
    if(shop().hidden){
      pausedPanel=document.querySelector('#profileModal:not([hidden]),#howtoModal:not([hidden])')||pausedPanel;
      if(pausedPanel)pausedPanel.hidden=true;
      cancel();message();shop().hidden=false;player.busy=true;}
    const same=token===acct?.token;show();if(same&&acct&&web()&&Net.pay)loadIntro();
  }
  function sync(){
    if(!booted)return;
    const site=web();
    cityPlatform.canPay=!!(site&&Net.pay);
    el('menuPayment').hidden=!site;
    el('shopBtn').textContent=site?'Пополнить':'Баланс';
    el('balanceTopUp').hidden=!site;
    if(!shop().hidden){show();return;}
    if(site&&Net.acct&&resume&&el('otherDevModal').hidden)open();
  }
  function current(g,k){return generation===g&&k===acct?.token&&!shop().hidden&&web();}
  async function refresh(g,k){
    // Дождаться более раннего сохранения. В кошельке могут быть ещё не отправленные расходы.
    for(let i=0;i<80&&Net.saving&&current(g,k);i++)await new Promise(r=>setTimeout(r,150));
    if(current(g,k)&&Net.syncReady){await acctSave();if(current(g,k))balance();}
  }
  function expired(k){
    if(acct?.token!==k)return;
    acct=null;Net.syncReady=false;
    try{if(JSON.parse(localStorage.getItem('zk.acct'))?.token===k)localStorage.removeItem('zk.acct');}catch{}
    renderAcct();message('Сессия истекла. Войдите в тот же аккаунт, чтобы продолжить.');
  }
  async function check(attempt=0){
    if(checking||issuing||!acct||!Net.pay||!Net.syncReady||!web()||shop().hidden)return;
    const g=generation,k=acct.token,id=order;
    clearTimeout(timer);checked=checking=true;
    el('shopRetry').hidden=el('shopOther').hidden=true;
    if(id)message('Проверяем платёж… Обычно это несколько секунд.');
    else if(lookingUpMail())timer=setTimeout(()=>{
      if(current(g,k)&&checking&&!issuing){editingMail=true;show();}
    },2500);
    let j;try{j=await acctCall('pay',{token:k,check:1,id:id||undefined});}catch{}
    if(!current(g,k))return;
    clearTimeout(timer);checking=false;
    if(j?.err==='auth')return expired(k);
    if(j?.ok&&j.hasEmail===false)savedMail=false;
    if(j?.ok&&j.hasEmail){
      const mail=el('shopMail');
      if(!savedMail)editingMail=!!mail.value||document.activeElement===mail;
      savedMail=true;
    }
    if(!id){
      show();
      const sum=(j?.got||[]).reduce((n,x)=>n+x.game,0);
      if(sum){message((sum>0?'Зачислено ':'Возврат ')+money(Math.abs(sum))+' игровых ₽.','ok');await refresh(g,k);}
      else if(returned&&!issuing)message('Подтверждения платежа пока нет. Проверьте баланс перед повторной оплатой.');
      return;
    }
    const o=j?.order?.id===id?j.order:null;
    if(o&&['paid','partial','chargeback','canceled'].includes(o.status)){
      order=null;receipt=o.status!=='canceled';show();
      if(o.status==='canceled'){message('Платёж отменён. Баланс не изменился.');return;}
      // Для старых счетов и возвратов верен только итог, полученный с сервера.
      const bonus=o.game-o.rub*(pricing?.tariff.rate||100);
      message(o.status==='paid'?'Зачислено '+money(o.game)+' игровых ₽'+(bonus>0?', в том числе '+money(bonus)+' бонусом.':'.'):
        o.status==='partial'?'Часть платежа возвращена. На карту зачислено '+money(o.game)+' игровых ₽.':'Платёж возвращён. Баланс пересчитан.','ok');
      await refresh(g,k);return;
    }
    if(o?.status==='pending'&&attempt<2&&entry!=='fail'&&!document.hidden){
      timer=setTimeout(()=>check(attempt+1),[2500,5000][attempt]);return;
    }
    message(!j?.ok?'Нет ответа. Нажмите «Проверить ещё раз».':
      !o?'Счёт не найден в этом аккаунте.':
      'Платёж ещё не подтверждён. Если деньги списались — подождите минуту и нажмите «Проверить ещё раз». Не платите второй раз.');
    el('shopRetry').hidden=el('shopOther').hidden=false;
    el('shopRetry').textContent='Проверить ещё раз';
  }
  async function pay(){
    if(!acct||!Net.pay||!Net.syncReady||issuing||order||receipt||!web()||lookingUpMail())return;
    const n=amount(),field=el('shopMail'),reuse=savedMail&&!editingMail,email=reuse?'':field.value.trim().toLowerCase();
    if(!n){quote();el('shopSum').focus();return;}
    if(!reuse&&(!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)||!field.validity.valid)){
      field.setAttribute('aria-invalid','true');message('Проверьте адрес электронной почты.','err');field.focus();return;
    }
    const g=++generation,k=acct.token;
    checking=false;issuing=true;message();quote();
    const expectedGame=pricing.quote(n).game;
    let j;try{j=await acctCall('pay',{token:k,top:n,email,expectedGame});}catch{}
    if(!current(g,k))return;
    issuing=false;
    if(j?.err==='auth')return expired(k);
    if(j?.err==='quote'||j?.ok&&j.game!==expectedGame){
      quote();message('Условия пополнения изменились. Обновите страницу и проверьте сумму.','err');return;
    }
    if(j?.ok&&validId(j.id)&&typeof j.url==='string'&&/^https:\/\//i.test(j.url)){
      order=j.id;remember(true);location.assign(j.url);return;
    }
    const errors={rate_limited:'Слишком много попыток. Попробуйте через несколько минут.',off:'Приём платежей временно выключен.',
      email:'Проверьте адрес электронной почты.',no_top:'Укажите от 100 до 10 000 настоящих ₽ без копеек.'};
    if(j?.err==='email'){savedMail=false;editingMail=true;show();field.focus();}
    quote();message(errors[j?.err]||('Не удалось открыть Platega'+(j?.status?(' ('+j.status+')'):'')+(j?.detail?(': '+j.detail):'')+'. Попробуйте ещё раз.'),'err');
  }
  function boot(){
    if(booted)return;
    booted=true;
    if(web()&&(entry==='open'||returned)){
      remember(true);
      const u=new URL(location.href);u.searchParams.delete('pay');u.searchParams.delete('order');
      history.replaceState(history.state,'',u.href);
    }
    const b=document.createElement('button');b.className='btn';b.id='shopBtn';b.type='button';
    el('wearBtn').after(b);b.onclick=open;
    el('menuPayLink').onclick=e=>{e.preventDefault();open();};
    el('balanceTopUp').onclick=open;el('shopClose').onclick=()=>{if(!acct&&typeof tgwClear==='function')tgwClear();close();};
    el('shopTg').onclick=()=>{remember(true);acctTgStart();};
    el('shopPin').onclick=()=>{close(true);remember(true);openAccount('shop',true);};
    el('shopChangeMail').onclick=()=>{
      if(issuing||!savedMail)return;
      editingMail=!editingMail;
      el('shopMail').removeAttribute('aria-invalid');message();show();
      if(editingMail)el('shopMail').focus();
    };
    el('shopAgain').onclick=()=>{receipt=false;message();show();};
    for(const n of pricing?.presets||[]){
      const btn=document.createElement('button');btn.className='btn';btn.type='button';btn.value=n;
      const q=pricing.quote(n);
      btn.textContent=money(n)+' ₽';
      btn.setAttribute('aria-label',money(n)+' настоящих ₽, '+(q.percent?'бонус '+q.percent+'%, ':'без бонуса, ')+money(q.game)+' игровых ₽');
      const badge=document.createElement('span');
      badge.textContent=q.percent?'+'+q.percent+'%':'База';
      if(!q.percent)badge.className='base';
      btn.append(badge);
      btn.onclick=()=>{el('shopSum').value=n;quote();};el('shopTops').append(btn);
    }
    el('shopSum').oninput=quote;el('shopMail').oninput=e=>e.target.removeAttribute('aria-invalid');
    el('shopMail').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();pay();}};
    el('shopStatue').onclick=()=>{if(!issuing&&!order){close();el('statueBtn')?.click();}};
    el('shopGo').onclick=pay;el('shopRetry').onclick=()=>check();
    el('shopOther').onclick=()=>{cancel();checked=true;order=null;message();show();};
    window.addEventListener('pageshow',e=>{if(e.persisted&&!shop().hidden){cancel();show();}});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&order&&!shop().hidden)check();});
    sync();
  }
  window.paySync=sync;
  window.payResume=open;
  window.payBalanceSync=()=>{if(booted&&!shop().hidden)balance();};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
