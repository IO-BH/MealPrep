/* Entry point: boots the app and wires menu, backup/restore, install and offline support. */
import { S, load, save, commit, onChange, replaceState, readUnreadable } from './state.js';
import { setLang, t } from './i18n.js';
import { $, esc, toast, initDom, closeSheets } from './dom.js';
import { applyTheme, initTheme, updatePreview } from './theme.js';
import { renderAll, initUi, openPane } from './ui.js';
import { buildBackup, parseBackup, backupCounts } from './logic.js';

/* ---------- menu ---------- */

const menu = $('#menu'), menuBack = $('#menuBack');
function openMenu() { menu.classList.remove('hide'); menuBack.classList.remove('hide'); document.body.classList.add('overlayOpen'); }
function closeMenu() { menu.classList.add('hide'); menuBack.classList.add('hide'); document.body.classList.remove('overlayOpen'); }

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
}

/* ---------- backup and restore ---------- */

let pendingBackup = null;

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

function initBackup() {
  const stamp = () => new Date().toISOString().slice(0, 10);
  $('#exp').onclick = () => {
    download(`MealPrepPlanner_${stamp()}.json`, JSON.stringify(buildBackup(S), null, 2), 'application/json');
    toast(t('backup.downloaded'));
  };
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
      pendingBackup = parseBackup(JSON.parse(await file.text()), S);
    } catch {
      pendingBackup = null;
      return toast(t('backup.invalid'), 4000);
    }
    const c = backupCounts(pendingBackup.state), at = pendingBackup.meta.exportedAt;
    $('#backupSummary').innerHTML =
      `<p><strong>${esc(t('backup.date'))}:</strong> ${esc(at ? new Date(at).toLocaleString() : t('backup.unknownDate'))}</p>` +
      `<p><strong>${esc(t('backup.ingredients'))}:</strong> ${c.ingredients}<br>` +
      `<strong>${esc(t('backup.recipes'))}:</strong> ${c.recipes}<br>` +
      `<strong>${esc(t('backup.meals'))}:</strong> ${c.meals}<br>` +
      `<strong>${esc(t('backup.essentials'))}:</strong> ${c.essentials}</p>` +
      (pendingBackup.meta.legacy ? `<p class="meta" style="white-space:normal">${esc(t('backup.older'))}</p>` : '');
    $('#backupPreview').showModal();
  };
  $('#backupCancel').onclick = () => { pendingBackup = null; $('#backupPreview').close(); };
  $('#backupRestore').onclick = () => {
    if (!pendingBackup) return;
    const snapshot = structuredClone(S);
    try {
      replaceState(pendingBackup.state);
      setLang(S.lang);
      applyTheme();
      renderAll();
      save();
      toast(t('backup.restored'));
    } catch {
      replaceState(snapshot);
      setLang(S.lang);
      applyTheme();
      renderAll();
      toast(t('backup.restoreFailed'), 4000);
    }
    pendingBackup = null;
    $('#backupPreview').close();
  };
}

/* ---------- install and offline ---------- */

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
  const register = () => navigator.serviceWorker.register('./service-worker.js')
    .catch((err) => console.warn('Offline support unavailable:', err.message));
  if ('serviceWorker' in navigator) {
    if (document.readyState === 'complete') register(); else window.addEventListener('load', register);
  }
}

/* ---------- boot ---------- */

const status = load();
setLang(S.lang);
initDom();
initTheme();
initUi();
initMenu();
initBackup();
initPwa();
onChange(() => { renderAll(); updatePreview(); });
applyTheme();
renderAll();
if (status === 'upgraded') save();
if (status === 'unreadable') toast(t('data.unreadable'), 7000);
$('#downloadUnreadable').classList.toggle('hide', !readUnreadable());
navigator.storage?.persist?.().catch(() => {});
