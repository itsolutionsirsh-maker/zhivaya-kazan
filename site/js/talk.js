// ===== Разговор вслух: игроки рядом и жители слышат =====
const HEAR_R=45;          // на каком расстоянии слышно (м)
let sayCounter=0,saySent=null;
let streetTurn=null,ambientNext=0;
// Some embedded providers ignore AbortSignal. Release the UI on timeout even in that case.
async function npcSampleWithin(request,ms,send){
  if(request.signal.aborted)return null;
  let stop;
  const cancelled=new Promise(resolve=>{stop=()=>resolve(null);request.signal.addEventListener('abort',stop,{once:true});});
  const timer=setTimeout(()=>request.abort(),ms);
  try{return await Promise.race([send(),cancelled]);}catch{return null;}
  finally{clearTimeout(timer);request.signal.removeEventListener('abort',stop);}
}
async function npcAmbientSample(prompt,request){
  const now=performance.now();
  if(!sampleFn?.json||now<ambientNext||document.hidden||chatNpc||request.signal.aborted)return null;
  ambientNext=now+20000;
  return npcSampleWithin(request,5500,()=>sampleFn.json(prompt,{kind:'ambient',modelTier:'quick',cache:false,signal:request.signal}));
}
function npcShortLine(value,limit){
  if(typeof value!=='string')return '';
  const text=modClean(value).replace(/\s+/g,' ').trim();
  if(!text||text==='…'||text.length>limit||(typeof tooMuchTatar==='function'&&tooMuchTatar(text)))return '';
  return text;
}
function streetWords(text){return text.toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{N}]+/gu)||[];}
function streetNamed(words,w){
  const name=streetWords(w.p.name||'').join(' ');
  return !!name&&(' '+words.join(' ')+' ').includes(' '+name+' ');
}
// «Алия, где Лена?» относится к Алие. Упоминание имени само по себе не знакомит с жителем.
function streetDirect(w,text){
  const name=(w.p.name||'').trim(),head=text.slice(0,name.length);
  if(!name||head.toLowerCase().replace(/ё/g,'е')!==name.toLowerCase().replace(/ё/g,'е'))return '';
  const tail=text.slice(name.length);
  if(!/^[,!:?\s]/.test(tail))return '';
  const direct=tail.replace(/^[,!:?\s]+/,'');
  if(!/[\p{L}\p{N}]/u.test(direct))return '';
  // Разговорная запись без запятой, но не «Алия любит кофе» или «Алия сказала ...».
  if(!/^\s*[,!:?]/.test(tail)&&!/^(?:(?:пожалуйста )?(?:больше )?не пиши|привет|здравствуй|салам|ты|помнишь|как дела|что у тебя|расскажи|скажи|подскажи|прости|извини)(?:[,.!?\s]|$)/i.test(direct))return '';
  return direct;
}
function streetCanHear(w,room){
  if(document.hidden||player.busy||chatNpc||SIT.card||player.talkTarget===w||player.bus||w.bus||w.rally||w.sitBy||w.state==='hurt'||w.state==='onbus')return false;
  if(room)return scene==='interior'&&room===interior&&room.npcs.includes(w)&&dist(w.x,w.y,player.ix,player.iy)<3;
  return scene==='city'&&!w.inside&&walkers.includes(w)&&dist(w.x,w.y,player.x,player.y)<7;
}
function cancelStreetTurn(){
  if(!streetTurn)return;
  const {w,bubble,request,memory,heard}=streetTurn;streetTurn=null;
  // Не трогаем более свежую реплику и память того, кто сменил собеседника за стойкой.
  const i=memory.indexOf(heard);
  if(i!==-1)memory.splice(i,1);
  if(bubble&&w.say===bubble)w.say=null;
  request.abort();
}
function pos(){return scene==='interior'&&interior?{x:interior.ret.x,y:interior.ret.y}:{x:player.x,y:player.y};}
function sayAloud(text){const txt=drunkify(modClean(String(text||'').trim()).slice(0,140));if(!txt)return;
  player.say={t:txt,ttl:6};saySent={t:txt,i:++sayCounter,room:sharedRoomId()};nearLine(player.name,txt,true);pushPresence();
  // жители рядом слышат и один из них отвечает
  const room=scene==='interior'?interior:null,words=streetWords(txt);
  let npc=null,bd=Infinity,priority=-1;
  for(const w of room?room.npcs:walkers){
    const d=dist(w.x,w.y,room?player.ix:player.x,room?player.iy:player.y);if(d>=(room?3:7)||!streetCanHear(w,room))continue;
    const rank=streetDirect(w,txt)?2:streetNamed(words,w)?1:0;
    if(rank>priority||rank===priority&&d<bd){npc=w;bd=d;priority=rank;}
  }
  if(streetTurn&&(streetTurn.w!==npc||streetTurn.txt!==txt))cancelStreetTurn();
  if(npc)npcReply(npc,txt);
}
async function npcReply(w,txt){
  const room=w.isInterior?interior:null;
  if(!streetCanHear(w,room)||(streetTurn?.w===w&&streetTurn.txt===txt))return;
  const words=streetWords(txt);
  const asked=streetNamed(words,w)||txt.includes('?')||/^(кто|что|как|где|куда|когда|почему|зачем|сколько|подскажи|подскажите)$/.test(words[0]);
  cancelStreetTurn();
  const person=w.p,memory=person.memory,heard={role:'user',content:txt};
  memory.push(heard);
  const direct=(w.folk||person.folk)&&streetDirect(w,txt);
  const personal=(direct&&globalThis.residentLife?.quickReply(w,direct))||globalThis.cityBrief?.reply?.(w,txt);
  const local=personal?{reply:personal,action:'none'}:typeof scriptedThink==='function'?scriptedThink(w,txt):null;
  const handled=!!local&&local.sure!==false;
  if(!asked&&!handled){w.p.memory.pop();return;}
  if(!room&&!w.companion&&!w.folk&&!person.folk&&(w.state==='idle'||w.state==='walk')){
    w.state='idle';w.ttl=Math.max(w.ttl||0,12);w.path=null;const dx=player.x-w.x,dy=player.y-w.y,L=Math.hypot(dx,dy)||1;w.hx=dx/L;w.hy=dy/L;
  }
  let act=local;
  if(asked&&!handled&&sampleFn?.json){
    const request=new AbortController(),bubble={t:'…',ttl:8};w.say=bubble;
    const turn={w,room,txt,request,bubble,memory,heard};streetTurn=turn;
    const answer=await npcSampleWithin(request,6500,()=>npcThink(w,'Собеседник обратился вслух. Ответь одной короткой фразой на его слова.',request.signal));
    if(streetTurn!==turn)return;
    if(request.signal.aborted||(w.say&&w.say!==bubble)||w.p!==person||person.memory!==memory||
       memory.at(-1)!==heard||!streetCanHear(w,room)){
      cancelStreetTurn();
      return;
    }
    streetTurn=null;if(w.say===bubble)w.say=null;
    if(answer?.reply)act=answer;
  }
  if(typeof npcTurnAction==='function'&&act)act=npcTurnAction(w,txt,act);
  const reply=act?.reply||pick(w.p.lines?.length?w.p.lines:SCRIPTED[w.role]||SCRIPTED.resident);
  if(act){const note=applyNpcAction(w,act);if(note){addEvent(note,'say');nearLine('·',note,false);}}
  memory.push({role:'assistant',content:reply});if(memory.length>16)memory.splice(0,memory.length-16);
  if(direct){
    if(typeof folkOnChat==='function')folkOnChat(w);
    globalThis.residentLife?.onTurn(w,direct,reply);
  }
  w.say={t:reply.length>90?reply.slice(0,88)+'…':reply,ttl:7};nearLine(w.p.name,reply,false);}
