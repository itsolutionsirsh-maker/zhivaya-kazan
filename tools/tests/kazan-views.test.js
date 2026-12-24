'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const site=path.join(__dirname,'../../site');

function homes(){
  const images=[];
  class Picture extends EventTarget{
    constructor(){
      super();
      images.push(this);
    }
    finish(){
      this.complete=true;
      this.naturalWidth=1280;
      this.dispatchEvent(new Event('load'));
    }
  }
  const game={Image:Picture,document:{getElementById(){return null;}},player:{},interior:null,setTimeout:fn=>fn()};
  game.window=game;
  vm.runInNewContext(fs.readFileSync(path.join(site,'js/homes.js'),'utf8'),game);
  const enter=flat=>{
    game.interior={kind:'home',key:'home:'+flat};
    game.homePaint(game.interior);
    return game.interior;
  };
  return {images,enter};
}

test('Виды Казани подгружаются только при входе в нужную квартиру',()=>{
  const {images,enter}=homes();
  assert.equal(images.length,0);
  const first=enter('mosque-krasnaya');
  assert.equal(images.length,1);
  assert.equal(images[0].src,'img/homes/02-kazan.jpg');
  const second=enter('kremlin-chistopolskaya-12');
  assert.equal(images[1].src,'img/homes/08-kazan.jpg');
  for(const img of images)assert.ok(fs.existsSync(path.join(site,img.src)));
  images[1].finish();
  images[0].finish();
  assert.equal(first.photoImg,undefined);
  assert.equal(second.photoImg,images[1]);
  assert.equal(enter('kremlin-bulachnaya').photoImg,images[1]);
  assert.equal(enter('mosque-krasnaya').photoImg,images[0]);
  assert.equal(images.length,2);
});

test('После сбоя сети квартира повторно запрашивает свой фон',()=>{
  const {images,enter}=homes();
  enter('stadium-yamasheva');
  assert.equal(images[0].src,'img/homes/03.jpg');
  images[0].dispatchEvent(new Event('error'));
  const room=enter('stadium-yamasheva');
  assert.equal(images.length,2);
  images[1].finish();
  assert.equal(room.photoImg,images[1]);
});
