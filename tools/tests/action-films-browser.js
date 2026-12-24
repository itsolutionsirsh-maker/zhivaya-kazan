// node tools/tests/action-films-browser.js http://127.0.0.1:8080/ (готовая локальная сборка)
// PW_CHANNEL=msedge для Edge, FILM_SHOTS — папка для снимков.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base=process.argv[2]||'http://127.0.0.1:8080/';
assert.match(base,/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/?$/,'Только локальная проверка');
const ids=['18','19','20','21'];
const screens=[[360,640],[390,844],[844,390],[1280,800]];
const button=id=>'#actionFilmsList .city-trailer[data-film="'+id+'"]';
const shots=process.env.FILM_SHOTS;

(async()=>{
  const browser=await chromium.launch({channel:process.env.PW_CHANNEL});
  try{
    const page=await browser.newPage({viewport:{width:360,height:640},hasTouch:true});
    const errors=[],media=[],posters=[];
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',req=>{
      const {pathname}=new URL(req.url());
      if(/\/img\/video\/intro-\d+\.(mp4|ru\.vtt)$/.test(pathname))media.push(pathname);
      if(/\/img\/video\/scene-\d+\.jpg$/.test(pathname))posters.push(pathname);
    });
    await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    await page.route('**/api.php?a=ping',r=>r.fulfill({json:{ok:true,ws:false}}));
    const shot=async label=>{
      if(shots)await page.screenshot({path:path.join(shots,label+'.png'),animations:'disabled'});
    };
    const gallery=async()=>{
      await page.waitForSelector('#menuModal #actionFilmsList');
      assert.equal(await page.getAttribute('#actionFilmsBtn','aria-expanded'),'true');
      assert.equal(await page.locator('#actionFilmsList .city-trailer').count(),ids.length);
      assert.ok(await page.locator('#actionFilmsList').evaluate(list=>
        list.scrollWidth<=list.clientWidth+1&&[...list.querySelectorAll('.city-trailer')].every(b=>
          b.getBoundingClientRect().height>=44&&b.scrollWidth<=b.clientWidth+1)
      ),'Галерея должна помещаться по ширине, кнопки не ниже 44 px');
    };
    const closed=async()=>{
      await page.waitForFunction(()=>!document.querySelector('#cityTrailerModal[open],#cityTrailerStage video'));
      await gallery();
      assert.equal(await page.evaluate(()=>player.busy),true,'Возврат в меню');
    };
    const playing=async(id,trigger=button(id))=>{
      await page.waitForFunction(id=>{
        const v=document.querySelector('#cityTrailerModal[open] video');
        return v?.currentTime>.15&&!v.paused&&v.currentSrc.endsWith('/img/video/intro-'+id+'.mp4')&&
          v.querySelector('track')?.src.endsWith('/img/video/intro-'+id+'.ru.vtt')&&
          v.textTracks[0]?.language==='ru'&&v.textTracks[0].cues?.length>0;
      },id);
      const video=page.locator('#cityTrailerStage video');
      assert.ok(await video.evaluate(v=>v.controls&&v.playsInline&&!v.muted&&v.volume>0&&
        (v.webkitAudioDecodedByteCount>0||v.captureStream?.().getAudioTracks().length>0)),
      'Сцена '+id+' должна проигрываться со звуком');
      assert.ok(await video.evaluate(v=>Math.abs(v.duration-10)<.1),'Длительность сцены '+id);
      const title=await page.innerText('#cityTrailerTitle');
      assert.ok(title&&(await page.textContent(trigger)).includes(title),'Название сцены '+id);
      await page.waitForFunction(()=>['#cityTrailerClose','#cityTrailerStage video'].every(s=>{
        const r=document.querySelector(s)?.getBoundingClientRect();
        return r?.height>=44&&r.width>=44&&r.top>=0&&r.left>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1;
      }));
    };

    await page.goto(base);
    await page.waitForSelector('#profileIntro .city-trailer',{timeout:60000});
    await page.fill('#pName','Рамиль');
    await page.tap('#startBtn');
    await page.waitForSelector('#arrivalIntroModal');
    if(await page.isVisible('#arrivalSkipBtn'))await page.click('#arrivalSkipBtn');
    await page.click('#arrivalRoutesClose');
    await page.waitForSelector('#arrivalIntroModal',{state:'hidden'});
    assert.equal(await page.locator('#arrivalIntroVideo').getAttribute('src'),null);
    await page.tap('#menuBtn');
    await page.waitForSelector('#actionFilmsBtn');
    assert.deepEqual(posters,[],'До открытия галереи не должно быть запросов обложек');
    assert.equal(await page.getAttribute('#actionFilmsBtn','aria-expanded'),'false');
    assert.ok(!await page.isVisible('#actionFilmsList'));
    await page.tap('#actionFilmsBtn');
    await gallery();
    await page.evaluate(()=>showVibe('snow'));
    assert.equal(await page.isVisible('#vibeShot'),false,'Погода не должна закрывать галерею');
    await page.evaluate(()=>hideVibe());
    await page.waitForFunction(ids=>ids.every(id=>{
      const img=document.querySelector('#actionFilmsList [data-film="'+id+'"] img');
      return img?.naturalWidth>0&&img.src.endsWith('/img/video/scene-'+id+'.jpg');
    }),ids);
    await page.evaluate(()=>document.fonts.ready);
    assert.deepEqual(media,[],'Меню и галерея открываются без загрузки видео и субтитров');

    // Потеря сети не запирает пользователя в плеере. Можно выйти или повторить загрузку.
    const missing='**/intro-18.mp4';
    await page.route(missing,r=>r.fulfill({status:404}));
    await page.tap(button('18'));
    await page.waitForSelector('#cityTrailerRetry');
    await page.tap('#cityTrailerClose');
    await closed();
    await page.tap(button('18'));
    await page.waitForSelector('#cityTrailerRetry');
    await page.unroute(missing);
    await page.tap('#cityTrailerRetry');
    await playing('18');
    assert.ok(media.every(url=>url.includes('intro-18.')),'Повтор не должен менять сцену');
    await page.keyboard.press('Escape');
    await closed();
    for(const [i,id] of ids.entries()){
      const [width,height]=screens[i%screens.length];
      await page.setViewportSize({width,height});
      await gallery();
      if(i<screens.length){
        await page.locator('#actionFilmsBtn').scrollIntoViewIfNeeded();
        await shot('gallery-'+width);
      }
      const count=media.length;
      await page.tap(button(id));
      await playing(id);
      assert.ok(media.slice(count).every(url=>url.includes('intro-'+id+'.')),'Загружается только выбранная сцена');
      if(i<screens.length)await shot('film-'+width);
      if(i===1)await page.tap('#cityTrailerClose');
      else if(i===2)assert.equal(await page.evaluate(()=>window.uiCloseDialog()),true,'Назад из Telegram');
      else if(i===3)await page.keyboard.press('Escape');
      else await page.locator('#cityTrailerStage video').evaluate(v=>{v.currentTime=v.duration-.25;});
      await closed();
      console.log('Сцена',id,width+'×'+height,'OK');
    }
    await page.tap('#actionFilmsBtn');
    await page.waitForSelector('#actionFilmsList',{state:'hidden'});
    assert.equal(await page.getAttribute('#actionFilmsBtn','aria-expanded'),'false');
    await page.tap('#menuClose');
    await page.waitForFunction(()=>!player.busy&&document.getElementById('menuModal').hidden);

    assert.deepEqual(errors,[]);
    console.log('OK · видео без предзагрузки, звук, титры, 404, повтор, возврат, четыре экрана');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
