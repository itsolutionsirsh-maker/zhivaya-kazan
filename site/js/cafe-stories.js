// Истории разыгрываются в зале. За общим столом решения подтверждает сервер.
(function(){
  'use strict';
  const stories=window.CafeStoryData, rules=window.CafeStoryRules;
  const modal=document.getElementById('cafeStoryModal');
  const title=document.getElementById('cafeStoryTitle'), body=document.getElementById('cafeStoryBody');
  let soloId=null, previousBusy=false, expandedTable=null, openNotebook=null, transientBook=null;

  function venueStory(name){
    const normalize=s=>String(s||'').trim().normalize('NFC').toLowerCase();
    return Object.keys(stories).find(id=>normalize(stories[id].venue)===normalize(name));
  }
  function inVenue(id){
    return scene==='interior'&&interior?.kind==='cafe'&&venueStory(interior.name)===id;
  }
  function journal(){
    const owner=acct?'account:'+acct.name.toLowerCase():'guest';
    if(!window.zkNoSave)transientBook=null;
    const book=transientBook||PROG.cafeStories;
    if(book&&(book.owner===owner||(acct&&book.owner==='guest')))return {...book,owner};
    return {owner,solo:{},shared:{}};
  }
  function record(section,id,entry){
    const book=journal();
    book[section]={...book[section],[id]:entry};
    if(window.zkNoSave){transientBook=book;return;}
    PROG.cafeStories=book;
    progSave();
    if(acct&&Net.syncReady)acctSave();
  }
  function element(tag,text,cls){
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  function button(label,run,key,primary=false){
    const b=element('button',label,primary?'btn primary':'btn');
    b.type='button';b.dataset.cafeAction=key;b.onclick=run;
    return b;
  }
  function note(parent,text){
    parent.append(element('p',text,'cafe-story-note'));
  }
  function storyImage(file,cls,width,height){
    const img=element('img',null,cls);
    img.alt='';img.width=width;img.height=height;
    img.loading='lazy';img.decoding='async';img.onerror=()=>img.remove();
    img.src='img/'+file+'.webp';
    return img;
  }
  function coverImage(id,small=false){
    return storyImage('cafe-story-'+id,small?'cafe-story-thumb':'cafe-story-cover',768,256);
  }
  function notebook(parent,story,state,role,key){
    const details=element('details',null,'cafe-story-notebook');
    const summary=element('summary','Записи · '+state.clues.length+' из '+story.clues.length);
    summary.dataset.cafeAction='notebook';
    details.append(summary);details.open=openNotebook===key;
    details.ontoggle=()=>{
      if(!details.isConnected)return;
      if(details.open)openNotebook=key;else if(openNotebook===key)openNotebook=null;
    };
    for(const id of state.clues){
      const clue=story.clues.find(c=>c.id===id);
      if(!clue)continue;
      const heard=role===null||role===clue.role;
      details.append(element('strong',heard?clue.label:story.roles[clue.role]));
      note(details,heard?clue.text:'Эту реплику услышал напарник. Обсудите её за столом.');
    }
    parent.append(details);
  }
  function showEnding(parent,ending,day){
    parent.append(element('p',ending.text,'cafe-story-passage'));
    if(day&&mskDate()>day){
      parent.append(element('h3','При следующей встрече'),element('p',ending.epilogue,'cafe-story-passage'));
    }else{
      note(parent,'Загляните сюда завтра, в следующий день по Москве, чтобы узнать продолжение.');
    }
  }
  function playScene(parent,state,role,act,key,day){
    const story=stories[state.id];
    if(state.ending){
      const ending=story.endings.find(e=>e.id===state.ending);
      if(ending)showEnding(parent,ending,day);
      return;
    }
    if(state.id==='phone'&&!state.clues.length&&inVenue('phone')){
      const intro=window.cityStoryTrailer?.('04');
      if(intro){intro.dataset.cafeAction='intro';parent.append(intro);}
    }
    const latest=story.clues.find(c=>c.id===state.clues.at(-1));
    let passage;
    if(latest&&(role===null||latest.role===role)){
      passage=element('div',null,'cafe-story-reply');
      passage.append(storyImage('cafe-cast-'+state.id+'-'+latest.role,'cafe-story-cast',540,300),
        element('p',latest.text,'cafe-story-passage'));
    }else{
      passage=element('p',latest?'Напарник записал улику. Спросите за столом, что удалось узнать.':story.hook,'cafe-story-passage');
    }
    passage.dataset.cafeAction='passage';passage.tabIndex=-1;
    parent.append(passage);
    if(latest)notebook(parent,story,state,role,key);
    for(const [side,label] of story.roles.entries()){
      if(role!==null&&role!==side)continue;
      const clues=story.clues.filter(c=>c.role===side&&!state.clues.includes(c.id));
      if(!clues.length)continue;
      const group=element('div',null,'cafe-story-options');
      group.append(element('h3',label));
      for(const clue of clues)group.append(button(clue.label,()=>act('clue',clue.id),'clue-'+clue.id));
      parent.append(group);
    }
    const endings=story.endings.filter(e=>rules.step(state,'end',e.id,role)!==state);
    if(endings.length){
      const group=element('div',null,'cafe-story-options cafe-story-endings');
      group.append(element('h3','Чем закончится эта встреча?'));
      for(const end of endings)group.append(button(end.label,()=>act('end',end.id),'end-'+end.id));
      parent.append(group);
    }
  }

  function renderSolo(){
    const id=soloId,story=stories[id],book=journal();
    const entry=book.solo?.[id],state=entry?.state||rules.start(id);
    body.replaceChildren();body.className='cafe-story-scene';title.textContent=story.title;
    if(!state.ending&&!state.clues.length)body.append(coverImage(id));
    if(window.zkNoSave)note(body,'Сохранение на этом устройстве приостановлено. Этот разговор останется только до конца сессии.');
    const shared=book.shared?.[id];
    if(shared&&mskDate()>shared.day&&(shared.state?.ending!==state.ending||mskDate()<=entry?.day)){
      const end=story.endings.find(e=>e.id===shared.state?.ending);
      if(end){
        const memory=element('details',null,'cafe-story-notebook');
        memory.append(element('summary','После вечера за общим столом'),element('p',end.epilogue,'cafe-story-passage'));
        body.append(memory);
      }
    }
    playScene(body,state,null,(action,value)=>{
      if(!inVenue(id)||soloId!==id||modal.hidden)return;
      const next=rules.step(state,action,value,null);
      if(next===state)return;
      record('solo',id,{state:next,day:next.ending?mskDate():null});
      renderSolo();
      const target=body.querySelector('[data-cafe-action="passage"]')||body.querySelector('.cafe-story-passage');
      if(target){target.tabIndex=-1;target.focus();}
    },'solo-'+id,entry?.day);
    if(!state.ending&&!state.clues.length&&window.socialEvenings?.available()){
      body.append(button('Сыграть за общим столом',()=>{
        document.getElementById('cafeStoryClose').click();
        window.socialEvenings.open();
      },'play-together'));
    }
    if(state.ending){
      body.append(button('Сыграть заново',()=>{
        const row=element('div',null,'cafe-story-options');
        row.append(element('p','Начать историю с первой встречи? Текущий личный финал будет заменён.'),
          button('Начать сначала',()=>{record('solo',id,{state:rules.start(id),day:null});renderSolo();title.focus();},'restart',true),
          button('Оставить финал',()=>{renderSolo();body.querySelector('[data-cafe-action="replay"]').focus();},'cancel'));
        body.lastChild.replaceWith(row);row.querySelector('button').focus();
      },'replay'));
    }
  }
  function openSolo(id){
    if(!Object.hasOwn(stories,id)||!inVenue(id))return false;
    if(modal.hidden)previousBusy=player.busy;
    soloId=id;renderSolo();player.busy=true;modal.hidden=false;
    return true;
  }
  document.getElementById('cafeStoryClose').onclick=()=>{
    if(modal.hidden)return;
    modal.hidden=true;soloId=null;player.busy=previousBusy;
  };

  function rememberTable(table){
    const state=table?.story;
    if(!state?.ending||!Object.hasOwn(stories,state.id))return;
    const before=journal().shared?.[state.id];
    if(before?.table===table.id&&before.state.ending===state.ending)return;
    record('shared',state.id,{state:{...state,clues:[...state.clues]},day:mskDate(),table:table.id});
  }
  function renderTable(parent,table,send){
    if(!Object.hasOwn(table,'story'))return;
    const id=venueStory(table.name);
    if(!id||table.kind!=='cafe')return;
    const story=stories[id],state=table.story;
    const card=element('details',null,'cafe-story-table');
    const summary=element('summary',story.title);summary.dataset.cafeAction='table';
    card.append(summary);card.open=expandedTable===table.id;
    card.ontoggle=()=>{
      if(!card.isConnected)return;
      if(card.open)expandedTable=table.id;else if(expandedTable===table.id)expandedTable=null;
    };
    const section=element('div',null,'cafe-story-scene');card.append(section);parent.append(card);
    function act(action,value){
      expandedTable=table.id;
      if(!send('story',{id,action,value}))note(section,'Связь со столом прервалась. Попробуйте ещё раз.');
    }
    if(!state){
      note(section,story.teaser);
      section.append(button('Начать за общим столом',()=>act('start'),'start',true));
      return;
    }
    if(state.id!==id)return;
    const role=table.storyRole??null;
    if(role!==null&&!state.ending)note(section,'Ваша сторона: '+story.roles[role]+'. Пересказывайте друг другу услышанное в чате стола.');
    playScene(section,state,role,act,table.id,journal().shared?.[id]?.day);
  }
  window.cityCafeStories={openSolo,venueStory,renderTable,rememberTable,coverImage};
})();
