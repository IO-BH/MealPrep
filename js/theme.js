/* Theme engine: presets come from CSS; custom themes derive readable colors from two inputs. */
import { S, save } from './state.js';
import { $, $$, toast, openSheet } from './dom.js';
import { t } from './i18n.js';

const hexRgb = (h) => {
  h = h.replace('#', '');
  if (h.length === 3) h = [...h].map((x) => x + x).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const lum = (h) => {
  const c = hexRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const mix = (a, b, k) => {
  const x = hexRgb(a), y = hexRgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
};
const contrast = (a, b) => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const bestText = (bg) => (contrast(bg, '#172019') >= contrast(bg, '#ffffff') ? '#172019' : '#ffffff');
const ensureText = (bg, preferred, min = 4.5) => (contrast(bg, preferred) >= min ? preferred : bestText(bg));
const cssHex = (name, fallback) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
};

const OVERRIDES = ['--bg', '--card', '--ink', '--muted', '--line', '--a', '--soft', '--success', '--warning',
  '--warning-bg', '--danger', '--on-primary', '--on-secondary', '--on-danger', '--on-success', '--focus',
  '--disabled-bg', '--disabled-text'];

function setCustomVars(primary, secondary, mode) {
  const dark = mode === 'dark', r = document.documentElement.style;
  const bg = dark ? mix(primary, '#000000', 0.78) : mix(secondary, '#ffffff', 0.82);
  const card = dark ? mix(primary, '#000000', 0.64) : mix(secondary, '#ffffff', 0.94);
  const ink = bestText(bg);
  const muted = ensureText(bg, dark ? mix(ink, bg, 0.28) : mix(ink, bg, 0.38));
  const line = dark ? mix(card, '#ffffff', 0.24) : mix(card, '#000000', 0.2);
  const vars = {
    '--bg': bg, '--card': card, '--ink': ink, '--muted': muted, '--line': line, '--a': primary, '--soft': secondary,
    '--success': dark ? '#78c98b' : '#2e7d32', '--warning': dark ? '#ffd27a' : '#7a4d00',
    '--warning-bg': dark ? '#3a2d00' : '#fff0c7', '--danger': dark ? '#ff8a93' : '#aa3340',
  };
  for (const [k, v] of Object.entries(vars)) r.setProperty(k, v);
}

function applySemanticTokens() {
  const p = cssHex('--a', '#cd623c'), sec = cssHex('--soft', '#f5dfcd'), danger = cssHex('--danger', '#aa3340');
  const success = cssHex('--success', '#2e7d32'), bg = cssHex('--bg', '#ffffff'), card = cssHex('--card', '#ffffff');
  const ink = cssHex('--ink', '#172019'), r = document.documentElement.style;
  const disabled = mix(card, ink, 0.14);
  r.setProperty('--on-primary', bestText(p));
  r.setProperty('--on-secondary', ensureText(sec, ink));
  r.setProperty('--on-danger', bestText(danger));
  r.setProperty('--on-success', bestText(success));
  r.setProperty('--focus', contrast(bg, '#005fcc') >= 3 ? '#005fcc' : bestText(bg));
  r.setProperty('--disabled-bg', disabled);
  r.setProperty('--disabled-text', ensureText(disabled, ink));
}

export function updatePreview() {
  const p = $('#customPrimary').value, s2 = $('#customSecondary').value;
  const onP = bestText(p), onS = bestText(s2), box = $('#themePreview');
  box.style.background = s2;
  box.style.setProperty('--preview-text', onS);
  box.style.setProperty('--preview-muted', onS);
  box.style.setProperty('--preview-button-text', onP);
  box.querySelector('button').style.background = p;
  $('#contrastStatus').innerHTML =
    `<strong>${t('theme.contrast')}</strong>` +
    `<span class="contrastPass">${t('theme.primary', { ratio: contrast(p, onP).toFixed(1) })}</span><br>` +
    `<span class="contrastPass">${t('theme.secondary', { ratio: contrast(s2, onS).toFixed(1) })}</span><br>` +
    `<span class="contrastAdjusted">${t('theme.auto')}</span>`;
}

/** Applies S.theme to the page. Safe to call any time. */
export function applyTheme() {
  const root = document.documentElement;
  OVERRIDES.forEach((v) => root.style.removeProperty(v));
  const custom = S.theme === 'custom' && S.customTheme;
  if (custom) {
    root.dataset.theme = '';
    setCustomVars(S.customTheme.primary, S.customTheme.secondary, S.customTheme.mode);
  } else {
    root.dataset.theme = S.theme === 'sunset' ? '' : S.theme;
  }
  applySemanticTokens();
  const primary = cssHex('--a', '#cd623c');
  $('#themeMeta').content = primary;
  $('#customPrimary').value = custom ? S.customTheme.primary : primary;
  $('#customSecondary').value = custom ? S.customTheme.secondary : cssHex('--soft', '#f5dfcd');
  $$('[data-theme]').forEach((b) => b.classList.toggle('on', b.dataset.theme === S.theme));
  updatePreview();
}

export function initTheme() {
  $('#themeMenuBtn').addEventListener('click', () => openSheet('themeSheet'));
  $$('#themeSheet [data-theme]').forEach((b) => b.addEventListener('click', () => {
    S.theme = b.dataset.theme;
    applyTheme();
    save();
    toast(t('theme.selected', { name: b.textContent.trim() }));
  }));
  const useCustom = (mode) => {
    S.customTheme = { primary: $('#customPrimary').value, secondary: $('#customSecondary').value, mode };
    S.theme = 'custom';
    applyTheme();
    save();
    toast(t('theme.customApplied'));
  };
  $('#customLight').onclick = () => useCustom('light');
  $('#customDark').onclick = () => useCustom('dark');
  $('#customPrimary').oninput = $('#customSecondary').oninput = updatePreview;
}
