// Public monuments are decorative. The authoritative position and 24-hour lease come from the server.
// Showcase statues are local examples: they are not orders and never open a payment by themselves.
(()=>{
  const panel=document.createElement('section');
  panel.className='card';panel.id='statuePanel';panel.hidden=true;panel.setAttribute('aria-label','Статуя на карте');
  panel.innerHTML='<header><strong id="statueTitle">Моя статуя</strong><button type="button" class="btn" aria-label="Закрыть статую" id="statueClose">×</button></header>'+
    '<p id="statueNote" role="status"></p><div id="statueSetup"><label>Поза <select id="statuePose"><option value="classic">Классический бюст</option><option value="wave">Привет городу</option></select></label>'+
    '<label id="statueMailRow" hidden>Почта для оплаты <input id="statueEmail" type="email" autocomplete="email" maxlength="80" placeholder="name@mail.ru"></label></div>'+
'<div id="statueShowcase" hidden><img id="statueFace" alt="" width="112" height="112"><p id="statuePlace"></p><p id="statuePitch"></p>'+
    '<button type="button" id="statueOwn" class="btn primary">Поставить свою статую</button></div>'+
    '<p id="statuePrice" class="statuePrice"></p>'+
    '<button type="button" id="statuePay" class="btn primary" hidden>Оплатить за 24 часа</button>'+
    '<button type="button" class="city-trailer" data-film="03" aria-haspopup="dialog" aria-controls="cityTrailerModal" hidden>А шапка где? <small>Трейлер · 10 с</small></button>';
  document.body.append(panel);
  const el=id=>panel.querySelector('#'+id),note=el('statueNote'),buy=el('statuePay'),mail=el('statueEmail'),pose=el('statuePose');
  const demo=window.statueShowcase,faces=new Map();
  let items=[],stamp=0,offset=0,selecting=false,point=null,ready=false,busy=false,version=0,request=null;
  const web=()=>window.cityPlatform?.id==='web'&&!window.zkTg?.on&&!window.Telegram?.WebApp?.initData;
  const catalog=()=>window.citySpend&&citySpend.STATUE?citySpend.STATUE:{price:500,firstPrice:100,per:'сутки'};
  // intro — доступны ли аккаунту пробные сутки. Решает сервер; до ответа считаем, что доступны.
  let intro=true,offerSeq=0;
  const dayPrice=()=>intro&&catalog().firstPrice>0?catalog().firstPrice:catalog().price;
  const offerText=()=>window.citySpend&&citySpend.dayOffer?citySpend.dayOffer(catalog(),intro):(intro?'100 настоящих ₽ за первые сутки, продление 500 настоящих ₽':'500 настоящих ₽ / сутки');
  function setIntro(v){
    intro=v!==false;if(demo&&demo.setIntro)demo.setIntro(intro);
    const line=el('statuePrice');if(line){line.textContent='Цена: '+offerText()+'.';line.hidden=!selecting&&el('statueShowcase').hidden;}
    if(selecting)update();
    if(!el('statueShowcase').hidden)el('statueOwn').textContent=ownLabel();
  }
  const payLabel=()=>'Оплатить '+real(dayPrice())+' за 24 часа'+(intro?' (первые сутки)':'');
  const ownLabel=()=>'Поставить свою статую · '+real(dayPrice())+(intro?' за первые сутки':' в сутки');
  async function loadOffer(){
    if(!/^https?:$/.test(location.protocol))return;
    const seq=++offerSeq;
    try{
      const j=await acctCall('statues',{action:'offer',token:typeof acct!=='undefined'&&acct?acct.token:undefined});
      if(seq===offerSeq&&j&&typeof j.intro==='boolean')setIntro(j.intro);
    }catch{}
  }
  const real=n=>typeof fmtReal==='function'?fmtReal(n):n+' настоящих ₽';
  const time=()=>Date.now()+offset;
  const fmt=t=>new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(t);
  const msg={quote:'Цена изменилась. Проверьте новую сумму перед оплатой.',issuing:'Счёт уже создаётся. Дождитесь его открытия.',trial_pending:'Есть незавершённый счёт. Проверьте прежний платёж в Platega. Если деньги списались, не платите повторно. Помощь — support@lifegorod.com.',road:'Здесь проезжая часть. Нажмите чуть дальше от края дороги.',bounds:'Выберите место внутри карты Казани.',
    auth:'Для покупки войдите в аккаунт через меню.',email:'Укажите почту для оплаты.',off:'Оплата сейчас недоступна.',rate:'Подождите немного и повторите.'};
  function sync(s){
    if(!Array.isArray(s?.items)||!Number.isFinite(s.now)||s.now<stamp)return;
    stamp=s.now;offset=s.now-Date.now();items=s.items;
  }
  async function refresh(){try{const r=await fetch('api.php?a=statues',{cache:'no-store'});if(r.ok)sync(await r.json());}catch{}}
  function hideShowcase(){el('statueShowcase').hidden=true;note.hidden=false;}
  function close(){if(busy)return;version++;selecting=false;point=null;ready=false;hideShowcase();panel.hidden=true;}
  function show(title,text){hideShowcase();el('statueTitle').textContent=title;note.textContent=text;const line=el('statuePrice');if(line)line.hidden=!selecting;panel.hidden=false;}
  function update(){
    const logged=typeof acct!=='undefined'&&!!acct;
    const canPay=typeof Net!=='undefined'&&!!Net.pay;
    el('statueSetup').hidden=!selecting;
    el('statueMailRow').hidden=!selecting||!logged||!canPay;
    buy.hidden=!selecting;
    if(selecting){
      buy.textContent=!logged?'Войти для покупки':payLabel();
      buy.disabled=busy||(logged&&(!ready||!canPay));
    }
    const line=el('statuePrice');if(line)line.hidden=!selecting&&el('statueShowcase').hidden;
    pose.disabled=busy;mail.disabled=busy;el('statueClose').disabled=busy;
  }
  const NEAR_OFFSETS=[[0,0],[4,0],[-4,0],[0,4],[0,-4],[6,6],[-6,-6]];
  async function autoPreview(px,py){
    const seq=++version;
    ready=false;request=null;
    point={x:Math.round(px*2)/2,y:Math.round(py*2)/2,checking:true};
    note.textContent='Проверяем место рядом с вами… Вы также можете нажать на любую точку карты.';
    update();
    try{
      let last=null;
      for(const [dx,dy] of NEAR_OFFSETS){
        if(seq!==version)return;
        const cand={x:Math.round((px+dx)*2)/2,y:Math.round((py+dy)*2)/2,checking:true};
        point=cand;
        const j=await acctCall('statues',{action:'preview',token:typeof acct!=='undefined'&&acct?acct.token:undefined,x:cand.x,y:cand.y});
        if(seq!==version)return;
        last=j;
        if(typeof j.intro==='boolean')setIntro(j.intro);
        if(!j.err){
          point.checking=false;point.blocked=false;
          if(typeof acct==='undefined'||!acct){note.textContent='Место рядом с вами подходит. Войдите в аккаунт для оплаты или выберите другую точку на карте.';update();return;}
          if(typeof Net==='undefined'||!Net.pay){note.textContent='Место рядом с вами подходит. Приём платежей сейчас выключен.';update();return;}
          ready=true;request=crypto.randomUUID();
          note.textContent='Место рядом с вами подходит. Можно сразу оплатить или нажать на карту, чтобы переставить.';
          update();return;
        }
        if(j.err!=='road')break;
      }
      if(seq!==version)return;
      point.checking=false;point.blocked=true;
      note.textContent=(last&&last.err==='road')?'Рядом проезжая часть. Нажмите на свободное место на карте, чтобы оплатить.':'Выберите свободное место на карте, чтобы оплатить.';
    }catch{
      if(seq!==version)return;
      point.checking=false;point.blocked=false;
      note.textContent='Нажмите на карту, чтобы выбрать место для статуи.';
    }
    if(seq===version)update();
  }
  function open(){
    $('#menuModal').hidden=true;player.busy=false;close();el('statueSetup').hidden=true;buy.hidden=true;
    if(scene!=='city'||player.bus||player.state==='hurt'){show('Моя статуя','Выберите место, когда выйдете на улицу.');return;}
    if(!web()){show('Городские статуи','Нажмите на статую на карте, чтобы увидеть имя персонажа и узнать, когда она исчезнет.');return;}
    selecting=true;cam.free=true;pose.value='classic';
    show('Где поставить статую?','Нажмите на карту, чтобы примерить статую. Статуя стоит 24 часа.');if(typeof showVibe==='function')showVibe('statue');
    mail.value='';update();setIntro(intro);loadOffer();
    if(typeof player!=='undefined'&&Number.isFinite(player.x)&&Number.isFinite(player.y)&&typeof acctCall==='function'){
      autoPreview(player.x,player.y);
    }
  }
  function openShowcase(s){
    version++;selecting=false;point=null;ready=false;el('statueSetup').hidden=true;buy.hidden=true;
    const img=el('statueFace');img.src=s.img;img.alt=s.name;
    el('statuePlace').textContent='Пример · '+s.where;
    el('statuePitch').textContent=demo.offerText?demo.offerText(intro):demo.OFFER;
    el('statueOwn').textContent=ownLabel();loadOffer();
    el('statueTitle').textContent=s.name;
    note.hidden=true;el('statueShowcase').hidden=false;
    const line=el('statuePrice');if(line)line.hidden=false;
    panel.hidden=false;
    if(typeof hideLook==='function')hideLook();
    if(typeof showVibe==='function')showVibe('statue');
  }
  async function preview(x,y){
    const seq=++version;point={x:Math.round(x*2)/2,y:Math.round(y*2)/2};ready=false;request=null;point.checking=true;update();
    note.textContent='Проверяем выбранное место…';
    try{
      const j=await acctCall('statues',{action:'preview',token:typeof acct!=='undefined'&&acct?acct.token:undefined,...point});
      if(seq!==version)return;
      point.checking=false;point.blocked=!!j.err;
      if(typeof j.intro==='boolean')setIntro(j.intro);
      if(j.err){note.textContent=msg[j.err]||'Место проверить не удалось. Выберите его ещё раз.';update();return;}
      if(typeof acct==='undefined'||!acct){note.textContent='Место подходит. Войдите в аккаунт для оплаты или выберите другую точку.';update();return;}
      if(typeof Net==='undefined'||!Net.pay){note.textContent='Место подходит. Приём платежей сейчас выключен.';update();return;}
      ready=true;request=crypto.randomUUID();note.textContent='Место подходит. Статуя появится после оплаты и простоит 24 часа. Можно выбрать другую точку.';
    }catch{if(seq===version){point.checking=false;note.textContent='Нет связи. Нажмите на место ещё раз.';}}
    if(seq===version)update();
  }
  function remember(id){try{sessionStorage.setItem('zk.statue.order',id);}catch{}}
  async function checkout(){
    if(busy||!web())return;
    if(typeof acct==='undefined'||!acct){
      if(typeof openAccount==='function'&&typeof Net!=='undefined'&&Net.acct){close();openAccount('hud');}
      else note.textContent=msg.auth;
      return;
    }
    if(typeof Net==='undefined'||!Net.pay){note.textContent=msg.off;return;}
    if(!ready||!point){note.textContent='Выберите свободное место на карте.';return;}
    if(!mail.value.trim()||!mail.reportValidity()){note.textContent=msg.email;mail.focus();return;}
    const expectedRub=dayPrice(),buyer=acct.token;
    busy=true;update();note.textContent='Открываем оплату…';
    try{
      const j=await acctCall('statues',{action:'buy',token:buyer,...point,pose:pose.value,email:mail.value.trim(),request,expectedRub});
      if(buyer!==acct?.token)throw Error('account');
      if(j.id)remember(j.id);
      if(j.err&&typeof j.intro==='boolean')setIntro(j.intro);
      if(j.err==='quote'||j.status==='canceled')request=crypto.randomUUID();
      if(j.status==='paid'){busy=false;close();setHint('Статуя уже стоит в городе');await refresh();return;}
      if(j.url&&j.status==='pending'&&j.paid===expectedRub&&/^https:\/\//i.test(j.url)){location.assign(j.url);return;}
      note.textContent=j.status==='canceled'?'Оплата отменена. Можно открыть новый счёт.':j.status==='underpaid'?msg.trial_pending:msg[j.err]||'Не удалось открыть оплату. Попробуйте ещё раз.';
    }catch{note.textContent='Нет связи с оплатой. Попробуйте ещё раз.';}
    finally{busy=false;update();}
  }
  async function receipt(){
    const params=new URLSearchParams(location.search);if(!params.has('statue'))return;
    let id=params.get('order');if(!/^statue-[a-f0-9]{32}$/.test(id))try{id=sessionStorage.getItem('zk.statue.order');}catch{return;}
    if(!id||!acct)return;
    try{
      const j=await acctCall('statues',{action:'status',token:acct.token,id});await refresh();
      if(typeof j.intro==='boolean')setIntro(j.intro);
      if(j.status==='underpaid'){setHint(msg.trial_pending);return;}
      if(j.status==='paid')setHint('Ваша статуя установлена до '+fmt(j.until)+' МСК');
      else if(j.status==='pending')setHint('Ждём подтверждения оплаты. Статуя появится автоматически.');
      else if(j.status==='canceled')setHint('Оплата отменена.');
    }catch{}
  }
  function choiceAt(x,y){
    if(!demo)return {action:'pass'};
    return demo.decide({selecting,items,now:time(),z:cam.z||5.5},x,y);
  }
  function tap(x,y){
    const choice=choiceAt(x,y);
    if(choice.action==='preview'){if(!busy)preview(x,y);return true;}
    const hit=choice.item;
    if(choice.action==='paid'){el('statueSetup').hidden=true;buy.hidden=true;show('Статуя · '+hit.name,'На карте до '+fmt(hit.until)+' МСК');return true;}
    if(choice.action==='showcase'){openShowcase(hit);return true;}
    return false;
  }
  function look(x,y){
    if(selecting||!demo)return '';
    const choice=demo.decide({selecting:false,items,now:time(),z:cam.z||5.5},x,y);
    return choice.action==='showcase'?demo.tip(choice.item):'';
  }
  function face(src){
    let im=faces.get(src);
    if(!im){im=new Image();im.decoding='async';im.src=src;faces.set(src,im);}
    return im;
  }
  function photoOf(s,preview){
    if(!demo)return null;
    const kind=demo.portraitKind(s,{name:player.name,color:player.clothes,photo:!!(player.avatarImg&&player.avatarImg.naturalWidth)},!!preview);
    if(kind==='demo')return face(s.img);
    if(kind==='own')return player.avatarImg;
    return null;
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
  function drawPremium(x,y,z,s,img,night,sec,preview){
    const g=demo.glow(night,sec),m=demo.metrics(z),sc=m.scale,R=m.medallion,top=y-46*sc;
    ctx.save();
    const pool=ctx.createRadialGradient(x,y,2,x,y,58*sc);
    pool.addColorStop(0,`rgba(255,176,64,${g.pool})`);pool.addColorStop(.55,`rgba(214,130,36,${g.pool*.45})`);pool.addColorStop(1,'rgba(214,130,36,0)');
    ctx.fillStyle=pool;ctx.beginPath();ctx.ellipse(x,y+1,52*sc,16*sc,0,0,Math.PI*2);ctx.fill();
    ctx.globalCompositeOperation='lighter';
    const bloom=ctx.createRadialGradient(x,top,R*.2,x,top,R*2.85);
    bloom.addColorStop(0,`rgba(255,220,150,${g.bloom})`);bloom.addColorStop(.38,`rgba(255,164,52,${g.bloom*.62})`);bloom.addColorStop(1,'rgba(255,120,20,0)');
    ctx.fillStyle=bloom;ctx.beginPath();ctx.arc(x,top,R*2.85,0,Math.PI*2);ctx.fill();
    const foot=ctx.createRadialGradient(x,y,1,x,y,34*sc);
    foot.addColorStop(0,`rgba(255,198,96,${g.bloom*.75})`);foot.addColorStop(1,'rgba(255,160,40,0)');
    ctx.fillStyle=foot;ctx.beginPath();ctx.ellipse(x,y,34*sc,11*sc,0,0,Math.PI*2);ctx.fill();
    ctx.globalCompositeOperation='source-over';
    ctx.fillStyle='rgba(28,20,12,.32)';ctx.beginPath();ctx.ellipse(x+2*sc,y+3,18*sc,6*sc,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#2c2824';ctx.beginPath();ctx.moveTo(x-18*sc,y);ctx.lineTo(x+18*sc,y);ctx.lineTo(x+15*sc,y-5*sc);ctx.lineTo(x-15*sc,y-5*sc);ctx.closePath();ctx.fill();
    ctx.fillStyle='#4a433b';ctx.beginPath();ctx.moveTo(x-13*sc,y-5*sc);ctx.lineTo(x+13*sc,y-5*sc);ctx.lineTo(x+11*sc,y-9*sc);ctx.lineTo(x-11*sc,y-9*sc);ctx.closePath();ctx.fill();
    const metal=ctx.createLinearGradient(x-8*sc,0,x+8*sc,0);
    metal.addColorStop(0,'#6d5134');metal.addColorStop(.4,'#f2d7a2');metal.addColorStop(.72,'#c49252');metal.addColorStop(1,'#5e4630');
    ctx.fillStyle=metal;ctx.beginPath();ctx.moveTo(x-4.4*sc,y-9*sc);ctx.lineTo(x+4.4*sc,y-9*sc);ctx.lineTo(x+3.3*sc,top+R*.92);ctx.lineTo(x-3.3*sc,top+R*.92);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e8c98a';ctx.fillRect(x-12*sc,y-11.2*sc,24*sc,2.6*sc);ctx.fillRect(x-7*sc,top+R*.86,14*sc,3*sc);
    ctx.shadowColor=`rgba(255,176,48,${.45+g.night*.45})`;ctx.shadowBlur=14+g.night*18;
    const ring=ctx.createLinearGradient(x-R,top-R,x+R,top+R);
    ring.addColorStop(0,'#fff3cf');ring.addColorStop(.32,'#e6b45e');ring.addColorStop(.68,'#a56d30');ring.addColorStop(1,'#f6d898');
    ctx.beginPath();ctx.arc(x,top,R+3.4*Math.min(sc,1.2),0,Math.PI*2);ctx.fillStyle=ring;ctx.fill();
    ctx.shadowBlur=0;ctx.lineWidth=1.25;ctx.strokeStyle=`rgba(255,244,214,${.7+g.night*.25})`;ctx.stroke();
    ctx.save();ctx.beginPath();ctx.arc(x,top,R,0,Math.PI*2);ctx.clip();
    if(img&&img.complete&&img.naturalWidth)ctx.drawImage(img,x-R,top-R,R*2,R*2);
    else{ctx.fillStyle='#8a6242';ctx.fillRect(x-R,top-R,R*2,R*2);}
    ctx.restore();
    const shade=ctx.createRadialGradient(x-R*.2,top-R*.25,R*.2,x,top,R);
    shade.addColorStop(0,'rgba(255,255,255,.18)');shade.addColorStop(.55,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(48,24,0,.38)');
    ctx.fillStyle=shade;ctx.beginPath();ctx.arc(x,top,R,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='rgba(255,250,230,.8)';ctx.lineWidth=Math.max(1.1,R*.08);ctx.beginPath();ctx.arc(x-R*.12,top-R*.16,R*.72,Math.PI*1.15,Math.PI*1.72);ctx.stroke();
    if(z>=1.8||preview){
      ctx.font=`600 ${Math.max(11,Math.round(12*Math.min(sc,1.15)))}px "IBM Plex Sans",system-ui`;ctx.textAlign='center';ctx.textBaseline='middle';
      const tw=ctx.measureText(s.name).width,ly=top-R-15*sc;
      ctx.fillStyle='rgba(32,20,8,.82)';rrect(ctx,x-tw/2-8,ly-9,tw+16,18,8);ctx.fill();ctx.lineWidth=1;ctx.strokeStyle='rgba(255,214,140,.9)';ctx.stroke();
      ctx.fillStyle='#fff6df';ctx.fillText(s.name,x,ly);
    }
    if(preview){ctx.shadowBlur=0;ctx.strokeStyle=s.checking?'#e7d2a0':s.blocked?'#ff756a':'#64e4af';ctx.lineWidth=1.6;ctx.beginPath();ctx.ellipse(x,y,16*sc,5.5*sc,0,0,Math.PI*2);ctx.stroke();}
    ctx.restore();
  }
  function draw(toS,z){
    const t=time(),night=typeof nightAmount==='function'?nightAmount():0,sec=(typeof performance!=='undefined'?performance.now():0)/1000;
    function one(s,preview){
      const [x,y]=toS(s.x,s.y);if(x<-140||x>W+140||y<-80||y>H+90)return;
      const photo=photoOf(s,preview);
      if(s.demo||photo){drawPremium(x,y,z,s,photo,night,sec,preview);return;}
      if(z<.75&&!preview){ctx.save();ctx.fillStyle='#8c5a27';ctx.strokeStyle='#fff0c8';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,4.5,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();return;}
      const scale=Math.min(1.6,Math.max(.7,z*.18));bronze(x,y,scale,s,preview);
      if(z>=2||preview){ctx.save();ctx.font='600 11px system-ui';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.lineWidth=3;ctx.strokeStyle='#322d26';ctx.strokeText(s.name,x,y-28*scale);ctx.fillStyle='#fff2d6';ctx.fillText(s.name,x,y-28*scale);ctx.restore();}
    }
    for(const s of items)if(s.until>t)one(s,false);
    if(demo)for(const s of demo.PLACES)one(s,false);
    if(selecting&&point)one({...point,name:player.name,color:player.clothes,pose:pose.value},true);
  }
  $('#statueBtn').addEventListener('click',open);el('statueClose').addEventListener('click',close);
  el('statueOwn').addEventListener('click',open);
  mail.addEventListener('input',update);buy.addEventListener('click',checkout);
  pose.addEventListener('change',()=>{if(ready)request=crypto.randomUUID();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close();});
  window.cityStatues={draw,tap,sync,look};
  if(/^https?:$/.test(location.protocol)){
    loadOffer();refresh();setInterval(()=>{if(!document.hidden&&Net.mode!=='ws')refresh();},20000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});setTimeout(receipt,3000);
  }
})();
