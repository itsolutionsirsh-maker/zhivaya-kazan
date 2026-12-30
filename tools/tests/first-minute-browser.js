// node tools/tests/first-minute-browser.js http://127.0.0.1:8080/ (отдельная локальная БД)
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=new URL(process.argv[2]);
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));
base.searchParams.set('from','qa_launch');

async function run(browser,scenario){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[],events=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
  page.on('request',r=>{
    if(!r.url().endsWith('/api.php')||!r.postData()?.includes('startflow'))return;
    const {st,src}=r.postDataJSON();events.push([st,src]);
  });
  const click=selector=>page.locator(selector).click({timeout:10000});
  const choice=i=>page.locator('#openingActions button').nth(i).click({timeout:5000});
  try{
    if(scenario==='reload')await page.addInitScript(()=>{
      HTMLMediaElement.prototype.play=()=>Promise.reject(new Error('Autoplay disabled'));
    });
    await page.goto(base.href,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#startBtn',{timeout:60000});
    await page.evaluate(()=>zkSetTime((clock.day-1)*1440+12*60));
    await click('#startBtn');
    await page.waitForSelector('#arrivalIntroModal');
    if(scenario!=='reload'&&await page.isVisible('#arrivalSkipBtn'))await click('#arrivalSkipBtn');
    await page.waitForSelector('#arrivalMeet',{timeout:5000});
    await click('#arrivalMeet');
    if(scenario==='walk'){
      await choice(2);
      assert.equal(await page.evaluate(()=>residentLife.current('caliya')),null);
      await click('[data-arrival-route="bauman"]');
      assert.ok(await page.isVisible('#scBtns'));
      assert.equal(await page.isVisible('#vibeShot'),false);
      await click('#scBtns button:first-child');
      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.zkStarterRoute?.step===2&&gameStarted);
      assert.equal(await page.evaluate(()=>PROG.firstNeighbor.stage),'pending');
      assert.equal(await page.evaluate(()=>window.zkStarterRoute.kind),'bauman');
    }else{
      await choice(scenario==='meet'?0:1);
      await choice(0);
      await page.waitForFunction(()=>residentLife.current('caliya')?.phase==='invite');
      if(scenario==='reload'){
        await choice(2);
        await page.reload({waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>window.cityObjectives?.active()?.id==='opening-invite');
        assert.equal(await page.evaluate(()=>residentLife.current('caliya').arc.choice),2);
        await click('#goalGo');
        assert.ok(await page.evaluate(()=>cityPhone.viewingPeople()));
      }else{
        await choice(0);
        await page.locator('#nearbyPlacesModal button').filter({hasText:/Зайти в/}).first().click({timeout:25000});
        await click('#residentWalk');
        await page.waitForFunction(()=>/Сесть рядом|Поговорить.*Алия/.test(document.querySelector('#actBtn').innerText),null,{timeout:10000});
        await click('#actBtn');
        await page.waitForFunction(()=>residentLife.current('caliya').phase==='met');
        assert.equal(await page.evaluate(()=>chatNpc.p.name),'Алия');
        assert.match(await page.innerText('#chatLog'),/через сорок лет/);
        await page.waitForTimeout(150);
        assert.deepEqual(events,['start','route','choice','finish','meeting'].map(s=>[s,'web:qa_launch']));
      }
    }
    assert.deepEqual(errors,[]);
    console.log('OK',scenario);
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch();
  try{for(const s of ['meet','reload','walk'])await run(browser,s);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
