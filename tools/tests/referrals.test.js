'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('crypto');
const fs=require('node:fs');
const path=require('node:path');
const WalletLib=require('../../server/node/wallet.js');
const Referrals=require('../../server/node/referrals.js');
const copy=require('../../site/js/referrals.js');

function world(){
  const acc={};
  const store={
    get:k=>acc[k]?Object.assign({},acc[k],{invites:(acc[k].invites||[]).slice(),refNotes:(acc[k].refNotes||[]).slice()}):null,
    put(a){acc[a.k]=Object.assign({invites:[],refNotes:[],refPaid:0,refFriend:0,playSec:0,playAt:0,refBy:null,refCode:''},a);},
    setRef(k,r){acc[k].refBy=r;},
    setInvites(k,l){acc[k].invites=(l||[]).slice();},
    setPlay(k,sec,at){acc[k].playSec=sec;acc[k].playAt=at;},
    setRefPaid(k){acc[k].refPaid=1;},
    setRefFriend(k){acc[k].refFriend=1;},
    setRefNotes(k,l){acc[k].refNotes=(l||[]).slice();},
    byRef(c){const a=Object.values(acc).find(x=>x.refCode===c);return a?a.k:null;},
    tgGet(id){const a=Object.values(acc).find(x=>String(x.tg)===String(id));return a?a.k:null;}
  };
  let t=1_000_000;
  const wallet=WalletLib.Wallet(WalletLib.jsonBackend(),{now:()=>t});
  return {store,wallet,acc,now:()=>t,set:n=>{t=n;},bal:k=>wallet.info(k).bal};
}
function person(w,k,name,extra){w.store.put(Object.assign({k,name},extra));w.wallet.commit(k,{});}
function play(w,k,steps){
  for(let i=0;i<steps;i++){w.set(w.now()+180);Referrals.tick(w.store,w.wallet,k,w.now);}
}

test('both players receive the same game-ruble bonus once the friend has played',()=>{
  const w=world();
  person(w,'mira','Мира',{refCode:'abc123def0'});
  person(w,'aliya','Алия');
  assert.equal(Referrals.attach(w.store,'aliya','r_abc123def0','Алия').ok,1);
  const before=w.bal('mira');
  play(w,'aliya',7);
  assert.equal(w.store.get('aliya').playSec<Referrals.PLAY_SEC,true);
  assert.equal(w.bal('mira'),before);
  assert.equal(w.bal('aliya'),before);
  play(w,'aliya',1);
  assert.equal(w.bal('mira'),before+Referrals.YOU);
  assert.equal(w.bal('aliya'),before+Referrals.FRIEND);
  assert.equal(Referrals.YOU,5000);
  assert.equal(Referrals.FRIEND,5000);
  const inviter=w.store.get('mira').refNotes, friend=w.store.get('aliya').refNotes;
  assert.equal(inviter.length,1);
  assert.equal(inviter[0].role,'inviter');
  assert.equal(inviter[0].name,'Алия');
  assert.equal(inviter[0].amt,5000);
  assert.equal(friend[0].role,'friend');
  assert.equal(friend[0].name,'Мира');
  assert.deepEqual(copy.pitch().you,5000);
  assert.match(copy.pitch().body,/Друг получает .+ игровых ₽\. Вы получаете .+ игровых ₽/);
  assert.match(copy.notice(friend[0]),/Приглашение от Мира/);
  assert.match(copy.notice(friend[0]),/игровых ₽/);
  assert.match(copy.notice(inviter[0]),/Алия провёл в городе 5 минут/);
});

test('a second pass, a repeated link and a saved flag do not pay again',()=>{
  const w=world();
  person(w,'mira','Мира',{refCode:'abc123def0'});
  person(w,'aliya','Алия');
  Referrals.attach(w.store,'aliya','r_abc123def0','Алия');
  const again=Referrals.attach(w.store,'aliya','r_abc123def0','Алия');
  assert.equal(again.reason,'repeat');
  assert.equal(w.store.get('mira').invites.length,1);
  play(w,'aliya',8);
  const mira=w.bal('mira'), aliya=w.bal('aliya');
  w.store.setRefNotes('mira',[]);w.store.setRefNotes('aliya',[]);
  play(w,'aliya',3);
  assert.equal(w.bal('mira'),mira);
  assert.equal(w.bal('aliya'),aliya);
  assert.equal(w.store.get('mira').refNotes.length,0);
  assert.equal(w.store.get('aliya').refNotes.length,0);
  assert.equal(w.store.get('aliya').refPaid,1);
  assert.equal(w.store.get('aliya').refFriend,1);
});

