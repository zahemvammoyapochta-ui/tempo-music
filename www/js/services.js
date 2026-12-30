(function () {
  'use strict';
  window.Tempo = window.Tempo || {};

  const SERVICES = [
    {
      id: 'yandex',
      name: 'Яндекс Музыка',
      short: 'Яндекс',
      url: 'https://music.yandex.ru/',
      openLabel: 'Открыть Яндекс Музыку',
      embedTitle: 'Виджет Яндекс Музыки',
      placeholder: 'Ссылка на трек, альбом или плейлист Яндекс Музыки, либо HTML-код из «Поделиться → HTML-код»',
      hint: 'Встраиваемый официальный виджет Яндекса: поддерживает треки, альбомы и плейлисты.',
      canEmbed: true
    },
    {
      id: 'vk',
      name: 'VK Музыка',
      short: 'VK Музыка',
      url: 'https://vk.com/music',
      openLabel: 'Открыть VK Музыку',
      embedTitle: 'Виджет плейлиста VK',
      placeholder: 'HTML-код из «Экспортировать» плейлиста ВКонтакте (с VK.Widgets.Playlist) или ссылка на плейлист',
      hint: 'Для встраивания плейлиста VK нужен его официальный код «Экспортировать» (в нём есть hash). Без него откроем плейлист в Safari или приложении VK.',
      canEmbed: true
    },
    {
      id: 'spotify',
      name: 'Spotify',
      short: 'Spotify',
      url: 'https://open.spotify.com/',
      openLabel: 'Открыть Spotify',
      embedTitle: 'Плеер Spotify',
      placeholder: 'Ссылка вида https://open.spotify.com/track/... или плейлиста',
      hint: 'Официальный веб-плеер Spotify (для полного трека потребуется вход в Spotify).',
      canEmbed: true
    },
    {
      id: 'soundcloud',
      name: 'SoundCloud',
      short: 'SoundCloud',
      url: 'https://soundcloud.com/',
      openLabel: 'Открыть SoundCloud',
      embedTitle: 'Плеер SoundCloud',
      placeholder: 'Ссылка на трек или плейлист SoundCloud (soundcloud.com/...)',
      hint: 'Официальный виджет SoundCloud — многие треки доступны полностью и бесплатно.',
      canEmbed: true
    },
    {
      id: 'youtube',
      name: 'YouTube Music',
      short: 'YT Music',
      url: 'https://music.youtube.com/',
      openLabel: 'Открыть YouTube Music',
      embedTitle: '',
      placeholder: 'https://music.youtube.com/... или ссылка на YouTube',
      hint: 'Откроем ссылку в приложении или Safari (встроенный плеер YouTube не поддерживается без открытия сайта).',
      canEmbed: false
    },
    {
      id: 'apple',
      name: 'Apple Music',
      short: 'Apple Music',
      url: 'https://music.apple.com/',
      openLabel: 'Открыть Apple Music',
      embedTitle: '',
      placeholder: 'https://music.apple.com/...',
      hint: 'Откроем ссылку в приложении Apple Music или Safari.',
      canEmbed: false
    },
    {
      id: 'zvuk',
      name: 'Звук',
      short: 'Звук',
      url: 'https://zvuk.com/',
      openLabel: 'Открыть Звук',
      embedTitle: '',
      placeholder: 'https://zvuk.com/...',
      hint: 'Откроем ссылку в приложении Звук или браузере.',
      canEmbed: false
    }
  ];

  function stripHashQuery(url) {
    return (url || '').trim();
  }

  function parseInput(raw) {
    const text = stripHashQuery(raw);
    if (!text) return null;

    const iframeSrc = text.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (iframeSrc) {
      const src = iframeSrc[1].replace(/&amp;/g, '&');
      if (/music\.yandex\.(ru|com)\/iframe/i.test(src)) return { service: 'yandex', type: 'iframe', src: src, label: 'Виджет Яндекс Музыки' };
      if (/w\.soundcloud\.com\/player/i.test(src)) return { service: 'soundcloud', type: 'iframe', src: src, label: 'Виджет SoundCloud' };
      if (/open\.spotify\.com\/embed/i.test(src)) return { service: 'spotify', type: 'iframe', src: src, label: 'Виджет Spotify' };
      if (/vk\.(com|ru)\//i.test(src) && /audio/i.test(src)) return { service: 'vk', type: 'iframe', src: src, label: 'Аудио VK' };
    }

    const vkWidget = text.match(/VK\.Widgets\.Playlist\(\s*['"][^'"]*['"]\s*,\s*(-?\d+)\s*,\s*(\d+)\s*,\s*['"]([a-zA-Z0-9]+)['"]/i);
    if (vkWidget) {
      return {
        service: 'vk',
        type: 'vkwidget',
        ownerId: vkWidget[1],
        playlistId: vkWidget[2],
        hash: vkWidget[3],
        label: 'Плейлист VK #' + vkWidget[2]
      };
    }

    const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
    const url = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : text;
    let m;

    if (/music\.yandex\.(ru|com)/i.test(url)) {
      const mTrackAlb = url.match(/\/album\/(\d+)\/track\/(\d+)/i);
      const mTrack = url.match(/\/track\/(\d+)/i);
      const mAlbum = url.match(/\/album\/(\d+)/i);
      const mPlaylist = url.match(/\/users\/([^/?#]+)\/playlists\/(\d+)/i);
      const mPlUuid = url.match(/\/playlists\/([a-zA-Z0-9_-]{8,})/i);
      let src = null;
      let label = 'Яндекс Музыка';
      if (mTrackAlb) { src = 'https://music.yandex.ru/iframe/#track/' + mTrackAlb[2] + '/' + mTrackAlb[1]; label = 'Трек Яндекс Музыки #' + mTrackAlb[2]; }
      else if (mTrack) { src = 'https://music.yandex.ru/iframe/#track/' + mTrack[1]; label = 'Трек Яндекс Музыки #' + mTrack[1]; }
      else if (mAlbum) { src = 'https://music.yandex.ru/iframe/#album/' + mAlbum[1]; label = 'Альбом Яндекс Музыки #' + mAlbum[1]; }
      else if (mPlaylist) { src = 'https://music.yandex.ru/iframe/#playlist/' + mPlaylist[1] + '/' + mPlaylist[2]; label = 'Плейлист Яндекс Музыки #' + mPlaylist[2]; }
      else if (mPlUuid) { src = 'https://music.yandex.ru/iframe/#playlist/' + mPlUuid[1]; label = 'Плейлист Яндекс Музыки'; }
      if (src) return { service: 'yandex', type: 'iframe', src: src, label: label, originalUrl: url };
      return { service: 'yandex', type: 'open', url: url, label: 'Яндекс Музыка (ссылка)' };
    }

    if (/spotify:/i.test(text)) {
      const sm = text.match(/spotify:(track|album|playlist|artist|show|episode):([a-zA-Z0-9]+)/i);
      if (sm) return { service: 'spotify', type: 'iframe', src: 'https://open.spotify.com/embed/' + sm[1].toLowerCase() + '/' + sm[2], label: 'Spotify ' + sm[1], originalUrl: 'https://open.spotify.com/' + sm[1].toLowerCase() + '/' + sm[2] };
    }
    if (/open\.spotify\.com/i.test(url)) {
      m = url.match(/open\.spotify\.com\/(track|album|playlist|artist|episode|show)\/([a-zA-Z0-9]+)/i);
      if (m) return { service: 'spotify', type: 'iframe', src: 'https://open.spotify.com/embed/' + m[1].toLowerCase() + '/' + m[2], label: 'Spotify ' + m[1], originalUrl: url };
      return { service: 'spotify', type: 'open', url: url, label: 'Spotify' };
    }

    if (/soundcloud\.com/i.test(url)) {
      const clean = url.split('?')[0];
      const src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(clean) + '&color=%237C5CFF&inverse=false&auto_play=false&show_user=true';
      return { service: 'soundcloud', type: 'iframe', src: src, label: 'SoundCloud', originalUrl: clean };
    }

    if (/(vk\.com|vk\.ru)/i.test(url)) {
      if (/widget_audio|audio_player/i.test(url)) return { service: 'vk', type: 'iframe', src: url, label: 'Виджет VK', originalUrl: url };
      return { service: 'vk', type: 'open', url: url, label: 'VK Музыка (ссылка)' };
    }
    if (/music\.youtube\.com|youtu\.be|youtube\.com/i.test(url)) {
      return { service: 'youtube', type: 'open', url: url, label: 'YouTube Music' };
    }
    if (/music\.apple\.com/i.test(url)) {
      return { service: 'apple', type: 'open', url: url, label: 'Apple Music' };
    }
    if (/zvuk\.com/i.test(url)) {
      return { service: 'zvuk', type: 'open', url: url, label: 'Звук' };
    }

    if (/^https?:\/\//i.test(url)) {
      return { service: 'link', type: 'url', url: url, label: 'Ссылка' };
    }
    return null;
  }

  function openExternal(url) {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 500);
  }

  Tempo.services = {
    list: SERVICES,
    parseInput,
    openExternal
  };
})();
