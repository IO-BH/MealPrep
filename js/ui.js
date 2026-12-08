/*
 * Views and interaction. Reads state, renders it, and routes user actions to the
 * operations in logic.js. State changes always go through commit() in state.js.
 */
import { S, commit, save, saveHealthy } from './state.js';
import {
  TYPES, DAYS, SLOTS, ESSENTIAL_TYPE, fmt, lc, ofType, veggies, byId,
  mealTitle, mealMeta, isBlankMeal, newMeal, duplicateMeal, saveMealAsRecipe, addSavedToPlan,
  savedFilterCandidates, filterSaved, activePortions, openMeals, activeMeals, isActiveMeal,
  distributePortions, shoppingRows, sortShoppingRows, packText, applyCook, receivePurchases,
  pantryStep, setStock, ingredientRefCount, upsertIngredient, deleteIngredient,
  addEssential, removeEssential, stockInPacks, bestByStatus, unitFamily, pkgSizeInIngredientUnit,
  cleanConv, cleanDate, uid, findByBarcode, parseQuickAdd, loadStarter,
  storeNames, categoryOrder, moveCategory, sortForStore, shoppingTotal,
  uncookMeal, uncookMeals, newWeekCounts, startNewWeek, allPlannedCooked, isLow, backupAge,
  shoppingCsv, pantryCsv, snapshotState, restoreSnapshot, searchAll, pushRecent, saveStatus,
  useSoon, suggestFromPantry, recordWaste, wasteSummary, pantrySort, varietyWarnings, surprisePlan,
  copyLastWeek, saveTemplate, renameTemplate, deleteTemplate, applyTemplate, cookHistoryLine,
  VARIETY_MIN, VARIETY_MAX,
} from './logic.js';
import { $, $$, esc, toast, confirmDo, openSheet, closeSheet, closeSheets, haptic, openActionSheet } from './dom.js';
import { t, tn, tl, typeLabel, applyStatic, autoWords } from './i18n.js';
import { openPicker, initPicker, LONG_LIST } from './picker.js';
import { initNav, enterPane, leavePane } from './nav.js';
import { starterIngredients } from './starter.js';
import { canScan, scanBarcode } from './scan.js';
import { bindGestures } from './gestures.js';

/* ---------- UI preferences (mealprep.ui): recent searches and dismissed hints. Never in backups. ---------- */

const UI_KEY = 'mealprep.ui';
let prefs = { recent: [], hints: {} };

function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(UI_KEY) || '{}');
    prefs = { recent: Array.isArray(raw.recent) ? raw.recent : [], hints: raw.hints && typeof raw.hints === 'object' ? raw.hints : {} };
  } catch { /* unreadable preferences: start clean; nothing in the data is affected */ }
}

function savePrefs() {
  try { localStorage.setItem(UI_KEY, JSON.stringify(prefs)); } catch { /* storage blocked: preferences are per visit */ }
}

/* The one-line gesture hint shown on each screen that has gestures, until dismissed. */
const HINT_PANES = { plan: 'hint.plan', pantry: 'hint.pantry', shop: 'hint.shop' };
/* The + button appears on the four main screens only. */
const FAB_PANES = ['week', 'plan', 'pantry', 'shop'];

/* ---------- view state (not saved) ---------- */

let pane = 'week';
let ingSort = 'name', ingFilter = '', shopSort = 'category';
let inStore = '';   // the store shown in the in-store sheet; '' means no store set
let savedFilter = 'All';
let pantryFilter = 'all';
/* The backup reminder can be dismissed for this page visit. It comes back on the next launch. */
let reminderDismissed = false;
const have = new Set();
let editingId = null, packageDraft = [], convDraft = null, editingStock = 0;
/* Called with (newId, name) when the editor was opened from a meal and saved. Reset on every open. */
let pendingAfter = null;
/* New ingredients open as quick add (name, type, amount, unit); the rest is behind "More options". */
let advancedOpen = true;
const MEAL_TYPE = { protein: 'Protein', carb: 'Carb', style: 'Style', dressings: 'Dressing', cold: 'Cold Veggie', hot: 'Hot Veggie' };
/* S5 view state: pantry order, the meals a variety chip points at, and the ingredient a discard is for. */
let pantrySortMode = 'category';
let varietyHl = [];
let discardId = null;

const PANE_TITLES = { week: 'title.week', plan: 'title.plan', pantry: 'title.pantry', shop: 'title.shop', ings: 'title.ings', help: 'title.help' };
const SAVED_FILTERS = ['All', 'Favorites', 'Recent', 'Protein', 'Carb', 'Style', 'Ingredient'];
/* Unit options, grouped for the editor's select. UNITS is derived, so it stays the single source. */
const UNIT_GROUPS = [
  ['ing.unitWeight', ['g', 'kg', 'oz', 'lb']],
  ['ing.unitVolume', ['ml', 'L', 'tsp', 'tbsp', 'cup']],
  ['ing.unitCount', ['unit', 'breast']],
  ['ing.unitOther', ['serving', 'tortilla']],
];
const UNITS = UNIT_GROUPS.flatMap(([, units]) => units);
const CUSTOM_UNIT = '__custom';
/* Single-choice lists with more than this many items open the picker instead of showing pills. */
const PILL_LIMIT = 6;
/* What each meal field chooses from. Used by the card and by the picker, so they always agree. */
const MEAL_CHOICES = {
  protein: () => ofType(S, 'Protein'),
  carb: () => ofType(S, 'Carb'),
  style: () => ofType(S, 'Style'),
  dressings: () => ofType(S, 'Dressing'),
  cold: () => veggies(S, 'Cold Veggie'),
  hot: () => veggies(S, 'Hot Veggie'),
};

/* ---------- navigation and chrome ---------- */

/* Switches the visible pane. History is handled by openPane, or by the back button in nav.js. */
function showPane(id) {
  pane = id;
  // A variety highlight lasts only while Meals is on screen.
  if (id !== 'plan' && varietyHl.length) { varietyHl = []; renderMeals(); }
  $$('.pane').forEach((p) => p.classList.toggle('on', p.id === id));
  $$('.navBtn').forEach((b) => b.classList.toggle('on', b.dataset.target === id));
  window.scrollTo(0, 0);
  $('#fab').classList.toggle('hide', !FAB_PANES.includes(id));
  updateChrome();
  renderHints();
  paneListeners.forEach((fn) => fn(id));
}

/** The gesture hint for this screen, until the user dismisses it for good. */
function renderHints() {
  const key = HINT_PANES[pane];
  const show = !!key && !prefs.hints[pane];
  $('#gestureHint').classList.toggle('hide', !show);
  $('#gestureHintText').textContent = show ? t(key) : '';
}

function dismissHint() {
  prefs.hints[pane] = true;
  savePrefs();
  renderHints();
}

const paneListeners = [];
/** Calls fn(paneId) whenever the visible pane changes (used by the screen wake lock). */
export const onPaneChange = (fn) => { paneListeners.push(fn); };

/** Opens a pane from the UI. Leaving Planner adds a history entry, so back returns to Planner. */
export function openPane(id) {
  const from = pane;
  showPane(id);
  if (from === 'week' && id !== 'week') enterPane();
  if (from !== 'week' && id === 'week') leavePane();
}

function updateChrome() {
  $('#topTitle').textContent = t(PANE_TITLES[pane]);
  $('#quickLang').textContent = S.lang === 'es' ? 'ES' : 'EN';
}

export function renderAll() {
  applyStatic();
  updateChrome();
  renderWeek();
  renderMeals();
  renderPantry();
  renderShopping();
  renderExtras();
  renderWelcome();
  renderEssentials();
  renderIngredients();
  renderSortBars();
  renderBackupStatus();
  $('#varietyMenu').textContent = t('variety.menu', { n: S.settings.varietyMax });
}

/* ---------- backup status: menu line and Pantry reminder ---------- */

/** "Saved on this device · last backup 3 Dec", in the Planner and the menu. */
function renderSaveStatus() {
  const s = saveStatus(S.lastBackup, saveHealthy());
  const text = s.key === 'status.backup' ? t(s.key, { date: shortDate(s.at) }) : t(s.key);
  $('#saveStatusWeek').textContent = text;
  $('#saveStatusMenu').textContent = text;
}

/** "3 Dec" for an ISO time, in the current language. */
function shortDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(S.lang === 'es' ? 'es' : 'en', { day: 'numeric', month: 'short' });
}

function renderBackupStatus() {
  renderSaveStatus();
  const age = backupAge(S.lastBackup);
  $('#lastBackup').textContent = age == null ? t('backup.last.never')
    : age === 0 ? t('backup.last.today') : age === 1 ? t('backup.last.yesterday') : t('backup.last.days', { n: age });
  const hasData = S.ingredients.length || S.plan.length || S.saved.length;
  const due = !!hasData && (age == null || age >= 14) && !reminderDismissed;
  const box = $('#backupReminder');
  box.classList.toggle('hide', !due);
  box.innerHTML = due
    ? `<p class="meta">${esc(age == null ? t('backup.reminderNever') : t('backup.reminder', { n: age }))}</p>
       <button type="button" class="btn secondary" data-dismiss-reminder>${esc(t('backup.dismiss'))}</button>`
    : '';
}

/* ---------- weekly schedule ---------- */

/* Shown when every planned meal is cooked: the cue to start the next week. */
function renderNewWeekCard() {
  $('#newWeekCard').innerHTML = allPlannedCooked(S)
    ? `<section class="card welcome"><h2>${esc(t('newWeek.start'))}</h2><p class="meta">${esc(t('newWeek.ready'))}</p>
       <button class="btn" type="button" data-new-week>${esc(t('newWeek.action'))}</button></section>`
    : '';
}

/** Start next week, after a confirm that lists exactly what will change. Also used by the menu. */
export function startNewWeekAsk() {
  const n = newWeekCounts(S);
  confirmDo(t('newWeek.title'), t('newWeek.text', { cooked: n.removed, ticks: n.cleared, extras: n.extras }), () => {
    startNewWeek(S);
    commit();
    toast(t('newWeek.done'));
  }, t('newWeek.action'));
}

/** Planner with no meals yet: one next step, the first meal. */
function renderPlanEmpty() {
  $('#planEmpty').innerHTML = S.plan.length ? '' :
    `<section class="card welcome"><p class="meta">${esc(t('week.noMeals'))}</p>
       <button class="btn" type="button" data-next="firstMeal">${esc(t('meals.addFirst'))}</button></section>`;
}

