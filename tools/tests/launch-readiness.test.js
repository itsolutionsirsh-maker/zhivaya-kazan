const test=require('node:test');
const assert=require('node:assert');
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const P=require('../../site/js/city-pulse.js');
const html=fs.readFileSync(path.join(__dirname,'../../site/zhivaya-kazan.html'),'utf8');
const renderSrc=fs.readFileSync(path.join(__dirname,'../../site/js/render.js'),'utf8');
const serverSrc=fs.readFileSync(path.join(__dirname,'../../server/node/server.js'),'utf8');

test('флаги Татарстана 7:1:7 расставлены по >=15 знаковым точкам Казани и видны на обычном зуме',()=>{
  assert.match(renderSrc,/if\(z>0\.55&&night<=0\.2\)drawCityFlags\(z,vx0,vy0,vx1,vy1,0\)/);
  assert.match(renderSrc,/if\(z>0\.55&&night>0\.2\)drawCityFlags\(z,vx0,vy0,vx1,vy1,night\)/);
  assert.match(renderSrc,/#009246/);
  assert.match(renderSrc,/#FFFFFF/);
  assert.match(renderSrc,/#CE1126/);
  assert.match(renderSrc,/7\/15/);
  assert.match(renderSrc,/1\/15/);
  const spotsMatch=renderSrc.match(/const TATAR_FLAG_SPOTS=\[[\s\S]*?\];/);
  assert.ok(spotsMatch,'TATAR_FLAG_SPOTS defined');
  const spots=vm.runInNewContext(spotsMatch[0]+'TATAR_FLAG_SPOTS;');
  assert.ok(spots.length>=15,'at least 15 flag spots, got '+spots.length);
  assert.ok(html.includes('viewBox="0 0 30 15"'));
  assert.ok(html.includes('fill="#009246"')&&html.includes('fill="#CE1126"'));
});

test('дворы и районы открыты для новичка с первой минуты',()=>{
  const store={};
  const sandbox={
    window:{},
    localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}},
    PROG:{tut:{i:0,end:false},days:{total:1},c:{},folk:[]},
    clock:{day:1},
    document:{readyState:'complete',addEventListener(){},getElementById(){return null;}},
    addEvent(){},setHint(){},progSave(){},
    tutList:()=>[{id:'tut-walk'},{id:'tut-cafe'},{id:'tut-eat'},{id:'tut-talk'}]
  };
  sandbox.window=sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../site/js/onboarding.js'),'utf8'),sandbox);
  assert.equal(sandbox.cityOnboard.veteran(),false);
  assert.equal(sandbox.cityOnboard.yardsOpen(),true);
});

test('видео-интро, 3 маршрута, «Пульс Казани» без фейкового онлайна и «Кто рядом»',()=>{
  assert.equal(P.pickIntroVideo(false).src,'img/video/arrival-intro.mp4');
  assert.equal(P.pickIntroVideo(true).src,'img/video/arrival-intro-mobile.mp4');
  for(const f of ['arrival-intro.mp4','arrival-intro.webp','arrival-intro-mobile.mp4','arrival-intro-mobile.webp']){
    assert.ok((fs.existsSync(path.join(__dirname,'../../site/img/video',f))?fs.statSync(path.join(__dirname,'../../site/img/video',f)).size:fs.statSync(path.join(__dirname,'../../site/img/video',f+'.b64')).size)>1000,f);
  }
  const zeroText=P.formatPulseText({online:0,hotspots:[]});
  assert.ok(!/\d/.test(zeroText),'no fake numbers when online is 0: '+zeroText);
  assert.equal(P.formatHudPulse(0),'Кто рядом');
  assert.match(P.formatPulseText({online:4,hotspots:[{name:'Баумана',count:3}]}),/4 игрока.*Баумана/);
  assert.equal(P.formatHudPulse(4),'4 в городе');

  const sorted=P.nearbyPeers([
    {presence:{x:100,y:0},profile:{name:'Тимур'}},
    {presence:{x:25,y:0,room:'Кофейня'},profile:{name:'Алина'}}
  ],{x:0,y:0});
  assert.equal(sorted.length,2);
  assert.equal(sorted[0].name,'Алина');
  assert.equal(sorted[0].dist,25);

  assert.ok(html.includes('id="arrivalIntroModal"'));
  assert.ok(html.includes('id="arrivalSkipBtn"'));
  assert.ok(html.includes('data-arrival-route="bauman"'));
  assert.ok(html.includes('data-arrival-route="yards"'));
  assert.ok(html.includes('data-arrival-route="statue"'));
  assert.ok(html.includes('id="nearbyPlayersModal"'));
  assert.ok(html.includes('id="cityPulseBtn"'));
  assert.ok(serverSrc.includes("if(a==='pulse')"));
});

test('старт v2: маршруты без пейвола и стены входа, защита 3 минут, звук на интро, компактный вход и 9 видео локаций',()=>{
  const pulseSrc=fs.readFileSync(path.join(__dirname,'../../site/js/city-pulse.js'),'utf8');
  const streetSrc=fs.readFileSync(path.join(__dirname,'../../site/js/sit-street.js'),'utf8');
  const scamSrc=fs.readFileSync(path.join(__dirname,'../../site/js/sit-scam.js'),'utf8');
  const vibesSrc=fs.readFileSync(path.join(__dirname,'../../site/js/venue-vibes.js'),'utf8');

  // 1) No paywall click on statue route; guest yard scene present
  assert.ok(!pulseSrc.includes("getElementById('statueBtn')"),'statue route must not click paywall statueBtn');
  assert.ok(pulseSrc.includes('openStatueStarterScene'));
  assert.ok(pulseSrc.includes('openYardGuestScene'));

  // 2) 180s newcomer grace period guards quarrel and scamcall
  assert.ok(pulseSrc.includes('GRACE_MS=180000'));
  assert.ok(streetSrc.includes('zkGraceActive'));
  assert.ok(scamSrc.includes('zkGraceActive'));

  // 3) Welcome screen decluttered: no old trailer inside #profileIntro, mute button on intro, real today pulse
  const introBlock=html.match(/id="profileIntro"[^>]*>[\s\S]*?<\/p>/);
  assert.ok(introBlock && !introBlock[0].includes('city-trailer'),'old trailer removed from #profileIntro');
  assert.ok(html.includes('id="arrivalMuteBtn"'));
  assert.ok(html.includes('id="profileAccountDetails"'));
  assert.ok(html.includes('id="profileDistrictDetails"'));
  assert.match(P.formatPulseText({online:0,today:7,hotspots:[]}),/7 игроков/);

  // 4) All 9 Wave 1 location videos + webp posters present and wired in venue-vibes.js
  for(const loc of ['loc-tea','loc-bar','loc-club','loc-yard','loc-kaban','loc-kremlin','loc-embankment','loc-bauman','loc-cafe']){
    const mp4=path.join(__dirname,'../../site/img/video',loc+'.mp4');
    const webp=path.join(__dirname,'../../site/img/video',loc+'.webp');
    assert.ok((fs.existsSync(mp4)?fs.statSync(mp4).size:fs.statSync(mp4+'.b64').size)>50000,loc+'.mp4');
    assert.ok((fs.existsSync(webp)?fs.statSync(webp).size:fs.statSync(webp+'.b64').size)>2000,loc+'.webp');
    assert.ok(vibesSrc.includes('img/video/'+loc+'.mp4'),loc+' wired in venue-vibes.js');
  }
});

test('старт v3: награды в player.money/player.fame, защита карманника/кортежа/собаки, шаги 1→2→3, видео второй волны',()=>{
  const pulseSrc=fs.readFileSync(path.join(__dirname,'../../site/js/city-pulse.js'),'utf8').replace(/\r\n/g,'\n');
  const streetSrc=fs.readFileSync(path.join(__dirname,'../../site/js/sit-street.js'),'utf8');
  const cortegeSrc=fs.readFileSync(path.join(__dirname,'../../site/js/cortege.js'),'utf8');
  const engineSrc=fs.readFileSync(path.join(__dirname,'../../site/js/engine.js'),'utf8');
  const vibesSrc=fs.readFileSync(path.join(__dirname,'../../site/js/venue-vibes.js'),'utf8');

  // 1) grantStarterReward берёт настоящего игрока (const player из main.js), а не window.player, и пишет известность в fame
  const fn=pulseSrc.match(/function grantStarterReward\([\s\S]*?\n  \}\n/);
  assert.ok(fn,'grantStarterReward found');
  assert.ok(pulseSrc.includes('function gamePlayer()'));
  assert.ok(fn[0].includes('gamePlayer()'));
  assert.ok(!/player\.rep\b/.test(fn[0]),'reward must not write player.rep');
  assert.ok(fn[0].includes('cityFame'),'fame goes through cityFame (player.fame + PROG.fame)');
  assert.ok(fn[0].includes('showRewardToast'),'visible reward toast');

  // Поведенческая проверка: const player в общей области, window.player нет
  const rewardSrc=pulseSrc.slice(pulseSrc.indexOf('  function gamePlayer()'),pulseSrc.indexOf('  // ---------- стартовые маршруты'));
  const doc={getElementById(){return null;},createElement(){return {style:{},setAttribute(){}};},body:{appendChild(){}}};
  const sandbox={console,document:doc,root:null,cityFame:null,requestAnimationFrame:f=>f(),setTimeout:()=>0,clearTimeout(){}};
  vm.createContext(sandbox);
  sandbox.root=sandbox;
  vm.runInContext('const doc=document;const player={money:20000,fame:0,mood:70};\n'+rewardSrc+'\nfunction __grant(){grantStarterReward(150,10,8,"t");}\nfunction __state(){return player;}',sandbox);
  vm.runInContext('__grant()',sandbox);
  const st=vm.runInContext('__state()',sandbox);
  assert.equal(st.money,20150);
  assert.equal(st.fame,10);

  // 2) защита первых 3 минут: карманник, собака, кортеж
  const pp=streetSrc.match(/defSit\('pickpocket',\{[\s\S]*?when\(\)\{return ([^;]*);/);
  assert.ok(pp&&pp[1].includes('zkGraceActive'),'pickpocket guarded by zkGraceActive');
  const dog=streetSrc.match(/defSit\('dog',\{[\s\S]*?when\(\)\{return ([^;]*);/);
  assert.ok(dog&&dog[1].includes('zkGraceActive'),'dog guarded by zkGraceActive');
  const pn=cortegeSrc.match(/function pickNext\(\)\{[\s\S]*?ensureDay\(\);/);
  assert.ok(pn&&pn[0].includes('zkGraceActive'),'cortege guarded by zkGraceActive');

  // 3) шаги 2–3 всех трёх маршрутов
  for(const kind of ['statue','yards','bauman'])assert.ok(pulseSrc.includes(kind+':{'),'route '+kind);
  assert.ok(pulseSrc.includes('function openStarterStep('));
  assert.ok(pulseSrc.includes('function finishStarterStep('));
  assert.ok(pulseSrc.includes('Маршрут пройден! Теперь копи известность на свою статую.'));
  assert.ok(!/zkStarterRoute\.done=true;\n\s*\}\n\s*if\(typeof root\.setHint/.test(pulseSrc),'step 1 must not finish the route');
  assert.ok(engineSrc.includes("'🧭'+(window.zkStarterRoute.step||1)+'/3'"),'quest button shows step N/3');
  assert.ok(engineSrc.includes('Перейти к шагу'),'quests window has go-to-step button');

  // 4) видео второй волны
  for(const loc of ['loc-bauman-pov','loc-embankment-friends','loc-yard-evening','loc-oldtatar-tea','loc-metro','loc-akbars','loc-rink','loc-bloggers']){
    const mp4=path.join(__dirname,'../../site/img/video',loc+'.mp4');
    const webp=path.join(__dirname,'../../site/img/video',loc+'.webp');
    assert.ok((fs.existsSync(mp4)?fs.statSync(mp4).size:fs.statSync(mp4+'.b64').size)>50000,loc+'.mp4');
    assert.ok((fs.existsSync(webp)?fs.statSync(webp).size:fs.statSync(webp+'.b64').size)>2000,loc+'.webp');
    assert.ok(vibesSrc.includes('img/video/'+loc+'.mp4'),loc+' wired in venue-vibes.js');
  }
  for(const v of ['baumanpov','embankfriends','oldtatartea','akbars','yardevening','metro','rink','bloggers'])assert.ok(pulseSrc.includes("vibe:'"+v+"'"),v+' used in starter steps');
});

test('all 30 remaining horizontal game videos are encoded, wired and exposed in City Cinema', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
  const vibesSrc = read('site/js/venue-vibes.js');
  const uiSrc = read('site/js/ui.js');
  const statuesSrc = read('site/js/statues.js');
  const cortegeSrc = read('site/js/cortege.js');
  const guardsSrc = read('site/js/guards.js');
  const policeSrc = read('site/js/police-ride.js');
  const ambSrc = read('site/js/ambulance-ride.js');
  const baristaSrc = read('site/js/barista.js');
  const taxiSrc = read('site/js/taxi-players.js');

  const slugs = [
    'ev-statue','ev-cortege','ev-bodyguards','ev-chase','ev-drift','ev-fireworks',
    'ev-rescue','ev-arena-win','ev-penthouse','ev-rooftop','ev-concert',
    'job-taxi','job-barista','job-courier','job-basketball','job-banya','job-streetfood',
    'loc-chasha','loc-gorky','loc-blacklake','loc-innopolis','loc-kaban-boats','loc-yacht','loc-cruise',
    'atm-storm','atm-autumn','atm-winter','atm-sunrise','atm-rain','atm-fog-dawn'
  ];
  for (const s of slugs) {
    const mp4 = path.join(__dirname, '../../site/img/video', s + '.mp4');
    const webp = path.join(__dirname, '../../site/img/video', s + '.webp');
    assert.ok((fs.existsSync(mp4) ? fs.statSync(mp4).size : fs.statSync(mp4 + '.b64').size) > 50000, s + '.mp4');
    assert.ok((fs.existsSync(webp) ? fs.statSync(webp).size : fs.statSync(webp + '.b64').size) > 2000, s + '.webp');
    assert.ok(vibesSrc.includes('img/video/' + s + '.mp4'), s + ' wired in venue-vibes.js');
  }
  assert.ok(vibesSrc.includes('window.CITY_CLIPS=CITY_CLIPS'), 'CITY_CLIPS exported');
  assert.ok(uiSrc.includes('window.openCityClip'), 'openCityClip wired in ui.js');
  assert.ok(uiSrc.includes('Атмосфера и события Казани'), 'City Cinema catalog wired in ui.js');
  assert.ok(statuesSrc.includes("showVibe('statue')"), 'statue vibe wired');
  assert.ok(cortegeSrc.includes("showVibe('cortege')"), 'cortege vibe wired');
  assert.ok(guardsSrc.includes("showVibe('bodyguards')"), 'bodyguards vibe wired');
  assert.ok(policeSrc.includes("showVibe('chase')"), 'chase vibe wired');
  assert.ok(ambSrc.includes("showVibe('rescue')"), 'rescue vibe wired');
  assert.ok(baristaSrc.includes("showVibe('barista')"), 'barista vibe wired');
  assert.ok(taxiSrc.includes("showVibe('taxi')"), 'taxi vibe wired');

  // Verify voiced intro .b64 files remain intact
  for (const v of ['arrival-intro','arrival-intro-mobile','intro-01','intro-02','intro-03','intro-04','intro-12','intro-15','intro-16','intro-17']) {
    const p = path.join(__dirname, '../../site/img/video', v + '.mp4.b64');
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 1_000_000, v + '.mp4.b64 intact');
  }
});