// фразы других игроков (приходят через presence)
function onPeerSay(pr,s){if(!s||typeof s.t!=='string'||s.i===pr.sayI)return;pr.sayI=s.i;if(modIgnored(pr.key)||!sharedCanHear(pr,s))return;const t=modClean(s.t.slice(0,140));pr.say={t,ttl:6};nearLine(pr.name,t,false,pr.key);}
function updateSay(dt){if(streetTurn&&!streetCanHear(streetTurn.w,streetTurn.room))cancelStreetTurn();
  if(player.say){player.say.ttl-=dt;if(player.say.ttl<=0)player.say=null;}
  for(const w of walkers){if(w.say&&!w.rally){w.say.ttl-=dt;if(w.say.ttl<=0)w.say=null;}}
  if(interior)for(const n of interior.npcs){if(n.say){n.say.ttl-=dt;if(n.say.ttl<=0)n.say=null;}}
  for(const pr of peerRender.values()){if(pr.say){pr.say.ttl-=dt;if(pr.say.ttl<=0)pr.say=null;}}}
function bubbleLines(text){ctx.font='600 12px "IBM Plex Sans",system-ui';const maxW=220;const words=text.split(' ');const lines=[];let cur='';for(const w of words){const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>maxW&&cur){lines.push(cur);cur=w;}else cur=t;}if(cur)lines.push(cur);const L=lines.slice(0,3);return {L,w:Math.min(maxW,Math.max(...L.map(l=>ctx.measureText(l).width)))+16,h:L.length*15+8};}
function drawBubble(sx,sy,text,ttl,me,lay){const b=lay||bubbleLines(text);const x0=sx-b.w/2,y0=(b.y0!=null?b.y0:sy-b.h-10);ctx.save();ctx.font='600 12px "IBM Plex Sans",system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.globalAlpha=Math.min(1,ttl*1.5);ctx.fillStyle=me?'rgba(225,247,233,.97)':'rgba(255,255,255,.97)';rrect(ctx,x0,y0,b.w,b.h,9);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(sx,y0+b.h);ctx.lineTo(sx,sy-2);ctx.stroke();
  ctx.strokeStyle=me?'rgba(43,176,98,.6)':'rgba(0,0,0,.15)';rrect(ctx,x0,y0,b.w,b.h,9);ctx.stroke();
  ctx.fillStyle='#1E2A24';b.L.forEach((l,i)=>ctx.fillText(l,sx,y0+11+i*15));ctx.restore();}
