/*
 * Screens of the offline laptop editor (S6). Renders into #app. Every rule is in editor-core.js
 * or logic.js; this file only reads forms, calls those rules and draws the result.
 * Nothing here writes to browser storage, cookies or the network.
 */
import { DAYS, SLOTS, TYPES, detectLang } from '../../js/logic.js';
import { setLang, typeLabel } from '../../js/i18n.js';
import {
  et, readBackupText, docView, saveIngredient, removeIngredientById, ingredientUses, saveRecipe, saveEssential,
  addEssentialByName, removeEssentialById, addExtra, saveExtra, removeExtra, validateDoc, isBlocked,
  changeSummary, exportDoc, exportFileName,
} from './editor-core.js';

const app = document.getElementById('app');
const dlg = document.getElementById('dlg');
const fileInput = document.getElementById('file');
const exportBtn = document.getElementById('exportBtn');

const ui = {
  lang: detectLang(), tab: 'ingredients', doc: null, baseline: null, file: '', converted: false,
  sel: null, selMeal: null, filter: '', notice: '', dirty: false,
};

const tx = (key, params) => et(ui.lang, key, params);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const byLabel = (a, b) => String(a).localeCompare(String(b), ui.lang);

const TABS = { ingredients: 'tabIngredients', recipes: 'tabRecipes', essentials: 'tabEssentials', week: 'tabWeek' };
const FIELD_KEY = {
  item: 'name', ingredient: 'name', q: 'amount', stock: 'stock', min: 'minStock', bestBy: 'bestBy',
  package: 'packages', barcode: 'barcode', conversion: 'conversion', servings: 'servings',
  defaultServings: 'defaultServings', protein: 'protein', carb: 'carb', style: 'style', cold: 'cold',
  hot: 'hot', dressings: 'dressings', qty: 'qty',
};
const names = (type) => ui.doc.data.ingredients.filter((i) => (type ? i.type === type : true)).map((i) => i.item).sort(byLabel);
const typeNames = (types) => ui.doc.data.ingredients.filter((i) => types.includes(i.type)).map((i) => i.item).sort(byLabel);

/* ---------- rendering ---------- */

function applyText() {
  document.documentElement.lang = ui.lang;
  document.title = tx('title');
  document.querySelectorAll('[data-ed]').forEach((el) => { el.textContent = tx(el.dataset.ed); });
}

function render() {
  setLang(ui.lang);
  applyText();
  if (!ui.doc) {
    app.innerHTML = `<div class="drop">${esc(tx('dropHint'))}</div>${ui.notice ? `<div class="notice">${esc(ui.notice)}</div>` : ''}`;
    exportBtn.disabled = true;
    ui.notice = '';
    return;
  }
  const problems = validateDoc(ui.doc);
  exportBtn.disabled = isBlocked(problems);
  const tabs = `<nav class="tabs" role="tablist">${Object.entries(TABS).map(([k, key]) =>
    `<button type="button" role="tab" aria-selected="${ui.tab === k}" data-act="tab" data-id="${k}">${esc(tx(key))}</button>`).join('')}</nav>`;
  app.innerHTML = [
    ui.notice ? `<div class="notice">${esc(ui.notice)}</div>` : '',
    ui.converted ? `<div class="problems">${esc(tx('converted'))}</div>` : '',
    problemsHtml(problems),
    tabs,
    ui.tab === 'recipes' ? recipesHtml() : ui.tab === 'essentials' ? essentialsHtml()
      : ui.tab === 'week' ? weekHtml() : ingredientsHtml(),
  ].join('');
  ui.notice = '';
}

function problemsHtml(problems) {
  if (!problems.length) return '';
  const blocking = isBlocked(problems);
  const items = problems.map((p) =>
    `<li>${esc(tx('section_' + p.section))} · ${esc(p.name)} · ${esc(tx(FIELD_KEY[p.field] || 'name'))}: ${esc(tx('code_' + p.code))}</li>`).join('');
  return `<div class="problems ${blocking ? 'blocked' : ''}"><strong>${esc(tx('problems'))} (${problems.length})</strong> — ${esc(tx(blocking ? 'blocked' : 'warnings'))}<ul>${items}</ul></div>`;
}

/* Ingredients */

