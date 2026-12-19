// Mid-game chain after the tutorial: home, faces, yard, name on Bauman.
(function(root){
  'use strict';
  const STEPS=[
    {id:'roof',title:'Своя крыша',reward:500,badge:'Новосёл'},
    {id:'faces',title:'Знают в лицо',reward:800,badge:'Свой'},
    {id:'yard',title:'Свой двор',reward:1200,badge:'Свой двор'},
    {id:'name',title:'Имя на Баумана',reward:2000,badge:'Казанский'}
  ];
  const PEOPLE=['amina','fidania','rinat','gulnara','lenar'];
  function prog(){return typeof PROG!=='undefined'?PROG:null;}
  function bag(){
    const P=prog();if(!P)return {done:{},paid:{}};
    if(!P.localGoal)P.localGoal={done:{},paid:{},started:false};
    P.localGoal.done=P.localGoal.done||{};
    P.localGoal.paid=P.localGoal.paid||{};
    return P.localGoal;
  }
  function tutorialDone(){
    if(root.cityOnboard&&cityOnboard.veteran())return true;
    const P=prog();return !!(P&&P.tut&&P.tut.end);
  }
  function hasHome(){return typeof player!=='undefined'&&!!(player.home||player.flat||player.homeAt);}
  function sleptHome(){return !!bag().slept;}
  function helped(){
    const folk=(prog()&&prog().folk)||[];
    const story=prog()&&prog().neighbourStory;
    const amina=prog()&&prog().firstNeighbor;
    let n=0;
    if(folk.includes('amina')||(amina&&['done','skipped'].includes(amina.stage)))n++;
    if(folk.includes('fidania')||(story&&story.stage==='done'))n++;
    for(const id of ['rinat','gulnara','lenar'])if(folk.includes(id))n++;
    return n;
  }
  function shifts(){return prog()&&prog().c&&prog().c.work||0;}
  function yardOpen(){return !!bag().yard;}
  function invited(){return (bag().invited||0)>=1||((prog()&&prog().folk)||[]).length>=3;}
  function seasonLvl(){try{return typeof seasonState==='function'?seasonState().lvl||0:0;}catch(e){return 0;}}
  function neighbourDone(){const s=prog()&&prog().neighbourStory;return !!(s&&s.stage==='done');}
  function yardStoryDone(){
    try{const snap=root.cityYardStory&&cityYardStory.snapshot&&cityYardStory.snapshot();const s=snap&&(snap.story||snap);return !!(s&&s.stage==='done');}catch(e){return false;}
  }
  function ready(id){
    if(id==='roof')return hasHome()&&sleptHome();
    if(id==='faces')return helped()>=5&&shifts()>=3;
    if(id==='yard')return yardOpen()&&invited();
    if(id==='name')return neighbourDone()&&yardStoryDone()&&seasonLvl()>=5;
    return false;
  }
  function grant(step){
    const G=bag();if(G.paid[step.id])return;
    G.paid[step.id]=1;G.done[step.id]=1;
    if(typeof player!=='undefined')player.money=(player.money||0)+step.reward;
    if(typeof PROG!=='undefined'){PROG.ach=PROG.ach||{};PROG.ach['goal-'+step.id]=Date.now();}
    if(step.id==='roof')G.homeBtn=1;
    if(step.id==='faces')G.known=1;
    if(step.id==='yard'&&typeof invList==='function'){const inv=invList();if(!inv.includes('scarf-wool'))inv.push('scarf-wool');}
    if(step.id==='name'){
      G.title='Казанский';
      try{const p=JSON.parse(localStorage.getItem('zk.profile')||'{}');p.status='Казанский';localStorage.setItem('zk.profile',JSON.stringify(p));}catch(e){}
    }
    if(typeof progSave==='function')progSave();
    if(typeof saveState==='function')saveState();
    const last=STEPS.every(s=>G.done[s.id]);
    const text=last?'Рахмат! Тебя здесь знают, ждут и зовут на чай. Казань теперь и твой город.'
      :('Готово: '+step.title+' · +'+step.reward+' ₽ · значок «'+step.badge+'»');
    if(typeof addEvent==='function')addEvent(text,'say');
  }
  function tick(){
    if(!tutorialDone())return;
    const G=bag();
    if(!G.started){
      G.started=true;
      if(typeof addEvent==='function')addEvent('Ты уже не турист. Теперь пора стать в Казани своим: найти крышу, завести знакомых, обжить двор.','say');
      if(typeof progSave==='function')progSave();
    }
    for(const step of STEPS)if(!G.done[step.id]&&ready(step.id))grant(step);
  }
  function progress(){
    const G=bag();
    const n=STEPS.filter(s=>G.done[s.id]).length;
    return {n,total:STEPS.length,steps:STEPS.map(s=>({...s,done:!!G.done[s.id],ready:ready(s.id)}))};
  }
  function paint(box){
    if(!box||!tutorialDone())return;
    tick();
    const p=progress();
    const card=document.createElement('div');card.className='rt-card local-goal';
    const h=document.createElement('b');h.textContent='Свой человек в Казани · '+p.n+'/'+p.total;
    const bar=document.createElement('div');bar.className='season-bar';const fill=document.createElement('i');fill.style.width=Math.round(p.n/p.total*100)+'%';bar.append(fill);
    card.append(h,bar);
    for(const s of p.steps){
      const line=document.createElement('span');
      line.textContent=(s.done?'✅ ':s.ready?'• ':'· ')+s.title;
      card.append(line);
    }
    box.append(card);
  }
  function paintToday(panel){if(panel)paint(panel);}
  function paintQuests(box){paint(box);}
  const api={tick,progress,paintToday,paintQuests,ready,STEPS};
  root.cityLocalGoal=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(typeof document==='undefined'||!document.body)return;
  function wrapSleep(){
    if(typeof sleep!=='function'||sleep._goal)return;
    const orig=sleep;
    sleep=function(h){
      const ok=orig(h);
      const atHome=typeof interior!=='undefined'&&interior&&interior.kind==='home';
      if(ok&&typeof player!=='undefined'&&(player.home||player.flat)&&atHome){
        bag().slept=1;if(typeof progSave==='function')progSave();
      }
      return ok;
    };
    sleep._goal=1;
  }
  function wrapYard(){
    const b=document.getElementById('courtyardBtn');
    if(b&&!b._goal){b._goal=1;b.addEventListener('click',()=>{bag().yard=1;if(typeof progSave==='function')progSave();});}
    const inv=document.getElementById('inviteBtn');
    if(inv&&!inv._goal){inv._goal=1;inv.addEventListener('click',()=>{bag().invited=(bag().invited||0)+1;if(typeof progSave==='function')progSave();});}
  }
  function boot(){wrapSleep();wrapYard();setInterval(()=>{wrapSleep();wrapYard();tick();},2000);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})(typeof window!=='undefined'?window:globalThis);
