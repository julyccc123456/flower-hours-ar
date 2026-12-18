/* 十二花时 · 桂花入笺
 * All cues are generated locally. The clock of AudioContext also times the
 * distant notes so that camera frame-rate changes do not disturb the rhythm.
 */
(function (global) {
  'use strict';

  let ac = null, sink = null, air = null, audible = true, primed = false;
  const live = new Set();
  const floor = 0.00001;
  const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

  function noiseBuffer(seconds, falloff) {
    const a = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
    const samples = a.getChannelData(0);
    // Repeatable soft noise. A short smoothing stage keeps the top end dark.
    let seed = 238979, x = 0;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      x = x * 0.48 + 0.52 * (seed / 2147483648 - 1);
      samples[i] = x * Math.exp(-falloff * i / samples.length);
    }
    return a;
  }

  function unlock() {
    if (!audible) return false;
    try {
      if (!ac || ac.state === 'closed') {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return false;
        ac = new Ctx();
        primed = false;
        sink = ac.createGain();
        sink.gain.value = 0.54;
        const limiter = ac.createDynamicsCompressor();
        limiter.threshold.value = -15;
        limiter.knee.value = 9;
        limiter.ratio.value = 5;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.17;
        sink.connect(limiter);
        limiter.connect(ac.destination);
        air = noiseBuffer(1.85, 0);
      }
      if (ac.state !== 'running' && ac.resume) {
        const res = ac.resume();
        if (res && res.catch) res.catch(() => {});
      }
      if (!primed) {
        const s = ac.createBufferSource();
        s.buffer = ac.createBuffer(1, 1, ac.sampleRate);
        s.connect(sink);
        s.start(0);
        primed = true;
      }
      return true;
    } catch (_) { return false; }
  }

  function stopVoice(v) {
    if (!live.delete(v)) return;
    const now = ac.currentTime;
    v.bus.gain.cancelScheduledValues(now);
    v.bus.gain.setValueAtTime(v.bus.gain.value, now);
    v.bus.gain.linearRampToValueAtTime(0, now + 0.018);
    for (const s of v.nodes) {
      try { s.stop(now + 0.02); } catch (_) {}
    }
  }
  function clear() {
    live.forEach(stopVoice);
  }
  function enable(on) {
    audible = !!on;
    if (!audible) clear();
    else unlock();
    return audible;
  }

  function play(name) {
    if (!audible || !unlock()) return false;
    const start = ac.currentTime + 0.009;
    // Repeating a gesture replaces its own tail, leaving other gestures intact.
    for (const v of live) {
      if (v.name === name || name === 'awaken') stopVoice(v);
    }
    if (live.size >= 5) stopVoice(live.values().next().value);

    const voice = {name, bus: ac.createGain(), nodes: new Set()};
    voice.bus.connect(sink);
    function schedule(s, t, end) {
      voice.nodes.add(s);
      s.onended = () => {
        voice.nodes.delete(s);
        s.disconnect();
        if (!voice.nodes.size) {
          voice.bus.disconnect();
          live.delete(voice);
        }
      };
      s.start(t);
      s.stop(end);
    }

    // A soft transient followed by an exponential decay. Pitch glides end
    // early on individual drops and extend across the whole note on swells.
    function tone(at, f, span, level, attack, to, glide) {
      const t = start + at;
      const osc = ac.createOscillator(), amp = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to, t + (glide || span));
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + attack);
      amp.gain.exponentialRampToValueAtTime(floor, t + span);
      osc.connect(amp);
      amp.connect(voice.bus);
      schedule(osc, t, t + span + 0.01);
    }

    function mist(at, span, f, to, level, attack) {
      const t = start + at;
      const s = ac.createBufferSource(), filter = ac.createBiquadFilter(), amp = ac.createGain();
      s.buffer = air;
      filter.type = 'bandpass';
      filter.Q.value = 0.95;
      filter.frequency.setValueAtTime(f, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + span);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + attack);
      amp.gain.linearRampToValueAtTime(level * 0.65, t + span * 0.75);
      amp.gain.linearRampToValueAtTime(0, t + span);
      s.connect(filter);
      filter.connect(amp);
      amp.connect(voice.bus);
      schedule(s, t, t + span);
    }

    function pluck(at, midi, v, span) {
      const f = hz(midi);
      tone(at, f * 1.012, span, v, 0.009, f, 0.069);
      tone(at, f * 2.001, span * 0.42, v * 0.21, 0.004);
      tone(at, f * 3.008, span * 0.24, v * 0.052, 0.003);
      tone(at + 0.113, f * 0.998, span * 0.75, v * 0.11, 0.028);
    }

    function bowl(at, midi, v, span) {
      const f = hz(midi);
      tone(at, f, span, v, 0.006);
      tone(at, f * 1.006, span * 0.84, v * 0.35, 0.011);
      tone(at, f * 2.71, span * 0.37, v * 0.094, 0.003);
      tone(at, f * 4.15, span * 0.13, v * 0.026, 0.003);
    }

    function drop(at, f, v) {
      tone(at, f * 0.53, 0.205, v, 0.009, f, 0.069);
      tone(at + 0.026, f * 1.21, 0.134, v * 0.22, 0.005, f * 1.91, 0.061);
    }

    function hop(at, v) {
      tone(at, 324, 0.18, v, 0.012, 505, 0.091);
      tone(at + 0.107, 512, 0.25, v * 0.8, 0.017, 838, 0.11);
      pluck(at + 0.292, 74, v * 0.72, 0.48);
    }

    switch (name) {
      case 'dew':
        drop(0, 870, 0.184);
        bowl(0.068, 81, 0.072, 0.91);
        break;
      case 'awaken':
        // D–E–F#–A–B. Ripples, blossom, jade rabbit, ascent, then the cup.
        drop(0, 663, 0.24);
        drop(0.136, 889, 0.09);
        bowl(0.065, 69, 0.126, 1.74);
        pluck(0.35, 62, 0.14, 1.56);
        mist(0.6, 1.49, 450, 2010, 0.118, 0.58);
        pluck(0.95, 66, 0.137, 1.47);
        pluck(1.23, 69, 0.116, 1.21);
        pluck(1.7, 71, 0.113, 1.38);
        tone(1.84, hz(62), 2.4, 0.065, 0.59, hz(62) * 1.004);
        tone(1.86, hz(69), 2.34, 0.048, 0.61);
        bowl(2.29, 78, 0.125, 1.57);
        bowl(2.45, 81, 0.072, 1.18);
        bowl(2.7, 76, 0.064, 1.07);
        hop(3.35, 0.11);
        mist(3.83, 1.4, 555, 1650, 0.076, 0.57);
        pluck(4.13, 59, 0.138, 1.53);
        pluck(4.25, 66, 0.103, 1.31);
        pluck(4.48, 69, 0.132, 1.28);
        pluck(4.74, 76, 0.095, 1.21);
        bowl(5.03, 78, 0.084, 1.09);
        pluck(5.56, 62, 0.15, 1.25);
        bowl(5.61, 74, 0.123, 1.42);
        break;
      case 'heart':
        pluck(0, 74, 0.14, 0.65);
        bowl(0.091, 78, 0.101, 0.97);
        break;
      case 'rabbit':
        hop(0, 0.16);
        break;
      case 'tea':
        pluck(0.13, 66, 0.086, 0.85);
        bowl(0.51, 74, 0.067, 0.81);
        mist(0.71, 1.55, 1310, 2470, 0.218, 0.133);
        mist(0.717, 1.45, 337, 813, 0.272, 0.156);
        for (let i = 0; i < 25; ++i) {
          const f = 435 + 15.9 * i + 185 * Math.sin(i * 14.38);
          drop(0.73 + 0.055 * i + 0.012 * Math.sin(i * 8.9), f,
            0.04 + 0.012 * Math.cos(i * 5.414));
        }
        drop(2.16, 851, 0.079);
        bowl(2.77, 71, 0.11, 1.23);
        pluck(2.944, 74, 0.095, 1.54);
        bowl(4.62, 69, 0.062, 0.72);
        break;
      case 'photo':
        mist(0, 0.055, 730, 2360, 0.204, 0.002);
        mist(0.069, 0.066, 2310, 620, 0.195, 0.005);
        bowl(0.084, 81, 0.051, 0.48);
        break;
      case 'tap':
        pluck(0, 71, 0.081, 0.42);
        break;
      default:
        voice.bus.disconnect();
        return false;
    }
    live.add(voice);
    return true;
  }

  global.Chime = { unlock, enable, play, clear };
})(window);
