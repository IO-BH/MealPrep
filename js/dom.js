/* Small DOM helpers: selectors, escaping, toast, sheets, and the confirm dialog. */
import { t } from './i18n.js';

export const $ = (q, root = document) => root.querySelector(q);
export const $$ = (q, root = document) => [...root.querySelectorAll(q)];

export const esc = (x) =>
  String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let toastTimer;
export function toast(message, ms = 2200) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), ms);
}

/* Sheets are the .back overlays. Some of them hide the bottom navigation while open. */
const BODY_CLASS = { ingSheet: 'editorOpen', themeSheet: 'themeOpen', essentialSheet: 'essentialOpen' };

function syncBodyClasses() {
  for (const [id, cls] of Object.entries(BODY_CLASS)) {
    document.body.classList.toggle(cls, !$('#' + id).classList.contains('hide'));
  }
}
export function openSheet(id) { $('#' + id).classList.remove('hide'); syncBodyClasses(); }
export function closeSheets() { $$('.back').forEach((x) => x.classList.add('hide')); syncBodyClasses(); }

/* Confirm dialog */
let pending = null;

export function confirmDo(title, text, onConfirm, actionLabel) {
  pending = onConfirm;
  $('#ct').textContent = title;
  $('#cx').textContent = text;
  $('#cg').textContent = actionLabel || t('common.confirm');
  $('#confirm').showModal();
}

export function initDom() {
  $$('.back').forEach((sheet) => sheet.addEventListener('click', (e) => {
    if (e.target === sheet) { sheet.classList.add('hide'); syncBodyClasses(); }
  }));
  $$('.closeSheet').forEach((b) => b.addEventListener('click', () => {
    b.closest('.back').classList.add('hide');
    syncBodyClasses();
  }));
  $('#cc').onclick = () => $('#confirm').close();
  $('#cg').onclick = () => {
    const run = pending;
    pending = null;
    $('#confirm').close();
    run?.();
  };
  $('#confirm').addEventListener('close', () => { pending = null; });
}