function ingListHtml() {
  const q = ui.filter.trim().toLowerCase();
  return ui.doc.data.ingredients
    .filter((i) => !q || String(i.item).toLowerCase().includes(q))
    .slice().sort((a, b) => byLabel(a.item, b.item))
    .map((i) => `<button type="button" data-act="selIng" data-id="${esc(i.id)}" aria-current="${ui.sel === i.id}">${esc(i.item)}<small>${esc(typeLabel(i.type))}${i.bestBy ? ' · ' + esc(i.bestBy) : ''}</small></button>`)
    .join('');
}

function ingredientsHtml() {
  return `<div class="split"><div class="card">
      <div class="actions" style="margin-bottom:8px"><input type="search" id="filter" value="${esc(ui.filter)}" placeholder="${esc(tx('search'))}" style="flex:1"><button type="button" class="primary" data-act="newIng">${esc(tx('newIngredient'))}</button></div>
      <div class="list" id="ingList">${ingListHtml()}</div>
    </div>
    <div class="card" id="detail">${ingDetailHtml()}</div></div>`;
}

function selectOptions(list, current, blank = false) {
  const set = new Set(list);
  const all = current && !set.has(current) ? [...list, current] : list;
  return (blank ? `<option value="">—</option>` : '') + all.map((n) =>
    `<option value="${esc(n)}" ${n === current ? 'selected' : ''}>${esc(n)}${set.has(n) ? '' : esc(tx('notInList'))}</option>`).join('');
}

function ingDetailHtml() {
  if (!ui.sel) return `<p class="muted">${esc(tx('noSelection'))}</p>`;
  const isNew = ui.sel === 'new';
  const x = isNew ? { item: '', type: 'Protein', parent: '', q: 1, unit: 'unit', stock: 0, pkgs: [], notes: '' }
    : ui.doc.data.ingredients.find((i) => i.id === ui.sel);
  if (!x) return `<p class="muted">${esc(tx('err_missing'))}</p>`;
  const others = ui.doc.data.ingredients.filter((i) => i.id !== x.id).map((i) => i.item).sort(byLabel);
  const typeOpts = TYPES.map((T) => `<option value="${esc(T)}" ${T === x.type ? 'selected' : ''}>${esc(typeLabel(T))}</option>`).join('');
  const conv = x.conv || {};
  const field = (key, input, cls = '') => `<label class="${cls}">${esc(tx(key))}${input}</label>`;
  return `<h2 style="font-size:17px;margin:0 0 10px">${esc(isNew ? tx('newIngredient') : x.item)}</h2>
    <div class="grid">
      ${field('name', `<input data-f="item" value="${esc(x.item)}">`)}
      ${field('type', `<select data-f="type">${typeOpts}</select>`)}
      ${field('parent', `<select data-f="parent">${selectOptions(others, x.parent || '', true)}</select>`)}
      ${field('amount', `<input data-f="q" type="number" min="0" step="any" value="${esc(x.q)}">`)}
      ${field('unit', `<input data-f="unit" value="${esc(x.unit)}">`)}
      ${field('stock', `<input data-f="stock" type="number" min="0" step="any" value="${esc(x.stock)}">`)}
      ${field('bestBy', `<input data-f="bestBy" type="date" value="${esc(x.bestBy || '')}">`)}
      ${field('minStock', `<input data-f="min" type="number" min="0" step="any" value="${esc(x.min || '')}">`)}
      ${field('convPer', `<input data-f="convPer" type="number" min="0" step="any" value="${esc(conv.per || '')}">`)}
      ${field('convUnit', `<input data-f="convUnit" value="${esc(conv.unit || '')}">`)}
      ${field('notes', `<input data-f="notes" value="${esc(x.notes)}">`, 'wide')}
    </div>
    <h3>${esc(tx('packages'))}</h3>
    <div style="overflow:auto"><table class="pkg-table"><thead><tr>
      <th>${esc(tx('pkgLabel'))}</th><th>${esc(tx('pkgSize'))}</th><th>${esc(tx('pkgUnit'))}</th><th>${esc(tx('pkgPreferred'))}</th>
      <th>${esc(tx('barcode'))}</th><th>${esc(tx('store'))}</th><th>${esc(tx('price'))}</th><th></th></tr></thead>
      <tbody id="pkgBody">${(x.pkgs || []).map(pkgRowHtml).join('')}</tbody></table></div>
    <div class="addrow"><button type="button" data-act="addPkg">${esc(tx('addPackage'))}</button></div>
    <div class="row">
      ${isNew ? '' : `<button type="button" class="danger" data-act="delIng" data-id="${esc(x.id)}">${esc(tx('delete'))}</button>`}
      <button type="button" data-act="cancelIng">${esc(tx('cancel'))}</button>
      <button type="button" class="primary" data-act="saveIng">${esc(tx('save'))}</button>
    </div>`;
}

