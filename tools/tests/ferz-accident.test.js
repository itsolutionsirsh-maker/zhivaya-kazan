'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=rel=>fs.readFileSync(path.join(__dirname,'../..',rel),'utf8');

test('подсказка о Ферзе при наведении: кто он, что делает, охрана и «Написать Ферзю»',()=>{
  const src=read('site/js/ferz.js');
  assert.match(src,/function ferzLook\(wx,wy\)/);
  assert.match(src,/👑 Ферзь — хозяин города/);
  assert.match(src,/Сейчас: '\+ferzDoing\(\)/);
  assert.match(src,/Охрана рядом/);
  assert.match(src,/Нажмите — «Написать Ферзю»/);
  assert.match(src,/lookText=lw/);
  // обёртки ставятся после загрузки main.js
  assert.match(src,/setTimeout\(\(\)=>\{\n  if\(typeof lookText==='function'/);
  // подстраховка: обёртка восстанавливается, даже если другой модуль подменил lookText
  assert.match(src,/function ferzEnsureLook\(\)/);
  assert.match(src,/function ferzChatHeadWatch\(\)/);
});

test('тап по Ферзю открывает чат, в шапке — краткая справка; издалека показывается подсказка',()=>{
  const src=read('site/js/ferz.js');
  assert.match(src,/function ferzChatHead\(w\)/);
  assert.match(src,/openChat=ow/);
  assert.match(src,/hideLook\(\)/);
  assert.match(src,/showLook\(sx,sy,4000\)/);
  assert.match(src,/ferzOpenTalk\(\);return true;/);
});

test('ДТП с Ферзём: Урус не разбивается, случайное ДТП его не выбирает',()=>{
  const ag=read('site/js/agents.js');
  assert.match(ag,/function crashCar\(c\)\{if\(c&&c\.ferz\)return;/);
  assert.match(ag,/!c\.crashed&&!c\.ferz&&c\.kind!=='police'/);
  assert.match(ag,/c!==a&&!c\.crashed&&!c\.ferz/);
  const v=read('site/js/vehicles.js');
  assert.match(v,/if\(ferzVeh\(v\)\|\|ferzVeh\(u\)\)\{ferzCrashAway\(v,u\);return;\}/);
  assert.match(v,/Виноваты вы — штраф/);
  assert.match(v,/виноват другой водитель/);
});

test('Ферзь сбил пешехода: ГИБДД приезжает и оформляет виновным пешехода, скорая и больница для игрока',()=>{
  const v=read('site/js/vehicles.js'),ag=read('site/js/agents.js'),amb=read('site/js/ambulance-ride.js');
  assert.match(v,/kind:'ped',cars:\[\],victim:'player',ferzCase:true/);
  assert.doesNotMatch(v,/player\.state='ok';player\.hurtT=0;\}\},4200\)/);
  assert.match(ag,/if\(vehicle\.ferz\)\{ \/\/ Ферзь сбил прохожего/);
  assert.match(ag,/if\(!best&&ac\.ferzCase\)/);
  assert.match(ag,/виновным признан пешеход/);
  assert.match(ag,/ac\.ferzCase\?'ferz'/);
  assert.match(amb,/o\.mode==='ferz'/);
  assert.match(amb,/video:'img\/video\/intro-21\.mp4'/);
  assert.match(amb,/Вы шли по дороге и упали/);
  assert.match(amb,/В следующий раз ходите осторожнее/);
  assert.ok(fs.existsSync(path.join(__dirname,'../..','site/img/video/intro-21.mp4')));
  assert.ok(fs.existsSync(path.join(__dirname,'../..','site/img/story/ward.gif')));
});
