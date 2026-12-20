(() => {
  const {route,runway,clamp,newFlight,step,score}=AerieFlight;
  const byId=(id)=>document.getElementById(id);
  const el=Object.fromEntries(['flight','world','rose','course','touch-route','callout','speed','altitude','fuel','tank',
    'leg','weather','location','gates','radar','target','distance','instruction','trim','approach','pause','sound',
    'overlay','pause-panel','resume-flight','exit-flight','eyebrow','title','briefing','report','launch','help','precipitation'].map(id=>[id,byId(id)]));
  const radar=el.radar.getContext('2d');
  const audio=AerieAudio.create();
  const keys=new Set(), touchButtons=new Map(), coarse=matchMedia('(pointer:coarse)');
  const touch={id:null,startX:0,startY:0,radius:1,x:0,y:0};
  const pointer={active:false,x:0,y:0,brake:false,power:0};
  let touchSteering=null;
  const cards=['Ember Canyon','Squall Passage','Saltwake Island'];
  let world, flight=newFlight(), status='brief', muted=false, prev=performance.now(), accumulator=0, flash=0, nextThunder=0, hudAt=-Infinity;

  function modal(mode) {
    status=mode;
    el.flight.dataset.phase=mode;
    const paused=mode==='pause';
    el.overlay.hidden=mode==='flying'||paused;
    el['pause-panel'].hidden=!paused;
    el.pause.setAttribute('aria-pressed',String(paused));
    el.pause.setAttribute('aria-label',paused?'Resume flight':'Pause flight');
    el.pause.textContent=paused?'▶':'Ⅱ';
    if(paused) {
      el['resume-flight'].focus({preventScroll:true});
      return;
    }
    if(mode==='flying') {
      el.launch.blur();
      return;
    }
    const result=score(flight);
    const messages={
      brief:['AERIE AIR SERVICE · FLIGHT 07','Sky Courier','Carry the mail through Ember Canyon and a coastal squall. Put it down on Saltwake Island before the fuel runs out.','Begin flight'],
      failed:['SORTIE INTERRUPTED','Mail undelivered',flight.fault,'Retry flight'],
      landed:['MAIL DELIVERED · SALTWAKE',result.rank+' RATING','Aircraft stopped. Dispatch has received the mail.','Fly again'],
    };
    const [label,title,description,button]=messages[mode];
    el.eyebrow.textContent=label;
    el.title.textContent=title;
    el.briefing.textContent=description;
    el.launch.firstChild.textContent=button+' ';
    el.help.hidden=mode==='landed'||mode==='failed';
    el.report.textContent=mode==='landed' ?
      result.total+' / 100 POINTS\n'+result.cleared+'/7 GATES · '+result.clean+' CLEAN\n'+
      flight.touchdown.sink.toFixed(1)+' M/S TOUCHDOWN · '+Math.round(flight.fuel*100)+'% FUEL' :
      mode==='failed'?result.cleared+'/7 GATES · '+result.clean+' CLEAN':'';
  }

  function resetFlight() {
    flight=newFlight();
    accumulator=0;
    flash=0;
    nextThunder=0;
  }
  function begin() {
    if(!world||status==='flying'||status==='pause') return;
    audio.open();
    resetFlight();
    prev=performance.now();
    modal('flying');
  }
  function resumeFlight() {
    if(status!=='pause') return;
    audio.open();
    prev=performance.now();
    modal('flying');
  }
  function togglePause() {
    if(status==='pause') resumeFlight();
    else if(status==='flying') {
      releaseControls();
      modal('pause');
    }
  }
  function exitFlight() {
    if(status!=='pause') return;
    resetFlight();
    modal('brief');
  }
  el.flight.addEventListener('pointerup',e=>{
    if(!e.isTrusted||!world) return;
    const starting=e.pointerType==='touch'&&el.launch.contains(e.target)&&!el.overlay.hidden;
    const resuming=status==='pause'&&(el['resume-flight'].contains(e.target)||el.pause.contains(e.target));
    if(starting||resuming||status==='flying') audio.open();
  },true);
  el.launch.addEventListener('pointerdown',e=>{touchSteering=e.pointerType==='touch';});
  el.launch.addEventListener('click',begin);
  el['resume-flight'].addEventListener('click',resumeFlight);
  el['exit-flight'].addEventListener('click',exitFlight);
  el.pause.addEventListener('click',togglePause);
  el.sound.addEventListener('click',()=>{
    muted=!muted;
    audio.mute(muted);
    el.sound.setAttribute('aria-pressed',String(muted));
    el.sound.setAttribute('aria-label',muted?'Unmute audio':'Mute audio');
    el.sound.textContent=muted?'×':'♫';
  });
  const controlKeys=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyQ','KeyE','Space']);
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape'&&!e.repeat) { togglePause(); return; }
    if(status!=='flying'||!controlKeys.has(e.code)) return;
    e.preventDefault();
    if(e.isTrusted) audio.open();
    touchSteering=false;
    keys.add(e.code);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',releaseControls);

  function steeringAxis(value) {
    const magnitude=Math.max(0,Math.abs(value)-.047)/.953;
    return Math.sign(value)*Math.min(1,magnitude);
  }
  el.world.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||status!=='flying') return;
    touchSteering=false;
    pointer.active=true;
    pointer.x=steeringAxis((e.clientX-window.innerWidth/2)/Math.min(window.innerWidth*.29,280));
    pointer.y=steeringAxis((window.innerHeight/2-e.clientY)/Math.min(window.innerHeight*.32,180));
  });
  el.world.addEventListener('pointerleave',()=>{pointer.active=false;pointer.brake=false;});
  el.world.addEventListener('contextmenu',e=>e.preventDefault());
  el.world.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===2) pointer.brake=true;});
  window.addEventListener('pointerup',e=>{if(e.button===2) pointer.brake=false;});
  el.world.addEventListener('wheel',e=>{
    if(status!=='flying') return;
    e.preventDefault();
    pointer.power=clamp(pointer.power-Math.sign(e.deltaY)*.045,-.18,.18);
  },{passive:false});

  function steerTouch(e) {
    const dx=e.clientX-touch.startX,dy=e.clientY-touch.startY;
    const distance=Math.hypot(dx,dy),radius=touch.radius;
    const gain=distance<=2?0:Math.min(1,(distance-2)/(radius-2))/distance;
    touch.x=dx*gain;
    touch.y=-dy*gain;
  }
  function neutralTouch() {
    touch.id=null;
    touch.x=0;
    touch.y=0;
  }
  function releaseControls() {
    keys.clear();
    touchButtons.clear();
    pointer.active=false;
    pointer.brake=false;
    pointer.power=0;
    const id=touch.id;
    neutralTouch();
    if(id!==null&&el.world.hasPointerCapture(id)) el.world.releasePointerCapture(id);
  }
  el.world.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch'||touch.id!==null||status!=='flying') return;
    e.preventDefault();
    touchSteering=true;
    pointer.active=false;
    touch.id=e.pointerId;
    touch.startX=e.clientX;
    touch.startY=e.clientY;
    touch.radius=window.innerHeight<=500?22.68:28.8;
    el.world.setPointerCapture(e.pointerId);
    steerTouch(e);
  });
  el.world.addEventListener('pointermove',e=>{if(touch.id===e.pointerId) steerTouch(e);});
  function endTouch(e) {
    if(touch.id===e.pointerId) neutralTouch();
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(name=>el.world.addEventListener(name,endTouch));
  document.querySelectorAll('[data-key]').forEach(button=>{
    button.addEventListener('pointerdown',e=>{
      if(status!=='flying') return;
      e.preventDefault();
      touchSteering=true;
      pointer.active=false;
      button.setPointerCapture(e.pointerId);
      touchButtons.set(e.pointerId,button.dataset.key);
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture']) {
      button.addEventListener(name,e=>touchButtons.delete(e.pointerId));
    }
  });

  function down(code) {
    if(keys.has(code)) return true;
    for(const held of touchButtons.values()) if(held===code) return true;
    return false;
  }
  function input() {
    const signed=(positive,negative)=>Number(positive)-Number(negative);
    const bank=signed(keys.has('KeyD')||keys.has('ArrowRight'),keys.has('KeyA')||keys.has('ArrowLeft'));
    const pitch=signed(keys.has('KeyW')||keys.has('ArrowUp'),keys.has('KeyS')||keys.has('ArrowDown'));
    const mouse=pointer.active;
    if(pointer.power) {
      flight.power=clamp(flight.power+pointer.power,0,1);
      pointer.power=0;
    }
    return {
      bank:bank||(touch.id!==null?touch.x:mouse?pointer.x:0),
      pitch:pitch||(touch.id!==null?touch.y:mouse?pointer.y:0),
      power:signed(down('KeyE'),down('KeyQ')),
      brake:down('Space')||pointer.brake,
    };
  }
  function radarDraw(s) {
    const w=el.radar.width,h=el.radar.height,cx=w/2,cy=h-17;
    radar.clearRect(0,0,w,h);
    radar.fillStyle='#061820';radar.fillRect(0,0,w,h);
    radar.strokeStyle='#7edacf38';
    radar.lineWidth=1;
    for(const r of [25,49,74,99]){
      radar.beginPath();radar.arc(cx,cy,r,Math.PI,0);radar.stroke();
    }
    radar.beginPath();radar.moveTo(cx,0);radar.lineTo(cx,h);radar.stroke();
    radar.beginPath();radar.moveTo(0,cy);radar.lineTo(w,cy);radar.stroke();
    const points=route.slice(s.gate).map(g=>({...g})).concat([{x:0,z:runway.start},{x:0,z:runway.end}]);
    radar.setLineDash([5,4]);radar.strokeStyle='#7ce8c98c';
    radar.beginPath();radar.moveTo(cx,cy);
    const plotted=[];
    for(const point of points){
      if(point.z<s.z-30) continue;
      const x=clamp(cx+(point.x-s.x)*.59,6,w-6),y=cy-clamp((point.z-s.z)*.106,0,cy-8);
      radar.lineTo(x,y);plotted.push([x,y]);
      if(y<=8) break;
    }
    radar.stroke();radar.setLineDash([]);
    for(let i=0;i<plotted.length;i++){
      const [x,y]=plotted[i];
      radar.beginPath();radar.arc(x,y,i===0?4.7:3.1,0,Math.PI*2);
      radar.fillStyle=i===0?'#ffd18d':'#65eac9';radar.fill();
    }
    radar.fillStyle='#fff5dd';
    radar.beginPath();radar.moveTo(cx,cy-6);radar.lineTo(cx-4.5,cy+4);radar.lineTo(cx+4.5,cy+4);radar.fill();
  }
  const ticks=Array.from({length:17},()=>{
    const span=document.createElement('span');
    el.rose.append(span);
    return span;
  });
  const gateBars=route.map(()=>{
    const span=document.createElement('span');
    el.gates.append(span);
    return span;
  });

  function approach(s,upcoming) {
    const remaining=runway.start-s.z;
    const visible=!upcoming&&s.mode==='air'&&remaining<410&&remaining>-78;
    el.approach.hidden=!visible;
    if(!visible) return;
    const reference=Math.max(runway.elevation+3.2,runway.elevation+9.6+remaining*.079);
    const tolerance=4+Math.max(0,remaining)*.011;
    const error=s.y-reference;
    const high=error>tolerance, low=error<-tolerance;
    el.approach.textContent=high?'↓ HIGH ON GLIDE':low?'↑ LOW ON GLIDE':'◆ ON GLIDE';
    el.approach.dataset.path=high||low?'correct':'on';
  }

  function directionCue(s,gate) {
    const rolling=s.mode==='roll';
    const z=gate?.z??(rolling?runway.end:runway.start);
    const dx=(gate?.x??runway.x)-s.x, dz=Math.max(0,z-s.z);
    const aimAhead=gate?Math.max(1,dz):Math.max(55,dz);
    const offset=Math.atan2(dx,aimAhead)*180/Math.PI-s.heading;
    const arrow=offset<-7?'←':offset>7?'→':'↑';
    const label=gate?'GATE 0'+(s.gate+1):rolling?'RUNWAY END':'RWY 36';
    el['touch-route'].textContent=arrow+' '+label+' · '+Math.round(Math.hypot(dx,dz))+' M';
  }

  function drawHUD(s) {
    const leg=s.z<1280?0:s.z<2225?1:2;
    const upcoming=route[s.gate];
    const heading=(Math.round(s.heading)+360)%360;
    const compassWidth=el.rose.parentElement.clientWidth;
    const spacing=Math.max(23,compassWidth/8);
    const base=Math.floor(s.heading/10);
    for(let i=0;i<ticks.length;i++){
      const raw=(base+i-8)*10,n=(raw+360)%360;
      ticks[i].style.left=((raw-s.heading)/10*spacing)+'px';
      ticks[i].textContent=n%90===0?['N','E','S','W'][n/90]:String(n).padStart(3,'0');
    }
    el.course.textContent=String(heading).padStart(3,'0')+'°';
    el.callout.textContent=s.t<s.noticeUntil?s.notice:'';
    el.speed.textContent=String(Math.round(s.speed*1.94384)).padStart(3,'0');
    el.altitude.textContent=String(Math.round(s.y*3.28084)).padStart(3,'0');
    el.fuel.textContent=Math.round(s.fuel*100)+'%';
    el.tank.value=s.fuel;
    el.leg.textContent='LEG 0'+(leg+1)+' / 03';
    el.location.textContent=cards[leg];
    el.weather.textContent=leg===1?'WIND '+Math.round(s.wind*1.944)+' KT →':leg===2?'RWY 36':'VFR';
    el.target.textContent=upcoming?'GATE 0'+(s.gate+1):s.mode==='roll'?'ROLL OUT':'RUNWAY 36';
    el.distance.textContent=Math.max(0,Math.round((s.mode==='roll'?runway.end:upcoming?.z??runway.start)-s.z))+' M';
    gateBars.forEach((bar,i)=>{bar.className=i===s.gate?'next':i<s.gate?(s.results[i]?'hit':'miss'):'';});
    if(s.mode==='roll') el.instruction.textContent='Hold brake · keep the centerline';
    else if(upcoming) el.instruction.textContent=leg===1?'Counter the right crosswind · fly the gate centers':'Fly through the illuminated gates';
    else if(s.z<runway.start-30) el.instruction.textContent='Line up · reduce power and descend';
    else el.instruction.textContent=s.y>17?'Keep the runway centerline':'Level wings · ease back to flare';
    approach(s,upcoming);
    el.trim.textContent=s.mode==='roll'?'WHEELS DOWN · BRAKE':('PWR '+Math.round(s.power*100)+'%'+(s.z>2260?' · GEAR DOWN':''));
    if(coarse.matches) directionCue(s,upcoming);
    else radarDraw(s);
    Object.assign(el.flight.dataset,{phase:status,leg:String(leg),gate:String(s.gate),mode:s.mode,
      x:s.x.toFixed(2),y:s.y.toFixed(2),z:s.z.toFixed(2),vx:s.dx.toFixed(2),vy:s.dy.toFixed(2),
      wind:s.wind.toFixed(2),power:s.power.toFixed(3)});
  }

  function frame(now) {
    const frameMs=now-prev;
    const elapsed=Math.min(.07,frameMs/1000);
    prev=now;
    if(status==='flying') {
      accumulator+=elapsed;
      const controls=input();
      while(accumulator>=1/120 && status==='flying'){
        accumulator-=1/120;
        const event=step(flight,controls,1/120);
        audio.event(event);
        if(flight.storm>.72 && flight.t>=nextThunder) {
          flash=.83;
          nextThunder=flight.t+3.9+Math.sin(flight.t*1.9);
          audio.event('thunder');
        }
        flash=Math.max(0,flash-2.25/120);
        if(event==='landed'||event==='fail') modal(event==='landed'?'landed':'failed');
      }
    }
    audio.update(flight,status==='flying');
    el.precipitation.style.opacity=String(Math.min(.16,flash*.18));
    world.draw(flight,flash,frameMs,status==='flying',touchSteering??coarse.matches);
    if(now-hudAt>=30 || status!==el.flight.dataset.phase) {
      hudAt=now;
      drawHUD(flight);
    }
    requestAnimationFrame(frame);
  }
  try {
    world=AerieScenery.buildWorld(el.world);
    modal('brief');
    requestAnimationFrame(frame);
  } catch(error) {
    el.title.textContent='WebGL unavailable';
    el.briefing.textContent='Open AERIE in Chrome with graphics acceleration enabled.';
    el.launch.disabled=true;
    el.help.hidden=true;
    console.error(error);
  }
})();
