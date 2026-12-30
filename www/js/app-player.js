(function () {
  'use strict';
  const App = window.App;
  const T = App.T;
  const ui = App.ui;
  const esc = App.esc;
  const icon = App.icon;
  const audio = T.audio;
  let switchTimer = 0;
  let trackCounted = null;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, Number(v) || 0)); }
  function currentRate() { return audio.el ? audio.rate : (App.S.fx.rate || 1); }
  function currentPitch() { return audio.preservePitch; }

  function fillRange(el, val) {
    if (!el) return;
    const min = Number(el.min) || 0, max = Number(el.max) || 100;
    const pct = Math.max(0, Math.min(100, ((val - min) / (max - min || 1)) * 100));
    el.style.setProperty('--fill', pct.toFixed(2) + '%');
    if (document.activeElement !== el) el.value = val;
  }

  function syncFxToAudio() {
    const fx = App.S.fx;
    audio.applyFX({
      preamp: fx.preamp, eqEnabled: fx.eqEnabled, eq: fx.eq, bassBoost: fx.bassBoost,
      reverb: fx.reverb, reverbType: fx.reverbType, balance: fx.balance, bypass: fx.bypass
    });
    audio.setVolume(fx.userVolume !== undefined ? fx.userVolume : 1);
    if (App.S._fadeMultiplier !== undefined) audio.setFadeMultiplier(App.S._fadeMultiplier);
  }
  App.playerFx = syncFxToAudio;

  function setRate(rate, opts) {
    opts = opts || {};
    const r = Math.round(clamp(rate, 0.25, 3) * 100) / 100;
    const pitch = opts.preservePitch !== undefined ? !!opts.preservePitch : currentPitch();
    App.S.fx.rate = r;
    App.S.fx.preservePitch = pitch;
    audio.setRate(r, pitch);
    const t = App.currentTrack();
    if (t && (opts.saveToTrack || App.S.fx.rememberPerTrack)) {
      t.rate = r;
      t.preservePitch = pitch;
      if (t.kind === 'file' || t.kind === 'url') {
        clearTimeout(App._rateSaveTimer);
        App._rateSaveTimer = setTimeout(() => T.db.putTrack(t), 300);
      }
    }
    App.saveFx();
    App.refreshRateUI();
    if (opts.renderFull) { App.renderStudio(); App.renderSoundPane(); }
  }

  function setPitch(on, renderFull) {
    const pitch = !!on;
    App.S.fx.preservePitch = pitch;
    audio.setRate(currentRate(), pitch);
    const t = App.currentTrack();
    if (t && App.S.fx.rememberPerTrack) {
      t.preservePitch = pitch;
      if (t.kind === 'file' || t.kind === 'url') T.db.putTrack(t);
    }
    App.saveFx();
    App.refreshRateUI();
    if (renderFull) { App.renderStudio(); App.renderSoundPane(); }
  }

  function effectiveTrackRate(t) {
    if (t && t.kind === 'file' && App.S.fx.rememberPerTrack && typeof t.rate === 'number') {
      return { rate: t.rate, pitch: t.preservePitch !== undefined ? t.preservePitch : App.S.fx.preservePitch };
    }
    return { rate: App.S.fx.rate || 1, pitch: App.S.fx.preservePitch !== false };
  }

  function effectiveQueueIds() { return App.S.queue.map((t) => t.id); }

  App.saveSession = function () {
    const t = App.currentTrack();
    const pos = audio.el ? audio.currentTime() : 0;
    const s = {
      currentTrackId: t ? t.id : null,
      position: pos,
      repeat: App.S.repeat,
      shuffle: App.S.shuffle,
      queueIds: effectiveQueueIds().filter((id) => !!App.findTrack(id)),
      snapshot: t && (t.kind === 'radio' || t.kind === 'url') ? {
        id: t.id, kind: t.kind, name: t.name, artist: t.artist, album: t.album, url: t.url,
        favicon: t.favicon || '', coverColor: t.coverColor, sourceLabel: t.sourceLabel || '', rate: t.rate || 1
      } : null
    };
    T.db.kvSet('session', s);
  };

  function loadCurrent(opts) {
    opts = opts || {};
    const t = App.currentTrack();
    if (!t) return;
    const src = t.kind === 'file' && t.blob ? URL.createObjectURL(t.blob) : t.url;
    if (!src) { App.toast('У трека нет аудиоисточника'); return; }
    App.S._trackObjUrl = src;
    App.S.playerTrackId = t.id;
    App.S.hasLoadedTrack = true;
    resetAb(false);
    const r = effectiveTrackRate(t);
    const webAudio = t.kind === 'file' || (!!App.S.fx.streamFx && !!App.S.streamCorsOk && !!t.url);
    syncFxToAudio();
    audio.setFadeMultiplier(1);
    App.S._fadeMultiplier = 1;
    try { audio.load(src, {
      webAudio: webAudio,
      crossOrigin: webAudio && t.kind !== 'file',
      startTime: opts.startTime || 0,
      rate: r.rate,
      preservePitch: r.pitch,
      isLive: t.kind === 'radio'
    }); } catch (e) { console.error(e); }
    trackCounted = null;
    updateMediaSession(t);
    App.applyStyle();
    App.updatePlayerUI();
    if (opts.autoplay) audio.play();
    App.saveSession();
  }

  function updateMediaSession(t) {
    audio.updateMediaSession({
      title: t.name, artist: t.artist || '', album: t.album || '',
      artwork: App.coverUrl(t) || 'icons/icon-512.png'
    });
  }

  function playTracks(list, index, opts) {
    opts = opts || {};
    if (!list || !list.length) { App.toast('Здесь пока нет треков'); return; }
    audio.unlock();
    App.S.baseQueue = list.slice();
    const startIdx = clamp(index || 0, 0, list.length - 1);
    if (App.S.shuffle && list.length > 1) {
      const rest = list.filter((_, i) => i !== startIdx);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = rest[i]; rest[i] = rest[j]; rest[j] = tmp;
      }
      App.S.queue = [list[startIdx]].concat(rest);
      App.S.qIndex = 0;
    } else {
      App.S.queue = list.slice();
      App.S.qIndex = startIdx;
    }
    loadCurrent({ autoplay: opts.autoplay !== false, startTime: opts.startTime || 0 });
    App.renderLibraryListOnly();
    App.renderQueue();
  }

  function nextTrack(fromEnded) {
    if (!App.S.queue.length) return;
    if (fromEnded && App.S.repeat === 'one') {
      audio.seek(0); audio.play(); return;
    }
    let ni = App.S.qIndex + 1;
    if (ni >= App.S.queue.length) {
      if (App.S.repeat === 'all' || !fromEnded) ni = 0;
      else { audio.pause(); audio.seek(0); App.updatePlayerUI(); App.saveSession(); return; }
    }
    App.S.qIndex = ni;
    loadCurrent({ autoplay: true });
    App.renderQueue();
    App.renderLibraryListOnly();
  }

  function prevTrack() {
    if (!App.S.queue.length) return;
    if (audio.currentTime() > 3) { audio.seek(0); return; }
    let pi = App.S.qIndex - 1;
    if (pi < 0) pi = App.S.repeat === 'all' ? App.S.queue.length - 1 : 0;
    App.S.qIndex = pi;
    loadCurrent({ autoplay: true });
    App.renderQueue();
    App.renderLibraryListOnly();
  }

  function togglePlay() {
    audio.unlock();
    const t = App.currentTrack();
    if (!App.S.hasLoadedTrack || !t) {
      const list = App.S.tracks.length ? App.S.tracks : [];
      if (list.length) playTracks(list, 0);
      else App.toast('Добавьте трек или включите радио');
      return;
    }
    audio.toggle();
  }

  function toggleShuffle() {
    App.S.shuffle = !App.S.shuffle;
    const cur = App.currentTrack();
    if (App.S.shuffle) {
      App.S.baseQueue = App.S.queue.slice();
      const rest = App.S.queue.filter((_, i) => i !== App.S.qIndex);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = rest[i]; rest[i] = rest[j]; rest[j] = tmp;
      }
      App.S.queue = cur ? [cur].concat(rest) : rest;
      App.S.qIndex = cur ? 0 : -1;
    } else if (cur) {
      App.S.queue = App.S.baseQueue.slice();
      App.S.qIndex = Math.max(0, App.S.queue.indexOf(cur));
    }
    App.updatePlayerUI();
    App.renderQueue();
    App.saveSession();
  }

  function cycleRepeat() {
    App.S.repeat = App.S.repeat === 'off' ? 'all' : App.S.repeat === 'all' ? 'one' : 'off';
    App.updatePlayerUI();
    App.saveSession();
    App.toast(App.S.repeat === 'off' ? 'Повтор выключен' : App.S.repeat === 'all' ? 'Повтор очереди' : 'Повтор одного трека');
  }

  function queueNext(t) {
    if (!App.S.queue.length || App.S.qIndex < 0) {
      App.S.queue = [t]; App.S.baseQueue = [t]; App.S.qIndex = 0;
      loadCurrent({ autoplay: false });
    } else {
      const existing = App.S.queue.indexOf(t);
      if (existing !== -1 && existing !== App.S.qIndex) {
        App.S.queue.splice(existing, 1);
        if (existing < App.S.qIndex) App.S.qIndex--;
      }
      if (App.S.queue[App.S.qIndex] !== t) App.S.queue.splice(App.S.qIndex + 1, 0, t);
    }
    App.renderQueue();
    App.toast('Будет играть следующим');
    App.saveSession();
  }

  function resetAb(announce) {
    audio.clearAB();
    App.S.abA = null; App.S.abB = null; App.S.abStage = 0;
    const st = document.getElementById('ab-status');
    if (st) st.classList.add('hidden');
    const zone = document.getElementById('ab-zone');
    if (zone) zone.classList.add('hidden');
    const btn = document.getElementById('btn-ab');
    if (btn) { btn.classList.remove('accent-chip'); btn.textContent = 'A–B'; }
    if (announce) App.toast('A–B повтор сброшен');
  }

  function handleAb() {
    audio.unlock();
    const t = App.currentTrack();
    if (!t || t.kind === 'radio' || audio.isLive) { App.toast('A–B работает для треков и записей с длительностью'); return; }
    const dur = audio.duration();
    const cur = audio.currentTime();
    if (!dur) { App.toast('Дождитесь загрузки трека'); return; }
    const st = document.getElementById('ab-status');
    if (App.S.abStage === 0) {
      App.S.abA = cur; App.S.abB = null; App.S.abStage = 1;
      document.getElementById('btn-ab').classList.add('accent-chip');
      if (st) { st.classList.remove('hidden'); st.textContent = 'Точка A: ' + T.meta.formatTime(cur) + '. Тапните A–B у конца фрагмента, чтобы задать точку B.'; }
      App.toast('Точка A поставлена: ' + T.meta.formatTime(cur));
    } else if (App.S.abStage === 1) {
      if (cur <= App.S.abA + 0.3) { App.toast('Точка B должна быть позже точки A (перемотайте немного вперёд)'); return; }
      App.S.abB = cur; App.S.abStage = 2;
      audio.setAB(App.S.abA, App.S.abB);
      if (st) st.textContent = 'Повтор участка: ' + T.meta.formatTime(App.S.abA) + ' — ' + T.meta.formatTime(App.S.abB) + '. Тапните A–B для сброса.';
      App.toast('Фрагмент повторяется');
    } else resetAb(true);
  }

  function setSleepMinutes(min, fade) {
    App.S.sleep.fade = fade !== undefined ? !!fade : App.S.sleep.fade;
    App.S.sleep.endTrack = false;
    App.S._fadeMultiplier = 1;
    audio.setFadeMultiplier(1);
    if (min > 0) {
      App.S.sleep.endAt = Date.now() + min * 60000;
      App.toast('Таймер сна: ' + min + ' мин');
    } else {
      App.S.sleep.endAt = 0;
      App.toast('Таймер сна выключен');
    }
    App.refreshSleepUI();
  }

  function refreshSleepUI() {
    const sl = App.S.sleep;
    const btn = document.getElementById('btn-sleep');
    let label = 'Таймер';
    if (sl.endTrack) label = 'До конца';
    else if (sl.endAt > Date.now()) {
      const sec = Math.max(0, Math.ceil((sl.endAt - Date.now()) / 1000));
      label = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    }
    if (btn) { btn.textContent = label; btn.classList.toggle('accent-chip', !!(sl.endAt || sl.endTrack)); }
    const st = document.getElementById('sleep-status-label');
    if (st) {
      if (sl.endAt > Date.now()) st.textContent = 'Через ' + label;
      else if (sl.endTrack) st.textContent = 'В конце текущего трека';
      else st.textContent = 'Не активен';
    }
  }

  function sleepTick() {
    const sl = App.S.sleep;
    if (!sl.endAt) return;
    const rem = (sl.endAt - Date.now()) / 1000;
    if (rem <= 0) {
      audio.pause();
      sl.endAt = 0;
      App.S._fadeMultiplier = 1;
      audio.setFadeMultiplier(1);
      refreshSleepUI();
      App.toast('Таймер сна: воспроизведение остановлено');
      return;
    }
    if (sl.fade && rem <= 60) {
      const mult = Math.max(0.05, rem / 60);
      App.S._fadeMultiplier = mult;
      audio.setFadeMultiplier(mult);
    } else {
      App.S._fadeMultiplier = 1;
      audio.setFadeMultiplier(1);
    }
    refreshSleepUI();
  }

  function openSleepModal() {
    const presets = [15, 30, 45, 60, 90];
    App.openModal('Таймер сна', '<div class="chips" style="flex-wrap:wrap;gap:8px;margin-bottom:12px">' +
      presets.map((m) => '<button class="chip" data-sleep-min="' + m + '">' + m + ' мин</button>').join('') + '</div>' +
      '<div class="card" style="margin-bottom:10px"><div class="setting-row" style="border:0;padding:4px 0"><div><div class="card-title" style="font-size:14px">Плавное затухание</div><div class="card-sub">За последнюю минуту громкость плавно снижается</div></div>' +
      '<label class="switch"><input type="checkbox" id="sleep-fade-sw"' + (App.S.sleep.fade ? ' checked' : '') + '><span class="sw-track"></span></label></div></div>' +
      '<div class="slider-val" style="text-align:center;margin:8px 0 12px" id="sleep-status-label">Не активен</div>' +
      '<div style="display:grid;gap:8px"><button class="btn secondary" id="sleep-end-track">Остановить после текущего трека</button><button class="btn secondary" id="sleep-off">Выключить таймер</button></div>',
      (body) => {
        body.querySelectorAll('[data-sleep-min]').forEach((b) => b.addEventListener('click', () => {
          setSleepMinutes(Number(b.getAttribute('data-sleep-min')), document.getElementById('sleep-fade-sw').checked);
          App.closeModal();
        }));
        document.getElementById('sleep-end-track').addEventListener('click', () => {
          App.S.sleep.endAt = 0; App.S.sleep.endTrack = true; App.closeModal(); refreshSleepUI(); App.toast('Остановлю в конце этого трека');
        });
        document.getElementById('sleep-off').addEventListener('click', () => {
          App.S.sleep.endTrack = false; setSleepMinutes(0); App.closeModal();
        });
        refreshSleepUI();
      });
  }

  function openRateModal() {
    const cur = currentRate();
    App.openModal('Скорость трека', '<div style="text-align:center;font-size:44px;font-weight:800;color:var(--accent);letter-spacing:-1px;margin:2px 0 12px" id="modal-rate-val">' + ui.rateLabel(cur) + '</div>' +
      '<input type="range" class="range" id="modal-rate-range" min="0.25" max="3" step="0.01" value="' + cur + '">' +
      '<div class="chips" style="flex-wrap:wrap;margin:14px 0">' + [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5].map((r) => '<button class="chip ' + (Math.abs(r - cur) < 0.005 ? 'active' : '') + '" data-mr="' + r + '">' + ui.rateLabel(r) + '</button>').join('') + '</div>' +
      '<div id="modal-pitch-wrap">' + ui.switchHtml('modal-pitch-sw', currentPitch(), 'Сохранять высоту тона', 'Выключено — эффект Nightcore / замедления пластинки') + '</div>',
      (body) => {
        const rEl = document.getElementById('modal-rate-range');
        fillRange(rEl, cur);
        rEl.addEventListener('input', () => { fillRange(rEl, Number(rEl.value)); document.getElementById('modal-rate-val').textContent = ui.rateLabel(Number(rEl.value)); setRate(Number(rEl.value)); });
        body.querySelectorAll('[data-mr]').forEach((b) => b.addEventListener('click', () => {
          const r = Number(b.getAttribute('data-mr')); setRate(r); rEl.value = r; fillRange(rEl, r);
          document.getElementById('modal-rate-val').textContent = ui.rateLabel(r);
          body.querySelectorAll('[data-mr]').forEach((x) => x.classList.toggle('active', Math.abs(Number(x.getAttribute('data-mr')) - r) < 0.005));
        }));
        document.getElementById('modal-pitch-sw').addEventListener('change', (e) => setPitch(e.target.checked));
      });
  }

  function applyMood(id) {
    const p = ui.MOOD_PRESETS.find((m) => m.id === id);
    if (!p) return;
    audio.unlock();
    App.S.fx.preamp = p.preamp || 0;
    App.S.fx.eq = p.eq.slice();
    App.S.fx.eqEnabled = p.eq.some((v) => v !== 0);
    App.S.fx.reverb = p.reverb || 0;
    App.S.fx.reverbType = p.reverbType || 'room';
    App.S.fx.bassBoost = p.bassBoost || 0;
    App.S.fx.bypass = false;
    syncFxToAudio();
    setRate(p.rate, { preservePitch: p.pitch, saveToTrack: true });
    App.saveFx();
    App.renderStudio(); App.renderSoundPane();
    App.toast('Пресет «' + p.name + '»');
  }

  function applyEqPreset(id) {
    const p = ui.EQ_PRESETS.find((x) => x.id === id);
    if (!p) return;
    audio.unlock();
    App.S.fx.eq = p.eq.slice();
    App.S.fx.eqEnabled = id !== 'flat' || p.eq.some((v) => v !== 0);
    if (id === 'flat') App.S.fx.eqEnabled = true;
    App.S.fx.bypass = false;
    syncFxToAudio();
    App.saveFx();
    App.renderStudio(); App.renderSoundPane();
  }

  App.setRate = setRate;
  App.setPitch = setPitch;
  App.applyMood = applyMood;
  App.applyEqPreset = applyEqPreset;
  App.pauseCurrent = () => audio.pause();
  App.openRateModal = openRateModal;
  App.openSleepModal = openSleepModal;
  App.handleAb = handleAb;

  App.playerApi = {
    playTracks, nextTrack, prevTrack, togglePlay, toggleShuffle, cycleRepeat, queueNext,
    resetAb, loadCurrent, setSleepMinutes
  };
  audio.actions.next = () => nextTrack(false);
  audio.actions.prev = prevTrack;

  App.refreshRateUI = function () {
    const r = currentRate();
    const label = ui.rateLabel(r);
    document.querySelectorAll('[data-rate-label]').forEach((el) => { el.textContent = label; });
    const q = document.getElementById('btn-rate-quick');
    if (q) q.textContent = r.toFixed(2) + '×';
    const m = document.getElementById('mini-rate');
    if (m) {
      const show = App.S.style.showRateBadge && Math.abs(r - 1) > 0.005;
      m.classList.toggle('hidden', !show);
      m.textContent = label;
    }
    document.querySelectorAll('[data-rate-slider]').forEach((el) => fillRange(el, r));
    document.querySelectorAll('[data-chg="pitch"]').forEach((el) => { if (document.activeElement !== el) el.checked = audio.preservePitch; });
    document.querySelectorAll('[data-rate-chip]').forEach((el) => {
      const v = Number(el.getAttribute('data-rate-chip'));
      el.classList.toggle('active', Math.abs(v - r) < 0.006);
    });
  };

  App.updatePlayerUI = function () {
    const t = App.currentTrack();
    const mini = document.getElementById('mini-player');
    const has = !!(t && App.S.hasLoadedTrack);
    mini.classList.toggle('hidden', !has);
    document.getElementById('app-shell').classList.toggle('has-mini', has);
    if (t) {
      document.getElementById('mini-title').textContent = t.name;
      document.getElementById('mini-artist').textContent = t.artist || '';
      App.setCoverBox(document.getElementById('mini-cover-box'), t);
      document.getElementById('full-title').textContent = t.name;
      document.getElementById('full-artist').textContent = (t.artist || '') + (t.album ? ' • ' + t.album : '');
      App.setCoverBox(document.getElementById('full-cover-box'), t);
      const like = document.getElementById('full-like');
      like.classList.toggle('liked', App.isLiked(t));
      like.innerHTML = icon(App.isLiked(t) ? 'heartFill' : 'heart', 22);
      document.getElementById('mini-play').innerHTML = icon(audio.isPlaying() ? 'pause' : 'play', 20);
      document.getElementById('btn-play').innerHTML = icon(audio.isPlaying() ? 'pause' : 'play', 32);
      const live = t.kind === 'radio' || audio.isLive;
      document.getElementById('live-badge').classList.toggle('hidden', !live);
      document.getElementById('time-rem').style.visibility = live ? 'hidden' : 'visible';
      document.getElementById('seek-bar').disabled = !!live && t.kind === 'radio';
    }
    document.getElementById('mini-prev') && (document.getElementById('mini-prev').innerHTML = icon('prev', 18));
    document.getElementById('mini-next') && (document.getElementById('mini-next').innerHTML = icon('next', 18));
    document.getElementById('btn-prev').innerHTML = icon('prev', 26);
    document.getElementById('btn-next').innerHTML = icon('next', 26);
    document.getElementById('btn-shuffle').classList.toggle('active', App.S.shuffle);
    document.getElementById('btn-repeat').classList.toggle('active', App.S.repeat !== 'off');
    document.getElementById('btn-repeat').innerHTML = App.S.repeat === 'one'
      ? '<span style="position:relative;display:inline-flex">' + icon('repeat', 24) + '<span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900">1</span></span>'
      : icon('repeat', 24);
    const st = App.S.style;
    document.getElementById('btn-seek-back').textContent = '−' + st.seekStep + 'с';
    document.getElementById('btn-seek-fwd').textContent = '+' + st.seekStep + 'с';
    const line = document.getElementById('fx-status-line');
    if (line) {
      if (audio.useWebAudio) line.textContent = (App.S.fx.bypass ? 'Обход включён · ' : 'FX активны · ') + ui.eqActivePresetName(App.S.fx.eq, App.S.fx.eqEnabled) + ' · реверб ' + Math.round(App.S.fx.reverb || 0) + '%';
      else if (t && t.kind === 'file') line.textContent = 'Прямой вывод · скорость и тон активны';
      else line.textContent = 'Веб-поток · работают скорость и сохранение тона (EQ для потока — во вкладке Студия)';
    }
    App.refreshRateUI();
    refreshSleepUI();
  };

  App.openSheet = function (pane) {
    if (!App.S.hasLoadedTrack || !App.currentTrack()) { App.toast('Сначала включите трек'); return; }
    App.S.sheetOpen = true;
    const sh = document.getElementById('player-sheet');
    sh.classList.add('open');
    sh.setAttribute('aria-hidden', 'false');
    App.switchSheetPane(pane || App.S.sheetPane || 'main');
    App.updatePlayerUI();
  };

  App.closeSheet = function () {
    App.S.sheetOpen = false;
    const sh = document.getElementById('player-sheet');
    sh.classList.remove('open');
    sh.setAttribute('aria-hidden', 'true');
  };

  App.switchSheetPane = function (pane) {
    App.S.sheetPane = pane;
    document.querySelectorAll('#sheet-seg .seg-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-pane') === pane));
    document.querySelectorAll('#player-sheet .sheet-pane').forEach((p) => p.classList.toggle('active', p.id === 'pane-' + pane));
    if (pane === 'sound') App.renderSoundPane();
    if (pane === 'queue') App.renderQueue();
    if (pane === 'main') App.updatePlayerUI();
  };

  function miniEqGridHtml() {
    return '<div class="eq-board" style="padding:10px 4px 4px">' + ui.EQ_FREQ_LABELS.map((f, i) => {
      const v = App.S.fx.eq[i] || 0;
      return '<div class="eq-col"><div class="eq-col-val" data-eq-val="' + i + '">' + (v > 0 ? '+' : '') + v + '</div>' +
        '<div class="eq-slider-box"><input type="range" class="eq-range" min="-12" max="12" step="1" value="' + v + '" data-inp="eq-band" data-band="' + i + '" aria-label="Полоса ' + f + ' Гц"></div>' +
        '<div class="eq-col-freq">' + f + '</div></div>';
    }).join('') + '</div>';
  }

  function rateCompactHtml(prefix) {
    const r = currentRate();
    return '<div class="slider-row">' +
      '<div class="slider-head"><span>Скорость</span><span class="slider-val" data-rate-label>' + ui.rateLabel(r) + '</span></div>' +
      '<input type="range" class="range" min="0.25" max="3" step="0.01" value="' + r + '" data-rate-slider="1" data-inp="rate-slider">' +
      '</div><div class="chips" style="flex-wrap:wrap;gap:6px;margin:8px 0">' +
      [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((v) => '<button class="chip ' + (Math.abs(v - r) < 0.006 ? 'active' : '') + '" data-act="rate-set" data-val="' + v + '" data-rate-chip="' + v + '">' + ui.rateLabel(v) + '</button>').join('') + '</div>' +
      ui.switchHtml(prefix + '-pitch', currentPitch(), 'Сохранять тон', 'Off = классический эффект кассеты') .replace('<input ', '<input data-chg="pitch" ');
  }

  App.renderSoundPane = function () {
    const el = document.getElementById('sheet-sound-content');
    if (!el) return;
    el.innerHTML = '<div class="card"><div class="card-title">Скорость и тон</div><div class="card-sub" style="margin-bottom:8px">' + ui.rateLabel(currentRate()) + '</div>' + rateCompactHtml('sh') + '</div>' +
      '<div class="card" style="margin-top:10px"><div class="card-title" style="margin-bottom:10px">Пресеты настроения</div><div class="chips" style="flex-wrap:wrap;gap:7px">' +
      ui.MOOD_PRESETS.map((p) => '<button class="chip" data-act="mood" data-id="' + p.id + '">' + esc(p.name) + '</button>').join('') + '</div></div>' +
      '<div class="card" style="margin-top:10px"><div class="card-title" style="display:flex;justify-content:space-between;align-items:center"><span>Эквалайзер</span><span class="slider-val" style="color:var(--accent)" data-eq-preset-name>' + esc(ui.eqActivePresetName(App.S.fx.eq, App.S.fx.eqEnabled)) + '</span></div>' +
      miniEqGridHtml() +
      '<div class="chips-scroll" style="margin-top:10px">' + ui.EQ_PRESETS.map((p) => '<button class="chip" data-act="eq-preset" data-id="' + p.id + '">' + esc(p.name) + '</button>').join('') + '</div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">' +
      '<button class="btn secondary" data-act="toggle-reverb">' + icon('sparkles', 18) + ' Реверб ' + Math.round(App.S.fx.reverb || 0) + '%</button>' +
      '<button class="btn" data-act="go-studio">Вся студия</button></div>';
  };

  App.renderQueue = function () {
    const el = document.getElementById('queue-content');
    if (!el) return;
    const q = App.S.queue;
    el.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><div class="card-sub">В очереди: ' + q.length + '</div><div style="display:flex;gap:8px">' +
      (q.length ? '<button class="chip" data-act="toggle-shuffle">' + (App.S.shuffle ? 'Микс вкл' : 'Перемешать') + '</button><button class="chip" data-act="clear-future">Очистить будущие</button>' : '') + '</div></div>' +
      (q.length ? '<div class="track-list">' + q.map((t, i) => {
        const active = i === App.S.qIndex;
        return '<div class="track-row ' + (active ? 'playing' : '') + '" data-qindex="' + i + '">' +
          '<div style="width:34px;text-align:center;color:' + (active ? 'var(--accent)' : 'var(--text-faint)') + ';font-size:12px;font-weight:700">' + (active && audio.isPlaying() ? '♪' : (i + 1)) + '</div>' +
          '<div class="cover-box" style="width:42px;height:42px;border-radius:9px;position:relative;overflow:hidden">' + App.coverInner(t) + '</div>' +
          '<div class="tr-main" style="flex:1;min-width:0"><div class="tr-title" style="font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(t.name) + '</div><div class="tr-artist" style="font-size:12px;color:var(--text-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(t.artist || '') + '</div></div>' +
          (i !== App.S.qIndex ? '<button class="icon-btn" data-act="queue-remove" data-qi="' + i + '" aria-label="Убрать">' + icon('close', 16) + '</button>' : '') + '</div>';
      }).join('') + '</div>' : '<div class="empty-state"><div class="empty-ic">' + icon('music', 30) + '</div><h3>Очередь пуста</h3><p>Выберите трек из библиотеки или радиостанцию.</p></div>');
  };

  App.refreshLibraryListOnly = function () { if (typeof App.renderLibraryListOnly === 'function') App.renderLibraryListOnly(); };

  function onTime(cur, dur) {
    const t = App.currentTrack();
    const live = t && (t.kind === 'radio' || audio.isLive);
    const pct = dur && isFinite(dur) ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    document.getElementById('mini-progress-bar').style.width = pct.toFixed(2) + '%';
    const sb = document.getElementById('seek-bar');
    fillRange(sb, dur ? (cur / dur) * 1000 : 0);
    document.getElementById('time-cur').textContent = live && !isFinite(dur) ? 'Эфир' : T.meta.formatTime(cur);
    if (!live || isFinite(dur)) document.getElementById('time-rem').textContent = dur ? '−' + T.meta.formatTime(Math.max(0, dur - cur)) : '0:00';
    const zone = document.getElementById('ab-zone');
    if (App.S.abStage === 2 && App.S.abA !== null && App.S.abB !== null && dur) {
      zone.classList.remove('hidden');
      zone.style.left = ((App.S.abA / dur) * 100).toFixed(2) + '%';
      zone.style.width = (((App.S.abB - App.S.abA) / dur) * 100).toFixed(2) + '%';
    } else zone.classList.add('hidden');
    if (App.S.sleep.endAt) refreshSleepUI();
  }

  audio.handlers = {
    onPlayState(playing) {
      App.updatePlayerUI();
      App.renderLibraryListOnly();
      App.renderQueue();
      if (playing && App.currentTrack() && trackCounted !== App.S.playerTrackId) {
        trackCounted = App.S.playerTrackId;
        const t = App.currentTrack();
        if (t.kind !== 'radio') {
          t.playCount = (t.playCount || 0) + 1;
          t.lastPlayed = Date.now();
          T.db.putTrack(t);
        }
      }
      App.saveSession();
    },
    onTime: onTime,
    onEnded() {
      if (App.S.sleep.endTrack) {
        App.S.sleep.endTrack = false; App.S.sleep.endAt = 0;
        audio.pause(); refreshSleepUI();
        App.toast('Таймер: остановлено в конце трека');
        return;
      }
      nextTrack(true);
    },
    onLoadedMeta(dur) {
      const t = App.currentTrack();
      if (t && dur && isFinite(dur)) t.duration = dur;
      App.updatePlayerUI();
      onTime(audio.currentTime(), dur);
    },
    onError(err) {
      if (!App.S.hasLoadedTrack) return;
      console.warn('audio error', err);
      App.S.isBuffering = false;
      const t = App.currentTrack();
      if (t && t.kind === 'file' && !audio.useWebAudio) {
        loadCurrent({ autoplay: audio.isPlaying(), startTime: audio.currentTime() });
        return;
      }
      App.updatePlayerUI();
      App.toast(t && t.kind === 'radio' ? 'Станция временно недоступна — попробуйте другую' : 'Не удалось воспроизвести источник (проверьте ссылку/доступ)');
    },
    onBuffering(b) { App.S.isBuffering = !!b; },
    onRateChange() { App.refreshRateUI(); },
    onAutoplayBlocked() { App.toast('Нажмите Play для запуска звука'); App.updatePlayerUI(); }
  };

  function drawViz() {
    requestAnimationFrame(drawViz);
    if (!App.S.sheetOpen || App.S.sheetPane !== 'main') return;
    const mode = App.S.style.vizMode;
    if (mode === 'off') return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ring = document.getElementById('ring-viz');
    const bar = document.getElementById('bar-viz');
    const isRing = mode === 'ring';
    ring.style.display = isRing ? 'block' : 'none';
    bar.style.display = isRing ? 'none' : 'block';
    const stage = document.getElementById('art-stage');
    if (stage) stage.classList.toggle('ring-mode', isRing);
    const c = isRing ? ring : bar;
    if (!c || !c.clientWidth || !c.clientHeight) return;
    const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    const arr = new Uint8Array(256);
    const real = audio.getFreqData(arr);
    const playing = audio.isPlaying();
    const st = App.S.style;
    const colorAt = (i, total) => {
      if (st.vizColor === 'rainbow') return 'hsl(' + ((i / total) * 280 + Date.now() * 0.03) % 360 + ',88%,62%)';
      if (st.vizColor === 'white') return 'rgba(255,255,255,0.88)';
      return st.accent;
    };
    const N = isRing ? 56 : 36;
    for (let i = 0; i < N; i++) {
      const v = real ? arr[Math.min(255, Math.floor(i * 2.2))] / 255 : (playing ? (0.2 + 0.25 * Math.abs(Math.sin(Date.now() * 0.004 + i * 0.7)) + 0.15 * Math.abs(Math.sin(Date.now() * 0.011 - i))) : 0.04 + 0.02 * Math.sin(i));
      ctx.fillStyle = colorAt(i, N);
      ctx.strokeStyle = colorAt(i, N);
      if (isRing) {
        const a = (i / N) * Math.PI * 2;
        const r0 = Math.min(w, h) * 0.405;
        const r1 = r0 + v * Math.min(w, h) * 0.08 + 2 * dpr;
        ctx.lineWidth = Math.max(2, w / 180);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0);
        ctx.lineTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1);
        ctx.stroke();
      } else if (mode === 'wave') {
        ctx.lineWidth = 2.4 * dpr;
        const x = (i / (N - 1)) * w;
        const y = h * 0.55 + (v - 0.35) * h * 0.75 * Math.sin((i / N) * Math.PI);
        if (i === 0) { ctx.beginPath(); ctx.moveTo(x, y); } else ctx.lineTo(x, y);
      } else if (mode === 'dots') {
        const x = ((i % 12) + 0.5) * (w / 12);
        const row = Math.floor(i / 12);
        const y = h * (0.3 + row * 0.2);
        const r = (2.5 + v * 11) * dpr;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      } else {
        const bw = w / (N * 1.65);
        const x = i * (w / N) + bw * 0.4;
        const bh = Math.max(3 * dpr, v * h * 0.95);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, h - bh, bw, bh, bw / 2); else ctx.rect(x, h - bh, bw, bh);
        ctx.fill();
      }
    }
    if (mode === 'wave') ctx.stroke();
  }

  function tickSecond() {
    refreshSleepUI();
    sleepTick();
  }
  App._sleepInterval = setInterval(tickSecond, 1000);

  window.addEventListener('pagehide', () => { if (App.S.hasLoadedTrack) App.saveSession(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && App.S.hasLoadedTrack) App.saveSession(); });
  setInterval(() => { if (audio.isPlaying() && App.S.hasLoadedTrack) App.saveSession(); }, 10000);

  App.startViz = () => { requestAnimationFrame(drawViz); };
})();
