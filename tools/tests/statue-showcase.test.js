'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const showcase=require('../../site/js/statue-showcase');
const {roadIndex}=require('../../server/node/statue-map');
const root=path.join(__dirname,'../..');
const map=JSON.parse(fs.readFileSync(path.join(root,'site/kazan.json'),'utf8'));
const roads=roadIndex(map).check;
const html=fs.readFileSync(path.join(root,'site/zhivaya-kazan.html'),'utf8');
const client=fs.readFileSync(path.join(root,'site/js/statues.js'),'utf8');

function jpegSize(buf){
  let i=2;
  while(i+8<buf.length){
    if(buf[i]!==0xff)break;
    const mark=buf[i+1];
    if(mark===0xc0||mark===0xc1||mark===0xc2)return {h:buf.readUInt16BE(i+5),w:buf.readUInt16BE(i+7)};
    const len=buf.readUInt16BE(i+2);if(len<2)break;i+=2+len;
  }
  throw Error('jpeg');
}
function pointInPoly(p,x,y){
  let inside=false;
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    const xi=p[i],yi=p[i+1],xj=p[j],yj=p[j+1];
    if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;
  }
  return inside;
}
function index(items){
  const cell=80,grid=new Map();
  for(const raw of items){
    const pts=raw.p,xs=[],ys=[];
    for(let k=0;k<pts.length;k+=2){xs.push(pts[k]/10);ys.push(pts[k+1]/10);}
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    const rec={p:Float64Array.from(pts,v=>v/10),x0,y0,x1,y1};
    for(let cy=Math.floor(y0/cell);cy<=Math.floor(y1/cell);cy++)
      for(let cx=Math.floor(x0/cell);cx<=Math.floor(x1/cell);cx++){
        const key=cx+','+cy;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(rec);
      }
  }
  return function hit(x,y){
    for(const rec of grid.get(Math.floor(x/cell)+','+Math.floor(y/cell))||[]){
      if(x<rec.x0||x>rec.x1||y<rec.y0||y>rec.y1)continue;
      if(pointInPoly(rec.p,x,y))return true;
    }
    return false;
  };
}
const building=index(map.buildings);
const water=index(map.areas.filter(a=>a.k==='water'));
const bbox=map.meta.bbox.map(v=>v/10);

test('four named examples sit on open ground and only advertise the real 500 RUB flow',()=>{
  assert.equal(showcase.PLACES.length,4);
  assert.deepEqual(showcase.PLACES.map(p=>p.name),['Тимур Сафин','Алина Каримова','Руслан Галеев','Динара Миннуллина']);
  const ids=new Set();
  for(const p of showcase.PLACES){
    assert.equal(ids.has(p.id),false);ids.add(p.id);
    assert.match(p.id,/^demo-/);assert.equal(p.demo,true);
    assert.equal(Number.isInteger(p.x*2)&&Number.isInteger(p.y*2),true);
    assert.equal(p.x>bbox[0]&&p.y>bbox[1]&&p.x<bbox[2]&&p.y<bbox[3],true);
    for(const dx of [0,-3.5,3.5])for(const dy of [0,-3.5,3.5]){
      assert.equal(roads(p.x+dx,p.y+dy),null,p.id+' road');
      assert.equal(building(p.x+dx,p.y+dy),false,p.id+' building');
      assert.equal(water(p.x+dx,p.y+dy),false,p.id+' water');
    }
    const file=path.join(root,'site',p.img);
    const buf=fs.readFileSync(file),size=jpegSize(buf);
    assert.equal(size.w,320);assert.equal(size.h,320);assert.ok(buf.length<40000);
    assert.match(showcase.tip(p),new RegExp(p.name+'\\n'));
    assert.match(showcase.tip(p),/100 настоящих ₽ за первые сутки, продление 500 настоящих ₽/);
    assert.match(showcase.tip(p),/своим изображением/);
    assert.match(showcase.tip(p),/все игроки/);
  }
  for(let i=0;i<showcase.PLACES.length;i++)for(let j=i+1;j<showcase.PLACES.length;j++){
    const a=showcase.PLACES[i],b=showcase.PLACES[j];
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>400,a.id+' '+b.id);
  }
  assert.equal(showcase.PRICE,500);
  assert.equal(html.includes('js/statue-showcase.js?v=')&&html.indexOf('statue-showcase.js')<html.indexOf('js/statues.js?v='),true);
  assert.equal(client.includes("addEventListener('click',open)"),true);
  assert.equal(client.includes('action:\'buy\''),true);
  assert.equal(/openShowcase[\s\S]{0,240}acctCall/.test(client),false);
});

test('hover and tap open the example, never a paid order, and real statues keep the click',()=>{
  const demo=showcase.PLACES[0],z=5.5,now=1_700_000_000_000;
  const onFace=showcase.decide({selecting:false,items:[],now,z},demo.x,demo.y-showcase.metrics(z).lift);
  assert.equal(onFace.action,'showcase');assert.equal(onFace.item.id,demo.id);assert.equal(onFace.item.url,undefined);assert.equal(onFace.item.tx,undefined);
  const onBase=showcase.decide({selecting:false,items:[],now,z},demo.x,demo.y);
  assert.equal(onBase.action,'showcase');
  assert.equal(showcase.decide({selecting:false,items:[],now,z},demo.x+40,demo.y).action,'pass');
  assert.equal(showcase.decide({selecting:true,items:[],now,z},demo.x,demo.y).action,'preview');
  const paid={id:'statue-real',x:demo.x,y:demo.y,name:'Алия',until:now+1000};
  const over=showcase.decide({selecting:false,items:[paid],now,z},demo.x,demo.y);
  assert.equal(over.action,'paid');assert.equal(over.item.id,'statue-real');
  const elsewhere={id:'statue-other',x:demo.x+30,y:demo.y+30,name:'Марат',until:now+1000};
  assert.equal(showcase.decide({selecting:false,items:[elsewhere],now,z},demo.x,demo.y).action,'showcase');
  assert.equal(showcase.portraitKind(demo,{name:demo.name,color:'#2F9E6B',photo:true},false),'demo');
  assert.equal(showcase.portraitKind({name:'Алия',color:'#2F9E6B'},{name:'Алия',color:'#2F9E6B',photo:true},true),'own');
  assert.equal(showcase.portraitKind({name:'Алия',color:'#2F9E6B'},{name:'Алия',color:'#2F9E6B',photo:true},false),'own');
  assert.equal(showcase.portraitKind({name:'Марат',color:'#2F9E6B'},{name:'Алия',color:'#2F9E6B',photo:true},false),null);
  assert.equal(showcase.portraitKind({name:'Алия',color:'#2F9E6B'},{name:'Алия',color:'#2F9E6B',photo:false},true),null);
});

test('warm glow is visible in daylight and brighter at night',()=>{
  const day=showcase.glow(0,0),night=showcase.glow(1,0);
  assert.ok(day.pool>=0.4);assert.ok(day.bloom>=0.3);
  assert.ok(night.bloom>=day.bloom+0.4);
  assert.ok(night.bloom<=1.05);
});