test('nobody can invite themselves, including by their own future code',()=>{
  const w=world();
  person(w,'mira','Мира',{refCode:'abc123def0'});
  const self=Referrals.attach(w.store,'mira','r_abc123def0','Мира');
  assert.equal(self.reason,'self');
  assert.equal(w.store.get('mira').refBy,null);
  assert.equal(w.store.get('mira').invites.length,0);
  const code=crypto.createHash('sha256').update('zkref:aliya').digest('hex').slice(0,10);
  person(w,'aliya','Алия');
  assert.equal(Referrals.attach(w.store,'aliya','r_'+code,'Алия').reason,'self');
  assert.equal(w.store.get('aliya').refBy,null);
  w.store.setRef('mira','mira');
  w.store.setPlay('mira',Referrals.PLAY_SEC,w.now());
  const paid=w.bal('mira');
  w.set(w.now()+180);
  const tick=Referrals.tick(w.store,w.wallet,'mira',w.now);
  assert.equal(tick.reason,'self');
  assert.equal(w.bal('mira'),paid);
});

test('a missing inviter wallet is retried later and still pays each side once',()=>{
  const w=world();
  w.store.put({k:'mira',name:'Мира',refCode:'abc123def0'});
  person(w,'aliya','Алия');
  Referrals.attach(w.store,'aliya','r_abc123def0','Алия');
  play(w,'aliya',8);
  assert.equal(w.bal('mira'),null);
  assert.equal(w.bal('aliya'),20000+Referrals.FRIEND);
  assert.equal(w.store.get('aliya').refPaid,0);
  assert.equal(w.store.get('aliya').refFriend,1);
  w.wallet.commit('mira',{});
  w.set(w.now()+180);
  Referrals.tick(w.store,w.wallet,'aliya',w.now);
  assert.equal(w.bal('mira'),20000+Referrals.YOU);
  assert.equal(w.bal('aliya'),20000+Referrals.FRIEND);
  assert.equal(w.store.get('aliya').refPaid,1);
  const mira=w.bal('mira'), aliya=w.bal('aliya');
  w.set(w.now()+180);
  Referrals.tick(w.store,w.wallet,'aliya',w.now);
  assert.equal(w.bal('mira'),mira);
  assert.equal(w.bal('aliya'),aliya);
});

test('an earlier inviter-only bonus is not paid twice, and the friend still receives theirs',()=>{
  const w=world();
  person(w,'mira','Мира',{refCode:'abc123def0'});
  person(w,'aliya','Алия',{refBy:'mira',refPaid:1,playSec:Referrals.PLAY_SEC,playAt:w.now()});
  const before=w.bal('mira');
  w.set(w.now()+180);
  Referrals.tick(w.store,w.wallet,'aliya',w.now);
  assert.equal(w.bal('mira'),before);
  assert.equal(w.bal('aliya'),before+Referrals.FRIEND);
  assert.equal(w.store.get('mira').refNotes.length,0);
  assert.equal(w.store.get('aliya').refNotes[0].role,'friend');
});

test('two friends each pay the inviter once and never pay a stranger twice',()=>{
  const w=world();
  person(w,'mira','Мира',{refCode:'abc123def0'});
  person(w,'aliya','Алия');
  person(w,'ildar','Ильдар');
  Referrals.attach(w.store,'aliya','r_abc123def0','Алия');
  Referrals.attach(w.store,'ildar','r_abc123def0','Ильдар');
  play(w,'aliya',8);play(w,'ildar',8);
  assert.equal(w.bal('mira'),20000+Referrals.YOU*2);
  assert.equal(w.bal('aliya'),20000+Referrals.FRIEND);
  assert.equal(w.bal('ildar'),20000+Referrals.FRIEND);
});

test('the game server settles referrals through the shared rules and remembers both flags',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../../server/node/server.js'),'utf8');
  assert.match(src,/require\('\.\/referrals\.js'\)/);
  assert.match(src,/Referrals\.attach\(store/);
  assert.match(src,/Referrals\.tick\(store,wallet/);
  assert.match(src,/refFriend INTEGER/);
  assert.doesNotMatch(src,/wallet\.grant\(inv\.k,5000/);
});