function renderWeek() {
  renderNewWeekCard();
  renderPlanEmpty();
  const days = tl('days'), slots = tl('slots');
  let html = '<div class="schedule"><b></b>' + slots.map((x) => `<b>${esc(x)}</b>`).join('');
  DAYS.forEach((d, i) => {
    html += `<span class="day">${esc(days[i])}</span>` + SLOTS.map((s, j) =>
      `<button type="button" class="matrixBtn ${S.matrix[d][s] ? 'on' : ''}" data-day="${d}" data-slot="${s}" aria-pressed="${!!S.matrix[d][s]}">${esc(slots[j])}</button>`).join('');
  });
  $('#weekGrid').innerHTML = html + '</div>';

  const open = openMeals(S), planned = open.reduce((n, m) => n + m.servings, 0);
  $('#weekTotal').innerHTML =
    `<div><strong>${esc(tn('week.active', activePortions(S)))}</strong>` +
    `<span>${esc(t('week.planned', { n: planned, meals: open.length }))}</span></div>` +
    `<button id="distributePortions" class="btn secondary" type="button" ${open.length ? '' : 'disabled'}>${esc(t('week.distribute'))}</button>`;
  renderUseSoon();
  renderVariety();
  renderPlanTools();
}

/* ---------- meals ---------- */

function mealCard(m, i) {
  const title = isBlankMeal(m) ? t('meals.fallback', { n: i + 1 }) : mealTitle(m, autoWords());
  const info = [mealMeta(m), tn('meals.servings', m.servings),
    m.cooked ? t('meals.cooked') : m.servings === 0 ? t('meals.notCounted') : ''].filter(Boolean).join(' · ');

  const pick = (key, type) => {
    const list = MEAL_CHOICES[key](), label = esc(t('meals.' + key));
    const create = `<button type="button" class="chip" data-create="${key}" data-id="${m.id}">${esc(t('picker.new'))}</button>`;
    if (list.length > PILL_LIMIT) {
      return `<div class="field wide"><label>${label}</label>
        <button type="button" class="pickerField" data-open-pick="${key}" data-id="${m.id}" aria-haspopup="dialog">
        <span>${esc(m[key] || t('picker.choose'))}</span><span aria-hidden="true">▾</span></button></div>`;
    }
    const empty = `<span class="meta">${esc(t('meals.noneOfType', { type: typeLabel(type) }))}</span>
      <button type="button" class="btn secondary" data-create="${key}" data-id="${m.id}">${esc(t('meals.addType', { type: typeLabel(type).toLowerCase() }))}</button>`;
    return `<div class="field wide"><label>${label}</label><div class="selectorGroup" role="group" aria-label="${label}">` +
      (list.map((x) => `<button type="button" class="selectorBtn ${m[key] === x.item ? 'on' : ''}" data-pick="${key}" data-v="${esc(x.item)}" data-id="${m.id}" aria-pressed="${m[key] === x.item}">${esc(x.item)}</button>`).join('') ||
        empty) + create +
      '</div></div>';
  };
  const toggles = (key) => {
    const list = MEAL_CHOICES[key]();
    if (list.length > LONG_LIST) {
      // Long list: show what is chosen as removable pills, and open the picker for the rest.
      return m[key].map((v) => `<button type="button" class="toggle on" data-t="${key}" data-v="${esc(v)}" data-id="${m.id}" aria-pressed="true">${esc(v)}</button>`).join('') +
        `<button type="button" class="chip" data-open-multi="${key}" data-id="${m.id}" aria-haspopup="dialog">${esc(t('picker.choose'))}</button>`;
    }
    return list.map((x) =>
      `<button type="button" class="toggle ${m[key].includes(x.item) ? 'on' : ''}" data-t="${key}" data-v="${esc(x.item)}" data-id="${m.id}" aria-pressed="${m[key].includes(x.item)}">${esc(x.item)}</button>`).join('') ||
      `<span class="meta">${esc(t('meals.nothingToChoose'))}</span>`;
  };

  return `<article class="card meal swipeable ${varietyHl.includes(m.id) ? 'hl' : ''}" data-meal="${m.id}"><button class="summary" type="button" data-open="${m.id}" aria-expanded="${m.open}">
    <strong>${esc(title)}</strong><span>${m.open ? '⌃' : '⌄'}</span><small>${esc(info)}</small></button>
    <div class="body ${m.open ? '' : 'hide'}"><div class="grid">
      <div class="field wide"><label>${esc(t('meals.name'))}</label><input data-k="name" data-id="${m.id}" value="${esc(m.custom ? m.name : mealTitle(m, autoWords()))}"></div>
      ${pick('protein', 'Protein')}${pick('carb', 'Carb')}${pick('style', 'Style')}
      <div class="field wide"><label>${esc(t('meals.servingsLabel'))}</label>
        <div class="serves">
          <button type="button" class="serveBtn" data-dec="${m.id}" aria-label="${esc(t('meals.decrease'))}">−</button>
          <input class="servingInput" type="number" inputmode="numeric" min="0" step="1" value="${m.servings}" data-serv="${m.id}" aria-label="${esc(t('meals.servingsLabel'))}">
          <button type="button" class="serveBtn" data-inc="${m.id}" aria-label="${esc(t('meals.increase'))}">+</button>
          <span class="servingHint">${esc(t('meals.portions'))}</span>
        </div></div>
      <div class="field wide"><label>${esc(t('meals.dressings'))}</label><div class="toggles">${toggles('dressings')}</div></div>
      <div class="field"><label>${esc(t('meals.cold'))}</label><div class="toggles">${toggles('cold')}</div></div>
      <div class="field"><label>${esc(t('meals.hot'))}</label><div class="toggles">${toggles('hot')}</div></div>
    </div>
    <div class="actions">
      <button class="btn save" type="button" data-save="${m.id}">${esc(m.source ? t('meals.updateRecipe') : t('meals.saveRecipe'))}</button>
      <button class="btn secondary" type="button" data-more="${m.id}" aria-label="${esc(t('meals.more'))}" aria-haspopup="true">⋯</button>
      <div class="more hide" data-mm="${m.id}">
        ${m.custom ? `<button type="button" data-act="regen" data-id="${m.id}">${esc(t('meals.autoName'))}</button>` : ''}
        ${!m.cooked && isActiveMeal(m) ? `<button type="button" data-act="cook" data-id="${m.id}">${esc(t('meals.cookOne'))}</button>` : ''}
        <button type="button" data-act="dup" data-id="${m.id}">${esc(t('meals.duplicate'))}</button>
        ${m.source ? `<button type="button" data-act="saveas" data-id="${m.id}">${esc(t('meals.saveAsNew'))}</button>` : ''}
        ${m.cooked ? `<button type="button" data-act="uncook" data-id="${m.id}">${esc(t('meals.markNotCooked'))}</button>` : ''}
        <button type="button" data-act="remove" data-id="${m.id}">${esc(t('meals.remove'))}</button>
      </div>
    </div></div></article>`;
}

function renderMeals() {
  $('#meals').innerHTML = S.plan.length
    ? S.plan.map(mealCard).join('')
    : `<div class="card empty">${esc(t('meals.empty'))}<br><button class="btn" type="button" data-next="quick">${esc(t('meals.build'))}</button></div>` +
      (S.ingredients.length ? '' : welcomeHTML());
}

function onMealsClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, meal = (id) => S.plan.find((m) => m.id === id);
  if (d.action === 'addMeal') return openSheet('addSheet');
  if (d.create) return createForMeal(d.create, d.id);
  if (d.open) { const m = meal(d.open); m.open = !m.open; return commit(); }
  if (d.openPick) return openMealPicker(d.openPick, d.id, false);
  if (d.openMulti) return openMealPicker(d.openMulti, d.id, true);
  if (d.pick) { const m = meal(d.id); m[d.pick] = m[d.pick] === d.v ? '' : d.v; return commit(); }
  if (d.t) {
    const m = meal(d.id), a = m[d.t];
    m[d.t] = a.includes(d.v) ? a.filter((x) => x !== d.v) : [...a, d.v];
    return commit();
  }
  if (d.dec || d.inc) {
    const m = meal(d.dec || d.inc);
    m.servings = Math.max(0, m.servings + (d.dec ? -1 : 1));
    return commit();
  }
  if (d.save) return saveMeal(d.save);
  if (d.more) return $(`[data-mm="${d.more}"]`).classList.toggle('hide');
  if (d.act) mealAction(d.act, meal(d.id));
}

function saveMeal(id) {
  const m = S.plan.find((x) => x.id === id), updating = !!m?.source;
  if (!m) return;
  saveMealAsRecipe(S, id, false, autoWords());
  haptic();
  commit();
  toast(t(updating ? 'meals.recipeUpdated' : 'meals.recipeSaved'));
}

/* ---------- undo (S4): one level, the snapshot taken before the change ---------- */

/** Runs a change, then offers Undo for as long as the toast is shown. A second change replaces the first undo. */
function withUndo(message, change) {
  const before = snapshotState(S);
  change();
  commit();
  toast(message, undefined, { label: t('undo.action'), onClick: () => {
    restoreSnapshot(S, before);
    commit();
    toast(t('undo.done'));
  } });
}

/** Removes a meal from the week. Undo puts it back in its slot (the plan order is restored). */
function removeMeal(id) {
  withUndo(t('meals.removed'), () => { S.plan = S.plan.filter((x) => x.id !== id); });
}

/** Cooks one meal (swipe right, or the ⋯ menu). The pantry changes exactly as the Cook button does for it. */
function cookOne(id) {
  const m = S.plan.find((x) => x.id === id);
  if (!m || !isActiveMeal(m)) return toast(t('cook.none'));
  haptic();
  withUndo(t('cook.mealDone'), () => applyCook(S, [id], todayIso()));
}

/** Checks or unchecks a shopping row. The checkbox and the swipe both use this, so they do the same thing. */
function setShopChecked(id, on) {
  if (on) haptic();
  withUndo(on ? t('swipe.checked') : t('swipe.unchecked'), () => {
    if (on) S.checks[id] = true; else delete S.checks[id];
  });
}

/* Long-press menus: the same actions as the buttons on each row. */
function mealMenu(id) {
  const m = S.plan.find((x) => x.id === id);
  if (!m) return;
  const actions = [];
  if (!m.cooked && isActiveMeal(m)) actions.push({ label: t('meals.cookOne'), onClick: () => cookOne(id) });
  actions.push({ label: m.source ? t('meals.updateRecipe') : t('meals.saveRecipe'), onClick: () => saveMeal(id) });
  actions.push({ label: t('meals.duplicate'), onClick: () => mealAction('dup', m) });
  if (m.cooked) actions.push({ label: t('meals.markNotCooked'), onClick: () => mealAction('uncook', m) });
  actions.push({ label: t('meals.remove'), onClick: () => removeMeal(id) });
  openActionSheet(mealTitle(m, autoWords()), actions);
}

function ingredientMenu(id) {
  const x = byId(S, id);
  if (!x) return;
  openActionSheet(x.item, [
    { label: t('common.edit'), onClick: () => openIngredient(id) },
    { label: t('ing.deleteAction'), onClick: () => removeIngredient(id) },
  ]);
}

