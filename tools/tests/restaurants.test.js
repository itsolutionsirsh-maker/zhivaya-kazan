const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const Restaurants=require('../../site/js/restaurants-data.js');
const local=name=>fs.readFileSync(path.join(__dirname,'../../site/js',name),'utf8');

function restaurantContext(){
  const source=local('eats.js');
  const catalogue=source.slice(0,source.indexOf('function restPaint'));
  const c=vm.createContext({Restaurants});
  vm.runInContext(catalogue,c);
  return c;
}

test('restaurant selection contains 48 distinct mapped names and signature dishes',()=>{
  const c=restaurantContext(),rows=vm.runInContext('RESTS',c);
  const gamesMap=require('../../site/kazan.json');
  const {lat0,lon0,mlat,mlon}=gamesMap.meta;
  assert.equal(rows.length,48);
  assert.equal(Restaurants.profiles.length,48);
  assert.equal(new Set(Restaurants.profiles.map(p=>p.menu[0].n)).size,48);
  for(const row of rows){
    const p=Restaurants.get('cafe',row.n);
    assert.ok(p,row.n);
    assert.equal(p.menu.length,3);
    assert.ok(p.menu.every(m=>m.p>0&&m.min>0&&m.food>0),p.name);
    assert.equal(Restaurants.get('bar',row.n),undefined);
  }
  for(const {n,ll:[lat,lon]} of Restaurants.additions){
    const px=(lon-lon0)*mlon,py=(lat0-lat)*mlat;
    const source=gamesMap.pois.find(p=>p.t==='cafe'&&p.n.toLowerCase()===n.toLowerCase()&&Math.hypot(p.x*.1-px,p.y*.1-py)<1);
    assert.ok(source,n+' exists at the intended map point');
  }
  assert.equal(c.restByName('Tatar by Tubatay').n,'Tatar by Tubatay');
  assert.equal(c.restByName('Казанское ашханэ Дом чая').n,'Дом чая');
});

test('each plan has a clear central route and separated tables',()=>{
  assert.equal(new Set(Restaurants.profiles.map(p=>p.seating)).size,4);
  for(const {seating,name} of Restaurants.profiles){
    for(const [i,[x,y]] of seating.entries()){
      assert.ok(Math.abs(x-8)>2&&x>2.6&&x<13.4&&y>3.9&&y<8.5,name);
      for(const [xx,yy] of seating.slice(i+1))assert.ok(Math.hypot(x-xx,y-yy)>2.8,name);
    }
  }
});

test('counter and table menu use the same dishes and game prices',()=>{
  const c=restaurantContext();
  const code=local('counter.js');
  vm.runInContext(code,c);
  const p=Restaurants.get('cafe','Чирэм');
  const offers=c.counterOffers({kind:'cafe',name:p.name,it:{restaurant:p}});
  assert.equal(offers.length,p.menu.length);
  for(const [i,dish] of p.menu.entries()){
    assert.equal(offers[i].title,dish.n);
    assert.equal(offers[i].price,dish.p);
  }
  const interior=local('interior.js');
  const fn=interior.slice(interior.indexOf('function foodMenu'),interior.indexOf('function openOrder'));
  vm.runInContext(fn,c);
  assert.equal(c.foodMenu({kind:'cafe',name:p.name,restaurant:p}),p.menu);
  assert.notEqual(c.counterOffers({kind:'cafe',name:'Обычное кафе'})[0].title,p.menu[0].n);
});

test('restaurant architecture shows the right sign and dish for every theme',()=>{
  const c=restaurantContext();
  c.rrect=()=>{};
  for(const f of ['interior-look.js','restaurants-look.js'])vm.runInContext(local(f),c);
  const rendered=[];
  const mock=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),fillText:text=>rendered.push(text)},
    {get:(target,key)=>target[key]||(()=>{}),set:(target,key,value)=>(target[key]=value,true)});
  for(const p of Restaurants.profiles){
    const it={kind:'cafe',name:p.name,w:16,h:11,door:{x:8},furn:[{t:'table',x:3.9,y:4.2}],restaurant:p};
    rendered.length=0;
    c.drawVenueArchitecture(mock,it,c.venueLook(it),1);
    assert.ok(rendered.includes(p.name.toUpperCase()),p.name);
    assert.ok(rendered.includes(p.menu[0].n),p.name);
    assert.ok(!rendered.includes('КОФЕЙНЯ'),p.name);
  }
});
