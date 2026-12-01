// Пополнение карты: 1 настоящий рубль = 100 игровых. Platega, с сайта и из Телеги. На карту кладёт только сервер.
(function(){
  const RATE=100,MIN=100,MAX=10000;
  const TOPS=[100,300,500,1000];
  function money(n){return (n||0).toLocaleString('ru-RU');}
  function ensure(){
    let m=document.getElementById('shopModal');if(m)return m;
    m=document.createElement('div');m.className='modal';m.id='shopModal';m.hidden=true;
    m.innerHTML='<div class="box"><h2>Пополнить карту</h2><p class="hint" id="shopBal"></p><div class="field" id="shopMailRow"><label for="shopMail">Почта для оплаты</label><input id="shopMail" type="email" maxlength="80" autocomplete="email" placeholder="name@mail.ru"></div><p class="hint" id="shopMailNote">Почта нужна платёжному сервису: один адрес на аккаунт. На сайт номер карты не попадает.</p><div class="field"><label for="shopSum">Сумма, ₽</label><input id="shopSum" type="number" inputmode="numeric" min="100" max="10000" step="1" value="500" placeholder="От 100 до 10 000"></div><p class="hint" id="shopGet">500 ₽ → 50 000 игровых</p><div class="stack" id="shopTops"></div><p class="hint" id="shopAfter" hidden></p><p class="legal"><a href="pay.html" target="_blank" rel="noopener">Раздел оплаты</a> · <a href="prices.html" target="_blank" rel="noopener">цены</a> · <a href="terms.html" target="_blank" rel="noopener">соглашение</a> · <a href="privacy.html" target="_blank" rel="noopener">конфиденциальность</a> · <a href="mailto:support@lifegorod.com">support@lifegorod.com</a></p><div class="row"><button class="btn primary" id="shopGo" type="button">Пополнить</button><button class="btn" id="shopClose" type="button">Закрыть</button></div></div>';
    m.querySelector('#shopClose').addEventListener('click',()=>{m.hidden=true;if(typeof player!=='undefined')player.busy=false;});
    m.querySelector('#shopSum').addEventListener('input',paintGet);
    m.querySelector('#shopGo').addEventListener('click',()=>topup(amount(),m.querySelector('#shopGo')));
    document.body.append(m);m.querySelector('#shopClose').addEventListener('click',()=>{m.hidden=true;if(typeof player!=='undefined')player.busy=false;});
    return m;
  }
  function paint(){
    const m=ensure();const note=m.querySelector('#shopBal');
    const have=typeof player!=='undefined'&&player?player.money||0:0;
    note.textContent=acct
      ?'На карте '+money(have)+' ₽. Карта одна на аккаунт: в Телеграме это ваш Телеграм, на сайте — тот же вход. 1 ₽ = '+RATE+' в игре. Вывести нельзя.'
      :'Пополнить можно только после входа. Карта привязана к аккаунту: в Телеграме это ваш Телеграм, на сайте — тот же аккаунт. Без входа деньги остаются только в этом браузере.';
    const mailRow=m.querySelector('#shopMailRow'),mailNote=m.querySelector('#shopMailNote');
    if(mailRow)mailRow.hidden=!acct;
    if(mailNote)mailNote.hidden=!acct;
    const tops=m.querySelector('#shopTops');tops.innerHTML='';
    const after=m.querySelector('#shopAfter');if(after){after.hidden=true;after.textContent='';}
    if(!acct){const b=document.createElement('button');b.className='btn primary';b.type='button';b.textContent='Войти';b.addEventListener('click',openLogin);tops.append(b);return;}
    const mail=m.querySelector('#shopMail');
    if(mail&&!mail.value){try{const saved=localStorage.getItem('zkMail');if(saved)mail.value=saved;}catch(e){}}
    for(const n of TOPS){const b=document.createElement('button');b.className='btn';b.type='button';b.textContent=money(n)+' ₽';b.addEventListener('click',()=>{const s=m.querySelector('#shopSum');if(s)s.value=n;paintGet();});tops.append(b);}
    paintGet();
  }
  function amount(){const n=Math.round(+((document.getElementById('shopSum')||{}).value));return Number.isInteger(n)&&n>=MIN&&n<=MAX?n:0;}
  function paintGet(){const el=document.getElementById('shopGet'),box=document.getElementById('shopSum');if(!el)return;let n=Math.round(+(box&&box.value));if(box&&n>MAX){box.value=MAX;n=MAX;}el.textContent=n>=MIN&&n<=MAX?money(n)+' ₽ → '+money(n*RATE)+' игровых':'Сумма от '+money(MIN)+' до '+money(MAX)+' ₽';}
  function go(url){
    if(window.TG&&TG.W&&typeof TG.W.openLink==='function'){TG.W.openLink(url);setTimeout(claim,4000);return;}
    location.href=url;
  }
  function mailOf(){
    const el=document.getElementById('shopMail');
    const v=String(el&&el.value||'').trim().toLowerCase();
    return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(v)?v:'';
  }
  async function topup(n,btn){
    const after=document.getElementById('shopAfter');
    if(!n){setHint('Введите сумму от '+money(MIN)+' до '+money(MAX)+' ₽');const el=document.getElementById('shopSum');if(el)el.focus();return;}
    const email=mailOf();
    if(!email){setHint('Укажите почту: она нужна для оплаты');const el=document.getElementById('shopMail');if(el)el.focus();return;}
    try{localStorage.setItem('zkMail',email);}catch(e){}
    if(typeof Net!=='undefined'&&!Net.pay){if(after){after.hidden=false;after.textContent='Сумма '+money(n)+' ₽ принята. Оплата на сервере ещё не включена — ссылка появится на следующем этапе.';}return;}
    btn.disabled=true;
    let j;try{j=await acctCall('pay',{token:acct.token,top:n,email});}catch(e){j={err:'net'};}
    btn.disabled=false;
    if(!j||!j.url){const msg=j&&j.err==='off'?'Сумма принята. Оплата ещё не включена — ссылка появится на следующем этапе.':j&&j.err==='email'?'Почта не похожа на адрес':'Не удалось открыть оплату';if(after){after.hidden=false;after.textContent=msg;}setHint(msg);return;}
    go(j.url);
  }
  function openLogin(){
    const shop=document.getElementById('shopModal');if(shop)shop.hidden=true;
    const menu=document.getElementById('menuModal');if(menu)menu.hidden=false;
    const box=document.getElementById('acctBox');if(box)box.scrollIntoView({block:'center'});
    const n=document.getElementById('acctName');if(n)n.focus();
    if(typeof player!=='undefined')player.busy=true;
  }
  function openShop(){
    ensure();paint();
    const m=document.getElementById('shopModal');m.hidden=false;if(typeof player!=='undefined')player.busy=true;
    if(!acct)return;
    claim();
  }
  async function claim(){
    if(!acct||!Net.pay)return;
    for(let i=0;i<4;i++){
      let j;try{j=await acctCall('pay',{token:acct.token,check:1});}catch(e){return;}
      if(!j)return;
      const got=Array.isArray(j.got)?j.got:[];
      const sum=got.reduce((s,x)=>s+(x.game||0),0);
      if(sum){if(typeof acctSave==='function')await acctSave();setHint('На карту +'+money(sum)+' ₽');paint();return;}
      if(i<3)await new Promise(r=>setTimeout(r,2000));
    }
    if(/pay=back/.test(location.search)&&typeof acctSave==='function')await acctSave();
    const m=document.getElementById('shopModal');if(m&&!m.hidden)paint();
  }
  function paySync(){
    const on=!!(Net.pay&&window.cityPlatform&&(cityPlatform.id==='web'||cityPlatform.id==='tg'));
    if(window.cityPlatform)cityPlatform.canPay=on;
    const b=document.getElementById('shopBtn');if(b)b.hidden=false;
    if(on&&/pay=back/.test(location.search))claim();
  }
  function boot(){
    const wear=document.getElementById('wearBtn');if(!wear||document.getElementById('shopBtn'))return;
    const b=document.createElement('button');b.className='btn';b.id='shopBtn';b.type='button';b.textContent='Пополнить';
    b.addEventListener('click',()=>{const menu=document.getElementById('menuModal');if(menu)menu.hidden=true;openShop();});
    wear.after(b);paySync();
  }
  window.paySync=paySync;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
