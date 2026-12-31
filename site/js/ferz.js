// Ферзь — хан на чёрном Урусе, номера ХАН 999. Живёт своим днём: дом на Федосеевской,
// дорогие столы, бары, клубы и прогулки. Охрана рядом. Сам подходит поговорить.
// Статус игрока (свой Урус) — player.ferzTill, покупка как раньше.
const FERZ_PRICE=500; // настоящих ₽ в сутки
function ferzUnlimited(){return ferzOn();}
function ferzLacks(price){return !ferzOn()&&(player.money||0)<price;}
function ferzCharge(price){if(ferzOn())return 0;player.money-=price;return price;}
const FERZ={car:null,man:null,guards:[],memory:[],lifeNode:-1,goalKey:'',parked:false,arrived:false,approach:null,remote:null,serverAt:0,greetId:0,warnAt:0,warnEvent:0,homeXY:null,localBucket:-1};
function ferzOn(){return !!(player&&player.ferzTill&&player.ferzTill>Date.now());}
function ferzGrant(ms){player.ferzTill=Date.now()+Math.max(60000,ms||86400000);if(typeof saveState==='function')saveState();return player.ferzTill;}
function ferzLife(){return globalThis.FerzLife||null;}
function ferzNow(){return Date.now()+(typeof clockOff==='number'?clockOff:0);}
function ferzAura(x,y,r){if(typeof ctx==='undefined'||!Number.isFinite(x)||!Number.isFinite(y))return;
  const pulse=0.72+0.28*Math.sin((typeof performance!=='undefined'?performance.now():0)/480);
  ctx.save();
  const g=ctx.createRadialGradient(x,y,r*0.15,x,y,r);
  g.addColorStop(0,`rgba(255,210,70,${0.72*pulse})`);
  g.addColorStop(0.35,`rgba(255,186,40,${0.38*pulse})`);
  g.addColorStop(1,'rgba(255,186,40,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.restore();}
function ferzEscorts(c){if(!c||c!==FERZ.car||FERZ.man||(c.speed||0)<0.8||typeof drawCarSprite!=='function')return;
  const hx=c.hx||1,hy=c.hy||0,t=typeof performance!=='undefined'?performance.now():0;
  drawCarSprite(c.x-hx*7+hy*2.4,c.y-hy*7-hx*2.4,hx,hy,4.6,1.9,'#1a1a1a','car',t,{roll:c.speed||0});
  drawCarSprite(c.x-hx*12-hy*2.2,c.y-hy*12+hx*2.2,hx,hy,4.4,1.85,'#101010','car',t,{roll:c.speed||0});}
function ferzMark(c){if(!c)return;ferzEscorts(c);ctx.save();ctx.translate(c.x,c.y);
  ctx.strokeStyle='rgba(255,196,40,.95)';ctx.lineWidth=0.55;ctx.beginPath();ctx.arc(0,0,3.4,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='rgba(255,230,140,.8)';ctx.lineWidth=0.22;ctx.beginPath();ctx.arc(0,0,4.3,0,Math.PI*2);ctx.stroke();
  ctx.rotate(Math.atan2(c.hy||0,c.hx||1));
  ctx.fillStyle='#C6A15B';ctx.fillRect(-1.15,-(c.wid||2)/2-0.22,2.3,0.16);
  ctx.fillStyle='#F4C542';rrect(ctx,-1.35,-0.38,2.7,0.62,0.1);ctx.fill();
  ctx.fillStyle='#1A1408';ctx.font='700 0.38px "IBM Plex Sans",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(c.plate||'ХАН 999',0,-0.07);
  ctx.restore();
  if(typeof cam==='undefined'||typeof W==='undefined')return;
  const z=cam.z||1,sx=(c.x-cam.x)*z+W/2,sy=(c.y-cam.y)*z+H/2-22;
  if(sx<-50||sy<-20||sx>W+50||sy>H+20)return;
  ctx.save();ctx.setTransform(typeof DPR!=='undefined'?DPR:1,0,0,typeof DPR!=='undefined'?DPR:1,0,0);
  ctx.font='700 12px "IBM Plex Sans",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const tw=ctx.measureText('ФЕРЗЬ').width;ctx.fillStyle='rgba(28,20,6,.9)';rrect(ctx,sx-tw/2-8,sy-9,tw+16,18,8);ctx.fill();
  ctx.fillStyle='#F4C542';ctx.fillText('ФЕРЗЬ',sx,sy);ctx.restore();}
function ferzSame(a,b){const n=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[«»"'’.,!?·]/g,'').replace(/\s+/g,' ').trim();
  const x=n(a),y=n(b);return !!x&&!!y&&(x===y||x.includes(y)||y.includes(x));}
function ferzHomeXY(place){if(FERZ.homeXY)return FERZ.homeXY;
  const xy=typeof llToXY==='function'?llToXY(place.ll):[0,0];let best=null,bd=700;
  if(world&&world.roads&&world.nodes)for(const r of world.roads){if(!r||!/федосеев/i.test(r.n||''))continue;
    for(const i of r.p||[]){const p=world.nodes[i];if(!p)continue;const d=dist(p[0],p[1],xy[0],xy[1]);if(d<bd){bd=d;best=p;}}}
  FERZ.homeXY=best?[best[0],best[1]]:xy;return FERZ.homeXY;}
function ferzPlaceXY(place){if(!place)return [player.x,player.y];if(place.kind==='home')return ferzHomeXY(place);return typeof llToXY==='function'?llToXY(place.ll):[player.x,player.y];}
function ferzNode(x,y){if(typeof nearestNode!=='function'||!world)return -1;let n=nearestNode(x,y,world.carAdj,180);if(n<0)n=nearestNode(x,y,world.carAdj,480);return n;}
function ferzApproachMine(ap){if(!ap||ap.until<Date.now())return false;if(ap.id==='local')return true;const id=typeof myPid==='function'?myPid():'';return !!id&&id===ap.id;}
function ferzTalkOpen(){const ap=FERZ.approach,w=FERZ.man;if(!w||!ferzApproachMine(ap))return false;return dist(w.x,w.y,player.x,player.y)<14;}
function ferzPersona(){const p=typeof makePersona==='function'?makePersona('resident'):{name:'Ферзь',clothes:'#141414',skin:'#E8C4A0',hair:'#111',memory:[],pants:'#111',hairStyle:0};
  p.name='Ферзь';p.age=34;p.female=false;p.job='казанский хан, Урус ХАН 999';p.clothes='#141414';p.pants='#1A1408';p.hair='#111';p.hairStyle=0;
  p.ferz=true;p.mood='отличное';p.trait='авторитетный, расслабленный, щедрый на понты';
  p.trait='расслабленный, щедрый, весёлый, кайфует по жизни';
  p.ctx='Ты Ферзь, казанский хан. Дом на Федосеевской, 36. Ты кайфуешь по жизни и делаешь что хочешь: рестораны, чайханы, бары, лаунжи, клубы — у тебя безлимит на всё. Охрана рядом и не пускает вплотную, но написать тебе может любой, и ты отвечаешь охотно и по-доброму. Коротко, по-казански, без мата и угроз. Не обещай идти за собеседником и не зови к себе.';
  p.lines=['Слушаю, дорогой. Как настроение?','Пиши, я как раз отдыхаю.','ХАН 999 на связи. Что нового?','Нормально сидим.','Кайфую потихоньку. А ты как?'];
  p.memory=FERZ.memory;return p;}
function ferzGuardPersona(i){const p=typeof makePersona==='function'?makePersona('guard'):{name:'Охрана',clothes:'#141414',memory:[],pants:'#111'};
  p.name='Охрана';p.age=28+i;p.female=false;p.job='охрана Ферзя';p.clothes='#141414';p.pants='#111';p.hair='#111';p.hairStyle=0;p.role='guard';return p;}
function ferzBoot(){if(FERZ.car&&cars.includes(FERZ.car)&&!FERZ.car.crashed)return;
  if(FERZ.car){const i=cars.indexOf(FERZ.car);if(i>=0)cars.splice(i,1);}FERZ.car=null;
  const place=FERZ.slot&&FERZ.slot.place;const xy=place?ferzPlaceXY(place):[player.x,player.y];
  const n=ferzNode(xy[0],xy[1]);if(n<0||typeof Car!=='function')return;
  const c=new Car('car',n);c.ferz=true;c.keep=true;c.color='#141414';c.len=5.15;c.wid=2.15;c.vmax=18;c.plate='ХАН 999';c.who='Ферзь';c.ttl=1e9;
  cars.push(c);FERZ.car=c;FERZ.goalKey='';}
function ferzDismissFoot(){if(FERZ.man){const i=walkers.indexOf(FERZ.man);if(i>=0)walkers.splice(i,1);}FERZ.man=null;
  for(const g of FERZ.guards){const i=walkers.indexOf(g);if(i>=0)walkers.splice(i,1);}FERZ.guards=[];}
function ferzFormation(x,y,hx,hy,n){if(typeof Walker!=='function'||typeof nearestNode!=='function')return;
  const offs=[[2.3,1.5],[-2.15,1.65],[0.15,-2.45]];
  while(FERZ.guards.length<n){const node=nearestNode(x,y,world.pedAdj,80);if(node<0)return;
    const w=new Walker('guard',node);w.keep=true;w.ferzGuard=true;w.state='companion';w.p=ferzGuardPersona(FERZ.guards.length);w.ttl=1e9;
    walkers.push(w);FERZ.guards.push(w);}
  while(FERZ.guards.length>n){const w=FERZ.guards.pop();const i=walkers.indexOf(w);if(i>=0)walkers.splice(i,1);}
  FERZ.guards.forEach((w,i)=>{if(!walkers.includes(w))return;const o=offs[i]||offs[0];
    const gx=x+hx*o[0]-hy*o[1],gy=y+hy*o[0]+hx*o[1];
    w.x=gx;w.y=gy;w.hx=hx;w.hy=hy;w.state='companion';w.path=null;w.keep=true;});}
function ferzEnsureMan(c){if(FERZ.man&&walkers.includes(FERZ.man))return;
  const node=typeof nearestNode==='function'?nearestNode(c.x,c.y,world.pedAdj,80):-1;if(node<0||typeof Walker!=='function')return;
  const w=new Walker('resident',node);w.p=ferzPersona();w.ferzMan=true;w.keep=true;w.x=c.x-(c.hy||0)*2.6;w.y=c.y+(c.hx||1)*2.6;w.hx=-(c.hy||0);w.hy=c.hx||1;
  walkers.push(w);FERZ.man=w;}
function ferzWalkTo(w,x,y){if(!w||typeof nearestNode!=='function'||typeof requestPath!=='function')return;
  const g=nearestNode(x,y,world.pedAdj,90),s=nearestNode(w.x,w.y,world.pedAdj,50);
  if(s>=0)w.node=s;if(g<0||s<0){w.state='idle';w.ttl=4;return;}
  w.state='routing';requestPath(w,world.pedAdj,s,g,pedCost,path=>{if(FERZ.man!==w)return;if(!path||path.length<2){w.state='idle';w.ttl=2;return;}w.path=path;w.seg=0;w.t=0;w.state='walk';});}
function ferzMaybeGreet(w){const ap=FERZ.approach;if(!ap||!ap.line||!ferzApproachMine(ap)||FERZ.greetId===ap.until)return;
  if(dist(w.x,w.y,player.x,player.y)>9)return;FERZ.greetId=ap.until;
  w.say={t:ap.line,ttl:8};addEvent('Ферзь: '+ap.line,'say');w.p.memory.push({role:'assistant',content:ap.line});
  if(typeof openChat==='function'&&!player.busy)openChat(w);}
function ferzManGo(x,y){const w=FERZ.man;if(!w)return;
  if(dist(w.x,w.y,x,y)<6){w.state='companion';w.path=null;ferzMaybeGreet(w);return;}
  const key=Math.round(x/8)+','+Math.round(y/8);
  if(w._ferzTo===key&&(w.state==='walk'||w.state==='routing'))return;
  w._ferzTo=key;ferzWalkTo(w,x,y);}
function ferzSyncPlan(){const Life=ferzLife();if(!Life)return;
  let s=Life.slot(ferzNow());
  const remote=FERZ.remote&&FERZ.remote.plan;
  if(remote&&remote.until>Date.now()){const p=Life.place(remote.id);if(p&&s.kind!=='home'&&(Life.leisure?Life.leisure(p):p.kind===s.kind||p.kind===s.place.kind))s=Object.assign({},s,{place:p,kind:p.kind,src:remote.src||'llm',until:remote.until});}
  if(FERZ.slot&&FERZ.slot.place&&s.place&&FERZ.slot.place.id!==s.place.id){FERZ.arrived=false;FERZ.parked=false;FERZ.goalKey='';}
  FERZ.slot=s;}
function ferzSyncApproach(){const Life=ferzLife();if(!Life)return;
  if(FERZ.debugUntil>Date.now()&&FERZ.approach&&FERZ.approach.id==='local'&&FERZ.approach.until>Date.now())return;
  const remote=FERZ.remote&&FERZ.remote.approach;
  if(FERZ.serverAt&&Date.now()-FERZ.serverAt<90000){FERZ.approach=remote&&remote.until>Date.now()?remote:null;return;}
  if(FERZ.approach&&FERZ.approach.id==='local'&&FERZ.approach.until>Date.now())return;
  const slot=FERZ.slot;if(!slot||!slot.place)return;
  const xy=ferzPlaceXY(slot.place);
  if(dist(xy[0],xy[1],player.x,player.y)>Life.BUDGET.approachNearM)return;
  const bucket=Math.floor(Date.now()/Life.BUDGET.greetMinGapMs);
  if(FERZ.localBucket===bucket)return;FERZ.localBucket=bucket;
  if(Life.hash(bucket+'|'+(player.name||'guest'))%5!==0)return;
  FERZ.approach={id:'local',x:player.x,y:player.y,until:Date.now()+Life.BUDGET.approachHoldMs,line:Life.line(bucket+'|'+(player.name||'')),name:player.name||''};
  FERZ.greetId=0;}
function ferzTarget(){const slot=FERZ.slot;if(!slot||!slot.place)return null;
  const ap=FERZ.approach;
  if(ap&&ap.until>Date.now()){
    if(ferzApproachMine(ap))return {x:player.x,y:player.y,kind:'talk',place:slot.place};
    if(Number.isFinite(+ap.x)&&Number.isFinite(+ap.y))return {x:+ap.x,y:+ap.y,kind:'talk',place:slot.place};
  }
  const xy=ferzPlaceXY(slot.place);return {x:xy[0],y:xy[1],kind:slot.place.kind,place:slot.place};}
function ferzCruise(tgt){const c=FERZ.car;if(!c)return;
  const talk=tgt.kind==='talk',indoors=tgt.kind==='eat'||tgt.kind==='bar'||tgt.kind==='club';
  const n=ferzNode(tgt.x,tgt.y);FERZ.lifeNode=n;
  const playerFar=dist(c.x,c.y,player.x,player.y)>1100&&dist(tgt.x,tgt.y,player.x,player.y)>1100&&!talk;
  if(playerFar&&n>=0){const p=world.nodes[n];c.node=n;c.x=p[0];c.y=p[1];c.path=null;c.speed=0;c.state='idle';c.ttl=1e9;FERZ.goalKey='';}
  const atNode=n>=0&&world.nodes[n]&&dist(c.x,c.y,world.nodes[n][0],world.nodes[n][1])<28;
  const parked=(dist(c.x,c.y,tgt.x,tgt.y)<36||atNode)&&(c.speed||0)<1.2&&c.state!=='drive'&&c.state!=='routing';
  if(parked){c.path=null;c.speed=0;c.state='idle';c.ttl=1e9;FERZ.parked=true;if(indoors&&!talk)FERZ.arrived=true;return;}
  FERZ.parked=false;if(indoors&&!talk)FERZ.arrived=false;
  if(n<0)return;
  const key=n+':'+tgt.kind;
  if(FERZ.goalKey===key&&(c.state==='drive'||c.state==='routing'))return;
  FERZ.goalKey=key;c.ttl=1e9;try{c.newGoal(n);}catch(e){}}
function ferzOnFoot(tgt){const indoors=tgt.kind==='eat'||tgt.kind==='bar'||tgt.kind==='club';const c=FERZ.car;
  if(!FERZ.parked){ferzDismissFoot();return;}
  if(indoors&&tgt.kind!=='talk'){if(FERZ.man){const i=walkers.indexOf(FERZ.man);if(i>=0)walkers.splice(i,1);FERZ.man=null;}ferzFormation(c.x,c.y,c.hx||1,c.hy||0,3);return;}
  ferzEnsureMan(c);ferzManGo(tgt.x,tgt.y);if(FERZ.man)ferzFormation(FERZ.man.x,FERZ.man.y,FERZ.man.hx||c.hx||1,FERZ.man.hy||c.hy||0,3);}
function ferzSeat(it){const table=(it.furn||[]).find(f=>f.spot==='table');if(table)return {x:table.x,y:Math.max(1.2,table.y-0.9)};return {x:Math.min(it.w-2,4.2),y:Math.min(it.h-2,5)};}
function ferzRoomNpc(x,y,man){const p=man?ferzPersona():ferzGuardPersona(1);
  return {p,x,y,hx:0,hy:1,seated:!!man,phase:0,role:man?'resident':'guard',isInterior:true,state:'idle',memory:p.memory,ferzMan:!!man,ferzGuard:!man};}
function ferzSyncInside(){if(typeof scene==='undefined'||scene!=='interior'||!interior||!interior.npcs)return;
  const slot=FERZ.slot;const show=!!(slot&&FERZ.arrived&&slot.place&&/^(eat|bar|club)$/.test(slot.kind)&&ferzSame(interior.name,slot.place.name));
  if(!show){if(interior.npcs.some(n=>n.ferzMan||n.ferzGuard))interior.npcs=interior.npcs.filter(n=>!n.ferzMan&&!n.ferzGuard);return;}
  if(interior.npcs.some(n=>n.ferzMan))return;
  const seat=ferzSeat(interior);interior.npcs.push(ferzRoomNpc(seat.x,seat.y,true));
  interior.npcs.push(ferzRoomNpc(seat.x+1.35,seat.y+0.35,false));
  interior.npcs.push(ferzRoomNpc(seat.x-1.25,seat.y+0.5,false));}
function ferzAnchor(){const Life=ferzLife();if(!Life)return null;
  if(FERZ.man&&walkers.includes(FERZ.man))return {x:FERZ.man.x,y:FERZ.man.y,r:ferzTalkOpen()?Life.BUDGET.talkM:Life.BUDGET.barrierM};
  if(FERZ.parked&&FERZ.car)return {x:FERZ.car.x,y:FERZ.car.y,r:4.6};
  return null;}
function ferzWarn(){const Life=ferzLife();if(!Life||typeof setHint!=='function')return;const t=Date.now();
  if(FERZ.warnAt&&t-FERZ.warnAt<8000)return;FERZ.warnAt=t;setHint('Охрана: '+Life.GUARD);
  const g=FERZ.guards&&FERZ.guards[0];if(g)g.say={t:Life.GUARD,ttl:4};
  if(!FERZ.warnEvent||t-FERZ.warnEvent>45000){FERZ.warnEvent=t;if(typeof addEvent==='function')addEvent('Охрана: '+Life.GUARD,'say');}}
function ferzBarrierCity(){if(typeof scene!=='undefined'&&scene!=='city')return;if(!player||player.bus||player.state==='hurt')return;
  const Life=ferzLife(),g=ferzAnchor();if(!Life||!g)return;
  const moved=Life.pushOut(player.x,player.y,g.x,g.y,g.r);if(!moved)return;
  if(typeof inBuilding==='function'&&inBuilding(moved.x,moved.y))return;
  if(player.vehicle){player.vehicle.x=moved.x;player.vehicle.y=moved.y;player.vehicle.speed=0;player.vehicle.auto=null;}
  player.x=moved.x;player.y=moved.y;player.waypoints=null;ferzWarn();}
function ferzBarrierInside(){if(typeof scene==='undefined'||scene!=='interior'||!interior)return;
  const Life=ferzLife();const man=(interior.npcs||[]).find(n=>n.ferzMan);if(!Life||!man)return;
  const r=ferzTalkOpen()?Life.BUDGET.interiorTalk:Life.BUDGET.interiorBarrier;
  const moved=Life.pushOut(player.ix,player.iy,man.x,man.y,r);if(!moved)return;
  player.ix=moved.x;player.iy=moved.y;player.iwp=null;ferzWarn();}
function ferzPin(){if(typeof mark!=='function')return;const slot=FERZ.slot,w=FERZ.man,c=FERZ.car;
  let x,y;if(w){x=w.x;y=w.y;}else if(FERZ.arrived&&slot&&slot.place){const xy=ferzPlaceXY(slot.place);x=xy[0];y=xy[1];}else if(c){x=c.x;y=c.y;}else return;
  const where=slot&&slot.place?slot.place.name:'ХАН 999';
  mark(null,'ferz',x,y,'👑',w?'Ферзь · '+where:'Ферзь · ХАН 999',{arrow:true,color:'#C6A15B'});}
function ferzHi(){const c=FERZ.car;if(!c||FERZ.hi)return;const x=FERZ.man?FERZ.man.x:c.x,y=FERZ.man?FERZ.man.y:c.y;
  if(dist(x,y,player.x,player.y)<300){FERZ.hi=1;addEvent('Ферзь в городе: чёрный Урус, номера ХАН 999. Охрана рядом — сам не подходи.','say');}}
function ferzPoll(){if(typeof Net==='undefined'||(Net.mode!=='ws'&&Net.mode!=='http')||typeof fetch!=='function')return;
  fetch('api.php?a=ferz',{cache:'no-store'}).then(r=>r.json()).then(j=>{if(!j||!j.ok||!j.plan)return;FERZ.serverAt=Date.now();FERZ.remote=j;}).catch(()=>{});}
function ferzTick(){try{ferzPlayerRide();}catch(e){}
  if(typeof world==='undefined'||!world||!world.carNodes)return;
  ferzSyncPlan();ferzSyncApproach();ferzBoot();if(!FERZ.car)return;
  const tgt=ferzTarget();if(!tgt)return;
  ferzCruise(tgt);
  if(typeof scene!=='undefined'&&scene==='interior'){ferzSyncInside();ferzChatRange();return;}
  ferzOnFoot(tgt);ferzPin();ferzHi();ferzChatRange();}
function ferzChatRange(){if(typeof chatNpc==='undefined'||!chatNpc||!(chatNpc.ferzMan||(chatNpc.p&&chatNpc.p.ferz)))return;
  // Написали Ферзю издалека — это переписка: Урус может уехать, разговор не обрываем.
  if(FERZ.chatFar)return;
  const near=scene==='interior'?dist(chatNpc.x,chatNpc.y,player.ix,player.iy)<3.2:!!(FERZ.man&&dist(FERZ.man.x,FERZ.man.y,player.x,player.y)<12);
  if(!near&&typeof closeChat==='function')closeChat();}
function ferzPlayerAction(){if(!ferzOn()||!player.vehicle||player.vehicle.kind!=='own')return null;
  let best=null,bd=7;for(const w of walkers){if(!w.p||!w.p.female||w.p.age<21||w.p.age>36||w.ferzRide||w.ferzMan||w.ferzGuard||w.state==='hurt')continue;const d=dist(w.x,w.y,player.x,player.y);if(d<bd){bd=d;best=w;}}
  if(!best)return null;const name=best.p.name.split(' ')[0];
  return {label:`Прокатить ${name}`,run:()=>{best.ferzRide=true;best.state='companion';FERZ.playerGuest=best;FERZ.playerT=0;addEvent(`${best.p.name} садится к вам. Номера ХАН 999.`,'say');}};}
function ferzPlayerRide(){const w=FERZ.playerGuest;if(!w)return;FERZ.playerT=(FERZ.playerT||0)+1;
  if(!player.vehicle||!ferzOn()||FERZ.playerT>40){w.ferzRide=false;if(w.state==='companion')w.state='idle';w.x=player.x+2;w.y=player.y;const t='Спасибо, что прокатил.';w.say={t,ttl:5};addEvent(`${w.p.name}: ${t}`,'say');FERZ.playerGuest=null;return;}
  w.x=player.x-(player.hy||0)*0.2;w.y=player.y+(player.hx||0)*0.2;w.state='companion';}
// Написать Ферзю можно в любой момент с разумной дистанции: охрана по-прежнему не пускает вплотную.
const FERZ_WRITE_M=60,FERZ_WRITE_IN=9;
function ferzInsideMan(){return typeof scene!=='undefined'&&scene==='interior'&&interior&&interior.npcs?interior.npcs.find(n=>n.ferzMan)||null:null;}
function ferzWhere(){
  if(typeof scene!=='undefined'&&scene==='interior'){const m=ferzInsideMan();return m?{x:m.x,y:m.y,inside:true}:null;}
  if(FERZ.man&&walkers.includes(FERZ.man))return {x:FERZ.man.x,y:FERZ.man.y};
  if(FERZ.car&&cars.includes(FERZ.car))return {x:FERZ.car.x,y:FERZ.car.y};
  const slot=FERZ.slot;if(slot&&slot.place){const xy=ferzPlaceXY(slot.place);return {x:xy[0],y:xy[1]};}
  return null;}
function ferzWriteDist(){const at=ferzWhere();if(!at||!player)return Infinity;
  if(at.inside)return dist(at.x,at.y,player.ix,player.iy);
  return dist(at.x,at.y,player.x,player.y);}
function ferzCanWrite(){const at=ferzWhere();if(!at)return false;return ferzWriteDist()<=(at.inside?FERZ_WRITE_IN:FERZ_WRITE_M);}
function ferzProxy(){if(!FERZ.proxy){const p=ferzPersona();FERZ.proxy={p,x:player.x,y:player.y,hx:0,hy:1,ferzMan:true,ferzProxy:true,state:'idle',memory:p.memory,ttl:1e9};}
  const at=ferzWhere();if(at){FERZ.proxy.x=at.x;FERZ.proxy.y=at.y;}FERZ.proxy.p.memory=FERZ.memory;FERZ.proxy.memory=FERZ.memory;return FERZ.proxy;}
function ferzChatBody(){if(typeof scene!=='undefined'&&scene==='interior'){const m=ferzInsideMan();if(m)return m;}
  if(FERZ.man&&walkers.includes(FERZ.man))return FERZ.man;
  return ferzProxy();}
function ferzOpenTalk(){const w=ferzChatBody();if(!w||typeof openChat!=='function')return;
  FERZ.chatFar=true;if(typeof hideLook==='function')hideLook();openChat(w);}
function ferzWrite(){if(!player||player.busy)return;if(!ferzCanWrite()){if(typeof setHint==='function')setHint('Ферзь далеко. Подойдите ближе к его Урусу или к заведению, где он сейчас, — и можно написать.');return;}
  ferzOpenTalk();}
// Подсказка о Ферзе при наведении (мышь) и краткая справка в шапке чата (тап на телефоне).
function ferzDoing(){const slot=FERZ.slot,place=slot&&slot.place,ap=FERZ.approach;
  if(ap&&ap.until>Date.now())return ferzApproachMine(ap)?'подъехал поговорить с вами':'подъехал к игроку поболтать';
  if(!place)return 'катается по Казани на своём Урусе';
  const n='«'+place.name+'»';
  if(place.kind==='home')return FERZ.parked?'дома, на Федосеевской, 36':'едет домой на Федосеевскую, 36';
  if(slot.kind==='walk'||place.kind==='walk')return FERZ.parked?'гуляет: '+place.name:'едет гулять: '+place.name;
  if(FERZ.arrived)return 'отдыхает и кутит в '+n+(slot.src==='llm'?' — выбрал сам':'');
  if(FERZ.parked)return 'остановился у '+n;
  return 'едет кутить в '+n+(slot.src==='llm'?' — выбрал сам':'');}
function ferzGuardCount(){let n=(FERZ.guards||[]).filter(g=>walkers.includes(g)).length;
  if(!n&&typeof scene!=='undefined'&&scene==='interior'&&interior&&interior.npcs)n=interior.npcs.filter(x=>x.ferzGuard).length;
  return n||3;}
function ferzInfoLines(guard){const lines=['👑 Ферзь — хозяин города','Чёрный Урус ХАН 999 · кайфует по жизни, безлимит на все заведения'];
  lines.push('Сейчас: '+ferzDoing());
  lines.push(guard?'Это его охрана ('+ferzGuardCount()+' чел.) — вплотную не подпускает':'Охрана рядом: '+ferzGuardCount()+' чел., вплотную не подпускает');
  const can=typeof ferzCanWrite==='function'&&ferzCanWrite();
  lines.push(can?'Нажмите — «Написать Ферзю»':'Подойдите ближе (до '+FERZ_WRITE_M+' м) — и можно написать Ферзю');
  return lines;}
function ferzLook(wx,wy){if(typeof scene==='undefined'||scene!=='city')return '';
  const z=typeof cam!=='undefined'&&cam.z||1,hit=Math.max(3,22/z);let best=Infinity,guard=false;
  if(FERZ.man&&walkers.includes(FERZ.man))best=Math.min(best,dist(FERZ.man.x,FERZ.man.y,wx,wy));
  if(FERZ.car&&cars.includes(FERZ.car))best=Math.min(best,dist(FERZ.car.x,FERZ.car.y,wx,wy)-1.5);
  for(const g of FERZ.guards||[])if(walkers.includes(g)){const d=dist(g.x,g.y,wx,wy);if(d<best){best=d;guard=true;}}
  const slot=FERZ.slot;
  if(FERZ.arrived&&slot&&slot.place&&/^(eat|bar|club)$/.test(slot.kind)){const xy=ferzPlaceXY(slot.place);best=Math.min(best,dist(xy[0],xy[1],wx,wy));}
  if(!(best<hit))return '';
  try{return ferzInfoLines(guard).join('\n');}catch(e){return '👑 Ферзь — хозяин города';}}
// Другие модули (движок заданий и т.п.) оборачивают openChat позже, поэтому справку в шапке
// поддерживаем, пока открыт чат с Ферзём, а обёртку подсказки проверяем раз в секунду.
function ferzChatHeadWatch(){const m=document.getElementById('chatModal');if(!m||m.hidden)return;
  if(typeof chatNpc==='undefined'||!chatNpc)return;ferzChatHead(chatNpc);
  const look=document.getElementById('look');if(look&&!look.hidden&&typeof hideLook==='function')hideLook();}
function ferzEnsureLook(){if(typeof lookText!=='function'||lookText._ferz)return;const l0=lookText;
  const lw=function(wx,wy){try{const t=ferzLook(wx,wy);if(t)return t;}catch(e){}return l0.apply(this,arguments);};lw._ferz=1;lookText=lw;window.lookText=lw;}
function ferzChatHead(w){if(!w||!(w.ferzMan||w.ferzProxy||(w.p&&w.p.ferz)))return;
  const el=document.getElementById('npcJob');if(!el)return;
  try{el.textContent='👑 Хозяин города · Урус ХАН 999 · сейчас: '+ferzDoing()+' · охрана рядом';}catch(e){}}
function ferzTap(wx,wy){if(typeof scene==='undefined'||scene!=='city'||!player||player.busy)return false;
  const z=typeof cam!=='undefined'&&cam.z||1,hit=Math.max(3,22/z);
  let best=Infinity;
  if(FERZ.man&&walkers.includes(FERZ.man))best=Math.min(best,dist(FERZ.man.x,FERZ.man.y,wx,wy));
  if(FERZ.car&&cars.includes(FERZ.car))best=Math.min(best,dist(FERZ.car.x,FERZ.car.y,wx,wy)-1.5);
  for(const g of FERZ.guards||[])if(walkers.includes(g))best=Math.min(best,dist(g.x,g.y,wx,wy));
  const slot=FERZ.slot;
  if(FERZ.arrived&&slot&&slot.place&&/^(eat|bar|club)$/.test(slot.kind)){const xy=ferzPlaceXY(slot.place);best=Math.min(best,dist(xy[0],xy[1],wx,wy));}
  if(!(best<hit))return false;
  if(!ferzCanWrite()){if(typeof setHint==='function')setHint('👑 Ферзь далеко. Подойдите ближе — и можно ему написать.');
    // Далеко — чат не открыть, поэтому показываем справку о Ферзе той же подсказкой, что при наведении.
    if(typeof showLook==='function'&&typeof cam!=='undefined'){const sx=(wx-cam.x)*cam.z+innerWidth/2,sy=(wy-cam.y)*cam.z+innerHeight/2;try{showLook(sx,sy,4000);}catch(e){}}
    return true;}
  ferzOpenTalk();return true;}
function ferzTapInside(x,y){if(typeof scene==='undefined'||scene!=='interior'||!player||player.busy)return false;
  const m=ferzInsideMan();if(!m)return false;
  let best=dist(m.x,m.y,x,y);for(const n of interior.npcs)if(n.ferzGuard)best=Math.min(best,dist(n.x,n.y,x,y));
  if(!(best<1.1))return false;ferzOpenTalk();return true;}
function ferzAction(){if(typeof scene==='undefined'||player.busy)return null;
  if(scene!=='city'&&scene!=='interior')return null;
  const at=ferzWhere();if(!at)return null;const d=ferzWriteDist();
  if(d>(at.inside?FERZ_WRITE_IN:FERZ_WRITE_M))return null;
  const mine=ferzApproachMine(FERZ.approach)&&(at.inside?d<3:d<12);
  return {d,label:mine?'Ответить Ферзю':'Написать Ферзю',run:ferzOpenTalk};}
function ferzCard(){const on=ferzOn();const left=on?Math.max(1,Math.round((player.ferzTill-Date.now())/3600000))+' ч':'не куплен';
  const text=on?`Статус ваш ещё ${left}. Безлимит на всё в игре: покупки в барах, ресторанах и магазинах не списывают игровые деньги. Чёрный Урус, номера ХАН 999, пробки объезжаете. Девушки рядом могут попросить прокатить.`
    :'500 ₽ в сутки. Безлимит на всё в игре: бары, рестораны, магазины и другие покупки — игровые деньги не списываются. Свой чёрный Урус, номера ХАН 999, пробки не ваши. Девушки сами просят прокатить — или вы зовёте.';
  const choices=[{t:'Понятно',run:()=>{}}];
  if(!on)choices.unshift({t:'Стать Ферзем · 500 ₽',primary:true,run:()=>{
    if(typeof payResume==='function'){payResume();const s=document.getElementById('shopSum');if(s){s.value=String(FERZ_PRICE);s.dispatchEvent(new Event('input'));}}
    else setHint('Пополнение откроется в меню.');
  }});
  if(typeof sitCard==='function')sitCard({icon:'👑',title:'Статус Ферзя',text,ttl:0,choices});
  else setHint(text);}
setTimeout(()=>{
  if(typeof lookText==='function'&&!lookText._ferz){const l0=lookText;const lw=function(wx,wy){try{const t=ferzLook(wx,wy);if(t)return t;}catch(e){}return l0.apply(this,arguments);};lw._ferz=1;lookText=lw;window.lookText=lw;}
  if(typeof openChat==='function'&&!openChat._ferzHead){const o0=openChat;const ow=function(w){const r=o0.apply(this,arguments);try{ferzChatHead(w);}catch(e){}return r;};ow._ferzHead=1;openChat=ow;window.openChat=ow;}
  if(typeof findAction==='function'&&!findAction.ferzLife){const prev=findAction;
    const wrapped=function(){const ride=ferzPlayerAction();if(ride)return ride;const a=prev();
      if(a&&a.at&&(a.at.ferzGuard||a.at.ferzMan)){const talk=ferzAction();if(talk)return talk;return {d:a.d,label:'Охрана',run:ferzWarn};}
      const talk=ferzAction();if(talk&&(!a||talk.d<=(a.d==null?99:a.d)))return talk;return a||talk;};
    wrapped.ferzLife=1;findAction=wrapped;window.findAction=wrapped;}
  if(typeof updatePlayer==='function'&&!updatePlayer._ferzLife){const prev=updatePlayer;
    updatePlayer=function(dt){const r=prev.apply(this,arguments);try{ferzBarrierCity();}catch(e){}return r;};
    updatePlayer._ferzLife=1;window.updatePlayer=updatePlayer;}
  if(typeof updateInterior==='function'&&!updateInterior._ferzLife){const prev=updateInterior;
    updateInterior=function(dt){const r=prev.apply(this,arguments);try{ferzBarrierInside();}catch(e){}return r;};
    updateInterior._ferzLife=1;window.updateInterior=updateInterior;}
  if(typeof enterInterior==='function'&&!enterInterior._ferzLife){const prev=enterInterior;
    enterInterior=function(src){const r=prev.apply(this,arguments);try{ferzSyncInside();}catch(e){}return r;};
    enterInterior._ferzLife=1;window.enterInterior=enterInterior;}
  if(typeof npcTurnAction==='function'&&!npcTurnAction._ferzLife){const prev=npcTurnAction;
    npcTurnAction=function(w,text,act){if(w&&(w.ferzMan||(w.p&&w.p.ferz))){const neutered=act?Object.assign({},act,{action:'none',place:''}):act;return prev.call(this,w,text,neutered);}return prev.apply(this,arguments);};
    npcTurnAction._ferzLife=1;window.npcTurnAction=npcTurnAction;}
},0);
setInterval(()=>{try{ferzTick();}catch(e){}try{ferzEnsureLook();}catch(e){}},1000);
setInterval(()=>{try{ferzChatHeadWatch();}catch(e){}},400);
setInterval(()=>{try{ferzPoll();}catch(e){}},45000);
setTimeout(()=>{try{ferzPoll();}catch(e){}},4000);
if(typeof enterVehicle==='function'){const ferzIn0=enterVehicle;enterVehicle=function(obj){const r=ferzIn0.apply(this,arguments);
  if(player.vehicle&&player.vehicle.kind==='own'&&ferzOn()){player.vehicle.ferz=true;player.vehicle.color='#141414';player.vehicle.plate='ХАН 999';player.vehicle.spec=Object.assign({},player.vehicle.spec,{len:5.15,wid:2.15,vmax:20});addEvent('Вы за рулём Уруса. Номера ХАН 999. Пробки не ваши.');}
  return r;};}
document.getElementById('ferzBtn')&&document.getElementById('ferzBtn').addEventListener('click',()=>{const m=document.getElementById('menuModal');if(m)m.hidden=true;if(typeof player!=='undefined')player.busy=false;ferzCard();});
if(typeof Car==='function'&&Car.prototype.newGoal&&!Car.prototype.newGoal.ferz){const g0=Car.prototype.newGoal;
  const wrapped=function(goalNode){if(this.ferz&&(goalNode==null||goalNode<0)&&FERZ.lifeNode>=0)goalNode=FERZ.lifeNode;return g0.call(this,goalNode);};
  wrapped.ferz=1;Car.prototype.newGoal=wrapped;
  const p0=Car.prototype.pickNode;Car.prototype.pickNode=function(){if(this.ferz){const n=FERZ.lifeNode;if(n>=0&&world.nodes[n]){this.x=world.nodes[n][0];this.y=world.nodes[n][1];return n;}return this.node;}return p0.call(this);};}
window.ferzLook=ferzLook;window.ferzDoing=ferzDoing;window.ferzChatHead=ferzChatHead;
window.ferzOn=ferzOn;window.ferzGrant=ferzGrant;window.ferzTap=ferzTap;window.ferzTapInside=ferzTapInside;window.ferzWrite=ferzWrite;window.ferzCanWrite=ferzCanWrite;
window.ferzUnlimited=ferzUnlimited;window.ferzLacks=ferzLacks;window.ferzCharge=ferzCharge;window.FERZ_PRICE=FERZ_PRICE;
if(typeof closeChat==='function'&&!closeChat._ferzFar){const c0=closeChat;const cw=function(){FERZ.chatFar=false;return c0.apply(this,arguments);};cw._ferzFar=1;closeChat=cw;window.closeChat=cw;}
window.ferzDebugApproach=function(){const Life=ferzLife();if(!Life)return;const until=Date.now()+Life.BUDGET.approachHoldMs;FERZ.debugUntil=until;FERZ.approach={id:'local',x:player.x,y:player.y,until,line:Life.line(Date.now()),name:player.name||''};FERZ.greetId=0;FERZ.parked=false;FERZ.goalKey='';};
