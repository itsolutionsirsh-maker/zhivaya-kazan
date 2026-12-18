'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const card=require('../../site/js/postcard.js');

test('postcard carries the place, the player and the short game address',()=>{
  const c=card.card({place:'Баумана',name:'Айдар',status:'с Баумана',ref:'a1b2c3d4e5'});
  assert.equal(c.brand,'Живая Казань');
  assert.equal(c.place,'Баумана');
  assert.equal(c.who,'Айдар · с Баумана');
  assert.equal(c.link,'kazan.lifegorod.com/?ref=r_a1b2c3d4e5');
  assert.equal(c.href,'https://kazan.lifegorod.com/?ref=r_a1b2c3d4e5');
  assert.match(c.shareText,/Живая Казань — Баумана\. Айдар · с Баумана\. https:\/\/kazan\.lifegorod\.com\/\?ref=r_a1b2c3d4e5/);
  assert.equal(c.fileName,'zhivaya-kazan.jpg');
});

test('a referral link or r_ code becomes the short address, and a missing code stays on the host',()=>{
  assert.equal(card.card({title:'Кремль',ref:'r_abcdef0123'}).link,'kazan.lifegorod.com/?ref=r_abcdef0123');
  assert.equal(card.card({title:'Кремль',ref:'https://kazan.lifegorod.com/?ref=r_abcdef0123'}).code,'abcdef0123');
  const plain=card.card({title:'Площадь',name:'',ref:'не код'});
  assert.equal(plain.link,'kazan.lifegorod.com');
  assert.equal(plain.href,'https://kazan.lifegorod.com');
  assert.equal(plain.who,'');
  assert.equal(plain.place,'Площадь');
});

test('empty place falls back to Kazan and long lines are clipped',()=>{
  const c=card.card({place:'  '+ 'У'.repeat(80)+'  ',name:'Им'+'я'.repeat(30),status:'статус '.repeat(20)});
  assert.equal(c.place.length<=72,true);
  assert.equal(c.name.length<=24,true);
  assert.equal(c.status.length<=40,true);
  assert.equal(card.card({}).place,'Казань');
});

test('file share is used only when the browser accepts a file, otherwise the postcard is saved',()=>{
  const file={type:'image/jpeg',name:'zhivaya-kazan.jpg'};
  assert.equal(card.shareMode({share(){},canShare:()=>true,file}),'file');
  assert.equal(card.shareMode({share(){},canShare:()=>false,file}),'download');
  assert.equal(card.shareMode({share(){},canShare(){throw new Error('no files');},file}),'download');
  assert.equal(card.shareMode({share(){},file}),'download');
  assert.equal(card.shareMode({}),'download');
  assert.match(card.fallbackText(true),/открытка сохранена/i);
  assert.match(card.fallbackText(true),/ссылка на игру скопирована/);
  assert.match(card.fallbackText(false),/не удалось скопировать/);
});
