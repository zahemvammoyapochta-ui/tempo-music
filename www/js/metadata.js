(function () {
  'use strict';
  window.Tempo = window.Tempo || {};

  const PALETTE = ['#7C5CFF', '#EC4899', '#06B6D4', '#10B981', '#F59E0B', '#EF4444', '#3B82F6', '#8B5CF6', '#14B8A6', '#F97316'];

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < (s || '').length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function colorFor(str) {
    return PALETTE[hashStr(str || '') % PALETTE.length];
  }

  function decodeText(bytes, enc) {
    try {
      if (!bytes || !bytes.length) return '';
      let slice = bytes;
      let label = 'utf-8';
      if (enc === 0) label = 'iso-8859-1';
      else if (enc === 1) {
        if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
          label = 'utf-16be';
          slice = bytes.subarray(2);
        } else if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
          label = 'utf-16le';
          slice = bytes.subarray(2);
        } else {
          label = 'utf-16le';
        }
      } else if (enc === 2) label = 'utf-16be';
      else if (enc === 3) label = 'utf-8';
      const txt = new TextDecoder(label).decode(slice);
      return txt.replace(/\u0000+$/g, '').replace(/^\uFEFF/, '').trim();
    } catch (e) {
      return '';
    }
  }

  function removeUnsync(u8) {
    const out = new Uint8Array(u8.length);
    let j = 0;
    for (let i = 0; i < u8.length; i++) {
      out[j++] = u8[i];
      if (u8[i] === 0xFF && i + 1 < u8.length && u8[i + 1] === 0x00) {
        i++;
      }
    }
    return out.subarray(0, j);
  }

  function syncsafe(b, o) {
    return ((b[o] & 0x7F) << 21) | ((b[o + 1] & 0x7F) << 14) | ((b[o + 2] & 0x7F) << 7) | (b[o + 3] & 0x7F);
  }

  function parseID3(u8) {
    const res = {};
    if (u8.length < 10 || u8[0] !== 0x49 || u8[1] !== 0x44 || u8[2] !== 0x33) return res;
    const ver = u8[3];
    const flags = u8[5];
    const tagSize = syncsafe(u8, 6);
    let data = u8.subarray(10, Math.min(u8.length, 10 + tagSize));
    if (flags & 0x80) data = removeUnsync(data);

    let pos = 0;
    let extSize = 0;
    if (flags & 0x40) {
      if (ver === 4) extSize = syncsafe(data, 0);
      else extSize = 4 + ((data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3]);
      pos += extSize;
    }

    let guard = 0;
    while (pos < data.length - 6 && guard++ < 2000) {
      let id = '';
      let fsize = 0;
      let fflags = 0;
      let hdr = 0;
      if (ver === 2) {
        id = String.fromCharCode(data[pos], data[pos + 1], data[pos + 2]);
        fsize = (data[pos + 3] << 16) | (data[pos + 4] << 8) | data[pos + 5];
        hdr = 6;
      } else {
        if (data[pos] === 0) break;
        id = String.fromCharCode(data[pos], data[pos + 1], data[pos + 2], data[pos + 3]);
        if (!/^[A-Z0-9]{4}$/.test(id)) break;
        fsize = ver === 4 ? syncsafe(data, pos + 4) : (((data[pos + 4] << 24) >>> 0) + ((data[pos + 5] << 16) | (data[pos + 6] << 8) | data[pos + 7]));
        fflags = (data[pos + 8] << 8) | data[pos + 9];
        hdr = 10;
      }
      if (fsize <= 0 || pos + hdr + fsize > data.length) break;
      let body = data.subarray(pos + hdr, pos + hdr + fsize);
      if (ver === 4 && (fflags & 0x02)) body = removeUnsync(body);
      if (ver === 4 && (fflags & 0x01)) body = body.subarray(4);

      if (id === 'TIT2' || id === 'TT2') res.title = decodeText(body.subarray(1), body[0]) || res.title;
      else if (id === 'TPE1' || id === 'TP1') res.artist = decodeText(body.subarray(1), body[0]) || res.artist;
      else if (id === 'TALB' || id === 'TAL') res.album = decodeText(body.subarray(1), body[0]) || res.album;
      else if ((id === 'APIC' || id === 'PIC') && !res.coverBlob) {
        let idx = 0;
        const enc = body[idx++];
        let mime = 'image/jpeg';
        if (id === 'PIC') {
          const fmt = String.fromCharCode(body[idx], body[idx + 1], body[idx + 2]).toUpperCase();
          idx += 3;
          mime = fmt === 'PNG' ? 'image/png' : 'image/jpeg';
        } else {
          let end = idx;
          while (end < body.length && body[end] !== 0) end++;
          mime = new TextDecoder().decode(body.subarray(idx, end)) || 'image/jpeg';
          idx = end + 1;
        }
        idx++; // picture type
        if (enc === 1 || enc === 2) {
          while (idx + 1 < body.length && !(body[idx] === 0 && body[idx + 1] === 0)) idx += 2;
          idx += 2;
        } else {
          while (idx < body.length && body[idx] !== 0) idx++;
          idx += 1;
        }
        if (idx < body.length) {
          const pic = body.slice(idx);
          if (pic.length > 32) res.coverBlob = new Blob([pic], { type: mime });
        }
      }
      pos += hdr + fsize;
    }
    return res;
  }

  function fourcc(u8, o) {
    return String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
  }

  function u32(u8, o) {
    return (((u8[o] << 24) >>> 0) + (u8[o + 1] << 16) + (u8[o + 2] << 8) + u8[o + 3]) >>> 0;
  }

  function parseBoxes(u8, start, end, depth, out, itemKey) {
    let pos = start;
    const containers = ['moov', 'udta', 'ilst', 'meta'];
    let guard = 0;
    while (pos + 8 <= end && guard++ < 5000) {
      let size = u32(u8, pos);
      const type = fourcc(u8, pos + 4);
      let hdr = 8;
      if (size === 1) {
        if (pos + 16 > end) break;
        size = Number((BigInt(u32(u8, pos + 8)) << 32n) | BigInt(u32(u8, pos + 12)));
        hdr = 16;
      } else if (size === 0) {
        size = end - pos;
      }
      if (size < hdr || pos + size > end + 8) break;
      const boxEnd = Math.min(end, pos + size);

      let childKey = null;
      if (type === 'data' && itemKey) {
        if (boxEnd > pos + 16) {
          const payload = u8.subarray(pos + 16, boxEnd);
          if (itemKey === 'covr') {
            if (payload.length > 32) {
              const isPng = payload[0] === 0x89 && payload[1] === 0x50;
              out.coverBlob = new Blob([payload], { type: isPng ? 'image/png' : 'image/jpeg' });
            }
          } else {
            const txt = decodeText(payload, 3);
            if (itemKey === 'nam') out.title = txt;
            else if (itemKey === 'ART') out.artist = txt;
            else if (itemKey === 'alb') out.album = txt;
          }
        }
      } else if (type === '©nam') { childKey = 'nam'; }
      else if (type === '©ART') { childKey = 'ART'; }
      else if (type === '©alb') { childKey = 'alb'; }
      else if (type === 'covr') { childKey = 'covr'; }

      if (containers.includes(type)) {
        let h = hdr;
        if (type === 'meta') h += 4;
        parseBoxes(u8, pos + h, boxEnd, depth + 1, out, null);
      } else if (childKey || itemKey) {
        parseBoxes(u8, pos + hdr, boxEnd, depth + 1, out, childKey || itemKey);
      }
      pos += size;
    }
  }

  async function parseMP4(file) {
    const res = {};
    const fileSize = file.size;
    let pos = 0;
    const firstChunk = Math.min(fileSize, 8 * 1024 * 1024);
    while (pos + 8 <= fileSize) {
      let moovInfo = null;
      const readEnd = Math.min(fileSize, Math.max(pos + 16, pos === 0 ? firstChunk : pos + 16));
      const buf = new Uint8Array(await file.slice(pos, readEnd).arrayBuffer());
      if (buf.length < 8) break;
      let cur = 0;
      while (cur + 8 <= buf.length) {
        let sz = u32(buf, cur);
        const tp = fourcc(buf, cur + 4);
        let hdr = 8;
        if (sz === 1 && cur + 16 <= buf.length) {
          sz = Number((BigInt(u32(buf, cur + 8)) << 32n) | BigInt(u32(buf, cur + 12)));
          hdr = 16;
        } else if (sz === 0) {
          sz = fileSize - (pos + cur);
        }
        if (sz < hdr) { cur = -1; break; }
        if (tp === 'moov') {
          moovInfo = { offset: pos + cur + hdr, size: sz - hdr };
          break;
        }
        cur += sz;
      }
      if (moovInfo) {
        const szToRead = Math.min(moovInfo.size, 12 * 1024 * 1024);
        const moovBuf = new Uint8Array(await file.slice(moovInfo.offset, moovInfo.offset + szToRead).arrayBuffer());
        parseBoxes(moovBuf, 0, moovBuf.length, 0, res);
        break;
      }
      if (cur === -1 || pos === 0) break;
      pos += cur;
      if (pos >= fileSize) break;
    }
    return res;
  }

  function filenameMeta(name) {
    const clean = (name || 'Аудио').replace(/\.[a-zA-Z0-9]{2,5}$/, '').replace(/_/g, ' ').trim();
    const parts = clean.split(/\s+-\s+/);
    if (parts.length >= 2) {
      return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
    }
    return { title: clean, artist: 'Моя музыка' };
  }

  function durationOf(src, isBlob) {
    return new Promise((resolve) => {
      const a = document.createElement('audio');
      a.preload = 'metadata';
      let done = false;
      let url = src;
      if (isBlob) url = URL.createObjectURL(src);
      const finish = (val) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        a.removeAttribute('src');
        try { a.load(); } catch (e) {}
        if (isBlob && url) URL.revokeObjectURL(url);
        resolve(isFinite(val) && val > 0 ? val : 0);
      };
      const timer = setTimeout(() => finish(0), 7000);
      a.onloadedmetadata = () => {
        if (a.duration === Infinity) {
          a.currentTime = 1e7;
          a.ontimeupdate = () => { a.ontimeupdate = null; finish(a.duration); };
        } else {
          finish(a.duration);
        }
      };
      a.onerror = () => finish(0);
      a.src = url;
    });
  }

  function dominantColor(blob) {
    return new Promise((resolve) => {
      if (!blob) { resolve(null); return; }
      const url = URL.createObjectURL(blob);
      const img = new Image();
      const timer = setTimeout(() => { URL.revokeObjectURL(url); resolve(null); }, 4000);
      img.onload = () => {
        clearTimeout(timer);
        try {
          const c = document.createElement('canvas');
          c.width = 24; c.height = 24;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 24, 24);
          const d = ctx.getImageData(0, 0, 24, 24).data;
          let r = 0, g = 0, b = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) {
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
          }
          r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          if (max - min < 22) {
            r = Math.min(255, r + 30); b = Math.min(255, b + 40);
          }
          URL.revokeObjectURL(url);
          resolve('#' + [r, g, b].map((v) => Math.max(12, Math.min(245, v)).toString(16).padStart(2, '0')).join(''));
        } catch (e) {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  function makePlaceholderCoverDataURL(title, color) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, color || '#7C5CFF');
    g.addColorStop(1, '#121024');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(256, 256, 80 + i * 38, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '700 170px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ch = ((title || 'Т').trim()[0] || 'Т').toUpperCase();
    ctx.fillText(ch, 256, 262);
    return c.toDataURL('image/png');
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  }

  Tempo.meta = {
    async extract(file) {
      const fallback = filenameMeta(file.name);
      let tags = {};
      try {
        const head = new Uint8Array(await file.slice(0, Math.min(file.size, 640 * 1024)).arrayBuffer());
        if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
          tags = parseID3(head);
          if (!tags.coverBlob && head[5] && (head[5] & 0x10)) {
            // footer present; rare in files, ignore
          }
        } else {
          const ftyp = String.fromCharCode(head[4], head[5], head[6], head[7]);
          if (ftyp === 'ftyp' || /\.(m4a|m4b|aac|mp4)$/i.test(file.name || '')) {
            tags = await parseMP4(file);
          }
        }
      } catch (e) {
        console.warn('metadata parse error', e);
      }
      const title = tags.title || fallback.title;
      const artist = tags.artist || fallback.artist;
      const coverColor = (await dominantColor(tags.coverBlob)) || colorFor(title + artist);
      return {
        title: title,
        artist: artist,
        album: tags.album || '',
        coverBlob: tags.coverBlob || null,
        coverColor: coverColor
      };
    },
    durationOf,
    dominantColor,
    colorFor,
    placeholderCoverDataURL: makePlaceholderCoverDataURL,
    formatTime,
    PALETTE
  };
})();
