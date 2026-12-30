(function () {
  'use strict';
  window.Tempo = window.Tempo || {};

  const EQ_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

  class AudioEngine {
    constructor() {
      this.el = null;
      this.ctx = null;
      this.sourceNode = null;
      this.useWebAudio = false;
      this.eqFreqs = EQ_FREQS;
      this.eqNodes = [];
      this.impulses = {};
      this.rate = 1;
      this.preservePitch = true;
      this.userVolume = 1;
      this.fadeMult = 1;
      this.ab = { a: null, b: null };
      this.corsCache = new Map();
      this.fx = {
        preamp: 0,
        eqEnabled: true,
        eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        bassBoost: 0,
        reverb: 0,
        reverbType: 'hall',
        balance: 0,
        bypass: false
      };
      this.handlers = {
        onPlayState: null,
        onTime: null,
        onEnded: null,
        onLoadedMeta: null,
        onError: null
      };
      this.currentSrc = '';
      this.isLive = false;
    }

    ensureContext() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        const ctx = new AC({ latencyHint: 'playback' });
        this.ctx = ctx;

        this.preamp = ctx.createGain();
        this.eqNodes = EQ_FREQS.map((f, i) => {
          const bq = ctx.createBiquadFilter();
          bq.type = 'peaking';
          bq.frequency.value = f;
          bq.Q.value = 1.4;
          bq.gain.value = 0;
          return bq;
        });
        this.bass = ctx.createBiquadFilter();
        this.bass.type = 'lowshelf';
        this.bass.frequency.value = 110;
        this.bass.gain.value = 0;

        this.panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

        this.dry = ctx.createGain();
        this.convolver = ctx.createConvolver();
        this.wet = ctx.createGain();
        this.master = ctx.createGain();
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.82;

        let prev = this.preamp;
        this.eqNodes.forEach((node) => { prev.connect(node); prev = node; });
        prev.connect(this.bass);
        if (this.panner) {
          this.bass.connect(this.panner);
          this.panner.connect(this.dry);
          this.panner.connect(this.convolver);
        } else {
          this.bass.connect(this.dry);
          this.bass.connect(this.convolver);
        }
        this.convolver.buffer = this.getImpulse(this.fx.reverbType);
        this.convolver.connect(this.wet);
        this.dry.connect(this.master);
        this.wet.connect(this.master);
        this.master.connect(this.analyser);
        this.analyser.connect(ctx.destination);

        this.applyFX(this.fx);
        this._applyGain();
      } catch (e) {
        console.warn('AudioContext init failed', e);
        this.ctx = null;
      }
      return this.ctx;
    }

    unlock() {
      try {
        const ctx = this.ensureContext();
        if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
        if (ctx) {
          const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
          const s = ctx.createBufferSource();
          s.buffer = buf;
          s.connect(ctx.destination);
          s.start(0);
        }
      } catch (e) {}
      if (this.el) {
        this._applyRateTo(this.el);
      }
    }

    getImpulse(type) {
      if (this.impulses[type]) return this.impulses[type];
      const ctx = this.ctx;
      if (!ctx) return null;
      const presets = {
        room: { dur: 0.9, decay: 3.0, lp: 0.25 },
        hall: { dur: 2.4, decay: 2.7, lp: 0.18 },
        cathedral: { dur: 4.4, decay: 3.0, lp: 0.12 },
        cosmos: { dur: 6.8, decay: 1.9, lp: 0.2 }
      };
      const p = presets[type] || presets.hall;
      const len = Math.floor(ctx.sampleRate * p.dur);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        let lpState = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const white = Math.random() * 2 - 1;
          lpState += p.lp * (white - lpState);
          let v = lpState * Math.pow(1 - t, p.decay);
          if (type === 'cosmos' && i % Math.floor(ctx.sampleRate * 0.31) < 600) v *= 2.5;
          data[i] = v * (i < 400 ? i / 400 : 1);
        }
      }
      this.impulses[type] = buf;
      return buf;
    }

    _applyFXParams(fxOverride) {
      const ctx = this.ctx;
      if (!ctx || !this.preamp) return;
      const fx = fxOverride || this.fx;
      const now = ctx.currentTime;
      const b = fx.bypass;
      const t = (param, val) => param.setTargetAtTime(val, now, 0.025);

      t(this.preamp.gain, Math.pow(10, (b ? 0 : fx.preamp) / 20));
      this.eqNodes.forEach((node, i) => {
        const target = (b || !fx.eqEnabled) ? 0 : Math.max(-15, Math.min(15, fx.eq[i] || 0));
        t(node.gain, target);
      });
      t(this.bass.gain, b ? 0 : (fx.bassBoost || 0));
      if (this.panner) t(this.panner.pan, b ? 0 : (fx.balance || 0));
      const w = b ? 0 : Math.max(0, Math.min(1, (fx.reverb || 0) / 100));
      t(this.dry.gain, Math.cos(w * Math.PI / 2));
      t(this.wet.gain, Math.sin(w * Math.PI / 2) * 1.05);
    }

    applyFX(fx) {
      if (fx) this.fx = Object.assign(this.fx, fx);
      if (!this.fx.bypass && this.fx.reverbType) {
        const imp = this.getImpulse(this.fx.reverbType);
        if (this.convolver && imp && this.convolver.buffer !== imp) this.convolver.buffer = imp;
      }
      if (this.ctx) this._applyFXParams();
    }

    _applyGain() {
      const val = Math.max(0, Math.min(1, this.userVolume * this.fadeMult));
      if (this.useWebAudio && this.master && this.ctx) {
        this.master.gain.setTargetAtTime(val, this.ctx.currentTime, 0.03);
        if (this.el) this.el.volume = 1;
      } else if (this.el) {
        try { this.el.volume = val; } catch (e) {}
      }
    }

    setVolume(v) {
      this.userVolume = Math.max(0, Math.min(1, v));
      this._applyGain();
    }

    setFadeMultiplier(m) {
      this.fadeMult = Math.max(0, Math.min(1, m));
      this._applyGain();
    }

    async checkCors(url) {
      if (!url) return false;
      if (/^(blob:|data:)/.test(url)) return true;
      if (url.startsWith(location.origin + '/') || url.startsWith('./') || url.startsWith('/')) return true;
      if (this.corsCache.has(url)) return this.corsCache.get(url);
      let result = false;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        const res = await fetch(url, {
          method: 'GET',
          headers: { Range: 'bytes=0-1' },
          mode: 'cors',
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (res.body && res.body.cancel) {
          try { await res.body.cancel(); } catch (e) {}
        }
        result = res.status === 200 || res.status === 206;
      } catch (e) {
        result = false;
      }
      this.corsCache.set(url, result);
      return result;
    }

    _createEl(useWebAudio, crossOrigin) {
      if (this.el) {
        const old = this.el;
        const oldSrc = this.sourceNode;
        try { old.pause(); } catch (e) {}
        try { old.removeAttribute('src'); old.load(); } catch (e) {}
        if (old.parentNode) old.parentNode.removeChild(old);
        if (oldSrc) { try { oldSrc.disconnect(); } catch (e) {} }
        this.el = null;
        this.sourceNode = null;
      }

      this.ab = { a: null, b: null };
      const el = document.createElement('audio');
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.style.display = 'none';
      if (crossOrigin && !/^(blob:|data:)/.test(this._nextSrc || '')) {
        el.crossOrigin = 'anonymous';
      }

      if (useWebAudio) {
        const ctx = this.ensureContext();
        if (ctx) {
          try {
            this.sourceNode = ctx.createMediaElementSource(el);
            this.sourceNode.connect(this.preamp);
            this.useWebAudio = true;
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          } catch (e) {
            console.warn('mediaElementSource failed, fallback direct', e);
            this.useWebAudio = false;
          }
        } else {
          this.useWebAudio = false;
        }
      } else {
        this.useWebAudio = false;
      }

      this._bind(el);
      document.body.appendChild(el);
      this.el = el;
      this._applyGain();
      this._applyRateTo(el);
      return el;
    }

    _bind(el) {
      el.addEventListener('play', () => {
        if (el !== this.el) return;
        this._applyRateTo(el);
        if (this.useWebAudio && this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        this._applyRateTo(el);
        this._setSessionState('playing');
        if (this.handlers.onPlayState) this.handlers.onPlayState(true);
      });
      el.addEventListener('playing', () => {
        if (el !== this.el) return;
        this._applyRateTo(el);
      });
      el.addEventListener('pause', () => {
        if (el !== this.el) return;
        this._setSessionState('paused');
        if (this.handlers.onPlayState) this.handlers.onPlayState(false);
      });
      el.addEventListener('ratechange', () => {
        if (el !== this.el) return;
        if (this.handlers.onRateChange) this.handlers.onRateChange(el.playbackRate);
      });
      el.addEventListener('loadedmetadata', () => {
        if (el !== this.el) return;
        if (this._pendingSeek !== null && this._pendingSeek !== undefined && isFinite(el.duration)) {
          try { el.currentTime = Math.min(this._pendingSeek, Math.max(0, el.duration - 0.2)); } catch (e) {}
          this._pendingSeek = null;
        }
        this._applyRateTo(el);
        this._applyGain();
        if (this.handlers.onLoadedMeta) this.handlers.onLoadedMeta(el.duration);
        this.updatePositionState();
      });
      el.addEventListener('durationchange', () => {
        if (el !== this.el) return;
        this.isLive = !isFinite(el.duration);
      });
      el.addEventListener('timeupdate', () => {
        if (el !== this.el) return;
        if (this.ab.a !== null && this.ab.b !== null && this.ab.b > this.ab.a) {
          if (el.currentTime >= this.ab.b - 0.02) {
            try { el.currentTime = this.ab.a; } catch (e) {}
          }
        }
        if (this.handlers.onTime) this.handlers.onTime(el.currentTime, el.duration);
      });
      el.addEventListener('ended', () => {
        if (el !== this.el) return;
        if (this.handlers.onEnded) this.handlers.onEnded();
      });
      el.addEventListener('error', () => {
        if (el !== this.el) return;
        if (this.handlers.onError) this.handlers.onError(el.error);
      });
      el.addEventListener('waiting', () => {
        if (el !== this.el) return;
        if (this.handlers.onBuffering) this.handlers.onBuffering(true);
      });
      el.addEventListener('canplay', () => {
        if (el !== this.el) return;
        this._applyRateTo(el);
        if (this.handlers.onBuffering) this.handlers.onBuffering(false);
      });
    }

    load(src, opts) {
      opts = opts || {};
      this._nextSrc = src;
      const useWebAudio = !!opts.webAudio;
      const crossOrigin = !!opts.crossOrigin;
      const sameKind = this.el && this.useWebAudio === useWebAudio && ((!!this.el.crossOrigin) === crossOrigin);

      let el;
      if (sameKind) {
        el = this.el;
        try { el.pause(); } catch (e) {}
        this.ab = { a: null, b: null };
      } else {
        el = this._createEl(useWebAudio, crossOrigin);
      }
      this._pendingSeek = (opts.startTime && opts.startTime > 0 && isFinite(opts.startTime)) ? opts.startTime : null;
      this.currentSrc = src;
      this.isLive = !!opts.isLive;

      this.setRate(opts.rate || 1, opts.preservePitch !== undefined ? opts.preservePitch : true);

      el.src = src;
      if (this._pendingSeek !== null && el.readyState >= 1) {
        try { el.currentTime = this._pendingSeek; this._pendingSeek = null; } catch (e) {}
      }
      try { el.load(); } catch (e) {}
      this._applyGain();
    }

    play() {
      if (!this.el) return Promise.reject(new Error('no audio'));
      this.unlock();
      const p = this.el.play();
      if (p && p.catch) {
        return p.catch((e) => {
          if (e && e.name === 'NotAllowedError') {
            if (this.handlers.onAutoplayBlocked) this.handlers.onAutoplayBlocked();
          } else if (e && e.name !== 'AbortError') {
            console.warn('play error', e);
          }
        });
      }
      return Promise.resolve();
    }

    pause() {
      if (this.el) {
        try { this.el.pause(); } catch (e) {}
      }
    }

    toggle() {
      if (!this.el) return;
      if (this.el.paused) this.play(); else this.pause();
    }

    isPlaying() {
      return !!(this.el && !this.el.paused && !this.el.ended);
    }

    currentTime() {
      return this.el ? (this.el.currentTime || 0) : 0;
    }

    duration() {
      if (!this.el) return 0;
      return isFinite(this.el.duration) ? this.el.duration : 0;
    }

    seek(sec) {
      if (!this.el) return;
      try {
        if (isFinite(this.el.duration)) {
          this.el.currentTime = Math.max(0, Math.min(sec, Math.max(0, this.el.duration - 0.05)));
        } else {
          this.el.currentTime = Math.max(0, sec);
        }
      } catch (e) {}
      this.updatePositionState();
    }

    seekBy(delta) {
      this.seek(this.currentTime() + delta);
    }

    seekLiveEdge() {
      if (!this.el || !this.el.seekable || !this.el.seekable.length) return;
      try {
        this.el.currentTime = this.el.seekable.end(this.el.seekable.length - 1);
      } catch (e) {}
    }

    setRate(rate, preservePitch) {
      const r = Math.max(0.25, Math.min(3, Number(rate) || 1));
      this.rate = Math.round(r * 100) / 100;
      if (preservePitch !== undefined) this.preservePitch = !!preservePitch;
      this._applyRateTo(this.el);
      this.updatePositionState();
    }

    _applyRateTo(el) {
      if (!el) return;
      try {
        el.preservesPitch = this.preservePitch;
        el.webkitPreservesPitch = this.preservePitch;
        el.mozPreservesPitch = this.preservePitch;
        el.defaultPlaybackRate = this.rate;
      } catch (e) {}
      try {
        if (Math.abs(el.playbackRate - this.rate) > 0.001) el.playbackRate = this.rate;
      } catch (e) {}
    }

    setAB(a, b) {
      this.ab.a = a;
      this.ab.b = b;
    }

    clearAB() {
      this.ab = { a: null, b: null };
    }

    getFreqData(arr) {
      if (this.useWebAudio && this.analyser && this.ctx && this.ctx.state === 'running') {
        this.analyser.getByteFrequencyData(arr);
        return true;
      }
      return false;
    }

    updateMediaSession(info) {
      if (!('mediaSession' in navigator)) return;
      try {
        const art = info.artwork ? [
          { src: info.artwork, sizes: '512x512', type: 'image/png' }
        ] : [];
        navigator.mediaSession.metadata = new MediaMetadata({
          title: info.title || 'Темп',
          artist: info.artist || '',
          album: info.album || '',
          artwork: art
        });
      } catch (e) {}
      this.setupSessionHandlers();
    }

    setupSessionHandlers() {
      if (!('mediaSession' in navigator) || this._handlersSet) return;
      const actions = {
        play: () => this.play(),
        pause: () => this.pause(),
        previoustrack: () => { if (this.actions && this.actions.prev) this.actions.prev(); },
        nexttrack: () => { if (this.actions && this.actions.next) this.actions.next(); },
        seekbackward: (d) => this.seekBy(-(d.seekOffset || 10)),
        seekforward: (d) => this.seekBy(d.seekOffset || 10),
        seekto: (d) => { if (d.seekTime !== undefined) this.seek(d.seekTime); }
      };
      Object.keys(actions).forEach((k) => {
        try { navigator.mediaSession.setActionHandler(k, actions[k]); } catch (e) {}
      });
      this._handlersSet = true;
    }

    _setSessionState(state) {
      if (!('mediaSession' in navigator)) return;
      try { navigator.mediaSession.playbackState = state; } catch (e) {}
    }

    updatePositionState() {
      if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState || !this.el) return;
      try {
        const dur = this.el.duration;
        const pos = this.el.currentTime || 0;
        if (isFinite(dur) && dur > 0) {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: this.el.playbackRate || 1,
            position: Math.max(0, Math.min(dur, pos))
          });
        }
      } catch (e) {}
    }
  }

  Tempo.AudioEngine = AudioEngine;
  Tempo.audio = new AudioEngine();
})();
