/* Entry point: boots the app and wires menu, backup/restore, install and offline support. */
import { S, load, save, commit, onChange, replaceState, readUnreadable } from './state.js';
import { setLang, t } from './i18n.js';
import { $, $$, esc, toast, initDom, closeSheets, withBusy } from './dom.js';
import { openLayer, closeLayer } from './nav.js';
import { applyTheme, initTheme, updatePreview } from './theme.js';
import { renderAll, initUi, openPane, onPaneChange, shoppingCsvText, pantryCsvText } from './ui.js';
import { buildBackup, parseBackup, backupCounts, mergeBackup, summarizeRestore } from './logic.js';

/* Shared with service-worker.js: where a backup shared into the app is stored until the app reads it. */
const CACHE_NAME = 'mealprep-offline';
const SHARE_KEY = './__share-import__';

/* ---------- menu ---------- */

const menu = $('#menu'), menuBack = $('#menuBack');
function hideMenu() { menu.classList.add('hide'); menuBack.classList.add('hide'); document.body.classList.remove('overlayOpen'); }
function openMenu() {
  menu.classList.remove('hide'); menuBack.classList.remove('hide'); document.body.classList.add('overlayOpen');
  openLayer('menu', hideMenu);
}
function closeMenu() { closeLayer('menu'); hideMenu(); }

function initMenu() {
  $('#burger').onclick = () => (menu.classList.contains('hide') ? openMenu() : closeMenu());
  menuBack.onclick = closeMenu;
  $('#menuClose').onclick = closeMenu;
  menu.addEventListener('click', (e) => { if (e.target.closest('button')) setTimeout(closeMenu, 0); });
  $('#helpBtn').onclick = () => openPane('help');
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeMenu(); closeSheets(); }
  });
  const toggleLang = () => { S.lang = S.lang === 'es' ? 'en' : 'es'; setLang(S.lang); commit(); };
  $('#languageMenuBtn').onclick = toggleLang;
  $('#quickLang').onclick = toggleLang;
  $('#printShop').onclick = () => window.print();
}

/* ---------- backup and restore ---------- */

let pendingBackup = null;
let restoreMode = 'replace';   // 'replace' (default) or 'merge'

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => new Date().toISOString().slice(0, 10);
const backupName = () => `MealPrepPlanner_${stamp()}.json`;
const backupText = () => JSON.stringify(buildBackup(S), null, 2);

/** Fills the restore dialog for the chosen mode: what it will add, change or remove. */
function previewRestore() {
  const incoming = pendingBackup.state;
  const next = restoreMode === 'merge' ? mergeBackup(S, incoming) : incoming;
  const sum = summarizeRestore(S, next);
  const line = (key, s) => `<li>${esc(t('backup.sumLine', { label: t(key), added: s.added, changed: s.changed, removed: s.removed }))}</li>`;
  const c = backupCounts(pendingBackup.state), at = pendingBackup.meta.exportedAt;
  $('#backupSummary').innerHTML =
    `<p><strong>${esc(t('backup.date'))}:</strong> ${esc(at ? new Date(at).toLocaleString() : t('backup.unknownDate'))}</p>` +
    `<p><strong>${esc(t('backup.ingredients'))}:</strong> ${c.ingredients}<br>` +
    `<strong>${esc(t('backup.recipes'))}:</strong> ${c.recipes}<br>` +
    `<strong>${esc(t('backup.meals'))}:</strong> ${c.meals}<br>` +
    `<strong>${esc(t('backup.essentials'))}:</strong> ${c.essentials}</p>` +
    `<h4>${esc(t('backup.sumTitle'))}</h4><ul class="restoreSummary">` +
    line('backup.sum.saved', sum.saved) + line('backup.sum.plan', sum.plan) +
    line('backup.sum.ingredients', sum.ingredients) + line('backup.sum.essentials', sum.essentials) +
    `<li>${esc(t('backup.sumPantry', { changed: sum.pantry.changed }))}</li></ul>` +
    `<p class="meta" style="white-space:normal">${esc(t(restoreMode === 'merge' ? 'backup.keepsWeek' : 'backup.replaceWeek'))}</p>` +
    (pendingBackup.meta.legacy ? `<p class="meta" style="white-space:normal">${esc(t('backup.older'))}</p>` : '');
}

