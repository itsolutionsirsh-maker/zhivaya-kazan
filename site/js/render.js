// ===== Отрисовка города =====
let W=0,H=0,DPR=1;
const canvas=$('#map'),ctx=canvas.getContext('2d');
const mini=$('#mini'),mctx=mini.getContext('2d');
function resize(){DPR=Math.min(2,window.devicePixelRatio||1);W=innerWidth;H=innerHeight;canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);canvas.style.width=W+'px';canvas.style.height=H+'px';}
window.addEventListener('resize',resize);resize();
let GROUND='#E7E1D2';
const AREA_FILL={water:'#7EB4D4',land:GROUND,park:'#A8CE8A',grass:'#C6DDA8',forest:'#7EAA68',cemetery:'#C6D4B4',pitch:'#90C078',plaza:'#E4DAC6',parking:'#D3CFC4'};
const ASPHALT=['#A6A5A0','#A6A5A0','#ABAAA5','#B0AFAA','#B4B3AE','#B9B8B2','#B9B8B2','#BEBDB7','#C6C5BF'];
const TREE_C=['#4E7A3C','#5C8C46','#6B9A52'];const TREE_HI=['#86C072','#96CC82','#A6D892'];
// Месяц — настоящий, по Москве. Ноябрь голый, декабрь–февраль в снегу, а если снег пошёл раньше — шапки на деревьях сразу.
const SEASON_LOOK={
  summer:{ground:'#E7E1D2',water:'#7EB4D4',park:'#A8CE8A',grass:'#C6DDA8',forest:'#7EAA68',cemetery:'#C6D4B4',pitch:'#90C078',tree:['#4E7A3C','#5C8C46','#6B9A52'],hi:['#86C072','#96CC82','#A6D892']},
  early:{ground:'#E6E0CE',water:'#7EACC8',park:'#C2BE78',grass:'#D2D09A',forest:'#8A9848',cemetery:'#C8C6A8',pitch:'#B4C484',tree:['#7A8638','#C4A044','#6A7430'],hi:['#E2CC6A','#D4B858','#C6A848']},
  gold:{ground:'#E6DCC8',water:'#7AA6C0',park:'#D4A45A',grass:'#E0C488',forest:'#C48438',cemetery:'#C8B898',pitch:'#C6A868',tree:['#C46828','#E09C30','#8C4C22'],hi:['#F0C868','#E8B050','#D49840']},
  bare:{ground:'#E6D7B8',water:'#8AADC4',park:'#E0B04A',grass:'#D4A85A',forest:'#C46A28',cemetery:'#C2B090',pitch:'#C89848',tree:['#D45A1C','#E89020','#A85018'],hi:['#F6D060','#F0B040','#E09030']},
  thaw:{ground:'#E3DDD4',water:'#A8C0CE',park:'#C8C2B2',grass:'#D4D0C4',forest:'#9A8A78',cemetery:'#C8C4BA',pitch:'#C2BEB2',tree:['#6A5648','#7A6554','#5C4A3E'],hi:['#E4E0D6','#D8D2C8','#CFC6BA']},
  spring:{ground:'#E6E3D4',water:'#86B4D0',park:'#B7C98A',grass:'#D2E0B0',forest:'#8AAA62',cemetery:'#C6D0BC',pitch:'#A8C484',tree:['#6A8A48','#8AAA58','#5E7A40'],hi:['#C6DE9A','#D4E8A8','#B6D090']},
  winter:{ground:'#E6E8EA',water:'#C5D6E2',park:'#E7EEF2',grass:'#F4F7F8',forest:'#D5E0E6',cemetery:'#E4E8EA',pitch:'#E8EEF1',tree:['#4A3C34','#5C4A3E','#3E342C'],hi:['#F7FBFD','#EEF3F6','#FFFFFF']}
};
let seasonLookNow='summer';
function seasonLookKey(){const m=cityMonthReal();if(m===12||m<=2)return 'winter';if(m===3)return 'thaw';if(m===4||m===5)return 'spring';if(m===9)return 'early';if(m===10)return 'gold';if(m===11)return 'bare';return 'summer';}
function seasonSnowing(){return typeof weather!=='undefined'&&!!(weather.kind==='snow'||weather.ice);}
function seasonRoofSnow(){return seasonLookNow==='winter'||(seasonSnowing()&&seasonLookNow!=='summer'&&seasonLookNow!=='spring');}
function applySeasonPalette(key){const p=SEASON_LOOK[key]||SEASON_LOOK.summer;
  GROUND=p.ground;AREA_FILL.land=p.ground;AREA_FILL.water=p.water;AREA_FILL.park=p.park;AREA_FILL.grass=p.grass;AREA_FILL.forest=p.forest;AREA_FILL.cemetery=p.cemetery;AREA_FILL.pitch=p.pitch;
  for(let i=0;i<3;i++){TREE_C[i]=p.tree[i];TREE_HI[i]=p.hi[i];}}