function drawCityBubbles(toS,z){const lift=Math.max(1.6*z,12)+24;const items=[];
  for(const w of walkers){if(!w.say||w.rally||w.bus)continue;const [sx,sy]=toS(w.x,w.y);if(sx<-100||sx>W+100||sy<-60||sy>H+60)continue;items.push([sx,sy-Math.max(1.2*z,8),w.say,false]);}
  for(const pr of peerRender.values()){if(!pr.say||pr.b)continue;const [sx,sy]=toS(pr.x,pr.y);items.push([sx,sy-lift,pr.say,false]);}
  if(player.say&&!player.bus&&!player.inside){const [sx,sy]=toS(player.x,player.y);items.push([sx,sy-lift-(player.vehicle?12:0),player.say,true]);}
  // раскладка: облачка не налезают друг на друга
  const placed=[];items.sort((a,b)=>b[1]-a[1]);
  for(const it of items){const b=bubbleLines(it[2].t);let y0=it[1]-b.h-10;let moved=true;let guard=0;while(moved&&guard++<20){moved=false;for(const q of placed){if(Math.abs(q.x-it[0])<(q.w+b.w)/2+4&&y0<q.y0+q.h+4&&y0+b.h+4>q.y0){y0=q.y0-b.h-4;moved=true;}}}
    b.y0=y0;placed.push({x:it[0],y0,w:b.w,h:b.h});drawBubble(it[0],it[1],it[2].t,it[2].ttl,it[3],b);}}
function drawInteriorBubbles(it){for(const n of it.npcs){if(!n.say)continue;drawBubble(it.ox+n.x*it.iz,it.oy+n.y*it.iz-it.iz*0.5,n.say.t,n.say.ttl,false);}
  for(const pr of peerRender.values()){if(sharedPeerHere(pr)&&pr.say)drawBubble(it.ox+pr.ix*it.iz,it.oy+(pr.iy-.55)*it.iz-26,pr.say.t,pr.say.ttl,false);}
  if(player.say)drawBubble(it.ox+player.ix*it.iz,it.oy+player.iy*it.iz-it.iz*0.5-26,player.say.t,player.say.ttl,true);}
