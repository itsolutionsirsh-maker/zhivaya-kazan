'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const spend=require('../../site/js/spend-catalog.js');
const {readWear}=require('../../server/node/platega.js');
const VenueRoom=require('../../site/js/venue-room');
const SocialTables=require('../../server/node/social-tables');
const Contacts=require('../../server/node/contacts');

const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');

function loadShop(){
  const g={window:{}};
  g.window=g;
  vm.runInNewContext(read('site/js/shop.js'),g,{filename:'shop.js'});
  vm.runInNewContext(read('site/js/season.js'),g,{filename:'season.js'});
  vm.runInNewContext(read('site/js/quests.js'),g,{filename:'quests.js'});
  return g;
}

function client(){
  const data=loadShop();
  const g={
    PROG:{inv:[],wear:{}},
    player:{clothes:'#2F9E6B',skin:'#F1D3B5',hair:'#2B1B12',money:20000,carColor:'#C62828'},
    cityShop:data.cityShop,citySeason:data.citySeason,
    document:{readyState:'complete',getElementById:()=>null,addEventListener(){},createElement:()=>({})},
    $:()=>({hidden:true,addEventListener(){}}),
    mskDate:()=>'2026-12-17',addEvent(){},progSave(){},updateQuestBtn(){},
    pushPresence(){g.pushed=(g.pushed||0)+1;}
  };
  g.window=g;
  vm.runInNewContext(read('site/js/season-run.js'),g,{filename:'season-run.js'});
  return g;
}

function server(){
  let time=100;const timers=[];
  const wear=readWear(read('site/js/shop.js'));
  const s={
    VenueRoom,SocialTables,Contacts,
    path,DATA:path.join(require('node:os').tmpdir(),require('node:crypto').randomUUID()),
    Map,Set,Math,JSON,Number,now:()=>time,
    setInterval:fn=>{timers.push(fn);return {unref(){}};},
    VIEW_R:350,VIEW_K:80,VIEW_K_CROWD:50,NEAR_R:120,CELL:50,
    Mod:{clean:s=>s,name:s=>s},clean:(s,n)=>String(s).slice(0,n),
    modBlocked:()=>false,modMuted:()=>false,allow:()=>true,
    barSend:()=>{},rolePl:p=>p,roles:{moved:()=>[],gone:()=>[],onShift:()=>false},
    taxiSend:()=>{},taxiPl:p=>p,taxi:{moved:()=>[],gone:()=>[]},
    process:{hrtime:{bigint:()=>0n}},stats:{tickMs:0},wsSend(){},
    wearCatalog:{h:new Set(wear.h),s:new Set(wear.s),g:new Set(wear.g),b:new Set(wear.b),f:new Set(wear.f)}
  };
  vm.createContext(s);
  const source=read('server/node/server.js');
  vm.runInContext(source.slice(source.indexOf('const players=new Map()'),source.indexOf('// ---------- чат ----------')),s);
  return {s,add:(id,p)=>{const a=s.addPlayer(id,{readyState:1,close(){}});s.setPresence(a,p);return a;}};
}

const data=loadShop();
const rewards=spend.rewardIds({season:data.citySeason,quests:data.cityQuests,achievements:data.cityAchievements});
const shopItem=id=>data.cityShop.find(item=>item.id===id);

test('в продаже только вещи вне сезона и значков, цены ниже косметики и мотика',()=>{
  const priced=spend.STYLE.map(item=>item.id);
  assert.equal(data.cityShop.length,64);
  assert.equal(priced.length,4);
  for(const id of priced)assert.equal(rewards.has(id),false,id);
  for(const item of data.cityShop)if(!priced.includes(item.id))assert.equal(rewards.has(item.id),true,item.id);
  const prices=spend.STYLE.map(item=>item.price);
  assert.equal(Math.min(...prices),250);
  assert.equal(Math.max(...prices),450);
  assert.ok(Math.max(...prices)<spend.COSMETICS[0].price||Math.max(...prices)<=800);
  assert.ok(Math.max(...prices)<4800);
  const rows=spend.afford(10000,100,{});
  for(const item of spend.STYLE){
    const row=rows.find(r=>r.id===item.id);
    assert.equal(row.fit,true);
    assert.match(row.label,/игровых ₽/);
    assert.match(row.label,/Стиль/);
  }
  assert.equal(rows.some(row=>row.id==='hat-ushanka'),false);
});

