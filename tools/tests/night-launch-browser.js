// node tools/tests/night-launch-browser.js http://127.0.0.1:8080/ (локальная база)
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const base=new URL(process.argv[2]);
assert.ok(['127.0.0.1','localhost'].includes(base.hostname));

(async()=>{
  const browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  const shot=async name=>{
    if(process.env.NIGHT_SHOTS)await page.screenshot({path:path.join(process.env.NIGHT_SHOTS,'club-'+name+'.png')});
  };
  try{
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(7000);
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin!==base.origin)return route.abort();
      if(process.env.NIGHT_SOURCE&&/^\/js\/(clubs|night-life|club-beat)\.js$/.test(u.pathname))
        return route.fulfill({path:path.join(__dirname,'../../site',u.pathname)});
      return route.continue();
    });
    await page.goto(base.href,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#startBtn',{timeout:60000});
    await page.click('#startBtn');await page.click('#arrivalRoutesClose');
    const day=await page.evaluate(()=>Math.floor(clock.minutes/1440));
    const time=minutes=>page.evaluate(min=>zkSetTime(min),day*1440+minutes);
    await time(16*60+50);
    await page.evaluate(()=>{
      localStorage.setItem('zk.clubface','7');
      openClubList();
    });
    assert.equal(await page.locator('#clubList button').count(),10);
    assert.match(await page.innerText('#clubHours'),/Закрыто/);
    await time(22*60);
    await page.waitForFunction(()=>document.getElementById('clubHours').innerText.includes('Ночной сет'));
    await shot('list');
    await page.click('#clubClose2');
    await page.evaluate(()=>{
      // Начинаем у штатного входа на реальной карте, проверяем выбор через список.
      const c=CLUBS.find(c=>!clubRefused(c.n));
      const dest=cityNearbyPlaces.approach({venue:{...c,t:'club'}});
      if(!Number.isFinite(dest.x)||!Number.isFinite(dest.y))throw Error('Нет входа');
      player.x=dest.x;player.y=dest.y;cam.x=dest.x;cam.y=dest.y;
      window.testClubName=c.n;openClubList();
    });
    const club=page.locator('#clubList button').filter({hasText:await page.evaluate(()=>testClubName)}).first();
    await club.click();await page.waitForSelector('#scBtns button');
    assert.match(await page.innerText('#scText'),/18/);
    await page.locator('#scBtns button').nth(1).click();
    assert.equal(await page.evaluate(()=>scene),'city');
    await page.evaluate(()=>openClubList());await club.click();
    await page.locator('#scBtns button').first().click();
    await page.waitForFunction(()=>scene==='interior'&&interior.kind==='club');
    await page.waitForTimeout(620);
    if(await page.isVisible('#vibeShot'))await page.click('#vibeShot');
    await page.waitForSelector('#clubFloor');await shot('entry');
    await page.click('#clubFloor');
    await page.waitForFunction(()=>document.getElementById('scText').innerText.includes('три движения'));
    await shot('dance');
    const moves=(await page.innerText('#scText')).match(/[←↑→]/g);
    assert.equal(moves.length,3);
    await page.locator('#scBtns button').first().click();
    for(const move of moves)await page.locator('#scBtns button').nth('←↑→'.indexOf(move)).click();
    assert.match(await page.innerText('#scTitle'),/Три из трёх/);
    await page.locator('#scBtns button').first().click();
    await page.waitForSelector('#socialModal');
    await time(24*60+30);
    assert.equal(await page.evaluate(()=>scene),'interior');
    await time(30*60);await page.waitForTimeout(550);
    assert.equal(await page.evaluate(()=>scene),'interior','Не прерываем открытое окно');
    await page.click('#socialClose');
    await page.waitForFunction(()=>scene==='city');
    await page.evaluate(()=>openClubList());
    assert.match(await page.innerText('#clubHours'),/Закрыто/);
    assert.deepEqual(errors,[]);
    console.log('OK · 17:00–06:00, 18+, маршрут, танцпол, компания, закрытие');
  }catch(err){
    await shot('error');
    console.log((await page.innerText('body')).slice(-485),errors);
    throw err;
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});