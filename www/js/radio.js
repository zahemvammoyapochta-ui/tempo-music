(function () {
  'use strict';
  window.Tempo = window.Tempo || {};

  const MIRRORS = [
    'https://de1.api.radio-browser.info',
    'https://de2.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
    'https://nl1.api.radio-browser.info'
  ];

  const BUILTIN = {"ru": [{"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "63688c44-e90b-11e8-a471-52543be04c81", "name": "РАДИО ВАНЯ", "url": "https://icecast-radiovanya.cdnvideo.ru/radiovanya", "favicon": "", "country": "The Russian Federation", "tags": "pop", "bitrate": 64}, {"id": "29a68b7f-f573-4b19-b3ba-cdbb0979e348", "name": "Вести FM (AAC)", "url": "https://icecast-vgtrk.cdnvideo.ru/vestifm_aac_32kbps", "favicon": "", "country": "The Russian Federation", "tags": "news,talk", "bitrate": 32}, {"id": "3a386176-7b44-46eb-9461-75fc96121c99", "name": "Комсомольская правда", "url": "https://kpradio.hostingradio.ru:8000/64", "favicon": "https://radiokp.ru/modules/custom/dna_kpradio/modules/kp_favicon/img/favicon-194x194.png?v=1.1", "country": "The Russian Federation", "tags": "news,talk", "bitrate": 0}, {"id": "033fe547-b71c-4ea0-8274-e6522444629c", "name": "Русское Радио", "url": "https://rusradio.hostingradio.ru/rusradio96.aacp", "favicon": "https://cdn.onlineradiobox.com/img/l/8/248.v10.png", "country": "The Russian Federation", "tags": "pop", "bitrate": 0}, {"id": "165eab56-4a14-11e9-a4d7-52543be04c81", "name": "DFM Дискач 90-х", "url": "https://dfm-disc90.hostingradio.ru/disc9096.aacp", "favicon": "", "country": "The Russian Federation", "tags": "1990s,eurodance,nostalgia", "bitrate": 96}, {"id": "518d02e0-9301-4358-bf25-4ed57372fd2d", "name": "Instrumental Jazz", "url": "https://jfm1.hostingradio.ru:14536/ijstream.mp3", "favicon": "https://radiojazzfm.ru/favicons/apple-touch-icon.png", "country": "The Russian Federation", "tags": "instrumental,jazz", "bitrate": 128}, {"id": "563f5559-105c-11e9-a80b-52543be04c81", "name": "DFM RUSSIAN DANCE", "url": "https://dfm-dfmrusdance.hostingradio.ru/dfmrusdance96.aacp?0.9987259013359274", "favicon": "", "country": "The Russian Federation", "tags": "dance", "bitrate": 96}, {"id": "73f1944c-06d3-4acc-b378-28608056a82f", "name": "Русский Рок", "url": "https://rr-russkijrok.hostingradio.ru/russkijrok96.aacp", "favicon": "https://topradio.mobi/screen/1630414047_russkii_rok_moskva_rossiya.jpg", "country": "The Russian Federation", "tags": "рок", "bitrate": 96}, {"id": "d847db37-5f89-48a5-be32-b10e5406f0e6", "name": "Mixadance FM", "url": "https://stream.mixadance.fm/mixadance", "favicon": "http://www.mixadance.fm/apple-touch-icon.png", "country": "The Russian Federation", "tags": "dance,electro,electronic,house", "bitrate": 192}, {"id": "39094c88-fc5d-4628-b5e7-5884b58ba8a5", "name": "Звезда", "url": "https://icecast-zvezda.mediacdn.ru/radio/zvezda/zvezda_128", "favicon": "", "country": "The Russian Federation", "tags": "news,russian,talk,новости,разговор,разговорное,русский", "bitrate": 128}, {"id": "09902861-999f-4a6e-915b-3692401aee84", "name": "Radio Record Trancehouse", "url": "https://radiorecord.hostingradio.ru/trancehouse96.aacp", "favicon": "https://radiorecord.ru/icons/apple-touch-icon.png", "country": "The Russian Federation", "tags": "electronic", "bitrate": 0}, {"id": "442f0ac5-f8aa-4f3d-a180-3878572ba5cc", "name": "Русское Радио: Русский Рок", "url": "https://rmg.hostingradio.ru:80/russkijrok96.aacp", "favicon": "", "country": "The Russian Federation", "tags": "russian rock,русский рок", "bitrate": 96}, {"id": "3ed49ddd-8292-48e2-907d-cb4404b6b9a6", "name": "Alyaxen Radiostation", "url": "https://myradio24.org/alyaxen", "favicon": "", "country": "The Russian Federation", "tags": "", "bitrate": 320}], "world": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}, {"id": "d1a54d2e-623e-4970-ab11-35f7b56c5ec3", "name": "Classic Vinyl HD", "url": "https://icecast.walmradio.com:8443/classic", "favicon": "https://icecast.walmradio.com:8443/classic.jpg", "country": "The United States Of America", "tags": "1930,1940,1950,1960,beautiful music,big band,classic hits,crooners,easy,easy listening,hd,jazz,light orchestral,lounge,oldies,orchestral,otr,relaxation,strings,swing,unwind,walm", "bitrate": 320}, {"id": "962cc6df-0601-11e8-ae97-52543be04c81", "name": "Dance Wave!", "url": "https://dancewave.online/dance.mp3", "favicon": "https://dancewave.online/dw_logo.png", "country": "", "tags": "club dance electronic house trance", "bitrate": 128}, {"id": "60ceaabd-4efd-4f47-b961-0dab6f475731", "name": "EuroDance 90 radio", "url": "https://stream-eurodance90.fr/radio/8000/128.mp3?1627933323", "favicon": "https://eurodance90.fr/favicon.ico", "country": "France", "tags": "dancefloor,electronic dance music,eurodance,pop,pop dance", "bitrate": 128}, {"id": "aa408a3b-3d07-415d-8af1-a60b64e07043", "name": "Radio Navahang", "url": "https://navairan.com/;stream.nsv", "favicon": "https://www.navahang.com/apple-touch-icon.png", "country": "Islamic Republic Of Iran", "tags": "middle eastern music,pop", "bitrate": 128}, {"id": "240d28b9-7858-48d2-a816-9cf8e1875fe8", "name": "SWR3", "url": "https://liveradio.swr.de/sw282p3/swr3/play.mp3", "favicon": "https://swr3.de/assets/swr3/icons/apple-touch-icon.png", "country": "Germany", "tags": "news,pop,rock", "bitrate": 128}, {"id": "ad7f5a16-d660-4587-ba38-871e89419e2a", "name": "Sana’a Radio راديو صنعاء", "url": "https://dc5.serverse.com/proxy/pbmhbvxs/stream", "favicon": "", "country": "Yemen", "tags": "", "bitrate": 96}, {"id": "78012206-1aa1-11e9-a80b-52543be04c81", "name": "MANGORADIO", "url": "https://mangoradio.stream.laut.fm/mangoradio", "favicon": "https://mangoradio.de/wp-content/uploads/cropped-Logo-192x192.webp", "country": "Germany", "tags": "variety", "bitrate": 128}, {"id": "64bb1467-2585-4454-a96f-34cfbc864d41", "name": "WALM 2 HD", "url": "https://icecast.walmradio.com:8443/walm2", "favicon": "https://icecast.walmradio.com:8443/walm.jpg", "country": "The United States Of America", "tags": "choral,christian,christian music,classical music,hymns,orchestral,talk,talk radio,traditional christian", "bitrate": 320}, {"id": "22f064ab-be27-4e6e-8f34-8d6509c97007", "name": "Chaine 1 القناة الأولى", "url": "https://webradio1.tda.dz:8001/Chaine1_64K.mp3", "favicon": "https://my.radioalgerie.dz/sites/default/files/styles/d02/public/2021-10/logo-ch1-en-bleu.png", "country": "Algeria", "tags": "local,news", "bitrate": 64}, {"id": "05fb8b90-3826-4719-b309-0ea5112a4921", "name": "El Bahdja - الجزائر العاصمة", "url": "https://webradio3.tda.dz:8001/ElBahdja_64K.mp3", "favicon": "https://my.radioalgerie.dz/sites/default/files/styles/d02/public/2021-10/Logo-Bahdja.png", "country": "Algeria", "tags": "local,news", "bitrate": 64}, {"id": "c6c669a7-6db3-42e2-a38d-02405e882699", "name": "Chillhouse Live", "url": "https://stream.chillhouse-live.com/live", "favicon": "https://chillhouse-live.com/chillhouse-radio-logo.png", "country": "Germany", "tags": "24/7,background music,cafe,chill,chill house,chillhouse,chillout,deep house,deephouse,downtempo,easy listening,focus,house,lounge,relax,rooftop,sunset,waiting room", "bitrate": 320}], "byTag": {"pop": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}], "rock": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}], "rap": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}], "electronic": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}], "lofi": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}], "jazz": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}], "retro": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}], "chillout": [{"id": "b1201e74-2979-44d8-866e-02f74347a8d0", "name": "Radio Armisa", "url": "https://onair.armisa.it/listen/armisa/radio.mp3", "favicon": "https://armisa.it/assets/favicon/android-chrome-512x512.png", "country": "Italy", "tags": "1980s,1990s,balera,dance,folk,italiana,liscio,oldies,pop,popolare,tradizione", "bitrate": 0}, {"id": "b6fa9d93-97bf-48b0-8624-e8f84b817823", "name": "Anon.FM", "url": "https://icecast.anon.fm/radio", "favicon": "https://icecast.anon.fm/favicon.png", "country": "The Russian Federation", "tags": "anime,dnb,downtempo,experimental,jazz,psychedelic,rock,trance", "bitrate": 192}, {"id": "37acc36e-e070-4225-9d9f-d3c3610470fd", "name": "Iran International (HTTPS stream)", "url": "https://stream.radiojar.com/iintl_c", "favicon": "https://www.iranintl.com/favicon.ico", "country": "Islamic Republic Of Iran", "tags": "", "bitrate": 0}]}};

  const GENRES = [
    { label: 'Русское', params: { countrycode: 'RU', order: 'votes' } },
    { label: 'Поп', params: { tag_exact: 'pop' } },
    { label: 'Рок', params: { tag_exact: 'rock' } },
    { label: 'Рэп', params: { tag: 'hiphop' } },
    { label: 'Электроника', params: { tag: 'electronic' } },
    { label: 'Lo-Fi', params: { tag: 'lofi' } },
    { label: 'Джаз', params: { tag: 'jazz' } },
    { label: 'Ретро', params: { tag: 'retro' } },
    { label: 'Релакс', params: { tag: 'chillout' } },
    { label: 'Танцевальная', params: { tag: 'dance' } }
  ];

  let mirrorIdx = 0;

  function toTrack(s) {
    return {
      id: 'radio_' + s.id,
      kind: 'radio',
      name: s.name || 'Радиостанция',
      artist: s.country ? s.country + (s.tags ? ' • ' + String(s.tags).split(',')[0].slice(0, 24) : '') : (s.tags ? String(s.tags).split(',')[0] : 'Интернет-радио'),
      album: 'Радио',
      url: s.url,
      favicon: s.favicon || '',
      coverColor: Tempo.meta.colorFor(s.name || 'radio'),
      duration: 0,
      bitrate: s.bitrate || 0,
      tags: s.tags || '',
      country: s.country || '',
      sourceLabel: 'Радио' + (s.bitrate ? ' • ' + s.bitrate + ' kbps' : ''),
      addedAt: Date.now(),
      favorite: false,
      rate: 1,
      preservePitch: true
    };
  }

  async function fetchJson(path) {
    let lastErr = null;
    for (let attempt = 0; attempt < MIRRORS.length; attempt++) {
      const base = MIRRORS[(mirrorIdx + attempt) % MIRRORS.length];
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 9000);
        const res = await fetch(base + path, {
          signal: ctrl.signal,
          headers: { 'Accept': 'application/json' }
        });
        clearTimeout(timer);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        mirrorIdx = (mirrorIdx + attempt) % MIRRORS.length;
        return await res.json();
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('radio api unavailable');
  }

  Tempo.radio = {
    GENRES,
    toTrack,
    builtinAll() {
      const seen = new Set();
      const out = [];
      BUILTIN.ru.concat(BUILTIN.world).forEach((s) => {
        if (!seen.has(s.id)) { seen.add(s.id); out.push(toTrack(s)); }
      });
      return out;
    },
    builtinRu() { return BUILTIN.ru.map(toTrack); },
    builtinWorld() { return BUILTIN.world.map(toTrack); },
    async search(opts) {
      opts = opts || {};
      const p = new URLSearchParams();
      p.set('hidebroken', 'true');
      p.set('is_https', 'true');
      p.set('order', opts.order || 'votes');
      p.set('reverse', 'true');
      p.set('limit', String(opts.limit || 40));
      if (opts.name) p.set('name', opts.name);
      if (opts.tag) p.set('tag', opts.tag);
      if (opts.tag_exact) p.set('tag_exact', opts.tag_exact);
      if (opts.countrycode) p.set('countrycode', opts.countrycode);
      const rows = await fetchJson('/json/stations/search?' + p.toString());
      return (rows || []).filter((s) => s.url_resolved || s.url).map((s) => toTrack({
        id: s.stationuuid,
        name: (s.name || '').trim(),
        url: s.url_resolved || s.url,
        favicon: s.favicon || '',
        country: s.country || '',
        tags: s.tags || '',
        bitrate: s.bitrate || 0
      }));
    },
    click(stationUuid) {
      try {
        fetch(MIRRORS[mirrorIdx] + '/json/url/' + encodeURIComponent(stationUuid)).catch(() => {});
      } catch (e) {}
    }
  };
})();
