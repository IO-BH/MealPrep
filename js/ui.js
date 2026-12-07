/*
 * Views and interaction. Reads state, renders it, and routes user actions to the
 * operations in logic.js. State changes always go through commit() in state.js.
 */
import { S, commit, save } from './state.js';
import {
  TYPES, DAYS, SLOTS, ESSENTIAL_TYPE, fmt, lc, ofType, veggies, byId,
  mealTitle, mealMeta, isBlankMeal, newMeal, duplicateMeal, saveMealAsRecipe, addSavedToPlan,
  savedFilterCandidates, filterSaved, activePortions, openMeals, activeMeals,
  distributePortions, shoppingRows, sortShoppingRows, packText, applyCook, receivePurchases,
  pantryStep, setStock, ingredientRefCount, upsertIngredient, deleteIngredient,
  addEssential, removeEssential,
} from './logic.js';
import { $, $$, esc, toast, confirmDo, openSheet, closeSheets } from './dom.js';
import { t, tn, tl, typeLabel, applyStatic } from './i18n.js';

/* ---------- view state (not saved) ---------- */

let pane = 'week';
let ingSort = 'name', ingFilter = '', shopSort = 'category';
let savedFilter = 'All';
const have = new Set();
let editingId = null, packageDraft = [];

const PANE_TITLES = { week: 'title.week', plan: 'title.plan', pantry: 'title.pantry', shop: 'title.shop', ings: 'title.ings', help: 'title.help' };
const SAVED_FILTERS = ['All', 'Favorites', 'Recent', 'Protein', 'Carb', 'Style', 'Ingredient'];
const UNITS = ['g', 'kg', 'oz', 'lb', 'ml', 'L', 'unit', 'serving', 'breast', 'tortilla'];

/* ---------- navigation and chrome ---------- */

export function openPane(id) {
  pane = id;
  $$('.pane').forEach((p) => p.classList.toggle('on', p.id === id));
  $$('.navBtn').forEach((b) => b.classList.toggle('on', b.dataset.target === id));
  window.scrollTo(0, 0);
  updateChrome();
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
  renderEssentials();
  renderIngredients();
  renderSortBars();
}

/* ---------- weekly schedule ---------- */

function renderWeek() {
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
}

/* ---------- meals ---------- */

