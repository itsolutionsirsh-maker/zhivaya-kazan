// Painted into the existing venue layer. These details do not change collision or draw every frame.
function nightlifeDecor(c,it){
  const profile=Nightlife.get(it.kind,it.name);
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

function nightlifeDanceFloor(c,profile,x,y){
  const accent=profile.accent;
  const w=5.1,h=2.24,left=x-w/2,top=y-h/2;
  venueBox(c,left,top,w,h,'#201e33',.10);
  const stripe=['laser','neon'].includes(profile.motif);
  for(let col=0;col<9;col++)for(let row=0;row<4;row++){
    const lit=stripe?(row+col)%3===0:(row+col)%2===0;
    venueBox(c,left+.12+col*.54,top+.10+row*.52,.49,.46,lit?accent+'62':accent+'17',.04);
  }
  c.strokeStyle=accent;c.lineWidth=.04;c.strokeRect(left,top,w,h);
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