function shopMenu(id) {
  const row = id ? shoppingRows(S).find((r) => r.x.id === id) : null;
  if (!row) return;
  const title = row.x.item;
  openActionSheet(title, [
    S.checks[id]
      ? { label: t('action.uncheck'), onClick: () => setShopChecked(id, false) }
      : { label: t('action.checkOff'), onClick: () => setShopChecked(id, true) },
  ]);
}

/** Opens the picker for one meal field. Each change is saved as it is made. */
function openMealPicker(key, id, multi) {
  const m = S.plan.find((x) => x.id === id);
  if (!m) return;
  openPicker({
    title: t('meals.' + key),
    items: MEAL_CHOICES[key]().map((x) => x.item),
    multi,
    selected: multi ? m[key] : (m[key] ? [m[key]] : []),
    onNew: (name) => createForMeal(key, id, name),
    onChange: (chosen) => {
      const meal = S.plan.find((x) => x.id === id);
      if (!meal) return;
      meal[key] = multi ? chosen : (chosen[0] || '');
      commit();
    },
  });
}

function mealAction(act, m) {
  if (!m) return;
  if (act === 'regen') { m.name = ''; m.custom = false; return commit(); }
  if (act === 'dup') { duplicateMeal(S, m.id); commit(); return toast(t('meals.duplicated')); }
  if (act === 'saveas') { saveMealAsRecipe(S, m.id, true, autoWords()); commit(); return toast(t('meals.recipeSaved')); }
  if (act === 'uncook') {
    // A meal cooked before stock use was recorded cannot put its stock back; say so.
    const legacy = !Array.isArray(m.usage);
    const text = legacy ? `${t('meals.uncookText')} ${t('meals.uncookLegacy')}` : t('meals.uncookText');
    return confirmDo(t('meals.uncookTitle'), text, () => { uncookMeal(S, m.id); commit(); }, t('meals.markNotCooked'));
  }
  if (act === 'cook') return cookOne(m.id);
  if (act === 'remove') return removeMeal(m.id);   // Undo, not a confirm: removing is easy to reverse
}

function onMealsChange(e) {
  const el = e.target;
  if (el.dataset.k === 'name') {
    const m = S.plan.find((x) => x.id === el.dataset.id);
    m.name = el.value.trim();
    m.custom = !!m.name;
    return commit();
  }
  if (el.dataset.serv) {
    const m = S.plan.find((x) => x.id === el.dataset.serv);
    m.servings = Math.max(0, Math.round(+el.value || 0));
    commit();
  }
}

/* ---------- add-meal and saved-recipe sheets ---------- */

function showNewMeal() {
  closeSheets();
  commit();
  $('#meals').lastElementChild?.scrollIntoView({ block: 'nearest' });
}

function renderSaved() {
  renderExpiring();
  renderMostCooked();
  $('#savedFilters').innerHTML = SAVED_FILTERS.map((f) =>
    `<button type="button" class="chip ${f === savedFilter ? 'on' : ''}" data-f="${f}">${esc(t('saved.f.' + f))}</button>`).join('');
  $('#have').innerHTML = savedFilterCandidates(S, savedFilter).map((x) =>
    `<button type="button" class="toggle ${have.has(x.item) ? 'on' : ''}" data-h="${esc(x.item)}" aria-pressed="${have.has(x.item)}">${esc(x.item)}</button>`).join('');
  const rows = filterSaved(S, { query: $('#savedSearch').value, filter: savedFilter, have });
  $('#savedList').innerHTML = rows.map(({ m, score }) =>
    `<div class="listrow"><strong><button class="favorite" type="button" data-fav="${m.id}" aria-pressed="${!!m.favorite}" aria-label="${esc(t('saved.favorite'))}">${m.favorite ? '★' : '☆'}</button>${esc(m.name)}</strong>
      <span class="row"><button class="btn secondary" type="button" data-use="${m.id}">${esc(t('saved.use'))}</button>
      <button class="btn secondary" type="button" data-del="${m.id}" aria-label="${esc(t('saved.delete'))}">×</button></span>
      <div class="meta">${score ? esc(t('saved.selected', { n: score, total: have.size })) + ' · ' : ''}${esc(mealMeta(m))}</div>
      <div class="meta">${esc(cookHistoryLine(m, todayIso(), t))}</div></div>`).join('') ||
    `<div class="empty">${esc(t('saved.empty'))}</div>`;
}

function onSavedClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.f) { savedFilter = d.f; have.clear(); return renderSaved(); }
  if (d.h) { have.has(d.h) ? have.delete(d.h) : have.add(d.h); return renderSaved(); }
  if (d.fav) {
    const m = S.saved.find((x) => x.id === d.fav);
    m.favorite = !m.favorite;
    save();
    return renderSaved();
  }
  if (d.use) {
    addSavedToPlan(S, d.use);
    toast(t('saved.added'));
    return showNewMeal();
  }
  if (d.del) {
    confirmDo(t('saved.deleteTitle'), t('saved.deleteText'), () => {
      S.saved = S.saved.filter((x) => x.id !== d.del);
      S.recent = S.recent.filter((x) => x !== d.del);
      for (const m of S.plan) if (m.source === d.del) m.source = null;
      save();
      renderSaved();
      renderMeals();
      toast(t('saved.deleted'));
    }, t('saved.deleteAction'));
  }
}

/* ---------- S5: use soon, variety, planning tools, templates, waste, cooking history ---------- */

/** Planner strip: what expires in the next three days, and what has already expired. Hidden when empty. */
function renderUseSoon() {
  const box = $('#useSoon'), list = useSoon(S, todayIso());
  box.classList.toggle('hide', !list.length);
  box.innerHTML = list.length
    ? `<div class="head"><strong>${esc(t('soon.title'))}</strong></div><div class="soonList">${list.map(({ x, days }) =>
        `<button type="button" class="soonItem ${days < 0 ? 'expired' : ''}" data-edit-ing="${esc(x.id)}">${esc(x.item)} <small>(${esc(
          days < 0 ? t('soon.expired') : days === 0 ? t('soon.today') : tn('soon.days', days))})</small></button>`).join('')}</div>`
    : '';
}

/** One chip per protein or style over the variety limit. Each chip says how often it appears. */
function renderVariety() {
  $('#varietyChips').innerHTML = varietyWarnings(S, S.settings.varietyMax).map((w, i) =>
    `<button type="button" class="chip warn" data-variety="${i}">${esc(t('variety.chip', { name: w.name, n: w.count }))}</button>`).join('');
}

/** A variety chip opens Meals and highlights the meals that use that protein or style. It only informs. */
function onVarietyClick(e) {
  const b = e.target.closest('[data-variety]');
  const w = b && varietyWarnings(S, S.settings.varietyMax)[+b.dataset.variety];
  if (!w) return;
  openPane('plan');
  varietyHl = w.meals;
  renderMeals();
  $('#meals .hl')?.scrollIntoView({ block: 'center' });
}

function renderPlanTools() {
  $('#copyLastBtn').disabled = !S.lastWeek.length;
}

/**
 * Runs a change that adds meals or sets the schedule, then offers Undo for it. Undo puts back the plan,
 * the stock and the schedule. `run` returns the meals it added; nothing added and no schedule change
 * shows `emptyText` instead.
 */
function addMealsWithUndo(run, emptyText) {
  const before = { ...snapshotState(S), matrix: structuredClone(S.matrix) };
  const added = run();
  const moved = added.length > 0 || JSON.stringify(before.matrix) !== JSON.stringify(S.matrix);
  if (!moved) return toast(emptyText);
  commit();
  toast(added.length ? tn('add.added', added.length) : t('tpl.schedule'), undefined, { label: t('undo.action'), onClick: () => {
    restoreSnapshot(S, before);
    S.matrix = before.matrix;
    commit();
    toast(t('undo.done'));
  } });
}

/* ---------- templates (the sheet from the Planner) ---------- */

function openTemplates() {
  openSheet('templateSheet');
  renderTemplates();
}

function renderTemplates() {
  $('#tplList').innerHTML = S.templates.length
    ? S.templates.map((tp) => `<div class="listrow"><div class="row">
        <input class="tplName" value="${esc(tp.name)}" data-tpl-rename="${esc(tp.id)}" aria-label="${esc(t('tpl.nameAria'))}">
        <button class="btn secondary" type="button" data-tpl-apply="${esc(tp.id)}">${esc(t('tpl.apply'))}</button>
        <button class="btn secondary" type="button" data-tpl-del="${esc(tp.id)}" aria-label="${esc(t('tpl.deleteAria', { name: tp.name }))}">×</button>
        </div><div class="meta">${esc(tn('tpl.count', tp.plan.length))}</div></div>`).join('')
    : `<div class="empty">${esc(t('tpl.empty'))}</div>`;
}

function saveCurrentTemplate() {
  if (!$('#tplName').value.trim()) return toast(t('tpl.needName'));
  if (!S.plan.length) return toast(t('tpl.noMeals'));
  saveTemplate(S, $('#tplName').value);
  $('#tplName').value = '';
  commit();
  renderTemplates();
  toast(t('tpl.saved'));
}

function onTemplateClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.tplApply) {
    closeSheets();
    return addMealsWithUndo(() => applyTemplate(S, d.tplApply), t('tpl.none'));
  }
  if (d.tplDel) {
    confirmDo(t('tpl.deleteTitle'), t('tpl.deleteText'), () => {
      deleteTemplate(S, d.tplDel);
      commit();
      renderTemplates();
      toast(t('tpl.deleted'));
    }, t('tpl.deleteAction'));
  }
}

/** Renaming happens in the name field: a blank name is refused and the old one comes back. */
function onTemplateRename(e) {
  const el = e.target.closest('[data-tpl-rename]');
  if (!el) return;
  if (!renameTemplate(S, el.dataset.tplRename, el.value)) return renderTemplates();
  commit();
}

/* ---------- variety limit (menu) ---------- */

function openVarietyMenu() {
  const current = S.settings.varietyMax, actions = [];
  for (let n = VARIETY_MIN; n <= VARIETY_MAX; n++) {
    actions.push({ label: n === current ? `${n} ✓` : String(n), onClick: () => {
      S.settings.varietyMax = n;
      commit();
      toast(t('variety.menu', { n }));
    } });
  }
  openActionSheet(t('variety.title'), actions);
}

/* ---------- pantry: order, waste ---------- */

function renderPantrySort() {
  $('#pantrySort').innerHTML = `<span>${esc(t('pantry.sort'))}</span>` +
    [['category', 'pantry.sortCategory'], ['bestBy', 'pantry.sortBestBy']].map(([k, label]) =>
      `<button type="button" data-pantry-sort="${k}" class="${pantrySortMode === k ? 'on' : ''}">${esc(t(label))}</button>`).join('');
}

