// Косметика, приглашение и простая известность. Видно другим.
(function(){
  const COSMETICS=[
    {id:'namegold',name:'Золотое имя',price:300,desc:'Имя светится золотом'},
    {id:'aura',name:'Аура',price:500,desc:'Мягкое свечение вокруг'},
    {id:'carneon',name:'Неоновая машина',price:800,desc:'Машина с неоновой подсветкой'}
  ];
  function has(id){return !!(player&&player.cosmetics&&player.cosmetics[id]);}
  function buy(id){
    const c=COSMETICS.find(x=>x.id===id);if(!c||has(id))return;
    if((player.money||0)<c.price){setHint('Не хватает '+c.price+' ₽');return;}
    player.money-=c.price;player.cosmetics=player.cosmetics||{};player.cosmetics[id]=1;
    addEvent('Купили: '+c.name,'say');saveState();paint();
  }
  function paint(){
    const box=document.getElementById('cosBox');if(!box)return;box.innerHTML='';
    for(const c of COSMETICS){
      const row=document.createElement('div');row.style.cssText='display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #eee';
      const left=document.createElement('div');left.innerHTML='<b>'+c.name+'</b><br><small>'+c.desc+'</small>';
      const btn=document.createElement('button');btn.className='btn'+(has(c.id)?'':' primary');btn.textContent=has(c.id)?'Есть':c.price+' ₽';
      btn.disabled=has(c.id);btn.onclick=()=>buy(c.id);row.append(left,btn);box.append(row);
    }
  }
  function openShop(){
    let m=document.getElementById('cosModal');
    if(!m){m=document.createElement('div');m.className='modal';m.id='cosModal';
      m.innerHTML='<div class="box" style="max-width:420px"><header><strong>Косметика</strong><button class="btn" id="cosX">×</button></header><div id="cosBox"></div><p style="font-size:13px;color:#666;margin-top:8px">Видно другим игрокам. Деньги игровые.</p></div>';
      document.body.append(m);m.querySelector('#cosX').onclick=()=>{m.hidden=true;player.busy=false;};}
    m.hidden=false;player.busy=true;paint();
  }
  // Приглашение
  function invite(){
    const url=location.origin+location.pathname+'?ref='+(player.name||'друг');
    if(navigator.clipboard)navigator.clipboard.writeText(url).then(()=>setHint('Ссылка скопирована. Отправь другу.')).catch(()=>setHint(url));
    else setHint(url);
    addEvent('Приглашение готово','say');
  }
  // Известность
  if(!player.fame)player.fame=0;
  function addFame(n,why){player.fame=(player.fame||0)+n;if(n>0)addEvent('+'+n+' известности'+(why?' · '+why:''),'say');}
  // Хуки
  if(typeof startRally==='function'&&!startRally._fame){const p=startRally;startRally=function(){const r=p.apply(this,arguments);if(r&&r.by==='player')addFame(5,'митинг');return r;};startRally._fame=1;}
  // Меню
  const menu=document.getElementById('menuModal');
  if(menu){
    const row=document.createElement('div');row.style.marginTop='8px';
    const b1=document.createElement('button');b1.className='btn';b1.textContent='Косметика';b1.onclick=()=>{menu.hidden=true;openShop();};
    const b2=document.createElement('button');b2.className='btn';b2.textContent='Позвать друга';b2.onclick=invite;
    row.append(b1,b2);menu.querySelector('.box')?.append(row);
  }
  // Отрисовка ауры и золотого имени (простой хук)
  if(typeof drawPerson==='function'&&!drawPerson._cos){
    const prev=drawPerson;
    drawPerson=function(x,y,hx,hy,p,ph,opt){
      if(p===myLook()&&has('aura')&&typeof ctx!=='undefined'){
        ctx.save();ctx.globalAlpha=0.35;ctx.fillStyle='#FFD700';ctx.beginPath();ctx.arc(x,y,1.8,0,Math.PI*2);ctx.fill();ctx.restore();
      }
      return prev.apply(this,arguments);
    };drawPerson._cos=1;
  }
  window.openCosmetics=openShop;window.inviteFriend=invite;window.addFame=addFame;
})();
