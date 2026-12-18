// Взаимный бонус за приглашение. Деньги пишет только кошелёк, по постоянному номеру операции:
// повтор сохранения, потерянный ответ и второй заход по той же ссылке не начисляют ещё раз.
// refPaid — пригласивший уже получил своё. refFriend — приглашённый получил своё. Оба флага живут на аккаунте.
'use strict';
const crypto=require('crypto');
const rules=require('../../site/js/referrals.js');
const YOU=rules.YOU, FRIEND=rules.FRIEND, PLAY_SEC=rules.PLAY_SEC;
const sha=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const clean=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1F\x7F]/g,' ').trim().slice(0,n):'';
const paid=g=>!!(g&&(g.ok||g.dup));
const fresh=g=>!!(g&&g.ok&&!g.dup);

function notesOf(a){
  const n=a&&a.refNotes;
  if(Array.isArray(n))return n;
  if(typeof n==='string'&&n){try{const p=JSON.parse(n);return Array.isArray(p)?p:[];}catch(e){return [];}}
  return [];
}
function pushNote(store,k,item){
  const a=store.get(k);if(!a)return;
  store.setRefNotes(k,notesOf(a).concat([item]).filter(x=>x&&x.amt>0&&x.name).slice(-20));
}
function webCode(ref){const m=/^r_([a-f0-9]{10})$/.exec(typeof ref==='string'?ref:'');return m?m[1]:'';}
function ownCodes(k){return [sha('zkref:'+k).slice(0,10), sha('zkref2:'+k).slice(0,10)];}
function lookup(store,ref){
  if(typeof ref!=='string')return null;
  const tg=/^ref_(\d{3,15})$/.exec(ref);
  if(tg){const ik=store.tgGet(tg[1])||(store.get('tg:'+tg[1])?'tg:'+tg[1]:null);return ik?store.get(ik):null;}
  const code=webCode(ref);if(!code)return null;
  const ik=store.byRef(code);return ik?store.get(ik):null;
}
// Новый аккаунт запоминает, кто пригласил. Уже приглашённый, сам себя и чужой повтор — без новой записи.
function attach(store,newK,ref,name){
  const me=store.get(newK);
  if(!me)return {ok:0,reason:'missing'};
  if(me.refBy)return {ok:0,reason:'repeat'};
  const code=webCode(ref);
  if(code&&ownCodes(newK).includes(code)){const owner=store.byRef(code);if(!owner||owner===newK)return {ok:0,reason:'self'};}
  const inv=lookup(store,ref);
  if(!inv)return {ok:0,reason:'bad'};
  if(inv.k===newK)return {ok:0,reason:'self'};
  store.setRef(newK,inv.k);
  const who=clean(name,24)||'Игрок';
  store.setInvites(inv.k,(inv.invites||[]).concat([{name:who,t:Math.floor(Date.now()/1000)}]).slice(-20));
  return {ok:1,inviter:inv.k,name:inv.name||'Игрок',reason:'attached'};
}
// Пять минут в городе — и обоим. Номер операции один на аккаунт приглашённого, поэтому повтор безопасен даже без флага.
function tick(store,wallet,k,now){
  const a=store.get(k);
  if(!a)return {ok:0,reason:'missing'};
  const t=now();
  let sec=+a.playSec||0;const prev=+a.playAt||0;
  if(prev>0){const gap=t-prev;if(gap>=1&&gap<=180)sec+=Math.min(45,gap);}
  store.setPlay(k,sec,t);
  if(sec<PLAY_SEC)return {ok:0,reason:'time',sec};
  if(!a.refBy)return {ok:0,reason:'none',sec};
  if(a.refBy===k)return {ok:0,reason:'self',sec};
  const inv=store.get(a.refBy);
  if(!inv||inv.k===k)return {ok:0,reason:'self',sec};
  if(a.refPaid&&a.refFriend)return {ok:0,reason:'repeat',sec};
  const id=sha(a.k).slice(0,20);
  let inviter=null,friend=null;
  if(!a.refPaid){
    inviter=wallet.grant(inv.k,YOU,'ref'+id,'Друг '+clean(a.name,24),'ref');
    if(fresh(inviter))pushNote(store,inv.k,{name:clean(a.name,24)||'Игрок',amt:inviter.amt||YOU,role:'inviter'});
    if(paid(inviter))store.setRefPaid(k);
  }
  if(!a.refFriend){
    friend=wallet.grant(a.k,FRIEND,'refme'+id,'Приглашение от '+clean(inv.name,24),'ref');
    if(fresh(friend))pushNote(store,a.k,{name:clean(inv.name,24)||'Игрок',amt:friend.amt||FRIEND,role:'friend'});
    if(paid(friend))store.setRefFriend(k);
  }
  const done=paid(inviter)||!!a.refPaid;
  const doneFriend=paid(friend)||!!a.refFriend;
  return {ok:done&&doneFriend?1:0,reason:done&&doneFriend?'paid':'retry',sec,inviter,friend};
}

module.exports={YOU,FRIEND,PLAY_SEC,attach,tick,lookup,ownCodes,webCode};