/** "Waste this month": the count, then each ingredient with the amount taken off stock. */
function renderWaste() {
  const s = wasteSummary(S.waste, todayIso());
  $('#wasteBody').innerHTML = s.count
    ? `<p class="meta">${esc(tn('waste.total', s.count))}</p>` + s.rows.map((r) => {
        const x = byId(S, r.ingredientId);
        return `<div class="listrow"><span>${esc(t('waste.row', { name: x ? x.item : '—', qty: fmt(r.qty), unit: r.unit }))}</span>
          <small class="meta">${esc(tn('waste.count', r.count))}</small></div>`;
      }).join('')
    : `<p class="meta">${esc(t('waste.none'))}</p>`;
}

/** Opens the discard sheet for one ingredient, with the whole stock as the default amount. */
function discardAsk(id) {
  const x = byId(S, id);
  if (!x) return;
  if (!(x.stock > 0)) return toast(t('discard.none'));
  discardId = id;
  $('#discardTitle').textContent = t('discard.title', { name: x.item });
  $('#discardAmountLabel').textContent = t('discard.amount', { unit: x.unit });
  $('#discardQty').value = fmt(x.stock);
  $('#discardReason').value = bestByStatus(x.bestBy, todayIso()) === 'expired' ? 'expired' : 'other';
  openSheet('discardSheet');
}

/** Takes the amount off stock as waste. Undo puts the stock and the waste entry back. */
function discardSave() {
  const x = byId(S, discardId);
  const qty = Math.min(Math.max(0, +$('#discardQty').value || 0), x ? x.stock : 0);
  if (!x || !(qty > 0)) return toast(t('discard.none'));
  const reason = $('#discardReason').value;
  closeSheet('discardSheet');
  withUndo(t('discard.done'), () => recordWaste(S, x.id, qty, reason, todayIso()));
}

/* ---------- saved recipes: expiring, most cooked ---------- */

/** "Use what's expiring": the top five recipes that use soon-to-expire ingredients. Hidden when none. */
function renderExpiring() {
  const rows = suggestFromPantry(S, todayIso()).slice(0, 5);
  $('#expiring').innerHTML = rows.length
    ? `<div class="expiring"><strong>${esc(t('saved.expiring'))}</strong>${rows.map(({ recipe, matched }) =>
        `<div class="listrow"><span><strong>${esc(recipe.name)}</strong>
          <div class="meta">${esc(t('saved.expiringUses', { items: matched.map((x) => x.item).join(', ') }))}</div></span>
          <button class="btn secondary" type="button" data-use="${esc(recipe.id)}">${esc(t('saved.use'))}</button></div>`).join('')}</div>`
    : '';
}

/** "Most cooked": the five recipes cooked most often. Hidden until something has been cooked. */
function renderMostCooked() {
  const rows = S.saved.filter((r) => r.cookCount > 0)
    .sort((a, b) => b.cookCount - a.cookCount || a.name.localeCompare(b.name)).slice(0, 5);
  $('#mostCooked').innerHTML = rows.length
    ? `<div class="expiring"><strong>${esc(t('saved.mostCooked'))}</strong>${rows.map((r) =>
        `<div class="listrow"><span><strong>${esc(r.name)}</strong>
          <div class="meta">${esc(cookHistoryLine(r, todayIso(), t))}</div></span>
          <button class="btn secondary" type="button" data-use="${esc(r.id)}">${esc(t('saved.use'))}</button></div>`).join('')}</div>`
    : '';
}

/* ---------- first run ---------- */

/* Shown while there are no ingredients: in the Planner, the empty Pantry and the empty Meals list. */
function welcomeHTML() {
  return `<section class="card welcome"><h2>${esc(t('welcome.title'))}</h2><p class="meta">${esc(t('welcome.text'))}</p>
    <div class="welcomeActions">
      <button class="btn" type="button" data-welcome="sample">${esc(t('welcome.sample'))}</button>
      <button class="btn secondary" type="button" data-welcome="restore">${esc(t('welcome.restore'))}</button>
      <button class="btn secondary" type="button" data-welcome="add">${esc(t('welcome.add'))}</button>
    </div></section>`;
}

function renderWelcome() {
  $('#welcome').innerHTML = S.ingredients.length ? '' : welcomeHTML();
}

function onWelcome(kind) {
  if (kind === 'sample') {
    const n = loadStarter(S, starterIngredients(S.lang));
    commit();
    return toast(n ? t('welcome.loaded', { n }) : t('welcome.already'));
  }
  if (kind === 'restore') return $('#restoreBtn').click();   // the same handler as the menu
  if (kind === 'add') openIngredient(null);
}

/* ---------- pantry ---------- */

/** Local calendar day as YYYY-MM-DD (best-by comparisons use the device's day). */
function todayIso() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function formatDay(iso) {
  const d = cleanDate(iso);
  if (!d) return '';
  return new Date(`${d}T00:00:00`).toLocaleDateString(S.lang === 'es' ? 'es' : 'en', { day: 'numeric', month: 'short' });
}

function renderPantry() {
  const q = lc($('#pantrySearch').value.trim());
  $('#pantryFilters').innerHTML = [['all', 'pantry.filterAll'], ['low', 'pantry.filterLow']].map(([k, label]) =>
    `<button type="button" class="chip ${pantryFilter === k ? 'on' : ''}" data-pantry-filter="${k}" aria-pressed="${pantryFilter === k}">${esc(t(label))}</button>`).join('');
  renderPantrySort();
  renderWaste();
  const rows = pantrySort(S.ingredients
    .filter((x) => !q || lc(`${x.item} ${x.type} ${typeLabel(x.type)}`).includes(q))
    .filter((x) => pantryFilter !== 'low' || isLow(x)), pantrySortMode);
  let last = '';
  $('#pantryList').innerHTML = rows.length ? rows.map((x) => {
    const byCategory = pantrySortMode === 'category';
    const group = byCategory && x.type !== last ? `<div class="pantryGroup">${esc(typeLabel(x.type))}</div>` : '';
    last = x.type;
    const sp = stockInPacks(x);
    const pk = x.pkgs.find((p) => p.qty > 0);
    const pkg = sp
      ? `${fmt(sp.packs)} × ${sp.label}`
      : pk ? `${pk.label || t('pantry.package')}: ${fmt(pk.qty)} ${pk.unit || x.unit}` : t('pantry.noPackage');
    const status = bestByStatus(x.bestBy, todayIso());
    const useBy = x.bestBy ? (status === 'expired' ? t('pantry.expired') : t('pantry.useBy', { date: formatDay(x.bestBy) }) +
      (status === 'soon' ? ` · ${t('pantry.soon')}` : '')) : '';
    const low = isLow(x);
    return `${group}<div class="pantryRow swipeable ${status === 'expired' ? 'expired' : ''} ${low ? 'low' : ''}" data-pantry-id="${x.id}">
      <div class="pantryName"><strong>${esc(x.item)}${low ? ` <span class="stocklow">${esc(t('pantry.low'))}</span>` : ''}</strong><small>${esc(x.unit)} · ${esc(pkg)}</small>
        ${low ? `<small class="stocklow">${esc(t('pantry.lowNote', { min: fmt(x.min), unit: x.unit }))}</small>` : ''}
        ${useBy ? `<small class="useBy ${status}">${esc(useBy)}</small>` : ''}</div>
      <div class="stockStepper">
        <button type="button" data-stock-minus aria-label="${esc(t('pantry.less', { name: x.item }))}">−</button>
        <input type="number" inputmode="decimal" min="0" step="any" value="${fmt(x.stock)}" aria-label="${esc(t('pantry.quantity', { name: x.item }))}">
        <button type="button" data-stock-plus aria-label="${esc(t('pantry.more', { name: x.item }))}">+</button>
      </div>
      <button type="button" class="btn secondary wasteBtn" data-discard aria-label="${esc(t('pantry.discardFor', { name: x.item }))}">${esc(t('pantry.discard'))}</button></div>`;
  }).join('') : S.ingredients.length
    ? `<div class="empty">${esc(t('pantry.noMatch'))}</div>`
    : `<div class="card empty">${esc(t('pantry.emptyText'))}<br><button class="btn" type="button" data-next="quick">${esc(t('pantry.addTrack'))}</button></div>` + welcomeHTML();
}

function setPantryStock(row, compute) {
  const x = byId(S, row.dataset.pantryId);
  if (!x) return;
  const input = row.querySelector('input');
  setStock(x, compute(x, input));
  input.value = fmt(x.stock);
  save();
  renderShopping();
}

function onPantryClick(e) {
  const row = e.target.closest('[data-pantry-id]');
  if (!row) return;
  if (e.target.closest('[data-stock-minus]')) setPantryStock(row, (x) => x.stock - pantryStep(x));
  if (e.target.closest('[data-stock-plus]')) setPantryStock(row, (x) => x.stock + pantryStep(x));
  if (e.target.closest('[data-discard]')) discardAsk(row.dataset.pantryId);
}

function onPantryChange(e) {
  const row = e.target.closest('[data-pantry-id]');
  if (row && e.target.matches('input')) setPantryStock(row, (x, input) => input.value);
}

function cookMeals() {
  const ids = activeMeals(S).map((m) => m.id);
  if (!ids.length) return toast(t('cook.none'));
  confirmDo(t('cook.title'), tn('cook.text', ids.length), () => {
    applyCook(S, null, todayIso());
    commit();
    // Undo puts back exactly what these meals took, for as long as the toast is shown.
    toast(t('cook.done'), undefined, { label: t('cook.undo'), onClick: () => {
      uncookMeals(S, ids);
      commit();
      toast(t('cook.undone'));
    } });
  }, t('cook.action'));
}

/* ---------- shopping ---------- */

