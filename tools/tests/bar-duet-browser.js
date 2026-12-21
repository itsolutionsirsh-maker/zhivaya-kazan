// Проверка на локальном Node-сервере с чистой базой и полноценной сборкой.
// node tools/tests/bar-duet-browser.js http://127.0.0.1:8982/   (PW_CHANNEL=msedge или Chromium)
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const {loginWithPin}=require('./pin-login-browser');
const base=process.argv[2]||'http://127.0.0.1:8982/';
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/,'Только локальная проверка');
const errors=[],shots=process.env.DUET_SHOTS;
async function shot(page,name){
  if(shots)await page.screenshot({path:path.join(shots,name+'.png'),animations:'disabled'});
}
async function guest(browser,name,width,height){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true});
  page.setDefaultTimeout(12500);
  const tables=[],media=[];
  page.on('pageerror',e=>errors.push(name+' · '+e.message));
  page.on('websocket',ws=>ws.on('framesent',({payload})=>{
    if(typeof payload==='string'&&JSON.parse(payload).t==='msg')errors.push('Самопроизвольное сообщение');
  }));
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    if(typeof payload!=='string')return;
    const d=JSON.parse(payload);
    if(d.t==='social'&&d.k==='table')tables.push(d.table);
    if(d.t==='social'&&d.k==='error')errors.push(name+' · '+d.e);
  }));
  page.on('request',req=>{
    if(req.url().includes('/img/video/intro-17.'))media.push(req.url());
    if(req.method()==='POST'&&/"action"\s*:\s*"buy"/.test(req.postData()||''))errors.push('Неожиданный заказ');
  });
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
  await page.goto(base);
  await page.waitForSelector('#profileIntro .city-trailer',{timeout:60000});
  await page.fill('#pName',name);await page.tap('#startBtn');
  await page.waitForFunction(()=>window.socialEvenings.available()&&world&&scene==='city');
  await page.evaluate(()=>{window.zkNoStory=true;zkSetTime((clock.day-1)*1440+21*60);});
  return {page,tables,media,last:()=>tables.at(-1)?.duet};
}
async function login({page},name){
  await page.tap('#menuBtn');
  await loginWithPin(page,name);
  await page.tap('#menuClose');
  await page.waitForFunction(()=>Net.syncReady&&WAL.who);
}
async function inside({page},kind){
  await page.evaluate(kind=>{
    if(scene==='interior')exitInterior();
    const src={kind,name:kind==='bar'?'Штоф':'RV Club',key:'p100_200'};
    if(kind==='bar')barEnter(src);else clubEnter(src);
  },kind);
  await page.tap('#socialInsideBtn');
  await page.waitForSelector('#socialModal');
}
async function share(A,B,kind){
  await inside(A,kind);
  await A.page.getByRole('button',{name:'Познакомиться',exact:true}).tap();
  await A.page.waitForSelector('#socialForm');
  await inside(B,kind);
  await B.page.getByRole('button',{name:'Присоединиться',exact:true}).tap();
  await B.page.waitForSelector('#socialForm');
  await A.page.locator('.social-person').nth(1).waitFor();
  assert.equal(A.tables.at(-1).id,B.tables.at(-1).id);
  assert.equal(A.tables.at(-1).kind,kind);
}
const film='.city-trailer[data-film="17"]',choice=i=>'[data-duet-pick="'+i+'"]';
async function solo(A){
  const {page,media}=A;
  await inside(A,'bar');
  await page.tap('#duetSolo');
  await page.waitForSelector(film);
  assert.deepEqual(media,[],'До нажатия видео и дорожка субтитров не загружаются');
  assert.equal(await page.isVisible('#duetReady'),false);
  if(shots)for(const [width,height] of [[390,844],[844,390],[1280,800],[360,640]]){
    await page.setViewportSize({width,height});
    await shot(page,'duet-start-'+width);
  }
  await page.tap(film);
  await page.waitForFunction(()=>{
    const v=document.querySelector('#cityTrailerStage video');
    return v?.currentTime>0&&!v.muted&&v.playsInline&&v.currentSrc.endsWith('/intro-17.mp4')&&
      v.textTracks[0]?.language==='ru'&&v.textTracks[0].cues?.length>0;
  });
  await page.evaluate(()=>{const v=document.querySelector('#cityTrailerStage video');v.currentTime=v.duration-.25;});
  await page.waitForSelector(choice(0));
  assert.equal(await page.locator('#cityTrailerStage video').count(),0);
  assert.equal(await page.locator('[data-duet-pick]').count(),3);
  await shot(page,'duet-choices-360');
  await page.tap(choice(2));
  await page.tap('#duetReveal');
  await page.tap('#duetDone');
  await page.waitForSelector('#duetSolo');
  const seen=new Set();
  for(let i=0;i<6;i++){
    await page.tap(i?'#duetAgain':'#duetSolo');
    if(i===0){
      await page.tap(film);await page.waitForSelector('#cityTrailerStage video');
      await page.keyboard.press('Escape');
    }else if(i===1){
      await page.route('**/intro-17.mp4',r=>r.fulfill({status:404}));
      await page.tap(film);await page.waitForSelector('#cityTrailerRetry');
      await page.tap('#cityTrailerClose');
      await page.unroute('**/intro-17.mp4');
    }else await page.tap('#duetSkip');
    await page.waitForSelector('#duetPanel .duet-quote');
    await page.tap(choice(i%3));
    await page.tap('#duetReveal');
    seen.add(await page.innerText('#duetPanel h3'));
  }
  assert.equal(seen.size,6,'Все шесть развязок доступны до первого повтора');
  await page.tap('#duetDone');
  assert.equal(A.tables.length,0,'Гостю не нужно садиться за общий стол');
  await page.tap('#socialClose');
  await page.evaluate(()=>exitInterior());
  console.log('Гость · видео 17 со звуком и титрами, три ответа, выход');
}
async function ready(A,B){
  await A.page.tap('#duetReady');
  await A.page.waitForSelector('#duetCancel');
  assert.equal(A.last().phase,'waiting');
  assert.equal(await A.page.isVisible(choice(0)),false);
  await B.page.tap('#duetReady');
  for(const p of [A,B]){
    await p.page.tap('#duetSkip');
    await p.page.waitForSelector(choice(0));
    assert.equal(p.last().phase,'playing');
    assert.equal(await p.page.locator('[data-duet-pick]').count(),3);
  }
  assert.ok(A.last().round);assert.equal(A.last().round,B.last().round);
  await shot(B.page,'duet-choices-390');await shot(A.page,'duet-pair-360');
}
async function play(A,B,first,second){
  await ready(A,B);
  const before=B.tables.length;
  await A.page.tap(choice(first));
  await A.page.waitForSelector(choice(first),{state:'hidden'});
  assert.equal(A.last().mine,first);
  assert.equal(B.tables.length,before,'Второму не передаётся даже сам факт выбора');
  assert.equal(await B.page.isVisible(choice(second)),true);
  assert.ok(!('theirs' in B.last())&&!('theirs' in A.last()));
  await B.page.tap(choice(second));
  await Promise.all([A.page.waitForSelector('#duetReveal'),B.page.waitForSelector('#duetReveal')]);
  assert.equal(A.last().phase,'result');
  assert.deepEqual([A.last().mine,A.last().theirs],[first,second]);
  assert.deepEqual([B.last().mine,B.last().theirs],[second,first]);
  assert.equal(B.last().tale,A.last().tale);
  assert.ok(Number.isInteger(A.last().tale)&&A.last().tale>=0&&A.last().tale<6);
  await shot(B.page,first===second?'duet-match':'duet-improv');
  await A.page.tap('#duetReveal');await B.page.tap('#duetReveal');
  assert.equal(await A.page.innerText('#duetPanel h3'),await B.page.innerText('#duetPanel h3'));
  if(first===second){
    await A.page.tap('#duetChat');
    await A.page.getByRole('button',{name:'Отозвать предложение'}).waitFor();
    assert.deepEqual(B.tables.at(-1).mutual,[]);
    assert.equal(await B.page.isVisible('#chatPanel'),false);
    await B.page.tap('#duetChat');
    for(const p of [A,B])await p.page.getByRole('button',{name:/Написать ·/}).waitFor();
    assert.deepEqual(A.tables.at(-1).mutual,[A.last().other]);
    assert.deepEqual(B.tables.at(-1).mutual,[B.last().other]);
    const peer=A.last().other;
    await shot(B.page,'duet-mutual');
    await A.page.tap('#duetChat');
    await A.page.waitForSelector('#chatPanel');
    assert.equal(await A.page.evaluate(()=>dmTarget),peer);
    await A.page.tap('#cpClose');
    await A.page.tap('#socialInsideBtn');
  }else await A.page.tap('#duetDone');
  await A.page.waitForSelector('#duetReady');
  assert.equal(B.last().phase,'result','Независимый выход из финала');
  await B.page.tap('#duetDone');
  await B.page.waitForSelector('#duetReady');
  assert.equal(B.media.length,0,'Пропуск без загрузки видео');
  console.log('Двое · скрытые ответы, '+(first===second?'совпадение':'импровизация')+', общий финал');
}
async function leave({page}){
  await page.getByRole('button',{name:'Встать из-за стола',exact:true}).tap();
  await page.waitForSelector('#socialForm',{state:'hidden'});
  await page.tap('#socialClose');
  await page.evaluate(()=>exitInterior());
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.PW_CHANNEL});
  try{
    const [A,B]=await Promise.all([guest(browser,'Алсу',360,640),guest(browser,'Булат',390,844)]);
    await solo(A);
    const tag=Date.now().toString(36);
    await Promise.all([login(A,'duet-a-'+tag),login(B,'duet-b-'+tag)]);
    await share(A,B,'bar');
    await A.page.tap('#duetReady');await A.page.tap('#duetCancel');
    await A.page.waitForSelector('#duetReady');
    assert.equal(A.last().phase,'idle');
    await play(A,B,0,2);
    await Promise.all([leave(A),leave(B)]);
    await share(A,B,'club');
    await play(A,B,1,1);
    await ready(A,B);
    await A.page.tap('#duetCancel');
    await B.page.waitForSelector('#duetReady');
    assert.equal(B.last().phase,'idle');
    await ready(A,B);
    await B.page.close();
    await A.page.waitForSelector('#duetReady');
    assert.equal(A.last().phase,'idle');
    assert.deepEqual(errors,[]);
    console.log('OK · бар и клуб, отмена, отключение, без покупок и ошибок');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
