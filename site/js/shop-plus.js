// Косметика, приглашение и простая известность. Эффекты рисуются у себя и у соседей.
(function(){
  const COSMETICS=window.citySpend?citySpend.COSMETICS:[];
  function has(id){return !!(player&&player.cosmetics&&player.cosmetics[id]);}
  function priceText(n){return typeof fmtGame==='function'?fmtGame(n):n+' игровых ₽';}
  function buy(id){
    const c=COSMETICS.find(x=>x.id===id);if(!c||has(id))return;
    if((player.money||0)<c.price&&!(typeof ferzOn==='function'&&ferzOn())){setHint('Не хватает '+priceText(c.price));return;}
    if(!(typeof ferzOn==='function'&&ferzOn()))player.money-=c.price;player.cosmetics=player.cosmetics||{};player.cosmetics[id]=1;
    addEvent('Купили: '+c.name,'say');saveState();if(typeof pushPresence==='function')pushPresence();paint();
  }
  function paint(){
    const box=document.getElementById('cosBox');if(!box)return;box.innerHTML='';
    for(const c of COSMETICS){
      const row=document.createElement('div');row.className='cos-row';
      const left=document.createElement('div');
      const title=document.createElement('b');title.textContent=c.name;
      const desc=document.createElement('small');desc.textContent=c.desc;
      left.append(title,document.createElement('br'),desc);
      const btn=document.createElement('button');btn.className='btn'+(has(c.id)?'':' primary');btn.type='button';btn.textContent=has(c.id)?'Есть':priceText(c.price);
      btn.disabled=has(c.id);btn.onclick=()=>buy(c.id);row.append(left,btn);box.append(row);
    }
  }
  function openShop(){
    let m=document.getElementById('cosModal');
    if(!m){m=document.createElement('div');m.className='modal';m.id='cosModal';
      m.innerHTML='<div class="box"><header><strong>Косметика</strong><button class="btn" id="cosX" type="button">×</button></header><div id="cosBox" class="stack"></div><p>Эти эффекты видны вам и другим игрокам. Оплата игровыми ₽. Уже купленное остаётся.</p></div>';
      document.body.append(m);m.querySelector('#cosX').onclick=()=>{m.hidden=true;player.busy=false;};}
    m.hidden=false;player.busy=true;paint();
  }
  // Известность
  function addFame(n,why){if(typeof cityFame==='object'&&cityFame.add){cityFame.add(n,why);return;}const cur=Math.max(+(player&&player.fame)||0,+(typeof PROG!=='undefined'&&PROG&&PROG.fame)||0);const v=cur+(+n||0);player.fame=v;if(typeof PROG!=='undefined'&&PROG)PROG.fame=v;if(n>0)addEvent('+'+n+' известности'+(why?' · '+why:''),'say');}
  // Хуки
  if(typeof startRally==='function'&&!startRally._fame){const p=startRally;startRally=function(){const r=p.apply(this,arguments);if(r&&r.by==='player')addFame(5,'митинг');return r;};startRally._fame=1;}
  // Меню
  const menu=document.getElementById('menuModal');
  if(menu){
    const row=document.createElement('div');row.style.marginTop='8px';
    const b1=document.createElement('button');b1.className='btn';b1.textContent='Косметика';b1.onclick=()=>{menu.hidden=true;openShop();};
    row.append(b1);menu.querySelector('.box')?.append(row);
  }
  window.openCosmetics=openShop;window.inviteFriend=openInvite;window.addFame=addFame;
})();
