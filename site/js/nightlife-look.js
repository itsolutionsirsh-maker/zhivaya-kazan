// Painted into the existing venue layer. These details do not change collision or draw every frame.
function nightlifeDecor(c,it){
  const profile=Nightlife.get(it.kind,it.name);
  if(it.kind==='club')clubLightRig(c,it,venueLook(it).accent);
  if(!profile)return;
  const w=it.w,h=it.h,accent=profile.accent,club=it.kind==='club';
  const center=club?[13,6.35]:[w/2,h*.57];
  const [cx,cy]=center;
  const ground=c.createRadialGradient(cx,cy,.1,cx,cy,club?4.8:3.2);
  ground.addColorStop(0,accent+'42');
  ground.addColorStop(1,accent+'00');
  venueBox(c,.35,2.7,w-.7,h-3.1,ground);
  if(profile.theme==='stage'){
    const sx=w*.55,sy=h*.30;
    venueBox(c,sx,sy,w*.34,h*.21,'#282234',.08);
    c.strokeStyle=accent;c.lineWidth=.055;c.strokeRect(sx+.08,sy+.06,w*.34-.16,h*.21-.12);
    venueLine(c,[[w*.69,sy+.45],[w*.73,sy+.45],[w*.73,sy+h*.14]],accent,.06);
    venueDot(c,w*.69,sy+.45,.15,'#f3d9bd');
  }

  const y=club?-.7:-1.43,panelW=w*.25;
  const panelX=[w*.05,w-panelW-w*.05];
  panelX.forEach((x,i)=>{
    const art={x,y,w:panelW,h:club?.64:1.04};
    nightlifePanel(c,art,profile,i);
  });
  const title=profile.name.toLocaleUpperCase('ru-RU');
  const middleW=w*.37,middleY=club?-.91:-2;
  venueBox(c,(w-middleW)/2,middleY,middleW,club?.43:.87,'#191622',.07);
  venueLine(c,[[w/2-middleW/2+.18,middleY+.08],[w/2+middleW/2-.18,middleY+.08]],accent,.035);
  venueText(c,title,w/2,middleY+(club?.27:.45),club?.22:.30,'#fcf0dc',middleW-.28);
  if(!club)venueText(c,Nightlife.themes[profile.theme].title,w/2,middleY+.69,.125,accent,middleW-.28);
  for(const x of [w*.06,w*.94]){
    const halo=c.createRadialGradient(x,2.65,.03,x,2.65,1.52);
    halo.addColorStop(0,accent+'70');halo.addColorStop(1,accent+'00');
    venueBox(c,x-1.52,1.1,3.04,3.1,halo);
  }
}

// Свет, экран и акустика входят в кеш комнаты вместе с мебелью.
function clubLightRig(c,it,accent){
  const stage=it.furn.find(f=>f.t==='stage'),floor=it.furn.find(f=>f.spot==='dance');
  if(!stage||!floor)return;
  c.save();
  c.beginPath();c.rect(.2,.2,it.w-.4,it.h-.4);c.clip();
  const wash=c.createLinearGradient(0,0,it.w,it.h*.3);
  wash.addColorStop(0,'rgba(12,9,24,.20)');wash.addColorStop(.52,'rgba(13,15,29,.72)');wash.addColorStop(1,'rgba(16,19,32,.48)');
  venueBox(c,0,0,it.w,it.h,wash);
  for(const side of [-1,1]){
    const x=stage.x+side*stage.w*.37,y=stage.y+stage.h*.4;
    const tx=floor.x-side*floor.w*.37,ty=floor.y+floor.h*.78;
    const beam=c.createLinearGradient(x,y,tx,ty);
    beam.addColorStop(0,accent+'96');beam.addColorStop(.72,accent+'31');beam.addColorStop(1,accent+'00');
    c.fillStyle=beam;c.beginPath();c.moveTo(x-.08,y);c.lineTo(x+.08,y);c.lineTo(tx+1.06,ty);c.lineTo(tx-1.06,ty);c.closePath();c.fill();
    c.save();c.translate(tx,ty-.55);c.scale(1,.4);
    const pool=c.createRadialGradient(0,0,.03,0,0,1.8);
    pool.addColorStop(0,accent+'65');pool.addColorStop(1,accent+'00');
    venueDot(c,0,0,1.8,pool);c.restore();
  }
  c.restore();
}

function nightlifeStage(c,f,accent){
  const x=f.x-f.w/2,y=f.y-f.h/2;
  venueBox(c,x,y+.13,f.w,f.h,'#090d18',.14);
  const surface=c.createLinearGradient(0,y,0,y+f.h);
  surface.addColorStop(0,'#131725');surface.addColorStop(.7,'#303245');surface.addColorStop(1,'#181a2a');
  venueBox(c,x,y,f.w,f.h,surface,.12);
  venueBox(c,x+.1,y+f.h-.17,f.w-.2,.075,accent,.03);
  const screenW=f.w*.52,sx=f.x-screenW/2;
  venueBox(c,sx,y+.12,screenW,.8,'#080d19',.05);
  for(let i=0;i<20;i++){
    const height=.14+.46*Math.abs(Math.sin(i*.65)*Math.cos(i*.18));
    venueBox(c,sx+.13+i*(screenW-.23)/20,y+.83-height,(screenW-.23)/28,height,i%4===0?'#dce4ef':accent,.018);
  }
  for(const side of [-1,1]){
    const bx=f.x+side*f.w*.38,by=y+f.h*.64;
    venueBox(c,bx-.33,by-.46,.66,.92,'#080c14',.065);
    venueBox(c,bx-.28,by-.41,.56,.8,'#313242',.045);
    for(const [dy,r] of [[-.19,.11],[.14,.20]]){
      venueDot(c,bx,by+dy,r,'#0e1220');venueDot(c,bx,by+dy,r*.5,'#4e5162');
    }
    venueDot(c,bx,by+.46,.06,accent);
  }
}

