// Portraits use the presence thumbnail until a player opens the larger photo.
function validPeerPhoto(value,max){
  return typeof value==='string'&&value.length<=max&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:null;
}

const playerPhotos=(()=>{
  const dialog=document.getElementById('peerPhotoDialog');
  const portrait=document.getElementById('peerPhotoPortrait');
  let view=null,pending=false;

  function source(key){
    if(key==='me')return {photo:validPeerPhoto(player.avatar,8000),color:player.clothes};
    const peer=modIgnored(key)?null:peerRender.get(key);
    return {photo:peer?.imgSrc||null,color:peer?.c||null,peer};
  }
  function paint(icon,photo,color){
    if(color)icon.style.setProperty('--peer-color',color);
    else icon.style.removeProperty('--peer-color');
    const img=icon.firstChild;
    if(img.getAttribute('src')===photo)return;
    img.hidden=!photo;
    if(photo)img.src=photo;
    else img.removeAttribute('src');
  }
  function avatar(key){
    const icon=document.createElement('span');
    icon.className='peer-photo';icon.dataset.peer=key;icon.setAttribute('aria-hidden','true');
    const img=document.createElement('img');img.alt='';img.hidden=true;
    img.addEventListener('error',()=>{img.hidden=true;});
    icon.append(img);
    const {photo,color}=source(key);paint(icon,photo,color);
    return icon;
  }
  function button(key,name){
    const b=document.createElement('button');
    b.type='button';b.className='peer-photo-button';b.dataset.peer=key;
    b.setAttribute('aria-label','Фото игрока '+name);
    b.append(avatar(key));b.addEventListener('click',()=>open(key,name));
    return b;
  }
  function stop(){
    view?.controller?.abort();
    view=null;portrait.replaceChildren();
  }
  function load(current,state){
    current.controller?.abort();
    paint(current.icon,state.photo,state.color);
    current.peer=state.peer;current.photo=state.photo;current.rev=state.peer?.photoRev;
    if(!Net.peerPhotos||!['ws','http'].includes(Net.mode)||(state.peer&&!state.photo))return;
    const controller=new AbortController();current.controller=controller;
    fetch('api.php?a=peer_photo',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id:myCid,to:current.key}),signal:controller.signal,cache:'no-store'})
      .then(r=>r.ok?r.json():null).then(result=>{
        const latest=source(current.key);
        if(view!==current||controller.signal.aborted||modIgnored(current.key)||
            current.peer!==latest.peer||current.rev!==latest.peer?.photoRev||current.photo!==latest.photo)return;
        const photo=validPeerPhoto(result?.photo,8000);
        if(photo)paint(current.icon,photo,latest.color);
      }).catch(()=>{});
  }
  function open(key,name){
    if(modIgnored(key))return;
    if(dialog.open)dialog.close();
    stop();
    document.getElementById('peerPhotoName').textContent=name;
    const icon=avatar(key);
    portrait.append(icon);
    view={key,icon};
    if(document.activeElement?.tagName==='INPUT')document.activeElement.blur();
    dialog.showModal();
    load(view,source(key));
  }
  function refresh(){
    if(pending)return;
    pending=true;
    requestAnimationFrame(()=>{
      pending=false;
      for(const icon of document.querySelectorAll('.peer-photo[data-peer]')){
        if(icon===view?.icon)continue;
        const {photo,color}=source(icon.dataset.peer);paint(icon,photo,color);
      }
      if(!view||!dialog.open)return;
      const state=source(view.key);
      if(modIgnored(view.key)||(view.peer&&!state.peer)){dialog.close();return;}
      if(view.peer!==state.peer||view.photo!==state.photo||view.rev!==state.peer?.photoRev)load(view,state);
    });
  }
  document.getElementById('peerPhotoClose').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(!dialog.open)stop();});
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('click',e=>{if(e.target===dialog){
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  }});
  return {avatar,button,refresh};
})();
