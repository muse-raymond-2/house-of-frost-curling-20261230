// audio.js — procedural WebAudio sound: stone rumble, collision clicks,
// sweeping swish and small UI/score cues. No audio files; everything is
// synthesized from noise buffers and oscillators. The context is created on
// the first user gesture, as browsers require.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.Audio = (function buildAudio() {
  var ctx = null;
  var master = null;
  var muted = false;
  var rumble = null;   // {source, gain, filter} while a stone slides
  var swish = null;    // {source, gain, filter} while sweeping

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    return true;
  }

  function noiseBuffer(seconds) {
    var buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < data.length; i++) {
      // Slightly brown noise: softer and more ice-like than white noise.
      var white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function startLoop(kind) {
    if (!ensureContext()) return null;
    var source = ctx.createBufferSource();
    source.buffer = noiseBuffer(2);
    source.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = kind === 'rumble' ? 'lowpass' : 'bandpass';
    filter.frequency.value = kind === 'rumble' ? 320 : 2400;
    filter.Q.value = kind === 'rumble' ? 0.6 : 0.9;
    var gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter); filter.connect(gain); gain.connect(master);
    source.start();
    return { source: source, gain: gain, filter: filter };
  }

  function stopLoop(loop) {
    if (!loop) return;
    try {
      loop.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      loop.source.stop(ctx.currentTime + 0.25);
    } catch (e) { /* already stopped */ }
  }

  // Called every frame while a stone moves: rumble loudness and pitch follow
  // the stone's speed, so a takeout roars and a draw whispers as it dies.
  function setSlideSpeed(speed) {
    if (speed > 8) {
      if (!rumble) rumble = startLoop('rumble');
      if (rumble) {
        var t = Math.min(1, speed / 430);
        rumble.gain.gain.setTargetAtTime(0.05 + t * 0.22, ctx.currentTime, 0.06);
        rumble.filter.frequency.setTargetAtTime(180 + t * 520, ctx.currentTime, 0.06);
      }
    } else if (rumble) {
      stopLoop(rumble); rumble = null;
    }
  }

  function setSweeping(active) {
    if (active) {
      if (!swish) swish = startLoop('swish');
      if (swish) swish.gain.gain.setTargetAtTime(0.11, ctx.currentTime, 0.04);
    } else if (swish) {
      stopLoop(swish); swish = null;
    }
  }

  // Granite click: a short filtered noise burst plus a woody knock, scaled
  // by impact speed.
  function collision(impact) {
    if (!ensureContext()) return;
    var strength = Math.min(1, impact / 260);
    if (strength < 0.03) return;
    var now = ctx.currentTime;
    var source = ctx.createBufferSource();
    source.buffer = noiseBuffer(0.12);
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1500 + strength * 900;
    filter.Q.value = 2.2;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12 + strength * 0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    source.connect(filter); filter.connect(gain); gain.connect(master);
    source.start(now); source.stop(now + 0.16);

    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210 + strength * 80, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.09);
    var oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(strength * 0.22, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(oscGain); oscGain.connect(master);
    osc.start(now); osc.stop(now + 0.11);
  }

  function tone(freq, at, duration, volume, type) {
    if (!ensureContext()) return;
    var now = ctx.currentTime + at;
    var osc = ctx.createOscillator();
    osc.type = type || 'triangle';
    osc.frequency.value = freq;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain); gain.connect(master);
    osc.start(now); osc.stop(now + duration + 0.05);
  }

  function buttonClick() { tone(660, 0, 0.07, 0.08, 'sine'); }
  function deliverWhoosh() {
    if (!ensureContext()) return;
    var now = ctx.currentTime;
    var source = ctx.createBufferSource();
    source.buffer = noiseBuffer(0.5);
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(500, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.28);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    source.connect(filter); filter.connect(gain); gain.connect(master);
    source.start(now); source.stop(now + 0.5);
  }
  // Two-note chime for scoring an end; a falling pair for conceding one.
  function scoreChime(points) {
    tone(523.25, 0, 0.22, 0.12);
    tone(783.99, 0.13, 0.3, 0.12);
    if (points >= 3) tone(1046.5, 0.26, 0.4, 0.12);
  }
  function blankTone() { tone(392, 0, 0.25, 0.09); tone(329.63, 0.15, 0.3, 0.09); }
  function hogBuzz() { tone(155, 0, 0.32, 0.13, 'square'); }

  function setMuted(value) {
    muted = !!value;
    if (master) master.gain.value = muted ? 0 : 0.9;
    if (muted) { setSweeping(false); }
  }
  function isMuted() { return muted; }

  return {
    ensureContext: ensureContext,
    setSlideSpeed: setSlideSpeed,
    setSweeping: setSweeping,
    collision: collision,
    buttonClick: buttonClick,
    deliverWhoosh: deliverWhoosh,
    scoreChime: scoreChime,
    blankTone: blankTone,
    hogBuzz: hogBuzz,
    setMuted: setMuted,
    isMuted: isMuted,
  };
})();
