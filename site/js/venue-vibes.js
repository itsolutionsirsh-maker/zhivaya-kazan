// Тематические кадры заведений. Показываются при входе поверх обычной комнаты.
// Для пары мест — особые сцены (дебош).
const VIBES={
  cafe:{img:'img/vibes/cafe.jpg',text:'Тепло, кофе, разговоры.'},
  bar:{img:'img/vibes/bar.jpg',text:'Вечер, краны, свет низкий.'},
  restaurant:{img:'img/vibes/restaurant.jpg',text:'Стол накрыт, чай уже стоит.'},
  gym:{img:'img/vibes/gym.jpg',text:'Железо и зеркала.'},
  library:{img:'img/vibes/library.jpg',text:'Тихо. Книги и конспекты.'},
  bath:{img:'img/vibes/bath.jpg',text:'Пар, дерево, никуда не спешат.'},
  hotel:{img:'img/vibes/hotel.jpg',text:'Лобби. Кто-то только приехал.'},
  market:{img:'img/vibes/market.jpg',text:'Шум, прилавки, все что-то выбирают.'},
  pharmacy:{img:'img/vibes/pharmacy.jpg',text:'Полки ровные, свет яркий.'},
  club:{img:'img/vibes/club.jpg',text:'Бас, свет, никто не сидит.'}
};
const BRAWL_CHANCE=0.08; // в пабах иногда
let vibeEl=null,vibeTimer=null;
function showVibe(kind,extra){
  const v=VIBES[kind];if(!v)return;
  if(!vibeEl){vibeEl=document.createElement('div');vibeEl.id='vibeShot';vibeEl.style.cssText='position:fixed;inset:0;z-index:40;background:#000 center/cover no-repeat;display:flex;align-items:flex-end;justify-content:center;padding:40px;box-sizing:border-box;cursor:pointer;';
    vibeEl.addEventListener('click',hideVibe);document.body.appendChild(vibeEl);}
  vibeEl.style.backgroundImage=`url(${v.img})`;
  vibeEl.innerHTML=`<div style="background:rgba(0,0,0,.65);color:#fff;padding:12px 18px;border-radius:10px;font:15px system-ui;max-width:480px;text-align:center">${extra||v.text}<br><small style="opacity:.7">клик — дальше</small></div>`;
  vibeEl.hidden=false;
  clearTimeout(vibeTimer);vibeTimer=setTimeout(hideVibe,4500);
}
function hideVibe(){if(vibeEl)vibeEl.hidden=true;clearTimeout(vibeTimer);}
function maybeBrawl(it){
  if(!it||it.kind!=='bar'||Math.random()>BRAWL_CHANCE)return false;
  showVibe('bar','Дебош. Стулья уже не на месте, кто-то кричит. Охрана идёт.');
  addEvent('В баре дебош. Лучше не лезть.','alert');
  if(player)player.mood=Math.max(0,(player.mood||70)-8);
  return true;
}
// Хук на вход в заведение
if(typeof enterInterior==='function'&&!enterInterior._vibe){
  const prev=enterInterior;
  function wrapped(src){const r=prev.apply(this,arguments);
    setTimeout(()=>{
      if(!interior)return;
      const k=interior.kind;
      if(k==='bar'&&maybeBrawl(interior))return;
      if(VIBES[k])showVibe(k);
      else if(k==='cafe')showVibe('cafe');
      else if(/bath|баня/.test(interior.name||''))showVibe('bath');
    },400);
    return r;}
  wrapped._vibe=1;enterInterior=wrapped;window.enterInterior=wrapped;
}
