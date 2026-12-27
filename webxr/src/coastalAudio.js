/**
 * Undercurrent Audio Engine:
 * - Heavy outer-reef swell draw & quad fan-spray splashes (Web Audio API)
 * - Built-in 1970s deep surf-dub groove ("Undercurrent" seamless loop)
 * - Clean independent Master Sound ON/OFF and Song ON/OFF toggles
 */
export class CoastalAudio {
  constructor() {
    this._ctx = null;
    this._masterGain = null;
    this._surfGain = null;
    this._surfFilter = null;
    this._splashGain = null;

    this._started = false;
    this._enabled = true;
    this._songEnabled = true;
    this._phase = 0.0;

    this._songEl = null;
    this._setupSongElement();
  }

  _setupSongElement() {
    if (typeof Audio === 'undefined') return;
    this._songEl = new Audio('./undercurrent.mp3');
    this._songEl.loop = true;
    this._songEl.volume = 0.54;
    this._songEl.preload = 'auto';
  }

  _syncSongPlayback() {
    if (!this._songEl) return;
    if (this._started && this._enabled && this._songEnabled) {
      this._songEl.play().catch(() => {});
    } else {
      this._songEl.pause();
    }
  }

  setEnabled(enabled) {
    this._enabled = Boolean(enabled);
    if (this._ctx && this._masterGain) {
      this._masterGain.gain.setTargetAtTime(this._enabled ? 1.0 : 0.0, this._ctx.currentTime, 0.05);
    }
    this._syncSongPlayback();
  }

  setSongEnabled(enabled) {
    this._songEnabled = Boolean(enabled);
    this._syncSongPlayback();
  }

  start() {
    if (this._started) {
      if (this._ctx && this._ctx.state === 'suspended') this._ctx.resume();
      this._syncSongPlayback();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      this._ctx = new AudioCtx();
      const sr = this._ctx.sampleRate;
      const len = sr * 3;
      const buf = this._ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);

      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.12) * 0.65));
      }

      this._masterGain = this._ctx.createGain();
      this._masterGain.gain.value = this._enabled ? 1.0 : 0.0;
      this._masterGain.connect(this._ctx.destination);

      const surfSrc = this._ctx.createBufferSource();
      surfSrc.buffer = buf;
      surfSrc.loop = true;

      this._surfFilter = this._ctx.createBiquadFilter();
      this._surfFilter.type = 'lowpass';
      this._surfFilter.frequency.value = 340;
      this._surfFilter.Q.value = 1.1;

      this._surfGain = this._ctx.createGain();
      this._surfGain.gain.value = 0.11;

      surfSrc.connect(this._surfFilter);
      this._surfFilter.connect(this._surfGain);
      this._surfGain.connect(this._masterGain);
      surfSrc.start();

      const splashSrc = this._ctx.createBufferSource();
      splashSrc.buffer = buf;
      splashSrc.loop = true;
      const splashFilter = this._ctx.createBiquadFilter();
      splashFilter.type = 'bandpass';
      splashFilter.frequency.value = 1050;
      this._splashGain = this._ctx.createGain();
      this._splashGain.gain.value = 0.0;

      splashSrc.connect(splashFilter);
      splashFilter.connect(this._splashGain);
      this._splashGain.connect(this._masterGain);
      splashSrc.start();
    }

    this._started = true;
    this._syncSongPlayback();
  }

  triggerBuoyThud(intensity = 0.9) {
    this.triggerSplash(Math.min(1.0, intensity * 0.95));
    if (!this._ctx || !this._masterGain || !this._enabled) return;
    const now = this._ctx.currentTime;
    const amp = Math.min(0.42, Math.max(0.18, intensity * 0.36));

    // Hollow low-mid steel buoy thud
    const osc1 = this._ctx.createOscillator();
    const g1 = this._ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(148, now);
    osc1.frequency.exponentialRampToValueAtTime(58, now + 0.24);
    g1.gain.setValueAtTime(amp, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc1.connect(g1);
    g1.connect(this._masterGain);
    osc1.start(now);
    osc1.stop(now + 0.27);

    // Subtle resonant metallic clang overtone
    const osc2 = this._ctx.createOscillator();
    const g2 = this._ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(312, now);
    osc2.frequency.exponentialRampToValueAtTime(164, now + 0.18);
    g2.gain.setValueAtTime(amp * 0.38, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc2.connect(g2);
    g2.connect(this._masterGain);
    osc2.start(now);
    osc2.stop(now + 0.20);
  }

  triggerSplash(intensity = 0.5) {
    if (!this._ctx || !this._splashGain || !this._enabled) return;
    const now = this._ctx.currentTime;
    this._splashGain.gain.cancelScheduledValues(now);
    this._splashGain.gain.setValueAtTime(Math.min(0.24, intensity * 0.22), now);
    this._splashGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
  }

  update(delta, speedMps, isRiding) {
    if (!this._ctx || !this._surfGain || !this._surfFilter) return;
    this._phase += delta * 0.42;
    const surfAmp = 0.10 + 0.03 * Math.sin(this._phase) + Math.min(speedMps / 15.0, 1.0) * 0.15 + (isRiding ? 0.07 : 0.0);
    const freq = 290 + speedMps * 62 + (isRiding ? 180 : 0);
    this._surfGain.gain.setTargetAtTime(surfAmp, this._ctx.currentTime, 0.08);
    this._surfFilter.frequency.setTargetAtTime(freq, this._ctx.currentTime, 0.08);
  }
}
