import test from 'node:test';
import assert from 'node:assert/strict';
import {
  migrate, swipeAction, foldText, searchAll, pushRecent, snapshotState, restoreSnapshot, saveStatus, applyCook,
} from '../js/logic.js';
import { setLang, autoWords, DICT } from '../js/i18n.js';
import { bindGestures } from '../js/gestures.js';

/* ---------- swipe direction ---------- */

test('row gestures leave touch scrolling to the browser and keep mouse swipes', () => {
  const previousDocument = globalThis.document;
  const listeners = {};
  const swipes = [];
  const row = {
    style: {},
    classList: { add() {}, remove() {} },
    closest(selector) { return selector === '.row' ? this : null; },
  };
  const root = {
    addEventListener(type, listener) { listeners[type] = listener; },
    contains(target) { return target === row; },
  };
  globalThis.document = { addEventListener() {}, querySelector() { return null; } };
  try {
    bindGestures({ root, selector: '.row', onSwipe: (_row, direction) => swipes.push(direction) });
    const pointer = (pointerType, type, clientX) => listeners[type]({
      pointerType, pointerId: 1, button: 0, clientX, clientY: 0, target: row,
    });
    pointer('touch', 'pointerdown', 0);
    pointer('touch', 'pointermove', 90);
    pointer('touch', 'pointerup', 90);
    assert.deepEqual(swipes, []);
    let touchContextMenuPrevented = false;
    listeners.contextmenu({
      pointerType: 'touch', target: row, preventDefault() { touchContextMenuPrevented = true; },
    });
    assert.equal(touchContextMenuPrevented, false);
    pointer('mouse', 'pointerdown', 0);
    pointer('mouse', 'pointermove', 90);
    pointer('mouse', 'pointerup', 90);
    assert.deepEqual(swipes, ['right']);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('swipeAction: a long sideways move is right or left', () => {
  assert.equal(swipeAction(90, 4), 'right');
  assert.equal(swipeAction(-90, -3), 'left');
});

test('swipeAction: vertical movement is scrolling, never a swipe', () => {
  assert.equal(swipeAction(30, 50), null);      // mostly vertical
  assert.equal(swipeAction(-70, 70), null);     // a diagonal tie is still scrolling
  assert.equal(swipeAction(0, 200), null);
});

test('swipeAction: threshold edges', () => {
  assert.equal(swipeAction(60, 0), 'right');    // exactly the threshold counts
  assert.equal(swipeAction(59, 0), null);       // one pixel short does nothing
  assert.equal(swipeAction(-60, 0), 'left');
  assert.equal(swipeAction(-59, 0), null);
  assert.equal(swipeAction(40, 0, 40), 'right'); // a custom threshold
  assert.equal(swipeAction(0, 0), null);
});

test('swipeAction: negative and bad numbers', () => {
  assert.equal(swipeAction(-5, 0, -10), 'left', 'a negative threshold is treated as 0');
  assert.equal(swipeAction(NaN, 0), null);
  assert.equal(swipeAction(80, Infinity), null);
  assert.equal(swipeAction(undefined, 0), null);
});

/* ---------- accents and search ---------- */

test('foldText removes accents and lower-cases', () => {
  assert.equal(foldText('Jamón'), 'jamon');
  assert.equal(foldText('  Crème Brûlée '), 'creme brulee');
  assert.equal(foldText(null), '');
});

const SEARCH_STATE = migrate({
  ingredients: [
    { id: 'p1', item: 'Pollo', type: 'Protein', q: 150, unit: 'g', stock: 0, pkgs: [] },
    { id: 'p2', item: 'Polenta', type: 'Carb', q: 80, unit: 'g', stock: 500, pkgs: [] },
    { id: 'j1', item: 'Jamón', type: 'Protein', q: 40, unit: 'g', stock: 0, pkgs: [] },
    { id: 'c1', item: 'Chicken', type: 'Protein', q: 150, unit: 'g', stock: 0, pkgs: [] },
    { id: 'c2', item: 'Bean chili', type: 'Style', q: 50, unit: 'g', stock: 0, pkgs: [] },
  ],
  plan: [{ id: 'm1', protein: 'Chicken', carb: 'Polenta', servings: 2 }],
  saved: [{ id: 'r1', name: 'Pollo al horno', protein: 'Pollo', carb: 'Polenta', servings: 2 }],
});

test('searchAll: an empty or blank query returns empty groups', () => {
  const empty = { meals: [], saved: [], ingredients: [], pantry: [] };
  assert.deepEqual(searchAll(SEARCH_STATE, '', 'en'), empty);
  assert.deepEqual(searchAll(SEARCH_STATE, '   ', 'en'), empty);
});

test('searchAll: "pol" finds Pollo and Polenta in one list, and the saved recipe in its own group', () => {
  const res = searchAll(SEARCH_STATE, 'pol', 'en');
  const names = res.ingredients.map((r) => r.label).sort();
  assert.deepEqual(names, ['Polenta', 'Pollo']);
  assert.deepEqual(res.saved.map((r) => r.id), ['r1']);
});

test('searchAll: accent-free query finds an accented name', () => {
  assert.deepEqual(searchAll(SEARCH_STATE, 'jamon', 'es').ingredients.map((r) => r.label), ['Jamón']);
});

test('searchAll: names that start with the query rank before words inside a name', () => {
  const res = searchAll(SEARCH_STATE, 'chi', 'en');
  assert.deepEqual(res.ingredients.map((r) => r.label), ['Chicken', 'Bean chili']);
});

test('searchAll: a meal is found by its protein and is listed under Meals', () => {
  const res = searchAll(SEARCH_STATE, 'chicken', 'en');
  assert.deepEqual(res.meals.map((r) => r.id), ['m1']);
  assert.deepEqual(res.ingredients.map((r) => r.label), ['Chicken']);
});

test('searchAll: Pantry lists only ingredients with stock', () => {
  assert.deepEqual(searchAll(SEARCH_STATE, 'pol', 'en').pantry.map((r) => r.label), ['Polenta']);
  assert.deepEqual(searchAll(SEARCH_STATE, 'pollo', 'en').pantry, []);
});

test('searchAll: no match gives empty groups in every list', () => {
  const res = searchAll(SEARCH_STATE, 'zzz', 'en');
  assert.deepEqual(res, { meals: [], saved: [], ingredients: [], pantry: [] });
});

test('searchAll: a generated meal name is shown with the automatic-name words', () => {
  setLang('en');
  const state = migrate({ ingredients: [], plan: [{ id: 'g1', protein: 'Chicken breast', carb: 'Rice', servings: 1 }] });
  const res = searchAll(state, 'rice', 'en', autoWords());
  assert.equal(res.meals.length, 1);
  assert.equal(typeof res.meals[0].label, 'string');
  assert.ok(res.meals[0].label.length > 0);
});

/* ---------- recent searches ---------- */

test('pushRecent: newest first, no repeats (ignoring case and accents), at most five', () => {
  let list = [];
  for (const q of ['pollo', 'Jamón', 'rice', 'bean', 'soup', 'milk']) list = pushRecent(list, q);
  assert.deepEqual(list, ['milk', 'soup', 'bean', 'rice', 'Jamón']);
  assert.deepEqual(pushRecent(list, 'JAMON'), ['JAMON', 'milk', 'soup', 'bean', 'rice']);
});

test('pushRecent: blank queries are ignored and bad stored values are dropped', () => {
  assert.deepEqual(pushRecent(['a', '  ', 7, null, 'b'], '   '), ['a', 'b']);
  assert.deepEqual(pushRecent(undefined, 'x'), ['x']);
});

/* ---------- undo snapshot ---------- */

function sampleState() {
  return migrate({
    ingredients: [{ id: 'c', item: 'Chicken breast', q: 150, unit: 'g', stock: 1000, pkgs: [] }],
    plan: [{ id: 'm1', protein: 'Chicken breast', servings: 2 }],
    essentials: [{ id: 'e1', ingredientId: 'c', name: 'Chicken breast', qty: 1, needed: true }],
    checks: { c: true },
    extras: [{ id: 'x1', name: 'Paper towels', qty: 1, unit: '', checked: false }],
    lang: 'en',
    theme: 'sage',
  });
}

test('restoreSnapshot brings back meals, plan, ingredients, essentials, checks and extras exactly', () => {
  const S = sampleState();
  const before = JSON.parse(JSON.stringify(S));
  const snap = snapshotState(S);
  S.plan = [];
  S.ingredients[0].stock = 0;
  S.essentials = [];
  S.checks = {};
  S.extras = [];
  restoreSnapshot(S, snap);
  assert.deepEqual(
    { plan: S.plan, ingredients: S.ingredients, essentials: S.essentials, checks: S.checks, extras: S.extras, saved: S.saved },
    { plan: before.plan, ingredients: before.ingredients, essentials: before.essentials, checks: before.checks, extras: before.extras, saved: before.saved },
  );
});

test('restoreSnapshot changes nothing else: schedule, theme, language and backup date stay', () => {
  const S = sampleState();
  const snap = snapshotState(S);
  S.plan = [];
  S.matrix.Mon.Lunch = false;
  S.theme = 'ocean';
  S.lastBackup = '2026-12-03T10:00:00.000Z';
  restoreSnapshot(S, snap);
  assert.equal(S.matrix.Mon.Lunch, false, 'the schedule is not part of the undo');
  assert.equal(S.theme, 'ocean');
  assert.equal(S.lastBackup, '2026-12-03T10:00:00.000Z');
  assert.equal(S.plan.length, 1);
});

test('snapshotState takes a copy: later edits do not change it', () => {
  const S = sampleState();
  const snap = snapshotState(S);
  S.ingredients[0].stock = 5;
  S.checks.c = false;
  assert.equal(snap.ingredients[0].stock, 1000);
  assert.equal(snap.checks.c, true);
});

test('applyCook with ids cooks only those meals and leaves the others open', () => {
  const S = migrate({
    ingredients: [{ id: 'c', item: 'Chicken breast', q: 150, unit: 'g', stock: 1000, pkgs: [] }],
    plan: [
      { id: 'm1', protein: 'Chicken breast', servings: 2 },
      { id: 'm2', protein: 'Chicken breast', servings: 2 },
    ],
  });
  applyCook(S, ['m1']);
  assert.equal(S.plan.find((m) => m.id === 'm1').cooked, true);
  assert.equal(S.plan.find((m) => m.id === 'm2').cooked, false);
  assert.equal(S.ingredients[0].stock, 700);
});

/* ---------- save status line ---------- */

test('saveStatus returns one of the three messages', () => {
  assert.equal(saveStatus('', true).key, 'status.noBackup');
  assert.equal(saveStatus('not a date', true).key, 'status.noBackup');
  assert.deepEqual(saveStatus('2026-12-03T10:00:00.000Z', true), { key: 'status.backup', at: '2026-12-03T10:00:00.000Z' });
  assert.equal(saveStatus('2026-12-03T10:00:00.000Z', false).key, 'status.notSaved', 'a failed save wins over the backup date');
});

test('the status line messages exist in both languages with their placeholder', () => {
  for (const key of ['status.notSaved', 'status.noBackup', 'status.backup']) {
    assert.ok(DICT.en[key] && DICT.es[key], key);
  }
  assert.ok(DICT.en['status.backup'].includes('{date}') && DICT.es['status.backup'].includes('{date}'));
});
