// Одна известность на двоих хранилищ: player.fame и PROG.fame.
// Старые сохранения не теряются: берём большее и записываем его в оба.
(function(root){
  'use strict';
  const RANKS=Object.freeze([
    Object.freeze({id:'new',min:0,title:'Новенький',tag:'новенький'}),
    Object.freeze({id:'yard',min:3,title:'Свой во дворе',tag:'во дворе'}),
    Object.freeze({id:'street',min:8,title:'С улицы',tag:'с улицы'}),
    Object.freeze({id:'bauman',min:15,title:'С Баумана',tag:'с Баумана'}),
    Object.freeze({id:'regular',min:30,title:'Завсегдатай',tag:'завсегдатай'}),
    Object.freeze({id:'talk',min:50,title:'На слуху',tag:'на слуху'}),
    Object.freeze({id:'square',min:80,title:'Человек площади',tag:'с площади'}),
    Object.freeze({id:'legend',min:120,title:'Легенда Казани',tag:'легенда'})
  ]);
  const byId=new Map(RANKS.map(r=>[r.id,r]));
  const IDS=Object.freeze(RANKS.map(r=>r.id));
  function clean(v){const n=+v;return Number.isFinite(n)&&n>0?Math.min(1000000,Math.floor(n)):0;}
  function merge(a,b){return Math.max(clean(a),clean(b));}
  function rankOf(n){let r=RANKS[0];const v=clean(n);for(const x of RANKS)if(v>=x.min)r=x;return r;}
  function live(){
    const p=typeof player!=='undefined'&&player?player.fame:0;
    const g=typeof PROG!=='undefined'&&PROG?PROG.fame:0;
    return merge(p,g);
  }
  function commit(v){
    v=clean(v);
    if(typeof player!=='undefined'&&player)player.fame=v;
    if(typeof PROG!=='undefined'&&PROG)PROG.fame=v;
    if(typeof progSave==='function')try{progSave();}catch(e){}
    return v;
  }
  function unify(){return commit(live());}
  function add(n,why){
    const d=Math.floor(+n||0);
    const v=commit(live()+d);
    if(d>0&&why!==false&&typeof addEvent==='function')addEvent('+'+d+' известности'+(why?' · '+why:''),'say');
    return v;
  }
  function keep(id){return byId.has(id)?id:'';}
  function tag(id){if(id==null)return rankOf(live()).tag;const r=byId.get(id);return r?r.tag:'';}
  function title(id){const r=id==null?rankOf(live()):byId.get(id);return r?r.title:'';}
  function key(){return rankOf(live()).id;}
  const api={RANKS,IDS,clean,merge,rankOf,live,commit,unify,add,keep,tag,title,key};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  root.cityFame=api;
  if(typeof loadState==='function'&&!loadState._fame){
    const prev=loadState;
    const wrapped=function(){const r=prev.apply(this,arguments);try{unify();}catch(e){}return r;};
    wrapped._fame=1;loadState=wrapped;
  }
  if(typeof renderJobs==='function'&&!renderJobs._fame){
    const prev=renderJobs;
    const wrapped=function(){
      prev.apply(this,arguments);
      const head=document.getElementById('jobsMine');if(!head)return;
      const c=document.createElement('div');c.className='rt-card';c.id='fameTop';
      const b=document.createElement('b');b.textContent='🌟 Известность города';
      const mine=document.createElement('span');mine.textContent='Вы: '+title();
      const ol=document.createElement('ol');ol.className='bar-top';
      c.append(b,mine,ol);head.append(c);
      fetch('api.php?a=ratings',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
        if(!ol.isConnected)return;
        const list=j&&j.ok&&Array.isArray(j.fame)?j.fame:[];
        if(!j){const li=document.createElement('li');li.textContent='Рейтинг появится, когда будет связь с городом';ol.append(li);return;}
        const rows=list.filter(x=>x&&keep(x.rank)&&x.rank!=='new');
        if(!rows.length){const li=document.createElement('li');li.textContent='Пока в городе тихо. Статус виден у имени, когда вы рядом с другими';ol.append(li);return;}
        for(const x of rows){const li=document.createElement('li');li.textContent=String(x.name||'Игрок').slice(0,24)+' — '+title(x.rank);ol.append(li);}
      }).catch(()=>{});
    };
    wrapped._fame=1;renderJobs=wrapped;
  }
})(typeof globalThis==='object'?globalThis:this);