function mealCard(m, i) {
  const title = isBlankMeal(m) ? t('meals.fallback', { n: i + 1 }) : mealTitle(m);
  const info = [mealMeta(m), tn('meals.servings', m.servings),
    m.cooked ? t('meals.cooked') : m.servings === 0 ? t('meals.notCounted') : ''].filter(Boolean).join(' · ');

  const pick = (key, type) => {
    const list = ofType(S, type);
    return `<div class="field wide"><label>${esc(t('meals.' + key))}</label><div class="selectorGroup" role="group" aria-label="${esc(t('meals.' + key))}">` +
      (list.map((x) => `<button type="button" class="selectorBtn ${m[key] === x.item ? 'on' : ''}" data-pick="${key}" data-v="${esc(x.item)}" data-id="${m.id}" aria-pressed="${m[key] === x.item}">${esc(x.item)}</button>`).join('') ||
        `<span class="meta">${esc(t('meals.noneOfType', { type: typeLabel(type) }))}</span>`) +
      '</div></div>';
  };
  const toggles = (key, list) => list.map((x) =>
    `<button type="button" class="toggle ${m[key].includes(x.item) ? 'on' : ''}" data-t="${key}" data-v="${esc(x.item)}" data-id="${m.id}" aria-pressed="${m[key].includes(x.item)}">${esc(x.item)}</button>`).join('') ||
    `<span class="meta">${esc(t('meals.nothingToChoose'))}</span>`;

  return `<article class="card meal"><button class="summary" type="button" data-open="${m.id}" aria-expanded="${m.open}">
    <strong>${esc(title)}</strong><span>${m.open ? '⌃' : '⌄'}</span><small>${esc(info)}</small></button>
    <div class="body ${m.open ? '' : 'hide'}"><div class="grid">
      <div class="field wide"><label>${esc(t('meals.name'))}</label><input data-k="name" data-id="${m.id}" value="${esc(m.custom ? m.name : mealTitle(m))}"></div>
      ${pick('protein', 'Protein')}${pick('carb', 'Carb')}${pick('style', 'Style')}
      <div class="field wide"><label>${esc(t('meals.servingsLabel'))}</label>
        <div class="serves">
          <button type="button" class="serveBtn" data-dec="${m.id}" aria-label="${esc(t('meals.decrease'))}">−</button>
          <input class="servingInput" type="number" min="0" step="1" value="${m.servings}" data-serv="${m.id}" aria-label="${esc(t('meals.servingsLabel'))}">
          <button type="button" class="serveBtn" data-inc="${m.id}" aria-label="${esc(t('meals.increase'))}">+</button>
          <span class="servingHint">${esc(t('meals.portions'))}</span>
        </div></div>
      <div class="field wide"><label>${esc(t('meals.dressings'))}</label><div class="toggles">${toggles('dressings', ofType(S, 'Dressing'))}</div></div>
      <div class="field"><label>${esc(t('meals.cold'))}</label><div class="toggles">${toggles('cold', veggies(S, 'Cold Veggie'))}</div></div>
      <div class="field"><label>${esc(t('meals.hot'))}</label><div class="toggles">${toggles('hot', veggies(S, 'Hot Veggie'))}</div></div>
    </div>
    <div class="actions">
      <button class="btn save" type="button" data-save="${m.id}">${esc(m.source ? t('meals.updateRecipe') : t('meals.saveRecipe'))}</button>
      <button class="btn secondary" type="button" data-more="${m.id}" aria-label="${esc(t('meals.more'))}" aria-haspopup="true">⋯</button>
      <div class="more hide" data-mm="${m.id}">
        ${m.custom ? `<button type="button" data-act="regen" data-id="${m.id}">${esc(t('meals.autoName'))}</button>` : ''}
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
    : `<div class="card empty">${esc(t('meals.empty'))}<br><button class="btn" type="button" data-action="addMeal">${esc(t('meals.addFirst'))}</button></div>`;
}

function onMealsClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, meal = (id) => S.plan.find((m) => m.id === id);
  if (d.action === 'addMeal') return openSheet('addSheet');
  if (d.open) { const m = meal(d.open); m.open = !m.open; return commit(); }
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
  if (d.save) {
    const m = meal(d.save), updating = !!m.source;
    saveMealAsRecipe(S, d.save, false);
    commit();
    return toast(t(updating ? 'meals.recipeUpdated' : 'meals.recipeSaved'));
  }
  if (d.more) return $(`[data-mm="${d.more}"]`).classList.toggle('hide');
  if (d.act) mealAction(d.act, meal(d.id));
}

function mealAction(act, m) {
  if (!m) return;
  if (act === 'regen') { m.name = ''; m.custom = false; return commit(); }
  if (act === 'dup') { duplicateMeal(S, m.id); commit(); return toast(t('meals.duplicated')); }
  if (act === 'saveas') { saveMealAsRecipe(S, m.id, true); commit(); return toast(t('meals.recipeSaved')); }
  if (act === 'uncook') {
    return confirmDo(t('meals.uncookTitle'), t('meals.uncookText'), () => { m.cooked = false; commit(); }, t('meals.markNotCooked'));
  }
  if (act === 'remove') {
    confirmDo(t('meals.removeTitle'), t('meals.removeText'), () => {
      S.plan = S.plan.filter((x) => x.id !== m.id);
      commit();
      toast(t('meals.removed'));
    }, t('meals.removeAction'));
  }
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
  $('#savedFilters').innerHTML = SAVED_FILTERS.map((f) =>
    `<button type="button" class="chip ${f === savedFilter ? 'on' : ''}" data-f="${f}">${esc(t('saved.f.' + f))}</button>`).join('');
  $('#have').innerHTML = savedFilterCandidates(S, savedFilter).map((x) =>
    `<button type="button" class="toggle ${have.has(x.item) ? 'on' : ''}" data-h="${esc(x.item)}" aria-pressed="${have.has(x.item)}">${esc(x.item)}</button>`).join('');
  const rows = filterSaved(S, { query: $('#savedSearch').value, filter: savedFilter, have });
  $('#savedList').innerHTML = rows.map(({ m, score }) =>
    `<div class="listrow"><strong><button class="favorite" type="button" data-fav="${m.id}" aria-pressed="${!!m.favorite}" aria-label="${esc(t('saved.favorite'))}">${m.favorite ? '★' : '☆'}</button>${esc(m.name)}</strong>
      <span class="row"><button class="btn secondary" type="button" data-use="${m.id}">${esc(t('saved.use'))}</button>
      <button class="btn secondary" type="button" data-del="${m.id}" aria-label="${esc(t('saved.delete'))}">×</button></span>
      <div class="meta">${score ? esc(t('saved.selected', { n: score, total: have.size })) + ' · ' : ''}${esc(mealMeta(m))}</div></div>`).join('') ||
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

/* ---------- pantry ---------- */

function renderPantry() {
  const q = lc($('#pantrySearch').value.trim());
  const rows = S.ingredients
    .filter((x) => !q || lc(`${x.item} ${x.type} ${typeLabel(x.type)}`).includes(q))
    .sort((a, b) => a.type.localeCompare(b.type) || a.item.localeCompare(b.item));
  let last = '';
  $('#pantryList').innerHTML = rows.length ? rows.map((x) => {
    const group = x.type !== last ? `<div class="pantryGroup">${esc(typeLabel(x.type))}</div>` : '';
    last = x.type;
    const pk = x.pkgs.find((p) => p.qty > 0);
    const pkg = pk ? `${pk.label || t('pantry.package')}: ${fmt(pk.qty)} ${x.unit}` : t('pantry.noPackage');
    return `${group}<div class="pantryRow" data-pantry-id="${x.id}">
      <div class="pantryName"><strong>${esc(x.item)}</strong><small>${esc(x.unit)} · ${esc(pkg)}</small></div>
      <div class="stockStepper">
        <button type="button" data-stock-minus aria-label="${esc(t('pantry.less', { name: x.item }))}">−</button>
        <input type="number" min="0" step="any" value="${fmt(x.stock)}" aria-label="${esc(t('pantry.quantity', { name: x.item }))}">
        <button type="button" data-stock-plus aria-label="${esc(t('pantry.more', { name: x.item }))}">+</button>
      </div></div>`;
  }).join('') : `<div class="empty">${esc(t(S.ingredients.length ? 'pantry.noMatch' : 'pantry.empty'))}</div>`;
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
}

function onPantryChange(e) {
  const row = e.target.closest('[data-pantry-id]');
  if (row && e.target.matches('input')) setPantryStock(row, (x, input) => input.value);
}

function cookMeals() {
  const n = activeMeals(S).length;
  if (!n) return toast(t('cook.none'));
  confirmDo(t('cook.title'), tn('cook.text', n), () => {
    applyCook(S);
    commit();
    toast(t('cook.done'));
  }, t('cook.action'));
}

/* ---------- shopping ---------- */

function renderShopping() {
  const rows = sortShoppingRows(shoppingRows(S), shopSort, S.checks);
  const box = $('#shopping');
  if (!rows.length) { box.innerHTML = `<div class="empty">${esc(t('shop.empty'))}</div>`; return; }
  let last = '', sep = false;
  box.innerHTML = rows.map((r) => {
    const done = !!S.checks[r.x.id];
    let head = '';
    if (shopSort === 'category' && r.x.type !== last) head = `<div class="shopGroup">${esc(typeLabel(r.x.type))}</div>`;
    if (shopSort === 'status' && done && !sep) { sep = true; head = `<div class="divider">${esc(t('shop.inCart'))}</div>`; }
    last = r.x.type;
    const pack = r.pack.configured
      ? packText(r.pack) + (r.pack.leftover > 0 ? ` · ${t('shop.left', { qty: fmt(r.pack.leftover), unit: r.x.unit })}` : '')
      : t('shop.noPackage');
    const sources = r.sources.map((s) => t('shop.src.' + s)).join(' + ');
    return `${head}<label class="shop ${done ? 'done' : ''}"><input type="checkbox" data-buy="${r.x.id}" ${done ? 'checked' : ''}>
      <span><strong>${esc(r.x.item)}</strong> · ${fmt(r.needed)} ${esc(r.x.unit)}<br><small>${esc(pack)} · ${esc(sources)}</small></span></label>`;
  }).join('');
}

function onShoppingChange(e) {
  const c = e.target.closest('[data-buy]');
  if (!c) return;
  if (c.checked) S.checks[c.dataset.buy] = true; else delete S.checks[c.dataset.buy];
  save();
  if (shopSort === 'status') renderShopping(); else c.closest('.shop').classList.toggle('done', c.checked);
}

function renderEssentials() {
  $('#essentials').innerHTML = S.essentials.length ? S.essentials.map((e) => {
    const x = byId(S, e.ingredientId);
    return `<div class="essentialRow"><label><input type="checkbox" data-essential-needed="${e.id}" ${e.needed ? 'checked' : ''}>
      <span><strong>${esc(e.name)}</strong><small>${esc(typeLabel(x ? x.type : ESSENTIAL_TYPE))}</small></span></label>
      <input class="essentialQty" type="number" min="0" step="any" value="${fmt(e.qty)}" data-essential-qty="${e.id}" aria-label="${esc(t('essential.qtyFor', { name: e.name }))}">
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
  const ess = S.essentials.find((x) => x.id === b.dataset.essentialRemove);
  if (!ess) return;
  confirmDo(t('essential.removeTitle'), t('essential.removeText', { name: ess.name }), () => {
    removeEssential(S, ess.id);
    commit();
    toast(t('essential.removed'));
  }, t('essential.removeAction'));
}

