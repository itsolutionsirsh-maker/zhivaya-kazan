// Негромкий синтезированный сет. Шаги привязаны к общим часам игры.
(function(){
  'use strict';
  const stepMs=250;
  const roots=[110,110,130.81,98];
  let ctx=null,master=null,timer=null,next=0,activeRoom=null;

  function note(time,freq,amount,length,type='sine',end=freq){
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(freq,time);
    osc.frequency.exponentialRampToValueAtTime(end,time+length*.85);
    gain.gain.setValueAtTime(.0001,time);
    gain.gain.exponentialRampToValueAtTime(amount,time+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,time+length);
    osc.connect(gain);gain.connect(master);osc.start(time);osc.stop(time+length+.02);
  }
  function stop(){
    if(timer)clearInterval(timer);
    timer=null;activeRoom=null;
    if(ctx&&ctx.state==='running')ctx.suspend().catch(()=>{});
  }
  function pump(){
    if(activeRoom!==sharedRoomId()||document.hidden){stop();return;}
    // Убираем уже запланированные звуки из микса, но сохраняем выбор игрока.
    // После закрытия снова попадём в текущий такт по общим часам.
    if(window.cityTrailerOpen?.()){master.gain.setTargetAtTime(0,ctx.currentTime,.025);return;}
    const now=Date.now()+clockOff, first=Math.ceil((now+35)/stepMs);
    if(next<first)next=first;
    const floor=interior.furn.find(f=>f.spot==='dance');
    const level=floor?Math.max(.055,.17-Math.hypot(player.ix-floor.x,player.iy-floor.y)*.012):.1;
    master.gain.setTargetAtTime(level,ctx.currentTime,.12);
    while(next*stepMs<now+600){
      const time=ctx.currentTime+(next*stepMs-now)/1000,step=next%16;
      const root=roots[Math.floor(next/16)%roots.length];
      if(step%4===0)note(time,102,.46,.17,'sine',38);
      if(step%2===1)note(time,1300,.035,.06,'triangle',900);
      if([0,5,8,11].includes(step))note(time,root,.17,.22,'triangle');
      if([3,7,10,14].includes(step))note(time,root*(step%3===0?2.9966:2),.045,.26,'sine');
      next++;
    }
  }
  async function toggle(){
    if(timer){stop();return false;}
    if(scene!=='interior'||interior.kind!=='club'||!sharedRoomId())return false;
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx)return false;
    if(!ctx){ctx=new Ctx();master=ctx.createGain();master.gain.value=.11;master.connect(ctx.destination);}
    const room=sharedRoomId();
    await ctx.resume();
    if(room!==sharedRoomId()){stop();return false;}
    activeRoom=room;next=0;pump();
    if(activeRoom)timer=setInterval(pump,180);
    return !!timer;
  }
  document.getElementById('cityTrailerModal')?.addEventListener('toggle',()=>{if(timer)pump();});
  window.clubBeat={toggle,playing:()=>!!timer};
})();
