// Открытка из снимка телефона: кадр улицы и подпись рисуются на canvas в браузере.
// Данные подписи считаются отдельно — их можно проверить без картинки.
(function(root){
  'use strict';
  const BRAND='Живая Казань';
  const HOST='kazan.lifegorod.com';
  function clip(s,n){return String(s==null?'':s).replace(/[\u0000-\u001F\u007F]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);}
  function codeOf(ref){
    const s=String(ref||'').trim().toLowerCase();
    const tagged=/(?:^|[?&#/=\s])r_([a-f0-9]{10})(?![a-f0-9])/.exec(s);
    if(tagged)return tagged[1];
    const bare=/^([a-f0-9]{10})$/.exec(s);
    return bare?bare[1]:'';
  }
  function card(input){
    input=input||{};
    const place=clip(input.place||input.title||'',72)||'Казань';
    const name=clip(input.name||'',24);
    const status=clip(input.status||'',40);
    const who=[name,status].filter(Boolean).join(' · ');
    const code=codeOf(input.ref);
    const link=code?HOST+'/?ref=r_'+code:HOST;
    const href='https://'+link;
    const shareText=BRAND+' — '+place+(who?'. '+who:'')+'. '+href;
    return {brand:BRAND,place,who,name,status,link,href,shareText,fileName:'zhivaya-kazan.jpg',code};
  }
  // Файл уходит в системное «Поделиться», только если браузер это подтвердил. Иначе — сохранить картинку.
  function shareMode(nav){
    nav=nav||{};
    const file=nav.file||{type:'image/jpeg',name:'zhivaya-kazan.jpg'};
    if(typeof nav.share!=='function'||typeof nav.canShare!=='function')return 'download';
    try{return nav.canShare({files:[file]})?'file':'download';}catch(e){return 'download';}
  }
  function fallbackText(copied){
    return copied
      ?'Поделиться файлом на этом устройстве нельзя, поэтому открытка сохранена, а ссылка на игру скопирована.'
      :'Поделиться файлом на этом устройстве нельзя, поэтому открытка сохранена. Ссылку не удалось скопировать — она написана под открыткой.';
  }
  const api={BRAND,HOST,clip,codeOf,card,shareMode,fallbackText};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.cityPostcard=api;
  if(typeof document==='undefined')return;

  const W=960,H=1200,PHOTO={x:52,y:52,w:856,h:700};
  function round(g,x,y,w,h,r){
    g.beginPath();
    g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);
    g.closePath();
  }
  function fit(g,text,max){
    if(g.measureText(text).width<=max)return text;
    let s=text;
    while(s.length>1&&g.measureText(s+'…').width>max)s=s.slice(0,-1);
    return s+'…';
  }
  function paintCover(g,source,box){
    const sw=source.naturalWidth||source.videoWidth||source.width, sh=source.naturalHeight||source.videoHeight||source.height;
    if(!sw||!sh)return false;
    const scale=Math.max(box.w/sw,box.h/sh), dw=sw*scale, dh=sh*scale;
    g.drawImage(source, box.x+(box.w-dw)/2, box.y+(box.h-dh)/2, dw, dh);
    return true;
  }
  function render(meta,source){
    const c=document.createElement('canvas');c.width=W;c.height=H;
    const g=c.getContext('2d');
    g.fillStyle='#f4ead8';g.fillRect(0,0,W,H);
    g.strokeStyle='#1c241f';g.lineWidth=6;g.strokeRect(18,18,W-36,H-36);
    g.strokeStyle='#c4a574';g.lineWidth=2;g.strokeRect(30,30,W-60,H-60);
    g.save();round(g,PHOTO.x,PHOTO.y,PHOTO.w,PHOTO.h,16);g.clip();
    g.fillStyle='#d9c7a6';g.fillRect(PHOTO.x,PHOTO.y,PHOTO.w,PHOTO.h);
    if(source)paintCover(g,source,PHOTO);
    g.restore();
    g.save();g.translate(PHOTO.x+PHOTO.w-78,PHOTO.y+78);g.rotate(-0.18);
    g.strokeStyle='rgba(140,58,50,.88)';g.lineWidth=3;g.beginPath();g.arc(0,0,46,0,Math.PI*2);g.stroke();
    g.beginPath();g.arc(0,0,36,0,Math.PI*2);g.stroke();
    g.fillStyle='rgba(140,58,50,.92)';g.font='700 15px "IBM Plex Sans", sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillText('КАЗАНЬ',0,0);g.restore();
    const left=64, max=W-128;
    g.textAlign='left';g.textBaseline='alphabetic';g.fillStyle='#8C3A32';
    g.font='600 18px "IBM Plex Sans", sans-serif';g.fillText('ОТКРЫТКА  /  ТАТАРСТАН',left,820);
    // Используем уже загруженную местную графику. Отсутствие файла не блокирует отправку.
    const rt=document.getElementById('rtFlag'),city=document.getElementById('kazanFlag');
    if(rt?.naturalWidth&&city?.naturalWidth){
      g.drawImage(rt,W-left-150,788,80,40);
      g.drawImage(city,W-left-60,788,60,40);
    }
    g.fillStyle='#1c241f';g.font='700 58px Unbounded, "IBM Plex Sans", serif';
    g.fillText(fit(g,meta.brand,max),left,892);
    g.fillStyle='#3d5c4a';g.font='500 32px "IBM Plex Sans", sans-serif';
    g.fillText(fit(g,meta.place,max),left,948);
    if(meta.who){g.fillStyle='#1c241f';g.font='500 28px "IBM Plex Sans", sans-serif';g.fillText(fit(g,meta.who,max),left,996);}
    g.strokeStyle='#c4a574';g.lineWidth=2;g.beginPath();g.moveTo(left,meta.who?1032:996);g.lineTo(W-left,meta.who?1032:996);g.stroke();
    g.fillStyle='#8C3A32';g.font='600 26px "JetBrains Mono", "IBM Plex Sans", sans-serif';
    g.fillText(fit(g,meta.link,max),left,meta.who?1088:1052);
    return c;
  }
  function loadImage(src){
    return new Promise(resolve=>{
      if(!src||typeof src!=='string')return resolve(null);
      const im=new Image();
      im.onload=()=>resolve(im.width?im:null);
      im.onerror=()=>resolve(null);
      im.src=src;
    });
  }
  function captureFrame(){
    const map=document.getElementById('map');
    if(!map||!map.width||!map.height)return '';
    const c=document.createElement('canvas');c.width=640;c.height=360;
    const g=c.getContext('2d');
    const scale=Math.max(640/map.width,360/map.height), dw=map.width*scale, dh=map.height*scale;
    try{g.drawImage(map,(640-dw)/2,(360-dh)/2,dw,dh);}catch(e){return '';}
    try{const url=c.toDataURL('image/jpeg',0.62);return url.length<100000?url:'';}catch(e){return '';}
  }
  function playerBits(){
    let name='', status='';
    try{if(typeof player!=='undefined'&&player&&player.name)name=player.name;}catch(e){}
    try{if(root.cityFame&&typeof root.cityFame.title==='function')status=root.cityFame.title()||'';}catch(e){}
    return {name,status};
  }
  function refNow(){
    try{if(typeof acct!=='undefined'&&acct&&/^[a-f0-9]{10}$/.test(acct.ref||''))return acct.ref;}catch(e){}
    return '';
  }
  function livePlace(){
    try{
      const places=root.statueShowcase&&root.statueShowcase.PLACES;
      if(Array.isArray(places)&&typeof player!=='undefined'){
        let best=null,bd=28;
        for(const p of places){const d=Math.hypot(p.x-player.x,p.y-player.y);if(d<bd){bd=d;best=p;}}
        if(best&&best.name)return best.where?best.name+' · '+best.where:best.name;
      }
    }catch(e){}
    try{if(typeof interior!=='undefined'&&interior&&interior.name)return String(interior.name);}catch(e){}
    return 'Казань';
  }
  async function sourceFor(shot,live){
    if(live){const map=document.getElementById('map');if(map&&map.width>0&&map.height>0)return map;}
    const frame=shot&&typeof shot.frame==='string'&&shot.frame.indexOf('data:image/jpeg')===0&&shot.frame.length<120000?shot.frame:'';
    if(frame){const im=await loadImage(frame);if(im)return im;}
    const src=shot&&typeof shot.src==='string'?shot.src:'';
    if(src&&src.indexOf('data:image/')!==0&&src.length<200){const im=await loadImage(src);if(im)return im;}
    if(src.indexOf('data:image/')===0&&src.length<120000){const im=await loadImage(src);if(im)return im;}
    const map=document.getElementById('map');
    return map&&map.width>0?map:null;
  }
  let held=false, prevBusy=false, last=null, blobUrl='';
  function hold(){
    if(held||typeof player==='undefined'||!player)return;
    held=true;prevBusy=!!player.busy;player.busy=true;
  }
  function release(){
    if(!held)return;
    held=false;
    if(typeof player!=='undefined'&&player)player.busy=prevBusy;
  }
  function say(text){
    const el=document.getElementById('postcardMsg');
    if(el)el.textContent=text||'';
    if(text&&typeof setHint==='function')setHint(text);
  }
  function downloadBlob(blob,name){
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  async function copyText(text){
    try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(text);return true;}}catch(e){}
    try{
      const ta=document.createElement('textarea');
      ta.value=text;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;left:-9999px;top:0';
      document.body.append(ta);ta.select();const ok=document.execCommand('copy');ta.remove();return !!ok;
    }catch(e){return false;}
  }
  async function sharePostcard(){
    if(!last||!last.blob)return;
    const meta=last.meta, file=new File([last.blob], meta.fileName, {type:last.blob.type||'image/jpeg'});
    const mode=shareMode({
      share:typeof navigator.share==='function'?navigator.share.bind(navigator):null,
      canShare:typeof navigator.canShare==='function'?navigator.canShare.bind(navigator):null,
      file
    });
    if(mode==='file'){
      try{
        await navigator.share({title:meta.brand, text:meta.shareText, url:meta.href, files:[file]});
        say('Открытка отправлена.');return;
      }catch(e){
        if(e&&e.name==='AbortError')return;
        try{
          await navigator.share({title:meta.brand, text:meta.shareText, files:[file]});
          say('Открытка отправлена.');return;
        }catch(e2){if(e2&&e2.name==='AbortError')return;}
      }
    }
    downloadBlob(last.blob, meta.fileName);
    const copied=await copyText(meta.href);
    say(fallbackText(copied));
  }
  function close(){
    const modal=document.getElementById('postcardModal');
    if(modal)modal.hidden=true;
    release();
    if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl='';}
  }
  async function open(opts){
    opts=opts||{};
    const who=playerBits();
    const meta=card({
      place:opts.live?livePlace():(opts.shot&&opts.shot.title)||livePlace(),
      name:who.name, status:who.status, ref:opts.ref||refNow()
    });
    const modal=document.getElementById('postcardModal');
    const img=document.getElementById('postcardImg');
    const cap=document.getElementById('postcardCap');
    if(!modal||!img){if(typeof setHint==='function')setHint('Открытка не открылась.');return;}
    say('');
    if(cap)cap.textContent=[meta.place, meta.who, meta.link].filter(Boolean).join(' · ');
    try{if(document.fonts&&document.fonts.ready)await document.fonts.ready;}catch(e){}
    const source=await sourceFor(opts.shot, !!opts.live);
    const canvas=render(meta, source);
    const blob=await new Promise(resolve=>canvas.toBlob(b=>resolve(b), 'image/jpeg', 0.86));
    if(!blob){say('Не получилось собрать открытку. Попробуйте ещё раз.');return;}
    last={blob, meta};
    if(blobUrl)URL.revokeObjectURL(blobUrl);
    blobUrl=URL.createObjectURL(blob);
    img.src=blobUrl;img.alt='Открытка «'+meta.brand+'»: '+meta.place;
    modal.hidden=false;hold();
  }
  api.captureFrame=captureFrame;
  api.open=open;
  api.close=close;
  api.render=render;
  function bind(){
    const share=document.getElementById('postcardShare');
    const shut=document.getElementById('postcardClose');
    if(share&&!share._card){share._card=1;share.addEventListener('click',()=>{sharePostcard().catch(()=>say(fallbackText(false)));});}
    if(shut&&!shut._card){shut._card=1;shut.addEventListener('click',close);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})(typeof globalThis!=='undefined'?globalThis:this);