function nightlifeDeck(c,f,accent){
  const x=f.x-f.w/2,y=f.y-f.h/2;
  venueBox(c,x+.04,y+.07,f.w,f.h,'#090c13',.08);
  venueBox(c,x,y,f.w,f.h,'#586072',.075);
  venueBox(c,x+.04,y+.04,f.w-.08,f.h-.13,'#202433',.055);
  for(const side of [-1,1]){
    const dx=f.x+side*f.w*.29;
    venueDot(c,dx,f.y,.21,accent);venueDot(c,dx,f.y,.164,'#242735');venueDot(c,dx,f.y,.066,'#99a5b2');
  }
  for(const dx of [-.08,.04]){venueBox(c,f.x+dx,y+.20,.04,.34,'#0b1018');venueBox(c,f.x+dx-.018,f.y+dx,.076,.065,'#e3ddcf');}
}

function nightlifeDanceFloor(c,profile,f){
  const accent=profile.accent,w=f.w,h=f.h,left=f.x-w/2,top=f.y-h/2;
  const tiles=c.createLinearGradient(left,top,left+w,top+h);
  tiles.addColorStop(0,'#141829');tiles.addColorStop(.44,venueBlend('#171928',accent,.40));tiles.addColorStop(1,'#191826');
  venueBox(c,left,top+.11,w,h,'#10101b',.12);venueBox(c,left,top,w,h,tiles,.12);
  c.save();c.beginPath();c.rect(left+.1,top+.1,w-.2,h-.2);c.clip();
  for(let col=0;col<10;col++)for(let row=0;row<4;row++){
    const lit=(row+(profile.motif==='laser'||profile.motif==='neon'?col:Math.floor(col/2)))%4;
    venueBox(c,left+.11+col*(w-.2)/10,top+.1+row*(h-.2)/4,(w-.2)/10-.055,(h-.2)/4-.06,accent+['a3','58','23','13'][lit],.035);
  }
  c.restore();
  venueLine(c,[[left+.08,top+h-.1],[left+w-.08,top+h-.1]],accent,.06);
}

function nightlifePanel(c,{x,y,w,h},profile,side){
  const a=profile.accent;
  const y0=y-h/2;
  venueBox(c,x,y0,w,h,'#1e1b25',.065);
  venueLine(c,[[x+.06,y0+h-.07],[x+w-.06,y0+h-.07]],a,.035);
  const marks=Math.max(3,Math.floor(w/.5));
  const step=(w-.28)/marks;
  for(let i=0;i<marks;i++){
    const u=x+.15+step*i;
    const v=y+Math.sin((i+side)*1.5)*h*.14;
    switch(profile.motif){
      case 'taps':
      case 'bottles':
      case 'lab':
      case 'brew':{
        const broad=profile.motif==='brew';
        const tint=i%2?a:'#d7ab72';
        venueBox(c,u,y+h*.06,step*.73,h*.25,tint+'AA',.035);
        venueBox(c,u+step*.19,y-h*.28,step*.3,h*.37,tint,.02);
        if(broad)venueLine(c,[[u,y+h*.04],[u+step*.74,y+h*.04]],'#e4b979',.035);
        break;
      }
      case 'vinyl':
        venueDot(c,u+step*.35,v,h*.18,'#0f1018');
        venueDot(c,u+step*.35,v,h*.055,a);
        break;
      case 'gallery':
      case 'retro':
      case 'screen':
        venueBox(c,u,y0+h*.17,step*.80,h*.60,i%2?a:'#cdaf86',.025);
        venueBox(c,u+.04,y0+h*.25,step*.8-.08,h*.44,'#302b3d');
        venueLine(c,[[u+.07,y+h*.11],[u+step*.42,v-h*.08],[u+step*.72,y+h*.12]],a,.04);
        break;
      case 'arches':
      case 'curtain':
        c.strokeStyle=a;c.lineWidth=.05;c.beginPath();c.arc(u+step*.39,y+h*.14,step*.34,Math.PI,0);c.stroke();
        venueBox(c,u+step*.06,y+h*.14,.045,h*.20,a);
        venueBox(c,u+step*.71,y+h*.14,.045,h*.20,a);
        break;
      case 'plants':
      case 'palms':
        venueLine(c,[[u+step*.46,y+h*.27],[u+step*.32,v-h*.16]],a,.05);
        venueDot(c,u+step*.28,v-h*.16,h*.10,a);
        venueDot(c,u+step*.53,v,h*.10,'#486f5b');
        break;
      case 'skyline':{
        const height=h*(.22+(i*3%5)*.09);
        venueBox(c,u,y+h*.26-height,step*.72,height,'#3f4866',.018);
        venueBox(c,u+step*.26,y+h*.20-height*.7,step*.17,h*.09,a);
        break;
      }
      case 'wave':
        venueLine(c,[[u,v],[u+step,y+Math.sin((i+1+side)*1.5)*h*.14]],a,.065);
        break;
      default:{
        const diagonal=['laser','neon','mirrors','grid'].includes(profile.motif);
        venueBox(c,u,y0+h*.18,step*.59,h*.57,a+'47',.018);
        venueLine(c,[[u,y+h*.26],[u+(diagonal?step*.6:0),y-h*.27]],a,.045);
      }
    }
  }
}
