const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const script=fs.readFileSync(require.resolve('../../site/js/city-pulse.js'),'utf8');

class Element {
  constructor(tag){this.tag=tag;this.children=[];}
  append(...children){this.children.push(...children);}
  replaceChildren(){this.children=[];}
  querySelector(tag){
    for(const node of this.children){
      const found=node.tag===tag?node:node.querySelector(tag);
      if(found)return found;
    }
  }
  addEventListener(type,fn){this[type]=fn;}
}

function setup(){
  const ids={},timers=new Map(),moves=[],chats=[],ignored=new Set();
  for(const id of ['cityPulseBtn','cityPulseLabel','nearbyPlayersModal','nearbyPulseSummary','nearbyPlayersList','nearbyPlayersClose','nearbyGoBauman','nearbyOpenYards'])ids[id]=new Element();
  ids.nearbyPlayersModal.hidden=true;
  const net={mode:'ws',pid:'me',peers:[],online:4},me={x:3,y:4};
  const document=Object.assign(new Element(),{
    createElement:tag=>new Element(tag),getElementById:id=>ids[id],querySelectorAll:()=>[]
  });
  const ctx=vm.createContext({
    document,net,me,sharedRoomId:()=>me.room,modName:s=>s.trim(),modIgnored:key=>ignored.has(key),
    walkTo:(...pos)=>moves.push(pos),openChatPanel:(...args)=>chats.push(args),
    fetch:()=>new Promise(()=>{}), // A slow pulse must not delay opening the list.
    setInterval(fn,ms){timers.set(ms,fn);return ms;},clearInterval(ms){timers.delete(ms);}
  });
  // Match classic scripts with lexical globals, not properties on window.
  vm.runInContext('this.window=this; const Net=net, player=me;',ctx);
  vm.runInContext(script,ctx);
  return {net,me,ignored,moves,chats,ids,timers,document,open:ids.cityPulseBtn.click,
    rows:()=>ids.nearbyPlayersList.children,tick:()=>timers.get(800)()};
}

const peer=(id,n,extra={})=>({peer:id,presence:{x:6,y:8,n,...extra}});

test('Кто рядом открывается сразу, видит const Net/player, учитывает перемещение и ждёт явного действия',()=>{
  const s=setup();
  s.net.peers=[peer('a',' Алия ',{x:33,y:44}),peer('b','Тимур')];
  s.open();
  assert.equal(s.me.busy,true);
  s.timers.get(4000)();
  assert.equal(s.ids.cityPulseLabel.textContent,'4 в городе');
  assert.match(s.ids.nearbyPulseSummary.textContent,/рядом 2 игрока/);
  const [near,far]=s.rows();
  assert.equal(near.querySelector('b').textContent,'Тимур');
  assert.equal(near.querySelector('small').textContent,'5 м от вас');
  assert.equal(near.querySelector('button').textContent,'Написать');
  assert.equal(far.querySelector('b').textContent,'Алия');
  const go=far.querySelector('button');
  assert.equal(go.textContent,'Подойти');
  s.net.peers[0].presence.x=3;
  s.tick();
  assert.equal(far.querySelector('small').textContent,'40 м от вас');
  assert.equal(s.rows()[1].querySelector('button'),go);
  assert.deepEqual(s.moves,[]);
  s.net.peers[0].presence.y=54;
  go.click();
  assert.deepEqual(s.moves,[[3,54]]);
  assert.equal(s.me.busy,false);
  assert.equal(s.timers.has(800),false);
});

test('Игнор, блок, чужие помещения, транспорт, собственный ID и ушедший игрок не могут стать целью',()=>{
  const s=setup();
  s.ignored.add('i');
  s.net.peers=[peer('i','Скрыт'),peer('me','Я'),peer('a','Транспорт',{b:1}),
    peer('v','Водитель',{v:'car'}),peer('r','Зал',{room:'cafe'}),peer('b','Блок',{blocked:true}),
    peer('x','Без координат',{x:NaN}),peer('ok','Эльвира',{x:34})];
  s.open();
  assert.equal(s.rows().length,1);
  const go=s.rows()[0].querySelector('button');
  s.net.peers.pop(); // newest server snapshot no longer includes this peer
  go.click();
  assert.deepEqual(s.moves,[]);
  assert.equal(s.ids.nearbyPlayersModal.hidden,false);
  assert.match(s.rows()[0].textContent,/Рядом пока тихо/);
  s.net.peers.push(peer('back','Камиль'));
  s.tick();
  const dm=s.rows()[0].querySelector('button');
  s.ignored.add('back');
  dm.click();
  assert.deepEqual(s.chats,[]);
  s.rows()[1].click();
  assert.deepEqual(s.chats,[['city',null,false]]);
});

test('Внутри видны только гости этого зала, расстояние считается от ix,iy, открывается личный чат',()=>{
  const s=setup();
  Object.assign(s.me,{inside:true,room:'cafe-1',ix:2,iy:3});
  s.net.peers=[peer('out','С улицы'),peer('a','Другой зал',{room:'cafe-2',ix:2,iy:3}),
    peer('b','Марат',{b:1,room:'cafe-1',ix:2,iy:5}),peer('bad','Нет позиции',{room:'cafe-1'})];
  s.open();
  assert.equal(s.rows().length,1);
  assert.equal(s.rows()[0].querySelector('small').textContent,'2 м от вас');
  s.rows()[0].querySelector('button').click();
  assert.deepEqual(s.chats,[['dm','b',false]]);
  assert.deepEqual(s.moves,[]);
  s.me.room=null;
  s.open();
  assert.match(s.rows()[0].textContent,/не с кем познакомиться/);
  assert.equal(s.ids.nearbyGoBauman.hidden,true);
  assert.equal(s.ids.nearbyOpenYards.hidden,true);
  s.document.keydown({key:'Escape'});
  assert.equal(s.me.busy,false);
  assert.equal(s.ids.nearbyPlayersModal.hidden,true);
});
