(function () {
  'use strict';
  const App = window.App;
  const T = App.T;
  const ui = App.ui;
  const esc = App.esc;
  const icon = App.icon;

  function trackRow(t) {
    const isCur = App.currentTrack() && App.S.playerTrackId === t.id;
    const playing = isCur && T.audio.isPlaying();
    const r = (App.S.fx.rememberPerTrack && t.rate !== undefined) ? t.rate : App.S.fx.rate;
    const showRate = App.S.style.showRateBadge && Math.abs((r || 1) - 1) > 0.005;
    const inPl = App.S.openPlaylistId && App.S.libFilter === 'playlists';
    return '<div class="track-row' + (isCur ? ' playing' : '') + '" data-track-id="' + esc(t.id) + '">' +
      '<div class="cover-box" data-act="play-library-track" data-id="' + esc(t.id) + '">' + App.coverInner(t) +
      (isCur ? '<span style="position:absolute;right:2px;bottom:2px;z-index:3;width:20px;height:20px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center">' + icon(playing ? 'pause' : 'play', 11) + '</span>' : '') + '</div>' +
      '<div class="tr-main" data-act="play-library-track" data-id="' + esc(t.id) + '">' +
      '<div class="tr-title">' + (isCur ? '<span class="eq-bars-mini' + (playing ? '' : ' paused-bars') + '"><span></span><span></span><span></span></span>' : '') + '<span style="overflow:hidden;text-overflow:ellipsis">' + esc(t.name) + '</span></div>' +
      '<div class="tr-artist">' + esc(t.artist || '') + (t.duration ? ' • ' + T.meta.formatTime(t.duration) : '') + '</div></div>' +
      (showRate ? '<span class="rate-pill" data-act="open-track-rate" data-id="' + esc(t.id) + '">' + ui.rateLabel(r) + '</span>' : '') +
      '<div class="tr-actions">' +
      (inPl ? '<button class="icon-btn" data-act="remove-from-playlist" data-id="' + esc(t.id) + '" aria-label="Убрать из плейлиста">' + icon('close', 17) + '</button>' :
        '<button class="icon-btn like-btn' + (t.favorite ? ' liked' : '') + '" data-act="like-track" data-id="' + esc(t.id) + '" aria-label="Избранное">' + icon(t.favorite ? 'heartFill' : 'heart', 19) + '</button>') +
      '<button class="icon-btn" data-act="track-menu" data-id="' + esc(t.id) + '" aria-label="Ещё">' + icon('more', 20) + '</button></div></div>';
  }

  App.trackRowHtml = trackRow;

  App.renderLibrary = function () {
    const s = App.S;
    const root = document.getElementById('tab-library');
    if (!root) return;
    const filters = [
      ['all', 'Все (' + s.tracks.length + ')'], ['fav', 'Избранное'], ['rated', 'Со скоростью'],
      ['recent', 'Недавние'], ['playlists', 'Плейлисты' + (s.playlists.length ? ' (' + s.playlists.length + ')' : '')]
    ];
    let head = '<div class="card" style="background:linear-gradient(135deg,rgba(var(--accent-rgb),0.25),rgba(var(--accent-rgb),0.06));border-color:rgba(var(--accent-rgb),0.26);margin-bottom:12px">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
      '<div><div style="font-size:19px;font-weight:800;letter-spacing:-0.3px">Твоя музыка. Твой темп.</div>' +
      '<div class="card-sub" style="margin-top:4px">0.25–3× · без изменения тона или Nightcore · EQ · бесплатно и офлайн</div></div>' +
      '<div style="width:44px;height:44px;border-radius:14px;background:var(--accent);color:var(--accent-text);display:flex;align-items:center;justify-content:center;flex-shrink:0">' + icon('wave', 24) + '</div></div>' +
      '<div class="hero-actions" style="display:flex;gap:8px;margin-top:14px">' +
      '<button class="btn" style="flex:1.25;padding:0 12px" data-act="import-files">' + icon('plus', 18) + ' Файлы</button>' +
      '<button class="btn secondary" style="flex:1;padding:0 12px" data-act="add-url-modal">' + icon('link', 17) + ' По ссылке</button></div></div>' +
      '<div class="chips-scroll" id="lib-filter-chips" style="display:flex;gap:7px;overflow-x:auto;padding-bottom:10px;margin-bottom:8px">' +
      filters.map(([id, name]) => '<button class="chip' + (s.libFilter === id ? ' active' : '') + '" data-lib-filter="' + id + '" style="flex-shrink:0;white-space:nowrap">' + esc(name) + '</button>').join('') + '</div>' +
      '<div class="search-wrap" style="margin-bottom:10px"><span class="search-ic">' + icon('search', 18) + '</span><input class="text-input" id="lib-search" type="search" placeholder="Найти название, исполнителя…" value="' + esc(s.libQuery) + '" autocomplete="off"></div>' +
      '<div id="lib-list-wrap"></div>';
    root.innerHTML = head;
    root.querySelectorAll('[data-lib-filter]').forEach((b) => b.addEventListener('click', () => {
      s.libFilter = b.getAttribute('data-lib-filter');
      s.openPlaylistId = null;
      App.renderLibrary();
    }));
    const search = document.getElementById('lib-search');
    search.addEventListener('input', () => {
      s.libQuery = search.value;
      App.renderLibraryListOnly();
    });
    App.renderLibraryListOnly();
  };

  function emptyLibraryHtml() {
    return '<div class="empty-state"><div class="empty-ic">' + icon('music', 34) + '</div><h3>Добавьте первые треки</h3>' +
      '<p>Импортируйте музыку из приложения «Файлы» или Telegram → «Сохранить в Файлы», либо запустите 3 демо-трека, чтобы сразу проверить скорость и эквалайзер.</p>' +
      '<div class="empty-btns"><button class="btn block" data-act="import-files">' + icon('folder', 19) + ' Выбрать из «Файлов»</button>' +
      '<button class="btn secondary block" data-act="seed-demo">Запустить демо-коллекцию</button></div></div>';
  }

  App.renderLibraryListOnly = function () {
    const wrap = document.getElementById('lib-list-wrap');
    if (!wrap || App.S.tab !== 'library') return;
    const s = App.S;
    if (s.libFilter === 'playlists' && !s.openPlaylistId) {
      wrap.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin:2px 0 10px"><span class="card-sub">Папки для вашей музыки</span><button class="chip active" data-act="new-playlist">' + icon('plus', 15) + ' Создать</button></div>' +
        (s.playlists.length ? s.playlists.map((p) => '<div class="link-card" style="padding:12px"><div style="width:44px;height:44px;border-radius:12px;background:' + esc(p.color || '#7C5CFF') + ';color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0" data-act="open-playlist" data-id="' + p.id + '">' + icon('folder', 22) + '</div>' +
          '<div class="link-card-main" data-act="open-playlist" data-id="' + p.id + '" style="cursor:pointer"><div class="link-card-title" style="font-size:15px">' + esc(p.name) + '</div><div class="link-card-sub">' + p.trackIds.length + ' треков</div></div>' +
          '<button class="icon-btn" data-act="playlist-menu" data-id="' + p.id + '" aria-label="Действия">' + icon('more', 20) + '</button></div>').join('') :
          '<div class="empty-state" style="padding:22px 16px"><p style="margin-bottom:12px">Создайте плейлист для тренировок, дороги или концентрации.</p><button class="btn secondary" data-act="new-playlist">' + icon('plus', 17) + ' Новый плейлист</button></div>');
      return;
    }

    let titleHtml = '';
    if (s.libFilter === 'playlists' && s.openPlaylistId) {
      const pl = s.playlists.find((p) => p.id === s.openPlaylistId);
      if (!pl) { s.openPlaylistId = null; App.renderLibraryListOnly(); return; }
      titleHtml = '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">' +
        '<button class="chip" data-act="close-playlist">' + icon('back', 15) + ' Плейлисты</button>' +
        '<strong style="font-size:15px;max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(pl.name) + '</strong>' +
        '<button class="icon-btn" data-act="playlist-menu" data-id="' + pl.id + '">' + icon('more', 19) + '</button></div>';
    }

    const list = App.getFilteredTracks();
    const curId = App.currentTrack() ? App.currentTrack().id : null;
    const headRow = list.length ? '<div style="display:flex;align-items:center;justify-content:space-between;margin:4px 2px 8px">' +
      '<span class="card-sub">' + (s.libFilter === 'playlists' ? 'В этом плейлисте: ' : 'Треков: ') + list.length + '</span>' +
      '<button class="chip" data-act="play-shuffled" style="' + (list.length ? '' : 'display:none') + '">' + icon('shuffle', 14) + ' Случайно</button></div>' : '';

    const rows = list.length ? '<div class="track-list" data-cur="' + esc(curId || '') + '">' + list.map(trackRow).join('') + '</div>' :
      (s.tracks.length ? '<div class="empty-state" style="padding:22px 14px"><h3 style="font-size:16px">Ничего не найдено</h3><p>В этой подборке пока нет треков.</p><button class="btn secondary small" data-act="import-files">Добавить файлы</button></div>' : emptyLibraryHtml());

    wrap.innerHTML = titleHtml + headRow + rows;
  };

  App.renderPlaylistMenu = function (id) {
    const pl = App.S.playlists.find((p) => p.id === id);
    if (!pl) return;
    App.openModal(pl.name, '<div class="action-list">' +
      '<button class="action-item" id="pl-play">' + icon('play', 20) + '<span>Воспроизвести</span></button>' +
      '<button class="action-item" id="pl-rename">' + icon('edit', 20) + '<span>Переименовать</span></button>' +
      '<button class="action-item" id="pl-color">' + icon('palette', 20) + '<span>Изменить цвет</span></button>' +
      '<button class="action-item" id="pl-del" style="color:#ff6b6b">' + icon('trash', 20) + '<span>Удалить плейлист (треки останутся)</span></button></div>', (body) => {
        body.querySelector('#pl-play').addEventListener('click', () => {
          App.closeModal();
          const list = pl.trackIds.map((x) => App.findTrack(x)).filter(Boolean);
          App.playerApi.playTracks(list, 0);
        });
        body.querySelector('#pl-rename').addEventListener('click', () => {
          App.closeModal();
          App.promptModal('Новое название', 'Название плейлиста', pl.name, 'Сохранить', async (name) => {
            if (!name) return;
            pl.name = name; await T.db.putPlaylist(pl); App.renderLibrary();
          });
        });
        body.querySelector('#pl-color').addEventListener('click', () => {
          App.openModal('Цвет плейлиста', '<div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:center;padding:10px 0">' +
            T.meta.PALETTE.map((c) => '<button data-plcolor="' + c + '" style="width:44px;height:44px;border-radius:50%;background:' + c + ';border:' + (pl.color === c ? '3px solid #fff' : '0') + '"></button>').join('') + '</div>', (cb) => {
              cb.querySelectorAll('[data-plcolor]').forEach((b) => b.addEventListener('click', async () => {
                pl.color = b.getAttribute('data-plcolor'); await T.db.putPlaylist(pl); App.closeModal(); App.renderLibrary();
              }));
            });
        });
        body.querySelector('#pl-del').addEventListener('click', () => {
          App.closeModal();
          App.confirmModal('Удалить плейлист?', 'Плейлист «' + pl.name + '» будет удалён, сами треки останутся в библиотеке.', 'Удалить', async () => {
            App.S.playlists = App.S.playlists.filter((p) => p.id !== id);
            if (App.S.openPlaylistId === id) App.S.openPlaylistId = null;
            await T.db.deletePlaylist(id);
            App.renderLibrary();
          }, true);
        });
      });
  };

  function iframeHeight(src) {
    src = src || '';
    if (src.indexOf('#track/') !== -1) return 112;
    if (src.indexOf('open.spotify.com/embed/track/') !== -1) return 152;
    if (src.indexOf('open.spotify.com/embed/') !== -1) return 352;
    if (src.indexOf('w.soundcloud.com') !== -1) return 168;
    if (src.indexOf('vk-widget') !== -1) return 370;
    return 390;
  }

  App.openServiceModal = function (serviceId) {
    const svc = T.services.list.find((s) => s.id === serviceId) || T.services.list[0];
    const isVk = svc.id === 'vk';
    App.openModal(isVk ? 'Плейлист VK Музыки' : 'Встроить из «' + svc.short + '»',
      (isVk ? '<div class="info-banner" style="margin-bottom:12px;font-size:13px;line-height:1.45">' + icon('info', 18) + '<span>В VK откройте плейлист → <b>•••</b> → <b>Экспортировать</b>. Вставьте сюда готовый HTML-код целиком — в нём есть нужный защитный hash. Обычная ссылка откроется в VK.</span></div>' : '') +
      '<textarea class="text-input" id="svc-modal-input" rows="4" placeholder="' + esc(svc.placeholder) + '" autocapitalize="off" style="font-family:inherit;resize:vertical">' + esc(App.S._svcDraft || '') + '</textarea>' +
      '<p style="color:var(--text-faint);font-size:12px;line-height:1.4;margin:8px 0 14px">' + esc(svc.hint) + '</p>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn" id="svc-modal-use">Встроить</button><button class="btn secondary" id="svc-modal-open">Открыть сайт</button></div>',
      (body) => {
        body.querySelector('#svc-modal-use').addEventListener('click', () => {
          const v = body.querySelector('#svc-modal-input').value;
          App.S._svcDraft = v;
          if (App.handleServiceInput(v)) App.closeModal();
        });
        body.querySelector('#svc-modal-open').addEventListener('click', () => {
          T.services.openExternal(svc.url);
          App.closeModal();
        });
      });
  };

  App.handleServiceInput = function (raw) {
    const r = T.services.parseInput(raw);
    if (!r) { App.toast('Не распознал ссылку. Вставьте полную ссылку https://… или HTML-код плеера'); return false; }
    App.S._svcDraft = '';
    if (r.type === 'iframe') {
      App.S.serviceEmbed = { src: r.src, label: r.label, originalUrl: r.originalUrl || '', service: r.service, height: iframeHeight(r.src) };
      App.saveServiceState();
      App.S.tab = 'services';
      App.showTab('services');
      App.renderServices();
      App.toast('Плеер встроен');
      return true;
    }
    if (r.type === 'vkwidget') {
      const src = 'vk-widget.html?owner=' + encodeURIComponent(r.ownerId) + '&id=' + encodeURIComponent(r.playlistId) + '&hash=' + encodeURIComponent(r.hash);
      App.S.serviceEmbed = { src: src, label: r.label, originalUrl: 'https://vk.com/music/playlist/' + r.ownerId + '_' + r.playlistId, service: 'vk', height: 370 };
      App.saveServiceState();
      App.S.tab = 'services';
      App.showTab('services');
      App.renderServices();
      return true;
    }
    if (r.type === 'url') {
      App.promptModal('Прямая аудиоссылка', 'Название (необязательно)', '', 'Играть со скоростью', (name) => {
        App.addUrlTrack(r.url, name, 'Ссылка', true);
      });
      App.addSavedLink(r.url, r.label);
      return true;
    }
    if (r.url) {
      T.services.openExternal(r.url);
      App.addSavedLink(r.url, r.label);
      App.toast('Открываю в приложении сервиса или Safari');
      return true;
    }
    return false;
  };

  App.addSavedLink = function (url, label) {
    if (!url || App.S.serviceSaved.some((x) => x.url === url)) return;
    App.S.serviceSaved.unshift({ id: ui.uid('sl'), url: url, label: label || url, addedAt: Date.now() });
    App.S.serviceSaved = App.S.serviceSaved.slice(0, 40);
    App.saveServiceState();
    if (App.S.tab === 'services') App.renderServices();
  };

  App.renderServices = function () {
    const root = document.getElementById('tab-services');
    if (!root) return;
    const em = App.S.serviceEmbed;
    const guideOpen = !!App.S.serviceGuideOpen;
    root.innerHTML =
      (em ? '<div class="card" style="padding:10px;margin-bottom:12px"><div class="webplayer-bar" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 4px 8px">' +
        '<div style="min-width:0;flex:1"><div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(em.label || 'Встроенный плеер') + '</div>' +
        '<div class="card-sub">Официальный веб-плеер сервиса</div></div><div class="webplayer-bar-btns" style="display:flex;gap:2px">' +
        '<button class="icon-btn" data-act="reload-embed" title="Обновить">' + icon('refresh', 18) + '</button>' +
        '<button class="icon-btn" data-act="save-embed" title="В Мои ссылки">' + icon('star', 18) + '</button>' +
        '<button class="icon-btn" data-act="open-embed-external" title="Открыть в приложении/Safari">' + icon('external', 18) + '</button>' +
        '<button class="icon-btn" data-act="close-embed" title="Закрыть">' + icon('close', 18) + '</button></div></div>' +
        '<div class="webplayer-frame-wrap" style="border-radius:12px;overflow:hidden;background:#fff"><iframe id="service-iframe" class="webplayer-frame" src="' + esc(em.src) + '" title="' + esc(em.label || '') + '" style="width:100%;height:' + (em.height || iframeHeight(em.src)) + 'px;border:0;display:block;background:#fff" allow="autoplay; encrypted-media; fullscreen; clipboard-write" allowfullscreen></iframe></div>' +
        '<div class="card-sub" style="margin:8px 4px 0">Если внутри плеера нет ссылки или вход недоступен — нажмите стрелку вверх-вправо и откройте в приложении сервиса.</div></div>' : '') +
      '<div class="card" style="margin-bottom:12px"><div data-act="toggle-service-guide" style="display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:pointer">' +
      '<div><div class="card-title">Скорость треков из Яндекса и VK</div><div class="card-sub">Коротко и честно — как получить 1.25×, Nightcore и EQ</div></div><span style="color:var(--accent);flex-shrink:0">' + icon(guideOpen ? 'chevronDown' : 'chevronRight', 20) + '</span></div>' +
      (guideOpen ? '<div class="steps-list" style="margin-top:12px;display:grid;gap:10px">' +
        [['1', 'Скачайте трек как аудиофайл в «Файлы» на iPhone (например, отправьте его себе в Telegram → «Избранное», откройте → Поделиться → Сохранить в Файлы).'], ['2', 'В «Темпе» нажмите «Файлы» или вкладку Музыка → «Файлы».'], ['3', 'Откройте «Студию»: скорость 0.25–3×, тон on/off, 10-полосный EQ и реверб работают с нашим звуковым движком.'], ['4', 'Плееры Яндекса/VK ниже играют их собственным защищённым движком — ни одно стороннее приложение не меняет скорость внутри их изолированного iframe/DRM-потока.']].map(([n, t]) =>
        '<div class="step-item" style="display:flex;gap:10px"><div class="step-num">' + n + '</div><div class="step-text">' + t + '</div></div>').join('') + '</div>' : '') + '</div>' +
      '<div class="card" style="margin-bottom:12px"><div class="card-title" style="margin-bottom:8px">Вставьте ссылку или HTML-код</div>' +
      '<textarea class="text-input" id="svc-input" rows="2" placeholder="music.yandex.ru, vk.com, spotify, soundcloud… или код «Экспортировать» из VK" style="font-family:inherit;resize:vertical" autocapitalize="off">' + esc(App.S._svcDraft || '') + '</textarea>' +
      '<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin-top:9px"><button class="btn" data-act="service-apply">Встроить / Играть</button><button class="btn secondary" data-act="service-save-input">Сохранить</button></div></div>' +
      '<div class="section-head" style="font-weight:800;font-size:16px;margin:14px 2px 10px">Музыкальные сервисы</div><div id="service-cards">' +
      T.services.list.map((s) => {
        const b = T.brandBadge(s.id);
        return '<div class="card" style="margin-bottom:10px;padding:13px"><div style="display:flex;align-items:center;gap:11px;margin-bottom:8px">' +
          '<div class="brand-badge" style="' + b.style + ';width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:14px;flex-shrink:0">' + esc(b.text) + '</div>' +
          '<div style="min-width:0;flex:1"><div class="card-title" style="font-size:15px">' + esc(s.name) + '</div><div class="card-sub">' + (s.canEmbed ? 'Можно встроить трек/альбом/плейлист' : 'Открытие в официальном приложении или Safari') + '</div></div></div>' +
          '<div style="display:grid;grid-template-columns:' + (s.canEmbed ? '1fr 1fr' : '1fr') + ';gap:8px">' +
          (s.canEmbed ? '<button class="btn secondary small" data-act="service-embed-modal" data-id="' + s.id + '">' + icon('plus', 16) + ' Встроить</button>' : '') +
          '<button class="btn secondary small" data-act="service-open-external" data-id="' + s.id + '">' + icon('external', 15) + ' Открыть</button></div></div>';
      }).join('') + '</div>' +
      '<div class="section-head" style="font-weight:800;font-size:16px;margin:16px 2px 10px">Мои ссылки</div>' +
      (App.S.serviceSaved.length ? App.S.serviceSaved.map((l) => '<div class="link-card"><div class="link-card-main" data-act="open-saved-link" data-id="' + l.id + '" style="cursor:pointer"><div class="link-card-title">' + esc(l.label || l.url) + '</div><div class="link-card-sub">' + esc(l.url) + '</div></div>' +
        '<button class="icon-btn" data-act="delete-saved-link" data-id="' + l.id + '" aria-label="Удалить">' + icon('trash', 17) + '</button></div>').join('') : '<p class="card-sub" style="padding:0 2px">Сохраняйте ссылки на альбомы и плейлисты, чтобы открывать их одним тапом.</p>');
    App.S._svcDraft = '';
  };
})();
