import test from 'node:test';
import assert from 'node:assert/strict';

/* state.js needs localStorage, and it shows a toast through the page. Both are stubbed here. */
const store = new Map();
let failWrites = false;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { if (failWrites) throw new Error('QuotaExceededError'); store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
const toasts = [];
const toastEl = {
  set textContent(v) { toasts.push(v); },
  get textContent() { return toasts.at(-1) ?? ''; },
  classList: { add() {}, remove() {}, toggle() {} },
  replaceChildren() {},
  append() {},
};
globalThis.document = { querySelector: () => toastEl, body: { classList: { add() {}, remove() {}, toggle() {} } } };

const { load, save, S, STORAGE_KEY, UNREADABLE_KEY } = await import('../js/state.js');
const { t } = await import('../js/i18n.js');
const { defaultState } = await import('../js/logic.js');

const reset = () => { store.clear(); toasts.length = 0; };

test('load: "empty" on first run, with defaults', () => {
  reset();
  assert.equal(load(), 'empty');
  assert.deepEqual(S.ingredients, []);
});

test('load: "ok" for the current storage key', () => {
  reset();
  store.set(STORAGE_KEY, JSON.stringify(defaultState('en')));
  assert.equal(load(), 'ok');
});

test('load: "upgraded" when the data comes from an older key, and the old key is left alone', () => {
  reset();
  store.set('mealprep.v13', JSON.stringify({ ingredients: [{ item: 'Eggs', type: 'Protein', unit: 'unit' }] }));
  assert.equal(load(), 'upgraded');
  assert.equal(S.ingredients.length, 1);
  assert.ok(store.has('mealprep.v13'), 'older key is not removed');
});

test('load: "unreadable" for corrupt JSON; the raw copy is kept and an existing copy is never overwritten', () => {
  reset();
  store.set(STORAGE_KEY, '{not json');
  assert.equal(load(), 'unreadable');
  assert.equal(store.get(UNREADABLE_KEY), '{not json');
  assert.deepEqual(S.ingredients, [], 'the app runs with defaults');
  store.set(STORAGE_KEY, '{another broken copy');
  assert.equal(load(), 'unreadable');
  assert.equal(store.get(UNREADABLE_KEY), '{not json', 'the first copy stays');
});

test('save: returns false and warns once when storage throws', () => {
  reset();
  failWrites = true;
  try {
    assert.equal(save(), false);
    assert.equal(save(), false);
    const warnings = toasts.filter((x) => x === t('data.saveFailed'));
    assert.equal(warnings.length, 1, 'the warning appears once per session');
  } finally {
    failWrites = false;
  }
});

test('save: returns true when storage works', () => {
  reset();
  assert.equal(save(), true);
  assert.ok(store.get(STORAGE_KEY).includes('"ingredients"'));
});
