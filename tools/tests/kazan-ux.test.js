'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function load(file,sandbox){
  const code=fs.readFileSync(path.join(__dirname,'../../site/js',file),'utf8');
  vm.runInNewContext(code,sandbox);
  return sandbox;
}

test('generated residents keep gendered jobs aligned with names',()=>{
  const sandbox={
    Math,console,
    navigator:{userAgent:'node'},
    pick:a=>a[Math.floor(Math.random()*a.length)],
    rnd:(a,b)=>a+Math.random()*(b-a)
  };
  load('agents.js',sandbox);
  vm.runInNewContext('this.NAMES_M=NAMES_M;this.NAMES_F=NAMES_F;',sandbox);
  for(let i=0;i<400;i++){
    const p=sandbox.makePersona('resident');
    assert.equal(sandbox.jobFitsGender(p.job,p.female),true,p.name+' / '+p.job);
    if(!p.female)assert.notEqual(p.job,'мама в декрете');
    if(p.female)assert.notEqual(p.job,'папа в декрете');
    if(!p.female)assert.equal(sandbox.NAMES_M.includes(p.name),true);
    if(p.female)assert.equal(sandbox.NAMES_F.includes(p.name),true);
  }
  const broken=sandbox.alignPersonaGender({name:'Марат',female:false,job:'мама в декрете',role:'resident',trait:'весёлая и болтливая'});
  assert.notEqual(broken.job,'мама в декрете');
  assert.equal(sandbox.jobFitsGender(broken.job,false),true);
});

test('copy replacements and night errands are present',()=>{
  const read=f=>fs.readFileSync(path.join(__dirname,'../../site/js',f),'utf8');
  assert.match(read('moto.js'),/Салон у дороги/);
  assert.match(read('city-plus.js'),/трибуны, пенальти, кричалки/);
  assert.match(read('spas.js'),/Двадцать салонов по городу/);
  assert.match(read('gangs.js'),/Захочешь — подсаживайся/);
  assert.match(read('clubs.js'),/На входе спрашивают паспорт/);
  assert.match(read('malls.js'),/Куда сходить → Покупки/);
  assert.match(read('services.js'),/Скорая, полиция, коммунальщики/);
  const errands=read('errands.js');
  for(const id of ['night-shawarma','night-pharm','night-charger','night-guitar','night-tea','night-bread']){
    assert.match(errands,new RegExp(id));
  }
  const html=fs.readFileSync(path.join(__dirname,'../../site/zhivaya-kazan.html'),'utf8');
  assert.match(html,/id="zkToday"/);
  assert.match(html,/id="sayBtn"/);
  assert.match(html,/otherDevWhy/);
  assert.match(html,/id="homeBtn"[^>]*hidden/);
  assert.match(html,/places-text">Места/);
});

test('onboarding keeps a brand-new player on the first story and opens veterans fully',()=>{
  const store={};
  const sandbox={
    window:{},
    localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}},
    PROG:{tut:{i:0,end:false},days:{total:1},c:{},folk:[]},
    clock:{day:1},
    document:{readyState:'complete',addEventListener(){},getElementById(){return null;}},
    addEvent(){},setHint(){},progSave(){},
    tutList:()=>[
      {id:'tut-walk'},{id:'tut-cafe'},{id:'tut-eat'},{id:'tut-talk'},
      {id:'tut-stop'},{id:'tut-shop'},{id:'tut-atm'}
    ]
  };
  sandbox.window=sandbox;
  load('onboarding.js',sandbox);
  const api=sandbox.cityOnboard;
  assert.equal(api.veteran(),false);
  assert.equal(api.aminaOpen(),false);
  assert.equal(api.questsOpen(),false);
  sandbox.PROG.tut.i=4;
  api.apply();
  assert.equal(api.aminaOpen(),true);
  sandbox.PROG.tut.end=true;
  sandbox.PROG.onboard.veteran=true;
  assert.equal(api.seasonOpen(),true);
  assert.equal(api.yardsOpen(),true);
});

test('the mid-game chain exposes four milestones after the tutorial',()=>{
  const sandbox={window:{},PROG:{tut:{end:true},c:{work:0},folk:[],localGoal:null},player:{money:0,home:null},document:{readyState:'complete',addEventListener(){},getElementById(){return null;}}};
  sandbox.window=sandbox;
  load('local-goal.js',sandbox);
  assert.equal(sandbox.cityLocalGoal.STEPS.length,4);
  assert.equal(sandbox.cityLocalGoal.STEPS.map(s=>s.title).join('|'),'Своя крыша|Знают в лицо|Свой двор|Имя на Баумана');
});

test('client scripts no longer mention internal programmer comments',()=>{
  const dir=path.join(__dirname,'../../site/js');
  for(const name of fs.readdirSync(dir).filter(f=>f.endsWith('.js'))){
    const text=fs.readFileSync(path.join(dir,name),'utf8');
    assert.equal(/второго программиста|второй программист|задача 51/.test(text),false,name);
  }
});
