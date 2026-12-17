// Public monuments are decorative. The authoritative position and 24-hour lease come from the server.
(()=>{
  const panel=document.createElement('section');
  panel.className='card';panel.id='statuePanel';panel.hidden=true;panel.setAttribute('aria-label','Статуя на карте');
  panel.innerHTML='<header><strong id="statueTitle">Моя статуя</strong><button type="button" class="btn" aria-label="Закрыть статую" id="statueClose">×</button></header>'+
    '<p id="statueNote" role="status"></p><div id="statueSetup"><label>Поза <select id="statuePose"><option value="classic">Классический бюст</option><option value="wave">Привет городу</option></select></label>'+
    '<label id="statueMailRow" hidden>Почта для оплаты <input id="statueEmail" type="email" autocomplete="email" maxlength="80" placeholder="name@mail.ru"></label></div>'+
    '<button type="button" id="statuePay" class="btn primary" hidden>Оплатить 500 настоящих ₽ за 24 часа</button>';
  document.body.append(panel);
  const el=id=>panel.querySelector('#'+id),note=el('statueNote'),buy=el('statuePay'),mail=el('statueEmail'),pose=el('statuePose');
  let items=[],stamp=0,offset=0,selecting=false,point=null,ready=false,busy=false,version=0,request=null;
  const web=()=>window.cityPlatform?.id==='web'&&!window.zkTg?.on&&!window.Telegram?.WebApp?.initData;
  const dayPrice=()=>window.citySpend?citySpend.STATUE.price:500;
  const real=n=>typeof fmtReal==='function'?fmtReal(n):n+' настоящих ₽';
  const time=()=>Date.now()+offset;
  const fmt=t=>new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(t);
  const msg={road:'Здесь проезжая часть. Нажмите чуть дальше от края дороги.',bounds:'Выберите место внутри карты Казани.',
    auth:'Для покупки войдите в аккаунт через меню.',email:'Укажите почту для оплаты.',off:'Оплата сейчас недоступна.',rate:'Подождите немного и повторите.'};
  function sync(s){
    if(!Array.isArray(s?.items)||!Number.isFinite(s.now)||s.now<stamp)return;
    stamp=s.now;offset=s.now-Date.now();items=s.items;
  }
  async function refresh(){try{const r=await fetch('api.php?a=statues',{cache:'no-store'});if(r.ok)sync(await r.json());}catch{}}
  function close(){if(busy)return;version++;selecting=false;point=null;ready=false;panel.hidden=true;}
  function show(title,text){el('statueTitle').textContent=title;note.textContent=text;panel.hidden=false;}
  function update(){
    el('statueSetup').hidden=!selecting;el('statueMailRow').hidden=!ready;buy.hidden=!ready;
    buy.disabled=busy||!mail.value.trim()||!mail.validity.valid;pose.disabled=busy;mail.disabled=busy;el('statueClose').disabled=busy;
  }
  function open(){
    $('#menuModal').hidden=true;player.busy=false;close();el('statueSetup').hidden=true;buy.hidden=true;
    if(scene!=='city'||player.bus||player.state==='hurt'){show('Моя статуя','Выберите место, когда выйдете на улицу.');return;}
    if(!web()){show('Городские статуи','Нажмите на статую на карте, чтобы увидеть имя персонажа и узнать, когда она исчезнет.');return;}
    selecting=true;cam.free=true;pose.value='classic';
    buy.textContent='Оплатить '+real(dayPrice())+' за 24 часа';
    show('Где поставить статую?','Нажмите на карту, чтобы примерить статую. Цена за 24 часа — '+real(dayPrice())+'.');
    mail.value='';update();
  }
  async function preview(x,y){
    const seq=++version;point={x:Math.round(x*2)/2,y:Math.round(y*2)/2};ready=false;request=null;point.checking=true;update();
    note.textContent='Проверяем выбранное место…';
    try{
      const j=await acctCall('statues',{action:'preview',token:acct?.token,...point});
      if(seq!==version)return;
      point.checking=false;point.blocked=!!j.err;
      if(j.err){note.textContent=msg[j.err]||'Место проверить не удалось. Выберите его ещё раз.';return;}
      if(!acct){note.textContent='Место подходит. Чтобы поставить статую, войдите в аккаунт через меню.';return;}
      if(!Net.pay){note.textContent='Место подходит. Приём платежей сейчас выключен.';return;}
      ready=true;request=crypto.randomUUID();note.textContent='Место подходит. Статуя появится после оплаты и простоит 24 часа. Можно выбрать другую точку.';
    }catch{if(seq===version)note.textContent='Нет связи. Нажмите на место ещё раз.';}
    if(seq===version)update();
  }
  function remember(id){try{sessionStorage.setItem('zk.statue.order',id);}catch{}}
  async function checkout(){
    if(!ready||busy||!acct||!web()||!mail.reportValidity())return;
    busy=true;update();note.textContent='Открываем оплату…';
    try{
      const j=await acctCall('statues',{action:'buy',token:acct.token,...point,pose:pose.value,email:mail.value.trim(),request});
      if(j.id)remember(j.id);
      if(j.status==='paid'){busy=false;close();setHint('Статуя уже стоит в городе');await refresh();return;}
      if(j.url&&j.status==='pending'){location.assign(j.url);return;}
      note.textContent=msg[j.err]||'Не удалось открыть оплату. Попробуйте ещё раз.';
    }catch{note.textContent='Нет связи с оплатой. Попробуйте ещё раз.';}
    finally{busy=false;update();}
  }
  async function receipt(){
    if(!new URLSearchParams(location.search).has('statue'))return;
    let id;try{id=sessionStorage.getItem('zk.statue.order');}catch{}
    if(!id||!acct)return;
    try{
      const j=await acctCall('statues',{action:'status',token:acct.token,id});await refresh();
      if(j.status==='paid')setHint('Ваша статуя установлена до '+fmt(j.until)+' МСК');
      else if(j.status==='pending')setHint('Ждём подтверждения оплаты. Статуя появится автоматически.');
      else if(j.status==='canceled')setHint('Оплата отменена.');
    }catch{}
  }
  function tap(x,y){
    if(selecting){if(!busy)preview(x,y);return true;}
    const r=Math.max(1.6,12/cam.z),hit=items.find(i=>i.until>time()&&Math.hypot(i.x-x,i.y-y-Math.min(2.4,10/cam.z))<r);
    if(!hit)return false;
    el('statueSetup').hidden=true;buy.hidden=true;show('Статуя · '+hit.name,'На карте до '+fmt(hit.until)+' МСК');return true;
  }
  function bronze(x,y,scale,s,preview){
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    const poly=(fill,p)=>{ctx.beginPath();ctx.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);ctx.closePath();ctx.fillStyle=fill;ctx.fill();};
    ctx.fillStyle='rgba(20,25,24,.24)';ctx.beginPath();ctx.ellipse(2,1,11,3,0,0,Math.PI*2);ctx.fill();
    poly('#464845',[-8,-5,7,-5,9,0,-8,0]);poly('#8d8776',[-9,-5,-5,-8,8,-8,6,-5]);poly('#66645b',[6,-5,8,-8,9,-2,9,0,6,0]);
    const metal=ctx.createLinearGradient(-7,0,6,0);metal.addColorStop(0,'#705843');metal.addColorStop(.4,'#d7af72');metal.addColorStop(.72,'#af8654');metal.addColorStop(1,'#65563f');
    poly(metal,[-6,-8,-6,-15,-3,-17,0,-18,4,-17,6,-14,5,-8]);
    ctx.fillStyle=metal;ctx.beginPath();ctx.ellipse(0,-21,4,5,-.1,0,Math.PI*2);ctx.fill();
    poly('#6a533b',[-4,-22,-4,-25,-1,-27,3,-26,4,-24,0,-25]);
    if(s.pose==='wave'){ctx.strokeStyle='#b59463';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(4,-15);ctx.lineTo(8,-18);ctx.lineTo(9,-23);ctx.stroke();ctx.fillStyle='#d5b17a';ctx.beginPath();ctx.ellipse(9,-24,1.8,2.4,.15,0,Math.PI*2);ctx.fill();}
    poly(s.color||'#26765f',[-5,-16,-3,-17,4,-10,3,-8]);ctx.fillStyle='#d6bb84';ctx.fillRect(-4,-4,7,2);
    if(preview){ctx.strokeStyle=s.checking?'#e7d2a0':s.blocked?'#ff756a':'#64e4af';ctx.lineWidth=1.4;ctx.beginPath();ctx.ellipse(0,0,11,4,0,0,Math.PI*2);ctx.stroke();}
    ctx.restore();
  }
  function draw(toS,z){
    const t=time();
    function one(s,preview){
      const [x,y]=toS(s.x,s.y);if(x< -70||x>W+70||y<0||y>H+55)return;
      if(z<.75&&!preview){ctx.save();ctx.fillStyle='#8c5a27';ctx.strokeStyle='#fff0c8';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,4.5,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();return;}
      const scale=Math.min(1.6,Math.max(.7,z*.18));bronze(x,y,scale,s,preview);
      if(z>=2||preview){ctx.save();ctx.font='600 11px system-ui';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.lineWidth=3;ctx.strokeStyle='#322d26';ctx.strokeText(s.name,x,y-28*scale);ctx.fillStyle='#fff2d6';ctx.fillText(s.name,x,y-28*scale);ctx.restore();}
    }
    for(const s of items)if(s.until>t)one(s,false);
    if(selecting&&point)one({...point,name:player.name,color:player.clothes,pose:pose.value},true);
  }
  $('#statueBtn').addEventListener('click',open);el('statueClose').addEventListener('click',close);
  mail.addEventListener('input',update);buy.addEventListener('click',checkout);
  pose.addEventListener('change',()=>{if(ready)request=crypto.randomUUID();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close();});
  window.cityStatues={draw,tap,sync};
  if(/^https?:$/.test(location.protocol)){
    refresh();setInterval(()=>{if(!document.hidden&&Net.mode!=='ws')refresh();},20000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});setTimeout(receipt,3000);
  }
})();