function saveEssential() {
  const res = addEssential(S, $('#essentialName').value);
  if (res.status === 'empty') return toast(t('essential.errEmpty'));
  closeSheets();
  commit();
  toast(t(res.status === 'exists' ? 'essential.exists' : 'essential.added'));
}

async function copyList() {
  const rows = sortShoppingRows(shoppingRows(S), 'category', S.checks);
  const text = rows.map((r) =>
    `${typeLabel(r.x.type)} | ${r.x.item}: ${fmt(r.needed)} ${r.x.unit}${r.pack.parts.length ? ` (${packText(r.pack)})` : ''}`).join('\n');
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
    `<div class="listrow"><strong>${esc(x.item)}</strong>
      <span class="ingredientActions"><button class="btn secondary" type="button" data-edit="${x.id}">${esc(t('common.edit'))}</button>
      <button class="btn danger removeIngredient" type="button" data-remove="${x.id}" aria-label="${esc(t('ing.deleteAria', { name: x.item }))}">×</button></span>
      <div class="meta">${esc(typeLabel(x.type))} · ${fmt(x.q)} ${esc(x.unit)} ${esc(t('ings.perServing'))}</div></div>`).join('') ||
    `<div class="empty">${esc(t(S.ingredients.length ? 'ings.noMatch' : 'ings.empty'))}</div>`;
}

