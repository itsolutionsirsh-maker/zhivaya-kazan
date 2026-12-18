const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../../site',name),'utf8');
function part(name,start,end){
  const src=read('js/'+name+'.js'),i=src.indexOf(start),j=src.indexOf(end,i);
  assert.ok(i>=0&&j>i);
  return src.slice(i,j);
}
function fixture(){
  const panels=[],player={busy:false};
  function panel(id,control,zIndex=20){
    const buttons={};
    const el={id,zIndex,hidden:false,addEventListener(){},closest:()=>el.hidden?el:null,
      querySelector:selectors=>selectors.split(',').map(s=>buttons[s]).find(Boolean)||null};
    if(control)buttons[control]={click(){el.hidden=true;}};
    else for(const s of ['.ui-sheet-close','.ui-sheet-foot .btn','.order-list'])buttons[s]={click(){this.onclick();}};
    return el;
  }
  const document={
    body:{classList:{toggle(){}},append:el=>panels.push(el)},
    getElementById:id=>id==='hud'?{}:panels.find(p=>p.id===id),
    createElement:()=>panel(''),
    querySelector:selector=>selector==='dialog[open]'&&panels.find(p=>p.id==='peerPhotoDialog'&&!p.hidden),
    querySelectorAll:()=>panels
  };
  const window={addEventListener(type,fn,capture){if(type==='keydown'&&capture)this.keydown=fn;}};
  const context=vm.createContext({document,window,player,modals:[],getComputedStyle:p=>p,
    MutationObserver:class{observe(){}},ARENAS:[],BAZAARS:[],HALLS:[],BATHS:[],plusFill(){},hallFill(){}});
  vm.runInContext(part('ui','const closes=','const modals=')+part('ui','function bindDialogs()', 'if(document.readyState')+'bindDialogs();',context);
  vm.runInContext(part('city-plus','function openPlusList(','function mountPlusButtons(')+
    part('halls','function openHallList(','function mountHallButtons('),context);
  function press(options={}){
    const event={key:'Escape',preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...options};
    window.keydown(event);
    return event;
  }
  return {context,document,window,player,panels,panel,press};
}

test('Esc closes lazy venue lists through their own handler and releases movement',()=>{
  const {context,document,player,press}=fixture();
  for(const kind of ['arena','bazaar','bath','show','arena']){
    (['arena','bazaar'].includes(kind)?context.openPlusList:context.openHallList)(kind);
    const el=document.getElementById(kind+'Modal');
    assert.equal(player.busy,true);
    assert.equal(el.hidden,false);
    const event=press();
    assert.ok(event.prevented&&event.stopped);
    assert.ok(el.hidden,kind);
    assert.equal(player.busy,false);
  }
  assert.ok(!press().stopped);
});

test('One Esc closes the top layer only, including a native portrait above a conversation',()=>{
  const {window,panels,panel,press}=fixture();
  const stack=[panel('chatModal','#chatClose'),panel('adminModal','#adminClose',50),
    panel('sceneLook','#sceneLookClose'),panel('peerPhotoDialog','#peerPhotoClose',0)];
  panels.push(...stack);
  press();
  assert.deepEqual(stack.map(p=>p.hidden),[false,false,false,true]);
  press({repeat:true});
  assert.equal(stack[1].hidden,false);
  press();
  assert.deepEqual(stack.map(p=>p.hidden),[false,true,false,true]);
  assert.ok(window.uiCloseDialog());
  assert.deepEqual(stack.map(p=>p.hidden),[false,true,true,true]);
  press();
  assert.ok(stack[0].hidden);
});

test('Esc leaves required choices, busy controls and IME text alone',()=>{
  const {panels,panel,press}=fixture();
  const chat=panel('chatModal','#chatClose');
  panels.push(chat);
  for(const id of ['profileModal','otherDevModal','storyDialog','guardAsk']){
    const required=panel(id,'.ui-sheet-close',300);
    panels.push(required);
    assert.ok(press().stopped);
    assert.ok(!chat.hidden&&!required.hidden);
    panels.pop();
  }
  assert.ok(!press({key:'Enter'}).stopped);
  assert.ok(!press({isComposing:true}).prevented);
  assert.equal(chat.hidden,false);
  chat.querySelector('#chatClose').disabled=true;
  assert.ok(press().stopped);
  assert.equal(chat.hidden,false);
});