/* Money without a currency symbol: the app does not know the user's currency. */
const money = (n) => new Intl.NumberFormat(S.lang === 'es' ? 'es-ES' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

/** The package line for a shopping row: "2 × Tray (500 g) · 400 g left over", or why there is none. */
function packLine(r) {
  if (!r.pack.configured) return r.pack.unusable.length ? t('shop.cantConvert') : t('shop.noPackage');
  return packText(r.pack) + (r.pack.leftover > 0 ? ` · ${t('shop.left', { qty: fmt(r.pack.leftover), unit: r.x.unit })}` : '');
}

/* Estimated total and the cheapest-packs switch. Only rows whose packages all have prices add to the total. */
function renderShopTools(rows) {
  const sum = shoppingTotal(rows);
  const text = [
    sum.priced ? t('shop.total', { amount: money(sum.total) }) : '',
    sum.unpriced ? t('shop.totalMissing', { n: sum.unpriced }) : '',
  ].filter(Boolean).join(' · ');
  const el = $('#shopTotal');
  el.textContent = text;
  el.classList.toggle('hide', !text);
  $('#cheapest').checked = !!S.settings.cheapest;
}

function renderShopping() {
  const rows = sortShoppingRows(shoppingRows(S), shopSort, S.checks);
  const box = $('#shopping');
  renderShopTools(rows);
  if (!rows.length) {
    box.innerHTML = `<div class="empty">${esc(t('shop.empty'))}<br><button class="btn secondary" type="button" data-next="planner">${esc(t('shop.plan'))}</button></div>`;
    return;
  }
  // Off-list items are rendered by renderExtras, below the list.
  let last = '', lastStore = null, sep = false;
  box.innerHTML = rows.map((r) => {
    const done = !!S.checks[r.x.id];
    let head = '';
    if (shopSort === 'category' && r.x.type !== last) head = `<div class="shopGroup">${esc(typeLabel(r.x.type))}</div>`;
    if (shopSort === 'store' && r.store !== lastStore) head = `<div class="shopGroup">${esc(r.store || t('shop.noStore'))}</div>`;
    if (shopSort === 'status' && done && !sep) { sep = true; head = `<div class="divider">${esc(t('shop.inCart'))}</div>`; }
    last = r.x.type;
    lastStore = r.store;
    const sources = r.sources.map((s) => t('shop.src.' + s)).join(' + ');
    const meta = [packLine(r), r.pack.cost != null ? money(r.pack.cost) : '', sources, r.store];
    return `${head}<label class="shop swipeable ${done ? 'done' : ''}"><input type="checkbox" data-buy="${r.x.id}" ${done ? 'checked' : ''}>
      <span><strong>${esc(r.x.item)}</strong> · ${fmt(r.needed)} ${esc(r.x.unit)}<br><small>${meta.filter(Boolean).map((m) => esc(m)).join(' · ')}</small></span></label>`;
  }).join('');
}

/* ---------- in-store shopping (S2 2D): one store at a time, categories in that store's order ---------- */

/** The rows for the store on the sheet, in its category order, and the categories that have rows. */
function inStoreRows() {
  const order = categoryOrder(S, inStore);
  const rows = sortForStore(shoppingRows(S).filter((r) => r.store === inStore), order);
  return { rows, cats: order.filter((c) => rows.some((r) => r.x.type === c)) };
}

function openInStore() {
  const stores = [...storeNames(S), ''];
  if (!stores.includes(inStore)) inStore = stores[0];
  $('#storePick').innerHTML = stores.map((s) => `<option value="${esc(s)}">${esc(s || t('shop.noStore'))}</option>`).join('');
  $('#storePick').value = inStore;
  renderInStore();
  openSheet('storeSheet');
}

function renderInStore() {
  const { rows, cats } = inStoreRows();
  const box = $('#storeList');
  if (!cats.length) {
    box.innerHTML = `<div class="empty">${esc(t('store.empty'))}</div>`;
    return;
  }
  box.innerHTML = cats.map((type, i) => {
    const list = rows.filter((r) => r.x.type === type);
    const name = typeLabel(type);
    // Items still to buy come first in each category; checked items go to its bottom.
    const ordered = [...list.filter((r) => !S.checks[r.x.id]), ...list.filter((r) => S.checks[r.x.id])];
    const arrows = inStore ? `<span class="catMove">
        <button type="button" class="btn secondary" data-cat-move="${esc(type)}" data-dir="-1" aria-label="${esc(t('store.up', { name }))}" ${i === 0 ? 'disabled' : ''}>▲</button>
        <button type="button" class="btn secondary" data-cat-move="${esc(type)}" data-dir="1" aria-label="${esc(t('store.down', { name }))}" ${i === cats.length - 1 ? 'disabled' : ''}>▼</button></span>` : '';
    return `<div class="storeGroup"><div class="storeHead"><h3>${esc(name)}</h3>${arrows}</div>${ordered.map((r) => {
      const done = !!S.checks[r.x.id];
      const cost = r.pack.cost != null ? ` · ${money(r.pack.cost)}` : '';
      return `<label class="shop big ${done ? 'done' : ''}"><input type="checkbox" data-store-buy="${r.x.id}" ${done ? 'checked' : ''}>
        <span><strong>${esc(r.x.item)}</strong> · ${fmt(r.needed)} ${esc(r.x.unit)}${esc(cost)}<br><small>${esc(packLine(r))}</small></span></label>`;
    }).join('')}</div>`;
  }).join('');
}

function onInStoreChange(e) {
  const c = e.target.closest('[data-store-buy]');
  if (!c) return;
  if (c.checked) { S.checks[c.dataset.storeBuy] = true; haptic(); } else delete S.checks[c.dataset.storeBuy];
  save();
  renderInStore();
  renderShopping();
}

function onInStoreClick(e) {
  const b = e.target.closest('[data-cat-move]');
  if (!b || !inStore) return;
  if (!moveCategory(S, inStore, b.dataset.catMove, +b.dataset.dir, inStoreRows().cats)) return;
  save();
  renderInStore();
}

function onShoppingChange(e) {
  const c = e.target.closest('[data-buy]');
  if (!c) return;
  setShopChecked(c.dataset.buy, c.checked);
}

/* Off-list items: free-form rows at the bottom of Shopping. They never touch the pantry. */
function renderExtras() {
  $('#extras').innerHTML = S.extras.map((e) => `<div class="extraRow">
      <label class="shop ${e.checked ? 'done' : ''}"><input type="checkbox" data-extra-check="${e.id}" ${e.checked ? 'checked' : ''}>
        <span><strong>${esc(e.name)}</strong>${e.qty ? ` · ${fmt(e.qty)}${e.unit ? ` ${esc(e.unit)}` : ''}` : ''}</span></label>
      <button type="button" class="btn secondary removeExtra" data-extra-remove="${e.id}" aria-label="${esc(t('extra.remove', { name: e.name }))}">×</button></div>`).join('');
}

function addExtra() {
  const name = $('#extraName').value.trim();
  if (!name) return toast(t('extra.errEmpty'));
  S.extras.push({ id: uid(), name, qty: Math.max(0, +$('#extraQty').value || 0), unit: $('#extraUnit').value.trim(), checked: false });
  $('#extraName').value = '';
  $('#extraQty').value = '1';
  commit();
  toast(t('extra.added'));
}

function onExtrasChange(e) {
  const c = e.target.closest('[data-extra-check]');
  if (!c) return;
  const x = S.extras.find((i) => i.id === c.dataset.extraCheck);
  if (!x) return;
  x.checked = c.checked;
  save();
  c.closest('.shop').classList.toggle('done', c.checked);
}

function onExtrasClick(e) {
  const b = e.target.closest('[data-extra-remove]');
  if (!b) return;
  const id = b.dataset.extraRemove;
  withUndo(t('extra.removed'), () => { S.extras = S.extras.filter((i) => i.id !== id); });
}

function renderEssentials() {
  $('#essentials').innerHTML = S.essentials.length ? S.essentials.map((e) => {
    const x = byId(S, e.ingredientId);
    return `<div class="essentialRow"><label><input type="checkbox" data-essential-needed="${e.id}" ${e.needed ? 'checked' : ''}>
      <span><strong>${esc(e.name)}</strong><small>${esc(typeLabel(x ? x.type : ESSENTIAL_TYPE))}</small></span></label>
      <input class="essentialQty" type="number" inputmode="decimal" min="0" step="any" value="${fmt(e.qty)}" data-essential-qty="${e.id}" aria-label="${esc(t('essential.qtyFor', { name: e.name }))}">
      <button type="button" class="btn secondary removeEssential" data-essential-remove="${e.id}" aria-label="${esc(t('essential.remove', { name: e.name }))}">×</button></div>`;
  }).join('') : `<div class="emptyCompact">${esc(t('essential.empty'))}</div>`;
}

function onEssentialsChange(e) {
  const el = e.target;
  if (el.dataset.essentialNeeded) {
    S.essentials.find((x) => x.id === el.dataset.essentialNeeded).needed = el.checked;
    save();
    renderShopping();
  } else if (el.dataset.essentialQty) {
    const ess = S.essentials.find((x) => x.id === el.dataset.essentialQty);
    ess.qty = Math.max(0, +el.value || 0);
    el.value = fmt(ess.qty);
    save();
    renderShopping();
  }
}

function onEssentialsClick(e) {
  const b = e.target.closest('[data-essential-remove]');
  if (!b) return;
  const id = b.dataset.essentialRemove;
  if (!S.essentials.some((x) => x.id === id)) return;
  withUndo(t('essential.removed'), () => removeEssential(S, id));
}

function saveEssential() {
  const res = addEssential(S, $('#essentialName').value);
  if (res.status === 'empty') return toast(t('essential.errEmpty'));
  closeSheets();
  commit();
  toast(t(res.status === 'exists' ? 'essential.exists' : 'essential.added'));
}

/* Plain-text shopping list, in category order. Used by Copy and Share. */
function listText() {
  return sortShoppingRows(shoppingRows(S), 'category', S.checks).map((r) =>
    `${typeLabel(r.x.type)} | ${r.x.item}: ${fmt(r.needed)} ${r.x.unit}${r.pack.parts.length ? ` (${packText(r.pack)})` : ''}`).join('\n');
}

/* CSV text (without the BOM, which the download adds). Labels follow the current language. */
const csvLabel = (k) => (TYPES.includes(k) ? typeLabel(k) : t('shop.src.' + k));
export const shoppingCsvText = () => shoppingCsv(sortShoppingRows(shoppingRows(S), 'category', S.checks), {
  headers: [t('csv.category'), t('csv.item'), t('csv.amount'), t('csv.unit'), t('csv.packages'), t('csv.sources')],
  label: csvLabel,
});
export const pantryCsvText = () => pantryCsv(S, {
  headers: [t('csv.category'), t('csv.ingredient'), t('csv.stock'), t('csv.unit'), t('csv.packages'), t('csv.bestBy'), t('csv.keepAtLeast')],
  label: typeLabel,
});

async function shareList() {
  const text = listText();
  if (!text) return toast(t('shop.copyNothing'));
  try {
    await navigator.share({ title: t('shop.shareTitle'), text });
  } catch (err) {
    if (err?.name !== 'AbortError') toast(t('backup.shareFailed'));
  }
}

async function copyList() {
  const text = listText();
  if (!text) return toast(t('shop.copyNothing'));
  try {
    if (!navigator.clipboard?.writeText) throw new Error('unavailable');
    await navigator.clipboard.writeText(text);
    toast(t('shop.copied'));
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* fall through to manual copy */ }
    ta.remove();
    if (ok) toast(t('shop.copied'));
    else { prompt(t('shop.copyManual'), text); toast(t('shop.copyUnavailable')); }
  }
}

/* ---------- ingredients ---------- */

