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
  assert.match(renderSrc,/if\(z>0\.55\)drawCityFlags\(z,vx0,vy0,vx1,vy1\)/);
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
