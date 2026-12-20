// node tools/tests/intro-trailer-browser.js http://127.0.0.1:8080/ (локальная сборка с MP4 и VTT)
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:360,height:640},hasTouch:true});
    const errors=[],media=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{if(req.url().includes('/img/video/intro-01.'))media.push(req.url());});
    await page.goto(process.argv[2]||'http://127.0.0.1:8080/');
    await page.waitForSelector('#profileIntro .city-trailer',{timeout:60000});
    assert.deepEqual(media,[],'До нажатия не должно быть запросов видео или субтитров');
    const closed=()=>page.waitForFunction(()=>!document.querySelector('#cityTrailerModal[open],#cityTrailerStage video'));
    const playing=()=>page.waitForFunction(()=>{
      const v=document.querySelector('#cityTrailerStage video');
      return v&&v.controls&&v.playsInline&&!v.muted&&!v.paused&&v.currentTime>0&&
        v.textTracks[0]?.language==='ru'&&v.textTracks[0].cues?.length>0;
    },null,{timeout:15000});
    await page.fill('#pName','Ильдар');
    await page.route('**/intro-01.mp4',route=>route.fulfill({status:404}));
    await page.tap('#profileIntro .city-trailer');
    await page.waitForSelector('#cityTrailerRetry');
    await page.unroute('**/intro-01.mp4');
    await page.tap('#cityTrailerRetry');
    await playing();
    for(const [width,height] of [[360,640],[390,844],[844,390],[1280,800]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>['#cityTrailerClose','#cityTrailerStage video'].every(s=>{
        const r=document.querySelector(s)?.getBoundingClientRect();
        return r?.height>40&&r.width>40&&r.top>=0&&r.left>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&
          (!s.includes('video')||Math.abs(r.left+r.right-innerWidth)<=1);
      }));
    }
    await page.keyboard.press('Escape');
    await closed();
    assert.equal(await page.inputValue('#pName'),'Ильдар');
    await page.click('#startBtn');
    await page.click('#menuBtn');
    await page.click('#menuModal .city-trailer');
    await playing();
    assert.equal(await page.evaluate(()=>window.uiCloseDialog()),true,'Назад из Telegram');
    await closed();
    await page.click('#menuModal .city-trailer');
    await playing();
    await page.evaluate(()=>{const v=document.querySelector('#cityTrailerStage video');v.currentTime=v.duration-0.25;});
    await closed();
    await page.click('#menuClose');
    assert.equal(await page.evaluate(()=>player.busy),false);
    assert.deepEqual(errors,[]);
    console.log('OK: трейлер по запросу, повтор, звук, субтитры, четыре экрана, Esc, Назад и возврат в игру');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