function renderIngredients() {
  const q = lc($('#ingSearch').value.trim());
  $('#ingredientTypeFilters').innerHTML = [['', t('ings.allTypes')], ...TYPES.map((x) => [x, typeLabel(x)])].map(([v, label]) =>
    `<button type="button" class="selectorBtn ${ingFilter === v ? 'on' : ''}" data-filter-type="${esc(v)}" aria-pressed="${ingFilter === v}">${esc(label)}</button>`).join('');
  const rows = S.ingredients
    .filter((x) => (!q || lc(`${x.item} ${x.type} ${typeLabel(x.type)}`).includes(q)) && (!ingFilter || x.type === ingFilter))
    .sort((a, b) => (ingSort === 'type' ? a.type.localeCompare(b.type) : 0) || a.item.localeCompare(b.item));
  $('#ingList').innerHTML = rows.map((x) =>
    `<div class="listrow" data-ing="${x.id}"><strong>${esc(x.item)}</strong>
      <span class="ingredientActions"><button class="btn secondary" type="button" data-edit="${x.id}">${esc(t('common.edit'))}</button>
      <button class="btn danger removeIngredient" type="button" data-remove="${x.id}" aria-label="${esc(t('ing.deleteAria', { name: x.item }))}">×</button></span>
      <div class="meta">${esc(typeLabel(x.type))} · ${fmt(x.q)} ${esc(x.unit)} ${esc(t('ings.perServing'))}</div></div>`).join('') ||
    (S.ingredients.length
      ? `<div class="empty">${esc(t('ings.noMatch'))}</div>`
      : `<div class="empty">${esc(t('ings.empty'))}<br><button class="btn" type="button" data-next="ingredient">${esc(t('ings.addFirst'))}</button></div>`);
}

function renderSortBars() {
  $$('#ingredientSort button').forEach((b) => b.classList.toggle('on', b.dataset.sort === ingSort));
  $$('#shoppingSort button').forEach((b) => b.classList.toggle('on', b.dataset.sort === shopSort));
}

/* Unit choices for a package: the same units as the ingredient unit, plus any unit it already has. */
function unitChoices(selected) {
  const extra = selected && !UNITS.includes(selected) ? [selected] : [];
  return [...UNITS, ...extra].map((u) => [u, u]);
}

/* The meal's selector pills. A hidden input keeps the value the editor reads; a tap sets it and fires change. */
function choiceHTML(id, value, options, label, extraAttr = '') {
  return `<input type="hidden" id="${id}" ${extraAttr} value="${esc(value)}">` +
    `<div class="selectorGroup" role="group" aria-label="${esc(label)}">` +
    options.map(([v, text]) => `<button type="button" class="selectorBtn ${v === value ? 'on' : ''}" data-choice="${id}" data-v="${esc(v)}" aria-pressed="${v === value}">${esc(text)}</button>`).join('') +
    '</div>';
}

/* Count-style units (breast, unit, serving…) need a conversion before they can meet grams or millilitres. */
const MEASURE_UNITS = ['g', 'kg', 'oz', 'lb', 'ml', 'L', 'tsp', 'tbsp', 'cup'];
const isCountUnit = (u) => !!str(u) && unitFamily(u) === null;
const str = (v) => String(v ?? '').trim();

function currentUnit() { return unitValue() || 'unit'; }

/** Live preview for one package: "= 2.5 breast", or a warning when the units can't meet. */
function pkgPreviewHTML(p) {
  const unit = currentUnit();
  const x = { unit, conv: readConv() };
  if (!p.unit || lc(p.unit) === lc(unit)) return '';
  const size = pkgSizeInIngredientUnit(x, p);
  if (size > 0) return `= ${fmt(size)} ${esc(unit)}`;
  return esc(t('ing.cantConvert', { from: p.unit, to: unit }));
}

function packageRowsHTML() {
  const names = tl('ing.pkgNames').map((n) => `<option value="${esc(n)}"></option>`).join('');
  const stores = storeNames(S).map((n) => `<option value="${esc(n)}"></option>`).join('');
  return `<datalist id="pkgNames">${names}</datalist><datalist id="storeNames">${stores}</datalist>` + packageDraft.map((p, i) => `<div class="pkgCard">
    <div class="pkgTop">
      <div class="field"><label for="pkgLabel${i}">${esc(t('ing.packageLabel'))}</label>
        <input id="pkgLabel${i}" list="pkgNames" data-pkg-label="${i}" value="${esc(p.label || '')}"></div>
      <button type="button" class="btn danger" data-pkg-remove="${i}" aria-label="${esc(t('ing.removePackage'))}">×</button>
    </div>
    <div class="pkgSize">
      <div class="field"><label for="pkgQty${i}">${esc(t('ing.packageSize'))}</label>
        <input id="pkgQty${i}" type="number" inputmode="decimal" min="0" step="any" data-pkg-qty="${i}" value="${fmt(p.qty)}"></div>
      <div class="field"><label>${esc(t('ing.packageUnit'))}</label>
        ${choiceHTML(`pkgUnit${i}`, p.unit || '', unitChoices(p.unit), t('ing.packageUnit'), `data-pkg-unit="${i}"`)}</div>
    </div>
    <div class="pkgSize">
      <div class="field"><label for="pkgStore${i}">${esc(t('ing.packageStore'))}</label>
        <input id="pkgStore${i}" list="storeNames" autocomplete="off" data-pkg-store="${i}" value="${esc(p.store || '')}"></div>
      <div class="field"><label for="pkgPrice${i}">${esc(t('ing.packagePrice'))}</label>
        <input id="pkgPrice${i}" type="number" inputmode="decimal" min="0" step="any" data-pkg-price="${i}" value="${p.price != null ? fmt(p.price) : ''}"></div>
    </div>
    <div class="pkgFoot">
      <label class="pkgPref"><input type="checkbox" data-pkg-pref="${i}" ${p.preferred ? 'checked' : ''}> ${esc(t('ing.preferred'))}</label>
      <small class="pkgPreview" data-pkg-preview="${i}">${pkgPreviewHTML(p)}</small>
    </div></div>`).join('');
}

/* Shown only for a count-style ingredient unit with at least one package in grams, millilitres etc. */
function convRowHTML() {
  const show = isCountUnit(currentUnit()) && packageDraft.some((p) => p.unit && unitFamily(p.unit));
  const c = convDraft || {};
  return `<div id="convRow" class="field wide ${show ? '' : 'hide'}"><label for="fConvPer">${esc(t('ing.convLabel', { unit: currentUnit() }))}</label>
    <div class="convLine"><input id="fConvPer" type="number" inputmode="decimal" min="0" step="any" value="${c.per ? fmt(c.per) : ''}" placeholder="200"></div>
    ${choiceHTML('fConvUnit', c.unit || 'g', MEASURE_UNITS.map((u) => [u, u]), t('ing.unit'))}</div>`;
}

/** Conversion from the visible row, or the stored one when the row is hidden. */
function readConv() {
  const per = $('#fConvPer');
  if (!per) return cleanConv(convDraft);
  return cleanConv({ per: per.value, unit: $('#fConvUnit').value });
}

function bestByRowHTML(x) {
  if (!(editingStock > 0)) return '';
  return `<div class="field wide"><label for="fBestBy">${esc(t('ing.bestBy'))}</label>
    <input id="fBestBy" type="date" value="${esc(x.bestBy || '')}"></div>`;
}

/** Redraws the parts of the editor that depend on the unit and the packages. */
function refreshPackages() {
  // Keep what was typed or picked in the conversion row, so the redraw does not reset it.
  if ($('#fConvPer')) convDraft = { per: +$('#fConvPer').value || 0, unit: $('#fConvUnit').value };
  $('#packageRows').innerHTML = packageRowsHTML();
  $('#convSlot').innerHTML = convRowHTML();
}

/** Opens the ingredient editor. opts: { type, name, afterSave(newId, name) } for "create from a meal". */
function openIngredient(id = null, opts = {}) {
  editingId = id;
  pendingAfter = opts.afterSave || null;
  const isNew = !id;
  const x = id ? byId(S, id) : { item: opts.name || '', type: opts.type || 'Protein', parent: '', q: 1, unit: 'unit', pkgs: [], notes: '', stock: 0 };
  if (!x) return;
  // A package without its own unit means the recipe unit. The editor writes that unit out explicitly.
  packageDraft = structuredClone(x.pkgs).map((p) => ({ ...p, unit: p.unit || x.unit }));
  convDraft = x.conv ? { ...x.conv } : null;
  editingStock = x.stock || 0;
  const parents = [...ofType(S, 'Dressing'), ...ofType(S, 'Style')];
  const speech = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const scan = canScan();
  $('#ingTitle').textContent = t(id ? 'ing.edit' : 'ing.new');
  $('#ingForm').innerHTML = `
    ${isNew && (speech || scan) ? `<div class="field wide quickTools">${speech ? `<button type="button" class="btn secondary" data-voice>${esc(t('ing.speak'))}</button>` : ''}${scan ? `<button type="button" class="btn secondary" data-scan>${esc(t('ing.scan'))}</button>` : ''}</div>` : ''}
    <div class="field wide"><label for="fi">${esc(t('ing.name'))}</label><input id="fi" value="${esc(x.item)}" autocomplete="off" enterkeyhint="next"></div>
    <div class="field wide"><label>${esc(t('ing.type'))}</label>
      ${choiceHTML('ft', x.type, TYPES.map((v) => [v, typeLabel(v)]), t('ing.type'))}</div>
    <div class="field"><label for="fq">${esc(t('ing.amount'))}</label><input id="fq" type="number" inputmode="decimal" enterkeyhint="next" step="any" min="0" value="${fmt(x.q)}"></div>
    <div class="field wide"><label>${esc(t('ing.unit'))}</label>
      ${choiceHTML('fuSelect', UNITS.includes(x.unit) ? x.unit : CUSTOM_UNIT, [...UNITS.map((u) => [u, u]), [CUSTOM_UNIT, t('ing.unitCustom')]], t('ing.unit'))}
      <input id="fuText" enterkeyhint="next" class="${UNITS.includes(x.unit) ? 'hide' : ''}" value="${esc(x.unit)}" aria-label="${esc(t('ing.customUnit'))}" placeholder="${esc(t('ing.customUnit'))}"></div>
    ${isNew ? `<div class="field wide"><button id="moreOpts" class="btn secondary" type="button">${esc(t('ing.moreOptions'))}</button></div>` : ''}
    ${bestByRowHTML(x).replace('class="field wide"', 'class="field wide adv"')}
    <div class="field wide adv"><label for="fMin">${esc(t('ing.minLabel'))} (${esc(x.unit)})</label>
      <input id="fMin" type="number" inputmode="decimal" enterkeyhint="next" min="0" step="any" value="${x.min ? fmt(x.min) : ''}" placeholder="0"></div>
    <div id="parent" class="field wide adv ${x.type === 'Dressing Ingredient' ? '' : 'hide'}"><label>${esc(t('ing.parent'))}</label>
      ${choiceHTML('fp', x.parent || '', [['', t('common.none')], ...parents.map((d) => [d.item, d.item])], t('ing.parent'))}</div>
    <div class="field wide adv"><div class="head"><label>${esc(t('ing.packages'))}</label>
      <span class="packageTools">${scan ? `<button type="button" class="btn secondary" data-scan>${esc(t('ing.scan'))}</button>` : ''}
      <button id="addPackageSize" type="button" class="btn secondary">${esc(t('ing.addPackage'))}</button></span></div>
      <div id="convSlot"></div>
      <div id="packageRows"></div></div>
    <div class="field wide adv"><label for="fn">${esc(t('ing.notes'))}</label><textarea id="fn">${esc(x.notes)}</textarea></div>
    ${id && (x.stock || 0) > 0 ? `<div class="field wide adv"><button type="button" class="btn secondary" data-discard-editor>${esc(t('discard.more'))}</button></div>` : ''}`;
  refreshPackages();
  setAdvanced(!isNew);
  $('#delIng').classList.toggle('hide', !id);
  openSheet('ingSheet');
}