function syncSeasonLook(){const k=seasonLookKey();if(syncSeasonLook.ready&&k===seasonLookNow)return;seasonLookNow=k;applySeasonPalette(k);miniBg=null;overview=null;if(typeof OVT!=='undefined'&&OVT.tiles)OVT.tiles.clear();syncSeasonLook.ready=true;}
function seasonAreaColor(k){if(seasonSnowing()&&seasonLookNow!=='winter'){const w=SEASON_LOOK.winter;if(k==='park'||k==='grass'||k==='forest'||k==='pitch'||k==='cemetery')return w[k];}return AREA_FILL[k]||'#ddd';}
const POI_PRIO={police:0,prosecutor:1,hospital:0,theatre:1,museum:1,sight:1,university:1,worship:1,market:1,school:2,library:2,bank:2,hotel:2,pharmacy:3,fuel:3,bar:4,cafe:4,spa:2,shop:5,atm:6,office:6};
const POI_GLYPH={cafe:'☕',bar:'🍺',shop:'🛍',police:'👮',hospital:'🏥',pharmacy:'💊',bank:'🏦',atm:'🏧',school:'🎒',university:'🎓',theatre:'🎭',museum:'🏛',worship:'🕌',fuel:'⛽',market:'🧺',hotel:'🏨',library:'📚',office:'🏢',sight:'⭐',prosecutor:'⚖️',spa:'💆',bath:'♨️'};
let shake=0;const winDark=[],winLit=[],winLitB=[];
let cityAnimT=0;
let lampSprite=null,beamSprite=null;
function makeLightSprites(){lampSprite=document.createElement('canvas');lampSprite.width=lampSprite.height=128;let g=lampSprite.getContext('2d');let gr=g.createRadialGradient(64,64,2,64,64,64);gr.addColorStop(0,'rgba(255,214,140,.75)');gr.addColorStop(0.35,'rgba(255,200,120,.32)');gr.addColorStop(1,'rgba(255,190,100,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);
  beamSprite=document.createElement('canvas');beamSprite.width=160;beamSprite.height=96;g=beamSprite.getContext('2d');gr=g.createLinearGradient(0,0,160,0);gr.addColorStop(0,'rgba(255,245,210,.55)');gr.addColorStop(1,'rgba(255,245,210,0)');g.fillStyle=gr;g.beginPath();g.moveTo(0,40);g.lineTo(160,0);g.lineTo(160,96);g.lineTo(0,56);g.closePath();g.fill();}
function visiblePois(x0,y0,x1,y1,z){const out=[];const minPrio=z>4.5?6:z>3.2?5:z>2.4?3:2;for(const p of world.pois){const pr=POI_PRIO[p.t]??6;if(pr>minPrio||p.x<x0||p.x>x1||p.y<y0||p.y>y1)continue;out.push(p);}out.sort((a,b)=>(POI_PRIO[a.t]??6)-(POI_PRIO[b.t]??6));return out;}
// Солнце Казани (55.80° с.ш., 49.11° в.д.). Высота в градусах: 0 — край диска на горизонте, −6 — конец гражданских сумерек.
function solarEl(utcMs){const lat=55.7964*Math.PI/180,lon=49.1089,n=(utcMs-Date.UTC(2000,0,1,12))/864e5;
  const g=(357.528+0.9856003*n)*Math.PI/180;let lambda=(280.460+0.9856474*n)+1.915*Math.sin(g)+0.020*Math.sin(2*g);lambda=((lambda%360)+360)%360*Math.PI/180;
  const eps=(23.439-0.0000004*n)*Math.PI/180,ra=Math.atan2(Math.cos(eps)*Math.sin(lambda),Math.cos(lambda)),dec=Math.asin(Math.sin(eps)*Math.sin(lambda));
  let gmst=280.46061837+360.98564736629*n;gmst=((gmst%360)+360)%360;const ha=(gmst+lon-ra*180/Math.PI)*Math.PI/180;
  return Math.asin(Math.max(-1,Math.min(1,Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(ha))))*180/Math.PI;}
let sunBook={key:-1,rise:7,set:16.2};
function sunBookFor(minutes){const t0=typeof GAME_T0==='number'?GAME_T0:Date.UTC(2026,8,30,21,0);const utc=t0+minutes*60000;const key=Math.floor((utc+3*3600e3)/864e5);
  if(sunBook.key===key)return sunBook;const midnight=key*864e5-3*3600e3;let rise=7,set=16.2,prev=null;
  for(let m=0;m<1440;m+=2){const el=solarEl(midnight+m*60000);if(prev!=null){if(prev<-0.8&&el>=-0.8)rise=m/60;if(prev>=-0.8&&el<-0.8)set=m/60;}prev=el;}
  return sunBook={key,rise,set};}
function clockUtc(){const t0=typeof GAME_T0==='number'?GAME_T0:Date.UTC(2026,8,30,21,0);return t0+(clock.minutes||0)*60000;}
function isNight(){return nightAmount()>=0.55;}
function nightAmount(){const sec=Math.floor(clockUtc()/1000);if(nightAmount.sec===sec)return nightAmount.v;const el=solarEl(clockUtc());nightAmount.sec=sec;return nightAmount.v=clamp((1-el)/7,0,1);}

// Один расчёт на кадр. Издалека остаются прежние тени и освещение стен.
function citySun(minutes,night){
  const s=sunBookFor(minutes),h=((minutes/60)%24+24)%24,span=Math.max(1,s.set-s.rise),a=clamp((h-s.rise)/span,0,1)*Math.PI;
  const x=-.55*Math.cos(a),y=.26+.12*Math.abs(Math.cos(a)),L=Math.hypot(x,y);
  return {x,y,nx:-x/L,ny:-y/L,alpha:.2-.165*night};
}
let facadeSun=null;

function fillWin(list){if(!list.length)return;ctx.beginPath();for(const q of list){ctx.moveTo(q[0],q[1]);ctx.lineTo(q[2],q[3]);ctx.lineTo(q[4],q[5]);ctx.lineTo(q[6],q[7]);}ctx.fill();}
function underCityHud(x,y,halfWidth,halfHeight=9){
  const boxes=globalThis.cityHudRects;
  if(boxes)for(const r of boxes){
    if(x+halfWidth>=r.left-3&&x-halfWidth<=r.right+3&&y+halfHeight>=r.top-3&&y-halfHeight<=r.bottom+3)return true;
  }
  return false;
}
function render(){
  syncSeasonLook();
  const z=cam.z;LOD=z>8?2:z>3?1:0;const t=performance.now()/1000;cityAnimT=t;const night=nightAmount();
  facadeSun=z>=3?citySun(clock.minutes,night):null;
  let shx=0,shy=0;if(shake>0){shake-=0.016;shx=(Math.random()-0.5)*shake*14;shy=(Math.random()-0.5)*shake*14;}
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle=GROUND;ctx.fillRect(0,0,W,H);
  const vx0=cam.x-W/2/z-20,vy0=cam.y-H/2/z-40,vx1=cam.x+W/2/z+20,vy1=cam.y+H/2/z+20;
  const toS=(x,y)=>[(x-cam.x)*z+W/2+shx,(y-cam.y)*z+H/2+shy];
  const setWorld=()=>ctx.setTransform(DPR*z,0,0,DPR*z,DPR*(W/2-cam.x*z+shx),DPR*(H/2-cam.y*z+shy));
  setWorld();
  if(z<0.75){renderOverview(z,t,toS,vx0,vy0,vx1,vy1,night);return;}
  const pois=z>1.5?visiblePois(vx0,vy0,vx1,vy1,z):[]; // один список для входов и подписей
  // ---- площади
  for(const a of world.areas){if(a.bb[2]<vx0||a.bb[0]>vx1||a.bb[3]<vy0||a.bb[1]>vy1)continue;ctx.fillStyle=seasonAreaColor(a.k);poly(a.p);ctx.fill();
    if(a.k==='water'&&z>1.2){ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=0.6;ctx.stroke();
      if(!reduceMotion&&z>1.8){ctx.save();ctx.strokeStyle='rgba(255,255,255,.28)';ctx.lineWidth=0.4;ctx.setLineDash([1.7,2.5]);ctx.lineDashOffset=-(cityAnimT*1.8+(a.bb[0]%9));ctx.stroke();ctx.strokeStyle='rgba(255,255,255,.16)';ctx.lineWidth=0.25;ctx.lineDashOffset=-(cityAnimT*0.7);ctx.stroke();ctx.restore();}}}
  drawKremlinGround(vx0,vy0,vx1,vy1);
  // ---- дороги (батчами по ширине)
  // только улицы на экране — через сетку улиц (раньше каждый кадр перебирались все улицы, когда-либо загруженные: после объезда города — 40% времени кадра)
  const gm=new Map();const vis=[];
  roadsIn(vx0,vy0,vx1,vy1,r=>{vis.push(r);const k=r.c*100+Math.round(r.w*2);let g=gm.get(k);if(!g){g={c:r.c,w:r.w,list:[]};gm.set(k,g);}g.list.push(r);});
  // крупные улицы — поверх мелких, в одном порядке на любом кадре (иначе перекрёстки мигали бы при сдвиге камеры)
  const groups=[...gm.values()].sort((a,b)=>b.c-a.c||a.w-b.w);vis.sort((a,b)=>a.i-b.i);   // подписи улиц — на тех же отрезках, что раньше, и не прыгают при сдвиге
  const pathGroup=g=>{ctx.beginPath();for(const r of g.list){const p0=world.nodes[r.p[0]];ctx.moveTo(p0[0],p0[1]);for(let i=1;i<r.p.length;i++){const p=world.nodes[r.p[i]];ctx.lineTo(p[0],p[1]);}}};
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const g of groups){if(g.c<=8){pathGroup(g);ctx.strokeStyle='#B9B3A5';ctx.lineWidth=g.w+2*SIDEWALK+0.5;ctx.stroke();ctx.strokeStyle='#D4CFC3';ctx.lineWidth=g.w+2*SIDEWALK;ctx.stroke();}else if(g.c===9){pathGroup(g);ctx.strokeStyle='#D7D1C2';ctx.lineWidth=g.w+1;ctx.stroke();}}
  if(z>1.3)for(const g of groups){if(g.c<10)continue;pathGroup(g);ctx.strokeStyle='#CBC5B5';ctx.lineWidth=g.c===12?1.5:1.3;if(g.c===12)ctx.setLineDash([0.7,0.7]);ctx.stroke();ctx.setLineDash([]);}
  for(const g of groups){if(g.c>8)continue;pathGroup(g);ctx.strokeStyle='#8F8E89';ctx.lineWidth=g.w+0.9;ctx.stroke();}
  for(const g of groups){if(g.c>8)continue;pathGroup(g);if(g.c<=4&&z>1.4){ctx.strokeStyle='#E9E6DC';ctx.lineWidth=g.w;ctx.stroke();ctx.strokeStyle=ASPHALT[g.c];ctx.lineWidth=g.w-0.7;ctx.stroke();}else{ctx.strokeStyle=ASPHALT[g.c];ctx.lineWidth=g.w;ctx.stroke();}}
  if(z>1.6){for(const g of groups){if(g.c>8||g.w<6.2)continue;const two=g.list.filter(r=>!r.o);if(!two.length)continue;ctx.beginPath();for(const r of two){const p0=world.nodes[r.p[0]];ctx.moveTo(p0[0],p0[1]);for(let i=1;i<r.p.length;i++){const p=world.nodes[r.p[i]];ctx.lineTo(p[0],p[1]);}}ctx.strokeStyle='#ECE9DF';ctx.lineWidth=0.22;if(g.c>=5)ctx.setLineDash([2.5,2.5]);ctx.stroke();ctx.setLineDash([]);}}
  // ---- зебры
  if(z>1.4)world.cgrid.query(vx0,vy0,vx1,vy1,c=>{
    if(c.x>=vx0&&c.x<=vx1&&c.y>=vy0&&c.y<=vy1)drawCrosswalk(c,night);
  });
  // ---- парковки: машины
  if(z>1.6)for(const a of world.areas){if(a.k!=='parking'||!a.cars||a.bb[2]<vx0||a.bb[0]>vx1||a.bb[3]<vy0||a.bb[1]>vy1)continue;for(const c of a.cars)drawCarSprite(c.x,c.y,Math.cos(c.ang),Math.sin(c.ang),4.3,1.8,c.color,'car',t,null);}
  // ---- тени зданий
  const bvis=[];world.bgrid.query(vx0,vy0,vx1,vy1,b=>{if(b.bb[2]<vx0||b.bb[0]>vx1||b.bb[3]<vy0||b.bb[1]>vy1)return;bvis.push(b);});
  if(z>1.4){const sun=facadeSun;ctx.fillStyle=sun?`rgba(45,47,57,${sun.alpha})`:'rgba(50,40,25,.2)';ctx.beginPath();for(const b of bvis){const p=b.p;const sx=(sun?sun.x:.38)*b.hm,sy=(sun?sun.y:.3)*b.hm;ctx.moveTo(p[0]+sx,p[1]+sy);for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i]+sx,p[i+1]+sy);}ctx.fill();}
  // ---- деревья
  if(z>0.9){const tv=[];world.tgrid.query(vx0,vy0,vx1,vy1,tr=>{if(tr.x<vx0||tr.x>vx1||tr.y<vy0||tr.y>vy1)return;tv.push(tr);});
    if(z>1.4){const sun=facadeSun;ctx.fillStyle=sun?`rgba(40,50,35,${sun.alpha})`:'rgba(40,50,25,.22)';ctx.beginPath();for(const tr of tv){const sx=tr.r*(sun?sun.x:.4),sy=tr.r*(sun?sun.y:.35);ctx.moveTo(tr.x+sx+tr.r,tr.y+sy);ctx.arc(tr.x+sx,tr.y+sy,tr.r,0,TAU);}ctx.fill();}
    if(z>2.2){ctx.fillStyle='#6E4E34';ctx.beginPath();for(const tr of tv){const w=Math.max(0.16,tr.r*0.2);ctx.rect(tr.x-w*0.5,tr.y+tr.r*0.05,w,tr.r*0.72);}ctx.fill();}
    const snowCap=seasonSnowing()&&seasonLookNow!=='winter',treeC=snowCap?SEASON_LOOK.winter.tree:TREE_C,treeH=snowCap?SEASON_LOOK.winter.hi:TREE_HI;
    for(let c=0;c<3;c++){ctx.fillStyle=treeC[c];ctx.beginPath();for(const tr of tv){if(tr.c!==c)continue;ctx.moveTo(tr.x+tr.r,tr.y);ctx.arc(tr.x,tr.y,tr.r,0,TAU);}ctx.fill();
      if(z>2.2){const gust=!reduceMotion?Math.sin(cityAnimT*1.15+c)*0.42:0,gustY=!reduceMotion?Math.cos(cityAnimT*0.9+c)*0.22:0;ctx.fillStyle=treeH[c];ctx.beginPath();for(const tr of tv){if(tr.c!==c)continue;const r2=tr.r*0.55;const hx=tr.x-tr.r*0.2+gust,hy=tr.y-tr.r*0.25+gustY;ctx.moveTo(hx+r2,hy);ctx.arc(hx,hy,r2,0,TAU);}ctx.fill();}}}
  drawWalls(z,vx0,vy0,vx1,vy1);
  // ---- здания
  bvis.sort((a,b)=>a.bb[3]-b.bb[3]);
  winDark.length=0;winLit.length=0;winLitB.length=0;facadeWallsLeft=16;
  for(const b of bvis)drawBuilding(b,z,night);
  if(z>1.1)drawLandmarks(bvis,z);
  if(z>0.55&&night<=0.2)drawCityFlags(z,vx0,vy0,vx1,vy1,0);
  // окна и тени — одним путём без closePath: fill() замыкает каждую фигуру сам, а closePath в длинном пути в Chrome стоит квадратично (на телефоне было ~10 кадров в секунду)
  if(winDark.length){ctx.fillStyle='rgba(40,52,75,.42)';fillWin(winDark);}
  if((winLit.length||winLitB.length)&&night<=0.3){ctx.fillStyle='rgba(40,52,75,.42)';fillWin(winLit);fillWin(winLitB);}
  if(z>=CAFE_DOOR_Z)drawCafeEntrances(pois,night);
  // ---- остановки
  const visibleStops=[];
  if(z>1.2)for(const s of world.stops){if(s.x<vx0||s.x>vx1||s.y<vy0||s.y>vy1)continue;visibleStops.push(s);drawStop(s,night);}
  // ---- прокат и своя машина
  for(const r of rentals){if(r.x<vx0||r.x>vx1||r.y<vy0||r.y>vy1)continue;if(r.kind==='scooter')drawScooter(r.x,r.y,r.hx,r.hy);else if(r.kind==='bike')drawBicycle(r.x,r.y,r.hx,r.hy);else drawCarSprite(r.x,r.y,r.hx,r.hy,4.5,1.9,r.color,'share',t,null);}
  if(ownCar&&(ownCar.parked||ownCar.towed)&&ownCar.x>vx0&&ownCar.x<vx1&&ownCar.y>vy0&&ownCar.y<vy1)drawCarSprite(ownCar.x,ownCar.y,ownCar.hx,ownCar.hy,ownCar.len||4.6,ownCar.wid||1.9,(typeof styleCarPreview==='function'&&styleCarPreview())||ownCar.color,'own',t,{neon:!!(player.cosmetics&&player.cosmetics.carneon)});
  if(typeof syncOwnCarPin==='function')syncOwnCarPin();
  // ---- происшествия: обломки, конусы
  for(const ac of accidents){if(ac.medical)continue;ctx.fillStyle='rgba(40,30,20,.5)';for(let i=0;i<6;i++){ctx.beginPath();ctx.arc(ac.x+Math.cos(i*1.3)*(1+i*0.5),ac.y+Math.sin(i*1.7)*(1+i*0.4),0.3,0,TAU);ctx.fill();}if(ac.police&&ac.police.state==='scene'){ctx.fillStyle='#F2651F';for(let i=0;i<4;i++){const an=i*1.57+0.7;ctx.beginPath();ctx.arc(ac.x+Math.cos(an)*7,ac.y+Math.sin(an)*7,0.5,0,TAU);ctx.fill();}}}
  // ---- машины и транспорт
  for(const c of cars){if(c.x<vx0-10||c.x>vx1+10||c.y<vy0-10||c.y>vy1+10)continue;if(c.ferz&&typeof ferzAura==='function')ferzAura(c.x,c.y,16);drawCarSprite(c.x,c.y,c.hx,c.hy,c.len,c.wid,c.color,c.kind,t,{crashed:c.crashed,flash:c.flash&&!c.crashed&&(c.target!=null||c.state==='scene'),roll:c.crashed?0:(c.speed||0)});if(c.ferz&&typeof ferzMark==='function')ferzMark(c);}
  for(const b of buses){if(b.x<vx0-20||b.x>vx1+20||b.y<vy0-20||b.y>vy1+20)continue;drawBusSprite(b);}
  drawRallyWorld(z,t);
  if(window.cityCourtyard)cityCourtyard.draw(z,vx0,vy0,vx1,vy1,night);
  // ---- люди
  if(z>1.5){for(const w of walkers){if(w.bus||w.inside||w.x<vx0-5||w.x>vx1+5||w.y<vy0-5||w.y>vy1+5)continue;if(w.state==='hurt')continue;if((w.ferzMan||(w.p&&w.p.ferz))&&typeof ferzAura==='function')ferzAura(w.x,w.y,6);drawPerson(w.x,w.y,w.hx,w.hy,w.p,w.phase,{waving:!!w.courtWaveUntil&&performance.now()<w.courtWaveUntil,seated:!!w.courtSeated,moving:w.state==='walk'||w.state==='cross'||!!w.mv||!!w.walking,scale:1.7,filming:w.filming,time:t});}
    for(const w of walkers){if(w.state==='hurt'&&w.x>vx0&&w.x<vx1&&w.y>vy0&&w.y<vy1)drawPerson(w.x,w.y,w.hx,w.hy,w.p,0,{lying:true,scale:1.5});}}
  // ---- игрок и другие игроки
  for(const pr of peerRender.values()){if(pr.b)continue;const moved=Math.hypot(pr.x-(pr._lx??pr.x),pr.y-(pr._ly??pr.y))>0.02;pr._lx=pr.x;pr._ly=pr.y;if(moved)pr.phase=(pr.phase||0)+0.42;const persona=Object.assign({clothes:pr.c||'#4A90E2',skin:'#F1D3B5',hair:'#2B1B12',role:'player'},pr.look);persona.cs=pr.cs||{};persona.moving=moved;persona.phase=pr.phase||0;if(pr.veh)pr.veh.speed=moved?8:0;drawPlayerWorld(pr.x,pr.y,pr.hx,pr.hy,pr.veh,persona,t,false,pr.mapPortrait&&pr.img);}
  if(!player.bus&&!player.inside){if(!player.vehicle&&typeof ferzOn==='function'&&ferzOn()&&typeof ferzAura==='function')ferzAura(player.x,player.y,2.15);drawPlayerWorld(player.x,player.y,player.hx,player.hy,player.vehicle?{kind:player.vehicle.kind,color:(typeof styleCarPreview==='function'&&styleCarPreview())||player.vehicle.color,crashed:player.vehicle.crashedLook,onRoad:player.vehicle.onRoad,speed:player.vehicle.speed||0,ferz:!!player.vehicle.ferz,spec:player.vehicle.spec,plate:player.vehicle.plate}:null,myLook(),t,true,myMapPortrait());}
  if(window.cityGuards)cityGuards.drawCity();
  if(z>=3)drawJourneyHints(t*1000,vx0,vy0,vx1,vy1);
  // линия навигатора: оставшийся путь пешком или на машине
  {const wl=player.vehicle?(player.vehicle.auto&&player.vehicle.auto.wps):(!player.bus&&player.waypoints);if(wl&&wl.length){ctx.save();ctx.strokeStyle='rgba(43,176,98,.75)';ctx.lineWidth=Math.max(0.8,2.2/z);ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([Math.max(1.2,4/z),Math.max(1,3/z)]);ctx.beginPath();ctx.moveTo(player.x,player.y);for(let i=(player.vehicle?player.vehicle.auto.i||0:0);i<wl.length;i++)ctx.lineTo(wl[i][0],wl[i][1]);ctx.stroke();ctx.restore();}}
  if(player.waypoints&&!player.vehicle){const w=player.route?[player.route.wx,player.route.wy]:player.waypoints[player.waypoints.length-1];if(w){ctx.strokeStyle='rgba(43,176,98,.9)';ctx.lineWidth=0.3;ctx.beginPath();ctx.arc(w[0],w[1],1.6+Math.sin(t*6)*0.3,0,TAU);ctx.stroke();}}
  if(player.vehicle&&player.vehicle.auto){const a=player.vehicle.auto;const w=a.wps[a.wps.length-1];ctx.strokeStyle='rgba(43,176,98,.9)';ctx.lineWidth=0.35;ctx.beginPath();ctx.arc(w[0],w[1],2+Math.sin(t*6)*0.3,0,TAU);ctx.stroke();ctx.setLineDash([2,2]);ctx.lineWidth=0.3;ctx.strokeStyle='rgba(43,176,98,.5)';ctx.beginPath();ctx.moveTo(player.x,player.y);for(let i=a.i;i<a.wps.length;i++)ctx.lineTo(a.wps[i][0],a.wps[i][1]);ctx.stroke();ctx.setLineDash([]);}
  if(player.home&&z>1.1){const hx=player.home.cx,hy=player.home.cy;ctx.fillStyle='rgba(43,176,98,.9)';ctx.beginPath();ctx.moveTo(hx,hy-3.2);ctx.lineTo(hx+2.4,hy-0.8);ctx.lineTo(hx-2.4,hy-0.8);ctx.closePath();ctx.fill();ctx.fillRect(hx-1.6,hy-0.8,3.2,2.6);}
  // ---- ночь
  if(night>0.02){if(!lampSprite)makeLightSprites();ctx.setTransform(DPR,0,0,DPR,0,0);ctx.globalCompositeOperation='multiply';ctx.fillStyle=`rgba(${Math.round(255-175*night)},${Math.round(255-160*night)},${Math.round(255-95*night)},1)`;ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation='screen';setWorld();ctx.globalAlpha=night;
    world.lgrid.query(vx0,vy0,vx1,vy1,l=>{if(l[0]<vx0||l[0]>vx1||l[1]<vy0||l[1]>vy1)return;ctx.drawImage(lampSprite,l[0]-13,l[1]-13,26,26);});
    if(z>=CAFE_DOOR_Z)drawCafeDoorLights();
    if(LOD>=1&&visibleStops.length){
      const light=shelterLights();
      for(const s of visibleStops){ctx.save();ctx.translate(s.x,s.y);ctx.rotate(stopAxes.get(s).angle);
        ctx.drawImage(light,-2.75,-1.5,5.5,3);ctx.restore();}
    }
    if(window.cityCourtyard)cityCourtyard.draw(z,vx0,vy0,vx1,vy1,night,true);
    const allv=cars.concat(buses);if(player.vehicle)allv.push(vehProxy(player.vehicle));for(const v of allv){if(v.crashed||v.x<vx0||v.x>vx1||v.y<vy0||v.y>vy1)continue;ctx.save();ctx.translate(v.x+v.hx*(v.len/2-0.5),v.y+v.hy*(v.len/2-0.5));ctx.rotate(Math.atan2(v.hy,v.hx));ctx.drawImage(beamSprite,0,-6,20,12);ctx.restore();}
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    if(z>0.55&&night>0.2)drawCityFlags(z,vx0,vy0,vx1,vy1,night);
    if((winLit.length||winLitB.length)&&night>0.3){const glow=0.5+0.45*night;ctx.fillStyle=`rgba(255,214,130,${glow})`;if(reduceMotion){fillWin(winLit);fillWin(winLitB);}else{ctx.globalAlpha=0.78+0.22*Math.sin(cityAnimT*1.15);fillWin(winLit);ctx.globalAlpha=0.78+0.22*Math.sin(cityAnimT*1.15+2.2);fillWin(winLitB);ctx.globalAlpha=1;}}}
  ctx.setTransform(DPR,0,0,DPR,0,0);
  drawSkyWash(night);
  drawSkyBirds(night);
  if(z>2.1){ctx.font='500 11px "IBM Plex Sans",system-ui';ctx.textAlign='center';ctx.textBaseline='middle';const done=new Set();
    for(const r of vis){if(!r.n||r.c>8||done.has(r.n))continue;let bi=0,bl=0;for(let i=0;i<r.p.length-1;i++){const a=world.nodes[r.p[i]],b=world.nodes[r.p[i+1]];const L=dist(a[0],a[1],b[0],b[1]);if(L>bl){bl=L;bi=i;}}
      const a=world.nodes[r.p[bi]],b=world.nodes[r.p[bi+1]];const tw=ctx.measureText(r.n).width;if(bl*z<tw+14)continue;const [sx,sy]=toS((a[0]+b[0])/2,(a[1]+b[1])/2);if(sx<-50||sx>W+50||sy<-20||sy>H+20)continue;let an=Math.atan2(b[1]-a[1],b[0]-a[0]);if(an>Math.PI/2)an-=Math.PI;if(an<-Math.PI/2)an+=Math.PI;
      if(underCityHud(sx,sy,7+Math.abs(Math.cos(an))*tw/2,7+Math.abs(Math.sin(an))*tw/2))continue;done.add(r.n);
      ctx.save();ctx.translate(sx,sy);ctx.rotate(an);ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=3;ctx.strokeText(r.n,0,0);ctx.fillStyle='#3F3830';ctx.fillText(r.n,0,0);ctx.restore();}}
  if(z>1.5){ctx.textAlign='center';ctx.textBaseline='middle';const occ=new Set();const cell=z>4?26:34;const shown=[];
    for(const p of pois){const [sx,sy]=toS(p.x,p.y);const k=Math.floor(sx/cell)*4096+Math.floor(sy/cell);if(occ.has(k)||underCityHud(sx,sy,10))continue;occ.add(k);shown.push([p,sx,sy]);}
    for(const [p,sx,sy] of shown){ctx.fillStyle='rgba(255,255,255,.92)';ctx.beginPath();ctx.arc(sx,sy,9,0,TAU);ctx.fill();ctx.font='11px system-ui';ctx.fillStyle='#000';ctx.fillText(POI_GLYPH[p.t]||'•',sx,sy+0.5);}
    if(z>4.2){ctx.font='500 10px "IBM Plex Sans",system-ui';for(const [p,sx,sy] of shown){if(!p.n||underCityHud(sx,sy+17,Math.min(190,p.n.length*4+8)))continue;ctx.lineWidth=3;ctx.strokeStyle='rgba(255,255,255,.8)';ctx.strokeText(p.n,sx,sy+17);ctx.fillStyle='#3A3128';ctx.fillText(p.n,sx,sy+17);}}}
  const transitBounds=[];
  ctx.font='700 11px "JetBrains Mono",monospace';ctx.textAlign='center';ctx.textBaseline='middle';
  for(const b of buses){if(b.x<vx0||b.x>vx1||b.y<vy0||b.y>vy1)continue;const [sx,sy]=toS(b.x,b.y);const bounds=drawRouteBadge(b,sx,sy,z);if(bounds)transitBounds.push(bounds);}
  if(z>2.6&&visibleStops.length)drawStopNames(toS,z,visibleStops,transitBounds,night);
  drawCosmeticLights(toS);
  {// в толпе подписываем только ближайших, иначе имена слипаются в кашу
    const arr=[...peerRender.values()];if(arr.length>12)arr.sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y));
    for(let i=0;i<arr.length;i++){const pr=arr[i];if(i>=12&&!pr.say)continue;const [sx,sy]=toS(pr.x,pr.y);if(sx<-60||sx>W+60||sy<-60||sy>H+60)continue;labelPlayer(sx,sy-Math.max(1.2*z,pr.mapPortrait&&pr.img?15:8),pr.name,false,pr.mapPortrait&&!pr.veh?null:pr.img,pr.look&&pr.look.frame,!!(pr.cs&&pr.cs.namegold),typeof cityFame==='object'&&cityFame.tag?cityFame.tag(pr.fk):'');}}
  let playerNameBox=null;
  if(!player.bus&&!player.inside){const [sx,sy]=toS(player.x,player.y);playerNameBox=labelPlayer(sx,sy-Math.max((player.vehicle?2.2:1.2)*z,myMapPortrait()?15:9),player.name,true,myMapPortrait()&&!player.vehicle?null:player.avatarImg,myLook().frame,!!(player.cosmetics&&player.cosmetics.namegold),typeof cityFame==='object'&&cityFame.tag?cityFame.tag():'');}
  window.cityStatues?.draw(toS,z);
  drawRallyLabels(toS,z);
  drawCrowd(toS,z);drawSpeedCams(toS,z);drawCityBubbles(toS,z);
  drawCompanionMark(toS,z);drawSituations(toS,z);if(typeof drawPark==='function')drawPark(toS,z);if(typeof drawCityBits==='function')drawCityBits(toS,z);
  routeOverlay(toS);
  globalThis.cityBrief?.draw(toS,z);
  ctx.font='700 11px "IBM Plex Sans",system-ui';ctx.textAlign='center';for(const ac of accidents){if(ac.medical)continue;const [sx,sy]=toS(ac.x,ac.y);ctx.fillStyle='rgba(220,58,68,.95)';rrect(ctx,sx-22,sy-30,44,18,5);ctx.fill();ctx.fillStyle='#fff';ctx.fillText('ДТП',sx,sy-21);}
  for(const w of walkers){if(w.state!=='cross'||z<2.5)continue;const [sx,sy]=toS(w.x,w.y);ctx.fillStyle='rgba(235,187,75,.95)';rrect(ctx,sx-8,sy-22,16,14,4);ctx.fill();ctx.fillStyle='#2B2200';ctx.fillText('!',sx,sy-15);}
  if(typeof drawMetroSigns==='function')drawMetroSigns(vx0,vy0,vx1,vy1,z,toS);
  // Навигационные метки поверх ночного затемнения. Издалека — прежнее рисование без новых проходов.
  if(z>=3){drawTransportMarks(toS,z,vx0,vy0,vx1,vy1);drawActionTarget(toS,z,playerNameBox);}
  drawPlayerBeacon(toS,z);
  // свои люди: имя над головой у тех, с кем уже знакомы
  if(z>2.2&&typeof FOLK!=='undefined'){ctx.font='600 11px "IBM Plex Sans",system-ui';ctx.textAlign='center';ctx.textBaseline='middle';for(const f of FOLK.list){const w=f.w;if(!w||!f.met||w.x<vx0-5||w.x>vx1+5||w.y<vy0-5||w.y>vy1+5)continue;const [sx,sy]=toS(w.x,w.y);const t='★ '+f.name;const tw=ctx.measureText(t).width+12;ctx.fillStyle='rgba(20,60,40,.85)';rrect(ctx,sx-tw/2,sy-46*Math.min(1.6,z/4)-9,tw,18,9);ctx.fill();ctx.fillStyle='#E9FFF1';ctx.fillText(t,sx,sy-46*Math.min(1.6,z/4));}}
  if(weather.kind==='fog'){ctx.fillStyle='rgba(205,210,214,.32)';ctx.fillRect(0,0,W,H);}
  if(weather.rain.length&&weather.flakes){ctx.fillStyle='rgba(255,255,255,.85)';for(const r of weather.rain){ctx.fillRect(r[0]*W,r[1]*H,1.5+r[2]*1.5,1.5+r[2]*1.5);}ctx.fillStyle='rgba(225,232,240,.10)';ctx.fillRect(0,0,W,H);}
  else if(weather.rain.length){ctx.strokeStyle='rgba(120,150,190,.45)';ctx.lineWidth=1;ctx.beginPath();for(const r of weather.rain){const x=r[0]*W,y=r[1]*H;ctx.moveTo(x,y);ctx.lineTo(x-2,y+9*r[2]);}ctx.stroke();ctx.fillStyle='rgba(60,80,110,.12)';ctx.fillRect(0,0,W,H);}
  for(const ac of accidents){const [sx,sy]=toS(ac.x,ac.y);if(sx>0&&sx<W&&sy>0&&sy<H)continue;const dx=sx-W/2,dy=sy-H/2;const an=Math.atan2(dy,dx);const rx=W/2+Math.cos(an)*Math.min(W/2-30,Math.abs(dx)),ry=H/2+Math.sin(an)*Math.min(H/2-90,Math.abs(dy));ctx.save();ctx.translate(clamp(rx,30,W-30),clamp(ry,110,H-110));ctx.rotate(an);ctx.fillStyle='rgba(220,58,68,.9)';ctx.beginPath();ctx.moveTo(14,0);ctx.lineTo(-6,-8);ctx.lineTo(-6,8);ctx.closePath();ctx.fill();ctx.restore();}
  // ---- кинематографичный момент
  if(cine){const k=cine.t/cine.dur;const a=k<0.15?k/0.15:k>0.8?(1-k)/0.2:1;ctx.fillStyle=cine.kind==='arrest'?`rgba(${Math.sin(t*9)>0?'200,20,20':'20,60,200'},${0.3*a})`:`rgba(120,0,0,${0.35*a*(0.6+0.4*Math.sin(t*12))})`;ctx.fillRect(0,0,W,H);const g=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.2,W/2,H/2,Math.max(W,H)*0.7);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${0.75*a})`);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+Math.round(22+8*a)+'px "Unbounded",sans-serif';ctx.fillStyle=`rgba(255,255,255,${a})`;ctx.fillText(cine.text,W/2,H*0.78);ctx.font='500 13px "IBM Plex Sans",system-ui';ctx.fillStyle=`rgba(255,255,255,${0.8*a})`;ctx.fillText(cine.sub?cine.sub:cine.kind==='hit'?'Скорая уже едет…':cine.kind==='hitped'?'Вызвана скорая и ГИБДД':'Ждём ГИБДД',W/2,H*0.78+28);}
  renderMini();
}
function poly(p){ctx.beginPath();ctx.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);ctx.closePath();}

// Пять маленьких векторных значков; максимум 5 × 40 × 40 × 4 = 32 000 байт при DPR 2.
// Растрируем один раз при смене DPR, чтобы не строить пути для каждой машины каждый кадр.
let transportMarks=null,transportMarksDPR=0;
function makeTransportMarks(){
  transportMarks={};transportMarksDPR=DPR;
  for(const kind of ['taxi','share','own','scooter','bike']){
    const c=document.createElement('canvas');c.width=c.height=20*DPR;const g=c.getContext('2d');g.scale(DPR,DPR);
    g.fillStyle='#142B27';rrect(g,0,0,20,20,6);g.fill();
    g.fillStyle=kind==='taxi'?'#FFDB60':kind==='share'?'#8EE5F0':kind==='scooter'?'#D3C2FF':kind==='bike'?'#B9E6C3':'#FFFFFF';rrect(g,1.5,1.5,17,17,4.5);g.fill();
    g.strokeStyle=g.fillStyle='#142B27';g.lineWidth=1.7;g.lineCap='round';g.lineJoin='round';
    if(kind==='taxi'){for(let y=0;y<2;y++)for(let x=0;x<3;x++)if((x+y)%2===0)g.fillRect(4+x*4,6+y*4,4,4);}
    else if(kind==='share'){g.beginPath();g.moveTo(5,7);g.lineTo(15,7);g.lineTo(12,4);g.moveTo(15,13);g.lineTo(5,13);g.lineTo(8,16);g.stroke();}
    else if(kind==='own'){g.beginPath();g.arc(7,7,2.5,0,TAU);g.moveTo(9,9);g.lineTo(15,15);g.moveTo(12,12);g.lineTo(14,10);g.moveTo(14,14);g.lineTo(16,12);g.stroke();}
    else if(kind==='bike'){g.beginPath();g.arc(5,13,3,0,TAU);g.moveTo(18,13);g.arc(15,13,3,0,TAU);g.moveTo(5,13);g.lineTo(8,7);g.lineTo(11,13);g.lineTo(5,13);g.moveTo(8,7);g.lineTo(13,7);g.lineTo(15,13);g.moveTo(13,7);g.lineTo(12,4);g.lineTo(15,4);g.stroke();}
    else{g.beginPath();g.arc(5,14,1.5,0,TAU);g.moveTo(16.5,14);g.arc(15,14,1.5,0,TAU);g.moveTo(5,12);g.lineTo(12,12);g.lineTo(14,5);g.lineTo(11,5);g.stroke();}
    transportMarks[kind]=c;
  }
}
function drawTransportMarks(toS,z,x0,y0,x1,y1){
  if(!transportMarks||transportMarksDPR!==DPR)makeTransportMarks();
  const mark=(v,kind)=>{if(v.x<x0||v.x>x1||v.y<y0||v.y>y1)return;
    // У выбранного транспорта вместо второго значка будет одна метка E.
    if(currentAction&&currentAction.at===v)return;
    const [sx,sy]=toS(v.x,v.y);ctx.drawImage(transportMarks[kind],sx-8,sy-Math.max(13,1.5*z)-16,16,16);
  };
  for(const r of rentals)mark(r,r.kind==='scooter'?'scooter':r.kind==='bike'?'bike':'share');
  if(ownCar&&(ownCar.parked||ownCar.towed))mark(ownCar,'own');
  for(const c of cars)if(c.kind==='taxi')mark(c,'taxi');
}
function drawPlayerBeacon(toS,z){
  if(player.inside)return;
  const who=player.bus||player;
  const [sx,sy]=toS(who.x,who.y),v=player.bus?null:player.vehicle;
  const r=Math.max(14,(v&&v.kind!=='scooter'&&v.kind!=='bike'?3.1:1.7)*z)+(reduceMotion?0:Math.sin(cityAnimT*2.2)*1.6);
  ctx.save();ctx.translate(sx,sy);ctx.beginPath();ctx.arc(0,0,r,0,TAU);
  ctx.strokeStyle='#102E28';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle='#FFFFFF';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle='#35D69B';ctx.lineWidth=2;ctx.stroke();
  const hx=who.hx||player.hx||0,hy=who.hy||player.hy||1;
  ctx.rotate(Math.atan2(hy,hx));ctx.beginPath();ctx.moveTo(r+7,0);ctx.lineTo(r+1,-4);ctx.lineTo(r+1,4);ctx.closePath();
  ctx.strokeStyle='#102E28';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#FFFFFF';ctx.fill();ctx.restore();
}
function drawActionTarget(toS,z,nameBox){
  const a=currentAction;
  if(scene==='interior'||!a||!a.at||!a.tk||!Number.isFinite(a.at.x)||!Number.isFinite(a.at.y))return;
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  // Скобки и контур тоже могут проходить под именем: оставляем всю подпись читаемой.
  if(nameBox){ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(nameBox.x,nameBox.y,nameBox.w,nameBox.h);ctx.clip('evenodd');}
  let x=a.at.x,y=a.at.y,r=12;
  const b=a.bld;
  if(b&&b.p&&b.p.length>=6&&(a.tk==='poi'||a.tk==='home'||a.tk==='building')){
    // Контур выбранного здания и ближайшая к игроку точка стены; POI может быть глубоко внутри дома.
    const p=b.p,ex=z>1.4?EXT[0]*(b.hm||0):0,ey=z>1.4?EXT[1]*(b.hm||0):0;let best=Infinity;
    ctx.beginPath();
    for(let i=0;i<p.length;i+=2){const j=(i+2)%p.length,dx=p[j]-p[i],dy=p[j+1]-p[i+1];
      const u=clamp(((player.x-p[i])*dx+(player.y-p[i+1])*dy)/(dx*dx+dy*dy||1),0,1);
      const qx=p[i]+u*dx,qy=p[i+1]+u*dy,d=(qx-player.x)**2+(qy-player.y)**2;
      if(d<best){best=d;x=qx;y=qy;}
      const [sx,sy]=toS(p[i]+ex,p[i+1]+ey);if(i)ctx.lineTo(sx,sy);else ctx.moveTo(sx,sy);
    }
    ctx.closePath();ctx.strokeStyle='rgba(20,35,30,.85)';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#FFDA69';ctx.lineWidth=2;ctx.stroke();r=7;
    // Если вход уже нарисован рядом с игроком, метка указывает на него, а не на другую стену того же кафе.
    // Дверь дальше 10 м — только рисунок: войти можно с любой стены, метка остаётся у ближайшей.
    const entry=z>=CAFE_DOOR_Z&&a.tk==='poi'&&cafeEntryCache.get(a.at);
    if(entry&&entry.walkable&&entry.b===b&&entry.polygon===b.p&&Math.hypot(entry.x-player.x,entry.y-player.y)<10){x=entry.x;y=entry.y;}
  }else if(a.tk==='taxi'||a.tk==='share'||a.tk==='own')r=Math.max(15,2.8*z);
  else if(a.tk==='stop'||a.tk==='metro'||a.tk==='accident')r=16;
  const [sx,sy]=toS(x,y);
  if(sx<-r-30||sx>W+r+30||sy<-r-30||sy>H+r+30){ctx.restore();return;}
  // Скобки отличаются от круглой метки игрока и не закрывают самого человека или машину.
  ctx.beginPath();for(const dx of [-1,1])for(const dy of [-1,1]){
    ctx.moveTo(sx+dx*(r-5),sy+dy*r);ctx.lineTo(sx+dx*r,sy+dy*r);ctx.lineTo(sx+dx*r,sy+dy*(r-5));
  }
  ctx.strokeStyle='#142B27';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#FFDA69';ctx.lineWidth=2.5;ctx.stroke();
  if(typeof touchControls!=='undefined'&&touchControls.matches){ctx.restore();return;}
  // Значок с внешней стороны цели, дальше от игрока. Координаты читаем с живого at, без таймеров и пульсации.
  const dx=x-player.x,dy=y-player.y,L=Math.hypot(dx,dy);
  // Ограничиваем всегда, в том числе когда имя далеко и не было столкновения с ним.
  let bx=clamp(sx+(L>0.01?dx/L:0)*(r+13),12,W-12),by=clamp(sy+(L>0.01?dy/L:-1)*(r+13),12,H-12);
  // Уже измеренная рамка имени, включая аватар и украшение; без повторного measureText.
  if(nameBox){const n=nameBox,hit=(x,y)=>x+13>n.x&&x-13<n.x+n.w&&y+13>n.y&&y-13<n.y+n.h;
    if(hit(bx,by)){
      const gap=r+13,candidates=[[sx+gap,sy],[sx-gap,sy],[sx,sy+gap],[sx,sy-gap],
        [bx,n.y-13],[bx,n.y+n.h+13],[n.x-13,by],[n.x+n.w+13,by]];
      let best=Infinity,nx=bx,ny=by;
      for(const q of candidates){const x=clamp(q[0],12,W-12),y=clamp(q[1],12,H-12);if(hit(x,y))continue;
        const d=(x-bx)**2+(y-by)**2;if(d<best){best=d;nx=x;ny=y;}}
      bx=nx;by=ny;
    }
  }
  ctx.fillStyle='#142B27';rrect(ctx,bx-11,by-11,22,22,6);ctx.fill();ctx.fillStyle='#FFDA69';rrect(ctx,bx-9,by-9,18,18,4);ctx.fill();
  ctx.fillStyle='#142B27';ctx.font='700 12px "IBM Plex Sans",system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('E',bx,by+0.5);ctx.restore();
}
let facadeWallsLeft=16;
function facadeSeed(b){return Math.imul(Math.round(b.p[0]*10),73856093)^Math.imul(Math.round(b.p[1]*10),19349663);}
function facadeKind(b){
  if(/industrial|warehouse|garage|hangar|shed/.test(b.t||''))return 3;
  if(/commercial|retail|office/.test(b.t||'')||b.h>=7)return 1;
  if(/public|school|museum|theatre|university|civic/.test(b.t||''))return 2;
  return (facadeSeed(b)>>>0)%2?0:2;
}
// Геометрия над крышей в той же проекции высоты, что и стены здания.
const roofMeshes=new WeakMap();
function roofMesh(b){
  if(roofMeshes.has(b))return roofMeshes.get(b);
  const p=b.p,n=p.length,seed=facadeSeed(b)>>>0;
  let mesh=null;
  if(b.h>0&&b.area>=48&&!b.dome&&!b.spire&&!b.minarets&&!b.pass&&n<=192){
    let faces;
    let edge=0,length=0;
    for(let i=0;i<n;i+=2){
      const j=(i+2)%n,l=Math.hypot(p[j]-p[i],p[j+1]-p[i+1]);
      if(l>length){edge=i;length=l;}
    }
    const next=(edge+2)%n,ux=(p[next]-p[edge])/length,uy=(p[next+1]-p[edge+1])/length;
    const vx=-uy*b.sgn,vy=ux*b.sgn;
    const vertex=(u,v,h=0)=>[p[edge]+ux*u+vx*v+EXT[0]*(b.hm+h),p[edge+1]+uy*u+vy*v+EXT[1]*(b.hm+h)];
    const face=(material,...points)=>{
      faces||={light:new Path2D(),shade:new Path2D(),trim:new Path2D(),glass:new Path2D()};
      const path=faces[material];path.moveTo(...points[0]);for(let i=1;i<points.length;i++)path.lineTo(...points[i]);path.closePath();
    };
    const residential=!b.t||/^(house|apartments|residential|detached|yes)$/.test(b.t);
    const depth=b.area/length;
    // Четыре настоящих ската только у близких к прямоугольнику небольших жилых домов.
    const corners=n===8&&depth>=4.5&&depth<=20&&length<57&&b.h<=5&&residential;
    const back=(next+2)%n,last=(edge+n-2)%n;
    const square=corners&&Math.hypot(p[back]-p[next]-vx*depth,p[back+1]-p[next+1]-vy*depth)<.65&&
      Math.hypot(p[last]-p[edge]-vx*depth,p[last+1]-p[edge+1]-vy*depth)<.65;
    if(square){
      const inset=Math.min(depth*.44,length*.32),height=Math.min(depth*.34,3.6);
      const a=vertex(0,0),d=vertex(0,depth),f=vertex(length,0),g=vertex(length,depth);
      const l=vertex(inset,depth/2,height),r=vertex(length-inset,depth/2,height);
      const near=vx*EXT[0]+vy*EXT[1]>0;
      face(near?'shade':'light',a,f,r,l);face(near?'light':'shade',d,l,r,g);
      face('trim',a,l,d);face('trim',f,g,r);mesh={faces,pitched:true};
    }else if(b.area>=210&&length>=12){
      // Держим фонарь целиком внутри контура, включая вогнутые корпуса и внутренние выемки.
      const half=Math.min(3.2,length*.105),span=1.35,offset=Math.min(7,Math.max(3,depth*.32));
      for(const u of [length*.31,length*.73]){
        const x=p[edge]+ux*u+vx*offset,y=p[edge+1]+uy*u+vy*offset;
        if(!pointInPoly(p,x,y))continue;
        const clearance=Math.hypot(half+.2,span+.2)+1;
        let inside=true;
        for(let i=0;i<n&&inside;i+=2){
          const j=(i+2)%n,dx=p[j]-p[i],dy=p[j+1]-p[i+1];
          const t=clamp(((x-p[i])*dx+(y-p[i+1])*dy)/(dx*dx+dy*dy||1),0,1);
          inside=Math.hypot(x-p[i]-t*dx,y-p[i+1]-t*dy)>clearance;
        }
        if(!inside)continue;
        const v=offset,lo=u-half,hi=u+half,height=1.35;
        const a=vertex(lo,v-span),c=vertex(hi,v-span),d=vertex(hi,v+span),e=vertex(lo,v+span);
        const A=vertex(lo,v-span,height),C=vertex(hi,v-span,height),D=vertex(hi,v+span,height),E=vertex(lo,v+span,height);
        if(vx*EXT[0]+vy*EXT[1]>0)face('shade',a,c,C,A);else face('shade',e,E,D,d);
        if(ux*EXT[0]+uy*EXT[1]>0)face('trim',a,A,E,e);else face('trim',c,d,D,C);
        face('light',A,C,D,E);
        for(let k=0;k<3;k++){
          const start=lo+.19+k*(2*half-.24)/3,end=lo+(k+1)*(2*half-.24)/3;
          face('glass',vertex(start,v-span+.18,height),vertex(end,v-span+.18,height),vertex(end,v+span-.18,height),vertex(start,v+span-.18,height));
        }
        mesh={faces,pitched:false};if(length<28||seed%3===0)break;
      }
    }
  }
  roofMeshes.set(b,mesh);return mesh;
}
function drawRoofMesh(b){
  const mesh=roofMesh(b);if(!mesh)return;
  const f=mesh.faces,snow=seasonRoofSnow();
  ctx.fillStyle=snow?'#aab5bf':shade(b.roof,.82);ctx.fill(f.shade);
  ctx.fillStyle=snow?'#bdc6c9':shade(b.roof,.91);ctx.fill(f.trim);
  ctx.fillStyle=snow?'#e1e6e5':shade(b.roof,1.10);ctx.fill(f.light);
  if(!mesh.pitched){ctx.fillStyle=snow?'#839eaa':'#65828d';ctx.fill(f.glass);}
}
function drawBuilding(b,z,night){const p=b.p;const n=p.length;let detailedWalls=0;
  if(z<=1.4||b.hm<0.5){ctx.fillStyle=b.roof;poly(p);ctx.fill();if(seasonRoofSnow()){ctx.fillStyle='rgba(246,250,252,.62)';ctx.fill();}if(z>1)ctx.strokeStyle='rgba(60,50,40,.35)',ctx.lineWidth=0.25,ctx.stroke();return;}
  const ex=EXT[0]*b.hm,ey=EXT[1]*b.hm;const win=z>4.2&&b.h>=1;const lit=night>0.3&&b.lit;
  for(let i=0;i<n;i+=2){const j=(i+2)%n;const ax=p[i],ay=p[i+1],bx=p[j],by=p[j+1];const dx=bx-ax,dy=by-ay;const L=Math.hypot(dx,dy)||1;const nx=b.sgn*dy/L,ny=-b.sgn*dx/L;
    if(nx*EXT[0]+ny*EXT[1]>=0)continue;const sun=facadeSun,light=sun ? .68+.32*(1-night)*Math.max(0,nx*sun.nx+ny*sun.ny) : .62+.38*Math.max(0,nx*-.62+ny*-.78);
    ctx.fillStyle=shade(b.wall,light);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.lineTo(bx+ex,by+ey);ctx.lineTo(ax+ex,ay+ey);ctx.closePath();ctx.fill();
    // Один фасад на дом, 16 на кадр. Карниз, цоколь или пилястры — только на близком плане.
    if(LOD>=2&&L>5&&b.hm>2&&detailedWalls<1&&facadeWallsLeft>0){drawFacadeDetail(ax,ay,bx,by,ex,ey,facadeKind(b));detailedWalls++;facadeWallsLeft--;}
    if(win&&L>3.2){const lv=Math.min(b.h,14);const ux=dx/L,uy=dy/L;const cols=Math.floor((L-1.2)/2.4);const gap=(L-1.2-cols*2.4)/2+0.6+0.7;const ws=(b.dash%1.5);for(let k=0;k<lv;k++){const v0=(k+0.3)/lv,v1=(k+0.72)/lv;const list=(lit&&((k*7+b.i)%5!==0))?(((b.i+k)&1)?winLitB:winLit):winDark;for(let c=0;c<cols;c++){const s0=gap+c*2.4+ws,s1=s0+1.0;list.push([ax+ux*s0+ex*v0,ay+uy*s0+ey*v0,ax+ux*s1+ex*v0,ay+uy*s1+ey*v0,ax+ux*s1+ex*v1,ay+uy*s1+ey*v1,ax+ux*s0+ex*v1,ay+uy*s0+ey*v1]);}}}}
  ctx.fillStyle=b.roof;ctx.beginPath();ctx.moveTo(p[0]+ex,p[1]+ey);for(let i=2;i<n;i+=2)ctx.lineTo(p[i]+ex,p[i+1]+ey);ctx.closePath();ctx.fill();if(seasonRoofSnow()){ctx.fillStyle='rgba(246,250,252,.55)';ctx.fill();}ctx.strokeStyle='rgba(50,40,30,.4)';ctx.lineWidth=0.25;ctx.stroke();
  if(z>4.8){ctx.strokeStyle='rgba(255,255,255,.22)';ctx.lineWidth=0.18;ctx.stroke();}
  if(z>4.2&&b.area>=48)drawRoofMesh(b);
  if(z>1.75&&(b.n==='Дворец раиса'||b.n==='Казанская Ратуша'))drawCivicFlag(b,z,ex,ey);
  if(z>4.5&&b.n&&b.area>400&&b.minarets!==4){ctx.save();ctx.font='500 1.6px "IBM Plex Sans",system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='rgba(40,30,20,.6)';ctx.fillText(b.n,b.cx+ex,b.cy+ey);ctx.restore();}}
function drawFacadeDetail(ax,ay,bx,by,ex,ey,kind){
  // Четыре отделки, не больше 12 отрезков и одного stroke на стену.
  // Геометрия в плоскости стены: не превращает крышу или проход в новое препятствие.
  const dx=bx-ax,dy=by-ay;
  ctx.strokeStyle=kind===1?'rgba(207,231,230,.65)':'rgba(255,239,205,.72)';ctx.lineWidth=.25;ctx.beginPath();
  const line=(u,v,U,V)=>{ctx.moveTo(ax+dx*u+ex*v,ay+dy*u+ey*v);ctx.lineTo(ax+dx*U+ex*V,ay+dy*U+ey*V);};
  line(0,.91,1,.91);line(0,.08,1,.08);
  if(kind===0){line(0,.81,1,.81);line(0,.48,1,.48);for(const u of [.05,.95])line(u,.08,u,.91);}
  else if(kind===1){for(const u of [.2,.4,.6,.8])line(u,.08,u,.91);line(0,.48,1,.48);}
  else if(kind===2){line(0,.83,1,.83);for(const u of [.09,.14,.86,.91])line(u,.08,u,.83);line(.07,.18,.16,.18);line(.84,.18,.93,.18);}
  else{for(const u of [.16,.32,.48,.64,.8])line(u,.08,u,.91);}
  ctx.stroke();
}
// Только геометрия, без новых растров. Не более 96 небольших записей и двух новых расчётов за кадр.
const cafeEntryCache=new Map();
const CAFE_DOOR_Z=5,litCafeDoors=[];
function cafeEntry(p,b){
  const poly=b&&b.p,old=cafeEntryCache.get(p);if(old&&old.b===b&&old.polygon===poly)return old;
  let best=Infinity,out=null;
  for(let i=0;poly&&b.hm>=1&&i<Math.min(poly.length,128);i+=2){const j=(i+2)%poly.length,ax=poly[i],ay=poly[i+1],dx=poly[j]-ax,dy=poly[j+1]-ay,L=Math.hypot(dx,dy);
    if(L<3.2||(b.sgn*dy/L)*EXT[0]+(-b.sgn*dx/L)*EXT[1]>=0)continue;
    const u=clamp(((p.x-ax)*dx+(p.y-ay)*dy)/(L*L),1.3/L,1-1.3/L),x=ax+u*dx,y=ay+u*dy,d=(x-p.x)**2+(y-p.y)**2;
    if(d<best){best=d;out={b,polygon:poly,x,y,ux:dx/L,uy:dy/L};}
  }
  if(!out)out={b,polygon:poly,missing:true};
  if(cafeEntryCache.size>=96)cafeEntryCache.delete(cafeEntryCache.keys().next().value);
  cafeEntryCache.set(p,out);return out;
}
// Четыре общих векторных шаблона: без новых путей/замыканий/растров каждый кадр.
let cafeDoorPaths=null;
function cafeDoorTemplates(){
  if(!cafeDoorPaths)cafeDoorPaths=[[-.75,0,1.5,.85],[-.54,.15,1.08,.55],[-1.25,.84,2.5,.26],[-1.25,.84,2.5,.07]].map(r=>{const p=new Path2D();p.rect(...r);return p;});
  return cafeDoorPaths;
}
function drawCafeEntrances(pois,night=0){
  litCafeDoors.length=0;
  if(LOD<1||cam.z<CAFE_DOOR_Z)return;let considered=0,created=0;
  const version=world.bseq,minute=clock.day*1440+Math.floor(clock.minutes);
  for(const p of pois){if(p.t!=='cafe'&&p.t!=='bar'&&p.t!=='club')continue;if(considered++>=8)break;
    let e=cafeEntryCache.get(p);
    // При подгрузке квартала уже знакомые фасады остаются видны. Лимит относится к новой геометрии.
    const known=e&&p._bVersion!==version?poiBuilding(p):p._b;
    if(!e||known!==undefined&&e.b!==known||e.b&&e.polygon!==e.b.p){if(created>=2)continue;created++;
      e=cafeEntry(p,poiBuilding(p));}
    if(e.missing)continue;
    if(e.walkable===undefined||e.version!==version||e.home!==player.home){
      // Тот же порог, к которому ведёт маршрут. Глухая стена соседнего корпуса входом не станет.
      const x=e.x+e.b.sgn*e.uy*1.6,y=e.y-e.b.sgn*e.ux*1.6;
      e.walkable=!inBuilding(x,y)&&poiDist(p,x,y)<11;
      e.version=version;e.home=player.home;
    }
    if(!e.walkable)continue;
    if(e.minute!==minute){e.minute=minute;e.open=poiOpen(p);}
    if(e.open&&night>.02)litCafeDoors.push(e);
    const ex=EXT[0]*Math.min(3,e.b.hm),ey=EXT[1]*Math.min(3,e.b.hm);
    const paths=cafeDoorTemplates();ctx.save();ctx.transform(e.ux,e.uy,ex,ey,e.x,e.y);
    ctx.fillStyle='#355753';ctx.fill(paths[0]);ctx.fillStyle=e.open?(night>.3?'#FFE5A8':'#A8C9C1'):'#515B61';ctx.fill(paths[1]);
    ctx.fillStyle=p.t==='club'?'#6E2E58':p.t==='bar'?'#9C634D':'#467D69';ctx.fill(paths[2]);
    ctx.fillStyle='#EDE0BA';ctx.fill(paths[3]);ctx.restore();
    // Козырёк выступает над тротуаром: наружная нормаль фасада задаёт глубину.
    if(!e.canopy){
      const nx=e.b.sgn*e.uy,ny=-e.b.sgn*e.ux;
      const roof=new Path2D(),lip=new Path2D();
      const point=(along,out,height)=>[e.x+e.ux*along+nx*out+ex*height,e.y+e.uy*along+ny*out+ey*height];
      const a=point(-1.35,0,1.10),b=point(1.35,0,1.10),c=point(1.35,1.05,.94),d=point(-1.35,1.05,.94);
      roof.moveTo(...a);roof.lineTo(...b);roof.lineTo(...c);roof.lineTo(...d);roof.closePath();
      lip.moveTo(...d);lip.lineTo(...c);lip.lineTo(...point(1.35,1.05,.82));lip.lineTo(...point(-1.35,1.05,.82));lip.closePath();
      e.canopy={roof,lip};
    }
    ctx.fillStyle=p.t==='club'?'#845775':p.t==='bar'?'#b07658':'#5c947f';ctx.fill(e.canopy.roof);
    ctx.fillStyle=p.t==='club'?'#543448':p.t==='bar'?'#774b38':'#365c50';ctx.fill(e.canopy.lip);
  }
}
function drawCafeDoorLights(){
  for(const e of litCafeDoors){
    const nx=e.b.sgn*e.uy,ny=-e.b.sgn*e.ux;
    ctx.save();ctx.transform(nx,ny,e.ux,e.uy,e.x,e.y);
    ctx.drawImage(beamSprite,0,-2.1,4.2,4.2);
    ctx.drawImage(lampSprite,-1.45,-1.55,3.8,3.1);
    ctx.restore();
  }
}
const crossingPads=new WeakMap();
function drawCrosswalk(c,night){
  ctx.save();ctx.translate(c.x,c.y);ctx.rotate(Math.atan2(c.dy,c.dx));
  if(LOD>=1){
    // Узкая окантовка сохраняет контраст белой разметки на снегу и в свете фар.
    ctx.fillStyle=night>.5?'#5c6166':'#96958f';
    ctx.fillRect(-1.48,-c.hw+.17,2.96,2*c.hw-.34);
    let pads=crossingPads.get(c);
    if(!pads||pads.roads!==world.roads.length){
      pads={roads:world.roads.length,ends:[]};
      for(const side of [-1,1]){
        const d=side*(c.hw+.7),x=c.x-c.dy*d,y=c.y+c.dx*d;
        if(!onCarriageway(x,y)&&!inBuilding(x,y))pads.ends.push(d);
      }
      crossingPads.set(c,pads);
    }
    for(const d of pads.ends){
      ctx.fillStyle='#b88a46';ctx.fillRect(-1.43,d-.4,2.86,.8);
      ctx.fillStyle='#ebc779';ctx.fillRect(-1.36,d-.34,2.72,.66);
      if(LOD>=2){ctx.fillStyle='#bc944e';for(let i=-1.05;i<1.2;i+=.42)ctx.fillRect(i,d-.18,.10,.35);}
    }
  }
  ctx.fillStyle=night>.5?'#fff5d8':'#f1efe7';
  for(let u=-c.hw+.5;u<c.hw-.2;u+=1)ctx.fillRect(-1.4,u-.25,2.8,.5);
  ctx.restore();
}

const stopShelters=new Map(),stopAxes=new WeakMap();
function shelterSprite(tram,night){
  const key=(tram?2:0)+(night?1:0);
  if(stopShelters.has(key))return stopShelters.get(key);
  const tile=document.createElement('canvas');tile.width=176;tile.height=96;
  const g=tile.getContext('2d');g.setTransform(32,0,0,32,88,48);
  const box=(x,y,w,h,fill,r=0)=>{g.fillStyle=fill;if(r){rrect(g,x,y,w,h,r);g.fill();}else g.fillRect(x,y,w,h);};
  const paint=tram?'#78476d':'#315c74';
  box(-2.19,-.84,4.76,2.1,'rgba(28,38,43,.22)',.18);
  box(-2.34,-1.03,4.7,2.02,'#979d97',.14);box(-2.26,-.96,4.54,1.81,'#d7d4be',.1);
  // Стеклянные задние панели, спинка и деревянные планки скамейки.
  box(-2.11,-.77,3.8,1.08,'#344e56',.05);
  box(-2.02,-.68,1.74,.81,'#9cc0c3');box(-.17,-.68,1.75,.81,'#8fb1b3');
  g.strokeStyle='#d5e6db';g.lineWidth=.065;g.beginPath();g.moveTo(-1.85,-.54);g.lineTo(-1.38,.05);g.moveTo(-.11,-.58);g.lineTo(.38,.01);g.stroke();
  box(-1.77,.22,2.48,.45,'#485450',.06);box(-1.71,.19,2.36,.16,'#a8794e');box(-1.71,.39,2.36,.15,'#c39663');
  // Неглубокий козырёк, стойки, кассета расписания у открытого края.
  box(-2.27,-1.14,4.15,.56,paint,.08);box(-2.19,-1.08,3.97,.25,'#98aeb1',.04);
  box(-2.17,-.70,3.96,.07,night?'#ffe7a4':'#d7e5df');
  box(-2.12,-.64,.11,1.35,'#4e6469');box(1.63,-.64,.11,1.35,'#4e6469');
  box(1.18,-.44,.52,.86,'#344b55',.045);box(1.24,-.36,.40,.66,night?'#ffde91':'#f3edcf');
  box(1.29,-.23,.29,.08,paint);box(1.29,-.06,.22,.045,'#938c72');box(1.29,.07,.27,.045,'#938c72');
  stopShelters.set(key,tile);return tile;
}
let shelterLightTile=null;
function shelterLights(){
  if(shelterLightTile)return shelterLightTile;
  const tile=document.createElement('canvas');tile.width=176;tile.height=96;
  const g=tile.getContext('2d');g.setTransform(32,0,0,32,88,48);
  const light=g.createLinearGradient(0,-.7,0,.72);
  light.addColorStop(0,'rgba(255,218,156,.46)');light.addColorStop(1,'rgba(255,218,156,0)');
  g.fillStyle=light;g.fillRect(-2.10,-.66,3.8,1.38);
  g.fillStyle='#ffdd9b';g.fillRect(-2.12,-.70,3.91,.07);
  g.fillStyle='#ffdf98';g.fillRect(1.24,-.36,.40,.66);
  g.fillStyle='#8c7657';g.fillRect(1.29,-.23,.29,.08);g.fillRect(1.29,-.06,.22,.045);
  shelterLightTile=tile;return tile;
}
function drawStop(s,night=0){
  if(LOD===0){
    ctx.fillStyle='rgba(0,0,0,.18)';ctx.fillRect(s.x-1.4,s.y-.5,3,1.5);
    ctx.fillStyle=s.k==='tram'?'#C9B3D9':'#B9CCE3';rrect(ctx,s.x-1.5,s.y-.7,3,1.4,.2);ctx.fill();
    ctx.fillStyle=s.k==='tram'?'#8E3478':'#2F6DB5';ctx.beginPath();ctx.arc(s.x+1.1,s.y-.4,.45,0,TAU);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(s.x+1.1,s.y-.4,.2,0,TAU);ctx.fill();return;
  }
  let axis=stopAxes.get(s);
  if(!axis||axis.roads!==world.roads.length){
    const road=nearestRoadSeg(s.x,s.y,16),seg=road?.seg;
    let angle=0;
    if(seg&&seg.L>0){
      const dx=seg.bx-seg.ax,dy=seg.by-seg.ay;
      angle=Math.atan2(dy,dx);
      if(dx*(road.py-s.y)-dy*(road.px-s.x)<0)angle+=Math.PI;
    }
    axis={angle,roads:world.roads.length};stopAxes.set(s,axis);
  }
  ctx.save();ctx.translate(s.x,s.y);ctx.rotate(axis.angle);
  ctx.drawImage(shelterSprite(s.k==='tram',night>=.5),-2.75,-1.5,5.5,3);ctx.restore();
}
function drawStopNames(toS,z,stops,vehicles,night){
  const shown=new Map();
  ctx.font='600 10px "IBM Plex Sans",system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  const label=s=>{
    const [x,y]=toS(s.x,s.y),nearby=shown.get(s.n);
    if(nearby?.some(p=>Math.abs(p[0]-x)<p[2]&&Math.abs(p[1]-y)<56))return;
    const w=ctx.measureText(s.n).width+8,point=[x,y,w];
    let sx=x,sy=y-Math.max(13,2.35*z+5);
    // При встрече со стоящим вагоном ставим название сбоку от павильона.
    for(const box of vehicles){
      if(sx+w/2<=box.left||sx-w/2>=box.right||sy+6<box.top||sy-6>box.bottom)continue;
      const left=box.left-w/2-3,right=box.right+w/2+3;
      if(left>=w/2+2&&(x<=(box.left+box.right)/2||right>W-w/2-2))sx=left;
      else if(right<=W-w/2-2)sx=right;
      else sy=box.top-9;
    }
    if(underCityHud(sx,sy,w/2))return;
    if(nearby)nearby.push(point);else shown.set(s.n,[point]);
    ctx.lineWidth=3;ctx.strokeStyle=night>.5?'#232d3b':'#f6f7ed';ctx.strokeText(s.n,sx,sy);
    ctx.fillStyle=night>.5?'#f4eddd':'#254a5a';ctx.fillText(s.n,sx,sy);
  };
  const selected=currentAction?.tk==='stop'?currentAction.at:null;
  if(selected&&stops.includes(selected))label(selected);
  for(const s of stops)if(s!==selected)label(s);
}
function drawRouteBadge(b,sx,sy,z){
  const ref=String(b.route.ref),type=b.route.type;
  if(LOD===0){ctx.fillStyle=b.color;rrect(ctx,sx-14,sy-2.2*z-18,28,16,4);ctx.fill();ctx.fillStyle='#fff';ctx.fillText(ref,sx,sy-2.2*z-9.5);return;}
  const symbol=type==='tram'?'Тм':type==='trolleybus'?'Тб':'А';
  const top=(Math.abs(b.hy)*b.len+Math.abs(b.hx)*b.wid)*z/2;
  const y=Math.max(11,sy-top-11),w=Math.max(18,Math.min(60,ref.length*7+6)),left=sx-(w+18)/2;
  ctx.fillStyle='#1b2c33';rrect(ctx,left,y-8,w+18,16,4);ctx.fill();
  ctx.strokeStyle='#e6e5d7';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle=type==='tram'?'#754868':type==='trolleybus'?'#285d4f':'#8c393f';rrect(ctx,left+1,y-7,17,14,3);ctx.fill();
  ctx.fillStyle='#fff7e2';ctx.fillText(symbol,left+9,y+.5);ctx.fillStyle='#ffdc87';ctx.fillText(ref,left+18+w/2,y+.5,w-2);
  const halfWidth=(Math.abs(b.hx)*b.len+Math.abs(b.hy)*b.wid)*z/2;
  return {left:Math.min(left,sx-halfWidth),right:Math.max(left+w+18,sx+halfWidth),top:y-9,bottom:sy+top};
}
function drawJourneyHints(now,x0,y0,x1,y1){
  const hints=window.journeyVisualHints;if(!Array.isArray(hints))return;
  for(let i=0;i<Math.min(8,hints.length);i++){const h=hints[i];if(!h||(h.kind!=='boarding'&&h.kind!=='exiting'))continue;
    const age=now-h.startedAt,duration=Math.min(700,h.durationMs||450);
    if(!Number.isFinite(age)||age<0||age>=duration||!Number.isFinite(h.fromX)||!Number.isFinite(h.fromY)||!Number.isFinite(h.toX)||!Number.isFinite(h.toY))continue;
    if(Math.max(h.fromX,h.toX)<x0||Math.min(h.fromX,h.toX)>x1||Math.max(h.fromY,h.toY)<y0||Math.min(h.fromY,h.toY)>y1)continue;
    const dx=h.toX-h.fromX,dy=h.toY-h.fromY,L=Math.hypot(dx,dy);if(L>30)continue; // переходы метро не рисуем как шаг через город
    const phase=age/duration;ctx.save();ctx.fillStyle='#F6F0D2';ctx.strokeStyle='#24483F';ctx.lineWidth=.1;ctx.globalAlpha=reduceMotion?.75:(1-phase)*.9;
    const count=reduceMotion?1:3;
    for(let j=0;j<count;j++){const u=reduceMotion?1:clamp(phase*1.35-j*.16,0,1),side=j%2?-.18:.18;
      ctx.beginPath();ctx.ellipse(h.fromX+dx*u+(L?dy/L*side:0),h.fromY+dy*u-(L?dx/L*side:0),.34,.16,Math.atan2(dy,dx),0,TAU);ctx.fill();ctx.stroke();}
    ctx.restore();
  }
}
// ---------- спрайты ----------
function drawPerson(x,y,hx,hy,p,phase,o){
  if(LOD>0&&p.story&&p.story!=='stranger'&&!(o&&o.lying))return drawStoryPerson(x,y,hx,hy,p,phase,o);
  o=o||{};const S=o.scale||1;const hi=LOD>=2&&!o.lying;ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(hy,hx)+(o.lying?Math.PI/2:0));ctx.scale(S,S);
  const fem=!!p.female&&p.role!=='police';
  const hv=p.build==='heavy',bw=hv?0.54:(fem?0.34:0.48),bl=hv?0.78:(fem?0.5:0.58),ha=hv?0.88:0.66;
  ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(0.1,0.15,o.lying?1.1:hv?0.95:0.75,hv?0.75:0.55,0,0,TAU);ctx.fill();
  if(o.ring){ctx.strokeStyle='rgba(43,176,98,.9)';ctx.lineWidth=0.12;ctx.beginPath();ctx.arc(0,0,0.82,0,TAU);ctx.stroke();}
  const near=LOD>=1&&!o.lying;const still=o.moving===false||o.seated||o.lying;const animate=near&&!reduceMotion;
  const sw=still?0:Math.sin(phase)*(animate?0.55:0.3);
  if(animate){if(still){const salt=(p.clothes?p.clothes.charCodeAt(1):1)+(p.hair?p.hair.charCodeAt(2):0);ctx.scale(1+Math.sin(cityAnimT*2.1+salt)*0.055,1);}else ctx.translate(Math.abs(Math.sin(phase))*0.16,0);}
  const filming=LOD>0&&!o.lying&&p.item==='phone'&&o.filming;
  const nowT=o.time!=null?o.time:cityAnimT;
  const handX=o.waving?0.4+Math.sin(nowT*9)*.25:filming?0.9:sw,handY=o.waving?-ha*1.5:filming?-ha*0.8:-ha;
  if(o.bench){ctx.fillStyle='#C4A574';ctx.fillRect(-1.05,-0.22,2.1,0.36);ctx.fillStyle='#A8845A';ctx.fillRect(-1.05,-0.22,2.1,0.08);}
  if(near&&!o.seated&&(!still||hi)){if(fem){ctx.fillStyle=p.pants||'#6B3A58';ctx.beginPath();ctx.moveTo(-0.02,-0.18);ctx.lineTo(-0.02,0.18);ctx.lineTo(-0.5,0.46);ctx.lineTo(-0.5,-0.46);ctx.closePath();ctx.fill();}
    else{ctx.fillStyle=p.pants||'#2B2F3A';ctx.beginPath();ctx.ellipse(sw*1.1,-0.22,0.22,0.13,0,0,TAU);ctx.ellipse(-sw*1.1,0.22,0.22,0.13,0,0,TAU);ctx.fill();
    ctx.fillStyle='#1A1A1A';ctx.beginPath();ctx.ellipse(sw*1.1+0.16,-0.22,0.16,0.08,0,0,TAU);ctx.ellipse(-sw*1.1+0.16,0.22,0.16,0.08,0,0,TAU);ctx.fill();}}
  if((near&&(!still||o.waving))||hi||filming){ctx.strokeStyle=p.clothes;ctx.lineWidth=hv?0.26:0.2;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-0.05,-bl+0.06);ctx.lineTo(handX,handY);ctx.moveTo(-0.05,bl-0.06);ctx.lineTo(-sw,ha);ctx.stroke();}
  ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(handX,handY,0.16,0,TAU);ctx.arc(-sw,ha,0.16,0,TAU);ctx.fill();
  if(p.watch){ctx.fillStyle='#E8B830';ctx.beginPath();ctx.arc(handX-0.14,handY+0.02,0.09,0,TAU);ctx.fill();if(hi){ctx.fillStyle='#FFF3C4';ctx.beginPath();ctx.arc(handX-0.16,handY,0.035,0,TAU);ctx.fill();}}   // часы на руке — видно издалека
  ctx.fillStyle=p.clothes;rrect(ctx,-bw,-bl,bw*2,bl*2,hv?0.55:0.4);ctx.fill();
  if(near){ctx.fillStyle=shade(p.clothes,0.78);ctx.fillRect(-bw,-bl*0.15,bw*0.7,bl*1.2);ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(0.06,-0.14,0.09,0.28);ctx.strokeStyle='rgba(20,16,12,.45)';ctx.lineWidth=0.05;rrect(ctx,-bw,-bl,bw*2,bl*2,hv?0.55:0.4);ctx.stroke();}
  if(hv){ctx.fillStyle=p.clothes;ctx.beginPath();ctx.ellipse(0.32,0,0.44,0.6,0,0,TAU);ctx.fill();ctx.fillStyle=shade(p.clothes,1.3);ctx.beginPath();ctx.ellipse(0.4,0,0.3,0.42,0,0,TAU);ctx.fill();}   // живот вперёд, как у начальника
  if(p.tie){ctx.fillStyle='#F2F2EE';ctx.beginPath();ctx.ellipse(0.46,0,0.28,0.13,0,0,TAU);ctx.fill();ctx.fillStyle=p.tie;rrect(ctx,0.3,-0.06,hv?0.46:0.34,0.12,0.04);ctx.fill();}
  if(hi){ctx.fillStyle='rgba(255,255,255,.14)';rrect(ctx,-0.1,-bl+0.06,bw+0.04,bl*2-0.12,0.3);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.3)';ctx.lineWidth=0.05;rrect(ctx,-bw,-bl,bw*2,bl*2,hv?0.55:0.4);ctx.stroke();
    if(p.bag){ctx.fillStyle=p.bag;if(p.backpack)rrect(ctx,-0.62,-0.3,0.3,0.6,0.08);else rrect(ctx,-0.3,0.45,0.42,0.3,0.06);ctx.fill();}}
  if(p.role==='courier'){ctx.fillStyle='#2B2B2B';rrect(ctx,-0.52,-0.3,0.32,0.6,0.06);ctx.fill();}
  if(p.scarf){ctx.fillStyle=p.scarf;ctx.beginPath();ctx.ellipse(0.02,0,0.26,0.46,0,0,TAU);ctx.fill();if(hi){rrect(ctx,-0.46,0.14,0.36,0.14,0.05);ctx.fill();}}
  ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(0.05,0,hv?0.37:0.34,0,TAU);ctx.fill();
  const hs=fem&&p.hairStyle!==3&&p.hairStyle!==4?1:(p.hairStyle!=null?p.hairStyle:0);
  if(hs===4){ctx.fillStyle='#1E3480';ctx.beginPath();ctx.arc(0,0,0.36,0,TAU);ctx.fill();ctx.fillStyle='#E53935';ctx.fillRect(-0.05,-0.36,0.1,0.72);ctx.fillStyle='#0F1E55';ctx.beginPath();ctx.arc(0.22,0,0.2,0,TAU);ctx.fill();}
  else if(hs===3){ctx.fillStyle=shade(p.skin,0.92);ctx.beginPath();ctx.arc(-0.1,0,0.25,0,TAU);ctx.fill();}
  else if(hs===1){ctx.fillStyle=p.hair;ctx.beginPath();ctx.ellipse(-0.22,0,0.34,0.38,0,0,TAU);ctx.fill();ctx.beginPath();ctx.arc(-0.05,0,0.3,0,TAU);ctx.fill();}
  else if(hs===2){ctx.fillStyle=p.hair;ctx.beginPath();ctx.arc(-0.1,0,0.3,0,TAU);ctx.fill();}
  else{ctx.fillStyle=p.hair;ctx.beginPath();ctx.ellipse(-0.16,0,0.32,0.36,0,0,TAU);ctx.fill();}
  if(hi&&hs!==4){ctx.fillStyle='rgba(255,255,255,.25)';ctx.beginPath();ctx.arc(-0.12,-0.1,0.1,0,TAU);ctx.fill();}
  if(cam.z>9&&hs!==4&&!o.lying){ctx.fillStyle='#2C241F';ctx.beginPath();ctx.arc(0.18,-0.1,0.04,0,TAU);ctx.arc(0.18,0.1,0.04,0,TAU);ctx.fill();ctx.strokeStyle='rgba(140,70,64,.7)';ctx.lineWidth=0.028;ctx.beginPath();ctx.arc(0.24,0,0.055,0.35,1.15);ctx.stroke();}
  if(p.role==='guard'){ctx.fillStyle='#111';ctx.beginPath();ctx.arc(0,0,0.32,0,TAU);ctx.fill();}
  if(p.hat)drawHat(p.hat,hi);
  if(p.glasses&&(hi||o.shade)){ctx.strokeStyle=p.glasses;ctx.lineWidth=o.shade?0.08:0.05;ctx.beginPath();ctx.arc(0.3,-0.12,0.07,0,TAU);ctx.moveTo(0.37,0.12);ctx.arc(0.3,0.12,0.07,0,TAU);ctx.moveTo(0.3,-0.05);ctx.lineTo(0.3,0.05);ctx.stroke();
    if(o.shade){ctx.fillStyle='rgba(6,8,10,.88)';ctx.beginPath();ctx.arc(0.3,-0.12,0.065,0,TAU);ctx.arc(0.3,0.12,0.065,0,TAU);ctx.fill();}}
  // Предмет в свободной руке: сезонная сумка p.bag остаётся на другой стороне.
  // LOD 0 и лежащий человек — прежнее рисование, без предметов и вспышки.
  if(LOD>0&&p.item&&!o.lying)drawPersonItem(p.item,hi,handX,handY,filming,o.time);
  ctx.restore();}
// Обычная толпа проходит прежнее рисование; подготовленный костюм есть только у сюжетных людей.
const storyPersonLooks=new WeakMap();
function drawStoryPerson(x,y,hx,hy,p,phase,o){
  o=o||{};const story=p.story,guard=story==='guard';
  let cached=storyPersonLooks.get(p);
  if(!cached||cached.story!==story){
    const look=Object.create(p),props={story:{value:null},clothes:{value:story==='charmer'?'#B73861':guard?'#20282B':story==='waiter'?'#EEE8D8':p.clothes}};
    if(guard)props.build={value:'heavy'};
    Object.defineProperties(look,props);cached={story,look};storyPersonLooks.set(p,cached);
  }
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(hy,hx));ctx.scale(o.scale||1,o.scale||1);
  ctx.save();
  // Руки обычного спрайта скрыты за плечами; сложенные руки добавляются поверх тела.
  if(guard){ctx.beginPath();ctx.rect(-1,-.78,2,1.56);ctx.clip();}
  drawPerson(0,0,1,0,cached.look,guard?0:phase,{...o,scale:1});ctx.restore();
  if(LOD>=2)drawStoryCostume(story,p);ctx.restore();
}
function drawStoryCostume(story,p){
  if(story==='charmer'){
    ctx.fillStyle='#D78A9E';ctx.fillRect(.23,-.49,.07,.98);
    ctx.fillStyle='#65364A';rrect(ctx,-.24,.52,.45,.31,.06);ctx.fill();
    ctx.strokeStyle='#E2C790';ctx.lineWidth=.035;ctx.beginPath();ctx.arc(-.02,.55,.14,Math.PI,TAU);ctx.stroke();
    ctx.fillStyle='#E2C790';ctx.fillRect(-.06,.63,.1,.045);
  }else if(story==='guard'){
    ctx.strokeStyle='#111C20';ctx.lineWidth=.24;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(.05,-.65);ctx.lineTo(.65,.38);ctx.moveTo(.05,.65);ctx.lineTo(.6,-.38);ctx.stroke();
    ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(.6,-.38,.12,0,TAU);ctx.arc(.65,.38,.12,0,TAU);ctx.fill();
  }else if(story==='waiter'){
    ctx.fillStyle='#273B38';ctx.fillRect(-.35,-.42,.16,.84);
    ctx.fillStyle='#FAF5E7';rrect(ctx,-.16,-.86,.45,.31,.04);ctx.fill();
    ctx.strokeStyle='#B6AA91';ctx.lineWidth=.025;ctx.beginPath();ctx.moveTo(-.1,-.63);ctx.lineTo(.24,-.63);ctx.stroke();
  }
}
let phoneFlashSprite=null;
function drawPersonItem(item,hi,handX,handY,filming,time){
  if(item==='keys'&&!hi)return;
  ctx.save();ctx.translate(handX,handY);ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=0.12;ctx.strokeStyle='#34413F';
  switch(item){
    case 'phone':{
      ctx.translate(0.2,-0.22);
      // Один плавный цикл за 3 секунды; при уменьшении анимации — постоянный свет.
      if(filming){if(!phoneFlashSprite){phoneFlashSprite=document.createElement('canvas');phoneFlashSprite.width=phoneFlashSprite.height=64;
          const g=phoneFlashSprite.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,32);gr.addColorStop(0,'rgba(255,250,223,.8)');gr.addColorStop(0.35,'rgba(255,242,196,.35)');gr.addColorStop(1,'rgba(255,242,196,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);}
        const pulse=reduceMotion?0.45:0.5+0.5*Math.sin((time||0)*TAU/3),alpha=ctx.globalAlpha;
        ctx.globalAlpha=alpha*(0.35+0.45*pulse);ctx.drawImage(phoneFlashSprite,-0.7,-0.95,1.9,1.9);ctx.globalAlpha=alpha;}
      ctx.fillStyle='#24313D';ctx.strokeStyle='#E6EAE6';rrect(ctx,-0.24,-0.43,0.56,0.86,0.1);ctx.fill();ctx.stroke();
      ctx.fillStyle=filming?'#FFF5D5':'#80C8DE';ctx.fillRect(-0.12,-0.28,0.29,filming?0.22:0.52);
      if(hi){ctx.fillStyle='#10232B';ctx.beginPath();ctx.arc(0.04,-0.17,0.06,0,TAU);ctx.fill();ctx.fillStyle='#C4E5ED';ctx.fillRect(-0.09,0.27,0.23,0.04);}
      break;}
    case 'cart':{
      // Тележка перед человеком: ручка, корзина и два колеса читаются уже при z≈5,5.
      const cy=-handY;
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0.7,cy-0.65);ctx.lineTo(0.7,cy+0.65);ctx.lineTo(-handX,cy*2);ctx.stroke();
      ctx.fillStyle='#34413F';ctx.fillRect(1.05,cy-1.02,0.45,0.25);ctx.fillRect(1.05,cy+0.77,0.45,0.25);
      ctx.fillStyle='#B6573F';rrect(ctx,0.85,cy-0.78,1.45,1.56,0.16);ctx.fill();ctx.stroke();
      ctx.fillStyle='#E4C18B';ctx.fillRect(1.02,cy-0.6,1.08,1.2);
      if(hi){ctx.strokeStyle='#A77C4D';ctx.lineWidth=0.06;ctx.beginPath();ctx.moveTo(1.56,cy-0.6);ctx.lineTo(1.56,cy+0.6);ctx.moveTo(1.02,cy);ctx.lineTo(2.1,cy);ctx.stroke();
        ctx.fillStyle='#8A3C42';ctx.beginPath();ctx.arc(1.3,cy-0.32,0.2,0,TAU);ctx.arc(1.8,cy+0.3,0.23,0,TAU);ctx.fill();}
      break;}
    case 'guitar':
      ctx.translate(0.4,-0.27);ctx.fillStyle='#795133';ctx.fillRect(0.4,-0.13,1.35,0.26);ctx.fillRect(1.65,-0.2,0.36,0.4);
      ctx.fillStyle='#E4A656';ctx.beginPath();ctx.moveTo(-0.55,0);
      ctx.bezierCurveTo(-0.55,-0.66,0.1,-0.65,0.22,-0.34);ctx.bezierCurveTo(0.7,-0.6,0.97,-0.32,0.97,0);
      ctx.bezierCurveTo(0.97,0.32,0.7,0.6,0.22,0.34);ctx.bezierCurveTo(0.1,0.65,-0.55,0.66,-0.55,0);ctx.closePath();ctx.fill();ctx.stroke();
      if(hi){ctx.fillStyle='#493127';ctx.beginPath();ctx.arc(0.4,0,0.16,0,TAU);ctx.fill();ctx.fillRect(-0.2,-0.19,0.1,0.38);
        ctx.strokeStyle='#F7E7BA';ctx.lineWidth=0.035;ctx.beginPath();ctx.moveTo(-0.15,-0.06);ctx.lineTo(1.8,-0.06);ctx.moveTo(-0.15,0.06);ctx.lineTo(1.8,0.06);ctx.stroke();}
      break;
    case 'broom':
      ctx.strokeStyle='#735338';ctx.lineWidth=0.16;ctx.beginPath();ctx.moveTo(-0.28,0);ctx.lineTo(1.8,0);ctx.stroke();
      ctx.fillStyle='#D5AE63';ctx.strokeStyle='#735338';ctx.lineWidth=0.1;ctx.beginPath();ctx.moveTo(1.55,-0.18);ctx.lineTo(2.2,-0.55);ctx.lineTo(2.2,0.55);ctx.lineTo(1.55,0.18);ctx.closePath();ctx.fill();ctx.stroke();
      if(hi){ctx.beginPath();for(let j=-1;j<=1;j++){ctx.moveTo(1.66,j*0.1);ctx.lineTo(2.14,j*0.35);}ctx.stroke();ctx.fillStyle='#785C43';ctx.fillRect(1.55,-0.2,0.16,0.4);}
      break;
    case 'bag':
      ctx.strokeStyle='#43595B';ctx.beginPath();ctx.ellipse(0.15,-0.19,0.23,0.21,0,0,TAU);ctx.stroke();
      ctx.fillStyle='#719B95';rrect(ctx,-0.38,-0.88,1.05,0.65,0.12);ctx.fill();ctx.stroke();
      if(hi){ctx.fillStyle='#B9D3C5';ctx.fillRect(-0.24,-0.76,0.16,0.4);ctx.fillRect(0.32,-0.76,0.16,0.4);}
      break;
    case 'bottle':
      // Только непрозрачный бумажный пакет: ни горлышка, ни этикетки.
      ctx.fillStyle='#C8995D';ctx.strokeStyle='#715435';ctx.beginPath();ctx.moveTo(-0.2,0.03);ctx.lineTo(-0.31,-0.91);ctx.lineTo(0.34,-0.91);ctx.lineTo(0.26,0.03);ctx.closePath();ctx.fill();ctx.stroke();
      if(hi){ctx.fillStyle='#E6C48D';ctx.fillRect(-0.22,-0.85,0.47,0.15);ctx.strokeStyle='#AB7B47';ctx.lineWidth=0.06;ctx.beginPath();ctx.moveTo(0.13,-0.63);ctx.lineTo(0.16,-0.12);ctx.stroke();}
      break;
    case 'fishing':
      ctx.strokeStyle='#35535B';ctx.lineWidth=0.1;ctx.beginPath();ctx.moveTo(-0.25,0.06);ctx.quadraticCurveTo(1.1,-0.05,2.55,-0.65);ctx.stroke();
      if(hi){ctx.fillStyle='#A88C58';ctx.fillRect(-0.3,-0.08,0.6,0.17);ctx.fillStyle='#D8DCDC';ctx.beginPath();ctx.arc(0.25,0.16,0.16,0,TAU);ctx.fill();
        ctx.strokeStyle='#96A8A5';ctx.lineWidth=0.035;ctx.beginPath();ctx.moveTo(2.55,-0.65);ctx.quadraticCurveTo(2.8,-0.3,2.4,0.65);ctx.stroke();ctx.fillStyle='#C8583F';ctx.fillRect(2.34,0.54,0.12,0.22);}
      break;
    case 'keys':
      ctx.strokeStyle='#DAB652';ctx.lineWidth=0.09;ctx.beginPath();ctx.arc(0.16,-0.17,0.16,0,TAU);ctx.moveTo(0.31,-0.17);ctx.lineTo(0.7,-0.17);ctx.lineTo(0.7,-0.32);ctx.moveTo(0.53,-0.17);ctx.lineTo(0.53,-0.3);ctx.moveTo(0.24,-0.3);ctx.lineTo(0.54,-0.6);ctx.lineTo(0.65,-0.5);ctx.stroke();
      break;
  }
  ctx.restore();
}
// шапка сверху на голове (человек смотрит вдоль +x): вязаная, с помпоном, ушанка, тюбетейка, шляпа, кепка
function drawHat(h,hi){const c=h.c;if(h.k==='felt'){ctx.fillStyle=shade(c,0.82);ctx.beginPath();ctx.arc(0,0,0.46,0,TAU);ctx.fill();ctx.fillStyle=c;ctx.beginPath();ctx.arc(-0.02,0,0.27,0,TAU);ctx.fill();return;}
  if(h.k==='tub'){ctx.fillStyle=c;ctx.beginPath();ctx.arc(-0.06,0,0.23,0,TAU);ctx.fill();if(hi){ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=0.03;ctx.beginPath();ctx.arc(-0.06,0,0.15,0,TAU);ctx.stroke();}return;}
  if(h.k==='ush'){ctx.fillStyle=shade(c,0.8);ctx.beginPath();ctx.ellipse(0.04,-0.31,0.16,0.1,0,0,TAU);ctx.ellipse(0.04,0.31,0.16,0.1,0,0,TAU);ctx.fill();}
  ctx.fillStyle=c;ctx.beginPath();ctx.arc(-0.03,0,0.32,0,TAU);ctx.fill();
  if(h.k==='cap'){ctx.fillStyle=shade(c,0.75);ctx.beginPath();ctx.ellipse(0.3,0,0.14,0.22,0,0,TAU);ctx.fill();}
  if(hi){ctx.fillStyle='rgba(255,255,255,.18)';ctx.beginPath();ctx.arc(-0.1,-0.1,0.1,0,TAU);ctx.fill();}
  if(h.k==='pom'){ctx.fillStyle=shade(c,1.25);ctx.beginPath();ctx.arc(-0.14,0,0.11,0,TAU);ctx.fill();}}
function drawRollingWheels(L,Wd,t,roll,hi){
  const spin=roll>0.35&&!reduceMotion,ang=spin?t*roll*1.5:0,rad=Math.min(0.28,Wd*0.16);
  if(!hi){ctx.fillStyle='#1A1A1A';ctx.beginPath();for(const sx of [-L*0.32,L*0.32])for(const sy of [-1,1]){const wy=sy*(Wd/2-0.02);ctx.moveTo(sx+rad,wy);ctx.arc(sx,wy,rad,0,TAU);}ctx.fill();}
  if(!spin)return;ctx.fillStyle='#E6E6E6';ctx.beginPath();
  for(const sx of [-L*0.32,L*0.32])for(const sy of [-1,1]){const wy=sy*(hi?Wd/2-0.1:Wd/2-0.02),px=sx+Math.cos(ang)*0.12,py=wy+Math.sin(ang)*0.07;ctx.moveTo(px+0.05,py);ctx.arc(px,py,0.05,0,TAU);}ctx.fill();
}
// Сложный рисунок Зиланта растеризуем один раз. Кэш общий для всех масштабов.
const civicFlagCache={};
function civicFlagImage(id){
  if(civicFlagCache[id])return civicFlagCache[id];
  const img=document.getElementById(id);
  if(!img?.complete||!img.naturalWidth)return null;
  const c=document.createElement('canvas');
  c.height=144;c.width=id==='kazanFlag'?216:288;
  const g=c.getContext('2d');
  if(!g)return img;
  g.drawImage(img,0,0,c.width,c.height);
  return civicFlagCache[id]=c;
}
function drawCivicFlag(b,z,ex,ey){
  const city=b.n==='Казанская Ратуша';
  const image=civicFlagImage(city?'kazanFlag':'rtFlag');
  if(!image)return;
  const [left,top,right,bottom]=b.bb;
  const x=left+(right-left)*(city ? .47 : .64)+ex,y=top+(bottom-top)*(city ? .31 : .77)+ey;
  const h=clamp(3.6*z,16,44),w=h*(city?1.5:2),pole=h*1.9;
  const gust=reduceMotion?0:Math.sin(cityAnimT*2.4+x)*.036;
  ctx.save();ctx.translate(x,y);ctx.scale(1/z,1/z);
  ctx.fillStyle='rgba(20,27,31,.29)';ctx.beginPath();ctx.ellipse(1,0,h*.16,h*.067,0,0,TAU);ctx.fill();
  ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-pole-1);
  ctx.lineWidth=Math.max(2,h*.11);ctx.strokeStyle='#485455';ctx.stroke();
  ctx.lineWidth=Math.max(1,h*.055);ctx.strokeStyle='#f8ecd3';ctx.stroke();
  ctx.translate(0,-pole);ctx.fillStyle='#f4c356';ctx.beginPath();ctx.arc(0,-1.8,h*.077,0,TAU);ctx.fill();
  // Меняем только наклон полотнища. Белая полоса флага РТ остаётся 1/15 высоты.
  ctx.transform(1,gust,0,1,1,0);
  ctx.fillStyle='rgba(24,32,37,.23)';ctx.fillRect(1,1.5,w,h);
  ctx.drawImage(image,0,0,w,h);
  ctx.lineWidth=.7;ctx.strokeStyle='rgba(20,36,42,.5)';ctx.strokeRect(0,0,w,h);
  ctx.restore();
}
const TATAR_FLAG_SPOTS=[
  {id:'kremlin',name:'Казанский Кремль',ll:[55.7986,49.1058],s:1.35,kremlin:true},
  {id:'kul-sharif',name:'Кул-Шариф',ll:[55.7983,49.1052],s:1.15},
  {id:'chasha',name:'Центр семьи «Казан»',ll:[55.8127,49.1084],s:1.3},
  {id:'palace',name:'Дворец земледельцев',ll:[55.8005,49.1121],s:1.15},
  {id:'bauman',name:'Улица Баумана',ll:[55.7916,49.1135],s:1.2},
  {id:'tukay',name:'Площадь Тукая',ll:[55.7868,49.1221],s:1.15},
  {id:'freedom',name:'Площадь Свободы',ll:[55.7972,49.1243],s:1.25},
  {id:'millennium',name:'Мост Миллениум',ll:[55.8122,49.1388],s:1.25},
  {id:'embankment',name:'Кремлёвская набережная',ll:[55.8027,49.1072],s:1.1},
  {id:'akbars-arena',name:'Ак Барс Арена',ll:[55.8209,49.1609],s:1.3},
  {id:'tatneft-arena',name:'Татнефть Арена',ll:[55.8178,49.1319],s:1.2},
  {id:'kamal',name:'Театр им. Г. Камала',ll:[55.7834,49.1157],s:1.15},
  {id:'circus',name:'Казанский цирк',ll:[55.7978,49.0984],s:1.1},
  {id:'station',name:'Вокзал Казань-1',ll:[55.7885,49.1011],s:1.15},
  {id:'river-port',name:'Речной порт',ll:[55.7745,49.0853],s:1.15},
  {id:'gorky-park',name:'Парк им. Горького',ll:[55.7988,49.1502],s:1.1},
  {id:'old-tatar',name:'Старо-Татарская слобода',ll:[55.7798,49.1165],s:1.15},
  {id:'black-lake',name:'Парк «Чёрное озеро»',ll:[55.7962,49.1166],s:1.05},
  {id:'victory-park',name:'Парк Победы',ll:[55.8295,49.1055],s:1.15},
  {id:'uritsky',name:'Московский район',ll:[55.8290,49.0642],s:1.15}
];
function drawTatarFlag(x,y,scale,phase,z,night){
  const zoomBoost=z?Math.min(3.1,Math.max(1.15,2.15/Math.max(z,0.55))):1.15;
  const k=(scale||1)*zoomBoost;
  const poleH=8.4*k,fw=5.4*k,fh=2.7*k;
  // Пропорции флага Республики Татарстан 7:1:7; на мелком зуме гарантируем читаемость белой полосы
  const minWhite=z?(1.45/Math.max(z,0.55)):0;
  const baseSide=fh*(7/15),hWhite=Math.min(fh*0.16,Math.max(fh*(1/15),minWhite));
  const hGreen=hWhite>fh*(1/15)?(fh-hWhite)/2:baseSide,hRed=hGreen;
  const wave1=!reduceMotion?Math.sin(cityAnimT*2.8+(phase||0))*0.24*k:0;
  const wave2=!reduceMotion?Math.sin(cityAnimT*2.8+(phase||0)-1.1)*0.38*k:0;
  const nt=night||0;
  ctx.save();
  ctx.translate(x,y);
  // Лёгкая архитектурная подсветка флагштока и полотнища ночью
  if(nt>0.2){
    const gx=0.08*k+fw*0.5,gy=-poleH+fh*0.55;
    const gr=Math.max(fw*1.05,5.5*k);
    const glow=ctx.createRadialGradient(gx,gy,0.4*k,gx,gy,gr);
    glow.addColorStop(0,`rgba(255,244,210,${(0.36*nt).toFixed(3)})`);
    glow.addColorStop(0.55,`rgba(180,235,200,${(0.16*nt).toFixed(3)})`);
    glow.addColorStop(1,'rgba(255,244,210,0)');
    ctx.fillStyle=glow;
    ctx.beginPath();ctx.arc(gx,gy,gr,0,TAU);ctx.fill();
  }
  // Тень и основание флагштока
  ctx.fillStyle='rgba(0,0,0,.26)';
  ctx.beginPath();ctx.ellipse(0.32*k,0.12*k,0.55*k,0.24*k,0,0,TAU);ctx.fill();
  ctx.strokeStyle=nt>0.25?'#FFF8E6':'#F4F0E8';ctx.lineWidth=Math.max(0.18,0.16*k);
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-poleH);ctx.stroke();
  ctx.fillStyle='#F2CA5C';ctx.beginPath();ctx.arc(0,-poleH,0.26*k,0,TAU);ctx.fill();
  // Полотнище флага Республики Татарстан (7:1:7: #009246 / #FFFFFF / #CE1126)
  const stripes=[['#009246',0,hGreen],['#FFFFFF',hGreen,hWhite],['#CE1126',hGreen+hWhite,hRed]];
  const topY=-poleH+0.1*k;
  const x0=0.1*k,x1=x0+fw*0.5,x2=x0+fw;
  for(const [col,off,sh] of stripes){
    const y0=topY+off;
    ctx.fillStyle=col;
    ctx.beginPath();
    ctx.moveTo(x0,y0);
    ctx.lineTo(x1,y0+wave1);
    ctx.lineTo(x2,y0+wave2);
    ctx.lineTo(x2,y0+sh+wave2);
    ctx.lineTo(x1,y0+sh+wave1);
    ctx.lineTo(x0,y0+sh);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle=nt>0.25?'rgba(255,255,255,.32)':'rgba(0,0,0,.22)';ctx.lineWidth=Math.max(0.06,0.05*k);
  ctx.beginPath();
  ctx.moveTo(x0,topY);ctx.lineTo(x1,topY+wave1);ctx.lineTo(x2,topY+wave2);
  ctx.lineTo(x2,topY+fh+wave2);ctx.lineTo(x1,topY+fh+wave1);ctx.lineTo(x0,topY+fh);
  ctx.closePath();ctx.stroke();
  ctx.restore();
}
function drawCityFlags(z,vx0,vy0,vx1,vy1,night){
  if(!world||!world.meta)return;
  const pad=34/Math.max(z,0.5);
  for(let i=0;i<TATAR_FLAG_SPOTS.length;i++){
    const sp=TATAR_FLAG_SPOTS[i];
    let fx,fy;
    if(sp.kremlin&&world.kremlin){fx=world.kremlin.x+16;fy=world.kremlin.y+8;}
    else if(typeof llToXY==='function'){const p=llToXY(sp.ll);fx=p[0];fy=p[1];}
    else{const m=world.meta;fx=(sp.ll[1]-m.lon0)*m.mlon;fy=-(sp.ll[0]-m.lat0)*m.mlat;}
    if(fx<vx0-pad||fx>vx1+pad||fy<vy0-pad||fy>vy1+pad)continue;
    drawTatarFlag(fx,fy,sp.s,i*0.73,z,night);
  }
}
if(typeof window!=='undefined'){window.TATAR_FLAG_SPOTS=TATAR_FLAG_SPOTS;window.drawTatarFlag=drawTatarFlag;window.drawCityFlags=drawCityFlags;}
function drawSkyWash(night){if(night<0.08)return;const dusk=night<0.62,a=dusk?Math.min(0.42,night*0.85):Math.min(0.34,(night-0.28)*0.5);if(a<0.03)return;
  const g=ctx.createLinearGradient(0,0,0,H*0.62);if(dusk){g.addColorStop(0,`rgba(255,112,58,${a})`);g.addColorStop(0.42,`rgba(255,176,104,${a*0.55})`);g.addColorStop(1,'rgba(255,176,104,0)');}
  else{g.addColorStop(0,`rgba(12,20,48,${a})`);g.addColorStop(0.7,`rgba(18,28,62,${a*0.35})`);g.addColorStop(1,'rgba(12,20,48,0)');}
  ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle=g;ctx.fillRect(0,0,W,H*0.62);ctx.restore();}
function drawSkyBirds(night){
  if(reduceMotion||LOD<1||night>0.72||seasonLookNow==='winter'||seasonLookNow==='bare')return;const w=typeof weather!=='undefined'&&weather.kind;if(w==='rain'||w==='snow'||w==='fog')return;
  ctx.save();ctx.strokeStyle='rgba(28,36,32,.72)';ctx.lineWidth=1.7;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
  const t=cityAnimT;for(let i=0;i<5;i++){const x=((t*(22+i*9)+i*180)%(W+140))-70;const y=128+(i*97)%Math.max(140,Math.floor(H*0.5))+Math.sin(t*0.8+i)*12;const flap=Math.sin(t*6+i*1.7)*6;ctx.moveTo(x-8,y-flap);ctx.lineTo(x,y);ctx.lineTo(x+8,y-flap);}ctx.stroke();ctx.restore();
}
function drawCarSprite(x,y,hx,hy,L,Wd,color,kind,t,ex){ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(hy,hx));const hi=LOD>=2;
  ctx.fillStyle='rgba(0,0,0,.25)';rrect(ctx,-L/2+0.25,-Wd/2+0.3,L,Wd,0.5);ctx.fill();
  if(hi){ctx.fillStyle='#1A1A1A';for(const sx of [-L*0.3,L*0.3]){rrect(ctx,sx-0.36,-Wd/2-0.06,0.72,0.3,0.08);ctx.fill();rrect(ctx,sx-0.36,Wd/2-0.24,0.72,0.3,0.08);ctx.fill();}}
  if(LOD>=1)drawRollingWheels(L,Wd,t,ex&&!ex.crashed?(ex.roll||0):0,hi);
  const body=ex&&ex.crashed?shade(color,0.72):color;ctx.fillStyle=body;rrect(ctx,-L/2,-Wd/2,L,Wd,0.45);ctx.fill();
  if(hi){ctx.fillStyle='rgba(255,255,255,.16)';rrect(ctx,-L/2+0.5,-0.32,L-1,0.64,0.3);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=0.06;rrect(ctx,-L/2,-Wd/2,L,Wd,0.45);ctx.stroke();
    ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=0.05;ctx.beginPath();ctx.moveTo(L*0.3,-Wd/2);ctx.lineTo(L*0.3,Wd/2);ctx.moveTo(-L*0.02,-Wd/2);ctx.lineTo(-L*0.02,-Wd/2+0.3);ctx.moveTo(-L*0.02,Wd/2);ctx.lineTo(-L*0.02,Wd/2-0.3);ctx.stroke();
    ctx.fillStyle=shade(color,0.8);rrect(ctx,L*0.12,-Wd/2-0.16,0.32,0.18,0.05);ctx.fill();rrect(ctx,L*0.12,Wd/2-0.02,0.32,0.18,0.05);ctx.fill();}
  ctx.fillStyle=shade(color,0.86);rrect(ctx,-L*0.18,-Wd/2+0.22,L*0.46,Wd-0.44,0.3);ctx.fill();
  ctx.fillStyle='rgba(30,40,55,.78)';rrect(ctx,L*0.27,-Wd/2+0.22,L*0.14,Wd-0.44,0.15);ctx.fill();rrect(ctx,-L*0.3,-Wd/2+0.25,L*0.1,Wd-0.5,0.1);ctx.fill();
  if(typeof nightAmount==='function'&&nightAmount()>0.4){ctx.fillStyle='rgba(255,214,150,.55)';rrect(ctx,-L*0.16,-Wd/2+0.28,L*0.4,Wd-0.56,0.12);ctx.fill();}
  if(hi){ctx.fillStyle='rgba(255,255,255,.3)';ctx.beginPath();ctx.moveTo(L*0.29,-Wd/2+0.26);ctx.lineTo(L*0.38,-Wd/2+0.26);ctx.lineTo(L*0.31,Wd/2-0.3);ctx.lineTo(L*0.29,Wd/2-0.3);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(30,40,55,.6)';ctx.fillRect(-L*0.16,-Wd/2+0.08,L*0.42,0.12);ctx.fillRect(-L*0.16,Wd/2-0.2,L*0.42,0.12);
    ctx.fillStyle='#F4F4F4';ctx.fillRect(-L/2+0.08,-0.26,0.14,0.52);ctx.fillStyle='#F4F4F4';ctx.fillRect(L/2-0.22,-0.26,0.14,0.52);}
  ctx.fillStyle='#FFF6D0';ctx.fillRect(L/2-0.35,-Wd/2+0.15,0.3,0.35);ctx.fillRect(L/2-0.35,Wd/2-0.5,0.3,0.35);
  ctx.fillStyle='#E53935';ctx.fillRect(-L/2+0.05,-Wd/2+0.15,0.25,0.35);ctx.fillRect(-L/2+0.05,Wd/2-0.5,0.25,0.35);
  if(ex&&ex.neon){ctx.strokeStyle='#5CFFF6';ctx.lineWidth=0.28;rrect(ctx,-L/2,-Wd/2,L,Wd,0.45);ctx.stroke();ctx.strokeStyle='#FF4AD8';ctx.lineWidth=0.12;rrect(ctx,-L/2+0.18,-Wd/2+0.16,L-0.36,Wd-0.32,0.35);ctx.stroke();ctx.fillStyle='rgba(92,255,246,.7)';ctx.fillRect(-L/2,-Wd/2-0.16,L,0.16);ctx.fillStyle='rgba(255,74,216,.7)';ctx.fillRect(-L/2,Wd/2,L,0.16);}
  if(kind==='police'){ctx.fillStyle='#2D4A9E';ctx.fillRect(-L/2+0.6,-Wd/2,L-1.2,0.32);ctx.fillRect(-L/2+0.6,Wd/2-0.32,L-1.2,0.32);if(ex&&ex.flash&&!reduceMotion){const on=Math.floor(t*6)%2===0;ctx.fillStyle=on?'#2F6BFF':'#FF3B3B';ctx.fillRect(-0.35,-0.65,0.7,0.5);ctx.fillStyle=on?'#FF3B3B':'#2F6BFF';ctx.fillRect(-0.35,0.15,0.7,0.5);}else{ctx.fillStyle='#2D4A9E';ctx.fillRect(-0.35,-0.65,0.7,1.3);}}
  if(kind==='amb'){ctx.fillStyle='#D8323C';ctx.fillRect(-0.3,-0.8,0.6,1.6);ctx.fillRect(-0.9,-0.3,1.8,0.6);ctx.fillRect(-L/2+0.5,-Wd/2,L-1,0.25);ctx.fillRect(-L/2+0.5,Wd/2-0.25,L-1,0.25);if(ex&&ex.flash&&!reduceMotion){const on=Math.floor(t*6)%2===0;ctx.fillStyle=on?'#2F6BFF':'#8CB4FF';ctx.fillRect(L*0.28,-0.7,0.5,0.45);ctx.fillRect(L*0.28,0.25,0.5,0.45);}}
  if(kind==='taxi'){ctx.fillStyle='#222';for(let i=0;i<4;i++){ctx.fillRect(-L/2+0.4+i*0.9,-Wd/2,0.45,0.22);ctx.fillRect(-L/2+0.85+i*0.9,Wd/2-0.22,0.45,0.22);}ctx.fillStyle='#FFD54F';ctx.fillRect(-0.4,-0.35,0.8,0.7);}
  if(kind==='share'){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-L*0.05,0,0.38,0,TAU);ctx.fill();ctx.fillStyle=color;ctx.beginPath();ctx.arc(-L*0.05,0,0.2,0,TAU);ctx.fill();}
  if(ex&&ex.crashed){if(!reduceMotion&&Math.floor(t*2)%2===0){ctx.fillStyle='#FFB400';ctx.fillRect(L/2-0.4,-Wd/2,0.4,0.4);ctx.fillRect(L/2-0.4,Wd/2-0.4,0.4,0.4);ctx.fillRect(-L/2,-Wd/2,0.4,0.4);ctx.fillRect(-L/2,Wd/2-0.4,0.4,0.4);}ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(L/2-0.9,-Wd/2+0.2,0.6,Wd-0.4);}
  ctx.restore();}
function drawBusSprite(b){ctx.save();ctx.translate(b.x,b.y);ctx.rotate(Math.atan2(b.hy,b.hx));const L=b.len,Wd=b.wid,busType=b.route.type;const hi=LOD>=2;
  ctx.fillStyle='rgba(0,0,0,.28)';rrect(ctx,-L/2+0.35,-Wd/2+0.4,L,Wd,0.5);ctx.fill();
  if(hi){ctx.fillStyle='#1A1A1A';for(const sx of [-L*0.3,L*0.32]){rrect(ctx,sx-0.45,-Wd/2-0.06,0.9,0.3,0.08);ctx.fill();rrect(ctx,sx-0.45,Wd/2-0.24,0.9,0.3,0.08);ctx.fill();}}
  if(LOD>=1)drawRollingWheels(L,Wd,cityAnimT,b.speed||0,hi);
  ctx.fillStyle=b.color;rrect(ctx,-L/2,-Wd/2,L,Wd,0.5);ctx.fill();ctx.fillStyle=LOD>=1?(busType==='tram'?'#c5b5bc':busType==='trolleybus'?'#bbcec7':'#d9d4c6'):shade(b.color,1.12);rrect(ctx,-L/2+0.4,-Wd/2+0.45,L-0.8,Wd-0.9,0.3);ctx.fill();
  if(hi){
    ctx.fillStyle='#70828a';rrect(ctx,-L*.25,-.53,1.75,1.06,.16);ctx.fill();
    ctx.fillStyle='#c9d1c9';for(let i=0;i<5;i++)ctx.fillRect(-L*.25+.18+i*.29,-.37,.11,.73);
    ctx.fillStyle='#4b6267';rrect(ctx,L*.14,-.38,1.1,.76,.10);ctx.fill();
    ctx.fillStyle='#a7b9b6';ctx.fillRect(L*.14+.1,-.28,.9,.42);
  }
  const busGlow=typeof nightAmount==='function'?nightAmount():0;
  ctx.fillStyle=busGlow>0.35?`rgba(255,206,120,${0.4+0.45*busGlow})`:'rgba(30,40,55,.7)';const n=Math.floor((L-2)/1.2);for(let i=0;i<n;i++){const x=-L/2+1+i*1.2;ctx.fillRect(x,-Wd/2+0.08,0.9,0.3);ctx.fillRect(x,Wd/2-0.38,0.9,0.3);}ctx.fillRect(L/2-0.7,-Wd/2+0.25,0.5,Wd-0.5);
  if(hi){ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=0.04;for(let i=0;i<n;i++){const x=-L/2+1+i*1.2;ctx.strokeRect(x,Wd/2-0.38,0.9,0.3);ctx.strokeRect(x,-Wd/2+0.08,0.9,0.3);}
    ctx.strokeStyle='rgba(0,0,0,.45)';ctx.lineWidth=0.06;for(const dx of [L*0.3,-L*0.1,-L*0.4]){ctx.beginPath();ctx.moveTo(dx,Wd/2-0.42);ctx.lineTo(dx,Wd/2);ctx.moveTo(dx+0.7,Wd/2-0.42);ctx.lineTo(dx+0.7,Wd/2);ctx.stroke();}
    ctx.fillStyle='#FFE082';ctx.fillRect(L/2-0.72,-0.6,0.12,1.2);}
  ctx.fillStyle='#FFF6D0';ctx.fillRect(L/2-0.3,-Wd/2+0.15,0.25,0.4);ctx.fillRect(L/2-0.3,Wd/2-0.55,0.25,0.4);
  if(LOD>=1){
    ctx.fillStyle='#263e49';rrect(ctx,L/2-1.18,-Wd/2+.24,.86,Wd-.48,.16);ctx.fill();
    ctx.fillStyle='#799fa8';ctx.fillRect(L/2-1.04,-Wd/2+.38,.19,Wd-.76);
    if(b.dwell>0&&b.nextStop){ctx.fillStyle='#ffdb83';for(const dx of [-L*.12,L*.30])ctx.fillRect(dx,Wd/2-.15,.83,.22);}
  }
  if(busType==='tram'){
    ctx.strokeStyle=LOD>=1?'#354552':'rgba(0,0,0,.5)';ctx.lineWidth=LOD>=1?.15:.12;
    ctx.beginPath();ctx.moveTo(-1,0);ctx.lineTo(.26,-.67);ctx.lineTo(1.54,0);ctx.lineTo(.26,.67);ctx.closePath();ctx.stroke();
    if(hi){ctx.fillStyle='#677582';ctx.fillRect(.18,-.92,.17,1.84);}
  }else if(busType==='trolleybus'){
    ctx.strokeStyle='#34464b';ctx.lineWidth=LOD>=1?.16:.1;
    ctx.beginPath();ctx.moveTo(.45,-.26);ctx.lineTo(-L*.43,-.75);ctx.moveTo(.45,.26);ctx.lineTo(-L*.43,.75);ctx.stroke();
  }
  ctx.restore();}
function drawScooter(x,y,hx,hy){ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(hy,hx));ctx.fillStyle='rgba(0,0,0,.2)';ctx.fillRect(-0.6,-0.05,1.3,0.35);
  // На обычном масштабе читается Т-образный силуэт; мелкие ручки и фонарь остаются только в LOD 2.
  if(LOD>=1){ctx.strokeStyle='#F5F0FF';ctx.lineWidth=0.65;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-0.65,0);ctx.lineTo(0.55,0);ctx.moveTo(0.55,-0.55);ctx.lineTo(0.55,0.55);ctx.stroke();}
  ctx.fillStyle='#2B2B2B';rrect(ctx,-0.65,-0.17,1.2,0.34,0.1);ctx.fill();ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-0.6,0,0.17,0,TAU);ctx.arc(0.6,0,0.17,0,TAU);ctx.fill();ctx.fillStyle='#7B61FF';ctx.fillRect(-0.3,-0.12,0.6,0.24);ctx.strokeStyle='#333';ctx.lineWidth=LOD>=1?0.2:0.09;ctx.beginPath();ctx.moveTo(0.55,LOD>=1?-0.55:-0.38);ctx.lineTo(0.55,LOD>=1?0.55:0.38);ctx.stroke();if(LOD>=2){ctx.fillStyle='#444';ctx.beginPath();ctx.arc(0.55,-0.55,0.07,0,TAU);ctx.arc(0.55,0.55,0.07,0,TAU);ctx.fill();ctx.fillStyle='#FFF';ctx.fillRect(0.62,-0.06,0.08,0.12);}ctx.restore();}
function drawBicycle(x,y,hx,hy){ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(hy,hx));
  ctx.strokeStyle='#263733';ctx.lineWidth=LOD>=1?.2:.16;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-1.05,0);ctx.lineTo(-.48,0);ctx.moveTo(.48,0);ctx.lineTo(1.05,0);ctx.stroke();
  ctx.strokeStyle=LOD>=1?'#E4F3DA':'#367952';ctx.lineWidth=LOD>=1?.56:.3;ctx.beginPath();ctx.moveTo(-.75,0);ctx.lineTo(.75,0);ctx.moveTo(.65,-.5);ctx.lineTo(.65,.5);ctx.stroke();
  if(LOD>=1){ctx.strokeStyle='#367952';ctx.lineWidth=.22;ctx.beginPath();ctx.moveTo(-.75,0);ctx.lineTo(.65,0);ctx.moveTo(.65,-.5);ctx.lineTo(.65,.5);ctx.stroke();ctx.fillStyle='#27342C';ctx.fillRect(-.45,-.28,.38,.56);}
  if(LOD>=2){ctx.strokeStyle='#A2AAA0';ctx.lineWidth=.07;ctx.strokeRect(-1.05,-.12,.57,.24);ctx.strokeRect(.48,-.12,.57,.24);ctx.fillStyle='#EED788';ctx.fillRect(.83,-.1,.12,.2);}
  ctx.restore();}
function myMapPortrait(){return player.mapPortrait&&ownsMapPortrait()&&player.avatarImg;}
function drawMapPortrait(x,y,r,img,me){
  ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.clip();
  ctx.drawImage(img,x-r,y-r,2*r,2*r);ctx.restore();
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.strokeStyle=me?'#186846':'#203745';ctx.lineWidth=r*.22;ctx.stroke();
  ctx.strokeStyle='#fff';ctx.lineWidth=r*.09;ctx.stroke();
}
function cosmeticBag(me,persona){return me?(player&&player.cosmetics||{}):(persona&&persona.cs||{});}
function drawCosmeticAura(x,y,r){ctx.save();const g=ctx.createRadialGradient(x,y,r*0.15,x,y,r);g.addColorStop(0,'rgba(255,214,90,.72)');g.addColorStop(0.55,'rgba(255,186,40,.28)');g.addColorStop(1,'rgba(255,186,40,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();}
// Свечение поверх ночного затемнения: иначе аура и неон гаснут вместе с улицей.
function drawCosmeticLights(toS){
  ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);
  const glow=(x,y)=>{const [sx,sy]=toS(x,y),r=Math.max(26,3.1*(cam.z||1));const g=ctx.createRadialGradient(sx,sy,r*0.1,sx,sy,r);g.addColorStop(0,'rgba(255,220,90,.7)');g.addColorStop(0.5,'rgba(255,170,30,.32)');g.addColorStop(1,'rgba(255,170,30,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(sx,sy,r,0,TAU);ctx.fill();};
  const neon=(x,y,hx,hy,L,Wd)=>{const [sx,sy]=toS(x,y),z=cam.z||1;ctx.save();ctx.translate(sx,sy);ctx.rotate(Math.atan2(hy||0,hx||1));ctx.strokeStyle='#7AFFF8';ctx.lineWidth=Math.max(2.5,0.28*z);ctx.strokeRect(-L*z/2,-Wd*z/2,L*z,Wd*z);ctx.strokeStyle='#FF4AD8';ctx.lineWidth=Math.max(1.4,0.12*z);ctx.strokeRect(-L*z/2+3,-Wd*z/2+2,L*z-6,Wd*z-4);ctx.restore();};
  const carish=k=>k&&k!=='scooter'&&k!=='bike'&&k!=='moto';
  if(player.cosmetics&&!player.bus&&!player.inside){
    if(player.cosmetics.aura)glow(player.x,player.y);
    if(player.cosmetics.carneon&&player.vehicle&&carish(player.vehicle.kind))neon(player.x,player.y,player.hx,player.hy,(player.vehicle.spec&&player.vehicle.spec.len)||4.6,(player.vehicle.spec&&player.vehicle.spec.wid)||1.9);
    else if(player.cosmetics.carneon&&typeof ownCar!=='undefined'&&ownCar&&(ownCar.parked||ownCar.towed))neon(ownCar.x,ownCar.y,ownCar.hx,ownCar.hy,ownCar.len||4.6,ownCar.wid||1.9);
  }
  for(const pr of peerRender.values()){if(pr.b||pr.room)continue;if(pr.cs&&pr.cs.aura)glow(pr.x,pr.y);if(pr.cs&&pr.cs.carneon&&pr.veh&&carish(pr.veh.kind))neon(pr.x,pr.y,pr.hx,pr.hy,(pr.veh.spec&&pr.veh.spec.len)||4.6,(pr.veh.spec&&pr.veh.spec.wid)||1.9);}
  ctx.restore();
}
function drawPlayerWorld(x,y,hx,hy,veh,persona,t,me,photo){
  const bag=cosmeticBag(me,persona);
  if(bag.aura)drawCosmeticAura(x,y,veh?4.6:2.7);
  if(veh){if(veh.kind==='scooter'){drawScooter(x,y,hx,hy);drawPerson(x-hx*0.1,y-hy*0.1,hx,hy,persona,0,{moving:false,ring:me,scale:1.3});}
    else if(veh.kind==='bike'){drawBicycle(x,y,hx,hy);drawPerson(x-hx*.15,y-hy*.15,hx,hy,persona,0,{moving:false,ring:me,scale:1.15});}
    else{if(veh.ferz&&typeof ferzAura==='function')ferzAura(x,y,4.6);drawCarSprite(x,y,hx,hy,veh.kind==='own'?(veh.spec&&veh.spec.len||4.6):4.5,veh.kind==='own'?(veh.spec&&veh.spec.wid||1.9):1.9,veh.ferz?'#141414':(veh.kind==='taxi'?'#F4C542':(veh.color||'#C62828')),veh.kind==='own'?'own':veh.kind==='taxi'?'taxi':'share',t,{crashed:veh.crashed,roll:veh.crashed?0:(veh.speed||0),neon:!!bag.carneon});}
    if(veh.ferz&&typeof ferzMark==='function')ferzMark({x,y,hx,hy,wid:veh.spec&&veh.spec.wid||2.1,plate:veh.plate||'ХАН 999',who:me?'Вы · Ферзь':'Ферзь'});
    if(me){ctx.strokeStyle='rgba(43,176,98,.9)';ctx.lineWidth=0.25;ctx.beginPath();ctx.arc(x,y,veh.kind==='scooter'||veh.kind==='bike'?1.3:3.1,0,TAU);ctx.stroke();}return;}
  if(player.state==='hurt'&&me){drawPerson(x,y,hx,hy,persona,0,{lying:true,scale:1.5});return;}
  if(me&&window.cityBenchSit){drawPerson(x,y,hx,hy,persona,0,{moving:false,seated:true,bench:true,ring:me,scale:1.8});return;}
  if(photo){drawMapPortrait(x,y,13/cam.z,photo,me);return;}
  const phase=me?player.phase:(persona&&Number.isFinite(persona.phase)?persona.phase:0);
  const moving=me?!!player.stepping:!!(persona&&persona.moving);
  drawPerson(x,y,hx,hy,persona,phase,{moving,ring:me,scale:1.8,time:cityAnimT});}
function labelPlayer(sx,sy,name,me,img,frame,gold,tag){tag=typeof tag==='string'?tag.slice(0,16):'';ctx.save();ctx.font='600 12px "IBM Plex Sans",system-ui';ctx.textAlign='left';ctx.textBaseline='middle';const tw=ctx.measureText(name).width;const aw=img?22:0;let bw=0;if(tag){ctx.font='600 10px "IBM Plex Sans",system-ui';bw=ctx.measureText(tag).width+10;}const w=tw+14+aw+bw;const x0=sx-w/2,y0=sy-26;
  ctx.fillStyle=gold?'#E6A817':me?'rgba(43,176,98,.95)':'rgba(20,30,26,.85)';rrect(ctx,x0,y0,w,22,8);ctx.fill();
  if(gold){ctx.strokeStyle='#FFF6C8';ctx.lineWidth=2;rrect(ctx,x0,y0,w,22,8);ctx.stroke();}
  if(frame)drawNameFrame(frame,x0,y0,w);
  if(img){ctx.save();ctx.beginPath();ctx.arc(x0+12,y0+11,9,0,TAU);ctx.clip();ctx.drawImage(img,x0+3,y0+2,18,18);ctx.restore();}
  ctx.font='600 12px "IBM Plex Sans",system-ui';ctx.fillStyle=gold?'#3A2500':me?'#0B2B17':'#fff';ctx.fillText(name,x0+7+aw,y0+11.5);
  if(tag){ctx.font='600 10px "IBM Plex Sans",system-ui';ctx.fillStyle=gold?'#5A3A08':me?'#145C32':'#F6D48A';ctx.fillText(tag,x0+7+aw+tw+8,y0+11.5);}
  ctx.restore();
  if(me&&cam.z>=3)return {x:x0-3,y:y0-4,w:w+(frame?17:6),h:30};}
// рамка имени из вещей: обводка; «значок» — точка у имени, «снежинка» — ❄ сбоку, «гирлянда» — огоньки по верху
function drawNameFrame(f,x0,y0,w){ctx.save();if(f.k!=='pin'){ctx.strokeStyle=f.c;ctx.lineWidth=f.k==='thread'?1:2.2;rrect(ctx,x0-1.5,y0-1.5,w+3,25,9.5);ctx.stroke();}
  if(f.k==='pin'){ctx.fillStyle=f.c;ctx.beginPath();ctx.arc(x0+w+5,y0+11,4,0,TAU);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.stroke();}
  if(f.k==='flake'){ctx.fillStyle=f.c;ctx.font='13px system-ui';ctx.textAlign='center';ctx.fillText('❄',x0+w+8,y0+11.5);}
  if(f.k==='garland'){const cols=['#F2C14E','#E24B6A','#2E9BD6','#6BCB77'];for(let i=0,n=Math.max(3,Math.floor(w/12));i<n;i++){ctx.fillStyle=cols[i%4];ctx.beginPath();ctx.arc(x0+6+i*(w-12)/(n-1),y0-1.5,2,0,TAU);ctx.fill();}}
  ctx.restore();}
let miniBg=null;
function renderMini(){const tn=performance.now();if(!renderMini.t||tn-renderMini.t>500){renderMini.t=tn;renderMini.vis=mini.offsetParent!==null;}if(!renderMini.vis)return;/* видимость — раз в полсекунды: offsetParent каждый кадр пересчитывал раскладку страницы */const mw=mini.width,mh=mini.height;const bb=world.bbox;const sx=mw/(bb[2]-bb[0]),sy=mh/(bb[3]-bb[1]);const s=Math.min(sx,sy);const ox=(mw-(bb[2]-bb[0])*s)/2,oy=(mh-(bb[3]-bb[1])*s)/2;
  if(!miniBg){miniBg=document.createElement('canvas');miniBg.width=mw;miniBg.height=mh;const m=miniBg.getContext('2d');m.fillStyle='#DAD5C7';m.fillRect(0,0,mw,mh);m.setTransform(s,0,0,s,ox-bb[0]*s,oy-bb[1]*s);for(const a of world.areas){if(a.k!=='water'&&a.k!=='park'&&a.k!=='forest')continue;m.fillStyle=AREA_FILL[a.k];m.beginPath();m.moveTo(a.p[0],a.p[1]);for(let i=2;i<a.p.length;i+=2)m.lineTo(a.p[i],a.p[i+1]);m.closePath();m.fill();}
    for(const w of world.walls||[]){if(w.k!=='kremlin')continue;m.strokeStyle='#C9B79A';m.lineWidth=14;m.beginPath();m.moveTo(w.p[0],w.p[1]);for(let i=2;i<w.p.length;i+=2)m.lineTo(w.p[i],w.p[i+1]);m.stroke();}
    m.lineCap='round';for(const r of world.roads){if(r.c>7)continue;m.strokeStyle=r.c<=4?'#fff':'#EFEBE2';m.lineWidth=r.c<=4?10:5;m.beginPath();const p0=world.nodes[r.p[0]];m.moveTo(p0[0],p0[1]);for(let i=1;i<r.p.length;i++){const p=world.nodes[r.p[i]];m.lineTo(p[0],p[1]);}m.stroke();}}
  mctx.setTransform(1,0,0,1,0,0);mctx.drawImage(miniBg,0,0);mctx.setTransform(s,0,0,s,ox-bb[0]*s,oy-bb[1]*s);
  for(const b of buses){mctx.fillStyle=b.color;mctx.beginPath();mctx.arc(b.x,b.y,9,0,TAU);mctx.fill();}
  for(const r of rallies){mctx.fillStyle=RALLY_KIND[r.kind].color;mctx.beginPath();mctx.arc(r.sq.x,r.sq.y,22,0,TAU);mctx.fill();}
  for(const ac of accidents){mctx.fillStyle='#DC3A44';mctx.beginPath();mctx.arc(ac.x,ac.y,16,0,TAU);mctx.fill();}
  for(const pr of peerRender.values()){mctx.fillStyle='#4A90E2';mctx.beginPath();mctx.arc(pr.x,pr.y,12,0,TAU);mctx.fill();}
  mctx.fillStyle='#2BB062';mctx.beginPath();mctx.arc(player.x,player.y,14,0,TAU);mctx.fill();mctx.strokeStyle='#fff';mctx.lineWidth=5;mctx.stroke();
  if(ownCar&&player.hasCar){const cx=player.vehicle&&player.vehicle.kind==='own'?player.vehicle.x:ownCar.towed&&ownCar.lot?ownCar.lot.x:ownCar.x,cy=player.vehicle&&player.vehicle.kind==='own'?player.vehicle.y:ownCar.towed&&ownCar.lot?ownCar.lot.y:ownCar.y;
    mctx.fillStyle=ownCar.towed?'#2D4A9E':'#C62828';mctx.beginPath();mctx.arc(cx,cy,11,0,TAU);mctx.fill();mctx.strokeStyle='#fff';mctx.lineWidth=3;mctx.stroke();}
  if(!reduceMotion){mctx.strokeStyle='rgba(43,176,98,.85)';mctx.lineWidth=3;mctx.beginPath();mctx.arc(player.x,player.y,22+6*Math.sin(tn/280),0,TAU);mctx.stroke();}
  const z=cam.z;mctx.strokeStyle='rgba(20,30,26,.5)';mctx.lineWidth=4;mctx.strokeRect(cam.x-W/2/z,cam.y-H/2/z,W/z,H/z);}

// ---------- мелкий масштаб: готовая картинка города + движущиеся точки ----------
let overview=null;let OV_S=0.75;
// обзорная картинка всей карты: не больше ~9 млн точек (iOS не держит холст больше ~16 млн, а память телефона не резиновая)
function buildOverview(){const bb=world.bbox;const px=matchMedia('(pointer:coarse)').matches||(navigator.deviceMemory||8)<=4?4e6:9e6;   // на телефоне — 4 млн точек: вдвое быстрее строится и меньше памяти, чёткость дают плитки
  OV_S=Math.min(0.75,Math.sqrt(px/((bb[2]-bb[0])*(bb[3]-bb[1]))));const w=Math.ceil((bb[2]-bb[0])*OV_S),h=Math.ceil((bb[3]-bb[1])*OV_S);const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
  g.fillStyle=GROUND;g.fillRect(0,0,w,h);g.setTransform(OV_S,0,0,OV_S,-bb[0]*OV_S,-bb[1]*OV_S);
  const pl=p=>{g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();};
  for(const a of world.areas){g.fillStyle=AREA_FILL[a.k]||'#ddd';pl(a.p);g.fill();}
  if(world.kremlin&&world.kremlin.hull){g.fillStyle='#ECE5D6';g.beginPath();world.kremlin.hull.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.fill();}
  g.lineCap='round';g.lineJoin='round';const byC=[[],[],[],[],[],[],[],[],[],[],[],[],[]];for(const r of world.roads)byC[r.c].push(r);
  const strokeC=(list,color,wd)=>{g.strokeStyle=color;g.lineWidth=wd;g.beginPath();for(const r of list){const p0=world.nodes[r.p[0]];g.moveTo(p0[0],p0[1]);for(let i=1;i<r.p.length;i++){const q=world.nodes[r.p[i]];g.lineTo(q[0],q[1]);}}g.stroke();};
  for(let c=10;c<=12;c++)strokeC(byC[c],'#D2CCBC',2.2);
  strokeC(byC[9],'#DAD3C3',9);
  for(let c=8;c>=0;c--)strokeC(byC[c],'#9C9A94',ROAD_W[c]+3.5);
  for(let c=8;c>=0;c--)strokeC(byC[c],c<=4?'#FFFFFF':'#F1EFEA',ROAD_W[c]+1.5);
  for(const b of world.buildings){g.fillStyle=b.roof;pl(b.p);g.fill();}
  g.strokeStyle='rgba(60,50,40,.35)';g.lineWidth=0.8;for(const b of world.buildings){if(b.area<300)continue;pl(b.p);g.stroke();}
  for(const w of world.walls||[]){if(w.k!=='kremlin')continue;g.strokeStyle='#FFFFFF';g.lineWidth=5;g.beginPath();g.moveTo(w.p[0],w.p[1]);for(let i=2;i<w.p.length;i+=2)g.lineTo(w.p[i],w.p[i+1]);g.stroke();}
  overview=c;}
// подгруженный кусок дорисовываем на обзорную картинку (выгруженные остаются на ней — как память о виденном)
function overviewAddPart(rec){
  if(rec.key&&typeof chunkSize==='function'){const C=chunkSize();const [cx,cy]=rec.key.split('_').map(Number);ovtDrop(cx*C-60,cy*C-60,(cx+1)*C+60,(cy+1)*C+60);}
  if(!overview)return;const g=overview.getContext('2d');const bb=world.bbox;g.setTransform(OV_S,0,0,OV_S,-bb[0]*OV_S,-bb[1]*OV_S);
  const pl=p=>{g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();};
  for(const a of rec.areas){g.fillStyle=AREA_FILL[a.k]||'#ddd';pl(a.p);g.fill();}
  g.lineCap='round';g.lineJoin='round';g.strokeStyle='#D2CCBC';g.lineWidth=2.2;g.beginPath();for(const r of rec.roads){if(r.c<10)continue;const p0=world.nodes[r.p[0]];g.moveTo(p0[0],p0[1]);for(let i=1;i<r.p.length;i++){const q=world.nodes[r.p[i]];g.lineTo(q[0],q[1]);}}g.stroke();
  for(const r of rec.roads){if(r.c!==8)continue;g.strokeStyle='#9C9A94';g.lineWidth=ROAD_W[8]+3.5;g.beginPath();const p0=world.nodes[r.p[0]];g.moveTo(p0[0],p0[1]);for(let i=1;i<r.p.length;i++){const q=world.nodes[r.p[i]];g.lineTo(q[0],q[1]);}g.stroke();g.strokeStyle='#F1EFEA';g.lineWidth=ROAD_W[8]+1.5;g.stroke();}
  for(const b of rec.buildings){g.fillStyle=b.roof;pl(b.p);g.fill();}
  g.strokeStyle='rgba(60,50,40,.35)';g.lineWidth=0.8;for(const b of rec.buildings){if(b.area<300)continue;pl(b.p);g.stroke();}}
// ---------- обзор плитками: чётко на любом отдалении ----------
// Одна картинка на всю Казань — около 0,1 точки на метр (больше не влезает в память телефона), на среднем масштабе она мутная.
// Поверх неё — плитки 512×512 в разрешении текущего масштаба из тех же данных: не больше ~8 мс рисования за кадр, готовые хранятся,
// подгруженный квартал стирает плитки на своём месте — они перерисуются уже с домами. Пока плитки нет, видна общая картинка.
const OVT={px:512,tiles:new Map(),max:32};
function ovtScale(z){const r=z*DPR/OV_S;if(r<1.3)return 0;return Math.min(1.6,OV_S*Math.pow(2,Math.ceil(Math.log2(r))));}
function ovtDraw(s,tx,ty){const T=OVT.px/s,x0=tx*T,y0=ty*T,x1=x0+T,y1=y0+T;const c=document.createElement('canvas');c.width=c.height=OVT.px;const g=c.getContext('2d');
  g.fillStyle=GROUND;g.fillRect(0,0,OVT.px,OVT.px);g.setTransform(s,0,0,s,-x0*s,-y0*s);
  const pl=p=>{g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();};
  const hit=bb=>bb[2]>=x0&&bb[0]<=x1&&bb[3]>=y0&&bb[1]<=y1;
  for(const a of world.areas){if(!hit(a.bb))continue;g.fillStyle=AREA_FILL[a.k]||'#ddd';pl(a.p);g.fill();}
  if(world.kremlin&&world.kremlin.hull){g.fillStyle='#ECE5D6';g.beginPath();world.kremlin.hull.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.fill();}
  g.lineCap='round';g.lineJoin='round';const byC=[[],[],[],[],[],[],[],[],[],[],[],[],[]];roadsIn(x0,y0,x1,y1,r=>byC[r.c].push(r));
  const strokeC=(list,color,wd)=>{if(!list.length)return;g.strokeStyle=color;g.lineWidth=wd;g.beginPath();for(const r of list){const p0=world.nodes[r.p[0]];g.moveTo(p0[0],p0[1]);for(let i=1;i<r.p.length;i++){const q=world.nodes[r.p[i]];g.lineTo(q[0],q[1]);}}g.stroke();};
  for(let k=10;k<=12;k++)strokeC(byC[k],'#D2CCBC',2.2);
  strokeC(byC[9],'#DAD3C3',9);
  for(let k=8;k>=0;k--)strokeC(byC[k],'#9C9A94',ROAD_W[k]+3.5);
  for(let k=8;k>=0;k--)strokeC(byC[k],k<=4?'#FFFFFF':'#F1EFEA',ROAD_W[k]+1.5);
  const bs=[];world.bgrid.query(x0,y0,x1,y1,b=>{bs.push(b);});
  for(const b of bs){g.fillStyle=b.roof;pl(b.p);g.fill();}
  g.strokeStyle='rgba(60,50,40,.35)';g.lineWidth=0.8;for(const b of bs){if(b.area<300)continue;pl(b.p);g.stroke();}
  for(const w of world.walls||[]){if(w.k!=='kremlin'||!hit(w.bb))continue;g.strokeStyle='#FFFFFF';g.lineWidth=5;g.beginPath();g.moveTo(w.p[0],w.p[1]);for(let i=2;i<w.p.length;i+=2)g.lineTo(w.p[i],w.p[i+1]);g.stroke();}
  return c;}
function ovtRender(z,vx0,vy0,vx1,vy1){const s=ovtScale(z);if(!s)return;const T=OVT.px/s,o=0.6/z;
  // хранить вдвое больше, чем видно (большой экран), и считать время только на рисование новых плиток — хотя бы одна за кадр
  const tx0=Math.floor(vx0/T),tx1=Math.floor(vx1/T),ty0=Math.floor(vy0/T),ty1=Math.floor(vy1/T);OVT.max=Math.max(32,2*(tx1-tx0+1)*(ty1-ty0+1));let spent=0,drew=0;
  for(let tx=tx0;tx<=tx1;tx++)for(let ty=ty0;ty<=ty1;ty++){const k=s+':'+tx+':'+ty;let c=OVT.tiles.get(k);
    if(c){OVT.tiles.delete(k);OVT.tiles.set(k,c);}
    else{if(drew&&spent>8)continue;const t1=performance.now();c=ovtDraw(s,tx,ty);spent+=performance.now()-t1;drew++;OVT.tiles.set(k,c);if(OVT.tiles.size>OVT.max)OVT.tiles.delete(OVT.tiles.keys().next().value);}
    ctx.drawImage(c,tx*T,ty*T,T+o,T+o);}}
function ovtDrop(x0,y0,x1,y1){for(const k of [...OVT.tiles.keys()]){const [s,tx,ty]=k.split(':').map(Number);const T=OVT.px/s;if(tx*T<=x1&&(tx+1)*T>=x0&&ty*T<=y1&&(ty+1)*T>=y0)OVT.tiles.delete(k);}}
function renderOverview(z,t,toS,vx0,vy0,vx1,vy1,night){if(!overview)buildOverview();const bb=world.bbox;
  ctx.imageSmoothingEnabled=true;ctx.drawImage(overview,bb[0],bb[1],bb[2]-bb[0],bb[3]-bb[1]);ovtRender(z,vx0,vy0,vx1,vy1);
  if(night>0.02){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.globalCompositeOperation='multiply';ctx.fillStyle=`rgba(${Math.round(255-175*night)},${Math.round(255-160*night)},${Math.round(255-95*night)},1)`;ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation='source-over';}
  drawSkyWash(night);
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const dot=(x,y,r,c)=>{const [sx,sy]=toS(x,y);if(sx<-5||sx>W+5||sy<-5||sy>H+5)return;ctx.fillStyle=c;ctx.beginPath();ctx.arc(sx,sy,r,0,TAU);ctx.fill();};
  if(z>0.4)for(const w of walkers){if(w.bus||w.inside)continue;dot(w.x,w.y,1.2,w.p.clothes);}
  for(const c of cars)dot(c.x,c.y,1.8,c.kind==='police'?'#2D4A9E':c.kind==='amb'?'#D8323C':c.color);
  ctx.font='700 9px "JetBrains Mono",monospace';ctx.textAlign='center';ctx.textBaseline='middle';
  for(const b of buses){const [sx,sy]=toS(b.x,b.y);if(sx<-10||sx>W+10||sy<-10||sy>H+10)continue;ctx.fillStyle=b.color;rrect(ctx,sx-9,sy-6,18,12,3);ctx.fill();ctx.fillStyle='#fff';ctx.fillText(b.route.ref,sx,sy+0.5);}
  for(const pr of peerRender.values()){const [sx,sy]=toS(pr.x,pr.y);if(pr.mapPortrait&&pr.img&&!pr.veh&&!pr.b){drawMapPortrait(sx,sy,8,pr.img,false);continue;}ctx.fillStyle='#4A90E2';ctx.beginPath();ctx.arc(sx,sy,6,0,TAU);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();}
  if(companion&&!companion.w.inside)dot(companion.w.x,companion.w.y,4,'#2BB062');
  {const [sx,sy]=toS(player.x,player.y);const photo=myMapPortrait();if(photo&&!player.vehicle&&!player.bus&&!player.inside)drawMapPortrait(sx,sy,10,photo,true);else{ctx.fillStyle='#2BB062';ctx.beginPath();ctx.arc(sx,sy,7,0,TAU);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.stroke();}}
  if(ownCar&&player.hasCar){const cx=player.vehicle&&player.vehicle.kind==='own'?player.vehicle.x:ownCar.towed&&ownCar.lot?ownCar.lot.x:ownCar.x,cy=player.vehicle&&player.vehicle.kind==='own'?player.vehicle.y:ownCar.towed&&ownCar.lot?ownCar.lot.y:ownCar.y;const [ox,oy]=toS(cx,cy);ctx.fillStyle=ownCar.towed?'#2D4A9E':'#C62828';ctx.beginPath();ctx.arc(ox,oy,6,0,TAU);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();ctx.font='700 11px "IBM Plex Sans",system-ui';ctx.fillStyle='#fff';ctx.textAlign='center';ctx.fillText(ownCar.towed?'штрафстоянка':String(ownCar.model||'ваша машина').slice(0,22),ox,oy-12);}
  if(typeof routeOverlay==='function')routeOverlay(toS);
  window.cityStatues?.draw(toS,z);
  drawRallyLabels(toS,z);drawCompanionMark(toS,z);drawSituations(toS,z);
  ctx.font='700 11px "IBM Plex Sans",system-ui';ctx.textAlign='center';for(const ac of accidents){if(ac.medical)continue;const [sx,sy]=toS(ac.x,ac.y);ctx.fillStyle='rgba(220,58,68,.95)';rrect(ctx,sx-22,sy-26,44,18,5);ctx.fill();ctx.fillStyle='#fff';ctx.fillText('ДТП',sx,sy-17);}
  {const [sx,sy]=toS(player.x,player.y);labelPlayer(sx,sy-10,player.name,true,myMapPortrait()&&!player.vehicle?null:player.avatarImg,myLook().frame,!!(player.cosmetics&&player.cosmetics.namegold),typeof cityFame==='object'&&cityFame.tag?cityFame.tag():'');}
  renderMini();}