function pkgRowHtml(p) {
  return `<tr class="pkg-row">
    <td><input data-p="label" value="${esc(p.label)}"></td>
    <td><input data-p="qty" type="number" min="0" step="any" value="${esc(p.qty)}"></td>
    <td><input data-p="unit" value="${esc(p.unit || '')}"></td>
    <td><input type="radio" name="pref" data-p="pref" ${p.preferred ? 'checked' : ''} aria-label="${esc(tx('pkgPreferred'))}"></td>
    <td><input data-p="barcode" value="${esc(p.barcode || '')}" inputmode="numeric"></td>
    <td><input data-p="store" value="${esc(p.store || '')}"></td>
    <td><input data-p="price" type="number" min="0" step="any" value="${esc(p.price ?? '')}"></td>
    <td><button type="button" class="danger" data-act="delPkg">${esc(tx('remove'))}</button></td>
  </tr>`;
}

function readIngForm() {
  const f = (k) => app.querySelector(`#detail [data-f="${k}"]`)?.value ?? '';
  const pkgs = [...app.querySelectorAll('#detail .pkg-row')].map((row) => {
    const g = (k) => row.querySelector(`[data-p="${k}"]`);
    return {
      label: g('label').value, qty: g('qty').value, unit: g('unit').value, preferred: g('pref').checked,
      barcode: g('barcode').value, store: g('store').value, price: g('price').value,
    };
  });
  return {
    item: f('item'), type: f('type'), parent: f('parent'), q: f('q'), unit: f('unit'), stock: f('stock'),
    bestBy: f('bestBy'), min: f('min'), convPer: f('convPer'), convUnit: f('convUnit'), notes: f('notes'), pkgs,
  };
}

/* Recipes */

function recipesHtml() {
  const list = ui.doc.data.savedMeals.slice().sort((a, b) => byLabel(a.name || '', b.name || ''))
    .map((m) => `<button type="button" data-act="selMeal" data-id="${esc(m.id)}" aria-current="${ui.selMeal === m.id}">${esc(m.name || '—')}<small>${esc(m.protein || '')}${m.favorite ? ' · ★' : ''}</small></button>`).join('');
  const m = ui.doc.data.savedMeals.find((x) => x.id === ui.selMeal);
  let detail = `<p class="muted">${esc(tx('noSelection'))}</p>`;
  if (m) {
    const checks = (field, types, selected) => {
      const cands = typeNames(types);
      const all = [...new Set([...cands, ...selected])];
      return `<div class="checks">${all.map((n) => `<label><input type="checkbox" data-f="${field}" value="${esc(n)}" ${selected.includes(n) ? 'checked' : ''}> ${esc(n)}${cands.includes(n) ? '' : esc(tx('notInList'))}</label>`).join('')}</div>`;
    };
    const field = (key, input, cls = '') => `<label class="${cls}">${esc(tx(key))}${input}</label>`;
    detail = `<h2 style="font-size:17px;margin:0 0 10px">${esc(m.name || '—')}</h2>
      <div class="grid">
        ${field('name', `<input data-f="name" value="${esc(m.name || '')}">`)}
        ${field('protein', `<select data-f="protein">${selectOptions(typeNames(['Protein']), m.protein || '', true)}</select>`)}
        ${field('carb', `<select data-f="carb">${selectOptions(typeNames(['Carb']), m.carb || '', true)}</select>`)}
        ${field('style', `<select data-f="style">${selectOptions(typeNames(['Style']), m.style || '', true)}</select>`)}
        ${field('servings', `<input data-f="servings" type="number" min="0" step="1" value="${esc(m.servings)}">`)}
        ${field('defaultServings', `<input data-f="defaultServings" type="number" min="0" step="1" value="${esc(m.defaultServings ?? '')}">`)}
        <label class="wide"><span><input type="checkbox" data-f="favorite" ${m.favorite ? 'checked' : ''}> ${esc(tx('favorite'))}</span></label>
      </div>
      <h3>${esc(tx('cold'))}</h3>${checks('cold', ['Cold Veggie', 'Hot and Cold Veggie'], m.cold)}
      <h3>${esc(tx('hot'))}</h3>${checks('hot', ['Hot Veggie', 'Hot and Cold Veggie'], m.hot)}
      <h3>${esc(tx('dressings'))}</h3>${checks('dressings', ['Dressing'], m.dressings)}
      <div class="row"><button type="button" class="primary" data-act="saveMeal">${esc(tx('save'))}</button></div>`;
  }
  return `<div class="split"><div class="card"><div class="list">${list || `<p class="muted">—</p>`}</div></div>
    <div class="card" id="detail">${detail}</div></div>`;
}

