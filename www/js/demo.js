(function () {
  'use strict';
  window.Tempo = window.Tempo || {};

  const SR = 44100;

  function lowpass(data, cutoff) {
    const rc = 1 / (2 * Math.PI * cutoff);
    const dt = 1 / SR;
    const alpha = dt / (rc + dt);
    let y = 0;
    for (let i = 0; i < data.length; i++) {
      y += alpha * (data[i] - y);
      data[i] = y;
    }
  }

  function highpass(data, cutoff) {
    const rc = 1 / (2 * Math.PI * cutoff);
    const dt = 1 / SR;
    const alpha = rc / (rc + dt);
    let prevIn = 0, prevOut = 0;
    for (let i = 0; i < data.length; i++) {
      const x = data[i];
      prevOut = alpha * (prevOut + x - prevIn);
      prevIn = x;
      data[i] = prevOut;
    }
  }

  function mixInto(dstL, dstR, src, offsetSamples, pan, gain) {
    const gl = gain * Math.cos((pan + 1) * Math.PI / 4);
    const gr = gain * Math.sin((pan + 1) * Math.PI / 4);
    const len = src.length;
    const max = dstL.length;
    for (let i = 0; i < len; i++) {
      const j = offsetSamples + i;
      if (j < 0 || j >= max) continue;
      dstL[j] += src[i] * gl;
      dstR[j] += src[i] * gr;
    }
  }

  function delayWet(L, R, timeSecL, timeSecR, feedback, mixAmt) {
    const dL = Math.floor(timeSecL * SR);
    const dR = Math.floor(timeSecR * SR);
    const outL = new Float32Array(L.length);
    const outR = new Float32Array(R.length);
    for (let i = 0; i < L.length; i++) {
      if (i >= dL) L[i] += (outL[i - dL] || 0) * feedback;
      if (i >= dR) R[i] += (outR[i - dR] || 0) * feedback;
      outL[i] = L[i];
      outR[i] = R[i];
    }
    for (let i = 0; i < L.length; i++) {
      L[i] = L[i] * (1 - mixAmt * 0.4) + outL[Math.max(0, i - Math.floor(dL * 0.15))] * mixAmt;
      R[i] = R[i] * (1 - mixAmt * 0.4) + outR[Math.max(0, i - Math.floor(dR * 0.15))] * mixAmt;
    }
  }

  function finalizeBuffer(L, R, fadeSec) {
    const n = L.length;
    const fadeIn = Math.floor(0.03 * SR);
    const fadeOut = Math.floor((fadeSec || 1.4) * SR);
    for (let i = 0; i < n; i++) {
      let g = 1;
      if (i < fadeIn) g = i / fadeIn;
      if (i > n - fadeOut) g = Math.min(g, Math.max(0, (n - i) / fadeOut));
      L[i] = Math.tanh(L[i] * 1.1) * g;
      R[i] = Math.tanh(R[i] * 1.1) * g;
    }
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      if (a > peak) peak = a;
    }
    const norm = peak > 0 ? 0.88 / peak : 1;
    for (let i = 0; i < n; i++) { L[i] *= norm; R[i] *= norm; }
    return encodeWav(L, R, SR);
  }

  function encodeWav(L, R, sr) {
    const numCh = 2;
    const samples = L.length;
    const buf = new ArrayBuffer(44 + samples * numCh * 2);
    const view = new DataView(buf);
    const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + samples * numCh * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * numCh * 2, true);
    view.setUint16(32, numCh * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, samples * numCh * 2, true);
    let off = 44;
    for (let i = 0; i < samples; i++) {
      const l = Math.max(-1, Math.min(1, L[i]));
      const r = Math.max(-1, Math.min(1, R[i]));
      view.setInt16(off, l < 0 ? l * 0x8000 : l * 0x7FFF, true);
      view.setInt16(off + 2, r < 0 ? r * 0x8000 : r * 0x7FFF, true);
      off += 4;
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  function synthPad(freqs, durSec, bright) {
    const n = Math.floor(durSec * SR);
    const out = new Float32Array(n);
    freqs.forEach((f, idx) => {
      let phase1 = idx * 0.3, phase2 = idx * 0.7;
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        phase1 += (f * 1.002) / SR;
        phase2 += (f * 0.997) / SR;
        const s1 = 2 * (phase1 % 1) - 1;
        const s2 = 2 * (phase2 % 1) - 1;
        const env = Math.min(1, t / 0.25) * Math.min(1, (durSec - t) / 0.3);
        out[i] += (s1 * 0.35 + s2 * 0.35 + Math.sin(2 * Math.PI * f * t) * 0.4) * env / freqs.length;
      }
    });
    lowpass(out, bright ? 1600 : 900);
    return out;
  }

  function synthKick() {
    const dur = 0.42;
    const n = Math.floor(dur * SR);
    const out = new Float32Array(n);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = 46 + 95 * Math.exp(-t * 32);
      phase += (2 * Math.PI * f) / SR;
      out[i] = Math.sin(phase) * Math.exp(-t * 9) * 0.95;
    }
    return out;
  }

  function synthSnare(seedOff) {
    const dur = 0.26;
    const n = Math.floor(dur * SR);
    const out = new Float32Array(n);
    let seed = 12345 + (seedOff || 0);
    for (let i = 0; i < n; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const noise = (seed / 4294967296) * 2 - 1;
      const t = i / SR;
      out[i] = noise * Math.exp(-t * 22) * 0.42 + Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 32) * 0.35;
    }
    lowpass(out, 4800);
    return out;
  }

  function synthHat() {
    const dur = 0.08;
    const n = Math.floor(dur * SR);
    const out = new Float32Array(n);
    let seed = 777;
    for (let i = 0; i < n; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      out[i] = ((seed / 4294967296) * 2 - 1) * Math.exp(-(i / SR) * 65) * 0.22;
    }
    highpass(out, 6500);
    return out;
  }

  function synthPluck(freq, durSec, waveType) {
    const n = Math.floor(durSec * SR);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const ph = (freq * t) % 1;
      let v = Math.sin(2 * Math.PI * ph);
      if (waveType === 'saw') v = 2 * ph - 1;
      else if (waveType === 'bell') v = Math.sin(2 * Math.PI * freq * t + 2.2 * Math.exp(-t * 6) * Math.sin(4 * Math.PI * freq * t));
      else if (waveType === 'rhodes') v = Math.sin(2 * Math.PI * freq * t) + 0.32 * Math.exp(-t * 4) * Math.sin(4 * Math.PI * freq * t) + 0.1 * Math.exp(-t * 9) * Math.sin(6 * Math.PI * freq * t);
      const env = (1 - Math.exp(-t * 180)) * Math.exp(-t * (waveType === 'bell' ? 2.4 : 4.5));
      out[i] = v * env * 0.5;
    }
    return out;
  }

  function noteFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function makeSynthwave() {
    const bpm = 112;
    const beat = 60 / bpm;
    const totalBeats = 40;
    const dur = totalBeats * beat;
    const n = Math.floor(dur * SR);
    const L = new Float32Array(n), R = new Float32Array(n);
    const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55, 60], [55, 59, 62]];
    const roots = [33, 29, 36, 31];

    for (let bar = 0; bar < 10; bar++) {
      const ci = bar % 4;
      const chord = chords[ci];
      const root = roots[ci];
      const barStart = Math.floor(bar * 4 * beat * SR);
      const pad = synthPad(chord.map(noteFreq), 4 * beat + 0.1, false);
      mixInto(L, R, pad, barStart, -0.2, 0.55);
      mixInto(L, R, pad, barStart + Math.floor(0.012 * SR), 0.2, 0.55);

      for (let e = 0; e < 8; e++) {
        const tSec = bar * 4 * beat + e * beat / 2;
        const bassNote = noteFreq(root + (e % 4 === 3 ? 12 : 0));
        const bDur = beat / 2 * 0.88;
        const bn = Math.floor(bDur * SR);
        const bl = new Float32Array(bn);
        for (let i = 0; i < bn; i++) {
          const t = i / SR;
          bl[i] = (2 * ((bassNote * t) % 1) - 1) * Math.exp(-t * 5) * 0.42;
        }
        lowpass(bl, 520);
        mixInto(L, R, bl, Math.floor(tSec * SR), 0, 1);

        const arpNote = chord[e % chord.length] + 12;
        const pl = synthPluck(noteFreq(arpNote), beat * 0.9, 'saw');
        lowpass(pl, 2400);
        mixInto(L, R, pl, Math.floor(tSec * SR), e % 2 ? 0.45 : -0.45, 0.22);
      }
    }

    const kick = synthKick(), snare = synthSnare(3), hat = synthHat();
    for (let b = 0; b < totalBeats; b++) {
      const tSec = b * beat;
      mixInto(L, R, kick, Math.floor(tSec * SR), 0, 0.9);
      if (b % 2 === 1) mixInto(L, R, snare, Math.floor(tSec * SR), 0, 0.75);
      mixInto(L, R, hat, Math.floor((tSec + beat / 2) * SR), 0.25, 0.7);
    }

    delayWet(L, R, beat * 0.75, beat * 0.75 * 1.33, 0.28, 0.24);
    return finalizeBuffer(L, R, 1.2);
  }

  function makeLofi() {
    const bpm = 78;
    const beat = 60 / bpm;
    const totalBeats = 32;
    const dur = totalBeats * beat;
    const n = Math.floor(dur * SR);
    const L = new Float32Array(n), R = new Float32Array(n);
    const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60, 64], [48, 52, 55, 59]];
    const roots = [41, 40, 38, 36];
    const kicks = [0, 2.5, 5, 7.5];
    const snares = [1, 3, 5, 7];

    for (let bar = 0; bar < 8; bar++) {
      const ci = bar % 4;
      const chord = chords[ci];
      const chordDur = 4 * beat;
      chord.forEach((m, idx) => {
        const pl = synthPluck(noteFreq(m), chordDur * 1.05, 'rhodes');
        const start = Math.floor((bar * chordDur + idx * 0.022) * SR);
        mixInto(L, R, pl, start, (idx - 1.5) * 0.18, 0.34);
      });
      const bn = Math.floor(chordDur * SR);
      const bassBuf = new Float32Array(bn);
      const bf = noteFreq(roots[ci]);
      for (let i = 0; i < bn; i++) {
        const t = i / SR;
        const gate = (Math.floor(t / (beat * 0.5)) % 4 !== 3) ? 1 : 0.3;
        bassBuf[i] = (Math.sin(2 * Math.PI * bf * t) * 0.6 + Math.sin(4 * Math.PI * bf * t) * 0.15) * gate * 0.42 * Math.exp(-t * 0.8);
      }
      mixInto(L, R, bassBuf, Math.floor(bar * chordDur * SR), 0, 1);
    }

    const kick = synthKick(), snare = synthSnare(9), hat = synthHat();
    for (let half = 0; half < totalBeats * 2; half++) {
      const swing = (half % 2 === 1) ? beat * 0.08 : 0;
      mixInto(L, R, hat, Math.floor((half * beat / 2 + swing) * SR), -0.2, 0.45);
    }
    for (let b = 0; b < totalBeats; b += 4) {
      kicks.forEach((k) => mixInto(L, R, kick, Math.floor((b * beat / 2 + k * beat * 0.5) * SR), 0, 0.55));
      snares.forEach((s) => mixInto(L, R, snare, Math.floor((b * beat / 2 + s * beat * 0.5 + beat * 0.015) * SR), 0.05, 0.42));
    }

    let seed = 99;
    for (let i = 0; i < n; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      if (seed % 9000 === 0) {
        const amp = (seed % 100) / 100 * 0.04;
        L[i] += amp; R[i] += amp * 0.8;
      }
      const hiss = ((seed / 4294967296) * 2 - 1) * 0.0035;
      L[i] += hiss; R[i] += hiss;
    }

    delayWet(L, R, beat * 0.66, beat * 0.75, 0.25, 0.22);
    const cutL = new Float32Array(L), cutR = new Float32Array(R);
    lowpass(cutL, 3100); lowpass(cutR, 3100);
    return finalizeBuffer(cutL, cutR, 1.5);
  }

  function makeCrystal() {
    const bpm = 88;
    const beat = 60 / bpm;
    const totalBeats = 32;
    const dur = totalBeats * beat;
    const n = Math.floor(dur * SR);
    const L = new Float32Array(n), R = new Float32Array(n);
    const scale = [72, 74, 76, 79, 81, 84, 86, 88];
    const pattern = [0, 2, 4, 5, 3, 2, 6, 4, 1, 3, 5, 7, 4, 2, 0, 3];
    const chords = [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]];

    for (let bar = 0; bar < 8; bar++) {
      const c = chords[bar % 4].map(noteFreq);
      const pad = synthPad(c, 4 * beat + 0.5, false);
      mixInto(L, R, pad, Math.floor(bar * 4 * beat * SR), 0, 0.7);
    }

    for (let s = 0; s < totalBeats * 2; s++) {
      const m = scale[pattern[s % pattern.length] % scale.length];
      const tSec = s * beat * 0.5;
      const bell = synthPluck(noteFreq(m), 2.4, 'bell');
      mixInto(L, R, bell, Math.floor(tSec * SR), Math.sin(s * 1.3) * 0.7, 0.34);
      if (s % 8 === 0) {
        const lowBell = synthPluck(noteFreq(m - 12), 3.5, 'bell');
        mixInto(L, R, lowBell, Math.floor(tSec * SR), 0, 0.28);
      }
    }

    delayWet(L, R, beat * 0.75, beat * 0.5, 0.48, 0.42);
    return finalizeBuffer(L, R, 2.2);
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve) => {
      if (canvas.toBlob) {
        canvas.toBlob((b) => {
          if (b) resolve(b);
          else resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
        }, 'image/png');
      } else {
        resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
      }
    });
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const bin = atob(parts[1]);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: 'image/png' });
  }

  function drawCover(kind) {
    const c = document.createElement('canvas');
    c.width = 640; c.height = 640;
    const ctx = c.getContext('2d');
    const schemes = [
      { c1: '#2B1055', c2: '#7597DE', accent: '#FF4FD8', name: 'Ночной пульс' },
      { c1: '#3B2416', c2: '#D99B66', accent: '#FFE2B8', name: 'Тёплый кофе' },
      { c1: '#032B3A', c2: '#00A8C6', accent: '#B8FFF9', name: 'Стеклянный дождь' }
    ];
    const s = schemes[kind % 3];
    const g = ctx.createLinearGradient(0, 0, 640, 640);
    g.addColorStop(0, s.c1);
    g.addColorStop(1, s.c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 640);

    if (kind === 0) {
      ctx.fillStyle = s.accent;
      ctx.beginPath(); ctx.arc(320, 270, 135, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(20,8,40,0.85)';
      for (let i = 0; i < 6; i++) ctx.fillRect(170, 240 + i * 26, 300, 10);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 12; i++) {
        ctx.beginPath(); ctx.moveTo(320 + (i - 6) * 22, 400); ctx.lineTo(320 + (i - 6) * 110, 640); ctx.stroke();
      }
      for (let y = 405; y < 640; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(640, y); ctx.stroke(); }
    } else if (kind === 1) {
      ctx.fillStyle = s.accent;
      ctx.globalAlpha = 0.2;
      for (let r = 60; r <= 280; r += 45) { ctx.beginPath(); ctx.arc(320, 290, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = s.accent;
      ctx.font = '600 120px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('78 BPM', 320, 325);
    } else {
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = 4;
      for (let k = 0; k < 7; k++) {
        ctx.globalAlpha = 0.15 + k * 0.1;
        ctx.beginPath();
        for (let x = 0; x <= 640; x += 8) {
          const y = 200 + k * 42 + Math.sin(x / 55 + k * 0.9) * (26 + k * 3);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    return canvasToBlob(c);
  }

  function uid() {
    return 't_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  Tempo.demo = {
    async createAll() {
      const specs = [
        { title: 'Ночной пульс (Synthwave)', artist: 'Темп Lab', album: 'Демо коллекция', fn: makeSynthwave, dur: 21.43 },
        { title: 'Тёплый кофе (Lo-Fi)', artist: 'Темп Lab', album: 'Демо коллекция', fn: makeLofi, dur: 24.62 },
        { title: 'Стеклянный дождь (Ambient)', artist: 'Темп Lab', album: 'Демо коллекция', fn: makeCrystal, dur: 21.82 }
      ];
      const list = [];
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i];
        await new Promise((r) => setTimeout(r, 30));
        const blob = s.fn();
        const cover = drawCover(i);
        list.push({
          id: uid(),
          kind: 'file',
          demo: true,
          name: s.title,
          artist: s.artist,
          album: s.album,
          mime: 'audio/wav',
          size: blob.size,
          blob: blob,
          cover: cover,
          coverColor: ['#7C5CFF', '#C98A5B', '#06B6D4'][i],
          duration: s.dur,
          addedAt: Date.now() + i,
          lastPlayed: 0,
          playCount: 0,
          favorite: i === 0,
          rate: 1,
          preservePitch: true,
          sourceLabel: 'Демо трек'
        });
      }
      return list;
    }
  };
})();
