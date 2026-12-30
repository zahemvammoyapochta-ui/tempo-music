(function () {
  'use strict';
  const T = window.Tempo;
  const ui = T.ui;
  const esc = ui.esc;
  const icon = T.icon;

  const DEFAULT_STYLE = {
    theme: 'dark', accent: '#7C5CFF', surface: 'glass', radius: 'round', uiscale: 'normal',
    artSize: '1', playerBg: 'cover', vizMode: 'bars', vizColor: 'accent', anim: true,
    seekStep: 10, resumePosition: true, showRateBadge: true
  };
  const DEFAULT_FX = {
    rate: 1, preservePitch: true, rememberPerTrack: true, preamp: 0, eqEnabled: false,
    eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bassBoost: 0, reverb: 0, reverbType: 'room',
    balance: 0, bypass: false, streamFx: false, userVolume: 1
  };

  const savedStyle = T.db.kvGetSync('style', {}) || {};
  const savedFx = T.db.kvGetSync('fx', {}) || {};
  const style = Object.assign({}, DEFAULT_STYLE, savedStyle);
  const fx = Object.assign({}, DEFAULT_FX, savedFx);
  if (!Array.isArray(fx.eq) || fx.eq.length !== 10) fx.eq = DEFAULT_FX.eq.slice();
  fx.eq = fx.eq.map((v) => Math.max(-12, Math.min(12, Number(v) || 0)));

  const App = {
    T: T,
    ui: ui,
    esc: esc,
    icon: icon,
    DEFAULT_STYLE: DEFAULT_STYLE,
    DEFAULT_FX: DEFAULT_FX,
    S: {
      style: style,
      fx: fx,
      tab: 'library',
      tracks: [],
      playlists: [],
      libFilter: 'all',
      libQuery: '',
      openPlaylistId: null,
      radioFilter: 'ru',
      radioQuery: '',
      radioResults: [],
      radioLoading: false,
      favRadioIds: new Set(T.db.kvGetSync('favRadioIds', []) || []),
      favRadioTracks: new Map((T.db.kvGetSync('favRadioTracks', []) || []).map((t) => [t.id, t])),
      serviceEmbed: T.db.kvGetSync('serviceEmbed', null),
      serviceSaved: T.db.kvGetSync('savedLinks', []) || [],
      customPresets: T.db.kvGetSync('customPresets', []) || [],
      queue: [],
      qIndex: -1,
      baseQueue: [],
      shuffle: false,
      repeat: 'off',
      sheetOpen: false,
      sheetPane: 'main',
      abA: null,
      abB: null,
      abStage: 0,
      isBuffering: false,
      sleep: { endAt: 0, endTrack: false, fade: true },
      activePlaylistColor: '#7C5CFF',
      session: T.db.kvGetSync('session', null),
      ready: false
    },
    _coverCache: new Map(),
    _objUrls: [],
    _rateSaveTimer: null,
    _sessionTimer: null,
    _toastTimer: null,
    _sleepInterval: null,
    _radioSearchTimer: null,
    _modalCleanup: null,

    isNative() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); },

    saveStyle() { T.db.kvSet('style', App.S.style); },
    saveFx() { T.db.kvSet('fx', App.S.fx); },
    saveServiceState() {
      T.db.kvSet('serviceEmbed', App.S.serviceEmbed);
      T.db.kvSet('savedLinks', App.S.serviceSaved);
    },

    applyStyle() {
      const st = App.S.style;
      const html = document.documentElement;
      html.setAttribute('data-theme', st.theme);
      html.setAttribute('data-surface', st.surface);
      html.setAttribute('data-radius', st.radius);
      html.setAttribute('data-uiscale', st.uiscale);
      html.classList.toggle('no-anim', !st.anim);
      const rgb = ui.hexToRgb(st.accent);
      html.style.setProperty('--accent', st.accent);
      html.style.setProperty('--accent-rgb', rgb.r + ', ' + rgb.g + ', ' + rgb.b);
      html.style.setProperty('--accent-text', ui.contrastText(st.accent));
      const artScale = Number(st.artSize) || 1;
      html.style.setProperty('--art-size', (290 * artScale).toFixed(0) + 'px');
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
        const th = ui.THEMES.find((x) => x.id === st.theme);
        m.setAttribute('content', th ? th.bg : '#0E0C1A');
      });
      const sheetBg = document.getElementById('sheet-bg');
      if (sheetBg) {
        const th = ui.THEMES.find((x) => x.id === st.theme) || ui.THEMES[0];
        const bg = st.playerBg === 'dark' ? th.bg : st.playerBg === 'accent' ? ui.shadeHex(st.accent, -0.72) : (App.currentTrack() && App.currentTrack().coverColor ? ui.shadeHex(App.currentTrack().coverColor, -0.55) : th.bg);
        sheetBg.style.background = 'linear-gradient(180deg,' + bg + ' 0%,' + th.bg + ' 62%,' + th.bg + ' 100%)';
      }
    },

    toast(msg, ms) {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(App._toastTimer);
      App._toastTimer = setTimeout(() => el.classList.add('hidden'), ms || 2800);
    },

    openModal(title, html, onMount) {
      const back = document.getElementById('modal-backdrop');
      document.getElementById('modal-title').textContent = title;
      document.getElementById('modal-body').innerHTML = html;
      back.classList.remove('hidden');
      document.getElementById('modal-close').innerHTML = icon('close', 20);
      if (typeof onMount === 'function') onMount(document.getElementById('modal-body'));
    },

    closeModal() {
      if (typeof App._modalCleanup === 'function') { try { App._modalCleanup(); } catch (e) {} }
      App._modalCleanup = null;
      document.getElementById('modal-backdrop').classList.add('hidden');
      document.getElementById('modal-body').innerHTML = '';
    },

    confirmModal(title, text, okLabel, onOk, danger) {
      App.openModal(title, '<p style="color:var(--text-dim);font-size:14px;line-height:1.5;margin:0 0 18px">' + esc(text) + '</p>' +
        '<div style="display:flex;gap:10px"><button class="btn secondary" style="flex:1" data-close-modal="1">Отмена</button>' +
        '<button class="btn ' + (danger ? 'danger' : '') + '" style="flex:1" id="modal-confirm-ok">' + esc(okLabel || 'Подтвердить') + '</button></div>',
        (body) => {
          body.querySelector('[data-close-modal]').addEventListener('click', App.closeModal);
          document.getElementById('modal-confirm-ok').addEventListener('click', () => { App.closeModal(); onOk(); });
        });
    },

    promptModal(title, placeholder, value, okLabel, onOk, multiline) {
      const isTextarea = !!multiline;
      const field = isTextarea
        ? '<textarea class="text-input" id="prompt-field" rows="4" placeholder="' + esc(placeholder) + '" style="resize:vertical;font-family:inherit">' + esc(value || '') + '</textarea>'
        : '<input class="text-input" id="prompt-field" type="text" placeholder="' + esc(placeholder) + '" value="' + esc(value || '') + '" autocapitalize="off" autocomplete="off">';
      App.openModal(title, field + '<button class="btn block" id="prompt-ok" style="margin-top:14px">' + esc(okLabel || 'Сохранить') + '</button>', (body) => {
        const input = document.getElementById('prompt-field');
        setTimeout(() => { try { input.focus(); } catch (e) {} }, 80);
        const submit = () => {
          const v = input.value.trim();
          App.closeModal();
          onOk(v);
        };
        document.getElementById('prompt-ok').addEventListener('click', submit);
        if (!isTextarea) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
      });
    },

    findTrack(id) { return App.S.tracks.find((t) => t.id === id); },
    currentTrack() { return App.S.queue[App.S.qIndex] || null; },

    coverUrl(t) {
      if (!t) return '';
      if (t.kind === 'file' && t.coverBlob instanceof Blob) {
        if (App._coverCache.has(t.id + '_b')) return App._coverCache.get(t.id + '_b');
        const u = URL.createObjectURL(t.coverBlob);
        App._coverCache.set(t.id + '_b', u);
        App._objUrls.push(u);
        return u;
      }
      if (typeof t.cover === 'string' && t.cover) return t.cover;
      if (t.coverBlob instanceof Blob) {
        if (App._coverCache.has(t.id + '_b')) return App._coverCache.get(t.id + '_b');
        const u = URL.createObjectURL(t.coverBlob);
        App._coverCache.set(t.id + '_b', u);
        App._objUrls.push(u);
        return u;
      }
      if (t.favicon) return t.favicon;
      return '';
    },

    coverInner(t) {
      const color = (t && t.coverColor) || (t ? T.meta.colorFor(t.name || '') : '#7C5CFF');
      const letter = t ? String(t.name || '♪').trim().charAt(0).toUpperCase() || '♪' : '♪';
      const src = App.coverUrl(t);
      return '<span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,' + esc(color) + ',#17142A);color:#fff;font-weight:800;font-size:24px;z-index:0">' + esc(letter) + '</span>' +
        (src ? '<img src="' + esc(src) + '" alt="" style="position:relative;z-index:1;width:100%;height:100%;object-fit:cover" onerror="this.remove()">' : '');
    },

    setCoverBox(el, t) {
      if (!el) return;
      const id = el.id;
      el.innerHTML = App.coverInner(t);
      el.id = id;
    },

    isLiked(t) {
      if (!t) return false;
      if (t.kind === 'radio') return App.S.favRadioIds.has(t.id);
      return !!t.favorite;
    },

    async toggleLike(t) {
      if (!t) return;
      if (t.kind === 'radio') {
        if (App.S.favRadioIds.has(t.id)) {
          App.S.favRadioIds.delete(t.id);
          App.S.favRadioTracks.delete(t.id);
        } else {
          App.S.favRadioIds.add(t.id);
          App.S.favRadioTracks.set(t.id, t);
        }
        App.saveRadioFavs();
        App.toast(App.S.favRadioIds.has(t.id) ? 'Станция в избранном' : 'Убрано из избранного');
      } else {
        t.favorite = !t.favorite;
        await T.db.putTrack(t);
        App.toast(t.favorite ? 'Добавлено в Избранное' : 'Убрано из Избранного');
      }
      App.refreshLibraryActiveStates();
      App.updatePlayerUI();
      App.renderRadioOnlyIfVisible();
    },

    saveRadioFavs() {
      T.db.kvSet('favRadioIds', Array.from(App.S.favRadioIds));
      T.db.kvSet('favRadioTracks', Array.from(App.S.favRadioTracks.values()));
    },

    renderRadioOnlyIfVisible() {
      if (App.S.tab === 'radio' && App.S.libFilter !== 'none' && typeof App.renderRadioListOnly === 'function') App.renderRadioListOnly();
    },

    async importFiles(fileList) {
      const files = Array.from(fileList || []);
      const good = files.filter((f) => (f.type && f.type.indexOf('audio') === 0) || /\.(mp3|m4a|aac|flac|wav|ogg|opus|aiff?)$/i.test(f.name));
      if (!good.length) { App.toast('Выберите аудиофайлы (MP3, M4A, FLAC, WAV, OGG)'); return []; }
      const banner = document.getElementById('import-banner');
      const text = document.getElementById('import-text');
      banner.classList.remove('hidden');
      const added = [];
      try {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        for (let i = 0; i < good.length; i++) {
          const f = good[i];
          text.textContent = 'Импорт ' + (i + 1) + ' из ' + good.length + ': ' + f.name.slice(0, 32);
          try {
            const m = await T.meta.extract(f);
            const dur = await T.meta.durationOf(f, true);
            const track = {
              id: ui.uid('t'),
              kind: 'file',
              name: m.title || f.name.replace(/\.[^.]+$/, ''),
              artist: m.artist || 'Неизвестный исполнитель',
              album: m.album || '',
              mime: f.type || 'audio/mpeg',
              size: f.size,
              blob: f,
              coverBlob: m.coverBlob || null,
              cover: m.coverBlob ? null : T.meta.placeholderCoverDataURL(m.title, m.coverColor),
              coverColor: m.coverColor || T.meta.colorFor(f.name),
              duration: dur || 0,
              addedAt: Date.now() + i,
              lastPlayed: 0,
              playCount: 0,
              favorite: false,
              rate: 1,
              preservePitch: true,
              sourceLabel: 'Мои файлы'
            };
            await T.db.putTrack(track);
            App.S.tracks.unshift(track);
            added.push(track);
          } catch (e) {
            console.warn('import failed', f.name, e);
          }
        }
      } finally {
        banner.classList.add('hidden');
        document.getElementById('file-input').value = '';
      }
      App.S.tracks.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
      App.renderLibrary();
      App.toast(added.length ? 'Добавлено треков: ' + added.length + '. Плей: полный EQ и скорость' : 'Не удалось прочитать выбранные файлы');
      return added;
    },

    addUrlTrack(raw, name, artist, startNow) {
      let url = String(raw || '').trim();
      if (!url) { App.toast('Вставьте ссылку на аудио'); return null; }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      try { new URL(url); } catch (e) { App.toast('Некорректная ссылка'); return null; }
      const guess = (name || '').trim() || decodeURIComponent(url.split('/').pop().split('?')[0]).replace(/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i, '') || 'Трек по ссылке';
      const existing = App.S.tracks.find((t) => t.url === url);
      const t = existing || {
        id: ui.uid('u'), kind: 'url', name: guess, artist: (artist || '').trim() || 'Аудио по ссылке',
        album: 'Ссылки', url: url, coverColor: T.meta.colorFor(url), duration: 0,
        addedAt: Date.now(), lastPlayed: 0, playCount: 0, favorite: false, rate: 1,
        preservePitch: true, sourceLabel: 'Прямая ссылка'
      };
      if (!existing) {
        App.S.tracks.unshift(t);
        T.db.putTrack(t);
      }
      App.renderLibrary();
      if (startNow !== false) {
        if (App.S.playerApi) App.S.playerApi.playTracks([t], 0);
      } else App.toast('Добавлено в библиотеку');
      return t;
    },

    async deleteTrack(id) {
      const t = App.findTrack(id);
      if (!t) return;
      App.confirmModal('Удалить трек?', '«' + t.name + '» будет удалён с этого устройства. Исходный файл в «Файлах» не изменится.', 'Удалить', async () => {
        const idx = App.S.queue.indexOf(t);
        if (idx !== -1 && idx !== App.S.qIndex) {
          App.S.queue.splice(idx, 1);
          if (idx < App.S.qIndex) App.S.qIndex--;
          App.saveSession();
        }
        App.S.tracks = App.S.tracks.filter((x) => x.id !== id);
        for (const pl of App.S.playlists) {
          if (pl.trackIds.includes(id)) {
            pl.trackIds = pl.trackIds.filter((x) => x !== id);
            await T.db.putPlaylist(pl);
          }
        }
        await T.db.deleteTrack(id);
        if (App.currentTrack() === t || (t && App.S.playerTrackId === t.id)) {
          App.pauseCurrent();
          App.S.playerTrackId = null;
          App.S.qIndex = -1;
          App.S.queue = [];
        }
        App.renderLibrary();
        App.renderQueue();
        App.updatePlayerUI();
        App.toast('Трек удалён');
      }, true);
    },

    async createPlaylist(name) {
      const clean = (name || '').trim() || 'Новый плейлист';
      const pl = {
        id: ui.uid('pl'), name: clean, trackIds: [],
        color: T.meta.PALETTE[App.S.playlists.length % T.meta.PALETTE.length],
        createdAt: Date.now()
      };
      App.S.playlists.unshift(pl);
      await T.db.putPlaylist(pl);
      App.S.openPlaylistId = pl.id;
      App.S.libFilter = 'playlists';
      App.renderLibrary();
      App.toast('Плейлист создан');
      return pl;
    },

    async toggleInPlaylist(plId, trackId) {
      const pl = App.S.playlists.find((p) => p.id === plId);
      if (!pl) return;
      const idx = pl.trackIds.indexOf(trackId);
      if (idx === -1) { pl.trackIds.push(trackId); App.toast('Добавлено в «' + pl.name + '»'); }
      else { pl.trackIds.splice(idx, 1); App.toast('Удалено из плейлиста'); }
      await T.db.putPlaylist(pl);
    },

    showTrackMenu(id) {
      const t = App.findTrack(id) || App.currentTrack();
      if (!t || (t.id !== id && !App.findTrack(id))) return;
      const inCur = t.kind === 'file' || t.kind === 'url';
      App.openModal(t.name, '<div class="action-list">' +
        '<button class="action-item" data-tmenu="play">' + icon('play', 20) + '<span>Играть</span></button>' +
        '<button class="action-item" data-tmenu="next">' + icon('next', 20) + '<span>Играть следующим</span></button>' +
        (inCur ? '<button class="action-item" data-tmenu="playlist">' + icon('plus', 20) + '<span>Добавить в плейлист</span></button>' : '') +
        '<button class="action-item" data-tmenu="edit">' + icon('edit', 20) + '<span>Название, исполнитель, альбом</span></button>' +
        (t.kind === 'file' ? '<button class="action-item" data-tmenu="share">' + icon('share', 20) + '<span>Поделиться файлом</span></button>' : '') +
        (t.url ? '<button class="action-item" data-tmenu="url">' + icon('link', 20) + '<span>Скопировать ссылку</span></button>' : '') +
        (inCur ? '<button class="action-item danger" data-tmenu="del" style="color:#ff6b6b">' + icon('trash', 20) + '<span>Удалить</span></button>' : '') +
        '</div>', (body) => {
          body.querySelectorAll('[data-tmenu]').forEach((b) => {
            b.addEventListener('click', () => {
              const k = b.getAttribute('data-tmenu');
              App.closeModal();
              if (k === 'play') App.S.playerApi.playTracks(inCur ? App.getFilteredTracks() : [t], inCur ? Math.max(0, App.getFilteredTracks().findIndex((x) => x.id === t.id)) : 0);
              else if (k === 'next') App.S.playerApi.queueNext(t);
              else if (k === 'playlist') App.showPlaylistPicker(t.id);
              else if (k === 'edit') App.showEditTrack(t.id);
              else if (k === 'share') App.shareTrack(t);
              else if (k === 'url') App.copyText(t.url);
              else if (k === 'del') App.deleteTrack(t.id);
            });
          });
        });
    },

    showPlaylistPicker(trackId) {
      const pls = App.S.playlists;
      const html = '<button class="btn block" id="pp-new" style="margin-bottom:12px">' + icon('plus', 18) + ' Новый плейлист</button>' +
        (pls.length ? pls.map((p) => {
          const has = p.trackIds.includes(trackId);
          return '<div class="link-card" style="align-items:center"><div class="link-card-main" data-pp="' + p.id + '" style="cursor:pointer"><div class="link-card-title">' + esc(p.name) + '</div><div class="link-card-sub">' + p.trackIds.length + ' тр. ' + (has ? '• уже добавлен' : '') + '</div></div><button class="chip ' + (has ? 'active' : '') + '" data-pp="' + p.id + '">' + (has ? '✓' : '+') + '</button></div>';
        }).join('') : '<p style="color:var(--text-dim);font-size:13px;text-align:center">Плейлистов пока нет</p>');
      App.openModal('В плейлист', html, (body) => {
        document.getElementById('pp-new').addEventListener('click', () => {
          App.closeModal();
          App.promptModal('Новый плейлист', 'Название плейлиста', '', 'Создать', async (name) => {
            const pl = await App.createPlaylist(name || 'Мой плейлист');
            await App.toggleInPlaylist(pl.id, trackId);
            App.renderLibrary();
          });
        });
        body.querySelectorAll('[data-pp]').forEach((el) => {
          el.addEventListener('click', async () => {
            await App.toggleInPlaylist(el.getAttribute('data-pp'), trackId);
            App.showPlaylistPicker(trackId);
            App.renderLibrary();
          });
        });
      });
    },

    showEditTrack(id) {
      const t = App.findTrack(id);
      if (!t) return;
      App.openModal('Редактировать', '<div style="display:grid;gap:10px">' +
        '<div><label class="stat-lbl">Название</label><input class="text-input" id="ed-name" value="' + esc(t.name) + '" style="margin-top:5px"></div>' +
        '<div><label class="stat-lbl">Исполнитель</label><input class="text-input" id="ed-artist" value="' + esc(t.artist || '') + '" style="margin-top:5px"></div>' +
        '<div><label class="stat-lbl">Альбом</label><input class="text-input" id="ed-album" value="' + esc(t.album || '') + '" style="margin-top:5px"></div></div>' +
        '<button class="btn block" id="ed-save" style="margin-top:16px">Сохранить</button>', () => {
          document.getElementById('ed-save').addEventListener('click', async () => {
            t.name = document.getElementById('ed-name').value.trim() || t.name;
            t.artist = document.getElementById('ed-artist').value.trim() || 'Неизвестный исполнитель';
            t.album = document.getElementById('ed-album').value.trim();
            await T.db.putTrack(t);
            App.closeModal();
            App.renderLibrary();
            App.updatePlayerUI();
            App.toast('Сохранено');
          });
        });
    },

    async shareTrack(t) {
      if (!t.blob) { App.toast('Этот трек не является файлом'); return; }
      const ext = ({ 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/flac': 'flac', 'audio/ogg': 'ogg' })[t.mime] || 'audio';
      const cleanName = t.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80);
      const fname = cleanName.indexOf('.') > 0 ? cleanName : cleanName + '.' + ext;
      try {
        const f = new File([t.blob], fname, { type: t.mime || 'audio/mpeg' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) {
          await navigator.share({ files: [f], title: t.name });
          return;
        }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      const u = URL.createObjectURL(t.blob);
      const a = document.createElement('a');
      a.href = u; a.download = fname;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 5000);
    },

    async copyText(s) {
      try { await navigator.clipboard.writeText(s); App.toast('Ссылка скопирована'); }
      catch (e) { App.promptModal('Скопируйте ссылку', '', s, 'Готово', () => {}); }
    },

    exportSettings() {
      const data = {
        app: 'Темп', version: 1, exportedAt: new Date().toISOString(),
        style: App.S.style, fx: App.S.fx, savedLinks: App.S.serviceSaved,
        favRadioIds: Array.from(App.S.favRadioIds), favRadioTracks: Array.from(App.S.favRadioTracks.values()),
        customPresets: App.S.customPresets,
        playlists: App.S.playlists.map((p) => ({ name: p.name, trackIds: p.trackIds, color: p.color }))
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u; a.download = 'tempo-settings.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      App.toast('Настройки экспортированы');
    },

    async importSettingsFile(file) {
      try {
        const d = JSON.parse(await file.text());
        if (d.style) { Object.assign(App.S.style, d.style); App.saveStyle(); App.applyStyle(); }
        if (d.fx) { Object.assign(App.S.fx, d.fx); if (Array.isArray(d.fx.eq)) App.S.fx.eq = d.fx.eq.slice(0, 10); App.saveFx(); App.applyFxToAudio(); }
        if (Array.isArray(d.savedLinks)) App.S.serviceSaved = d.savedLinks;
        if (Array.isArray(d.favRadioIds)) App.S.favRadioIds = new Set(d.favRadioIds);
        if (Array.isArray(d.favRadioTracks)) App.S.favRadioTracks = new Map(d.favRadioTracks.map((t) => [t.id, t]));
        if (Array.isArray(d.customPresets)) App.S.customPresets = d.customPresets;
        App.saveRadioFavs();
        App.saveServiceState();
        T.db.kvSet('customPresets', App.S.customPresets);
        App.renderStyle(); App.renderStudio(); App.updatePlayerUI();
        App.toast('Настройки импортированы');
      } catch (e) { App.toast('Не удалось прочитать файл настроек'); }
    },

    applyFxToAudio() { if (App.playerFx) App.playerFx(); },

    getFilteredTracks() {
      const s = App.S;
      let list = s.tracks.slice();
      if (s.openPlaylistId && s.libFilter === 'playlists') {
        const pl = s.playlists.find((p) => p.id === s.openPlaylistId);
        if (pl) list = pl.trackIds.map((id) => App.findTrack(id)).filter(Boolean);
      } else if (s.libFilter === 'fav') list = list.filter((t) => t.favorite);
      else if (s.libFilter === 'rated') list = list.filter((t) => Math.abs((t.rate || 1) - 1) > 0.001);
      else if (s.libFilter === 'recent') list = list.filter((t) => t.lastPlayed).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 50);
      if (s.libQuery.trim()) {
        const q = s.libQuery.trim().toLowerCase();
        list = list.filter((t) => ((t.name || '') + ' ' + (t.artist || '') + ' ' + (t.album || '')).toLowerCase().indexOf(q) !== -1);
      }
      return list;
    },

    refreshLibraryActiveStates() {
      if (App.S.tab !== 'library') return;
      if (typeof App.renderLibraryListOnly === 'function') App.renderLibraryListOnly();
    }
  };

  window.App = App;
})();
