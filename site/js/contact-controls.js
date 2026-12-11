// Personal invitations. The server owns the timer and the block list.
(()=>{
  const tools=document.getElementById('contactTools');
  const card=document.getElementById('contactInvite');
  const requests=new Map();
  let view=null, listBox=null, acceptedPeer=null;
  const texts={
    sent:'Приглашение отправлено', pending:'Этот игрок уже получил ваше приглашение',
    expired:'Приглашение уже закончилось', far:'Чтобы познакомиться, подойдите ближе',
    unavailable:'Сейчас связаться с этим игроком нельзя', closed:'Приглашение закрыто',
    declined:'Вы отказали. Ещё один отказ в течение часа включит паузу.',
    paused:'Теперь этот игрок не сможет обращаться к вам в течение часа.',
    blocked:'Игрок заблокирован. Снять блокировку можно в разделе «Личные».',
    busy:'Не удалось сохранить изменение. Попробуйте ещё раз.',
    rate:'Слишком часто. Попробуйте немного позже.'
  };
  function button(label,fn){
    const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=label;
    b.addEventListener('click',fn);return b;
  }
  function send(data){
    if(Net.contacts && Net.mode==='ws' && wsSock?.readyState===1){
      wsSock.send(JSON.stringify({t:'contact',...data}));return true;
    }
    if(Net.contacts && Net.mode==='http' && httpContacts.length<8){
      httpContacts.push(data);return true;
    }
    setHint('Связь с городом прервалась. Попробуйте ещё раз.');return false;
  }
  function drawInvite(){
    const q=requests.values().next().value;
    if(card.dataset.request===(q?.id||''))return;
    card.dataset.request=q?.id||'';card.replaceChildren();card.hidden=!q;
    if(!q)return;
    const title=document.createElement('strong');
    title.textContent=modName(q.name)+(q.kind==='hello'?' хочет поздороваться':' предлагает познакомиться');
    const actions=document.createElement('div');actions.className='contact-actions';
    for(const [label,choice] of [['Ответить','accept'],['Отказать','decline'],['Заблокировать','block']]){
      actions.append(button(label,()=>{if(send({k:'answer',id:q.id,choice})){
        if(choice==='accept')acceptedPeer=q.peer;
        for(const b of actions.children)b.disabled=true;
      }}));
    }
    const head=document.createElement('div');head.className='contact-invite-head';
    head.append(playerPhotos.button(q.peer,modName(q.name)),title);
    card.append(head,actions);
  }
  function drawList(rows){
    if(!listBox?.isConnected)return;
    listBox.replaceChildren();
    if(!rows.length){listBox.textContent='Вы пока никого не заблокировали.';return;}
    for(const row of rows){
      const line=document.createElement('div'),name=document.createElement('span');
      name.textContent=modName(row.name);
      line.append(name,button('Разблокировать',()=>send({k:'unblock',id:row.id})));listBox.append(line);
    }
  }
  function show(tab,target){
    const next=Net.contacts && ['ws','http'].includes(Net.mode) && tab==='dm'?(target||'list'):null;
    if(view===next)return;
    view=next;listBox=null;tools.replaceChildren();tools.hidden=!next;
    if(!next)return;
    if(next==='list'){
      const d=document.createElement('details'),s=document.createElement('summary');
      s.textContent='Заблокированные игроки';listBox=document.createElement('div');listBox.className='contact-list';
      d.append(s,listBox);d.addEventListener('toggle',()=>{if(d.open&&listBox?.isConnected){listBox.textContent='Загрузка…';send({k:'list'});}});
      tools.append(d);return;
    }
    tools.append(button('Поздороваться',()=>send({k:'ask',kind:'hello',to:target})),
      button('Познакомиться',()=>send({k:'ask',kind:'meet',to:target})),
      button('Заблокировать',()=>send({k:'block',to:target})));
  }
  function receive(d){
    if(d.k==='reset'){reset();return;}
    if(d.k==='invite'){
      if(modIgnored(d.peer))return;
      requests.set(d.id,d);drawInvite();
      setTimeout(()=>{if(requests.delete(d.id))drawInvite();},d.ttl);return;
    }
    if(d.k==='remove'){requests.delete(d.id);drawInvite();return;}
    if(d.k==='list'){drawList(d.rows);return;}
    if(d.k==='accepted'){
      setHint('Теперь вы можете поговорить с игроком «'+modName(d.name)+'».');
      if(acceptedPeer===d.peer){acceptedPeer=null;openChatPanel('dm',d.peer);}
      return;
    }
    if(d.k==='status'){
      if(d.code==='busy'||d.code==='rate')for(const b of card.querySelectorAll('button'))b.disabled=false;
      if(d.code==='blocked'&&chatOpen()&&chatTab==='dm'){dmTarget=null;renderChat();}
      setHint(texts[d.code]||texts.unavailable);
    }
  }
  function reset(){
    requests.clear();acceptedPeer=null;drawInvite();view=null;listBox=null;tools.replaceChildren();tools.hidden=true;
    if(chatOpen())renderChat();
  }
  window.contactControls={receive,show,reset};
})();
