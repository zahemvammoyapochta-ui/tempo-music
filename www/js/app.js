(function () {
  'use strict';
  const App = window.App;
  const T = App.T;
  const ui = App.ui;
  const esc = App.esc;
  const icon = App.icon;
  const audio = T.audio;
  const $ = (id) => document.getElementById(id);

  App._tabRendered = {};

  const TITLES = {
    library: ['Музыка в твоём темпе', 'Музыка'],
    services: ['Яндекс · VK · Spotify и другие', 'Сервисы'],
    radio: ['Мировой эфир без подписки', 'Радио'],
    studio: ['Скорость · Тон · Эквалайзер · Реверб', 'Студия'],
    style: ['Оформление под тебя', 'Стиль']
  };

  App.updateTopbar = function () {
    const t = App.S.tab;
    const pair = TITLES[t] || TITLES.library;
    $('brand-sub').textContent = pair[0];
    $('screen-title').textContent = pair[1];
    let actions = '';
    if (t === 'library') actions = '<button class="icon-btn" data-act="new-playlist" title="Новый плейлист">' + icon('folderPlus', 22) + '</button>';
    else if (t === 'services') actions = App.S.serviceEmbed ? '<button class="icon-btn" data-act="open-embed-external" title="Открыть в приложении">' + icon('external', 21) + '</button>' : '';
    else if (t === 'radio') actions = '<button class="icon-btn" data-act="refresh-radio" title="Обновить станции">' + icon('refresh', 21) + '</button>';
    else if (t === 'studio') actions = '<button class="icon-btn" data-act="reset-fx" title="Сбросить звук">' + icon('refresh', 21) + '</button>';
    $('topbar-actions').innerHTML = actions;
  };

  App.showTab = function (tab, force) {
    if (!TITLES[tab]) tab = 'library';
    App.S.tab = tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === tab));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tab));
    App.updateTopbar();
    const content = $('content');
    if (content) content.scrollTop = 0;
    if (tab === 'library' && (force || !App._tabRendered[tab])) { App.renderLibrary(); App._tabRendered[tab] = true; }
    else if (tab === 'services' && (force || !App._tabRendered[tab])) { App.renderServices(); App._tabRendered[tab] = true; }
    else if (tab === 'radio' && (force || !App._tabRendered[tab])) { App.renderRadio(); App._tabRendered[tab] = true; }
    else if (tab === 'studio' && (force || !App._tabRendered[tab] || true)) { App.renderStudio(); App._tabRendered[tab] = true; }
    else if (tab === 'style' && (force || !App._tabRendered[tab])) { App.renderStyle(); App._tabRendered[tab] = true; }
    if (tab === 'library') App.renderLibraryListOnly();
    if (tab === 'radio') App.renderRadioListOnly();
  };

  async function seedDemo(manual) {
    T.db.kvSet('demoSeeded', true);
    App.toast('Готовлю демо-коллекцию…');
    try {
      const list = await T.demo.createAll();
      await T.db.putTracks(list);
      App.S.tracks = list.concat(App.S.tracks);
      App.renderLibrary();
      App.toast('Демо готово: 3 трека, нажмите Play');
      if (manual && list.length) App.playerApi.playTracks(list, 0);
    } catch (e) { console.error(e); App.toast('Не удалось создать демо-треки'); }
  }

  function openUrlModal() {
    App.openModal('Добавить аудио по ссылке', '<div style="display:grid;gap:10px">' +
      '<input class="text-input" id="url-add-url" type="url" placeholder="https://example.com/track.mp3" autocapitalize="off">' +
      '<input class="text-input" id="url-add-name" type="text" placeholder="Название (необязательно)">' +
      '<p class="card-sub" style="margin:0">Для прямой ссылки на аудиофайл или поток работают скорость и сохранение тона.</p></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px"><button class="btn secondary" id="url-add-save">В библиотеку</button><button class="btn" id="url-add-play">Играть</button></div>', () => {
        const go = (play) => {
          const u = $('url-add-url').value, n = $('url-add-name').value;
          if (!u.trim()) { App.toast('Вставьте ссылку'); return; }
          App.closeModal();
          App.addUrlTrack(u, n, 'Аудио по ссылке', play);
        };
        $('url-add-save').addEventListener('click', () => go(false));
        $('url-add-play').addEventListener('click', () => go(true));
      });
  }

  function openSpecificTrackRate(t) {
    if (!t) return;
    if (App.currentTrack() === t && App.S.hasLoadedTrack) { App.openRateModal(); return; }
    const r0 = t.rate !== undefined ? t.rate : 1;
    App.openModal('Скорость: ' + t.name, '<div style="text-align:center;font-size:38px;font-weight:800;color:var(--accent);margin-bottom:10px" id="str-val">' + ui.rateLabel(r0) + '</div>' +
      '<input type="range" class="range" id="str-range" min="0.25" max="3" step="0.01" value="' + r0 + '">' +
      ui.switchHtml('str-pitch', t.preservePitch !== false, 'Сохранять тон', '') +
      '<button class="btn block" id="str-save" style="margin-top:14px">Сохранить скорость для этого трека</button>', (body) => {
        const r = body.querySelector('#str-range');
        r.style.setProperty('--fill', ((r0 - 0.25) / 2.75 * 100) + '%');
        r.addEventListener('input', () => {
          r.style.setProperty('--fill', ((Number(r.value) - 0.25) / 2.75 * 100) + '%');
          body.querySelector('#str-val').textContent = ui.rateLabel(Number(r.value));
        });
        body.querySelector('#str-save').addEventListener('click', async () => {
          t.rate = Number(r.value);
          t.preservePitch = body.querySelector('#str-pitch').checked;
          await T.db.putTrack(t);
          App.closeModal(); App.renderLibraryListOnly();
          App.toast('Сохранено: ' + ui.rateLabel(t.rate));
        });
      });
  }

  async function toggleStreamFx(on) {
    const t = App.currentTrack();
    if (!on) {
      App.S.fx.streamFx = false;
      App.S.streamCorsOk = false;
      App.saveFx();
      if (t && t.kind !== 'file' && App.S.hasLoadedTrack && audio.useWebAudio) {
        const was = audio.isPlaying(), pos = audio.currentTime();
        App.playerApi.loadCurrent({ autoplay: was, startTime: pos });
      }
      App.renderStudio();
      return;
    }
    if (t && t.kind !== 'file') {
      App.toast('Проверяю разрешение сервера (CORS)…');
      const ok = await audio.checkCors(t.url);
      if (!ok) {
        App.S.fx.streamFx = false; App.S.streamCorsOk = false;
        App.saveFx(); App.renderStudio();
        App.toast('Этот сервер не разрешает доступ к аудиоданным — оставлен прямой режим (скорость работает)');
        return;
      }
      App.S.streamCorsOk = true;
      const was = audio.isPlaying(), pos = audio.currentTime();
      App.S.fx.streamFx = true;
      App.saveFx();
      App.playerApi.loadCurrent({ autoplay: was, startTime: pos });
      App.toast(audio.useWebAudio ? 'Эквалайзер и эффекты активны для этого потока' : 'Поток переключён');
    } else {
      App.S.fx.streamFx = true;
      App.saveFx();
      App.toast('Для файлов все эффекты уже работают автоматически');
    }
    App.renderStudio();
  }

  function resetFx() {
    const keepRate = App.S.fx.rememberPerTrack;
    const def = App.DEFAULT_FX;
    Object.keys(def).forEach((k) => {
      if (k === 'rate' || k === 'preservePitch' || k === 'rememberPerTrack' || k === 'streamFx' || k === 'userVolume') return;
      App.S.fx[k] = Array.isArray(def[k]) ? def[k].slice() : def[k];
    });
    App.playerFx();
    App.setRate(1, { preservePitch: true, saveToTrack: false });
    if (App.currentTrack() && App.currentTrack().kind === 'file') {
      const t = App.currentTrack(); t.rate = 1; t.preservePitch = true; T.db.putTrack(t);
    }
    App.saveFx();
    App.renderStudio(); App.renderSoundPane();
    App.toast('Эквалайзер и эффекты сброшены' + (keepRate ? '' : ''));
  }

  const ACT = {
    'import-files': () => $('file-input').click(),
    'add-url-modal': openUrlModal,
    'seed-demo': () => seedDemo(true),
    'new-playlist': () => App.promptModal('Новый плейлист', 'Название плейлиста', '', 'Создать', (n) => App.createPlaylist(n)),
    'open-playlist': (el) => { App.S.openPlaylistId = el.getAttribute('data-id'); App.renderLibraryListOnly(); },
    'close-playlist': () => { App.S.openPlaylistId = null; App.renderLibraryListOnly(); },
    'playlist-menu': (el) => App.renderPlaylistMenu(el.getAttribute('data-id')),
    'play-shuffled': () => {
      const was = App.S.shuffle; App.S.shuffle = true;
      const list = App.getFilteredTracks();
      App.playerApi.playTracks(list, 0);
      if (!was) App.S.shuffle = true;
      App.updatePlayerUI();
    },
    'play-library-track': (el) => {
      const id = el.getAttribute('data-id');
      const t = App.findTrack(id);
      if (!t) return;
      if (App.currentTrack() === t && App.S.playerTrackId === t.id && App.S.hasLoadedTrack) { audio.toggle(); return; }
      const list = App.getFilteredTracks();
      const idx = Math.max(0, list.findIndex((x) => x.id === id));
      App.playerApi.playTracks(list.length ? list : [t], idx);
    },
    'like-track': (el) => { const t = App.findTrack(el.getAttribute('data-id')); App.toggleLike(t); },
    'track-menu': (el) => App.showTrackMenu(el.getAttribute('data-id')),
    'open-track-rate': (el) => openSpecificTrackRate(App.findTrack(el.getAttribute('data-id'))),
    'remove-from-playlist': async (el) => {
      const plId = App.S.openPlaylistId;
      if (plId) { await App.toggleInPlaylist(plId, el.getAttribute('data-id')); App.renderLibraryListOnly(); }
    },
    'toggle-play': () => App.playerApi.togglePlay(),
    'rate-set': (el) => { audio.unlock(); App.setRate(Number(el.getAttribute('data-val')), { saveToTrack: false }); },
    'rate-adjust': (el) => { audio.unlock(); App.setRate((audio.rate || 1) + Number(el.getAttribute('data-val'))); },
    'eq-preset': (el) => App.applyEqPreset(el.getAttribute('data-id')),
    'mood': (el) => App.applyMood(el.getAttribute('data-id')),
    'reverb-type': (el) => { App.S.fx.reverbType = el.getAttribute('data-id'); App.playerFx(); App.saveFx(); App.renderStudio(); },
    'toggle-reverb': () => { App.S.fx.reverb = App.S.fx.reverb > 0 ? 0 : 35; App.S.fx.bypass = false; App.playerFx(); App.saveFx(); App.renderStudio(); App.renderSoundPane(); },
    'save-custom-preset': () => App.saveCustomPreset(),
    'apply-custom-preset': (el) => App.applyCustomPreset(el.getAttribute('data-id')),
    'delete-custom-preset': (el) => { App.S.customPresets = App.S.customPresets.filter((p) => p.id !== el.getAttribute('data-id')); T.db.kvSet('customPresets', App.S.customPresets); App.renderStudio(); },
    'go-studio': () => { App.closeSheet(); App.showTab('studio'); },
    'toggle-shuffle': () => App.playerApi.toggleShuffle(),
    'clear-future': () => {
      if (App.S.qIndex >= 0) App.S.queue = App.S.queue.slice(0, App.S.qIndex + 1);
      App.renderQueue(); App.saveSession(); App.toast('Будущие треки убраны из очереди');
    },
    'queue-remove': (el) => {
      const qi = Number(el.getAttribute('data-qi'));
      if (qi > App.S.qIndex && qi < App.S.queue.length) App.S.queue.splice(qi, 1);
      App.renderQueue(); App.saveSession();
    },
    'service-apply': () => {
      const v = $('svc-input') ? $('svc-input').value : '';
      App.S._svcDraft = v;
      App.handleServiceInput(v);
    },
    'service-save-input': () => {
      const v = $('svc-input') ? $('svc-input').value.trim() : '';
      const r = T.services.parseInput(v);
      if (!r) { App.toast('Вставьте корректную ссылку или HTML-код'); return; }
      if (r.type === 'vkwidget') App.addSavedLink('https://vk.com/music/playlist/' + r.ownerId + '_' + r.playlistId, r.label);
      else if (r.type === 'iframe' || r.type === 'url') {
        const u = r.originalUrl || r.url || (r.src && r.src.indexOf('http') === 0 ? r.src : '');
        if (u) App.addSavedLink(u, r.label); else App.toast('Сохраните плеер звездой после встраивания');
      } else if (r.url) App.addSavedLink(r.url, r.label);
    },
    'service-embed-modal': (el) => App.openServiceModal(el.getAttribute('data-id')),
    'service-open-external': (el) => {
      const s = T.services.list.find((x) => x.id === el.getAttribute('data-id'));
      if (s) T.services.openExternal(s.url);
    },
    'toggle-service-guide': () => { App.S.serviceGuideOpen = !App.S.serviceGuideOpen; App.renderServices(); },
    'reload-embed': () => { const f = $('service-iframe'); if (f && App.S.serviceEmbed) f.src = App.S.serviceEmbed.src; },
    'save-embed': () => {
      const em = App.S.serviceEmbed;
      if (em) { App.addSavedLink(em.originalUrl || em.src, em.label); App.toast('Ссылка сохранена в «Мои ссылки»'); }
    },
    'open-embed-external': () => {
      const em = App.S.serviceEmbed;
      if (em) T.services.openExternal(em.originalUrl || (em.src.indexOf('http') === 0 ? em.src : 'https://music.yandex.ru/'));
    },
    'close-embed': () => { App.S.serviceEmbed = null; App.saveServiceState(); App.renderServices(); App.updateTopbar(); },
    'open-saved-link': (el) => {
      const l = App.S.serviceSaved.find((x) => x.id === el.getAttribute('data-id'));
      if (!l) return;
      const r = T.services.parseInput(l.url);
      if (r && (r.type === 'iframe' || r.type === 'vkwidget')) App.handleServiceInput(l.url);
      else T.services.openExternal(l.url);
    },
    'delete-saved-link': (el) => {
      const id = el.getAttribute('data-id');
      App.S.serviceSaved = App.S.serviceSaved.filter((x) => x.id !== id);
      App.saveServiceState(); App.renderServices();
    },
    'play-radio-idx': (el) => {
      const list = App.radioDisplayList();
      const idx = Number(el.getAttribute('data-idx'));
      const t = list[idx];
      if (t && t.id) T.radio.click(String(t.id).replace(/^radio_/, ''));
      App.playerApi.playTracks(list, idx);
    },
    'like-radio': (el) => App.toggleLike(App.findRadioById(el.getAttribute('data-id'))),
    'refresh-radio': () => App.loadRadioOnline(),
    'reset-fx': resetFx,
    'persist-storage': async () => {
      if (!navigator.storage || !navigator.storage.persist) { App.toast('Защита уже обеспечивается хранилищем приложения'); return; }
      const ok = await navigator.storage.persist();
      App.toast(ok ? 'Постоянное хранилище включено' : 'Система не выдала запрос — используйте .ipa для надёжности');
    },
    'export-settings': () => App.exportSettings(),
    'import-settings': () => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'application/json,.json'; inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.addEventListener('change', () => { if (inp.files[0]) App.importSettingsFile(inp.files[0]); inp.remove(); });
      inp.click();
    },
    'reset-style': () => {
      App.S.style = Object.assign({}, App.DEFAULT_STYLE);
      App.saveStyle(); App.applyStyle(); App.renderStyle(); App.updatePlayerUI();
      App.toast('Оформление сброшено');
    },
    'clear-library': () => App.confirmModal('Очистить библиотеку?', 'Все импортированные файлы и плейлисты будут удалены из приложения. Файлы в «Файлах» на iPhone не пострадают.', 'Очистить', async () => {
      audio.pause();
      if (audio.el) audio.el.removeAttribute('src');
      const oldPlaylists = App.S.playlists.slice();
      App.S.tracks = []; App.S.playlists = []; App.S.queue = []; App.S.qIndex = -1; App.S.hasLoadedTrack = false; App.S.playerTrackId = null;
      await T.db.clearTracks();
      for (const p of oldPlaylists) await T.db.deletePlaylist(p.id);
      T.db.kvSet('session', null);
      App.closeSheet(); App.renderLibrary(); App.updatePlayerUI(); App.renderQueue();
      App.toast('Библиотека очищена');
    }, true)
  };

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    const actEl = t.closest('[data-act]');
    if (actEl) {
      const k = actEl.getAttribute('data-act');
      if (ACT[k]) {
        e.preventDefault();
        e.stopPropagation();
        try { ACT[k](actEl, e); } catch (err) { console.error('action error', k, err); }
        return;
      }
    }
    const sf = t.closest('[data-style-field]');
    if (sf) {
      const field = sf.getAttribute('data-style-field');
      let val = sf.getAttribute('data-style-val');
      if (field === 'seekStep') val = Number(val);
      App.S.style[field] = val;
      App.saveStyle(); App.applyStyle(); App.renderStyle(); App.updatePlayerUI();
      return;
    }
    const row = t.closest('.track-row[data-qindex]');
    if (row && !t.closest('button')) {
      const qi = Number(row.getAttribute('data-qindex'));
      if (qi >= 0 && qi < App.S.queue.length) {
        App.S.qIndex = qi;
        audio.unlock();
        App.playerApi.loadCurrent({ autoplay: true });
        App.renderQueue();
      }
    }
  });

  document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => App.showTab(b.getAttribute('data-tab'))));

  let fxRaf = 0;
  let fxSaveTimer = 0;
  let lastStreamToast = 0;
  function scheduleFxSave() {
    clearTimeout(fxSaveTimer);
    fxSaveTimer = setTimeout(() => App.saveFx(), 250);
  }

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el || !el.getAttribute) return;
    const k = el.getAttribute('data-inp');
    if (!k) return;
    if (k === 'rate-slider') {
      App.setRate(Number(el.value));
      return;
    }
    if (k === 'eq-band') {
      const band = Number(el.getAttribute('data-band'));
      App.S.fx.eq[band] = Number(el.value);
      App.S.fx.eqEnabled = true;
      App.S.fx.bypass = false;
      App.updateFxLiveLabels(band);
      if (!fxRaf) fxRaf = requestAnimationFrame(() => { fxRaf = 0; App.playerFx(); });
      if (App.currentTrack() && App.currentTrack().kind !== 'file' && !audio.useWebAudio && Date.now() - lastStreamToast > 5000) {
        lastStreamToast = Date.now();
        App.toast('Для аудиофайлов EQ работает сразу. Для веб-потока включите переключатель внизу Студии');
      }
      scheduleFxSave();
      return;
    }
    const map = {
      'fx-preamp': (v) => { App.S.fx.preamp = v; return (v > 0 ? '+' : '') + v + ' дБ'; },
      'fx-reverb': (v) => { App.S.fx.reverb = v; return Math.round(v) + '%'; },
      'fx-bass': (v) => { App.S.fx.bassBoost = v; return '+' + v + ' дБ'; },
      'fx-balance': (v) => { App.S.fx.balance = v; return v === 0 ? 'Центр' : (v < 0 ? 'Л ' + Math.round(-v * 100) + '%' : 'П ' + Math.round(v * 100) + '%'); },
      'fx-volume': (v) => { App.S.fx.userVolume = v; return Math.round(v * 100) + '%'; }
    };
    if (map[k]) {
      const label = map[k](Number(el.value));
      const valEl = $(el.id + '-val');
      if (valEl) valEl.textContent = label;
      const min = Number(el.min) || 0, max = Number(el.max) || 1;
      el.style.setProperty('--fill', (((Number(el.value) - min) / (max - min || 1)) * 100) + '%');
      if (!fxRaf) fxRaf = requestAnimationFrame(() => { fxRaf = 0; App.playerFx(); });
      scheduleFxSave();
    }
  });

  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (!el || !el.getAttribute) return;
    const k = el.getAttribute('data-chg');
    if (!k) return;
    if (k === 'pitch') App.setPitch(el.checked, true);
    else if (k === 'remember') { App.S.fx.rememberPerTrack = el.checked; App.saveFx(); }
    else if (k === 'eq-enabled') { App.S.fx.eqEnabled = el.checked; App.playerFx(); App.saveFx(); App.updateFxLiveLabels(); }
    else if (k === 'bypass') { App.S.fx.bypass = el.checked; App.playerFx(); App.saveFx(); App.updatePlayerUI(); }
    else if (k === 'stream-fx') { el.disabled = true; try { await toggleStreamFx(el.checked); } finally { el.disabled = false; } }
    else if (k === 'sty-anim') { App.S.style.anim = el.checked; App.saveStyle(); App.applyStyle(); }
    else if (k === 'sty-ratebadge') { App.S.style.showRateBadge = el.checked; App.saveStyle(); App.renderLibraryListOnly(); App.refreshRateUI(); }
    else if (k === 'sty-resume') { App.S.style.resumePosition = el.checked; App.saveStyle(); }
    else if (k === 'custom-accent') {
      App.S.style.accent = el.value; App.saveStyle(); App.applyStyle(); App.renderStyle();
    }
  });

  function bindStaticUi() {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const t = b.getAttribute('data-tab');
      const ic = { library: 'music', services: 'services', radio: 'radio', studio: 'sliders', style: 'palette' }[t] || 'music';
      b.querySelector('.tab-ic').innerHTML = icon(ic, 23);
    });
    $('sheet-close').innerHTML = icon('chevronDown', 25);
    $('sheet-menu').innerHTML = icon('more', 23);
    $('modal-close').innerHTML = icon('close', 20);
    $('full-like').innerHTML = icon('heart', 22);

    $('modal-close').addEventListener('click', App.closeModal);
    $('modal-backdrop').addEventListener('click', (e) => { if (e.target === $('modal-backdrop')) App.closeModal(); });
    $('sheet-close').addEventListener('click', App.closeSheet);
    $('mini-open').addEventListener('click', () => App.openSheet('main'));
    $('mini-cover-box').addEventListener('click', () => App.openSheet('main'));
    $('mini-prev').addEventListener('click', (e) => { e.stopPropagation(); audio.unlock(); App.playerApi.prevTrack(); });
    $('mini-next').addEventListener('click', (e) => { e.stopPropagation(); audio.unlock(); App.playerApi.nextTrack(false); });
    $('mini-play').addEventListener('click', (e) => { e.stopPropagation(); App.playerApi.togglePlay(); });
    $('mini-rate').addEventListener('click', (e) => { e.stopPropagation(); App.openRateModal(); });
    document.querySelectorAll('#sheet-seg .seg-btn').forEach((b) => b.addEventListener('click', () => App.switchSheetPane(b.getAttribute('data-pane'))));
    $('sheet-menu').addEventListener('click', () => { const t = App.currentTrack(); if (t) App.showTrackMenu(t.id); });

    $('btn-play').addEventListener('click', () => App.playerApi.togglePlay());
    $('btn-next').addEventListener('click', () => { audio.unlock(); App.playerApi.nextTrack(false); });
    $('btn-prev').addEventListener('click', () => { audio.unlock(); App.playerApi.prevTrack(); });
    $('btn-shuffle').addEventListener('click', () => App.playerApi.toggleShuffle());
    $('btn-repeat').addEventListener('click', () => App.playerApi.cycleRepeat());
    $('btn-seek-back').addEventListener('click', () => { audio.seekBy(-App.S.style.seekStep); });
    $('btn-seek-fwd').addEventListener('click', () => { audio.seekBy(App.S.style.seekStep); });
    $('btn-ab').addEventListener('click', App.handleAb);
    $('btn-rate-quick').addEventListener('click', App.openRateModal);
    $('btn-sleep').addEventListener('click', App.openSleepModal);
    $('live-badge').addEventListener('click', () => { audio.seekLiveEdge(); App.toast('Переход к прямому эфиру'); });
    $('full-like').addEventListener('click', () => App.toggleLike(App.currentTrack()));

    const sb = $('seek-bar');
    sb.addEventListener('input', () => {
      const dur = audio.duration();
      if (dur) {
        $('time-cur').textContent = T.meta.formatTime((Number(sb.value) / 1000) * dur);
        sb.style.setProperty('--fill', (Number(sb.value) / 10) + '%');
      }
    });
    sb.addEventListener('change', () => {
      const dur = audio.duration();
      if (dur) audio.seek((Number(sb.value) / 1000) * dur);
    });

    $('file-input').addEventListener('change', (e) => App.importFiles(e.target.files));

    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') { if (e.key === 'Escape') App.closeModal(); return; }
      if (e.key === 'Escape') { if (!$('modal-backdrop').classList.contains('hidden')) App.closeModal(); else App.closeSheet(); }
      else if (e.code === 'Space') { e.preventDefault(); App.playerApi.togglePlay(); }
      else if (e.key === 'ArrowRight' && !e.metaKey) audio.seekBy(App.S.style.seekStep);
      else if (e.key === 'ArrowLeft' && !e.metaKey) audio.seekBy(-App.S.style.seekStep);
    });
  }

  function bindGestures() {
    const mini = $('mini-player');
    let mStart = null;
    mini.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0]; mStart = { x: t.clientX, y: t.clientY, time: Date.now() };
    }, { passive: true });
    mini.addEventListener('touchend', (e) => {
      if (!mStart || !e.changedTouches[0]) return;
      const t = e.changedTouches[0];
      const dy = t.clientY - mStart.y, dx = t.clientX - mStart.x;
      if (dy < -40 && Math.abs(dy) > Math.abs(dx)) App.openSheet('main');
      mStart = null;
    }, { passive: true });

    const sheet = $('player-sheet');
    const inner = sheet.querySelector('.sheet-inner');
    const hz = $('sheet-handle-zone');
    let hY = 0, hDy = 0, dragging = false;
    hz.addEventListener('touchstart', (e) => { if (e.touches[0]) { hY = e.touches[0].clientY; hDy = 0; dragging = true; } }, { passive: true });
    hz.addEventListener('touchmove', (e) => {
      if (!dragging || !e.touches[0]) return;
      hDy = Math.max(0, e.touches[0].clientY - hY);
      inner.style.transform = 'translateY(' + hDy + 'px)';
      inner.style.transition = 'none';
    }, { passive: true });
    hz.addEventListener('touchend', () => {
      dragging = false;
      inner.style.transform = ''; inner.style.transition = '';
      if (hDy > 110) App.closeSheet();
    }, { passive: true });

    const art = $('art-frame');
    let aX = 0, aY = 0, lastTap = 0, lastTapX = 0;
    art.addEventListener('touchstart', (e) => { if (e.touches[0]) { aX = e.touches[0].clientX; aY = e.touches[0].clientY; } }, { passive: true });
    art.addEventListener('touchend', (e) => {
      if (!e.changedTouches[0]) return;
      const t = e.changedTouches[0], dx = t.clientX - aX, dy = t.clientY - aY, now = Date.now();
      if (Math.abs(dx) > 65 && Math.abs(dy) < 45) {
        audio.unlock();
        if (dx < 0) App.playerApi.nextTrack(false); else App.playerApi.prevTrack();
        return;
      }
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) {
        if (now - lastTap < 320 && Math.abs(t.clientX - lastTapX) < 50) {
          const box = art.getBoundingClientRect();
          audio.seekBy((t.clientX - box.left < box.width / 2 ? -1 : 1) * App.S.style.seekStep);
          lastTap = 0;
        } else lastTap = now;
        lastTapX = t.clientX;
      }
    }, { passive: true });

    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => {
      const tag = (e.target && e.target.tagName || '').toLowerCase();
      if (tag !== 'input' && tag !== 'textarea') e.preventDefault();
    });
  }

  async function restoreSession() {
    const s = App.S.session;
    App.S.repeat = (s && s.repeat) || 'off';
    App.S.shuffle = !!(s && s.shuffle);
    if (!App.S.style.resumePosition || !s) return;
    let cur = s.currentTrackId ? App.findTrack(s.currentTrackId) : null;
    if (!cur && s.snapshot && s.snapshot.url) cur = s.snapshot;
    if (!cur) return;
    let q = (s.queueIds || []).map((id) => App.findTrack(id)).filter(Boolean);
    if (!q.length) q = [cur];
    let qi = q.indexOf(cur);
    if (qi === -1) { q.unshift(cur); qi = 0; }
    App.S.queue = q; App.S.qIndex = qi;
    App.playerApi.loadCurrent({ autoplay: false, startTime: s.position || 0 });
  }

  async function boot() {
    App.applyStyle();
    bindStaticUi();
    bindGestures();
    try {
      const storedStyle = localStorage.getItem('tempo:kv:style') ? null : await T.db.kvGet('style', null);
      const storedFx = localStorage.getItem('tempo:kv:fx') ? null : await T.db.kvGet('fx', null);
      if (storedStyle) { Object.assign(App.S.style, storedStyle); App.saveStyle(); App.applyStyle(); }
      if (storedFx && Array.isArray(storedFx.eq)) { Object.assign(App.S.fx, storedFx); App.saveFx(); }

      const [tracks, pls] = await Promise.all([T.db.getAllTracks(), T.db.getAllPlaylists()]);
      App.S.tracks = tracks.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
      App.S.playlists = pls.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

      if (!App.S.tracks.length && !T.db.kvGetSync('demoSeeded', false)) {
        T.db.kvSet('demoSeeded', true);
        const demo = await T.demo.createAll();
        await T.db.putTracks(demo);
        App.S.tracks = demo;
      }

      App.S.playerApi = App.playerApi;
      App.applyStyle();
      App.renderLibrary();
      App._tabRendered.library = true;
      App.renderStudio(); App._tabRendered.studio = true;
      App.renderStyle(); App._tabRendered.style = true;
      App.renderRadio(); App._tabRendered.radio = true;
      App.updateTopbar();
      App.updatePlayerUI();
      App.playerFx();
      await restoreSession();
      App.S.ready = true;
      App.startViz();

      if (!App.isNative() && 'serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      }
    } catch (e) {
      console.error('boot error', e);
      App.S.ready = true;
      App.toast('Ошибка запуска: ' + (e && e.message ? e.message : e));
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
  window.App = App;
})();
