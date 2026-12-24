// node tools/tests/intro-trailer-browser.js http://127.0.0.1:8080/ (локальная сборка с MP4 и VTT)
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:360,height:640},hasTouch:true});
    const errors=[],media=[],orders=[],actions=[];
    // Локальный стол отвечает на запрос списка. Записываем все команды игрока.
    let socket;
    await page.route('**/api.php?a=ping',route=>route.fulfill({json:{ok:true,ws:true,socialTables:true}}));
    await page.routeWebSocket('**/ws',ws=>{
      socket=ws;
      ws.onMessage(raw=>{
        const d=JSON.parse(raw);
        if(d.t!=='social')return;
        if(d.k==='list')ws.send(JSON.stringify({t:'social',k:'list',tables:[]}));
        else actions.push(d.k);
      });
    });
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
    await page.waitForFunction(()=>['rtFlag','kazanFlag'].every(id=>document.getElementById(id)?.naturalWidth>0));
    await page.fill('#pName','Ильдар');
    await page.route('**/intro-01.mp4',route=>route.fulfill({status:404}));
    await page.tap('#profileIntro .city-trailer');
    await page.waitForSelector('#cityTrailerRetry');
    await page.unroute('**/intro-01.mp4');
    await page.tap('#cityTrailerRetry');
    await playing();
    assert.ok(await page.locator('#welcomeBgVideo').evaluate(v=>v.paused),'Видеофон должен замереть на время трейлера');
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
    await page.waitForSelector('#arrivalIntroModal');
    if(await page.isVisible('#arrivalSkipBtn'))await page.click('#arrivalSkipBtn');
    await page.click('#arrivalRoutesClose');
    await page.waitForSelector('#arrivalIntroModal',{state:'hidden'});
    assert.equal(await page.locator('#arrivalIntroVideo').getAttribute('src'),null);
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
    const club='#socialModal .city-trailer[data-film="12"]';
    await page.evaluate(()=>window.socialEvenings.open());
    await page.waitForSelector(evening);
    assert.ok(!await page.isVisible(club),'Клубная сцена не показывается на улице');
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

    // Проверяем отрисовку стола в кафе. При открытом чате скрывается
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

    await page.evaluate(()=>{
      exitInterior();
      clubEnter({kind:'club',name:'RV Club',key:'p100_200'});
    });
    await page.tap('#socialInsideBtn');
    await page.waitForSelector(club);
    assert.ok(!await page.isVisible(evening),'В клубе видна только клубная сцена');
    assert.ok(!await page.isVisible('#socialForm'));
    assert.ok(!media.some(url=>url.includes('intro-12.')),'Вход в клуб не загружает сцену');
    await page.tap(club);
    await playing('12');
    assert.equal(await page.textContent('#cityTrailerTitle'),'Закрытая вечеринка');
    await page.keyboard.press('Escape');
    await closed();
    assert.ok(await page.isVisible(club));

    const table=await page.evaluate(()=>({
      id:'test',room:sharedRoomId(),name:interior.name,kind:'club',count:2,cap:4,
      people:[{id:myPid(),seat:0},{id:'guest',seat:1,name:'Алина'}],messages:[],mutual:[],wants:[]
    }));
    socket.send(JSON.stringify({t:'social',k:'table',table}));
    await page.fill('#socialText','Увидимся у сцены');
    await page.tap(club);
    await playing('12');
    table.messages.push({from:'guest',name:'Алина',text:'Я уже здесь',at:1});
    socket.send(JSON.stringify({t:'social',k:'table',table}));
    await page.locator('#socialList .social-message').getByText(/Я уже здесь/).waitFor();
    await finish();
    await closed();
    assert.ok(await page.isVisible('#socialForm'),'После просмотра игрок остаётся за столом');
    assert.equal(await page.locator(club).count(),1,'Сообщение не дублирует кнопку просмотра');
    assert.equal(await page.inputValue('#socialText'),'Увидимся у сцены');
    assert.deepEqual(actions,[],'Просмотр не занимает место и не отправляет команды за столом');
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{
      socialEvenings.disconnect();exitInterior();
      socialEvenings.openVenue({t:'club',n:'RV Club',x:100,y:200});
    });
    await page.waitForSelector(evening);
    assert.ok(!await page.isVisible(club),'Выбор клуба на карте не заменяет вход в зал');
    await page.keyboard.press('Escape');

    // У подъезда своего дома сцену можно пройти и без загрузки ролика.
    const chairman='#entranceStoryModal .city-trailer[data-film="16"]';
    const choices=page.locator('#entranceStoryModal [data-entrance-choice]:visible');
    const savedChoice=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(PROG_KEY)||'{}').entranceStory);
    async function entrance(hour,far=false){
      await page.tap('#menuBtn');
      await page.evaluate(({hour,far})=>{
        zkSetTime(Math.floor(clock.minutes/1440)*1440+hour*60);
        const door=homeDoorOf(player.home);
        Object.assign(player,{x:door.x+(far?500:0),y:door.y,waypoints:null});
      },{hour,far});
      await page.tap('#entranceStoryBtn');
      await page.waitForSelector('#entranceStoryModal');
    }
    for(const [hour,far] of [[17,false],[20,true],[0,false]]){
      await entrance(hour,far);
      assert.ok(await page.isVisible('#entranceStoryHint'));
      assert.ok(!await page.isVisible(chairman));
      assert.equal(await choices.count(),0,'До вечера и вдали от дома история недоступна');
      if(far){
        await page.tap('#entranceStoryRoute');
        await page.waitForSelector('#routeModal');
        assert.match(await page.innerText('#routeModal'),/Лавка у подъезда/i);
        assert.equal(await page.evaluate(()=>!!player.goingHome),false,'Маршрут к лавке не заводит в квартиру');
        await page.tap('#rtClose');
      }else await page.tap('#entranceStoryClose');
    }
    await entrance(23);
    await page.evaluate(()=>zkSetTime((Math.floor(clock.minutes/1440)+1)*1440));
    await page.tap(chairman);
    await page.waitForSelector('#entranceStoryHint');
    await page.tap('#entranceStoryClose');
    await entrance(18);
    const wallet=await page.evaluate(()=>player.money);
    await page.tap('#entranceStorySkip');
    assert.equal(await choices.count(),3);
    await page.keyboard.press('Escape');
    assert.ok(!await savedChoice(),'Выход без выбора не завершает историю');
    await entrance(20);
    assert.ok(!media.some(url=>url.includes('intro-16.')),'Вход и пропуск не загружают видео и титры');
    await page.tap(chairman);
    await playing('16');
    assert.equal(await page.textContent('#cityTrailerTitle'),'Председатель');
    await finish();
    await closed();
    assert.equal(await page.evaluate(()=>player.busy),true,'После ролика открыт диалог у подъезда');
    for(const [choice,word,reply] of [['vote',/Единогласно/i,/секретарь/i],['bag',/недвижимость/i,/приём по записи/i],['owner',/субординация/i,/Ринат Маратович/i]]){
      assert.equal(await choices.count(),3);
      await page.tap('[data-entrance-choice="'+choice+'"]');
      assert.match(await page.innerText('#entranceStoryResult'),word);
      assert.equal(await savedChoice(),choice);
      await page.tap('#entranceStoryClose');
      assert.equal(await page.evaluate(()=>player.busy),false);
      await entrance(20);
      assert.match(await page.innerText('#entranceStoryMemory'),reply);
      if(choice!=='owner')await page.tap('#entranceStoryReplay');
    }
    await page.tap(chairman);
    await playing('16');
    await page.keyboard.press('Escape');
    await closed();
    assert.equal(await savedChoice(),'owner','Повторный просмотр не сбрасывает выбор');
    assert.equal(await page.evaluate(()=>player.money),wallet,'Все варианты бесплатны');
    await page.tap('#entranceStoryClose');

    // Учитываем только действующие работы в ответе сервера, в том числе после отката.
    const yard='#courtyardContent .city-trailer[data-film="15"]',photo='#courtyardPhoto';
    const done={},helper={name:'Ильдар',count:3,mine:false},writes=[];
    for(const step of ['bench','light','mural'])for(let i=0;i<3;i++)done[step+':'+i]={at:1};
    let rev=1;
    await page.route('**/api.php',route=>{
      const req=route.request(),b=req.postDataJSON();
      if(b?.a!=='courtyard')return route.fallback();
      if(b.op!=='status')writes.push(b.op);
      return route.fulfill({json:{ok:1,state:{version:1,rev,epochs:[0,0,0],done,busy:[],
        contributors:[helper,{name:'Алсу',count:3},{name:'Карим',count:3}],
        me:{work:null,today:0,starts:0,limit:3},now:Date.now()}}});
    });
    await page.evaluate(()=>{
      acct={token:'test-helper'};Net.syncReady=true;
      Object.assign(player,cityCourtyard.point());cityCourtyard.open();
    });
    const updated=()=>page.waitForFunction(n=>cityCourtyard.snapshot()?.rev===n,rev,{timeout:6000});
    const refresh=async()=>{rev++;await page.evaluate(()=>cityCourtyard.refresh());await updated();};
    const locked=async reason=>{
      assert.ok(!await page.isVisible(yard)&&!await page.isVisible(photo),reason);
    };
    await updated();
    await locked('Помощь других игроков не открывает сцену прохожему');
    helper.mine=true;
    await page.evaluate(()=>{player.x+=30;});
    await refresh();
    await locked('Нужно вернуться во двор пешком');
    await page.evaluate(()=>{Object.assign(player,cityCourtyard.point());});
    await refresh();
    await page.waitForSelector(yard);
    assert.ok(!media.some(url=>url.includes('intro-15.')),'Готовый двор не загружает видео и титры до нажатия');
    await page.tap(yard);
    await playing('15');
    assert.equal(await page.textContent('#cityTrailerTitle'),'Мы тебя ждём');
    await finish();
    await closed();
    assert.ok(await page.isVisible(photo),'После просмотра можно сделать фото по своему желанию');
    assert.ok(!await page.isVisible('#yardPhotoModal'),'Снимок не создаётся автоматически');
    await page.tap(photo);
    await page.waitForSelector('#yardPhotoModal[open] #yardPhotoPreview');
    await page.waitForFunction(()=>document.getElementById('yardPhotoPreview')?.naturalWidth>0);
    const [download]=await Promise.all([page.waitForEvent('download'),page.tap('#yardPhotoSave')]);
    assert.match(download.suggestedFilename(),/\.jpe?g$/i);
    assert.equal(await download.failure(),null);
    for(const [width,height] of [[844,390],[1280,800]]){
      await page.setViewportSize({width,height});
      for(const id of ['#yardPhotoClose','#yardPhotoSave']){
        const box=await page.locator(id).boundingBox();
        assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,id+' видна при ширине '+width);
      }
    }
    await page.tap('#yardPhotoClose');
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.isVisible(yard),'Закрытие фото возвращает в журнал двора');
    await page.tap(yard);
    await playing('15');
    delete done['mural:2'];helper.count--;rev++;
    await updated(); // Проверка состояния должна продолжаться даже во время просмотра.
    await closed();
    await locked('После отката сцена и фото недоступны');
    assert.ok(await page.isVisible('#courtyardModal'),'Журнал двора остаётся открыт');
    await page.tap('#courtyardClose');
    assert.deepEqual(writes,[],'Просмотр не меняет общее состояние двора');
    assert.deepEqual(orders,[],'Просмотр не создаёт заказ');
    assert.deepEqual(errors,[]);
    console.log('OK: семь роликов по запросу, повтор, звук, субтитры, четыре экрана, Esc, Назад, встречи, примерка, Дом чая, клуб, общий двор и три финала у подъезда');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
