// Decoration lives on the cached room layer. Walkable space is defined in interior.js.
function restaurantDecor(c,it,p,night){
  const profile=it.restaurant;
  const {decor}=Restaurants.themes[profile.theme];
  const w=it.w,h=it.h,a=profile.accent;
  const blank='#FFF0D7';

  // Two floor runners separate seating from the clear entrance aisle.
  for(const x of [2.05,w-5.3]){
    venueBox(c,x,3.06,3.25,h-3.85,p.trim,.18);
    venueBox(c,x+.07,3.13,3.11,h-3.99,venueBlend(p.floor[0],a,.28),.15);
    venueLine(c,[[x+.2,3.37],[x+.2,h-.98]],a,.035);
    venueLine(c,[[x+3.05,3.37],[x+3.05,h-.98]],a,.035);
  }
  // Свет проходит под мебелью. Яркость вечерней лампы привязан к занятому столику.
  c.save();c.beginPath();c.rect(.2,2.7,w-.4,h-2.9);c.clip();
  const shade=c.createLinearGradient(0,2.7,w*.8,h);
  shade.addColorStop(0,night?'rgba(26,22,25,.48)':'rgba(98,66,36,.04)');
  shade.addColorStop(1,night?'rgba(26,22,25,.59)':'rgba(63,47,38,.22)');
  venueBox(c,0,2.7,w,h-2.7,shade);
  if(!night){
    for(const f of it.furn)if(f.t==='window'){
      const u=f.x-f.w/2,near=2.7,far=h*.79,shift=(far-near)*.39;
      const sun=c.createLinearGradient(0,near,0,far);
      sun.addColorStop(0,'rgba(255,235,184,.54)');sun.addColorStop(1,'rgba(255,225,164,.06)');
      c.fillStyle=sun;c.beginPath();
      for(let i=0;i<3;i++){
        const a=u+i*f.w/3,b=a+f.w/3-.09;
        c.moveTo(a,near);c.lineTo(b,near);c.lineTo(b+shift,far);c.lineTo(a+shift,far);c.closePath();
      }c.fill();
    }
  }
  for(const f of it.furn)if(f.t==='table'){
    venueSoftLight(c,f.x,f.y,night?2.16:1.55,night ? ((f.taken||f.ordered) ? .80 : .55) : .24);
    c.save();c.translate(f.x+.18,f.y+.26);c.scale(1,.65);
    const r=f.w*.76,shadow=c.createRadialGradient(0,0,r*.31,0,0,r);
    shadow.addColorStop(0,'rgba(36,25,24,.48)');shadow.addColorStop(1,'rgba(36,25,24,0)');
    venueDot(c,0,0,r,shadow);c.restore();
  }
  c.restore();

  // The left side is a window. The right side carries the cuisine-specific installation.
  const x=w-5.05, y=-2.08;
  venueBox(c,x,y,4.4,1.47,p.trim,.08);
  if(decor==='hearth'){
    venueBox(c,x+.11,y+.08,4.18,1.29,'#7A5144',.05);
    for(let j=0;j<4;j++)for(let i=0;i<8;i++){
      venueBox(c,x+.17+i*.48+(j%2)*.17,y+.13+j*.3,.43,.24,i%3===0?'#976954':'#69463A',.02);
    }
    venueBox(c,x+1.23,y+.23,1.9,1.05,'#372A29',.38);
    for(let j=0;j<5;j++)venueDot(c,x+1.64+j*.26,y+.94-(j%2)*.14,.16,j%2?'#FFB065':'#E57547');
    venueLine(c,[[x+1.45,y+1.12],[x+2.9,y+1.12]],a,.07);
  }else if(decor==='ornament'||decor==='mosaic'){
    for(let i=0;i<11;i++)for(let j=0;j<3;j++){
      const tx=x+.33+i*.37,ty=y+.27+j*.43;
      venueBox(c,tx-.16,ty-.15,.32,.32,(i+j)%2?p.wall:p.top,.02);
      if(decor==='ornament')venueTulip(c,tx,ty+.03,.6,(i+j)%2?a:p.trim);
      else{
        venueLine(c,[[tx,ty-.11],[tx+.11,ty],[tx,ty+.11],[tx-.11,ty],[tx,ty-.11]],(i+j)%2?a:p.trim,.045);
        venueDot(c,tx,ty,.051,a);
      }
    }
  }else if(decor==='arches'){
    for(let i=0;i<3;i++){
      const bx=x+.23+i*1.35;
      venueBox(c,bx,y+.16,1.21,1.12,a,.38);
      venueBox(c,bx+.08,y+.23,1.05,1.01,p.wall,.32);
      venueDot(c,bx+.6,y+.87,.24,p.trim);
      venueBox(c,bx+.5,y+.51,.2,.29,blank,.08);
      venueBox(c,bx+.03,y+1.23,1.16,.09,p.top,.03);
    }
  }else if(decor==='screens'){
    venueBox(c,x+.13,y+.1,4.14,1.25,p.wall,.04);
    for(let i=0;i<22;i++)venueBox(c,x+.18+i*.188,y+.1,.032,1.25,a);
    for(const dx of [.8,2.2,3.6]){
      venueSoftLight(c,x+dx,y+.74,.46,.58);
      venueDot(c,x+dx,y+.68,.20,a);
      venueLine(c,[[x+dx,y+.12],[x+dx,y+.48]],blank,.033);
    }
  }else{
    for(let i=0;i<3;i++){
      const bx=x+.2+i*1.38;
      venueBox(c,bx,y+.14,1.18,1.19,i===1?a:p.wall,.045);
      venueBox(c,bx+.06,y+.20,1.06,1.07,p.top,.025);
      if(decor==='terracotta'){
        for(let j=0;j<3;j++)for(let k=0;k<3;k++)venueBox(c,bx+.13+j*.31,y+.28+k*.30,.26,.25,(i+j+k)%2?p.wall:a,.035);
      }else if(decor==='prints'){
        venueDot(c,bx+.66,y+.53,.19,a);
        venueLine(c,[[bx+.18,y+1.03],[bx+.55,y+.65],[bx+.75,y+.91],[bx+.94,y+.80]],p.trim,.075);
      }else{
        venueBox(c,bx+.15,y+.28,.88,.91,p.wall,.05);
        venueLine(c,[[bx+.29,y+.94],[bx+.59,y+.39],[bx+.87,y+.94]],a,.065);
      }
    }
  }

  // The plaque is sized independently of the name length.
  const mid=w*.5, width=5.9;
  venueBox(c,mid-width/2,-2.16,width,1.55,a,.08);
  venueBox(c,mid-width/2+.065,-2.095,width-.13,1.42,p.trim,.055);
  const titleSize=profile.name.length>17?.25:.31;
  venueText(c,profile.name.toUpperCase(),mid,-1.77,titleSize,blank,width-.36);
  venueLine(c,[[mid-2.45,-1.55],[mid+2.45,-1.55]],a,.03);
  venueText(c,Restaurants.themes[profile.theme].title,mid,-1.31,.185,a,width-.36);
  venueText(c,profile.menu[0].n,mid,-.98,.17,blank,width-.36);
}
