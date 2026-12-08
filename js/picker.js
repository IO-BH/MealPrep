/*
 * Searchable choice sheet for long lists. One sheet (#pickerSheet) is reused by every caller.
 * Single choice closes on pick (tapping the chosen item clears it). Multi choice stays open
 * until Done. Each change is reported at once through onChange, so callers save as they go.
 */
import { $, esc, openSheet, closeSheet } from './dom.js';
import { t } from './i18n.js';

/* Lists longer than this get a search box. */
export const LONG_LIST = 8;

let current = null; // { items, multi, chosen, onChange, onNew }

function renderList() {
  const q = $('#pickerSearch').value.trim().toLowerCase();
  const rows = current.items.filter((x) => !q || x.toLowerCase().includes(q));
  $('#pickerList').innerHTML = rows.map((x) => {
    const on = current.chosen.includes(x);
    return `<button type="button" class="pickRow ${on ? 'on' : ''}" data-pick-value="${esc(x)}" aria-pressed="${on}">` +
      `<span class="pickMark" aria-hidden="true">${on ? '✓' : ''}</span><span>${esc(x)}</span></button>`;
  }).join('') || (q && current.onNew
    ? `<button type="button" class="btn secondary wide" data-pick-create="1">${esc(t('picker.create', { name: $('#pickerSearch').value.trim() }))}</button>`
    : `<div class="empty">${esc(t('picker.none'))}</div>`);
}

/** Opens the sheet. items are strings; selected is an array of the chosen strings. onNew(name) adds a new item. */
export function openPicker({ title, items, multi = false, selected = [], onChange, onNew }) {
  current = { items, multi, chosen: [...selected], onChange, onNew };
  $('#pickerTitle').textContent = title;
  $('#pickerSearch').value = '';
  $('#pickerSearch').classList.toggle('hide', items.length <= LONG_LIST);
  $('#pickerNew').classList.toggle('hide', !onNew);
  renderList();
  openSheet('pickerSheet');
  if (items.length > LONG_LIST) setTimeout(() => $('#pickerSearch').focus(), 50);
}

function onListClick(e) {
  const create = e.target.closest('[data-pick-create]');
  if (create && current) {
    const make = current.onNew, name = $('#pickerSearch').value.trim();
    closeSheet('pickerSheet');
    return make?.(name);
  }
  const b = e.target.closest('[data-pick-value]');
  if (!b || !current) return;
  const v = b.dataset.pickValue;
  if (current.multi) {
    current.chosen = current.chosen.includes(v) ? current.chosen.filter((x) => x !== v) : [...current.chosen, v];
    renderList();
    return current.onChange([...current.chosen]);
  }
  current.chosen = current.chosen.includes(v) ? [] : [v];
  current.onChange([...current.chosen]);
  closeSheet('pickerSheet');
}

/** Wires the sheet once, at start-up. */
export function initPicker() {
  $('#pickerList').addEventListener('click', onListClick);
  $('#pickerSearch').addEventListener('input', () => { if (current) renderList(); });
  $('#pickerNew').onclick = () => {
    const make = current?.onNew;
    closeSheet('pickerSheet');
    make?.('');
  };
}
