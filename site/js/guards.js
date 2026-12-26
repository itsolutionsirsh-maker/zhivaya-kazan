// Личная охрана: карточка на 500 ₽/сутки, двое в тёмных костюмах и отказ от чужого диалога.
// Срок и флаг для других игроков приходят с сервера. Свой флаг клиент никому не объявляет.
(()=>{
  const rules=window.cityGuardRules;
  const RADIUS=rules?rules.RADIUS:2.8;
  const LOOKS=[
    {clothes:'#1B2026',pants:'#12151A',skin:'#E0B898',hair:'#1A120E',hairStyle:2,glasses:'#0A0A0A',tie:'#14181C'},
    {clothes:'#22262C',pants:'#101216',skin:'#C9956A',hair:'#24180F',hairStyle:3,glasses:'#0A0A0A',tie:'#1A140F'}
  ];
  const KIND={
    hello:'хочет поздороваться',meet:'хочет познакомиться',dm:'хочет написать',
    taxi:'предлагает поездку',bar:'хочет сделать заказ',table:'хочет сесть за ваш столик',
    wave:'хочет обратить на себя внимание'
  };
  const panel=document.createElement('section');
  panel.className='card';panel.id='guardPanel';panel.hidden=true;panel.setAttribute('aria-label','Личная охрана');
  panel.innerHTML='<header><strong>Личная охрана</strong><button type="button" class="btn" id="guardClose" aria-label="Закрыть охрану">×</button></header>'+
    '<p id="guardNote" role="status"></p>'+
    '<p id="guardLeft" hidden></p>'+
    '<div id="guardMode" hidden><span>Когда к вам обращаются</span><div class="row">'+
    '<button type="button" class="btn" id="guardAskMode" aria-pressed="true">Спрашивать</button>'+
    '<button type="button" class="btn" id="guardShutMode" aria-pressed="false">Никого не пускать</button></div></div>'+
    '<label id="guardMailRow">Почта для оплаты <input id="guardEmail" type="email" autocomplete="email" maxlength="80" placeholder="name@mail.ru"></label>'+
    '<button type="button" class="btn primary" id="guardPay">Оплатить 500 настоящих ₽ за 24 часа</button>';
  const ask=document.createElement('section');
  ask.id='guardAsk';ask.hidden=true;ask.setAttribute('role','dialog');ask.setAttribute('aria-label','Охрана спрашивает');
  ask.innerHTML='<p id="guardAskText"></p><div class="row"><button type="button" class="btn primary" id="guardIn">Впустить</button><button type="button" class="btn" id="guardNo">Отказаться</button></div>';
  document.body.append(panel,ask);
  const el=id=>document.getElementById(id);
  const mine={on:false,until:0,mode:'ask',offset:0};
  const passes=new Map(),queue=[];
  const self=[{ready:false},{ready:false}],peers=new Map();
  let anchor=null,sceneKey='',hintAt=0,busy=false,request=null,showing='',description='';
  const web=()=>window.cityPlatform?.id==='web'&&!window.zkTg?.on&&!window.Telegram?.WebApp?.initData;
  const catalog=()=>window.citySpend&&citySpend.GUARD?citySpend.GUARD:{price:500,firstPrice:100,per:'сутки'};
  // intro — доступны ли аккаунту пробные сутки охраны. Решает сервер; до ответа считаем, что доступны.
  let intro=true;
  const introNow=()=>intro&&!mine.on;
  const price=()=>introNow()&&catalog().firstPrice>0?catalog().firstPrice:catalog().price;
  const offerText=()=>window.citySpend&&citySpend.dayOffer?citySpend.dayOffer(catalog(),introNow()):(introNow()?'100 настоящих ₽ за первые сутки, продление 500 настоящих ₽':'500 настоящих ₽ / сутки');
  const real=n=>typeof fmtReal==='function'?fmtReal(n):n+' настоящих ₽';
  const time=()=>Date.now()+mine.offset;
  const msg={quote:'Цена изменилась. Проверьте новую сумму перед оплатой.',issuing:'Счёт уже создаётся. Дождитесь его открытия.',trial_pending:'Есть незавершённый счёт. Проверьте прежний платёж в Platega. Если деньги списались, не платите повторно. Помощь — support@lifegorod.com.',auth:'Для оплаты войдите в аккаунт через меню.',email:'Укажите почту для оплаты.',off:'Оплата сейчас недоступна.',rate:'Подождите немного и повторите.',request:'Откройте окно ещё раз.'};
  function leftText(ms){
    if(ms<=0)return 'время вышло';
    const min=Math.max(1,Math.ceil(ms/60000)),h=Math.floor(min/60),m=min%60;
    return h?`ещё ${h} ч ${m} мин`:`ещё ${min} мин`;
  }
  function paintButtons(){
    const label=mine.on?'Личная охрана · '+leftText(mine.until-time()):'Личная охрана · '+(introNow()?real(price())+' за первые сутки':real(price())+'/сутки');
    for(const id of ['guardBtn','shopGuard']){const b=el(id);if(b)b.textContent=label;}
  }
  function paintMode(){
    const askMode=mine.mode!=='shut';
    el('guardAskMode').setAttribute('aria-pressed',String(askMode));
    el('guardShutMode').setAttribute('aria-pressed',String(!askMode));
    el('guardMode').hidden=!mine.on;
  }
  function paint(){
    paintButtons();paintMode();
    const pay=el('guardPay'),logged=typeof acct!=='undefined'&&!!acct;
    el('guardMailRow').hidden=!web()||!logged;
    pay.hidden=!web();
    if(!logged)pay.textContent='Войти для покупки';
    else pay.textContent=mine.on?'Продлить ещё на 24 часа · '+real(price()):'Оплатить '+real(price())+(introNow()?' за первые сутки':' за 24 часа');
    const left=el('guardLeft');
    if(mine.on){left.hidden=false;left.textContent='Охрана с вами '+leftText(mine.until-time())+'. Двое идут рядом, пока вы пешком.';}
    else{left.hidden=true;}
    // Обновление таймера и состояния с сервера не должно стирать ошибку оплаты.
    const note=el('guardNote');
    if(!panel.hidden&&!busy&&(!note.textContent||note.textContent===description)){
      description=mine.on
        ?'Пока охрана на смене, чужие не подходят вплотную. Обратиться к вам можно, если вы впустите. Сами вы говорите и подходите как обычно.'
        :'Двое в тёмных костюмах сутки ходят рядом. Чужие не подходят ближе трёх метров. Диалог — только если вы впустите. Цена: '+offerText()+'.';
      if(note.textContent!==description)note.textContent=description;
    }
  }
  function applyMine(d){
    if(!d||typeof d!=='object'||!Number.isFinite(d.now))return;
    if(d.now<mine.stamp)return;
    mine.stamp=d.now;mine.offset=d.now-Date.now();
    const wasOn=mine.on;mine.on=!!d.on;mine.until=+d.until||0;mine.mode=d.mode==='shut'?'shut':'ask';if(mine.on&&!wasOn&&typeof showVibe==='function')showVibe('bodyguards');
    if(typeof d.intro==='boolean')intro=d.intro;
    if(!mine.on){self[0].ready=self[1].ready=false;}
    showAsk();
    paint();
  }
  function send(data){
    if(typeof Net!=='undefined'&&Net.mode==='ws'&&typeof wsSock!=='undefined'&&wsSock&&wsSock.readyState===1){
      wsSock.send(JSON.stringify(Object.assign({t:'guard'},data)));return true;
    }
    if(typeof Net!=='undefined'&&Net.mode==='http'&&outbox.length<8){outbox.push(data);return true;}
    if(typeof setHint==='function')setHint('Связь с городом прервалась. Попробуйте ещё раз.');
    return false;
  }
  const outbox=[];
  function take(){return outbox.splice(0);}
  function showAsk(){
    const now=time();
    if(!mine.on||mine.mode==='shut'||mine.until<=now)queue.length=0;
    while(queue.length&&queue[0].exp<=now)queue.shift();
    const q=queue[0];
    const id=q?q.id:'';
    if(showing===id)return;
    showing=id;ask.hidden=!q;
    if(!q)return;
    el('guardAskText').textContent=(q.name||'Игрок')+' '+(KIND[q.kind]||'хочет обратиться')+'. Впустить или отказать?';
  }
  function receive(d){
    if(!d||typeof d!=='object')return;
    if(d.k==='mine'){applyMine(d);return;}
    if(d.k==='ask'&&d.id){
      if(!queue.some(q=>q.id===d.id))queue.push({...d,exp:Number.isFinite(d.exp)?d.exp:time()+90000});
      showAsk();return;
    }
    if(d.k==='pass'&&d.peer){passes.set(d.peer,+d.until||time()+600000);return;}
    if(d.k==='note'&&d.text&&typeof setHint==='function')setHint(d.text);
    if(d.k==='held'&&typeof setHint==='function')setHint('Личная охрана не пускает');
  }
  function answer(choice){
    const q=queue[0];showAsk();
    // Если срок истёк во время нажатия, не отвечаем заодно на следующий запрос.
    if(q&&q===queue[0]&&send({k:'answer',id:q.id,choice})){queue.shift();showAsk();}
  }
  function open(){
    const shop=el('shopModal'),menu=el('menuModal');
    if(shop&&!shop.hidden)el('shopClose')?.click();
    if(menu&&!menu.hidden)el('menuClose')?.click();
    el('guardNote').textContent='';
    panel.hidden=false;request=crypto.randomUUID();paint();
    if(typeof acct!=='undefined'&&acct&&typeof acctCall==='function'){
      acctCall('guards',{action:'mine',token:acct.token}).then(j=>{if(j&&j.ok!==0&&j.now)applyMine(j);}).catch(()=>{});
    }
  }
  function close(){if(busy)return;panel.hidden=true;}
  async function checkout(){
    const mail=el('guardEmail');
    if(busy||!web())return;
    if(typeof acct==='undefined'||!acct){
      if(typeof openAccount==='function'&&Net.acct){close();openAccount('hud');}
      else el('guardNote').textContent=msg.auth;
      return;
    }
    if(typeof Net==='undefined'||!Net.pay){el('guardNote').textContent=msg.off;return;}
    if(!mail.reportValidity()||!mail.value.trim()){el('guardNote').textContent=msg.email;return;}
    const expectedRub=price(),buyer=acct.token;
    busy=true;el('guardPay').disabled=true;el('guardNote').textContent='Открываем оплату…';
    try{
      const j=await acctCall('guards',{action:'buy',token:buyer,email:mail.value.trim(),request,expectedRub});
      if(buyer!==acct?.token)throw Error('account');
      if(j.id){try{sessionStorage.setItem('zk.guard.order',j.id);}catch{}}
      if(typeof j.intro==='boolean')intro=j.intro;
      if(j.err==='quote'||j.status==='canceled'){request=crypto.randomUUID();paint();}
      if(j.on||j.status==='paid'){applyMine({on:true,until:j.until,mode:j.mode||mine.mode,now:Date.now()});el('guardNote').textContent='Охрана уже с вами.';busy=false;el('guardPay').disabled=false;paint();return;}
      if(j.url&&j.status==='pending'&&j.paid===expectedRub&&/^https:\/\//i.test(j.url)){location.assign(j.url);return;}
      el('guardNote').textContent=j.status==='canceled'?'Оплата отменена. Можно открыть новый счёт.':j.status==='underpaid'?msg.trial_pending:msg[j.err]||'Не удалось открыть оплату. Попробуйте ещё раз.';
    }catch{el('guardNote').textContent='Нет связи с оплатой. Попробуйте ещё раз.';}
    busy=false;el('guardPay').disabled=false;
  }
  async function setMode(mode){
    if(!mine.on||mine.mode===mode)return;
    mine.mode=mode;paintMode();showAsk();
    if(!send({k:'mode',mode})&&typeof acct!=='undefined'&&acct){
      try{const j=await acctCall('guards',{action:'mode',token:acct.token,mode});if(j&&j.now)applyMine(j);}catch{}
    }
  }
  async function receipt(){
    const params=new URLSearchParams(location.search);if(!params.has('guard'))return;
    let id=params.get('order');if(!/^guard-[a-f0-9]{32}$/.test(id))try{id=sessionStorage.getItem('zk.guard.order');}catch{return;}
    if(!id||typeof acct==='undefined'||!acct)return;
    try{
      const j=await acctCall('guards',{action:'status',token:acct.token,id});
      if(j&&j.now==null&&j.status)j.now=Date.now();
      if(j&&j.status==='underpaid'&&typeof setHint==='function')setHint(msg.trial_pending);
      else if(j&&j.status==='paid'){applyMine({on:true,until:j.until,mode:j.mode||'ask',now:j.now||Date.now()});if(typeof setHint==='function')setHint('Личная охрана с вами '+leftText((j.until||0)-(j.now||Date.now()))+'.');}
      else if(j&&j.status==='pending'&&typeof setHint==='function')setHint('Ждём подтверждения оплаты. Охрана выйдет, как только платёж подтвердится.');
      else if(j&&j.status==='canceled'&&typeof setHint==='function')setHint('Оплата отменена.');
    }catch{}
  }
  function ridingSelf(){return !!(player.vehicle||player.bus);}
  function pose(){
    if(scene==='interior')return {x:player.ix,y:player.iy,hx:player.ihx||0,hy:player.ihy||1,inside:true};
    return {x:player.x,y:player.y,hx:player.hx||0,hy:player.hy||1,inside:false};
  }
  function bubbles(){
    const list=[];
    if(typeof peerRender==='undefined'||mine.on)return list;
    const inside=scene==='interior';
    for(const pr of peerRender.values()){
      if(pr.gd!==1||(passes.get(pr.key)||0)>time())continue;
      if(inside){
        if(typeof sharedPeerHere==='function'&&!sharedPeerHere(pr))continue;
        if(pr.veh)continue;
        list.push({x:pr.ix||0,y:pr.iy||0});
      }else if(!pr.room&&!pr.veh&&!(pr.b&&!pr.room))list.push({x:pr.x,y:pr.y});
    }
    return list;
  }
  function restrain(){
    if(typeof player==='undefined'||!rules)return;
    const key=(typeof scene==='undefined'?'':scene)+':'+(typeof interior!=='undefined'&&interior&&interior.key||'');
    const to=pose();
    if(!anchor||key!==sceneKey){anchor=to;sceneKey=key;return;}
    const from={x:anchor.x,y:anchor.y};
    const crowd=bubbles();
    if(!ridingSelf()&&crowd.length){
      const exit=to.inside&&to.y>=6.5;
      const blocked=!to.inside&&typeof inBuilding==='function'?(x,y)=>!!inBuilding(x,y):null;
      const held=rules.holdAll(from,to,crowd,{exit,blocked,radius:RADIUS});
      if(held.held){
        if(to.inside){player.ix=held.x;player.iy=held.y;}
        else{player.x=held.x;player.y=held.y;}
        if(typeof setHint==='function'&&performance.now()-hintAt>3500){hintAt=performance.now();setHint('Личная охрана не пускает');}
      }
    }
    anchor=pose();
  }
  function clearSpot(spot,ox,oy){
    if(typeof inBuilding!=='function')return spot;
    let x=spot.x,y=spot.y;
    for(let i=0;i<8&&inBuilding(x,y);i++){x=x+(ox-x)*0.35;y=y+(oy-y)*0.35;}
    return inBuilding(x,y)?{x:ox,y:oy}: {x,y};
  }
  function follow(bodies,x,y,hx,hy,dt,indoor){
    if(!rules)return;
    const targets=rules.slots(x,y,hx,hy);
    for(let i=0;i<2;i++){
      const far=!bodies[i].ready||Math.hypot((bodies[i].x||0)-targets[i].x,(bodies[i].y||0)-targets[i].y)>14;
      if(far){bodies[i]=Object.assign({phase:0,ready:true,moving:false,hx,hy},targets[i]);continue;}
      let next=rules.stepFollow(bodies[i],targets[i],dt);
      if(!indoor){const free=clearSpot(next,x,y);next=Object.assign(next,free);}
      bodies[i]=Object.assign(bodies[i],next,{ready:true});
    }
    const dx=bodies[0].x-bodies[1].x,dy=bodies[0].y-bodies[1].y,d=Math.hypot(dx,dy);
    if(d>0.001&&d<0.62){const push=(0.62-d)/2;bodies[0].x+=dx/d*push;bodies[1].x-=dx/d*push;bodies[0].y+=dy/d*push;bodies[1].y-=dy/d*push;}
  }
  function tick(dt){
    if(typeof player==='undefined')return;
    const showSelf=mine.on&&!ridingSelf();
    if(showSelf){const p=pose();follow(self,p.x,p.y,p.hx,p.hy,dt,p.inside);}else self[0].ready=self[1].ready=false;
    if(typeof peerRender==='undefined')return;
    const seen=new Set();
    for(const pr of peerRender.values()){
      const city=!pr.room&&!pr.veh&&!(pr.b&&!pr.room),inside=pr.room&&!pr.veh;
      if(pr.gd!==1||(!city&&!inside)){peers.delete(pr.key);continue;}
      seen.add(pr.key);
      let bodies=peers.get(pr.key);
      if(!bodies){bodies=[{ready:false},{ready:false}];peers.set(pr.key,bodies);}
      if(inside)follow(bodies,pr.ix||0,pr.iy||0,pr.ihx||pr.hx||0,pr.ihy||pr.hy||1,dt,true);
      else follow(bodies,pr.x,pr.y,pr.hx||0,pr.hy||1,dt,false);
    }
    for(const key of peers.keys())if(!seen.has(key))peers.delete(key);
  }
  function drawBody(g,i,scale){
    if(!g||!g.ready||typeof drawPerson!=='function')return;
    drawPerson(g.x,g.y,g.hx||0,g.hy||1,LOOKS[i],g.phase||0,{moving:!!g.moving,scale,shade:true,time:typeof cityAnimT==='number'?cityAnimT:0});
  }
  function label(a,b,scale){
    if(!a||!b||typeof cam==='undefined'||cam.z<3)return;
    const mx=(a.x+b.x)/2,my=Math.min(a.y,b.y)-0.9*scale;
    ctx.save();ctx.font=`600 ${11/(cam.z||5)}px "IBM Plex Sans",system-ui`;ctx.textAlign='center';ctx.textBaseline='bottom';
    ctx.lineWidth=3/(cam.z||5);ctx.strokeStyle='#16191c';ctx.strokeText('охрана',mx,my);ctx.fillStyle='#f6f1e6';ctx.fillText('охрана',mx,my);ctx.restore();
  }
  function drawCity(){
    if(typeof scene==='undefined'||scene!=='city'||typeof ctx==='undefined')return;
    if(mine.on&&!ridingSelf()&&!player.inside){drawBody(self[0],0,1.65);drawBody(self[1],1,1.65);label(self[0],self[1],1);}
    if(typeof peerRender==='undefined')return;
    for(const pr of peerRender.values()){
      if(pr.gd!==1||pr.room||pr.veh||pr.b)continue;
      const bodies=peers.get(pr.key);if(!bodies)continue;
      drawBody(bodies[0],0,1.65);drawBody(bodies[1],1,1.65);label(bodies[0],bodies[1],1);
    }
  }
  function drawInterior(){
    if(typeof scene==='undefined'||scene!=='interior'||typeof ctx==='undefined')return;
    if(mine.on&&!ridingSelf()){drawBody(self[0],0,0.52);drawBody(self[1],1,0.52);}
    if(typeof peerRender==='undefined')return;
    for(const pr of peerRender.values()){
      if(pr.gd!==1||typeof sharedPeerHere==='function'&&!sharedPeerHere(pr))continue;
      const bodies=peers.get(pr.key);if(!bodies)continue;
      drawBody(bodies[0],0,0.52);drawBody(bodies[1],1,0.52);
    }
  }
  el('guardClose').addEventListener('click',close);
  el('guardPay').addEventListener('click',checkout);
  el('guardAskMode').addEventListener('click',()=>setMode('ask'));
  el('guardShutMode').addEventListener('click',()=>setMode('shut'));
  el('guardIn').addEventListener('click',()=>answer('in'));
  el('guardNo').addEventListener('click',()=>answer('no'));
  el('guardBtn')?.addEventListener('click',open);
  el('shopGuard')?.addEventListener('click',open);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close();});
  setInterval(()=>{if(queue.length)showAsk();if(mine.on)paint();},1000);
  window.cityGuards={applyMine,receive,take,restrain,tick,drawCity,drawInterior,open};
  if(/^https?:$/.test(location.protocol)){
    setTimeout(receipt,3000);
    window.addEventListener('pageshow',e=>{
      if(!e.persisted||!busy)return;
      busy=false;el('guardPay').disabled=false;
      el('guardNote').textContent='Если деньги списались, не платите повторно. Дождитесь подтверждения.';
      paint();
    });
  }
  paint();
})();
