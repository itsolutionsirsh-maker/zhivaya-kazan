// Открытка остаётся в браузере. В кадре соседи из фильма и рисованный герой.
// Фотографии профиля и данные других игроков не используются.
(function(){
  'use strict';
  const byId=id=>document.getElementById(id);
  const dialog=byId('yardPhotoModal'),preview=byId('yardPhotoPreview');
  const save=byId('yardPhotoSave'),status=byId('yardPhotoStatus');
  let generation=0,url='';
  function avatar(g,look,longHair){
    const dark='#342520',skin=look.skin||'#f1c59c',hair=look.hair||dark;
    function oval(x,y,w,h,color){
      g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();
    }
    function box(x,y,w,h,r,color){
      g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
    }
    g.save();g.translate(432,763);
    oval(0,0,119,119,'#fff5df');oval(0,0,109,109,'#f4c578');g.clip();
    oval(0,-14,68,76,hair);
    if(longHair)box(-69,-20,138,108,24,hair);
    oval(0,110,103,54,look.clothes||'#33715e');
    box(-18,34,36,39,14,skin);
    if(look.scarf)box(-55,52,110,29,14,look.scarf);
    oval(53,-4,12,16,skin);oval(-53,-4,12,16,skin);
    box(-54,-62,108,118,48,skin);
    if(look.hat){
      box(-62,-88,124,54,24,look.hat.c);box(-68,-54,136,24,11,look.hat.c);
      box(-63,-40,126,6,3,'#0002');
    }else{
      g.save();g.translate(-20,-53);g.rotate(-.43);oval(0,0,51,22,hair);g.restore();
      g.save();g.translate(38,-48);g.rotate(.66);oval(0,0,28,15,hair);g.restore();
    }
    for(const x of [-23,23]){
      oval(x,-4,5,7,dark);oval(x-1,-6,1.8,1.8,'#fff');
      oval(x*1.35,12,10,5,'#dc683842');
    }
    if(look.glasses){
      for(const x of [-25,25])box(x-22,-18,44,28,11,look.glasses);
      box(-7,-12,14,5,2,look.glasses);
    }
    g.beginPath();g.moveTo(-14,21);g.quadraticCurveTo(0,35,14,21);
    g.strokeStyle=dark;g.lineWidth=5;g.lineCap='round';g.stroke();g.restore();
  }
  function card(frame){
    const c=document.createElement('canvas'),g=c.getContext('2d');
    c.width=864;c.height=1080;
    g.fillStyle='#fff5df';g.fillRect(0,0,c.width,c.height);
    g.drawImage(frame,0,0,720,696,24,24,816,789);
    avatar(g,myLook(),typeof storySis==='function'&&storySis());
    const name=String(player.name||'').trim().replace(/\s+/g,' ');
    const title=name?name+' и соседи':'Наши соседи';
    g.textAlign='center';g.fillStyle='#173c32';
    let size=55;
    do{g.font='bold '+size+'px Georgia, serif';size--;}while(g.measureText(title).width>752&&size>30);
    g.fillText(title,432,949,756);
    g.fillStyle='#795235';g.font='bold 26px Arial, sans-serif';
    g.fillText('У НЕКРАСОВА   ·   ЖИВАЯ КАЗАНЬ',432,1011);
    for(const x of [142,722]){
      g.save();g.translate(x,1001);g.rotate(Math.PI/4);g.fillStyle='#ba723a';g.fillRect(-6,-6,12,12);g.restore();
    }
    return new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.92));
  }
  function release(){
    generation++;
    preview.hidden=true;preview.removeAttribute('src');save.disabled=true;
    if(url)URL.revokeObjectURL(url);
    url='';
  }
  function close(){if(dialog.open){dialog.close();release();}}
  function valid(id){return id===generation&&dialog.open&&window.cityCourtyard.canCelebrate();}
  async function develop(){
    release();
    const id=generation;
    status.textContent='Готовим снимок…';save.textContent='Сохранить фото';
    try{
      const frame=new Image();
      frame.src='img/video/yard-15.jpg';
      await frame.decode();
      if(!valid(id))return;
      const blob=await card(frame);
      if(!valid(id))return;
      if(!blob)throw Error('JPEG');
      url=URL.createObjectURL(blob);
      preview.src=url;preview.hidden=false;
      status.textContent='Только для вас. На снимке игровой аватар и соседи из сцены.';
    }catch{
      if(!valid(id))return;
      status.textContent='Не удалось подготовить фото.';
      save.textContent='Попробовать ещё раз';
    }
    save.disabled=false;
  }
  function open(){
    if(dialog.open||!window.cityCourtyard.canCelebrate())return;
    dialog.showModal();develop();
  }
  byId('yardPhotoClose').onclick=close;
  dialog.addEventListener('close',()=>{if(!dialog.open&&url)release();});
  save.onclick=()=>{
    if(!window.cityCourtyard.canCelebrate()){close();return;}
    if(!url){develop();return;}
    const link=document.createElement('a');
    link.href=url;link.download='kazan-nekrasova.jpg';
    dialog.append(link);link.click();link.remove();
    status.textContent='Если загрузка не началась, удерживайте фото и выберите «Сохранить».';
  };
  window.cityYardPhoto={open,close};
})();
