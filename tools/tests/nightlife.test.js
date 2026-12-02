const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const Nightlife=require('../../site/js/nightlife-data.js');
const local=name=>readFileSync(path.join(__dirname,'../../site/js',name),'utf8');

function data(name,symbol){
  const source=local(name);
  const block=source.slice(source.indexOf('const '+symbol+'='),source.indexOf('];')+2);
  return vm.runInNewContext(block+'\n'+symbol);
}

test('48 curated places resolve to different existing named bars and clubs',()=>{
  const bars=data('bars.js','BARS'),clubs=data('clubs.js','CLUBS');
  assert.equal(Nightlife.profiles.length,48);
  assert.equal(Nightlife.profiles.filter(p=>p.kind==='club').length,8);
  const looks=new Set();
  for(const p of Nightlife.profiles){
    const matches=(p.kind==='bar'?bars:clubs).filter(b=>b.n===p.name);
    assert.equal(matches.length,1,p.name);
    assert.ok(matches[0].ll.every(Number.isFinite),p.name);
    assert.equal(Nightlife.get(p.kind,p.name),p);
    assert.match(p.accent,/^#[a-f0-9]{6}$/i);
    const identity=[p.theme,p.accent,p.motif].join('|');
    assert.ok(!looks.has(identity),p.name);
    looks.add(identity);
  }
});

test('seating plans leave an aisle from the doorway and avoid overlapping sets',()=>{
  const floor=new Set();
  for(const p of Nightlife.profiles.filter(x=>x.kind==='bar')){
    const seating=Nightlife.barSeating(p.name);
    floor.add(seating);
    for(const [i,[x,y]] of seating.entries()){
      assert.ok(x>1.3&&x<12.7&&y>3.1&&y<8.65,p.name);
      assert.ok(y<5.8||Math.abs(x-7)>=2.3,p.name+' entry aisle');
      for(const [a,b] of seating.slice(i+1))assert.ok(Math.hypot(x-a,y-b)>2.6,p.name);
    }
  }
  assert.equal(floor.size,4);
});

test('similar branch names use their own place and distinct bar visuals',()=>{
  const bar=local('bars.js');
  const code=bar.slice(bar.indexOf('const BARS='),bar.indexOf('function barAdult()'));
  const c=vm.createContext({Nightlife});
  vm.runInContext(code,c);
  assert.equal(c.barByName('5 Green Bottles · Ахмерова').n,'5 Green Bottles · Ахмерова');
  assert.equal(c.barByName('Старый Амбар на Кутуя').n,'Старый Амбар на Кутуя');
  assert.equal(c.barStyleOf('Тринити'),'pub');
  assert.equal(c.barStyleOf('Истина'),'wine');
});

test('all bar themes use a bar sign while a cafe keeps its coffee sign',()=>{
  const s=local('interior-look.js');
  const c={Nightlife,barStyleOf:name=>Nightlife.themes[Nightlife.get('bar',name).theme].barStyle};
  vm.runInNewContext(s,c);
  const rendered=[];
  const mock=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),fillText:text=>rendered.push(text)},
    {get:(target,key)=>target[key]||(()=>{}),set:(target,key,value)=>(target[key]=value,true)});
  c.rrect=()=>{};
  for(const name of ['Top Hop','ReLab','Истина','Hi Lounge','Соль']){
    const it={kind:'bar',name,w:14,h:10,door:{x:7},furn:[]};
    rendered.length=0;
    c.drawHospitalityArchitecture(mock,it,c.venueLook(it),1);
    assert.ok(!rendered.includes('КОФЕЙНЯ'),name);
    assert.ok(rendered.includes(c.venueSign(it,'bar',c.venueStyleId(it))),name);
  }
  const cafe={kind:'cafe',name:'Кафе',w:16,h:11,door:{x:8},furn:[]};
  rendered.length=0;c.drawHospitalityArchitecture(mock,cafe,c.venueLook(cafe),0);
  assert.ok(rendered.includes('КОФЕЙНЯ'));
});
