'use strict';

const SOUND_NAMES = ['rain', 'cafe', 'forest', 'keyboard'];

/** 纯 Web Audio 生成环境声：无外部音频文件，支持 2–3 声源混合、独立音量与淡入淡出。 */
class AmbientAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sounds = new Map();
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      this.ctx = new AudioContextClass();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }

  clamp(value) {
    return Math.max(0, Math.min(1, Number(value) || 0));
  }

  makeNoiseBuffer(kind = 'white', seconds = 3) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (kind === 'brown') {
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.022 * white) / 1.022;
        data[i] = last * 3.2;
      }
    } else {
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  noiseSource(kind = 'white') {
    const source = this.ctx.createBufferSource();
    source.buffer = this.makeNoiseBuffer(kind);
    source.loop = true;
    return source;
  }

  createRain(destination, stopped) {
    const nodes = [];
    const white = this.noiseSource('white');
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1350;
    band.Q.value = 0.55;
    white.connect(band).connect(destination);

    const rumble = this.noiseSource('brown');
    const low = this.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 260;
    rumble.connect(low).connect(destination);

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0.035;
    lfo.connect(lfoDepth).connect(band.frequency);

    white.start();
    rumble.start();
    lfo.start();
    nodes.push(white, rumble, lfo);
    return () => nodes.forEach((node) => {
      try { node.stop(); } catch (_) { /* already stopped */ }
      try { node.disconnect(); } catch (_) { /* already disconnected */ }
    });
  }

  createCafe(destination, stopped) {
    const nodes = [];
    const murmur = this.noiseSource('brown');
    const low = this.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 820;
    murmur.connect(low).connect(destination);

    const hum = this.ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 86;
    const humGain = this.ctx.createGain();
    humGain.gain.value = 0.03;
    hum.connect(humGain).connect(destination);

    murmur.start();
    hum.start();
    nodes.push(murmur, hum);

    const clink = () => {
      if (stopped()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1100 + Math.random() * 700, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.14, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      osc.connect(env).connect(destination);
      osc.start(now);
      osc.stop(now + 0.22);
      this._cafeTimer = window.setTimeout(clink, 4200 + Math.random() * 7000);
    };
    this._cafeTimer = window.setTimeout(clink, 2600);

    return () => {
      nodes.forEach((node) => {
        try { node.stop(); } catch (_) { /* already stopped */ }
        try { node.disconnect(); } catch (_) { /* already disconnected */ }
      });
      window.clearTimeout(this._cafeTimer);
    };
  }

  createForest(destination, stopped) {
    const nodes = [];
    const wind = this.noiseSource('brown');
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 620;
    band.Q.value = 0.4;
    wind.connect(band).connect(destination);
    wind.start();
    nodes.push(wind);

    const chirp = () => {
      if (stopped()) return;
      const now = this.ctx.currentTime;
      const count = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < count; i += 1) {
        const start = now + i * 0.16;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const base = 1750 + Math.random() * 700;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, start);
        osc.frequency.exponentialRampToValueAtTime(base * 1.28, start + 0.06);
        osc.frequency.exponentialRampToValueAtTime(base * 0.92, start + 0.13);
        env.gain.setValueAtTime(0.0001, start);
        env.gain.exponentialRampToValueAtTime(0.11, start + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
        osc.connect(env).connect(destination);
        osc.start(start);
        osc.stop(start + 0.15);
      }
      this._forestTimer = window.setTimeout(chirp, 2800 + Math.random() * 5200);
    };
    this._forestTimer = window.setTimeout(chirp, 1400);

    return () => {
      nodes.forEach((node) => {
        try { node.stop(); } catch (_) { /* already stopped */ }
        try { node.disconnect(); } catch (_) { /* already disconnected */ }
      });
      window.clearTimeout(this._forestTimer);
    };
  }

  createKeyboard(destination, stopped) {
    const click = () => {
      if (stopped()) return;
      const now = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      source.buffer = this.makeNoiseBuffer('white', 0.04);
      const high = this.ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 1600;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.18, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      source.connect(high).connect(env).connect(destination);
      source.start(now);
      source.stop(now + 0.05);
      this._keyboardTimer = window.setTimeout(click, 150 + Math.random() * 460);
    };
    this._keyboardTimer = window.setTimeout(click, 300);
    return () => window.clearTimeout(this._keyboardTimer);
  }

  rampGain(gain, target, seconds) {
    if (!this.ctx || !gain) return;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + Math.max(0.01, seconds));
    if (target <= 0.0001) {
      gain.gain.setValueAtTime(0, now + Math.max(0.02, seconds));
    }
  }

  setMix(mix = {}, fadeSeconds = 0.6) {
    if (!this.ensureContext()) return;
    const fade = Math.max(0.01, Number(fadeSeconds) || 0.6);
    SOUND_NAMES.forEach((name) => {
      const target = this.clamp(mix[name]);
      const existing = this.sounds.get(name);
      if (target > 0 && !existing) {
        const gain = this.ctx.createGain();
        gain.gain.value = 0.0001;
        gain.connect(this.master);
        const factories = {
          rain: this.createRain,
          cafe: this.createCafe,
          forest: this.createForest,
          keyboard: this.createKeyboard,
        };
        const token = Math.random().toString(36).slice(2);
        let live = true;
        const stop = factories[name].call(this, gain, () => !live);
        const entry = { gain, stop, token, timer: null };
        this.sounds.set(name, entry);
        this.rampGain(gain, target, fade);
        return;
      }
      if (target > 0 && existing) {
        if (existing.timer) clearTimeout(existing.timer);
        existing.timer = null;
        this.rampGain(existing.gain, target, fade);
        return;
      }
      if (target <= 0 && existing) {
        this.rampGain(existing.gain, 0, fade);
        const token = existing.token;
        existing.timer = window.setTimeout(() => {
          const current = this.sounds.get(name);
          if (!current || current.token !== token) return;
          current.stop();
          try { current.gain.disconnect(); } catch (_) { /* already disconnected */ }
          this.sounds.delete(name);
        }, fade * 1000 + 60);
      }
    });
  }

  fadeIn(mix = {}, seconds = 0.8) {
    this.setMix(mix, seconds);
  }

  fadeOutAll(seconds = 0.6) {
    this.setMix({ rain: 0, cafe: 0, forest: 0, keyboard: 0 }, seconds);
  }

  stopAll() {
    this.sounds.forEach((entry) => {
      if (entry.timer) clearTimeout(entry.timer);
      entry.stop();
      try { entry.gain.disconnect(); } catch (_) { /* already disconnected */ }
    });
    this.sounds.clear();
  }

  playChime() {
    if (!this.ensureContext()) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, index) => {
      const start = now + index * 0.13;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);
      osc.connect(env).connect(this.master);
      osc.start(start);
      osc.stop(start + 0.75);
    });
  }
}

window.AmbientAudio = AmbientAudio;