function readRecipeForm() {
  const root = app.querySelector('#detail');
  const f = (k) => root.querySelector(`[data-f="${k}"]`)?.value ?? '';
  const checked = (k) => [...root.querySelectorAll(`input[data-f="${k}"]:checked`)].map((i) => i.value);
  return {
    name: f('name'), protein: f('protein'), carb: f('carb'), style: f('style'),
    cold: checked('cold'), hot: checked('hot'), dressings: checked('dressings'),
    servings: f('servings'), defaultServings: f('defaultServings'),
    favorite: root.querySelector('[data-f="favorite"]').checked,
  };
}

/* Essentials and extras */

function essentialsHtml() {
  const d = ui.doc.data;
  const ess = d.weeklyEssentials.map((e) => `<tr data-ess-row="${esc(e.id)}">
      <td>${esc(e.name)}</td>
      <td><input type="number" min="0" step="any" data-ess="qty" value="${esc(e.qty)}" style="width:110px"></td>
      <td><input type="checkbox" data-ess="needed" ${e.needed !== false ? 'checked' : ''} aria-label="${esc(tx('needed'))}"></td>
      <td><button type="button" class="danger" data-act="delEss" data-id="${esc(e.id)}">${esc(tx('remove'))}</button></td></tr>`).join('');
  const ext = d.extras.map((x) => `<tr data-ext-row="${esc(x.id)}">
      <td><input data-ext="name" value="${esc(x.name)}"></td>
      <td><input type="number" min="0" step="any" data-ext="qty" value="${esc(x.qty)}" style="width:110px"></td>
      <td><input data-ext="unit" value="${esc(x.unit || '')}" style="width:120px"></td>
      <td><button type="button" class="danger" data-act="delExtra" data-id="${esc(x.id)}">${esc(tx('remove'))}</button></td></tr>`).join('');
  return `<datalist id="ingNames">${names().map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    <div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">${esc(tx('essentials'))}</h3>
      <div style="overflow:auto"><table><thead><tr><th>${esc(tx('name'))}</th><th>${esc(tx('qty'))}</th><th>${esc(tx('needed'))}</th><th></th></tr></thead>
      <tbody>${ess || `<tr><td colspan="4" class="muted">${esc(tx('none'))}</td></tr>`}</tbody></table></div>
      <div class="addrow"><label>${esc(tx('name'))}<input id="essName" list="ingNames" style="min-width:220px"></label>
        <button type="button" data-act="addEss">${esc(tx('addEssential'))}</button></div></div>
    <div class="card"><h3 style="margin-top:0">${esc(tx('extras'))}</h3>
      <div style="overflow:auto"><table><thead><tr><th>${esc(tx('extraName'))}</th><th>${esc(tx('qty'))}</th><th>${esc(tx('unit'))}</th><th></th></tr></thead>
      <tbody>${ext || `<tr><td colspan="4" class="muted">${esc(tx('none'))}</td></tr>`}</tbody></table></div>
      <div class="addrow"><label>${esc(tx('extraName'))}<input id="extName" style="min-width:200px"></label>
        <label>${esc(tx('qty'))}<input id="extQty" type="number" min="0" step="any" style="width:110px"></label>
        <label>${esc(tx('unit'))}<input id="extUnit" style="width:120px"></label>
        <button type="button" data-act="addExtra">${esc(tx('addExtra'))}</button></div></div>`;
}

/* Week: view only */

