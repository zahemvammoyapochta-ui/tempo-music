(function () {
  'use strict';
  window.Tempo = window.Tempo || {};

  const EQ_PRESETS = [
    { id: 'flat', name: 'Плоский', eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    { id: 'bass', name: 'Бас-буст', eq: [7, 6, 5, 3, 1, 0, 1, 2, 3, 3] },
    { id: 'superbass', name: 'Супер бас', eq: [11, 10, 8, 5, 2, 0, 1, 2, 3, 4] },
    { id: 'pop', name: 'Поп', eq: [-1, 2, 4, 4, 2, -1, -2, 1, 2, 2] },
    { id: 'rock', name: 'Рок', eq: [6, 5, 3, 1, -2, 1, 4, 6, 7, 7] },
    { id: 'hiphop', name: 'Хип-хоп', eq: [8, 7, 5, 3, -1, 2, 3, 4, 5, 5] },
    { id: 'edm', name: 'Электроника', eq: [6, 5, 2, 0, -2, 2, 4, 5, 6, 6] },
    { id: 'lofi', name: 'Lo-Fi', eq: [3, 3, 2, 1, 2, 0, -3, -6, -8, -10] },
    { id: 'vocal', name: 'Вокал', eq: [-3, -2, -1, 2, 4, 5, 5, 3, 1, 0] },
    { id: 'metal', name: 'Металл', eq: [7, 6, 3, 1, 0, 1, 4, 7, 8, 8] },
    { id: 'bright', name: 'Яркий', eq: [0, 0, 0, -1, 1, 2, 4, 5, 6, 6] }
  ];

  const MOOD_PRESETS = [
    { id: 'original', name: 'Оригинал', desc: '1.0×, чистый звук', rate: 1, pitch: true, reverb: 0, bassBoost: 0, reverbType: 'room', eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preamp: 0 },
    { id: 'spedup', name: 'Sped Up', desc: '1.25×, ровный тон', rate: 1.25, pitch: true, reverb: 10, bassBoost: 3, reverbType: 'hall', eq: [3, 3, 2, 1, 0, 1, 2, 3, 4, 3], preamp: 0 },
    { id: 'nightcore', name: 'Nightcore', desc: '1.32×, высокий тон', rate: 1.32, pitch: false, reverb: 8, bassBoost: 3, reverbType: 'hall', eq: [2, 2, 1, 0, 1, 3, 4, 4, 3, 2], preamp: 0 },
    { id: 'slowed', name: 'Slowed', desc: '0.82×, низкий тон', rate: 0.82, pitch: false, reverb: 22, bassBoost: 4, reverbType: 'hall', eq: [4, 4, 2, 0, -1, 0, 1, 2, 2, 1], preamp: 0 },
    { id: 'slowedreverb', name: 'Slowed+Reverb', desc: '0.75× + собор', rate: 0.75, pitch: false, reverb: 54, bassBoost: 5, reverbType: 'cathedral', eq: [5, 5, 3, 1, 0, -1, 1, 2, 2, 1], preamp: 1 },
    { id: 'vaporwave', name: 'Vaporwave', desc: '0.68×, Lo-Fi', rate: 0.68, pitch: false, reverb: 32, bassBoost: 6, reverbType: 'cosmos', eq: [3, 3, 2, 1, 2, 0, -3, -6, -8, -10], preamp: 0 },
    { id: 'gym', name: 'Мощный бас', desc: '1.1×, бас 10 дБ', rate: 1.1, pitch: true, reverb: 5, bassBoost: 10, reverbType: 'room', eq: [8, 8, 6, 3, 1, 0, 2, 3, 3, 3], preamp: -1 },
    { id: 'podcast', name: 'Подкаст', desc: '1.5×, чёткий голос', rate: 1.5, pitch: true, reverb: 0, bassBoost: 0, reverbType: 'room', eq: [-3, -2, -1, 2, 4, 5, 5, 3, 1, 0], preamp: 1 }
  ];

  const THEMES = [
    { id: 'dark', name: 'Тёмная', bg: '#0E0C1A', card: '#1F1A38', text: '#F5F4FF', sub: 'rgba(235,232,255,0.6)' },
    { id: 'amoled', name: 'AMOLED Чёрная', bg: '#000000', card: '#101016', text: '#FFFFFF', sub: 'rgba(255,255,255,0.58)' },
    { id: 'light', name: 'Светлая', bg: '#F3F4F9', card: '#FFFFFF', text: '#16142B', sub: 'rgba(22,20,43,0.55)' },
    { id: 'sunset', name: 'Закат', bg: '#1D0C1B', card: '#341633', text: '#FFF1F6', sub: 'rgba(255,220,233,0.6)' },
    { id: 'ocean', name: 'Океан', bg: '#041626', card: '#0B2C47', text: '#ECF8FF', sub: 'rgba(200,236,255,0.6)' },
    { id: 'forest', name: 'Лес', bg: '#081A14', card: '#113326', text: '#ECFFF6', sub: 'rgba(205,245,225,0.6)' },
    { id: 'pastel', name: 'Пастель', bg: '#F7F0FA', card: '#FFFFFF', text: '#332243', sub: 'rgba(51,34,67,0.55)' },
    { id: 'cyberpunk', name: 'Киберпанк', bg: '#07080F', card: '#101728', text: '#DFFFFB', sub: 'rgba(0,240,255,0.75)' },
    { id: 'coffee', name: 'Кофе', bg: '#1A120C', card: '#2C1E14', text: '#F7EBDC', sub: 'rgba(240,215,185,0.6)' }
  ];

  const ACCENTS = ['#7C5CFF', '#FF3B7F', '#FF6B2C', '#F5B800', '#34D399', '#10B981', '#06B6D4', '#3B82F6', '#EC4899', '#A855F7', '#FF5C5C', '#E2E8F0'];

  const EQ_FREQ_LABELS = ['32', '64', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'];

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function hexToRgb(hex) {
    let h = String(hex || '#7C5CFF').replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    if (isNaN(n)) return { r: 124, g: 92, b: 255 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgba(hex, a) {
    const c = hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
  }

  function shadeHex(hex, amt) {
    const c = hexToRgb(hex);
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    const r = clamp(amt >= 0 ? c.r + (255 - c.r) * amt : c.r * (1 + amt));
    const g = clamp(amt >= 0 ? c.g + (255 - c.g) * amt : c.g * (1 + amt));
    const b = clamp(amt >= 0 ? c.b + (255 - c.b) * amt : c.b * (1 + amt));
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function contrastText(hex) {
    const c = hexToRgb(hex);
    const lum = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
    return lum > 0.62 ? '#151223' : '#ffffff';
  }

  function isDarkTheme(id) {
    return ['light', 'pastel'].indexOf(id) === -1;
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function switchHtml(id, checked, label, desc) {
    return '<div class="setting-row">' +
      '<div style="min-width:0;flex:1"><div class="setting-label">' + esc(label) + '</div>' +
      (desc ? '<div class="setting-desc">' + esc(desc) + '</div>' : '') + '</div>' +
      '<label class="switch"><input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') + '><span class="sw-track"></span></label>' +
      '</div>';
  }

  function sliderHtml(id, label, min, max, step, value, valLabel) {
    return '<div class="slider-row">' +
      '<div class="slider-head"><span>' + esc(label) + '</span><span class="slider-val" id="' + id + '-val">' + esc(valLabel) + '</span></div>' +
      '<input type="range" class="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '">' +
      '</div>';
  }

  function rateLabel(r) {
    const n = Math.round(Number(r) * 100) / 100;
    return (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '')) + '×';
  }

  function eqActivePresetName(eq, eqEnabled) {
    if (!eqEnabled) return 'Выкл';
    for (const p of EQ_PRESETS) {
      if (p.eq.every((v, i) => Math.abs(v - (eq[i] || 0)) < 0.05)) return p.name;
    }
    return 'Свой';
  }

  Tempo.ui = {
    EQ_PRESETS,
    MOOD_PRESETS,
    THEMES,
    ACCENTS,
    EQ_FREQ_LABELS,
    esc,
    hexToRgb,
    rgba,
    shadeHex,
    contrastText,
    isDarkTheme,
    uid,
    switchHtml,
    sliderHtml,
    rateLabel,
    eqActivePresetName
  };
})();
