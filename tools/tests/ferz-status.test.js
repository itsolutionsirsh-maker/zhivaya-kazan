'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=rel=>fs.readFileSync(path.join(__dirname,'../..',rel),'utf8');

test('статус Ферзя стоит 500 ₽ в сутки: карточка, кнопка и сумма в форме оплаты',()=>{
  const src=read('site/js/ferz.js');
  assert.match(src,/const FERZ_PRICE=500;/);
  assert.match(src,/Стать Ферзем · 500 ₽/);
  assert.match(src,/:'500 ₽ в сутки\. Безлимит на всё в игре/);
  assert.match(src,/s\.value=String\(FERZ_PRICE\)/);
  assert.doesNotMatch(src,/1 000 ₽/);
  assert.doesNotMatch(src,/value='1000'/);
});

test('spend(): при активном статусе Ферзя покупка проходит без списания, без статуса — как раньше',()=>{
  const main=read('site/js/main.js');
  const line=main.split('\n').find(l=>l.startsWith('function spend('));
  assert.ok(line);
  const run=(ferz,money)=>{
    const hints=[];let done=0;
    const g={player:{money,ferzTill:ferz?Date.now()+3600000:0},Date,setHint:h=>hints.push(h),done:0};
    g.ferzOn=()=>g.player.ferzTill>Date.now();
    vm.runInNewContext(line+"\nspend(300,()=>{done++;});",g);
    return {money:g.player.money,done:g.done,hints};
  };
  assert.deepEqual(run(false,1000),{money:700,done:1,hints:[]});
  const poor=run(false,100);assert.equal(poor.money,100);assert.equal(poor.done,0);assert.match(poor.hints[0],/Не хватает/);
  assert.deepEqual(run(true,0),{money:0,done:1,hints:[]});
  assert.deepEqual(run(true,1000),{money:1000,done:1,hints:[]});
});

test('покупки в меню, на стойке, в бане, спа, метро и косметике не списывают деньги при статусе Ферзя',()=>{
  for(const f of ['interior','counter','baths','spas','metro','shop-plus','hotels']){
    const src=read('site/js/'+f+'.js');
    assert.match(src,/typeof ferzOn==='function'&&ferzOn\(\)/,f);
  }
  assert.match(read('site/js/style-shop.js'),/ferzFree\?\(player\.money\|\|0\):r\.money/);
});

test('написать Ферзю можно по нажатию и кнопкой действия, а не только когда он сам подошёл',()=>{
  const src=read('site/js/ferz.js'),main=read('site/js/main.js');
  assert.match(src,/function ferzTap\(wx,wy\)/);
  assert.match(src,/'Написать Ферзю'/);
  assert.match(main,/ferzTap\(wx,wy\)/);
  assert.match(main,/ferzTapInside\(x,y\)/);
  const action=src.slice(src.indexOf('function ferzAction(){'),src.indexOf('function ferzCard(){'));
  assert.doesNotMatch(action,/!ferzApproachMine\(FERZ\.approach\)\)return null/);
});

test('Ленар с мужским портретом, Карим не снимает новичка первые 3 минуты, фон ждёт ответ дольше сервера',()=>{
  assert.match(read('site/js/people.js'),/id:'lenar'[^\n]*photo:'img\/faces\/gen-m14\.jpg'/);
  assert.ok(fs.existsSync(path.join(__dirname,'../../site/img/faces/gen-m14.jpg')));
  assert.match(read('site/js/folk-acts.js'),/(a==='film'||a==='challenge')&&typeof zkGraceActive==='function'&&zkGraceActive\(\)/);
  assert.match(read('site/js/talk.js'),/npcSampleWithin\(request,5500,/);
  assert.match(read('server/node/server.js'),/kind==='ambient'\?4700:6800/);
});
