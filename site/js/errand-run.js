// Доска поручений жителей. Заказы между игроками здесь не проводятся: их деньги считает сервер.
(function(){
  if(typeof module==='object'&&module.exports){module.exports={nextOpening};return;}
  const KEY='zk.errand';
  const ST={active:null,done:{},day:0,count:0};
  function rules(){return window.cityErrandRules||{board:6,perDay:8,handMeters:40};}
  function list(){return Array.isArray(window.cityErrands)?window.cityErrands:[];}
  function day(){return (typeof clock!=='undefined'&&clock.day)||1;}
  function hour(){return typeof cityHour==='function'?cityHour():12;}
  function save(){try{localStorage.setItem(KEY,JSON.stringify({active:ST.active,done:ST.done,day:ST.day,count:ST.count}));}catch(e){}}
  function load(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(!s)return;ST.active=s.active||null;ST.done=s.done||{};ST.day=s.day||0;ST.count=s.count||0;}catch(e){}}
  function rollDay(){const d=day();if(ST.day!==d){ST.day=d;ST.done={};ST.count=0;save();}}
  function norm(s){return String(s||'').toLowerCase().replace(/ё/g,'е');}
  function hintHit(hints,text){const h=norm(text);return (hints||[]).some(function(x){return h.indexOf(norm(x))>=0;});}
  function roadAt(x,y){return typeof nearestRoadName==='function'?(nearestRoadName(x,y)||''):'';}
  function poiOk(spec,p){
    const k=spec.kind;
    const hay=(p.n||'')+' '+roadAt(p.x,p.y);
    if(k==='street'||k==='yard')return hintHit(spec.hints,hay);
    if(k==='cafe'||k==='restaurant'){if(p.t!=='cafe'&&p.t!=='bar')return false;}
    else if(k==='shop'){if(p.t!=='shop'&&p.t!=='market')return false;}
    else if(k==='pharmacy'||k==='bar'||k==='club'){if(p.t!==k&&!(k==='club'&&(p.t==='bar'||p.t==='cafe')))return false;}
    else return false;
    if(!spec.hints||!spec.hints.length)return true;
    return hintHit(spec.hints,hay);
  }
  function findSpot(spec){
    if(!spec||typeof player==='undefined'||typeof world==='undefined'||!world)return null;
    if(spec.who&&typeof cityFolkWhere==='function'){const f=cityFolkWhere(spec.who);if(f&&isFinite(f.x))return {x:f.x,y:f.y,n:spec.label};}
    if(spec.kind==='yard'&&player.home)return {x:player.home.cx,y:player.home.cy,n:spec.label};
    let best=null,bd=1e15;
    const pois=world.pois||[];
    for(let i=0;i<pois.length;i++){const p=pois[i];if(!poiOk(spec,p))continue;const d=Math.hypot(p.x-player.x,p.y-player.y);if(d<bd){bd=d;best={x:p.x,y:p.y,n:spec.label||p.n||'место'};}}
    if(best)return best;
    const ds=window.cityDistricts||[],m=world.meta;
    if(!m)return null;
    for(let i=0;i<ds.length;i++){const d=ds[i];const blob=norm((d.hints||[]).join(' ')+' '+d.name);if(!(spec.hints||[]).some(function(h){return blob.indexOf(norm(h))>=0;}))continue;if(!d.center)continue;
      return {x:(d.center[1]-m.lon0)*m.mlon,y:-(d.center[0]-m.lat0)*m.mlat,n:spec.label||d.name};}
    return null;
  }
  function nearSpec(spec){
    if(!spec||typeof player==='undefined')return false;
    const hand=(rules().handMeters)||40;
    if(spec.who&&typeof cityFolkWhere==='function'){const f=cityFolkWhere(spec.who);if(f&&isFinite(f.x)&&dist(f.x,f.y,player.x,player.y)<hand)return true;}
    if((spec.kind==='yard'||spec.kind==='street')&&hintHit(spec.hints,roadAt(player.x,player.y)))return true;
    if(spec.kind==='yard'&&player.home&&dist(player.home.cx,player.home.cy,player.x,player.y)<hand){
      if(!spec.hints||!spec.hints.length||spec.who)return true;
    }
    if(typeof world==='undefined'||!world||!world.pois)return false;
    for(let i=0;i<world.pois.length;i++){const p=world.pois[i];if(Math.abs(p.x-player.x)>50||Math.abs(p.y-player.y)>50)continue;if(!poiOk(spec,p))continue;if(dist(p.x,p.y,player.x,player.y)<24)return true;}
    const spot=findSpot(spec);
    return !!(spot&&dist(spot.x,spot.y,player.x,player.y)<28);
  }
  function errandCityRide(kind){
    const a=ST.active;if(!a)return false;
    if(kind==='bus'||kind==='metro')return true;
    if(kind==='taxi')return !(a.taxis>=1);
    return false;
  }
  function errandUsedTaxi(){if(ST.active){ST.active.taxis=1;save();}}
  window.errandCityRide=errandCityRide;
  window.errandUsedTaxi=errandUsedTaxi;
  function guide(spec){
    const s=findSpot(spec);
    if(s&&typeof startWalkNav==='function')startWalkNav(s);
    else if(typeof setHint==='function')setHint(spec&&spec.label?spec.label:'Едьте к месту на карточке');
  }
  function take(job){if(typeof showVibe==='function')showVibe('courier');
    rollDay();
    if(ST.active){setHint('Сначала сдайте то, что уже в руках');return;}
    if((ST.count||0)>=(rules().perDay||8)){setHint('На сегодня хватит: восемь поручений');return;}
    if(ST.done[job.id]===ST.day){setHint('Это поручение уже сдано сегодня');return;}
    const pay=job.pay.min+Math.floor(Math.random()*((job.pay.max-job.pay.min)+1));
    ST.active={id:job.id,title:job.title,what:job.what,who:job.who||'',pay:pay,phase:'take',taxis:0,
      take:job.take,drop:job.drop,pickup:job.pickup,thanks:job.thanks,mood:job.mood||0,xp:job.xp||0};
    save();
    if(typeof addEvent==='function')addEvent('Взяли поручение: '+job.title+' · '+pay+' ₽','say');
    guide(job.take);
    draw();
  }
  function cancel(){
    const a=ST.active;if(!a||a.phase!=='take')return;
    ST.active=null;save();
    if(typeof addEvent==='function')addEvent('Поручение снова на доске','say');
    draw();
  }
  function pickup(){
    const a=ST.active;if(!a||a.phase!=='take'||!nearSpec(a.take))return;
    a.phase='drop';save();
    if(typeof addEvent==='function')addEvent(a.pickup||'Заказ у вас','say');
    guide(a.drop);
    draw();
  }
  function finish(){
    const a=ST.active;if(!a||a.phase!=='drop'||!nearSpec(a.drop))return;
    const pay=a.pay|0;
    player.money=(player.money||0)+pay;
    if(typeof WAL!=='undefined')WAL.note={d:pay,until:Date.now()+60000};
    ST.done[a.id]=ST.day;ST.count=(ST.count||0)+1;ST.active=null;save();
    if(a.mood&&typeof player!=='undefined')player.mood=Math.max(0,Math.min(100,(player.mood||0)+a.mood));
    if(a.xp&&typeof seasonXP==='function')seasonXP(a.xp,'ночное поручение',true);
    if(a.who&&typeof PROG!=='undefined'){PROG.folk=PROG.folk||[];if(!PROG.folk.includes(a.who))PROG.folk.push(a.who);if(typeof progSave==='function')progSave();}
    if(typeof addEvent==='function')addEvent((a.thanks?a.thanks+' ':'')+'На карту '+pay+' ₽','say');
    if(typeof setHint==='function')setHint('Поручение сдано');
    draw();
  }
  function errandAction(){
    const a=ST.active;if(!a||typeof player==='undefined'||player.busy)return null;
    if(a.phase==='take'&&nearSpec(a.take))return {label:'Забрать: '+a.what,run:pickup};
    if(a.phase==='drop'&&nearSpec(a.drop))return {label:'Отдать: '+a.what+' · '+a.pay+' ₽',run:finish};
    return null;
  }
  function hourIn(h,hr){const a=(hr||[0,24])[0],b=(hr||[0,24])[1];if(a===b)return true;return a<b?h>=a&&h<b:h>=a||h<b;}
  function openNow(job){return hourIn(hour(),job.hours||[0,24]);}
  function nextOpening(jobs,now,done,limitReached){
    const starts=jobs.map(job=>(job.hours||[0,24])[0]);
    const tomorrow=Math.min(...starts);
    const later=limitReached?[]:jobs.filter(job=>!done(job)&&!hourIn(now,job.hours||[0,24]));
    const todayStarts=later.map(job=>(job.hours||[0,24])[0]).filter(h=>h>now);
    const today=todayStarts.length?Math.min(...todayStarts):Infinity;
    if(Number.isFinite(today))return {hour:today,tomorrow:false};
    const overnight=later.some(job=>{const hr=job.hours||[0,24];return hr[0]>hr[1];});
    if(overnight)return {hour:Math.min(...later.filter(job=>(job.hours||[0,24])[0]>(job.hours||[0,24])[1]).map(job=>job.hours[0])),tomorrow:false};
    return Number.isFinite(tomorrow)?{hour:tomorrow,tomorrow:true}:null;
  }
  const btn=document.getElementById('errandBtn');
  const modal=document.getElementById('errandsModal');
  const panel=document.getElementById('errandsRows');
  let previousBusy=false;
  function close(){if(!modal.hidden){modal.hidden=true;player.busy=previousBusy;}}
  function row(title,text){const d=document.createElement('section');d.className='nearby-place';const b=document.createElement('b');b.textContent=title;d.append(b);if(text){const s=document.createElement('p');s.textContent=text;d.append(s);}return d;}
  function actBtn(label,fn){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=label;b.addEventListener('click',fn);return b;}
  function draw(){
    if(modal.hidden)return;
    rollDay();panel.replaceChildren();
    const a=ST.active;
    if(a){
      const spec=a.phase==='take'?a.take:a.drop;
      const box=row(a.title,(a.phase==='take'?'Сначала забрать: ':'Отвезти: ')+spec.label+' · '+a.pay+' ₽');
      box.append(actBtn('Показать путь',()=>{close();guide(spec);}));
      if(a.phase==='take')box.append(actBtn('Отказаться',cancel));
      panel.append(box);
      return;
    }
    const used=job=>ST.done[job.id]===ST.day,limitReached=ST.count>=(rules().perDay||8);
    const available=limitReached?[]:list().filter(job=>openNow(job)&&!used(job)).slice(0,rules().board||6);
    for(const job of available){
      const box=row(job.title,job.ask+' · '+job.pay.min+'–'+job.pay.max+' ₽');
      box.append(actBtn('Взять поручение',()=>{if(!openNow(job)){draw();return;}close();take(job);}));
      panel.append(box);
    }
    if(available.length)return;
    const next=nextOpening(list(),hour(),used,limitReached);
    const night=hour()>=22||hour()<5;
    const when=night&&!limitReached
      ?'Днём всё уже сделано, но город не спит: на доске ночные поручения, набережная светится. Или иди отсыпаться — завтра с 10:00 снова дела.'
      :(next?'Следующее поручение '+(next.tomorrow?'завтра':'сегодня')+' в '+fmtHour(next.hour)+'.':'Новые поручения пока не запланированы.');
    panel.append(row(limitReached?'Лимит поручений на сегодня достигнут':'Свободных поручений сейчас нет',when));
    if(night&&window.cityNightLife?.cards)for(const card of window.cityNightLife.cards()){
      const box=row(card.title,card.text);if(card.run)box.append(actBtn(card.label||'Пойти',()=>{close();card.run();}));panel.append(box);
    }
    const suggestion=window.cityNearbyPlaces?.eveningSuggestion();
    if(suggestion){
      const box=row('Чем заняться сейчас',suggestion.text);
      box.append(actBtn(suggestion.label,()=>{close();suggestion.run();}));
      panel.append(box);
    }
  }
  btn.addEventListener('click',()=>{if(!world||!modal.hidden)return;previousBusy=player.busy;player.busy=true;modal.hidden=false;draw();});
  document.getElementById('errandsClose').addEventListener('click',close);
  function boot(){
    load();rollDay();
    if(typeof findAction==='function'&&!findAction._errand){
      const prev=findAction;
      findAction=function(){const ea=errandAction();return ea||prev();};
      findAction._errand=1;
    }
    if(typeof metroAction==='function'&&!metroAction._errand){
      const prev=metroAction;
      metroAction=function(){
        const a=prev();
        if(!a||!a.run||!errandCityRide('metro'))return a;
        const run=a.run;
        a.label=String(a.label).replace(/ · \d+ ₽/,' · город платит');
        a.run=function(){const had=player.money;player.money=Math.max(had,METRO.fare);run();player.money=had;};
        return a;
      };
      metroAction._errand=1;
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
  else boot();
})();
