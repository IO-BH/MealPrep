/* Small DOM helpers: selectors, escaping, toast, sheets, and the confirm dialog. */
import { t } from './i18n.js';
import { openLayer, closeLayer } from './nav.js';

export const $ = (q, root = document) => root.querySelector(q);
export const $$ = (q, root = document) => [...root.querySelectorAll(q)];

export const esc = (x) =>
  String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Shows a short message. With { label, onClick } it gets one button (Undo, Reload) that stays
 * clickable for longer, so the toast itself is no longer pointer-transparent.
 */
let toastTimer;
export function toast(message, ms, { label, onClick } = {}) {
  if (typeof document === 'undefined') return;   // no page (tests): nothing to show
  const el = $('#toast');
  if (!el) return;
  clearTimeout(toastTimer);
  el.replaceChildren();
  el.classList.toggle('actionable', !!onClick);
  if (onClick) {
    const text = document.createElement('span');
    text.textContent = message;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toastAction';
    button.textContent = label;
    button.onclick = () => {
      el.classList.remove('on', 'actionable');
      clearTimeout(toastTimer);
      onClick();
    };
    el.append(text, button);
  } else {
    el.textContent = message;
  }
  el.classList.add('on');
  toastTimer = setTimeout(() => el.classList.remove('on', 'actionable'), ms ?? (onClick ? 8000 : 2200));
}

/* Sheets are the .back overlays. Some of them hide the bottom navigation while open. */
const BODY_CLASS = { ingSheet: 'editorOpen', themeSheet: 'themeOpen', essentialSheet: 'essentialOpen' };

function syncBodyClasses() {
  for (const [id, cls] of Object.entries(BODY_CLASS)) {
    document.body.classList.toggle(cls, !$('#' + id).classList.contains('hide'));
  }
}

/* The element that had focus before each sheet opened. Focus goes back there on close. */
const openers = new Map();
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const focusables = (root) => $$(FOCUSABLE, root).filter((el) => el.getClientRects().length > 0);
/* The topmost open sheet is the last one in the page: sheets are fixed and stack in document order. */
const topSheet = () => $$('.back').filter((x) => !x.classList.contains('hide')).pop() || null;

/* Opening and closing go through nav.js, so the Android back button closes the sheet first. */
function hideSheet(id) {
  $('#' + id).classList.add('hide');
  syncBodyClasses();
  const opener = openers.get(id);
  openers.delete(id);
  if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
}

export function openSheet(id) {
  const sheet = $('#' + id);
  if (!openers.has(id)) openers.set(id, document.activeElement);
  sheet.classList.remove('hide');
  syncBodyClasses();
  openLayer(id, () => hideSheet(id));
  focusables(sheet)[0]?.focus({ preventScroll: true });
}
export function closeSheet(id) {
  closeLayer(id);
  hideSheet(id);
}
export function closeSheets() {
  $$('.back').forEach((x) => closeLayer(x.id));
  $$('.back').forEach((x) => { if (!x.classList.contains('hide')) hideSheet(x.id); });
  $$('.back').forEach((x) => x.classList.add('hide'));
  syncBodyClasses();
}

/* Tab stays inside the open sheet, so keyboard and TalkBack users cannot reach the page behind it. */
function trapTab(e) {
  if (e.key !== 'Tab') return;
  const sheet = topSheet();
  if (!sheet) return;
  const list = focusables(sheet);
  if (!list.length) return;
  const first = list[0], last = list[list.length - 1], inside = sheet.contains(document.activeElement);
  if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
}

/* Confirm dialog */
let pending = null, pendingCancel = null;

/** Optional { cancelLabel, onCancel } gives a second choice; plain Cancel does nothing. */
export function confirmDo(title, text, onConfirm, actionLabel, { cancelLabel, onCancel } = {}) {
  pending = onConfirm;
  pendingCancel = onCancel || null;
  $('#ct').textContent = title;
  $('#cx').textContent = text;
  $('#cg').textContent = actionLabel || t('common.confirm');
  $('#cc').textContent = cancelLabel || t('common.cancel');
  $('#confirm').showModal();
}

/* Haptic tick on check-off, cook and save. Does nothing where vibration is not available. */
export function haptic() {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(10);
  } catch { /* blocked by the browser: no feedback, no error */ }
}

/** True while a sheet, the menu or a native dialog is open. Row gestures stay off then. */
export function anyOverlayOpen() {
  if (typeof document === 'undefined') return false;
  return !!(document.querySelector('.back:not(.hide)') || document.querySelector('dialog[open]') || document.querySelector('.menu:not(.hide)'));
}

/**
 * The shared list sheet: a title and one button per action. Each action closes the sheet, then runs.
 * Used by long-press menus, so every gesture's actions also exist as buttons somewhere.
 */
export function openActionSheet(title, actions) {
  $('#actionTitle').textContent = title;
  $('#actionList').replaceChildren(...actions.map(({ label, onClick }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice';
    b.textContent = label;
    b.onclick = () => { closeSheet('actionSheet'); onClick(); };
    return b;
  }));
  openSheet('actionSheet');
}

/** Runs fn with the button disabled and showing busyLabel. The page paints first, so the label is seen. */
export async function withBusy(button, busyLabel, fn) {
  const original = button.textContent, wasDisabled = button.disabled;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = busyLabel;
  await new Promise((resolve) => setTimeout(resolve, 30));
  try {
    return await fn();
  } finally {
    button.disabled = wasDisabled;
    button.removeAttribute('aria-busy');
    button.textContent = original;
  }
}

export function initDom() {
  $$('.back').forEach((sheet) => sheet.addEventListener('click', (e) => {
    if (e.target === sheet) closeSheet(sheet.id);
  }));
  $$('.closeSheet').forEach((b) => b.addEventListener('click', () => closeSheet(b.closest('.back').id)));
  document.addEventListener('keydown', trapTab);
  $('#cc').onclick = () => {
    const alt = pendingCancel;
    pendingCancel = null;
    $('#confirm').close();
    alt?.();
  };
  $('#cg').onclick = () => {
    const run = pending;
    pending = null;
    $('#confirm').close();
    run?.();
  };
  $('#confirm').addEventListener('close', () => { pending = null; pendingCancel = null; });
}
