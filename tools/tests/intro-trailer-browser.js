// node tools/tests/intro-trailer-browser.js http://127.0.0.1:8080/ (локальная сборка с MP4 и VTT)
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:360,height:640},hasTouch:true});
    const errors=[],media=[],orders=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{
      if(req.url().includes('/img/video/intro-'))media.push(req.url());
      if(req.method()==='POST'&&/"action"\s*:\s*"buy"/.test(req.postData()||''))orders.push(req.url());
    });
    await page.goto(process.argv[2]||'http://127.0.0.1:8080/');
    await page.waitForSelector('#profileIntro .city-trailer',{timeout:60000});
    assert.deepEqual(media,[],'До нажатия не должно быть запросов видео или субтитров');
    const closed=()=>page.waitForFunction(()=>!document.querySelector('#cityTrailerModal[open],#cityTrailerStage video'));
    const playing=(id='01')=>page.waitForFunction(id=>{
      const v=document.querySelector('#cityTrailerStage video');
      return v&&v.controls&&v.playsInline&&!v.muted&&!v.paused&&v.currentTime>0&&
        v.currentSrc.endsWith('/img/video/intro-'+id+'.mp4')&&v.querySelector('track').src.endsWith('/img/video/intro-'+id+'.ru.vtt')&&
        v.textTracks[0]?.language==='ru'&&v.textTracks[0].cues?.length>0;
    },id,{timeout:15000});
    const finish=()=>page.evaluate(()=>{const v=document.querySelector('#cityTrailerStage video');v.currentTime=v.duration-0.25;});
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
    await finish();
    await closed();
    await page.click('#menuClose');
    assert.equal(await page.evaluate(()=>player.busy),false);

    await page.setViewportSize({width:390,height:844});
    const evening='#socialModal .city-trailer[data-film="02"]',statue='#statuePanel .city-trailer[data-film="03"]';
    await page.evaluate(()=>window.socialEvenings.open());
    await page.waitForSelector(evening);
    assert.ok(media.every(url=>url.includes('intro-01.')),'Вечер открывается без предзагрузки');
    await page.route('**/intro-02.mp4',route=>route.fulfill({status:404}));
    await page.tap(evening);
    await page.waitForSelector('#cityTrailerRetry');
    await page.unroute('**/intro-02.mp4');
    await page.tap('#cityTrailerRetry');
    await playing('02');
    assert.equal(await page.textContent('#cityTrailerTitle'),'Здесь занято?');
    await page.keyboard.press('Escape');
    await closed();
    assert.ok(await page.isVisible(evening));
    assert.equal(await page.evaluate(()=>player.busy),true,'Лобби встреч осталось открытым');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>player.busy),false);

    await page.tap('#menuBtn');
    await page.tap('#statueBtn');
    await page.selectOption('#statuePose','wave');
    assert.ok(!media.some(url=>url.includes('intro-03.')),'Примерка статуи не загружает ролик');
    await page.tap(statue);
    await playing('03');
    assert.equal(await page.textContent('#cityTrailerTitle'),'А шапка где?');
    assert.equal(await page.evaluate(()=>document.getElementById('hud').inert),true);
    await page.keyboard.down('w');
    assert.equal(await page.evaluate(()=>!!keys.w),false,'Управление героем не работает под плеером');
    await page.keyboard.up('w');
    assert.equal(await page.evaluate(()=>window.uiCloseDialog()),true);
    await closed();
    assert.equal(await page.inputValue('#statuePose'),'wave');
    assert.ok(await page.isVisible('#statuePay'));
    assert.equal(await page.evaluate(()=>document.getElementById('hud').inert),false);
    await page.tap('#statueClose');
    assert.equal(await page.evaluate(()=>{
      const s=window.statueShowcase.PLACES[0];return window.cityStatues.tap(s.x,s.y);
    }),true);
    await page.waitForSelector('#statueOwn');
    await page.tap(statue);
    await playing('03');
    await finish();
    await closed();
    assert.ok(await page.isVisible('#statueOwn'),'После ролика снова доступна кнопка на примере');
    await page.tap('#statueOwn');
    assert.ok(await page.isVisible(statue));
    await page.tap('#statueClose');

    const phone='#cafeStoryBody .city-trailer[data-film="04"]';
    assert.equal(await page.evaluate(()=>{
      enterInterior({kind:'cafe',name:'Дом чая',key:'test:phone'});
      return !cityCafeStories.openSolo('wedding')&&cityCafeStories.openSolo(interior.storyProp.story);
    }),true);
    await page.waitForSelector(phone);
    assert.ok(!media.some(url=>url.includes('intro-04.')),'Вход в кафе не загружает сцену');
    await page.tap(phone);
    await playing('04');
    assert.equal(await page.textContent('#cityTrailerTitle'),'Звонок из 1996-го');
    await finish();
    await closed();
    assert.ok(await page.isVisible(phone),'Просмотр не расходует ход');
    await page.tap('#cafeStoryBody [data-cafe-action="clue-tickets"]');
    assert.equal(await page.locator(phone).count(),0,'После улики вступление исчезает');
    await page.tap('#cafeStoryClose');

    // Проверяем отрисовку стола без сервера. При открытом чате скрывается
    // ролик лобби, но не вступление текущей истории.
    assert.deepEqual(await page.evaluate(()=>{
      const list=document.getElementById('socialList'),form=document.getElementById('socialForm');
      const card=document.createElement('section'),before=form.hidden;
      const table={id:'test',name:'Дом чая',kind:'cafe',story:CafeStoryRules.start('phone')};
      function visible(){
        card.replaceChildren();
        cityCafeStories.renderTable(card,table,()=>{throw Error('Неожиданный ход за столом');});
        const intro=card.querySelector('[data-film="04"]');
        return !!intro&&getComputedStyle(intro).display!=='none';
      }
      list.append(card);form.hidden=false;
      try{
        const results=[0,1].map(role=>{table.storyRole=role;return visible();});
        table.story=CafeStoryRules.step(table.story,'clue','tickets',0);
        results.push(visible());
        table.name='Сказка';table.story=CafeStoryRules.start('wedding');
        return [...results,visible()];
      }finally{card.remove();form.hidden=before;}
    }),[true,true,false,false]);
    assert.deepEqual(orders,[],'Просмотр не создаёт заказ');
    assert.deepEqual(errors,[]);
    console.log('OK: четыре ролика по запросу, повтор, звук, субтитры, четыре экрана, Esc, Назад, встречи, примерка и Дом чая');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