/* Shows or hides everything behind "More options". The Parent field also depends on the type. */
function setAdvanced(show) {
  advancedOpen = show;
  $$('#ingForm .adv').forEach((el) => el.classList.toggle('hide', !show));
  $('#parent').classList.toggle('hide', !show || $('#ft').value !== 'Dressing Ingredient');
  $('#moreOpts')?.classList.toggle('hide', show);
}

/* Create from a meal: the new ingredient is selected in that meal once it is saved. */
function createForMeal(key, mealId, name = '') {
  const multi = Array.isArray(S.plan.find((m) => m.id === mealId)?.[key]);
  openIngredient(null, {
    type: MEAL_TYPE[key], name,
    afterSave: (newId, saved) => {
      const m = S.plan.find((x) => x.id === mealId);
      if (!m) return;
      if (multi) { if (!m[key].includes(saved)) m[key] = [...m[key], saved]; } else m[key] = saved;
    },
  });
}

/* Voice: fills the quick-add form for confirmation. Nothing is saved from speech directly. */
function startVoice() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return;
  const rec = new Recognition();
  rec.lang = S.lang === 'es' ? 'es-ES' : 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (e) => fillQuickAdd(parseQuickAdd(e.results[0][0].transcript, S.lang));
  rec.onerror = () => toast(t('ing.voiceError'));
  toast(t('ing.listening'));
  rec.start();
}

function fillQuickAdd(p) {
  $('#fi').value = p.name;
  $('#fq').value = fmt(p.qty);
  if (UNITS.includes(p.unit)) {
    setChoice('fuSelect', p.unit);
    $('#fuText').classList.add('hide');
  } else {
    setChoice('fuSelect', CUSTOM_UNIT);
    $('#fuText').value = p.unit;
    $('#fuText').classList.remove('hide');
  }
  toast(t('ing.voiceFilled'));
}

/* Scan: a known code opens its ingredient; an unknown one is added to this ingredient as a package with that code. */
async function scanIntoEditor() {
  const code = await scanBarcode({ cancel: t('scan.cancel'), hint: t('scan.hint') });
  if (!code) return;
  const hit = findByBarcode(S, code);
  if (hit && hit.ingredient.id !== editingId) {
    closeSheets();
    return openIngredient(hit.ingredient.id);
  }
  if (hit) return toast(t('ing.scanKnownHere'));
  packageDraft.push({ label: '', qty: 1, unit: currentUnit(), barcode: code });
  setAdvanced(true);
  refreshPackages();
  toast(t('ing.scanAdded'));
}

/* Sets a choice's hidden value and marks its pill. No event: used by voice fill too. */
function setChoice(id, v) {
  $('#' + id).value = v;
  $$(`[data-choice="${id}"]`).forEach((b) => {
    const on = b.dataset.v === v;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

/* A pill was tapped: set it, then fire change so the editor reacts as it did for the selects. */
function pickChoice(b) {
  setChoice(b.dataset.choice, b.dataset.v);
  $('#' + b.dataset.choice).dispatchEvent(new Event('change', { bubbles: true }));
}

function onIngFormClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.voice !== undefined) startVoice();
  else if (b.dataset.choice !== undefined) pickChoice(b);
  else if (b.dataset.scan !== undefined) scanIntoEditor();
  else if (b.id === 'moreOpts') setAdvanced(true);
  else if (b.id === 'addPackageSize') {
    packageDraft.push({ label: '', qty: 1, unit: currentUnit() });
    refreshPackages();
  } else if (b.dataset.pkgRemove !== undefined) {
    packageDraft.splice(+b.dataset.pkgRemove, 1);
    refreshPackages();
  }
}

/* Type shows or hides the dressing parent; Unit reveals the free-text field only for "Custom…".
   A unit change re-draws the packages, because previews and the conversion row depend on it. */
function onIngFormChange(e) {
  const el = e.target;
  if (el.id === 'ft') {
    $('#parent').classList.toggle('hide', !advancedOpen || el.value !== 'Dressing Ingredient');
  } else if (el.id === 'fuSelect') {
    const custom = el.value === CUSTOM_UNIT;
    $('#fuText').classList.toggle('hide', !custom);
    if (custom) $('#fuText').focus();
    refreshPackages();
  } else if (el.id === 'fuText' || el.id === 'fConvUnit') {
    refreshPackages();
  } else if (el.dataset.pkgUnit !== undefined) {
    packageDraft[+el.dataset.pkgUnit].unit = el.value;
    refreshPackages();
  } else if (el.dataset.pkgPref !== undefined) {
    const on = el.checked;
    packageDraft.forEach((p, i) => { if (on) p.preferred = i === +el.dataset.pkgPref; else delete p.preferred; });
    refreshPackages();
  }
}

/* Typing updates the stored draft and the preview line only, so the field keeps focus. */
function onIngFormInput(e) {
  const el = e.target;
  if (el.dataset.pkgLabel !== undefined) {
    packageDraft[+el.dataset.pkgLabel].label = el.value;
  } else if (el.dataset.pkgQty !== undefined) {
    packageDraft[+el.dataset.pkgQty].qty = Math.max(0, +el.value || 0);
    refreshPreviews();
  } else if (el.dataset.pkgStore !== undefined) {
    packageDraft[+el.dataset.pkgStore].store = el.value.trim();
  } else if (el.dataset.pkgPrice !== undefined) {
    const p = packageDraft[+el.dataset.pkgPrice];
    if (el.value.trim() === '') delete p.price; else p.price = Math.max(0, +el.value || 0);
  } else if (el.id === 'fConvPer') {
    refreshPreviews();
  }
}

function refreshPreviews() {
  packageDraft.forEach((p, i) => {
    const preview = $(`[data-pkg-preview="${i}"]`);
    if (preview) preview.innerHTML = pkgPreviewHTML(p);
  });
}

function unitValue() {
  return $('#fuSelect').value === CUSTOM_UNIT ? $('#fuText').value : $('#fuSelect').value;
}

function readDraft() {
  return {
    item: $('#fi').value, type: $('#ft').value, parent: $('#fp').value, q: $('#fq').value,
    unit: currentUnit(), conv: readConv(), bestBy: $('#fBestBy')?.value || '', min: $('#fMin')?.value ?? '',
    pkgs: packageDraft.map((p) => ({ ...p })), notes: $('#fn').value,
  };
}

function finishSave(draft, convertAmounts) {
  const res = upsertIngredient(S, draft, editingId, { convertAmounts });
  if (res.error === 'empty') return toast(t('ing.errEmpty'));
  if (res.error === 'duplicate') return toast(t('ing.errDuplicate', { name: res.name }));
  if (res.error) return toast(t('ing.errMissing'));
  const after = pendingAfter;
  pendingAfter = null;
  closeSheets();
  after?.(res.id, String(draft.item).trim());
  haptic();
  commit();
  toast(t('ing.saved'));
}

/* Changing the unit of an ingredient that already has amounts asks first: convert them, or keep the numbers. */
function saveIngredient() {
  const draft = readDraft();
  const x = editingId ? byId(S, editingId) : null;
  const hasAmounts = x && (x.stock > 0 || x.q > 0 || x.pkgs.length > 0);
  if (x && hasAmounts && lc(x.unit) !== lc(draft.unit)) {
    return confirmDo(t('ing.convertTitle'), t('ing.convertText', { from: x.unit, to: draft.unit }),
      () => finishSave(draft, true), t('ing.convert'),
      { cancelLabel: t('ing.keepNumbers'), onCancel: () => finishSave(draft, false) });
  }
  finishSave(draft, false);
}

function removeIngredient(id) {
  const x = byId(S, id);
  if (!x) return;
  const n = ingredientRefCount(S, x.item);
  confirmDo(t('ing.deleteTitle'), tn('ing.deleteText', n, { name: x.item }), () => {
    deleteIngredient(S, id);
    closeSheets();
    commit();
    toast(t('ing.deleted'));
  }, t('ing.deleteAction'));
}

/* ---------- data actions from the menu ---------- */

export function clearWeek() {
  confirmDo(t('clear.title'), t('clear.text'), () => {
    S.plan = [];
    S.checks = {};
    commit();
    toast(t('clear.done'));
  }, t('clear.action'));
}

export function wipeIngredients() {
  confirmDo(t('wipe.title'), t('wipe.text'), () => {
    S.ingredients = [];
    S.essentials = [];
    S.waste = [];
    S.checks = {};
    commit();
    toast(t('wipe.done'));
  }, t('wipe.action'));
}

/* ---------- gestures and the + button (S4) ---------- */

/* Row swipes. Each does the same thing as the row's button or menu item. */
function shopSwipe(row, dir) {
  const id = row.querySelector('[data-buy]')?.dataset.buy;
  if (!id || !!S.checks[id] === (dir === 'right')) return;   // already in that state
  setShopChecked(id, dir === 'right');
}

function pantrySwipe(row, dir) {
  setPantryStock(row, (x) => (dir === 'right' ? x.stock + pantryStep(x) : x.stock - pantryStep(x)));
}

function mealSwipe(card, dir) {
  if (dir === 'right') cookOne(card.dataset.meal);
  else removeMeal(card.dataset.meal);
}

/** The + sheet: a meal, an ingredient or a shopping item, each taken to where it is added. */
function openQuickSheet() { openSheet('quickSheet'); }

function quickMeal() { closeSheets(); openPane('plan'); openSheet('addSheet'); }
function quickIngredient() { closeSheets(); openIngredient(null); }
function quickShopping() {
  closeSheets();
  openPane('shop');
  setTimeout(() => $('#extraName').focus(), 50);
}

/** The next step behind an empty-state button (data-next). */
const NEXT_STEPS = {
  firstMeal: () => { openPane('plan'); S.plan.push(newMeal()); showNewMeal(); },
  quick: () => openQuickSheet(),
  ingredient: () => openIngredient(null),
  planner: () => openPane('week'),
};

/* Enter moves to the next field of the form; on the last field it does what it does by default. */
function enterMovesOn(e) {
  if (e.key !== 'Enter' || e.isComposing) return;
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || el.type === 'submit' || el.type === 'button') return;
  const form = el.closest('#ingForm, #extraForm');
  if (!form) return;
  const fields = $$('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])', form)
    .filter((f) => f.getClientRects().length > 0);
  const next = fields[fields.indexOf(el) + 1];
  if (next) { e.preventDefault(); next.focus(); }
}

