(() => {
  async function renderScore(audio) {
    const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(!Offline) return null;
    const rate=24000, bar=3.4, frames=Math.round(rate*bar*4), loop=frames/rate;
    const studio=new Offline(2,frames*2,rate);
    const wave=partials=>studio.createPeriodicWave(new Float32Array(partials.length),Float32Array.from(partials));
    const pad=wave([0,1,.21,.08,.026,.008]);
    const lead=wave([0,1,.31,.16,.057,.020,.008]);
    const chords=[
      [50,57,64,66],
      [47,54,57,62],
      [43,50,57,59],
      [45,52,59,62],
    ];
    const motif=[
      [.47,66,1.10],[1.82,69,.90],[2.67,64,1.28],
      [4.23,66,1.12],[5.60,62,1.34],
      [7.03,59,.92],[8.15,64,1.04],[9.33,67,1.13],
      [10.80,66,.90],[11.68,64,1.45],[12.72,61,1.22],
    ];
    function voice(shape,note,at,length,level,attack,pan,body) {
      const oscillator=studio.createOscillator(), envelope=studio.createGain();
      const position=studio.createStereoPanner();
      oscillator.setPeriodicWave(shape);
      oscillator.frequency.value=440*Math.pow(2,(note-69)/12);
      position.pan.value=pan;
      envelope.gain.setValueAtTime(.0001,at);
      envelope.gain.linearRampToValueAtTime(level,at+attack);
      envelope.gain.exponentialRampToValueAtTime(level*body,at+attack+(length-attack)*.36);
      envelope.gain.exponentialRampToValueAtTime(.0001,at+length);
      oscillator.connect(envelope).connect(position).connect(studio.destination);
      oscillator.start(at);
      oscillator.stop(at+length);
    }
    for(const start of [0,loop]) {
      chords.forEach((notes,i)=>notes.forEach((note,j)=>{
        voice(pad,note,start+i*bar+j*.077,bar+.9,j===0?.025:.019,.79,[-.14,.28,-.35,.17][j],.74);
      }));
      motif.forEach(([at,note,length],i)=>{
        voice(lead,note,start+at,length,.080,.067,.12*Math.sin(i*.62),.27);
        voice(lead,note,start+at+.34,length*.80,.019,.081,-.37,.22);
      });
    }
    const rendered=await studio.startRendering();
    const buffer=audio.createBuffer(2,frames,rate);
    for(let i=0;i<2;i++) buffer.copyToChannel(rendered.getChannelData(i).subarray(frames),i);
    return buffer;
  }

  function create() {
    let ctx, output, engine, engineMix, lowEngine, windFilter, windMix, noise, musicMix;
    let muted=false, flying=false;
    function resumeAudio() {
      if(ctx && ctx.state!=='running') ctx.resume().catch(()=>{});
    }
    function open() {
      if(ctx) { resumeAudio(); return; }
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio) return;
      ctx=new Audio();
      resumeAudio();
      output=ctx.createGain();
      output.gain.value=muted?0:.46;
      output.connect(ctx.destination);
      musicMix=ctx.createGain();
      musicMix.gain.value=0;
      musicMix.connect(output);
      renderScore(ctx).then(buffer=>{
        if(!buffer) return;
        const music=ctx.createBufferSource();
        music.buffer=buffer;
        music.loop=true;
        music.connect(musicMix);
        music.start();
      }).catch(()=>{});
      const length=ctx.sampleRate*3;
      noise=ctx.createBuffer(1,length,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<length;i++) data[i]=Math.random()*2-1;
      engine=ctx.createOscillator(); engine.type='triangle';
      lowEngine=ctx.createOscillator(); lowEngine.type='sawtooth';
      engineMix=ctx.createGain();engineMix.gain.value=0;
      const engineFilter=ctx.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=230;
      engine.connect(engineFilter);
      lowEngine.connect(engineFilter);
      engineFilter.connect(engineMix).connect(output);
      engine.start();lowEngine.start();
      const air=ctx.createBufferSource();air.buffer=noise;air.loop=true;
      windFilter=ctx.createBiquadFilter();windFilter.type='bandpass';windFilter.Q.value=.49;
      windMix=ctx.createGain();windMix.gain.value=0;
      air.connect(windFilter).connect(windMix).connect(output);
      air.start();
    }
    function tone(hz,when,seconds,volume,type='sine') {
      if(!ctx) return;
      const oscillator=ctx.createOscillator(),gain=ctx.createGain();
      oscillator.type=type;oscillator.frequency.value=hz;
      gain.gain.setValueAtTime(.0001,when);
      gain.gain.exponentialRampToValueAtTime(volume,when+.021);
      gain.gain.exponentialRampToValueAtTime(.0001,when+seconds);
      oscillator.connect(gain).connect(output);
      oscillator.start(when);oscillator.stop(when+seconds+.01);
    }
    function noiseBurst(freq,peak,seconds,delay=0) {
      if(!ctx) return;
      const at=ctx.currentTime+delay,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      source.buffer=noise;source.loop=true;filter.type='lowpass';filter.frequency.value=freq;
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(peak,at+.08);
      gain.gain.exponentialRampToValueAtTime(.0001,at+seconds);
      source.connect(filter).connect(gain).connect(output);
      source.start(at);source.stop(at+seconds+.01);
    }
    function event(name) {
      if(!ctx || !name) return;
      const now=ctx.currentTime;
      if(name==='gate') {
        [523.25,659.25,880].forEach((hz,i)=>tone(hz,now+i*.09,.24,.14));
      } else if(name==='miss') {
        tone(215,now,.26,.125,'triangle');tone(160,now+.12,.29,.12,'triangle');
      } else if(name==='thunder') {
        noiseBurst(135,1.05,2.5,.31);
        tone(41,now+.37,1.8,.22,'triangle');
      } else if(name==='touchdown') {
        noiseBurst(460,.5,.75);tone(83,now,.28,.18);
      } else if(name==='landed') {
        [392,494,587,784].forEach((hz,i)=>tone(hz,now+i*.13,.43,.13));
      } else if(name==='fail') {
        noiseBurst(270,.85,.66);tone(80,now,.51,.19,'triangle');
      }
    }
    function update(s,active) {
      if(!ctx) return;
      const now=ctx.currentTime,p=s.mode==='roll'? .14 : s.power;
      if(flying!==active) {
        flying=active;
        musicMix.gain.setTargetAtTime(flying?.43:0,now,.28);
      }
      engine.frequency.setTargetAtTime(38+p*48,now,.15);
      lowEngine.frequency.setTargetAtTime(22+p*25,now,.14);
      engineMix.gain.setTargetAtTime(active ? .085+p*.073 : 0,now,.13);
      windFilter.frequency.setTargetAtTime(320+s.speed*8+s.storm*300,now,.20);
      windMix.gain.setTargetAtTime(active ? .044+s.speed*.0015+s.storm*.14 : 0,now,.20);
    }
    function mute(value) {
      muted=value;
      if(!ctx) return;
      if(!muted) resumeAudio();
      output.gain.setTargetAtTime(muted?0:.46,ctx.currentTime,.07);
    }
    return {open,update,event,mute};
  }
  window.AerieAudio={create};
})();