/** Parses a backup (throws when it is not one) and opens the restore dialog on it. */
function offerRestore(raw) {
  pendingBackup = null;
  pendingBackup = parseBackup(raw, S);
  restoreMode = 'replace';
  document.querySelector('input[name="restoreMode"][value="replace"]').checked = true;
  previewRestore();
  $('#backupPreview').showModal();
}

function initBackup() {
  $('#exp').onclick = (e) => withBusy(e.currentTarget, t('busy.working'), () => {
    download(backupName(), backupText(), 'application/json');
    S.lastBackup = new Date().toISOString();
    commit();
    toast(t('backup.downloaded'));
  });
  $('#shareBackup').onclick = async () => {
    const file = new File([backupText()], backupName(), { type: 'application/json' });
    try {
      await navigator.share({ files: [file], title: t('app.name') });
      S.lastBackup = new Date().toISOString();
      commit();
    } catch (err) {
      if (err?.name !== 'AbortError') toast(t('backup.shareFailed'), 4000);
    }
  };
  if (navigator.canShare?.({ files: [new File([''], 'backup.json', { type: 'application/json' })] })) {
    $('#shareBackup').classList.remove('hide');
  }
  const exportCsv = (button, name, text) => withBusy(button, t('busy.working'), () => {
    download(name, '﻿' + text, 'text/csv;charset=utf-8');   // BOM so Excel reads accents
    toast(t('backup.csvDone'));
  });
  $('#expShopCsv').onclick = (e) => exportCsv(e.currentTarget, `ShoppingList_${stamp()}.csv`, shoppingCsvText());
  $('#expPantryCsv').onclick = (e) => exportCsv(e.currentTarget, `Pantry_${stamp()}.csv`, pantryCsvText());
  $('#downloadUnreadable').onclick = () => {
    const raw = readUnreadable();
    if (raw) download(`MealPrepPlanner_unreadable_${stamp()}.txt`, raw, 'text/plain');
  };
  $('#restoreBtn').onclick = () => $('#imp').click();

  $('#imp').onchange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      offerRestore(JSON.parse(await file.text()));
    } catch {
      pendingBackup = null;
      toast(t('backup.invalid'), 4000);
    }
  };
  $$('input[name="restoreMode"]').forEach((r) => {
    r.onchange = () => { restoreMode = r.value; if (pendingBackup) previewRestore(); };
  });
  $('#backupCancel').onclick = () => { pendingBackup = null; $('#backupPreview').close(); };
  $('#backupRestore').onclick = (e) => withBusy(e.currentTarget, t('busy.working'), () => {
    if (!pendingBackup) return;
    const snapshot = structuredClone(S);
    const lastBackup = S.lastBackup;   // this device's own backup date is never replaced
    try {
      const next = restoreMode === 'merge' ? mergeBackup(S, pendingBackup.state) : pendingBackup.state;
      if (lastBackup) next.lastBackup = lastBackup; else delete next.lastBackup;
      replaceState(next);
      setLang(S.lang);
      applyTheme();
      renderAll();
      save();
      toast(t(restoreMode === 'merge' ? 'backup.merged' : 'backup.restored'));
    } catch {
      replaceState(snapshot);
      setLang(S.lang);
      applyTheme();
      renderAll();
      toast(t('backup.restoreFailed'), 4000);
    }
    pendingBackup = null;
    $('#backupPreview').close();
  });
}

