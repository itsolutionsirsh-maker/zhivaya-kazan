const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../../site/js/faces.js'),'utf8');

function setup(){
  const requests=[],face={style:{},classList:{add(){},remove(){}}};
  class Image extends EventTarget {
    constructor(){super();this.width=0;this.complete=false;requests.push(this);}
    finish(ok=true){
      this.complete=true;this.width=ok?256:0;
      if(!ok)this.onerror?.();
      this.dispatchEvent(new Event(ok?'load':'error'));
    }
  }
  const c=vm.createContext({Image,$:id=>id==='#npcFace'?face:null});
  vm.runInContext(src,c);
  return {c,requests,face};
}

test('startup and selecting a face URL are free; only the first conversation requests the portrait',()=>{
  const {c,requests,face}=setup(),p={name:'Алия',female:true,age:28};
  const url=c.npcFaceUrl(p);
  assert.match(url,/^img\/faces\/.+\.jpg$/);
  assert.equal(requests.length,0);
  c.paintNpcFace(p);
  assert.equal(face.style.backgroundImage,`url("${url}")`);
  assert.equal(requests[0].src,url);
  assert.equal(c.npcFaceImg(p),null);
  c.paintNpcFace({...p});
  requests[0].finish();
  assert.equal(c.npcFaceImg(p),requests[0]);
  assert.equal(requests.length,1);
});

test('a resident keeps their own portrait; an age mismatch uses the same fallback in chat and on canvas',()=>{
  const {c,requests,face}=setup();
  const photo='img/faces/core/fidania.jpg';
  const p={name:'Фидания',female:true,age:68,photo,lookImg:{src:photo,complete:true,width:320}};
  c.paintNpcFace(p);
  assert.equal(c.npcFaceImg(p),p.lookImg);
  assert.equal(requests.length,0);
  const young={...p,age:22};
  c.paintNpcFace(young);
  assert.notEqual(requests[0].src,photo);
  assert.equal(face.style.backgroundImage,`url("${requests[0].src}")`);
  requests[0].finish();
  assert.equal(c.npcFaceImg(young),requests[0]);
});

test('a failed request can be retried on the next encounter',()=>{
  const {c,requests}=setup(),p={name:'Марат',age:52};
  c.paintNpcFace(p);
  requests[0].finish(false);
  c.paintNpcFace(p);
  assert.equal(requests.length,2);
  requests[1].finish();
  assert.equal(c.npcFaceImg(p),requests[1]);
});

test('late loads repaint a shared room only while the same companion is present',()=>{
  for(const change of ['none','left','replaced']){
    const {c,requests}=setup(),who={p:{name:'Айдар',age:30}};
    const it={kind:'hotelroom',hotelRef:{style:'classic'}};
    c.interior=it;c.companion={w:who};
    const calls=[];
    c.paintHotelFaces=(...args)=>calls.push(args);
    assert.equal(c.npcFaceImg(who.p),null);
    if(change==='left')c.interior=null;
    if(change==='replaced')c.companion={w:{p:{name:'Ленар'}}};
    requests[0].finish();
    assert.deepEqual(calls,change==='none'?[[it,it.hotelRef,who]]:[]);
  }
});

test('players at a table retain their own photos or initials without requesting NPC portraits',()=>{
  const {c,requests}=setup(),avatar={width:240};
  c.scene='interior';c.interior={kind:'cafe'};c.player={name:'Алсу',avatarImg:avatar,ix:1,iy:1};
  const peer={name:'Айгуль',ix:2,iy:1};
  c.peerRender=new Map([['guest',peer]]);
  assert.equal(c.tableMates()[0].img,avatar);
  assert.equal(c.tableMates()[1].img,undefined);
  peer.img={width:190};
  assert.equal(c.tableMates()[1].img,peer.img);
  peer.ix=9;
  assert.equal(c.tableMates(),null);
  assert.equal(requests.length,0);
});