function renderSortBars() {
  $$('#ingredientSort button').forEach((b) => b.classList.toggle('on', b.dataset.sort === ingSort));
  $$('#shoppingSort button').forEach((b) => b.classList.toggle('on', b.dataset.sort === shopSort));
}

function packageRowsHTML() {
  return packageDraft.map((p, i) => `<div class="pkgRow">
    <div class="field"><label>${esc(t('ing.packageLabel'))}</label><input data-pkg-label="${i}" value="${esc(p.label || '')}"></div>
    <div class="field"><label>${esc(t('ing.packageQty'))}</label><input type="number" min="0" step="any" data-pkg-qty="${i}" value="${fmt(p.qty)}"></div>
    <button type="button" class="btn danger" data-pkg-remove="${i}" aria-label="${esc(t('ing.removePackage'))}">×</button></div>`).join('');
}

function openIngredient(id = null) {
  editingId = id;
  const x = id ? byId(S, id) : { item: '', type: 'Protein', parent: '', q: 1, unit: 'unit', pkgs: [], notes: '' };
  if (!x) return;
  packageDraft = structuredClone(x.pkgs);
  $('#ingTitle').textContent = t(id ? 'ing.edit' : 'ing.new');
  $('#ingForm').innerHTML = `
    <div class="field wide"><label for="fi">${esc(t('ing.name'))}</label><input id="fi" value="${esc(x.item)}" autocomplete="off"></div>
    <div class="field wide"><label>${esc(t('ing.type'))}</label>
      <div id="typeSelector" class="selectorGroup" role="group">${TYPES.map((v) =>
        `<button type="button" data-type="${esc(v)}" class="selectorBtn ${x.type === v ? 'on' : ''}">${esc(typeLabel(v))}</button>`).join('')}</div>
      <input id="ft" type="hidden" value="${esc(x.type)}"></div>
    <div class="field"><label for="fq">${esc(t('ing.amount'))}</label><input id="fq" type="number" step="any" min="0" value="${fmt(x.q)}"></div>
    <div class="field wide"><label for="fuText">${esc(t('ing.unit'))}</label>
      <div id="unitSelector" class="selectorGroup" role="group">${UNITS.map((u) =>
        `<button type="button" class="selectorBtn ${x.unit === u ? 'on' : ''}" data-unit="${u}">${u}</button>`).join('')}</div>
      <input id="fuText" value="${esc(x.unit)}" placeholder="${esc(t('ing.customUnit'))}"></div>
    <div id="parent" class="field wide ${x.type === 'Dressing Ingredient' ? '' : 'hide'}"><label for="fp">${esc(t('ing.parent'))}</label>
      <select id="fp"><option value="">${esc(t('common.none'))}</option>${ofType(S, 'Dressing').map((d) =>
        `<option value="${esc(d.item)}" ${d.item === x.parent ? 'selected' : ''}>${esc(d.item)}</option>`).join('')}</select></div>
    <div class="field wide"><div class="head"><label>${esc(t('ing.packages'))}</label>
      <button id="addPackageSize" type="button" class="btn secondary">${esc(t('ing.addPackage'))}</button></div>
      <div id="packageRows">${packageRowsHTML()}</div></div>
    <div class="field wide"><label for="fn">${esc(t('ing.notes'))}</label><textarea id="fn">${esc(x.notes)}</textarea></div>`;
  $('#delIng').classList.toggle('hide', !id);
  openSheet('ingSheet');
}

function onIngFormClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.type) {
    $('#ft').value = b.dataset.type;
    $$('#typeSelector button').forEach((x) => x.classList.toggle('on', x === b));
    $('#parent').classList.toggle('hide', b.dataset.type !== 'Dressing Ingredient');
  } else if (b.dataset.unit) {
    $('#fuText').value = b.dataset.unit;
    $$('#unitSelector button').forEach((x) => x.classList.toggle('on', x === b));
  } else if (b.id === 'addPackageSize') {
    packageDraft.push({ label: '', qty: 1 });
    $('#packageRows').innerHTML = packageRowsHTML();
  } else if (b.dataset.pkgRemove !== undefined) {
    packageDraft.splice(+b.dataset.pkgRemove, 1);
    $('#packageRows').innerHTML = packageRowsHTML();
  }
}

function onIngFormInput(e) {
  const el = e.target;
  if (el.dataset.pkgLabel !== undefined) packageDraft[+el.dataset.pkgLabel].label = el.value;
  else if (el.dataset.pkgQty !== undefined) packageDraft[+el.dataset.pkgQty].qty = Math.max(0, +el.value || 0);
  else if (el.id === 'fuText') $$('#unitSelector button').forEach((x) => x.classList.toggle('on', x.dataset.unit === el.value.trim()));
}

function saveIngredient() {
  const res = upsertIngredient(S, {
    item: $('#fi').value, type: $('#ft').value, parent: $('#fp').value, q: $('#fq').value,
    unit: $('#fuText').value, pkgs: packageDraft, notes: $('#fn').value,
  }, editingId);
  if (res.error === 'empty') return toast(t('ing.errEmpty'));
  if (res.error === 'duplicate') return toast(t('ing.errDuplicate', { name: res.name }));
  if (res.error) return toast(t('ing.errMissing'));
  closeSheets();
  commit();
  toast(t('ing.saved'));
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
    S.checks = {};
    commit();
    toast(t('wipe.done'));
  }, t('wipe.action'));
}

/* ---------- wiring ---------- */

export function initUi() {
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
  $('#copy').onclick = copyList;
  $('#uncheck').onclick = () => { S.checks = {}; commit(); };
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
  $('#saveIng').onclick = saveIngredient;
  $('#delIng').onclick = () => { if (editingId) removeIngredient(editingId); };

  $('#reset').onclick = clearWeek;
  $('#wipe').onclick = wipeIngredients;
}
