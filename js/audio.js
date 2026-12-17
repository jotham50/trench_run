// Synthesised sound effects (WebAudio). No sample files needed.
const Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null, engine = null, muted = false;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Engine: two detuned saws through a low-pass filter.
    const g = ctx.createGain(); g.gain.value = 0;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 4;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 55.7;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(master);
    o1.start(); o2.start();
    engine = { g, f, o1, o2 };
  }

  function env(node, t, a, peak, dec) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  function tone(type, f0, f1, dur, vol) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, 0.005, vol, dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, vol, fStart, fEnd, type = 'lowpass') {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type;
    f.frequency.setValueAtTime(fStart, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd), t + dur);
    const g = ctx.createGain();
    env(g, t, 0.01, vol, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  return {
    init,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    laser() { tone('square', 1400 + Math.random() * 200, 260, 0.12, 0.12); },
    enemyShot() { tone('sawtooth', 420, 120, 0.22, 0.07); },
    torpedo() { tone('triangle', 180, 900, 0.5, 0.25); noise(0.5, 0.15, 3000, 400, 'bandpass'); },
    hit() { noise(0.12, 0.25, 4000, 800, 'highpass'); },
    explode(size = 1) { noise(0.5 + size * 0.5, 0.35 + size * 0.2, 1800, 60); tone('sine', 90, 30, 0.4 + size * 0.3, 0.3); },
    bigBoom() { noise(3.5, 0.9, 2500, 30); tone('sine', 70, 18, 3, 0.7); },
    damage() { noise(0.35, 0.5, 900, 100); tone('square', 160, 60, 0.3, 0.15); },
    alarm() { tone('square', 880, 880, 0.12, 0.08); setTimeout(() => tone('square', 660, 660, 0.12, 0.08), 150); },
    lock() { tone('sine', 1760, 1760, 0.06, 0.08); },
    engine(speed, on) {
      if (!engine) return;
      const t = ctx.currentTime;
      engine.g.gain.setTargetAtTime(on && !muted ? 0.08 : 0, t, 0.2);
      engine.o1.frequency.setTargetAtTime(40 + speed * 0.35, t, 0.3);
      engine.o2.frequency.setTargetAtTime(40.6 + speed * 0.35, t, 0.3);
      engine.f.frequency.setTargetAtTime(200 + speed * 3, t, 0.3);
    },
  };
})();
