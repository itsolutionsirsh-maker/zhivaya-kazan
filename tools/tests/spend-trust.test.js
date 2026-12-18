'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const spend=require('../../site/js/spend-catalog.js');

function read(rel){return fs.readFileSync(path.join(__dirname,'../..',rel),'utf8');}

test('пополнение считает реальные цены мотосалона, дилеров, косметики, портрета и статуи',()=>{
  const motoSrc=read('site/js/moto.js');
  const moto=vm.runInNewContext(motoSrc.slice(motoSrc.indexOf('const MOTO_MODELS'),motoSrc.indexOf('];',motoSrc.indexOf('const MOTO_MODELS'))+2)+'\nMOTO_MODELS');
  const dealers=read('site/js/dealers.js');
  const carBox={};
  vm.runInNewContext(dealers.slice(dealers.indexOf('function dcar'),dealers.indexOf('function dealerNote'))+'this.DEAL_CARS=DEAL_CARS;',carBox);
  const cheapestMoto=spend.cheapest(moto);
  const cheapestCar=spend.cheapest(carBox.DEAL_CARS);
  assert.equal(cheapestMoto.price,4800);
  assert.equal(cheapestMoto.name,'Воробей');
  assert.equal(cheapestCar.price,12000);
  assert.equal(cheapestCar.name,'Matiz');
  assert.equal(spend.PORTRAIT.price,1000);
  assert.equal(spend.STATUE.price,500);
  assert.equal(require('../../server/node/statues.js').PRICE,spend.STATUE.price);
  const rows=spend.afford(10000,100,{motos:moto,cars:carBox.DEAL_CARS});
  const by=Object.fromEntries(rows.map(row=>[row.id,row]));
  assert.equal(by.namegold.fit,true);
  assert.equal(by.namegold.price,300);
  assert.equal(by.aura.price,500);
  assert.equal(by.carneon.price,800);
  assert.equal(by.portrait.fit,true);
  assert.equal(by.portrait.count,10);
  assert.equal(by.moto.fit,true);
  assert.equal(by.moto.count,2);
  assert.equal(by.car.fit,false);
  assert.match(by.car.mark,/ещё/);
  assert.equal(by.statue.fit,false);
  assert.match(by.statue.label,/настоящих ₽/);
  const rich=spend.afford(55000,500,{motos:moto,cars:carBox.DEAL_CARS});
  assert.equal(rich.find(row=>row.id==='statue').mark,'хватит на 1 сутки');
  assert.equal(rich.find(row=>row.id==='guard').mark,'хватит на 1 сутки');
  assert.equal(require('../../server/node/guards.js').PRICE,spend.GUARD.price);
  assert.equal(rich.find(row=>row.id==='car').fit,true);
  assert.equal(spend.pack({aura:1,namegold:1,nope:1}),'namegold,aura');
  assert.deepEqual(spend.unpack('carneon,hack,aura'),{carneon:1,aura:1});
});

test('платная ветка сезона скрыта, пока сезон не куплен, бесплатная награда остаётся',()=>{
  const box={children:[],append(...nodes){this.children.push(...nodes);},innerHTML:''};
  const text={};
  function node(){return {style:{},children:[],className:'',textContent:'',append(...c){this.children.push(...c);},addEventListener(){}};}
  const g={
    document:{readyState:'complete',createElement:node,addEventListener(){}},
    PLATFORM:{canPay:true},
    PROG:{inv:[],wear:{}},
    player:{},
    citySeason:{id:'win',title:'Зима',from:'2026-12-01',to:'2026-12-31',levels:[
      {lvl:1,xp:100,free:{money:80,item:'hat-ushanka'},paid:{item:'car-cream'}}
    ]},
    cityShop:[
      {id:'hat-ushanka',title:'Ушанка',kind:'hat',color:'#fff'},
      {id:'car-cream',title:'Кремовая краска',kind:'car-color',color:'#eee'}
    ],
    mskDate:()=>'2026-12-17',
    fmtMoney:n=>n+' ₽',
    fmtDay:s=>s,
    $:sel=>sel==='#seasonList'?box:sel==='#seasonTitle'||sel==='#seasonSub'?text:{hidden:true,addEventListener(){}}
  };
  g.window=g;
  vm.runInNewContext(read('site/js/season-run.js'),g,{filename:'season-run.js'});
  g.openSeason();
  const lines=box.children.map(el=>el.textContent).filter(Boolean);
  assert.ok(lines.some(line=>line.includes('Ушанка')));
  assert.equal(lines.some(line=>line.includes('платно')),false);
  g.PROG.season.paid=true;
  box.children.length=0;
  g.openSeason();
  const paid=box.children.map(el=>el.textContent).filter(Boolean);
  assert.ok(paid.some(line=>line.includes('платно: Кремовая краска')));
  assert.ok(paid.some(line=>line.includes('Ушанка')));
});

test('служебные пункты видны только с пропуском автора, памятью входа или ?staff=1',()=>{
  const store={};
  const g={
    URLSearchParams,
    document:{
      readyState:'complete',visibilityState:'visible',
      getElementById:()=>null,addEventListener(){},createElement:()=>({})
    },
    addEventListener(){},
    location:{pathname:'/zhivaya-kazan.html',search:''},
    sessionStorage:{getItem:()=>'',setItem(){}},
    localStorage:{getItem:k=>store[k]||null,setItem(k,v){store[k]=v;}},
    crypto:{getRandomValues:bytes=>{bytes.fill(1);return bytes;}},
    fetch:()=>Promise.resolve({ok:true,json:async()=>({ok:1})}),
    setInterval(){},setTimeout(){},
    $:()=>null
  };
  g.window=g;
  vm.runInNewContext(read('site/js/visits.js'),g,{filename:'visits.js'});
  assert.equal(g.zkStaffVisible('','',null),false);
  assert.equal(g.zkStaffVisible('ticket','',null),true);
  assert.equal(g.zkStaffVisible('','1',null),true);
  assert.equal(g.zkStaffVisible('','','1'),true);
  const html=read('site/zhivaya-kazan.html');
  assert.match(html,/id="analyticsBtn"[^>]*hidden/);
  assert.match(html,/id="staffRow"[^>]*hidden/);
  assert.match(html,/id="adminBtn"[^>]*hidden/);
  assert.match(html,/id="ferzBtn"[^>]*hidden/);
});