function weekHtml() {
  const d = ui.doc.data;
  const mx = d.matrix || {};
  const rows = DAYS.map((day) => `<tr><td>${esc(day)}</td>${SLOTS.map((s) => `<td>${mx[day]?.[s] ? '✓' : ''}</td>`).join('')}</tr>`).join('');
  const meals = d.currentMealPlan.map((m) => {
    const title = m.name || [m.protein, m.carb, m.style].filter(Boolean).join(' · ') || '—';
    return `<li>${esc(title)} · ${esc(tx('servings'))} ${esc(m.servings)}${m.cooked ? ' ✓' : ''}</li>`;
  }).join('');
  return `<div class="card"><p class="muted" style="margin-top:0">${esc(tx('weekReadOnly'))}</p>
    <h3>${esc(tx('matrix'))}</h3><div style="overflow:auto"><table><thead><tr><th></th>${SLOTS.map((s) => `<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    <h3>${esc(tx('planList'))}</h3><ul>${meals || `<li class="muted">${esc(tx('none'))}</li>`}</ul>
    <p class="muted">${esc(tx('wasteCount'))}: ${d.waste?.length || 0}. ${esc(tx('viewOnlyNote'))}</p></div>`;
}

/* ---------- actions ---------- */

function edited() { ui.dirty = true; }

function saveIngFromForm() {
  const id = ui.sel === 'new' ? null : ui.sel;
  const res = saveIngredient(ui.doc, readIngForm(), id);
  if (!res.ok) { ui.notice = tx('err_' + res.error, { name: res.name || '' }); return; }
  ui.sel = res.id;
  edited();
  ui.notice = tx('saved');
}

function deleteIngFromForm(id) {
  const x = ui.doc.data.ingredients.find((i) => i.id === id);
  if (!x) return;
  const uses = ingredientUses(ui.doc, id);
  if (!window.confirm(tx('confirmDelete', { name: x.item, refs: uses ? tx('refs', { n: uses }) : '' }))) return;
  removeIngredientById(ui.doc, id);
  ui.sel = null;
  edited();
  ui.notice = tx('deleted');
}

function addPkgRow() {
  document.getElementById('pkgBody').insertAdjacentHTML('beforeend', pkgRowHtml({ qty: 1 }));
}

function saveMealFromForm() {
  const ok = saveRecipe(ui.doc, ui.selMeal, readRecipeForm());
  if (ok) { edited(); ui.notice = tx('saved'); }
}

function addEssFromForm() {
  const res = addEssentialByName(ui.doc, app.querySelector('#essName').value);
  if (res.status === 'empty') ui.notice = tx('err_empty');
  else if (res.status === 'exists') ui.notice = tx('essExists');
  else { edited(); ui.notice = tx('saved'); }
}

function addExtraFromForm() {
  const x = addExtra(ui.doc, {
    name: app.querySelector('#extName').value, qty: app.querySelector('#extQty').value,
    unit: app.querySelector('#extUnit').value,
  });
  if (!x) ui.notice = tx('err_empty');
  else { edited(); ui.notice = tx('saved'); }
}

function openFile(file) {
  if (!file) return;
  if (ui.doc && ui.dirty && !window.confirm(tx('confirmReplace'))) return;
  const reader = new FileReader();
  reader.onload = () => {
    const res = readBackupText(String(reader.result));
    if (!res.ok) {
      ui.notice = tx('reason_' + res.reason);   // the open file, if any, is kept
    } else {
      ui.doc = res.doc;
      ui.baseline = structuredClone(res.doc);
      ui.file = file.name;
      ui.converted = res.converted;
      ui.dirty = false;
      ui.sel = null;
      ui.selMeal = null;
      ui.notice = tx('opened', { file: file.name });
    }
    render();
  };
  reader.readAsText(file);
  fileInput.value = '';
}

function openHelp() {
  dlg.innerHTML = `<h2>${esc(tx('help'))}</h2><p>${esc(tx('helpText'))}</p><p class="muted">${esc(tx('helpPrivacy'))}</p>
    <div class="row"><button type="button" data-act="closeDlg">${esc(tx('close'))}</button></div>`;
  dlg.showModal();
}

function openExport() {
  const problems = validateDoc(ui.doc);
  const blocked = isBlocked(problems);
  const { changes, counts } = changeSummary(ui.baseline, ui.doc);
  const line = (key, c) => `<tr><td>${esc(tx(key))}</td><td>${c.added}</td><td>${c.changed}</td><td>${c.removed}</td></tr>`;
  dlg.innerHTML = `<h2>${esc(tx('exportTitle'))}</h2>
    <p class="muted">${esc(tx('changes'))}</p>
    <table><thead><tr><th></th><th>${esc(tx('added'))}</th><th>${esc(tx('changed'))}</th><th>${esc(tx('removed'))}</th></tr></thead><tbody>
      ${line('section_ingredients', changes.ingredients)}${line('section_recipes', changes.saved)}
      ${line('section_plan', changes.plan)}${line('section_essentials', changes.essentials)}
      <tr><td>${esc(tx('section_stock'))}</td><td colspan="3">${changes.pantry.changed}</td></tr></tbody></table>
    <p class="muted">${esc(tx('section_ingredients'))}: ${counts.ingredients} · ${esc(tx('section_recipes'))}: ${counts.recipes} · ${esc(tx('section_plan'))}: ${counts.meals} · ${esc(tx('section_essentials'))}: ${counts.essentials}</p>
    ${problemsHtml(problems) || `<p>${esc(tx('noProblems'))}</p>`}
    <div class="row">
      <button type="button" data-act="closeDlg">${esc(tx('close'))}</button>
      <button type="button" class="primary" data-act="download" ${blocked ? 'disabled' : ''}>${esc(tx('download'))}</button>
    </div>`;
  dlg.showModal();
}

function download() {
  if (isBlocked(validateDoc(ui.doc))) return;
  const out = exportDoc(ui.doc);
  const blob = new Blob([JSON.stringify(out, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', exportFileName());
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  ui.dirty = false;
  dlg.close();
  ui.notice = tx('ready');
  render();
}

/* ---------- events ---------- */

function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const id = el.dataset.id;
  switch (el.dataset.act) {
    case 'lang': ui.lang = ui.lang === 'en' ? 'es' : 'en'; break;
    case 'help': openHelp(); return;
    case 'export': openExport(); return;
    case 'download': download(); return;
    case 'closeDlg': dlg.close(); return;
    case 'tab': ui.tab = id; break;
    case 'selIng': ui.sel = id; break;
    case 'newIng': ui.sel = 'new'; break;
    case 'cancelIng': ui.sel = null; break;
    case 'saveIng': saveIngFromForm(); break;
    case 'delIng': deleteIngFromForm(id); break;
    case 'addPkg': addPkgRow(); return;
    case 'delPkg': el.closest('tr').remove(); return;
    case 'selMeal': ui.selMeal = id; break;
    case 'saveMeal': saveMealFromForm(); break;
    case 'delEss': if (removeEssentialById(ui.doc, id)) edited(); break;
    case 'addEss': addEssFromForm(); break;
    case 'addExtra': addExtraFromForm(); break;
    case 'delExtra': if (removeExtra(ui.doc, id)) edited(); break;
    default: return;
  }
  render();
}

function onChange(e) {
  const t = e.target;
  const essRow = t.closest('[data-ess-row]');
  if (essRow) {
    const ok = saveEssential(ui.doc, essRow.dataset.essRow, {
      qty: essRow.querySelector('[data-ess="qty"]').value,
      needed: essRow.querySelector('[data-ess="needed"]').checked,
    });
    if (ok) edited();
    render();
    return;
  }
  const extRow = t.closest('[data-ext-row]');
  if (extRow) {
    const g = (k) => extRow.querySelector(`[data-ext="${k}"]`).value;
    if (saveExtra(ui.doc, extRow.dataset.extRow, { name: g('name'), qty: g('qty'), unit: g('unit') })) edited();
    else ui.notice = tx('err_empty');
    render();
  }
}

function onInput(e) {
  if (e.target.id !== 'filter') return;
  ui.filter = e.target.value;
  const list = document.getElementById('ingList');
  if (list) list.innerHTML = ingListHtml();
}

document.addEventListener('click', onClick);
app.addEventListener('change', onChange);
app.addEventListener('input', onInput);
fileInput.addEventListener('change', () => openFile(fileInput.files[0]));
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); openFile(e.dataTransfer?.files?.[0]); });
window.addEventListener('beforeunload', (e) => {
  if (!ui.dirty) return;
  e.preventDefault();
  e.returnValue = '';
});

render();
