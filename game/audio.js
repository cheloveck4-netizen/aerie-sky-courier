(() => {
  function create() {
    let ctx, output, engine, engineMix, lowEngine, windFilter, windMix, noise, muted=false;
    function open() {
      if(ctx) { ctx.resume().catch(()=>{}); return; }
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio) return;
      ctx=new Audio();
      output=ctx.createGain();
      output.gain.value=muted?0:.46;
      output.connect(ctx.destination);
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
      ctx.resume().catch(()=>{});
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
      engine.frequency.setTargetAtTime(38+p*48,now,.15);
      lowEngine.frequency.setTargetAtTime(22+p*25,now,.14);
      engineMix.gain.setTargetAtTime(active ? .085+p*.073 : 0,now,.13);
      windFilter.frequency.setTargetAtTime(320+s.speed*8+s.storm*300,now,.20);
      windMix.gain.setTargetAtTime(active ? .044+s.speed*.0015+s.storm*.14 : 0,now,.20);
    }
    function mute(value) {
      muted=value;
      if(ctx) output.gain.setTargetAtTime(value?0:.46,ctx.currentTime,.07);
    }
    return {open,update,event,mute};
  }
  window.AerieAudio={create};
})();