/* ---------- search (S4) ---------- */

const SEARCH_GROUPS = [['meals', 'search.meals'], ['saved', 'search.saved'], ['ingredients', 'search.ings'], ['pantry', 'search.pantry']];

function renderSearch() {
  const query = $('#globalSearch').value;
  const box = $('#searchResults');
  if (!query.trim()) {
    box.innerHTML = prefs.recent.length
      ? `<p class="meta">${esc(t('search.recent'))}</p><div class="filters">${prefs.recent.map((q) =>
          `<button type="button" class="chip" data-recent="${esc(q)}">${esc(q)}</button>`).join('')}</div>`
      : `<p class="meta">${esc(t('search.hint'))}</p>`;
    return;
  }
  const res = searchAll(S, query, S.lang, autoWords());
  const found = SEARCH_GROUPS.filter(([key]) => res[key].length);
  box.innerHTML = found.length
    ? found.map(([key, title]) => `<h3 class="searchGroup">${esc(t(title))}</h3>` + res[key].map((r) =>
        `<button type="button" class="choice" data-hit="${key}" data-id="${esc(r.id)}" data-label="${esc(r.label)}">${esc(r.label)}</button>`).join('')).join('')
    : `<div class="empty">${esc(t('search.none'))}</div>`;
}

function rememberSearch() {
  prefs.recent = pushRecent(prefs.recent, $('#globalSearch').value);
  savePrefs();
}

/** Opens a search result where it lives: the meal in Meals, the recipe, the ingredient editor, or the pantry row. */
function openHit(kind, id, label) {
  rememberSearch();
  closeSheets();
  if (kind === 'meals') {
    openPane('plan');
    const m = S.plan.find((x) => x.id === id);
    if (!m) return;
    m.open = true;
    commit();
    $(`[data-meal="${id}"]`)?.scrollIntoView({ block: 'center' });
  } else if (kind === 'saved') {
    $('#savedSearch').value = label;
    openSheet('savedSheet');
    renderSaved();
  } else if (kind === 'ingredients') {
    openIngredient(id);
  } else {
    openPane('pantry');
    $('#pantrySearch').value = label;
    renderPantry();
  }
}

function openSearch() {
  $('#globalSearch').value = '';
  renderSearch();
  openSheet('searchSheet');
}

/* ---------- wiring ---------- */

export function initUi() {
  loadPrefs();
  initNav(() => showPane('week'));
  $$('.navBtn').forEach((b) => b.addEventListener('click', () => openPane(b.dataset.target)));
  $('#manageItems').onclick = () => openPane('ings');
  $('#backFromHelp').onclick = () => openPane('week');

  // Schedule
  $('#weekGrid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b) return;
    S.matrix[b.dataset.day][b.dataset.slot] = !S.matrix[b.dataset.day][b.dataset.slot];
    commit();
  });
  $('#weekTotal').addEventListener('click', (e) => {
    if (!e.target.closest('#distributePortions')) return;
    if (distributePortions(S)) { commit(); toast(t('week.distributed')); }
  });
  $('#resetWeek').onclick = () => {
    for (const d of DAYS) for (const s of SLOTS) S.matrix[d][s] = s !== 'Snack';
    commit();
    toast(t('week.restored'));
  };

  // Meals
  $('#add').onclick = () => openSheet('addSheet');
  $('#meals').addEventListener('click', onMealsClick);
  $('#meals').addEventListener('change', onMealsChange);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-more]') && !e.target.closest('.more')) $$('.more').forEach((m) => m.classList.add('hide'));
  });
  $('#scratch').onclick = () => { S.plan.push(newMeal()); showNewMeal(); };
  $('#savedChoice').onclick = () => { closeSheets(); openSheet('savedSheet'); renderSaved(); };
  $('#savedSearch').oninput = renderSaved;
  $('#savedSheet').addEventListener('click', onSavedClick);

  // Pantry
  $('#pantrySearch').oninput = renderPantry;
  $('#pantryList').addEventListener('click', onPantryClick);
  $('#pantryList').addEventListener('change', onPantryChange);
  $('#cook').onclick = cookMeals;

  // Shopping
  $('#shopping').addEventListener('change', onShoppingChange);
  $('#shoppingSort').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]');
    if (!b) return;
    shopSort = b.dataset.sort;
    renderSortBars();
    renderShopping();
  });
  $('#receive').onclick = () => {
    const n = receivePurchases(S);
    if (!n) return toast(t('shop.checkFirst'));
    commit();
    toast(t('shop.received'));
  };
  $('#inStore').onclick = openInStore;
  $('#storePick').addEventListener('change', () => { inStore = $('#storePick').value; renderInStore(); });
  $('#storeList').addEventListener('click', onInStoreClick);
  $('#storeList').addEventListener('change', onInStoreChange);
  $('#cheapest').onchange = () => { S.settings.cheapest = $('#cheapest').checked; commit(); };
  $('#copy').onclick = copyList;
  $('#shareList').onclick = shareList;
  $('#shareList').classList.toggle('hide', !navigator.share);
  $('#uncheck').onclick = () => { S.checks = {}; S.extras.forEach((x) => { x.checked = false; }); commit(); };
  $('#extras').addEventListener('change', onExtrasChange);
  $('#extras').addEventListener('click', onExtrasClick);
  $('#extraForm').addEventListener('submit', (e) => { e.preventDefault(); addExtra(); });
  $('#essentials').addEventListener('change', onEssentialsChange);
  $('#essentials').addEventListener('click', onEssentialsClick);
  $('#addEssential').onclick = () => { $('#essentialName').value = ''; openSheet('essentialSheet'); setTimeout(() => $('#essentialName').focus(), 50); };
  $('#saveEssential').onclick = saveEssential;
  $('#essentialName').onkeydown = (e) => { if (e.key === 'Enter') saveEssential(); };

  // Ingredients
  $('#ingSearch').oninput = renderIngredients;
  $('#ingredientTypeFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter-type]');
    if (!b) return;
    ingFilter = b.dataset.filterType;
    renderIngredients();
  });
  $('#ingredientSort').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]');
    if (!b) return;
    ingSort = b.dataset.sort;
    renderSortBars();
    renderIngredients();
  });
  $('#newIng').onclick = () => openIngredient(null);
  $('#ingList').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.edit) openIngredient(b.dataset.edit);
    else if (b.dataset.remove) removeIngredient(b.dataset.remove);
  });
  $('#ingForm').addEventListener('click', onIngFormClick);
  $('#ingForm').addEventListener('input', onIngFormInput);
  $('#ingForm').addEventListener('change', onIngFormChange);
  initPicker();
  $('#saveIng').onclick = saveIngredient;
  $('#delIng').onclick = () => { if (editingId) removeIngredient(editingId); };

  $('#reset').onclick = clearWeek;
  $('#wipe').onclick = wipeIngredients;
  $('#newWeekMenu').onclick = startNewWeekAsk;

  // Pantry filter, the low-stock chip row and the backup reminder.
  $('#pantryFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pantry-filter]');
    if (!b) return;
    pantryFilter = b.dataset.pantryFilter;
    renderPantry();
  });
  $('#backupReminder').addEventListener('click', (e) => {
    if (!e.target.closest('[data-dismiss-reminder]')) return;
    reminderDismissed = true;
    renderBackupStatus();
  });
  $('#newWeekCard').addEventListener('click', (e) => {
    if (e.target.closest('[data-new-week]')) startNewWeekAsk();
  });

  // S5: Planner strip, variety chips, planning tools and the template sheet.
  $('#useSoon').addEventListener('click', (e) => {
    const b = e.target.closest('[data-edit-ing]');
    if (b) openIngredient(b.dataset.editIng);
  });
  $('#varietyChips').addEventListener('click', onVarietyClick);
  $('#surpriseBtn').onclick = () => addMealsWithUndo(() => surprisePlan(S, Math.random, S.settings.varietyMax), t('surprise.none'));
  $('#copyLastBtn').onclick = () => addMealsWithUndo(() => copyLastWeek(S), t('copy.none'));
  $('#templatesBtn').onclick = openTemplates;
  $('#tplSave').onclick = saveCurrentTemplate;
  $('#tplList').addEventListener('click', onTemplateClick);
  $('#tplList').addEventListener('change', onTemplateRename);
  $('#varietyMenu').onclick = openVarietyMenu;

  // S5: pantry order, discard (sheet and the editor's More section), and the saved-recipe lists.
  $('#pantrySort').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pantry-sort]');
    if (!b) return;
    pantrySortMode = b.dataset.pantrySort;
    renderPantry();
  });
  $('#discardSave').onclick = discardSave;
  $('#ingForm').addEventListener('click', (e) => {
    if (e.target.closest('[data-discard-editor]')) discardAsk(editingId);
  });

  // First-run welcome card (Planner, Pantry and Meals share one handler).
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-welcome]');
    if (b) onWelcome(b.dataset.welcome);
  });

  // S4: empty-state next steps, the + button and its sheet, search, hints and gestures.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-next]');
    if (b) NEXT_STEPS[b.dataset.next]?.();
  });
  $('#fab').onclick = openQuickSheet;
  $('#quickMeal').onclick = quickMeal;
  $('#quickIng').onclick = quickIngredient;
  $('#quickShop').onclick = quickShopping;
  $('#searchBtn').onclick = openSearch;
  $('#globalSearch').oninput = renderSearch;
  $('#globalSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') rememberSearch(); });
  $('#searchResults').addEventListener('click', (e) => {
    const hit = e.target.closest('[data-hit]');
    if (hit) return openHit(hit.dataset.hit, hit.dataset.id, hit.dataset.label);
    const recent = e.target.closest('[data-recent]');
    if (recent) { $('#globalSearch').value = recent.dataset.recent; renderSearch(); }
  });
  $('#gestureHintOk').onclick = dismissHint;
  $('#ingForm').addEventListener('keydown', enterMovesOn);
  $('#extraForm').addEventListener('keydown', enterMovesOn);

  bindGestures({ root: $('#shopping'), selector: '.shop', onSwipe: shopSwipe, onPress: (row) => shopMenu(row.querySelector('[data-buy]')?.dataset.buy) });
  bindGestures({ root: $('#pantryList'), selector: '.pantryRow', onSwipe: pantrySwipe });
  bindGestures({ root: $('#meals'), selector: '.meal > .summary', target: (el) => el.parentElement,
    onSwipe: (row, dir) => mealSwipe(row.parentElement, dir), onPress: (row) => mealMenu(row.parentElement.dataset.meal) });
  bindGestures({ root: $('#ingList'), selector: '.listrow', onPress: (row) => ingredientMenu(row.dataset.ing) });
}
