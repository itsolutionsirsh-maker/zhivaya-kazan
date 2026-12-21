// «Подыграй мне». В одиночку играет Дина. Для пары сервер выбирает
// собеседника и присылает развязку только после двух независимых ответов.
(function(){
  'use strict';
  const places=['У часов на Баумана','В очереди за эчпочмаком','В караоке'];
  const answers={
    '00':'«А кто опоздал?» Дина кивает на часы. «Они. Мы-то вовремя пришли».',
    '01':'«Очередь за эчпочмаком начиналась как раз у часов, — подхватывает Дина. — Суббота же!»',
    '02':'«У часов увиделись, а в караоке впервые услышали друг друга. С тех пор общаемся письменно». Дина еле сдерживает смех.',
    '11':'«А кому достался последний?» Дина достаёт из сумочки бумажный пакет. «Да мы его до сих пор делим».',
    '12':'«Это было караоке с кухней. Всем, кто перестанет петь, давали по эчпочмаку. Мы получили шесть».',
    '22':'«И что пели?» Дина протягивает вам две чайные ложки вместо микрофонов. Кажется, придётся показать.'
  };
  const stories=[
    ['Пари на ужин','Дина показывает сообщение от брата. «Спорим на ужин, ты и минуты за столом незнакомых людей не продержишься?» На таймере уже две минуты. «Ну что, заказываем?»','Какое блюдо в Казани стоит попробовать хоть раз?'],
    ['Стол выпускников','Официант ставит перед вами торт «Нашему классу 10 лет». Дина шепчет, что перепутала этаж и побоялась сказать. «Если спросят, мы из параллельного».','За что тебя выгоняли с уроков?'],
    ['Две Дины','Подходит вторая девушка в таком же зелёном пиджаке. «Дина? Я тоже Дина. И тоже на свидание вслепую». Мужчина с букетом растерянно смотрит на третий столик.','Как тебя узнать в толпе без фотографии?'],
    ['Дуэт без репетиции','У мужчины в руках два микрофона. На сцену приглашают самых давних друзей в зале. «Я просто очень хотела спеть, — признаётся Дина. — А по одному не пускают».','Что споём, если никто не услышит?'],
    ['Мама всё видит','«Диночка, познакомь меня с друзьями!» Дина вздыхает. «Это мама. Мы договорились, что сегодня она никого мне не сватает». Женщина уже пересаживается поближе.','Как бы тебя представила мама?'],
    ['Ночной эфир','Мужчина убирает диктофон. Дина искала героев передачи о дружбе, но все разбежались. «Знаете что? Давайте через год встретимся здесь и расскажем, с чего всё началось».','Что тебе больше всего запомнилось за этот вечер?']
  ];
  let nextStory=Math.floor(Math.random()*stories.length);
  window.createBarDuet=function({host,send,share,close}){
    const panel=document.createElement('section');
    panel.id='duetPanel';panel.hidden=true;
    panel.setAttribute('aria-label','Подыграй мне');
    host.querySelector('.hint').after(panel);
    const status=document.getElementById('socialStatus');
    let table=null,room=null,solo=null,key='',intro=true,revealed=false,caption=true;
    let clock=null,deadline=0,stopping=false;
    const message=text=>{status.textContent=text;};
    function add(tag,text,cls=''){
      const el=document.createElement(tag);el.className=cls;el.textContent=text;panel.append(el);return el;
    }
    function action(id,text,fn,cls=''){
      const b=add('button',text,'btn '+cls);
      b.type='button';if(id)b.id=id;b.onclick=fn;return b;
    }
    function command(action,value){
      const ok=table&&send('duet',{id:table.id,round:table.duet?.round,action,value});
      if(!ok)message('Связь со столом прервалась. Попробуйте ещё раз.');
      return ok;
    }
    function reset(){
      solo=null;intro=caption=true;revealed=false;key='';
      clearInterval(clock);host.classList.remove('in-duet');panel.hidden=true;panel.replaceChildren();
    }
    function stop(){
      if(solo){reset();draw();return;}
      const d=table?.duet;
      if(d&&d.phase!=='idle'){
        stopping=true;
        command(d.phase==='result'?'done':'cancel');
      }
    }
    function timer(){
      const end=add('span','','duet-timer');
      const tick=()=>{
        const s=Math.max(0,Math.ceil((deadline-Date.now())/1000));
        end.textContent=s?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):'Время вышло';
        if(!s)clearInterval(clock);
      };
      clock=setInterval(tick,1000);tick();
    }
    function begin(){
      const film=window.cityStoryTrailer?.('17');
      if(film){
        film.addEventListener('click',()=>{
          if(!window.cityTrailerOpen?.('17'))return;
          document.getElementById('cityTrailerModal').addEventListener('close',e=>{
            if(!panel.contains(film))return;
            caption=!e.currentTarget.querySelector('video')?.ended;
            intro=false;draw();
          },{capture:true,once:true});
        });
        panel.append(film);
      }
      action('duetSkip',film?'Играть без видео':'Начать',()=>{intro=false;draw();});
    }
    function choose(i){
      if(solo){
        solo.mine=i;solo.phase='result';solo.tale=nextStory;nextStory=(nextStory+1)%stories.length;
        draw();return;
      }
      if(command('pick',i)){
        const choices=panel.querySelectorAll('[data-duet-pick]');
        for(const b of choices)b.disabled=true;
        setTimeout(()=>{for(const b of choices)b.disabled=false;},2500);
      }
    }
    function result(d,name){
      if(!revealed){
        add('h3',d.mine===d.theirs?'Слово в слово!':'Так, выкручиваемся…');
        add('p','Вы — «'+places[d.mine]+'».');
        add('p',name+' — «'+places[d.theirs]+'».');
        add('p',answers[[d.mine,d.theirs].sort().join('')],'duet-quote');
        action('duetReveal','Дина, что это было?',()=>{revealed=true;draw();},'duet-main');
      }else{
        const [title,story,question]=stories[d.tale];
        add('h3',title);add('p',story);
        if(solo){
          action('duetAgain','Ещё одна история',()=>{playSolo();},'duet-main');
        }else{
          add('p','Для начала разговора · '+question,'duet-quote');
          const mutual=table.mutual.includes(d.other),asked=table.wants.includes(d.other);
          if(mutual){
            action('duetChat','Написать · '+name,()=>{close();openChatPanel('dm',d.other,false);},'duet-main');
          }else{
            add('small',asked?'Вы предложили пообщаться. Если интерес взаимный, откроется личный чат.':'Личный чат доступен по взаимному согласию.');
            action('duetChat',asked?'Отозвать предложение':'Предложить пообщаться',e=>{
              if(send('contact',{to:d.other})){
                const button=e.currentTarget;
                button.disabled=true;
                setTimeout(()=>{button.disabled=false;},2500);
              }
            },asked?'':'duet-main');
          }
        }
      }
      action('duetDone','Вернуться к столику',stop,'duet-low');
    }
    function playSolo(){
      message('');intro=caption=true;revealed=false;
      solo={phase:'playing',theirs:Math.floor(Math.random()*3)};draw();
    }
    function draw(){
      if(!room||host.hidden)return;
      const d=solo||table?.duet||{phase:'idle'},active=d.phase!=='idle';
      const peer=d.other==null?null:table.people.find(p=>p.id===d.other);
      const name=peer?modName(peer.name):'Дина';
      // Обновление чата или счётчика стола не должно сбивать фокус и плеер.
      const k=JSON.stringify([room,table?.id,!!table?.duet,!!solo,d.phase,d.round,d.mine,d.tale,
        active?0:d.waiting,name,intro,caption,revealed,peer&&revealed&&table.wants.includes(d.other),
        peer&&revealed&&table.mutual.includes(d.other)]);
      if(key===k)return;
      const focus=panel.contains(document.activeElement);
      key=k;clearInterval(clock);panel.replaceChildren();panel.hidden=false;
      host.classList.toggle('in-duet',active);
      panel.classList.toggle('duet-idle',!active);
      if(!active){
        add('h3','Подыграй мне');
        add('p',d.waiting?'За вашим столом уже ждут напарника.':'Сможете придумать одну историю знакомства без сговора?');
        if(table?.duet)action('duetReady',d.waiting?'Сыграть с гостем стола':'Играть вдвоём',e=>{
          message('');stopping=false;
          if(command('ready')){
            const b=e.currentTarget;b.disabled=true;
            setTimeout(()=>{b.disabled=false;},2400);
          }
        },'duet-main');
        action('duetSolo','Сыграть с Диной',playSolo);
        if(!table)add('small','Чтобы сыграть вдвоём, сядьте за общий стол.');
        return;
      }
      host.querySelector('.ui-sheet-body')?.scrollTo(0,0);
      if(!solo&&d.phase!=='result')timer();
      if(peer){
        const person=add('div',name,'duet-person');
        person.prepend(playerPhotos.button(peer.id,name));
      }
      if(d.phase==='waiting'){
        add('h3','Кто подыграет?');
        add('p','Ждём второго игрока за этим столом. Ему тоже нужно выбрать игру вдвоём. У вас будет по одному тайному ответу.');
        action('duetInvite','Поделиться ссылкой на стол',()=>share(table));
      }else if(d.phase==='result')result(d,name);
      else if(d.mine!=null){
        add('h3','Ответ принят');
        add('p','Ваш ответ — «'+places[d.mine]+'».','duet-quote');
        add('p','Ждём второго ответа. Ваш выбор пока скрыт.');
      }else if(intro){
        add('h3','Сделай вид, что мы знакомы');
        add('p','Дина подсаживается за стол и смотрит кому-то за ваше плечо.','duet-intro');
        add('small',solo?'Вы играете с героиней истории.':'Играете вдвоём. Ответы откроются одновременно и только вам двоим.');
        begin();
      }else{
        add('h3','Где вы познакомились?');
        if(caption)add('p','Дина шепчет «Подыграй мне. Мы все сто лет знакомы, ладно?» За спиной слышится мужской голос. «И где вы познакомились? Давайте вместе. Раз, два…»','duet-quote');
        add('small',solo?'Дина уже выбрала. Теперь ваш ход.':'Выберите один вариант. Ответ увидит только ваш напарник после своего хода.');
        places.forEach((place,i)=>{action('',place,()=>choose(i)).dataset.duetPick=i;});
      }
      if(d.phase!=='result')action('duetCancel',solo?'Пройти мимо':d.phase==='waiting'?'Перестать ждать':'Выйти из раунда',stop,'duet-low');
      if(focus||!document.getElementById('cityTrailerModal')?.open){
        const title=panel.querySelector('h3');title.tabIndex=-1;title.focus({preventScroll:true});
      }
    }
    function sync(next){
      const prev=table?.duet,d=next?.duet;
      table=next;
      if(!d||d.phase==='idle'){
        if(!stopping&&prev&&prev.phase!=='idle'&&next&&!host.hidden){
          message(prev.phase==='playing'?'Раунд завершён. Напарник вышел или время истекло.':'Время вышло. Можно сыграть снова.');
        }
        stopping=false;
      }else if(host.hidden||stopping){
        // Второй игрок мог присоединиться в момент отмены ожидания.
        if(prev?.round!==d.round||!prev||prev.phase==='idle'||prev.phase!==d.phase)stop();
        return;
      }
      if(!solo&&(prev?.round!==d?.round||prev?.phase!==d?.phase)){
        intro=caption=true;revealed=false;
        if(prev?.phase==='playing'&&d?.phase!=='playing'&&window.cityTrailerOpen?.('17'))document.getElementById('cityTrailerModal').close();
      }
      if(d?.remaining!=null)deadline=Date.now()+d.remaining*1000;
      if(d&&d.phase!=='idle')solo=null;
    }
    return {
      sync,
      render(id){
        if(room!==id){reset();room=id;}
        draw();
      },
      hide(){if(!solo)stop();reset();room=null;}
    };
  };
})();
