// Progressive story unlock for new players. Returning saves keep every branch open.
(function(root){
  'use strict';
  const PHRASE={
    0:'Казань уже проснулась. Пройдись по Баумана — улица сама подскажет.',
    1:'Ветер растрепал чьи-то фотографии. Похоже, соседке нужна помощь.',
    2:'Город заметил, что ты не из стеснительных. Наверху появились задания дня.',
    3:'Фидания-апа ищет того, кто не забудет обещание. Заглянешь к ней на чай?',
    4:'Зима на Баумана началась: шапки, шарфы и подарки за каждый уровень.',
    5:'Во дворах вечерами собираются свои. Тимур из Вахитовского зовёт поговорить.'
  };
  function prog(){return typeof PROG!=='undefined'?PROG:null;}
  function tut(){const P=prog();return P&&P.tut||{i:0,end:false};}
  function tutIndex(id){
    const L=typeof tutList==='function'?tutList():(root.cityTutorial||[]);
    return L.findIndex(t=>t&&t.id===id);
  }
  function tutReached(id){
    const T=tut();if(T.end)return true;
    const i=tutIndex(id);return i>=0&&T.i>i;
  }
  function aminaClosed(){
    const s=prog()&&prog().firstNeighbor;
    return !!(s&&['done','skipped','old'].includes(s.stage));
  }
  function neighbourDone(){
    const s=prog()&&prog().neighbourStory;
    return !!(s&&s.stage==='done');
  }
  function seasonLvl(){
    try{return typeof seasonState==='function'?seasonState().lvl||0:0;}catch(e){return 0;}
  }
  function shifts(){const P=prog();return P&&P.c&&P.c.work||0;}
  function detectVeteran(P){
    if(!P)return true;
    if(P.tut&&P.tut.end)return true;
    if((P.days&&P.days.total||0)>2)return true;
    if(P.neighbourStory&&P.neighbourStory.stage&&P.neighbourStory.stage!=='new')return true;
    if(P.season&&(P.season.xp||P.season.lvl))return true;
    if((P.c&&P.c.work)||0)return true;
    if(P.firstNeighbor&&['done','old','skipped'].includes(P.firstNeighbor.stage))return true;
    try{
      const st=JSON.parse(localStorage.getItem('zk.state')||'null');
      if(st&&(st.home||st.flat||(st.minutes||0)>12*60))return true;
    }catch(e){}
    return false;
  }
  function veteran(){
    const P=prog();if(!P)return true;
    if(P.onboard&&typeof P.onboard.veteran==='boolean')return P.onboard.veteran;
    return detectVeteran(P);
  }
  function state(){
    const P=prog();if(!P)return {veteran:true,later:{},said:{}};
    if(!P.onboard)P.onboard={later:{},said:{},veteran:detectVeteran(P)};
    P.onboard.later=P.onboard.later||{};
    P.onboard.said=P.onboard.said||{};
    return P.onboard;
  }
  function postponed(id){return !!state().later[id];}
  function branchReady(id){
    if(id==='amina')return tutReached('tut-talk');
    if(id==='quests')return aminaClosed()||tutReached('tut-atm');
    if(id==='neighbour')return !!tut().end;
    if(id==='season'){
      if(neighbourDone())return true;
      const endDay=state().tutEndDay;
      return !!(tut().end&&endDay&&typeof clock!=='undefined'&&clock.day>=endDay+2);
    }
    if(id==='yards')return true;
    return true;
  }
  function branchClosed(id){
    if(id==='amina')return aminaClosed();
    if(id==='quests')return !!tut().end;
    if(id==='neighbour')return neighbourDone();
    if(id==='season')return seasonLvl()>=2||shifts()>=3;
    if(id==='yards')return true;
    return true;
  }
  function branchOpen(id){
    if(id==='yards')return true;
    if(state().veteran)return true;
    if(!branchReady(id))return false;
    const order=['amina','quests','neighbour','season','yards'];
    const idx=order.indexOf(id);
    for(let i=0;i<idx;i++){
      const prev=order[i];
      if(!branchReady(prev))return false;
      if(!branchClosed(prev)&&!postponed(prev))return false;
    }
    return true;
  }
  function currentStep(){
    if(state().veteran)return 5;
    if(!tutReached('tut-talk'))return 0;
    if(!branchReady('quests'))return 1;
    if(!tut().end)return 2;
    if(!branchReady('season'))return 3;
    if(!branchReady('yards'))return 4;
    return 5;
  }
  function sayOnce(step){
    const S=state();if(S.veteran||S.said[step])return;
    S.said[step]=1;
    if(typeof progSave==='function')progSave();
    const text=PHRASE[step];
    if(text&&typeof addEvent==='function')addEvent(text,'say');
    if(text&&typeof setHint==='function')setHint(text);
  }
  function hide(id,on){const el=document.getElementById(id);if(el)el.hidden=!on;}
  function apply(){
    const S=state();
    if(tut().end&&!S.tutEndDay&&typeof clock!=='undefined'){S.tutEndDay=clock.day;if(typeof progSave==='function')progSave();}
    const amina=branchOpen('amina'), quests=branchOpen('quests'), neigh=branchOpen('neighbour');
    const season=branchOpen('season'), yards=branchOpen('yards');
    hide('firstNeighborBtn',amina);
    hide('errandBtn',quests||S.veteran);
    hide('neighbourStoryBtn',neigh);
    hide('territoryBtn',yards);
    hide('yardStoryBtn',yards);
    hide('courtLifeBtn',yards);
    const today=document.getElementById('zkToday');
    if(today)today.classList.toggle('has-letter',!S.veteran&&(
      (branchReady('amina')&&!amina)||(branchReady('quests')&&!quests)||
      (branchReady('neighbour')&&!neigh)||(branchReady('season')&&!season)||
      (branchReady('yards')&&!yards)
    ));
    sayOnce(currentStep());
  }
  function postpone(id){
    state().later[id]=1;
    if(typeof progSave==='function')progSave();
    apply();
  }
  function paintToday(panel){
    if(!panel)return;
    const S=state();
    const box=document.createElement('div');
    box.className='onboard-today';
    box.style.cssText='margin:8px 0 10px;padding:8px 0;border-top:1px solid rgba(0,0,0,.08)';
    if(S.veteran)return;
    const step=currentStep();
    const p=document.createElement('p');p.textContent=PHRASE[step]||PHRASE[0];box.append(p);
    const later=[
      ['amina','Амина',branchReady('amina')&&!branchOpen('amina')],
      ['quests','Задания дня',branchReady('quests')&&!branchOpen('quests')],
      ['neighbour','История соседки',branchReady('neighbour')&&!branchOpen('neighbour')],
      ['season','Зима на Баумана',branchReady('season')&&!branchOpen('season')],
      ['yards','Районы и дворы',branchReady('yards')&&!branchOpen('yards')]
    ];
    for(const [id,title,waiting] of later){
      if(!waiting)continue;
      const row=document.createElement('div');
      row.textContent=title+' подождёт, пока закончится текущая история.';
      const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Продолжить позже';
      b.addEventListener('click',()=>postpone(id === 'amina'?'amina':
        id==='quests'?'amina':id==='neighbour'?'quests':id==='season'?'neighbour':'season'));
      row.append(b);box.append(row);
    }
    panel.append(box);
  }
  const api={
    veteran:()=>state().veteran,
    aminaOpen:()=>branchOpen('amina'),
    questsOpen:()=>branchOpen('quests')||state().veteran,
    neighbourOpen:()=>branchOpen('neighbour'),
    seasonOpen:()=>branchOpen('season')||state().veteran,
    yardsOpen:()=>branchOpen('yards'),
    postpone,paintToday,apply,step:currentStep,phrase:n=>PHRASE[n]
  };
  root.cityOnboard=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(typeof document==='undefined'||!document.body)return;
  function boot(){apply();setInterval(apply,1500);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
  else boot();
})(typeof window!=='undefined'?window:globalThis);
