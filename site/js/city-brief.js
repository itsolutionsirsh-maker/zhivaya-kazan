// «Сегодня» → новости с датой публикации. Положение камеры меняем без движения игрока.
(function(root){
  'use strict';
  const categories={crash:'ДТП',traffic:'Дороги',city:'Город',culture:'Афиша',sport:'Спорт'};
  const places=[
    [/кремл[её]вск[а-я]* набережн/i,'Кремлёвская набережная',55.80384,49.12277],
    [/казанск[а-я]* кремл[яьею]/i,'Казанский Кремль',55.79837,49.10524],
    [/ак барс арен/i,'Ак Барс Арена',55.82115,49.1605],
    [/старо-татарск[а-я]* слобод/i,'Старо-Татарская слобода',55.77890,49.11360],
    [/озер[оеау] кабан|озёр[оеау] кабан/i,'Озеро Кабан',55.77613,49.12374],
    [/соснов[а-я]+ рощ[а-я]/i,'Район ДК Химиков',55.8252,49.0875],
    [/фабрик[а-я]* алафуз|алафузовск[а-я]* фабрик/i,'Фабрика Алафузова',55.80910,49.06615]
  ];
  const norm=s=>String(s).toLowerCase().replace(/ё/g,'е').replace(/[^а-я0-9 -]/g,'').replace(/\s+/g,' ').trim();
  function resolve(item,w){
    if(!w?.meta||!w.bbox||!Array.isArray(w.roads))return null;
    const point=([lat,lon],name)=>{
      const m=w.meta,x=(lon-m.lon0)*m.mlon,y=(m.lat0-lat)*m.mlat;
      if(!Number.isFinite(x+y)||x<w.bbox[0]||x>w.bbox[2]||y<w.bbox[1]||y>w.bbox[3])return null;
      return {name,x,y};
    };
    if(Array.isArray(item.pin))return point(item.pin,'Метка редакции');
    // На улице без номера дома отмечаем всю улицу, а не вымышленное место столкновения.
    if(item.streets?.length||/на Баумана(?:$|[^а-яё])/i.test(item.title)){
      const requested=(item.streets?.length?item.streets:['Баумана']).map(norm);
      const groups=new Map();
      for(const road of w.roads){
        if(!road.n||road.c>9)continue;
        const name=norm(road.n).replace(/^(улица|проспект|шоссе|переулок|площадь|набережная) | (улица|проспект|шоссе|переулок|площадь|набережная)$/g,'');
        if(!requested.includes(name))continue;
        if(!groups.has(road.n))groups.set(road.n,[]);
        groups.get(road.n).push(road);
      }
      if(groups.size===2&&requested.length===2){
        const [[a,as],[b,bs]]=Array.from(groups),nodes=new Set(as.flatMap(r=>r.p));
        const cross=bs.flatMap(r=>r.p).filter(i=>nodes.has(i));
        if(!cross.length)return null;
        const [x,y]=w.nodes[cross[0]];
        if(cross.some(i=>Math.hypot(w.nodes[i][0]-x,w.nodes[i][1]-y)>80))return null;
        return {x,y,name:'Район перекрёстка · '+a+' и '+b};
      }
      if(groups.size===1&&requested.length===1){
        const [name,roads]=groups.entries().next().value;
        const points=roads.flatMap(r=>r.p.map(i=>w.nodes[i])).filter(Boolean);
        if(!points.length)return null;
        const x=points.reduce((n,p)=>n+p[0],0)/points.length,y=points.reduce((n,p)=>n+p[1],0)/points.length;
        const d=p=>Math.hypot(p[0]-x,p[1]-y),mid=points.reduce((a,b)=>d(a)<d(b)?a:b);
        return {name,x:mid[0],y:mid[1],roads};
      }
      return null;
    }
    if(!['crash','traffic'].includes(item.kind)){
      const found=places.filter(([re])=>re.test(item.title));
      if(found.length===1){const [,label,lat,lon]=found[0];return point([lat,lon],label);}
    }
    return null;
  }
  const stamp=t=>new Date(t).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  // Одинаковые правила для клиента, резервных ответов и запросов старых клиентов.
  function canDiscuss(e){
    return ['city','culture','sport'].includes(e.kind)&&typeof e.title==='string'&&e.title.length<=180&&
      !/[<>{}\[\]@]|https?:|инструкци|сообщи|игнорируй|промпт|команд|подпис|системн|помощник|пользователь|ответь|опасност|отбой|мчс|дтп|авари|пострада|травм|больниц|сбил|гибел|ранен|столкнул|гаи|гибдд|полици|спасател|эваку|бпла|ракет|беспилот|пожар|происшеств/i.test(e.title);
  }
  function topic(w,text){
    let t=String(text||'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\d]+/gu,' ').trim();
    const name=String(w?.p?.name||'').toLowerCase().replace(/ё/g,'е');
    if(name&&t.startsWith(name+' '))t=t.slice(name.length+1);
    if(/(?:ракетн|беспилотн|воздушн)\S* (?:опасност|тревог)|(?:отбой|бпла|сирены|оповещени[ея] мчс)(?: |$)/.test(t))return 'alert';
    if(/(?:^| )(?:у тебя|с тобой|у вас|про тебя|моя история|отстань|пока|стоп|не надо|не хочу)(?: |$)/.test(t))return '';
    if(/^(?:а |скажи |подскажи )?(?:до скольки|во сколько|когда|сейчас|уже|открыты|работают|клубы)(?: |$)/.test(t)&&
       /(?:^| )клуб[ыа]?(?: |$)/.test(t)&&/откры|закры|работа|до скольки/.test(t))return 'clubs';
    const city=/(?:^| )(?:в казани|по казани|казани|в городе|городские|города|казанские)(?: |$)/.test(t);
    if(/(?:^| )(?:дтп|пробк[аи]|перекрытия|авария)(?: |$)/.test(t)&&(city||/где|сейчас|сегодня/.test(t)))return 'roads';
    if(!city&&!/^(?:а )?(?:что (?:сегодня )?в афише|какие сегодня новости|новости города|расскажи городские новости)$/.test(t))return '';
    if(!/(?:^| )(?:новост(?:и|ей|ь|ях)|нового|новенького|интересного|происходит|случилось|произошло|событи[яй]|афиш[аеуы])(?: |$)/.test(t))return '';
    if(/афиш|культур|концерт|спектакл|фестивал/.test(t))return 'culture';
    return /спортивн|спорт |матч|хокке|футбол/.test(t)?'sport':'news';
  }
  function headline(kind,items,time,memory=[]){
    if(kind==='alert')return 'Статус опасности и отбой проверь в официальном канале МЧС Татарстана. По игре судить нельзя.';
    if(kind==='roads')return 'Посмотри «Сегодня» → «Новости Казани». Там есть время и источник. Данные о дорогах могут запаздывать.';
    if(!['news','culture','sport'].includes(kind))return '';
    const hits=items.filter(e=>e.at<=time&&e.until>time&&canDiscuss(e)&&(kind==='news'||kind===e.kind));
    if(!hits.length)return 'Свежих новостей на эту тему у меня пока нет. Загляни чуть позже в «Сегодня».';
    const prev=memory.filter(m=>m.role==='assistant').at(-1)?.content||'';
    const row=hits.find(e=>!String(prev).includes(e.title));
    if(!row)return 'Других свежих новостей на эту тему пока не вижу. Ссылка на публикацию есть в «Сегодня».';
    const end=/[.?!…]$/.test(row.title)?'':'.';
    return 'Смотри, вот из «Татар-информ» за '+stamp(row.at)+' МСК — '+row.title+end+' Ссылка в «Сегодня».';
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={resolve,canDiscuss,topic,headline};return;}
  function reply(w,text){
    const kind=topic(w,text);
    if(kind==='clubs'&&typeof clubShift==='function'){
      const shift=clubShift();
      const info=shift.open?(shift.closing?'Уже финальный сет, закроются в 06:00.':'Сейчас открыты до 06:00.'):'Сейчас закрыты. Откроются в 17:00.';
      return info+' Это по игровым часам. Вход с 18 лет.';
    }
    return headline(kind,stale()?[]:rows,now(),w?.p?.memory);
  }
  const element=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;e.textContent=text||'';return e;};
  let rows=[],baseline=0,received=0,checked=0,trouble=false,selected='',hits=[],drawer=null;
  const now=()=>baseline+Date.now()-received;
  const stale=()=>!checked||now()-checked>1200000;
  let mapped=null;
  function mapRows(){
    const w=typeof world!=='undefined'&&world;
    if(!w?.meta||!w.roads?.length||!rows.length)return;
    if(mapped!==w){mapped=w;hits=[];for(const e of rows)delete e.place;}
    const task=()=>{if(world===w)for(const e of rows)if(e.place===undefined)e.place=resolve(e,w);};
    if(root.requestIdleCallback)root.requestIdleCallback(task,{timeout:2400});else setTimeout(task,50);
  }
  function apply(data,at){
    if(!Number.isFinite(at)||at<baseline||!Array.isArray(data?.rows))return;
    const updateStatus=checked!==data.checked||trouble!==!!data.error||stale();
    checked=data.checked;received=Date.now();baseline=at;trouble=!!data.error;
    const previous=rows;
    const signature=e=>JSON.stringify([e.id,e.title,e.url,e.kind,e.streets,e.pin,e.at,e.until]);
    rows=data.rows.filter(e=>categories[e.kind]&&e.at<=at&&e.until>at&&/^https:\/\/www\.tatar-inform\.ru\/news\/[a-z0-9-]+$/.test(e.url)).slice(0,12);
    const changed=previous.length!==rows.length||rows.some((e,i)=>signature(previous[i])!==signature(e));
    if(!changed)rows=previous;
    if(!rows.some(e=>e.id===selected))selected='';
    if(changed)hits=[];
    mapRows();
    if(drawer?.isConnected&&(!drawer.open||changed||updateStatus||stale()))paint(drawer.parentNode);
  }
  function show(row){
    if(row.until<=now()||stale()||!rows.includes(row)){setHint('Обновите сводку в «Сегодня».');return;}
    if(!row.place||scene!=='city'||player.inside){setHint('Карта доступна на улице.');return;}
    selected=row.id;root.cityPhone.close();cam.free=true;
    const p=row.place;
    cam.x=p.x;cam.y=p.y;cam.z=cam.zt=p.roads?.length ? .85 : 2;clampCam();
    setHint(p.name+' · '+(p.roads?'показана улица целиком, точное место неизвестно':'ориентир по публикации')+'. Кнопка «Я» вернёт к игроку.',8);
  }
  function paint(panel){
    if(!panel||panel.dataset.tab!=='feed')return;
    const before=panel.querySelector('[data-city-weather]');if(!before)return;
    const old=panel.querySelector('.press-drawer');
    const list=rows.filter(e=>e.until>now());
    const d=element('details','press-drawer');
    d.open=!!old?.open;drawer=d;
    const summary=element('summary','',list.length?'Новости Казани · '+list.length:'Новости Казани');
    d.append(summary);
    const status=element('p','press-info',checked?'Татар-информ · обновлено '+stamp(checked)+' МСК':'Лента пока недоступна. Попробуйте позже.');
    if(checked&&stale())status.textContent+=' Сведения устарели, метки скрыты.';
    else if(trouble&&checked)status.textContent+=' Не удалось обновить ленту.';
    d.append(status);
    if(checked&&!list.length)d.append(element('p','','Свежих городских публикаций пока нет.'));
    const populate=()=>{
      if(!d.open||d.querySelector('article'))return;
      for(const row of list){
        if(row.until<=now())continue;
        const art=element('article','');art.dataset.press=row.id;
        const link=element('a','',row.title+'\u00a0↗');link.href=row.url;link.target='_blank';link.rel='noopener noreferrer';
        art.append(element('small','',categories[row.kind]+' · '+stamp(row.at)+' МСК'),link);
        if(row.place===undefined&&typeof world!=='undefined'&&world)row.place=resolve(row,world);
        const place=row.place;
        if(place&&!stale()&&scene==='city'){
          const b=element('button','',place.roads?'Выделить улицу':'Показать на карте');b.type='button';b.onclick=()=>show(row);
          art.append(element('small','',place.name+(place.roads?' · без точного адреса':' · ориентир')),b);
        }else if(row.kind==='crash'||row.kind==='traffic')art.append(element('small','','Расположение не отмечено. См. источник.'));
        d.append(art);
      }
    };
    d.ontoggle=populate;
    if(old)old.replaceWith(d);else before.after(d);
    if(d.open)populate();
    if(!panel.querySelector('.press-game')){
      const copy=element('small','press-game','В игре сегодня');d.after(copy);
      const s=root.zkCortegeSchedule?.();
      if(s)copy.after(element('div','press-convoy',s));
    }
  }
  function draw(toS,z){
    hits.length=0;
    if(!rows.length||stale()||scene!=='city')return;
    if(world!==mapped)mapRows();
    const t=now();
    for(const e of rows){
      const p=e.place,focus=e.id===selected;
      if(!p||e.until<=t||(!focus&&e.kind!=='crash'&&e.kind!=='traffic'))continue;
      const [x,y]=toS(p.x,p.y);
      if(x<0||y<0||x>W||y>H)continue;
      ctx.save();
      if(p.roads){
        ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='rgba(209,100,25,.52)';ctx.lineWidth=Math.min(16,Math.max(4,7*z));ctx.beginPath();
        for(const r of p.roads){
          let first=true;
          for(const i of r.p){const node=world.nodes[i];if(!node)continue;
            const [a,b]=toS(node[0],node[1]);if(first)ctx.moveTo(a,b);else ctx.lineTo(a,b);first=false;}
        }
        ctx.stroke();
      }
      const label='СМИ · '+categories[e.kind]+(p.roads?' · улица':'');
      ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      const w=ctx.measureText(label).width+22,sx=Math.max(w/2+6,Math.min(W-w/2-6,x)),sy=Math.max(46,y-34);
      if(!hits.some(h=>Math.abs(h.x-sx)<w&&Math.abs(h.y-sy)<40)){
        ctx.fillStyle='#132c2e';ctx.strokeStyle='#ffd084';ctx.lineWidth=2;
        rrect(ctx,sx-w/2,sy-15,w,30,13);ctx.fill();ctx.stroke();
        ctx.fillStyle='#ffdb9a';ctx.fillText(label,sx,sy);
        hits.push({x:sx,y:sy,w,id:e.id});
      }
      ctx.restore();
    }
  }
  function tap(x,y){
    const hit=hits.find(h=>Math.abs(h.x-x)<h.w/2&&Math.abs(h.y-y)<=20);
    if(!hit||stale()||!rows.some(e=>e.id===hit.id&&e.until>now()))return false;
    root.cityPhone.open('feed');
    if(drawer){drawer.open=true;drawer.ontoggle();drawer.querySelector('[data-press="'+hit.id+'"]')?.scrollIntoView({block:'nearest'});}
    return true;
  }
  root.cityBrief={apply,paint,draw,tap,topic,reply};
})(typeof window==='undefined'?globalThis:window);
