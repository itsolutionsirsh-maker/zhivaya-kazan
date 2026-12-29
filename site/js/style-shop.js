// Витрина «Стиль»: категории, примерка и покупка за игровые рубли.
// Награды сезона видны с пометкой и не продаются. Настоящие деньги и Platega не вызываются.
(function(){
  const CATS=[
    ['sale','В продаже'],
    ['mine','Гардероб'],
    ['all','Все'],
    ['hat','Шапки'],
    ['top','Одежда'],
    ['scarf','Шарфы'],
    ['glasses','Очки'],
    ['bag','Сумки'],
    ['frame','Рамки'],
    ['car-color','Краска'],
    ['furniture','Мебель'],
    ['car-model','Кузова'],
    ['reward','Награды']
  ];
  let cat='sale',due=0;

  function money(n){return typeof fmtGame==='function'?fmtGame(n):(window.citySpend?citySpend.formatGame(n):n+' игровых ₽');}
  function rewardSet(){return window.citySpend?citySpend.rewardIds():new Set();}
  function priceOf(id){return window.citySpend?citySpend.stylePrice(id):0;}
  function owned(id){return typeof invList==='function'&&invList().includes(id);}
  function slotOf(it){return it&&typeof WEAR_SLOT==='object'?WEAR_SLOT[it.kind]:null;}
  function isWorn(it){const slot=slotOf(it);return !!(slot&&typeof wearState==='function'&&wearState()[slot]===it.id&&owned(it.id));}
  function trying(it){return typeof styleTrying==='function'&&styleTrying()===it.id;}
  function gap(){return due>0?Math.max(0,due-(player&&player.money||0)):0;}

  function visible(it,reward){
    if(cat==='sale')return priceOf(it.id)>0&&!reward.has(it.id);
    if(cat==='mine')return owned(it.id);
    if(cat==='reward')return reward.has(it.id);
    if(cat==='all')return true;
    return it.kind===cat;
  }

  function note(text,kind){
    const el=document.getElementById('styleNote');
    if(!el)return;
    el.hidden=!text;el.dataset.kind=kind||'';el.textContent=text||'';
    const top=document.getElementById('styleTopUp');if(top)top.hidden=kind!=='short';
    const cancel=document.getElementById('styleCancelTry');
    if(cancel)cancel.hidden=!(typeof styleTrying==='function'&&styleTrying());
  }

  function paint(){
    const list=document.getElementById('styleList'),bal=document.getElementById('styleBal');
    if(!list)return;
    if(bal)bal.textContent='На карте '+money(player&&player.money||0);
    const reward=rewardSet();
    list.replaceChildren();
    const rows=(window.cityShop||[]).filter(it=>visible(it,reward));
    if(!rows.length){
      const empty=document.createElement('p');empty.className='hint';
      empty.textContent=cat==='mine'?'Гардероб пуст. Купленное и награды сезона появятся здесь.':'В этом разделе пусто.';
      list.append(empty);
    }
    for(const it of rows){
      const row=document.createElement('div');row.className='style-row';
      const sw=document.createElement('i');sw.className='sw';
      sw.style.background=typeof itemColor==='function'?(itemColor(it)||'transparent'):'transparent';
      const tx=document.createElement('div');tx.className='tx';
      const title=document.createElement('b');title.textContent=it.title;
      const sub=document.createElement('span');
      const bits=[],inBag=owned(it.id),body=it.kind==='car-model';
      if(trying(it))bits.push('примерка');
      if(isWorn(it))bits.push('надето');
      else if(inBag)bits.push(it.kind==='furniture'?'в квартире':body?'в коллекции':'в гардеробе');
      if(body)bits.push(inBag?'Смена кузова пока недоступна':'Скоро · Машины продаются в автосалонах');
      if(it.text)bits.push(it.text);
      const price=priceOf(it.id),isReward=reward.has(it.id);
      if(isReward)bits.push('награда сезона');
      else if(price&&!inBag)bits.push(money(price));
      sub.textContent=bits.join(' · ');
      tx.append(title,sub);
      const acts=document.createElement('div');acts.className='style-acts';
      const slot=slotOf(it);
      if(slot){
        const tryBtn=document.createElement('button');tryBtn.type='button';tryBtn.className='btn';
        tryBtn.textContent=trying(it)?'Отмена':'Примерить';
        tryBtn.onclick=()=>{if(trying(it))styleTryStop();else styleTry(it.id);paint();};
        acts.append(tryBtn);
      }
      if(inBag&&slot){
        const wear=document.createElement('button');wear.type='button';wear.className='btn';
        const on=isWorn(it);wear.textContent=on?'Снять':'Надеть';
        wear.onclick=()=>{if(typeof styleTryStop==='function')styleTryStop();if(on)wearOff(slot);else wearPut(it.id);paint();};
        acts.append(wear);
      }else if(!inBag&&!isReward&&price){
        const buy=document.createElement('button');buy.type='button';buy.className='btn primary';
        buy.textContent='Купить';buy.onclick=()=>purchase(it);acts.append(buy);
      }
      row.append(sw,tx);if(acts.childElementCount)row.append(acts);list.append(row);
    }
    const miss=gap();
    const preview=typeof styleTrying==='function'&&styleTrying()&&typeof shopItem==='function'?shopItem(styleTrying()):null;
    if(miss)note('Не хватает '+money(miss)+'.','short');
    else if(preview)note('Примеряете «'+preview.title+'». Отмена вернёт как было.','try');
    else note('','');
  }

  function purchase(it){
    if(!window.citySpend||typeof player==='undefined')return;
    const reward=rewardSet().has(it.id);
    const ferzFree=typeof ferzOn==='function'&&ferzOn();
    const r=citySpend.stylePurchase({money:ferzFree?Math.max(player.money||0,1e9):player.money||0,inv:typeof invList==='function'?invList():[],wear:typeof wearState==='function'?wearState():{}},it,reward);
    if(r.err==='funds'){due=r.need;paint();return;}
    if(!r.ok){due=0;paint();return;}
    due=0;
    if(typeof styleTryStop==='function')styleTryStop();
    player.money=ferzFree?(player.money||0):r.money;
    const on=typeof invAdd==='function'?invAdd(it):false;
    if(typeof progSave==='function')progSave();
    if(typeof saveState==='function')saveState();
    if(typeof pushPresence==='function')pushPresence();
    if(typeof addEvent==='function')addEvent('Стиль: «'+it.title+'»'+(it.kind==='furniture'?' — в квартире':on?' — уже на вас':' — в гардеробе'),'say');
    paint();
  }

  function paintCats(){
    const box=document.getElementById('styleCats');if(!box)return;
    box.replaceChildren();
    for(const [id,label] of CATS){
      const b=document.createElement('button');b.type='button';b.textContent=label;b.className=id===cat?'on':'';
      b.setAttribute('aria-pressed',String(id===cat));
      b.onclick=()=>{cat=id;due=0;paintCats();paint();};
      box.append(b);
    }
  }

  function closeStyle(){
    const m=document.getElementById('styleModal');
    if(typeof styleTryStop==='function')styleTryStop();
    due=0;
    if(m)m.hidden=true;
    if(typeof player!=='undefined')player.busy=!!document.querySelector('.modal:not([hidden])');
  }

  function openStyleShop(){
    let m=document.getElementById('styleModal');
    if(!m){
      m=document.createElement('div');m.className='modal';m.id='styleModal';
      m.innerHTML='<div class="box"><header><strong>Стиль</strong><button class="btn" id="styleX" type="button" aria-label="Закрыть">×</button></header><p id="styleBal"></p><p id="styleNote" role="status" hidden></p><div id="styleCats" role="tablist" aria-label="Разделы витрины"></div><div id="styleList"></div><div class="row" id="styleFoot"><button class="btn primary" id="styleTopUp" type="button" hidden>Пополнить</button><button class="btn" id="styleCancelTry" type="button" hidden>Отмена</button><button class="btn" id="styleWardrobe" type="button">Мои вещи</button><button class="btn" id="styleClose" type="button">Закрыть</button></div></div>';
      document.body.append(m);
      m.querySelector('#styleX').onclick=closeStyle;
      m.querySelector('#styleClose').onclick=closeStyle;
      m.querySelector('#styleCancelTry').onclick=()=>{if(typeof styleTryStop==='function')styleTryStop();paint();};
      m.querySelector('#styleTopUp').onclick=()=>{if(typeof payResume==='function')payResume();};
      m.querySelector('#styleWardrobe').onclick=()=>{closeStyle();if(typeof openSeason==='function')openSeason();};
    }
    const menu=document.getElementById('menuModal');if(menu)menu.hidden=true;
    m.hidden=false;
    if(typeof player!=='undefined')player.busy=true;
    paintCats();paint();
  }

  function bind(){
    const b=document.getElementById('styleBtn');if(b)b.onclick=openStyleShop;
    document.addEventListener('keydown',e=>{
      if(e.key!=='Escape')return;
      const m=document.getElementById('styleModal');if(m&&!m.hidden)closeStyle();
    });
  }
  window.openStyleShop=openStyleShop;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})();
