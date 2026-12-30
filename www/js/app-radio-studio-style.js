(function () {
  'use strict';
  const App = window.App;
  const T = App.T;
  const ui = App.ui;
  const esc = App.esc;
  const icon = App.icon;
  let radioReqToken = 0;

  function fill(v, min, max) {
    return Math.max(0, Math.min(100, ((Number(v) - min) / ((max - min) || 1)) * 100)).toFixed(2) + '%';
  }

  function radioBaseBuiltin() {
    const f = App.S.radioFilter;
    if (f === 'ru') return T.radio.builtinRu();
    if (f === 'world') return T.radio.builtinWorld();
    if (f === 'all') return T.radio.builtinAll();
    if (f === 'fav') return Array.from(App.S.favRadioTracks.values());
    if (f.indexOf('g:') === 0) {
      const idx = Number(f.slice(2));
      const g = T.radio.GENRES[idx];
      const tag = (g && (g.params.tag_exact || g.params.tag || '')).toLowerCase();
      const cc = g && g.params.countrycode;
      return T.radio.builtinAll().filter((t) => (cc && t.country && t.country.toUpperCase().indexOf('RU') !== -1) || (tag && (t.tags || '').toLowerCase().indexOf(tag) !== -1)).slice(0, 30);
    }
    return T.radio.builtinRu();
  }

  App.radioDisplayList = function () {
    const s = App.S;
    const key = s.radioQuery.trim() ? 'q:' + s.radioQuery.trim().toLowerCase() : s.radioFilter;
    if ((s.radioQuery.trim() || s.radioFilter.indexOf('g:') === 0 || s.radioOnlineKey === key) && s.radioOnlineKey === key) return s.radioResults;
    return radioBaseBuiltin();
  };

  App.loadRadioOnline = async function () {
    const s = App.S;
    const q = s.radioQuery.trim();
    const f = s.radioFilter;
    if (f === 'fav' && !q) { s.radioLoading = false; App.renderRadioListOnly(); return; }
    const key = q ? 'q:' + q.toLowerCase() : f;
    const token = ++radioReqToken;
    s.radioLoading = true;
    App.renderRadioStatusOnly();
    try {
      let opts = { limit: 40 };
      if (q) opts.name = q;
      else if (f.indexOf('g:') === 0) opts = Object.assign(opts, T.radio.GENRES[Number(f.slice(2))].params);
      else if (f === 'ru') opts.countrycode = 'RU';
      else if (f === 'all') opts = { limit: 40, order: 'votes' };
      else if (f === 'world') opts = { limit: 40, countrycode: 'US', order: 'votes' };
      const list = await T.radio.search(opts);
      if (token !== radioReqToken) return;
      s.radioResults = list;
      s.radioOnlineKey = key;
      s.radioLoading = false;
      App.renderRadioListOnly();
    } catch (e) {
      if (token !== radioReqToken) return;
      s.radioLoading = false;
      s.radioOnlineKey = '';
      App.renderRadioListOnly();
    }
  };

  App.renderRadioStatusOnly = function () {
    const el = document.getElementById('radio-status');
    if (!el) return;
    const s = App.S;
    if (s.radioLoading) el.innerHTML = '<span class="spinner" style="display:inline-block;vertical-align:middle;margin-right:8px;width:14px;height:14px"></span>Ищем радиостанции…';
    else if (s.radioFilter === 'fav' && !s.radioQuery.trim()) el.textContent = 'Ваши любимые станции';
    else el.textContent = 'Потоки с открытым каталогом Radio-Browser · работает в фоне';
  };

  App.renderRadioListOnly = function () {
    const wrap = document.getElementById('radio-list-wrap');
    if (!wrap || App.S.tab !== 'radio') return;
    App.renderRadioStatusOnly();
    const list = App.radioDisplayList();
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-ic">' + icon('radio', 32) + '</div><h3>' + (App.S.radioLoading ? 'Загрузка…' : 'Станции не найдены') + '</h3><p>' + (App.S.radioFilter === 'fav' ? 'Нажимайте сердечко на радиостанциях, чтобы собрать их здесь.' : 'Попробуйте другой запрос или откройте «Россия» — базовые станции работают сразу.') + '</p></div>';
      return;
    }
    wrap.innerHTML = '<div class="track-list">' + list.map((t, idx) => {
      const cur = App.currentTrack() && App.S.playerTrackId === t.id;
      const playing = cur && T.audio.isPlaying();
      const fav = App.S.favRadioIds.has(t.id);
      return '<div class="track-row' + (cur ? ' playing' : '') + '" data-act="play-radio-idx" data-idx="' + idx + '">' +
        '<div class="cover-box" style="background:' + esc(t.coverColor || '#7C5CFF') + '">' + (t.favicon ? '<img src="' + esc(t.favicon) + '" alt="" onerror="this.remove()" style="position:absolute;inset:0">' : '') +
        '<span style="position:relative;z-index:0">' + icon('radio', 22) + '</span>' +
        (playing ? '<span style="position:absolute;right:-3px;bottom:-3px;z-index:3;width:20px;height:20px;border-radius:50%;background:var(--accent);display:flex;align-items:center;justify-content:center">' + icon('volume', 11) + '</span>' : '') + '</div>' +
        '<div class="tr-main"><div class="tr-title">' + (cur ? '<span class="eq-bars-mini' + (playing ? '' : ' paused-bars') + '"><span></span><span></span><span></span></span>' : '') + '<span style="overflow:hidden;text-overflow:ellipsis">' + esc(t.name) + '</span></div>' +
        '<div class="tr-artist">' + esc(t.artist || 'Интернет-радио') + (t.bitrate ? ' • ' + t.bitrate + 'k' : '') + '</div></div>' +
        '<button class="icon-btn like-btn' + (fav ? ' liked' : '') + '" data-act="like-radio" data-id="' + esc(t.id) + '" aria-label="В избранное">' + icon(fav ? 'heartFill' : 'heart', 19) + '</button></div>';
    }).join('') + '</div>';
  };

  App.renderRadio = function () {
    const root = document.getElementById('tab-radio');
    if (!root) return;
    const f = App.S.radioFilter;
    const chips = [['fav', '♥ Избранное'], ['ru', 'Россия'], ['world', 'Мир'], ['all', 'Все']].concat(
      T.radio.GENRES.filter((g, i) => i > 0).map((g, i) => ['g:' + (i + 1), g.label])
    );
    root.innerHTML = '<div class="card" style="margin-bottom:12px;background:linear-gradient(135deg,rgba(var(--accent-rgb),0.22),transparent);border-color:rgba(var(--accent-rgb),0.22)">' +
      '<div style="display:flex;align-items:center;gap:11px"><div style="width:44px;height:44px;border-radius:14px;background:var(--accent);color:var(--accent-text);display:flex;align-items:center;justify-content:center">' + icon('radio', 24) + '</div>' +
      '<div><div style="font-weight:800;font-size:17px">Живое радио в фоне</div><div class="card-sub">Тысячи станций со всего мира · работает с экрана блокировки</div></div></div></div>' +
      '<div class="search-wrap" style="margin-bottom:10px"><span class="search-ic">' + icon('search', 18) + '</span><input class="text-input" id="radio-search" type="search" placeholder="Название станции (например Радио Ваня, Jazz)…" value="' + esc(App.S.radioQuery) + '" autocomplete="off"></div>' +
      '<div class="chips-scroll" style="display:flex;gap:7px;overflow-x:auto;padding-bottom:10px;margin-bottom:8px">' +
      chips.map(([id, label]) => '<button class="chip' + (f === id ? ' active' : '') + '" data-radio-filter="' + id + '" style="flex-shrink:0;white-space:nowrap">' + esc(label) + '</button>').join('') + '</div>' +
      '<div class="card-sub" id="radio-status" style="padding:0 2px 8px"></div><div id="radio-list-wrap"></div>';
    root.querySelectorAll('[data-radio-filter]').forEach((b) => b.addEventListener('click', () => {
      App.S.radioFilter = b.getAttribute('data-radio-filter');
      App.S.radioQuery = '';
      App.S.radioResults = [];
      App.S.radioOnlineKey = '';
      App.renderRadio();
      if (App.S.radioFilter !== 'fav' && (App.S.radioFilter.indexOf('g:') === 0)) App.loadRadioOnline();
    }));
    const input = document.getElementById('radio-search');
    input.addEventListener('input', () => {
      App.S.radioQuery = input.value;
      clearTimeout(App._radioSearchTimer);
      App._radioSearchTimer = setTimeout(() => {
        if (App.S.radioQuery.trim()) App.loadRadioOnline();
        else {
          App.S.radioResults = []; App.S.radioOnlineKey = ''; App.renderRadioListOnly();
          if (App.S.radioFilter.indexOf('g:') === 0) App.loadRadioOnline();
        }
      }, 450);
    });
    App.renderRadioListOnly();
  };

  App.findRadioById = function (id) {
    return App.S.favRadioTracks.get(id) || App.radioDisplayList().find((t) => t.id === id) || null;
  };

  function eqBoardHtml() {
    return '<div class="eq-board">' + ui.EQ_FREQ_LABELS.map((f, i) => {
      const v = App.S.fx.eq[i] || 0;
      return '<div class="eq-col"><div class="eq-col-val" data-eq-val="' + i + '">' + (v > 0 ? '+' : '') + v + '</div>' +
        '<div class="eq-slider-box"><input type="range" class="eq-range" min="-12" max="12" step="1" value="' + v + '" data-inp="eq-band" data-band="' + i + '" aria-label="' + f + ' Гц"></div>' +
        '<div class="eq-col-freq">' + f + '</div></div>';
    }).join('') + '</div>';
  }

  function presetChipsHtml() {
    const cur = ui.eqActivePresetName(App.S.fx.eq, App.S.fx.eqEnabled);
    return '<div class="chips-scroll" style="margin-top:10px">' + ui.EQ_PRESETS.map((p) =>
      '<button class="chip' + (cur === p.name ? ' active' : '') + '" data-act="eq-preset" data-id="' + p.id + '">' + esc(p.name) + '</button>'
    ).join('') + '</div>';
  }

  App.renderStudio = function () {
    const root = document.getElementById('tab-studio');
    if (!root) return;
    const fx = App.S.fx;
    const t = App.currentTrack();
    const rate = T.audio.el ? T.audio.rate : fx.rate;
    const pitch = T.audio.el ? T.audio.preservePitch : fx.preservePitch;
    const rtv = { room: 'Комната', hall: 'Зал', cathedral: 'Собор', cosmos: 'Космос' };
    root.innerHTML =
      '<div class="card" style="margin-bottom:12px;background:linear-gradient(135deg,rgba(var(--accent-rgb),0.24),rgba(var(--accent-rgb),0.05));border-color:rgba(var(--accent-rgb),0.26)">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><div style="min-width:0"><div class="card-sub">Сейчас обрабатывается</div>' +
      '<div style="font-size:17px;font-weight:800;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(t ? t.name : 'Нет активного трека') + '</div>' +
      '<div class="card-sub" style="margin-top:4px">' + (t ? (T.audio.useWebAudio ? 'Полный движок FX · EQ, реверб и басс активны' : 'Прямой режим · работают скорость и сохранение тона') : 'Включите любой трек — настройки применятся сразу') + '</div></div>' +
      '<button class="chip' + (t && T.audio.isPlaying() ? ' active' : '') + '" data-act="toggle-play">' + icon(t && T.audio.isPlaying() ? 'pause' : 'play', 14) + ' ' + (t && T.audio.isPlaying() ? 'Пауза' : 'Плей') + '</button></div></div>' +

      '<div class="card" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><span class="card-title">Скорость</span><span data-rate-label style="font-size:30px;font-weight:850;color:var(--accent);letter-spacing:-1px">' + ui.rateLabel(rate) + '</span></div>' +
      '<div class="slider-row"><div class="slider-head"><span>Точная скорость</span><span class="slider-val">0.25–3.00×</span></div>' +
      '<input type="range" class="range" min="0.25" max="3" step="0.01" value="' + rate + '" style="--fill:' + fill(rate, 0.25, 3) + '" data-rate-slider="1" data-inp="rate-slider"></div>' +
      '<div class="chips" style="flex-wrap:wrap;gap:6px;margin:10px 0">' + [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5].map((v) => '<button class="chip' + (Math.abs(v - rate) < 0.006 ? ' active' : '') + '" data-act="rate-set" data-val="' + v + '" data-rate-chip="' + v + '">' + ui.rateLabel(v) + '</button>').join('') + '</div>' +
      '<div class="stepper-row" style="display:flex;gap:8px;margin-bottom:6px"><button class="btn secondary" style="flex:1" data-act="rate-adjust" data-val="-0.05">−0.05×</button><button class="btn secondary" style="flex:1" data-act="rate-adjust" data-val="0.05">+0.05×</button><button class="btn secondary" style="flex:1" data-act="rate-set" data-val="1">Оригинал 1×</button></div>' +
      ui.switchHtml('st-pitch', pitch, 'Сохранять высоту тона', 'Вкл — чистая скорость; выкл — эффект кассеты / винила').replace('<input ', '<input data-chg="pitch" ') +
      ui.switchHtml('st-remember', fx.rememberPerTrack, 'Своя скорость для каждого трека', 'Запоминать скорость и тон выбранного аудиофайла').replace('<input ', '<input data-chg="remember" ') + '</div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title" style="margin-bottom:4px">Пресеты настроения</div><div class="card-sub" style="margin-bottom:12px">Одно нажатие настраивает скорость, тон, EQ и пространство</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:9px">' + ui.MOOD_PRESETS.map((p) =>
        '<button class="card mood-card" data-act="mood" data-id="' + p.id + '" style="margin:0;padding:12px;text-align:left;border-radius:var(--radius-sm);cursor:pointer">' +
        '<div style="font-weight:800;font-size:14px;color:var(--accent)">' + esc(p.name) + '</div><div class="card-sub" style="margin-top:4px;line-height:1.35">' + esc(p.desc || '') + '</div>' +
        '<div style="margin-top:8px;font-size:11px;color:var(--text-faint)">' + ui.rateLabel(p.rate) + ' · ' + (p.pitch ? 'тон сохраняется' : 'без сохранения тона') + '</div></button>'
      ).join('') + '</div></div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title" style="display:flex;justify-content:space-between;align-items:center"><span>10-полосный эквалайзер</span><span class="slider-val" style="color:var(--accent)" data-eq-preset-name>' + esc(ui.eqActivePresetName(fx.eq, fx.eqEnabled)) + '</span></div>' +
      ui.switchHtml('eq-enabled-sw', fx.eqEnabled, 'Включить эквалайзер', 'Работает для аудиофайлов и CORS-разрешённых потоков').replace('<input ', '<input data-chg="eq-enabled" ') +
      eqBoardHtml() + presetChipsHtml() +
      ui.sliderHtml('fx-preamp', 'Усиление до EQ (preamp)', -12, 12, 0.5, fx.preamp || 0, (fx.preamp > 0 ? '+' : '') + (fx.preamp || 0) + ' дБ').replace('id="fx-preamp"', 'data-inp="fx-preamp" id="fx-preamp"') + '</div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title" style="margin-bottom:10px">Пространство и бас</div>' +
      ui.sliderHtml('fx-reverb', 'Реверберация', 0, 100, 1, fx.reverb || 0, Math.round(fx.reverb || 0) + '%').replace('id="fx-reverb"', 'data-inp="fx-reverb" id="fx-reverb"') +
      '<div class="chips" style="flex-wrap:wrap;gap:6px;margin:6px 0 12px">' + Object.keys(rtv).map((k) => '<button class="chip' + (fx.reverbType === k ? ' active' : '') + '" data-act="reverb-type" data-id="' + k + '">' + rtv[k] + '</button>').join('') + '</div>' +
      ui.sliderHtml('fx-bass', 'Усиление баса', 0, 15, 0.5, fx.bassBoost || 0, '+' + (fx.bassBoost || 0) + ' дБ').replace('id="fx-bass"', 'data-inp="fx-bass" id="fx-bass"') +
      ui.sliderHtml('fx-balance', 'Баланс лево / право', -1, 1, 0.05, fx.balance || 0, (fx.balance || 0) === 0 ? 'Центр' : (fx.balance < 0 ? 'Л ' + Math.round(-fx.balance * 100) + '%' : 'П ' + Math.round(fx.balance * 100) + '%')).replace('id="fx-balance"', 'data-inp="fx-balance" id="fx-balance"') +
      ui.sliderHtml('fx-volume', 'Громкость приложения', 0, 1, 0.01, fx.userVolume !== undefined ? fx.userVolume : 1, Math.round((fx.userVolume !== undefined ? fx.userVolume : 1) * 100) + '%').replace('id="fx-volume"', 'data-inp="fx-volume" id="fx-volume"') +
      ui.switchHtml('fx-bypass', fx.bypass, 'Обход всех эффектов (Bypass)', 'Сравнить чистый звук одним переключателем').replace('<input ', '<input data-chg="bypass" ') + '</div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title">Свои пресеты</div><div class="card-sub" style="margin:4px 0 10px">Сохраните любимую комбинацию скорости, тона и эквалайзера</div>' +
      '<button class="btn secondary block small" data-act="save-custom-preset">' + icon('plus', 16) + ' Сохранить текущие настройки как пресет</button>' +
      (App.S.customPresets.length ? '<div style="margin-top:10px;display:grid;gap:7px">' + App.S.customPresets.map((p) => '<div class="link-card" style="margin:0"><div class="link-card-main" data-act="apply-custom-preset" data-id="' + p.id + '" style="cursor:pointer"><div class="link-card-title">' + esc(p.name) + '</div><div class="link-card-sub">' + ui.rateLabel(p.data.rate || 1) + ' · ' + esc(ui.eqActivePresetName(p.data.eq, p.data.eqEnabled)) + '</div></div><button class="icon-btn" data-act="delete-custom-preset" data-id="' + p.id + '">' + icon('trash', 17) + '</button></div>').join('') + '</div>' : '') + '</div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title">FX для прямых ссылок и радио</div><div class="card-sub" style="margin:4px 0 10px">Скорость и сохранение тона работают всегда. Чтобы добавить EQ/реверб к веб-потоку, включите переключатель — «Темп» проверит CORS-доступ сервера. Если сервер не разрешает, звук останется в стабильном прямом режиме.</div>' +
      ui.switchHtml('stream-fx-sw', !!fx.streamFx, 'Эквалайзер для веб-потоков', 'Для потоков без CORS автоматически останется прямой режим').replace('<input ', '<input data-chg="stream-fx" ') + '</div>' +

      '<button class="btn secondary block" data-act="import-files" style="margin-bottom:14px">' + icon('folder', 18) + ' Загрузить треки из «Файлов»</button>';

    root.querySelectorAll('input[type="range"]').forEach((el) => {
      el.style.setProperty('--fill', fill(Number(el.value), Number(el.min) || 0, Number(el.max) || 100));
    });
  };

  App.updateFxLiveLabels = function (band) {
    document.querySelectorAll('[data-eq-preset-name]').forEach((el) => { el.textContent = ui.eqActivePresetName(App.S.fx.eq, App.S.fx.eqEnabled); });
    if (band !== undefined) {
      const v = App.S.fx.eq[band] || 0;
      document.querySelectorAll('[data-eq-val="' + band + '"]').forEach((el) => { el.textContent = (v > 0 ? '+' : '') + v; });
    }
  };

  App.saveCustomPreset = function () {
    App.promptModal('Свой пресет', 'Название пресета', '', 'Сохранить', (name) => {
      if (!name) { App.toast('Введите название пресета'); return; }
      const fx = App.S.fx;
      App.S.customPresets.unshift({
        id: ui.uid('cp'), name: name,
        data: {
          rate: T.audio.el ? T.audio.rate : fx.rate, preservePitch: T.audio.preservePitch, preamp: fx.preamp, eqEnabled: fx.eqEnabled,
          eq: fx.eq.slice(), bassBoost: fx.bassBoost, reverb: fx.reverb, reverbType: fx.reverbType, balance: fx.balance
        }
      });
      T.db.kvSet('customPresets', App.S.customPresets);
      App.renderStudio();
      App.toast('Пресет «' + name + '» сохранён');
    });
  };

  App.applyCustomPreset = function (id) {
    const p = App.S.customPresets.find((x) => x.id === id);
    if (!p) return;
    const d = p.data || {};
    Object.assign(App.S.fx, {
      preamp: d.preamp || 0, eqEnabled: !!d.eqEnabled, eq: (d.eq || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).slice(),
      bassBoost: d.bassBoost || 0, reverb: d.reverb || 0, reverbType: d.reverbType || 'room', balance: d.balance || 0, bypass: false
    });
    App.playerFx();
    App.setRate(d.rate || 1, { preservePitch: d.preservePitch !== false, saveToTrack: true });
    App.saveFx(); App.renderStudio(); App.renderSoundPane();
    App.toast('Пресет «' + p.name + '» применён');
  };

  function optionChips(current, items, attr) {
    return '<div class="chips" style="flex-wrap:wrap;gap:7px">' + items.map(([val, label]) =>
      '<button class="chip' + (String(current) === String(val) ? ' active' : '') + '" data-style-field="' + attr + '" data-style-val="' + esc(val) + '">' + esc(label) + '</button>'
    ).join('') + '</div>';
  }

  App.renderStyle = function () {
    const root = document.getElementById('tab-style');
    if (!root) return;
    const st = App.S.style;
    const mode = App.isNative() ? 'Нативное приложение iOS (.ipa)' : 'Веб-приложение (PWA)';
    root.innerHTML =
      '<div class="card" style="margin-bottom:12px"><div class="card-title" style="margin-bottom:10px">Темы оформления</div><div class="theme-grid">' +
      ui.THEMES.map((th) => {
        const a = th.id === st.theme ? st.accent : (th.id === 'sunset' ? '#FF6B2C' : th.id === 'ocean' ? '#06B6D4' : th.id === 'forest' ? '#10B981' : '#7C5CFF');
        return '<button class="theme-card' + (st.theme === th.id ? ' active' : '') + '" data-style-field="theme" data-style-val="' + th.id + '" style="padding:8px;background:' + th.bg + ';border:2px solid ' + (st.theme === th.id ? st.accent : 'transparent') + ';border-radius:16px;cursor:pointer">' +
          '<div class="theme-preview" style="height:64px;border-radius:11px;background:' + th.bg + ';padding:9px;display:flex;flex-direction:column;gap:6px;border:1px solid ' + th.sub + '">' +
          '<div style="height:15px;width:65%;border-radius:5px;background:' + th.card + ';border:1px solid ' + th.sub + '"></div>' +
          '<div style="display:flex;gap:6px;flex:1"><div style="width:26px;height:26px;border-radius:7px;background:' + a + '"></div><div style="flex:1;height:20px;border-radius:6px;background:' + th.card + '"></div></div>' +
          '</div><div class="theme-name" style="color:' + th.text + ';font-size:12px;font-weight:700;text-align:center;margin-top:7px">' + esc(th.name) + '</div></button>';
      }).join('') + '</div></div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title" style="margin-bottom:10px">Цвет акцента</div><div class="accent-chips" style="display:flex;flex-wrap:wrap;gap:11px;align-items:center">' +
      ui.ACCENTS.map((c) => '<button class="accent-chip-btn" data-style-field="accent" data-style-val="' + c + '" aria-label="Цвет ' + c + '" style="width:34px;height:34px;border-radius:50%;background:' + c + ';border:3px solid ' + (st.accent.toLowerCase() === c.toLowerCase() ? '#fff' : 'transparent') + ';box-shadow:0 0 0 ' + (st.accent.toLowerCase() === c.toLowerCase() ? '2px ' + c : '0 transparent') + '"></button>').join('') +
      '<label class="accent-chip-btn" style="width:34px;height:34px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:conic-gradient(#ff3b7f,#f5b800,#34d399,#3b82f6,#a855f7,#ff3b7f);position:relative;cursor:pointer">' +
      '<input type="color" value="' + st.accent + '" data-chg="custom-accent" style="position:absolute;opacity:0;width:100%;height:100%;cursor:pointer"></label></div></div>' +

      '<div class="card" style="margin-bottom:12px;display:grid;gap:14px">' +
      '<div><div class="card-title" style="margin-bottom:8px">Поверхности и стекло</div>' + optionChips(st.surface, [['glass', 'Стекло'], ['minimal', 'Минимализм'], ['neon', 'Неон'], ['clay', 'Мягкий объём']], 'surface') + '</div>' +
      '<div><div class="card-title" style="margin-bottom:8px">Скругление углов</div>' + optionChips(st.radius, [['sharp', 'Строгие'], ['round', 'Округлые'], ['soft', 'Мягкие']], 'radius') + '</div>' +
      '<div><div class="card-title" style="margin-bottom:8px">Масштаб интерфейса</div>' + optionChips(st.uiscale, [['compact', 'Компактно'], ['normal', 'Обычный'], ['large', 'Крупно']], 'uiscale') + '</div></div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title" style="margin-bottom:12px">Полноэкранный плеер и визуализатор</div><div style="display:grid;gap:14px">' +
      '<div><div class="card-sub" style="margin-bottom:6px">Размер обложки</div>' + optionChips(st.artSize, [['0.8', 'Маленькая'], ['1', 'Средняя'], ['1.14', 'Крупная']], 'artSize') + '</div>' +
      '<div><div class="card-sub" style="margin-bottom:6px">Фон плеера</div>' + optionChips(st.playerBg, [['cover', 'По обложке'], ['accent', 'По акценту'], ['dark', 'Глубокий тёмный']], 'playerBg') + '</div>' +
      '<div><div class="card-sub" style="margin-bottom:6px">Визуализатор</div>' + optionChips(st.vizMode, [['bars', 'Столбики'], ['ring', 'Вокруг обложки'], ['wave', 'Волна'], ['dots', 'Точки'], ['off', 'Выкл']], 'vizMode') + '</div>' +
      '<div><div class="card-sub" style="margin-bottom:6px">Цвет визуализатора</div>' + optionChips(st.vizColor, [['accent', 'Акцент'], ['rainbow', 'Радуга'], ['white', 'Белый']], 'vizColor') + '</div>' +
      '</div>' +
      ui.switchHtml('sty-anim', st.anim, 'Плавные анимации интерфейса', '').replace('<input ', '<input data-chg="sty-anim" ') +
      ui.switchHtml('sty-ratebadge', st.showRateBadge, 'Показывать бейдж скорости на треках', '').replace('<input ', '<input data-chg="sty-ratebadge" ') +
      ui.switchHtml('sty-resume', st.resumePosition, 'Продолжать с последнего места', 'После перезапуска приложения').replace('<input ', '<input data-chg="sty-resume" ') + '</div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title" style="margin-bottom:8px">Перемотка двойным тапом и кнопками</div>' + optionChips(st.seekStep, [[5, '5 сек'], [10, '10 сек'], [15, '15 сек'], [30, '30 сек']], 'seekStep') + '</div>' +

      '<div class="card" style="margin-bottom:12px"><div class="card-title">Память и данные</div><div class="card-sub" id="storage-usage" style="margin:4px 0 12px">Подсчитываем использованное место…</div>' +
      '<div style="display:grid;gap:8px"><button class="btn secondary small" data-act="persist-storage">' + icon('shield', 16) + ' Защитить библиотеку от автоочистки системы</button>' +
      '<button class="btn secondary small" data-act="export-settings">' + icon('download', 16) + ' Экспортировать настройки (JSON)</button>' +
      '<button class="btn secondary small" data-act="import-settings">' + icon('upload', 16) + ' Импортировать настройки</button>' +
      '<button class="btn secondary small" data-act="reset-style">Сбросить только внешний вид</button>' +
      '<button class="btn danger small" data-act="clear-library">Очистить библиотеку и плейлисты</button></div></div>' +

      '<div class="card" style="margin-bottom:14px"><div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">' +
      '<img src="icons/icon-192.png" alt="Темп" style="width:52px;height:52px;border-radius:14px"><div><div style="font-weight:800;font-size:18px">Темп</div><div class="card-sub">Версия 1.0.0 · ' + mode + '</div></div></div>' +
      '<p class="card-sub" style="margin:0;line-height:1.55">Полностью бесплатно: без рекламы, подписок, триалов и встроенных покупок. Все импортированные аудиофайлы хранятся локально на вашем iPhone и никуда не отправляются. Для фонового звука используется нативная аудиосессия iOS.</p></div>';

    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then((est) => {
        const el = document.getElementById('storage-usage');
        if (!el) return;
        const mb = (est.usage || 0) / (1024 * 1024);
        el.textContent = 'Занято приложением: ' + (mb < 1 ? mb.toFixed(1) : Math.round(mb)) + ' МБ' + (T.db.memoryOnly ? ' (временная память браузера)' : '');
      }).catch(() => {});
    }
  };
})();