test('покупка списывает игровые рубли и кладёт вещь в гардероб',()=>{
  const item=shopItem('cap-wool');
  const state={money:20000,inv:[],wear:{}};
  const bought=spend.stylePurchase(state,item,false);
  assert.equal(bought.ok,1);
  assert.equal(bought.money,20000-320);
  assert.deepEqual(bought.inv,['cap-wool']);
  assert.equal(bought.wear.hat,'cap-wool');
  assert.equal(bought.worn,true);
  assert.equal(state.money,20000);
  assert.deepEqual(state.inv,[]);
  const again=spend.stylePurchase(bought,item,false);
  assert.equal(again.err,'owned');
  assert.equal(again.money,bought.money);
});

test('нехватки не хватает на конкретную сумму, награда и неизвестный id не продаются',()=>{
  const poor=spend.stylePurchase({money:100,inv:[],wear:{}},shopItem('cap-wool'),false);
  assert.equal(poor.err,'funds');
  assert.equal(poor.short,220);
  assert.equal(poor.need,320);
  assert.equal(poor.have,100);
  assert.equal(poor.money,100);
  assert.deepEqual(poor.inv,[]);
  const reward=spend.stylePurchase({money:20000,inv:[],wear:{}},shopItem('hat-ushanka'),true);
  assert.equal(reward.err,'reward');
  assert.equal(reward.money,20000);
  const unknown=spend.stylePurchase({money:20000,inv:[],wear:{}},{id:'not-a-thing',kind:'hat',title:'Нет'},false);
  assert.equal(unknown.err,'no_item');
  assert.equal(unknown.money,20000);
  assert.equal(spend.stylePurchase({money:20000,inv:[],wear:{}},null,false).err,'no_item');
});

const plain=v=>JSON.parse(JSON.stringify(v));
test('примерка видна себе и не уходит соседям, купленное синхронизируется известным id',()=>{
  const g=client();
  assert.equal(g.styleTry('cap-flat'),'cap-flat');
  assert.equal(g.myLook().hat.k,'cap');
  assert.deepEqual(plain(g.wornIds()),{});
  assert.equal(g.styleTry('nope'),null);
  assert.equal(g.myLook().hat,undefined);
  g.styleTry('bag-cloth');
  assert.equal(g.myLook().bag.toLowerCase(),'#e7d7b5');
  assert.equal(g.wornIds().b,undefined);
  g.styleTryStop();
  assert.equal(g.myLook().bag,undefined);

  const bought=spend.stylePurchase({money:g.player.money,inv:g.invList(),wear:g.wearState()},shopItem('cap-wool'),false);
  g.player.money=bought.money;
  g.invAdd(shopItem('cap-wool'));
  assert.equal(g.wornIds().h,'cap-wool');
  assert.equal(g.lookFromIds(g.wornIds()).hat.k,'knit');
  assert.equal(g.lookFromIds({h:'not-a-thing'}).hat,undefined);
  g.styleTry('cap-flat');
  assert.equal(g.myLook().hat.k,'cap');
  assert.equal(g.wornIds().h,'cap-wool');

  const {s,add}=server();
  const peer=add('guest',{x:10,y:12,b:0,w:{h:'cap-wool',s:'no-such',g:'bag-cloth',b:'bag-cloth',f:'ghost-frame'}});
  assert.deepEqual(plain(s.visibleMeta(peer).w),{h:'cap-wool',b:'bag-cloth'});
  s.setPresence(peer,{w:{h:'cap-flat',g:'glasses-clear'}});
  assert.deepEqual(plain(s.visibleMeta(peer).w),{h:'cap-flat',g:'glasses-clear'});
  s.setPresence(peer,{w:{h:'hat-ushanka'}});
  assert.equal(s.visibleMeta(peer).w.h,'hat-ushanka');
});