/** A backup shared into the installed app (share target): the service worker stored it in the cache. */
async function receiveSharedBackup() {
  if (new URLSearchParams(location.search).get('import') !== '1') return;
  history.replaceState(null, '', './');
  if (!('caches' in window)) return;
  try {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(SHARE_KEY);
    if (!hit) return;
    await cache.delete(SHARE_KEY);
    offerRestore(JSON.parse(await hit.text()));
    toast(t('backup.received'));
  } catch {
    pendingBackup = null;
    toast(t('backup.invalid'), 4000);
  }
}

/* ---------- install, updates and offline ---------- */

function initPwa() {
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    $('#installBtn').classList.remove('hide');
  });
  $('#installBtn').onclick = async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    $('#installBtn').classList.add('hide');
  };
  // Only a page that already had a service worker has an older version to replace. The update is
  // never applied by itself: the user chooses when to reload, because data entry may be in progress.
  const hadController = !!navigator.serviceWorker?.controller;
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (!hadController) return;
    toast(t('pwa.updated'), 15000, { label: t('pwa.reload'), onClick: () => location.reload() });
  });
  const register = () => navigator.serviceWorker.register('./service-worker.js')
    .catch((err) => console.warn('Offline support unavailable:', err.message));
  if ('serviceWorker' in navigator) {
    if (document.readyState === 'complete') register(); else window.addEventListener('load', register);
  }
}

/* Storage: tell the user whether the browser has agreed to keep the data. */
async function showStorageStatus() {
  const asked = await navigator.storage?.persist?.().catch(() => false);
  const kept = asked || (await navigator.storage?.persisted?.().catch(() => false));
  $('#persistInfo').textContent = t(kept ? 'storage.persisted' : 'storage.notPersisted');
}

/* ---------- keep the screen on while shopping or cooking ---------- */

const WAKE_PANES = ['plan', 'shop'];
let wantWake = false, wakeLock = null, visiblePane = 'week';

function releaseWake() {
  const lock = wakeLock;
  wakeLock = null;
  lock?.release().catch(() => {});
}

async function syncWake() {
  const should = wantWake && WAKE_PANES.includes(visiblePane) && document.visibilityState === 'visible';
  if (!should) return releaseWake();
  if (wakeLock || !('wakeLock' in navigator)) return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    wakeLock = lock;
  } catch { /* not allowed right now (for example, the page is in the background) */ }
}

function initWake() {
  const boxes = $$('.keepAwake');
  if (!('wakeLock' in navigator)) return;
  $$('.wakeToggle').forEach((el) => el.classList.remove('hide'));
  boxes.forEach((box) => {
    box.onchange = () => {
      wantWake = box.checked;
      boxes.forEach((other) => { other.checked = wantWake; });
      syncWake();
    };
  });
  // Changing pane releases the lock; it is taken again only on Meals and Shopping.
  onPaneChange((id) => { visiblePane = id; releaseWake(); syncWake(); });
  document.addEventListener('visibilitychange', syncWake);
}

/* ---------- boot ---------- */

const status = load();
setLang(S.lang);
// First launch on a device that prefers dark mode starts with the dark preset.
if (status === 'empty' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
  S.theme = 'espresso';
  save();
}
initDom();
initTheme();
initUi();
initMenu();
initBackup();
initPwa();
initWake();
onChange(() => { renderAll(); updatePreview(); });
applyTheme();
renderAll();
if (status === 'upgraded') save();
if (status === 'unreadable') toast(t('data.unreadable'), 7000);
$('#downloadUnreadable').classList.toggle('hide', !readUnreadable());
showStorageStatus();
receiveSharedBackup();

// Launcher shortcuts open a pane directly: ./index.html?pane=shop, ?pane=pantry or ?pane=plan.
const PANE_SHORTCUTS = ['shop', 'pantry', 'plan'];
const requestedPane = new URLSearchParams(location.search).get('pane');
if (PANE_SHORTCUTS.includes(requestedPane)) {
  openPane(requestedPane);
  history.replaceState(null, '', './');
}
