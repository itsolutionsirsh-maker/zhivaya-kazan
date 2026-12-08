// Run against a local build served by server/node/server.js. No invitations are sent.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright');
const origin=process.argv[2]||'http://127.0.0.1:8080';
const output=process.argv[3];
async function run(){
  const browser=await chromium.launch();
  try{
    const contexts=await Promise.all([390,360].map(width=>browser.newContext({viewport:{width,height:844},locale:'ru-RU'})));
    const [host,guest]=await Promise.all(contexts.map(ctx=>ctx.newPage()));
    const errors=[];
    for(const page of [host,guest]){
      page.on('pageerror',err=>errors.push(err.message));
      await page.addInitScript(()=>{
        Object.defineProperty(navigator,'share',{value:undefined});
        Object.defineProperty(navigator,'clipboard',{value:undefined});
      });
    }
    const body=page=>page.locator('#eveningMatchBody');
    async function enterCity(page){
      await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
      if(await page.locator('#pName').isVisible()){
        await page.locator('#pName').fill('Гость');
        await page.locator('#startBtn').click();
      }
      if(await page.locator('#howtoClose').isVisible())await page.locator('#howtoClose').click();
    }
    async function answer(page,i){
      await body(page).getByRole('button').nth(i).click();
    }
    async function shareLink(page,label){
      await body(page).getByRole('button',{name:label,exact:true}).click();
      return body(page).getByLabel('Ссылка для друга').inputValue();
    }
    async function shot(page,file){
      if(!output)return;
      fs.mkdirSync(output,{recursive:true});
      await page.screenshot({path:path.join(output,file+'.png')});
    }
    await host.goto(origin);
    await enterCity(host);
    await host.locator('#nearbyPlacesBtn').click();
    await host.getByRole('button',{name:'Совпадём в Казани?'}).click();
    await shot(host,'host-question');
    await answer(host,1);
    await host.keyboard.press('Escape');
    await host.locator('#nearbyPlacesBtn').click();
    await host.getByRole('button',{name:'Совпадём в Казани?'}).click();
    assert.match(await body(host).innerText(),/Выбор 2 из 3/);
    await answer(host,0);await answer(host,1);
    const link=await shareLink(host,'Отправить другу');
    assert.match(link, /\/evening\.html#ev1_\d{5}_5$/);
    await host.goto('about:blank');
    await guest.goto(link);
    assert.equal(await guest.locator('#pName').count(),0);
    assert.doesNotMatch(await body(guest).innerText(),/Оба выбрали|Совпали в/);
    await answer(guest,1);await guest.reload();await answer(guest,1);await answer(guest,1);
    assert.match(await body(guest).innerText(),/Совпали в 2 из 3/);
    assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await shot(guest,'friend-comparison');
    const reply=await shareLink(guest,'Отправить свой ответ');
    assert.match(reply,/_7_5$/);
    await host.goto(reply);
    assert.match(await body(host).innerText(),/Совпали в 2 из 3/);
    const meeting=await body(host).getByRole('button',{name:/Встретиться в/}).innerText();
    assert.equal(await body(guest).getByRole('button',{name:/Встретиться в/}).innerText(),meeting);
    const place=meeting.match(/«(.+)»/)[1];
    await body(guest).getByRole('button',{name:meeting}).click();
    await enterCity(guest);
    await guest.getByRole('heading',{name:place,exact:true}).waitFor({timeout:30000});
    await shot(guest,'venue-in-city');
    assert.deepEqual(errors,[]);
    console.log('OK: guest host, partial progress, 2/3 both ways, one shared venue, widths 390/360, no page errors.');
  }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
