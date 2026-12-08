import test from 'node:test';
import assert from 'node:assert/strict';
import { migrate, parseQuickAdd, findByBarcode, loadStarter, bestByStatus, convert, shoppingRows, packText, defaultState } from '../js/logic.js';
import { starterIngredients } from '../js/starter.js';

test('voice: English spoken lines fill name, amount and unit', () => {
  assert.deepEqual(parseQuickAdd('two pounds of chicken thighs', 'en'), { name: 'chicken thighs', qty: 2, unit: 'lb' });
  assert.deepEqual(parseQuickAdd('a dozen eggs', 'en'), { name: 'eggs', qty: 12, unit: 'unit' });
  assert.deepEqual(parseQuickAdd('3 cups of rice', 'en'), { name: 'rice', qty: 3, unit: 'cup' });
  assert.deepEqual(parseQuickAdd('1.5 kg potatoes', 'en'), { name: 'potatoes', qty: 1.5, unit: 'kg' });
});

test('voice: Spanish spoken lines work the same way', () => {
  assert.deepEqual(parseQuickAdd('tres huevos', 'es'), { name: 'huevos', qty: 3, unit: 'unit' });
  assert.deepEqual(parseQuickAdd('dos libras de pollo', 'es'), { name: 'pollo', qty: 2, unit: 'lb' });
  assert.deepEqual(parseQuickAdd('media taza de avena', 'es'), { name: 'avena', qty: 0.5, unit: 'cup' });
});

test('voice: no number means one unit; unknown unit words stay in the name', () => {
  assert.deepEqual(parseQuickAdd('chicken thighs', 'en'), { name: 'chicken thighs', qty: 1, unit: 'unit' });
  assert.deepEqual(parseQuickAdd('  ', 'en'), { name: '', qty: 1, unit: 'unit' });
  assert.deepEqual(parseQuickAdd('two packs of gum', 'en'), { name: 'packs of gum', qty: 2, unit: 'unit' });
});

test('findByBarcode: trims the code, returns null for no match, and resolves duplicates to the first match', () => {
  const S = migrate({
    ingredients: [
      { id: 'a', item: 'Tofu', type: 'Protein', pkgs: [{ label: 'Box', qty: 400, barcode: ' 4001 ' }] },
      { id: 'b', item: 'Tofu two', type: 'Protein', pkgs: [{ label: 'Box', qty: 400, barcode: '4001' }, { label: 'Pack', qty: 2, barcode: '9' }] },
    ],
  });
  const hit = findByBarcode(S, ' 4001 ');
  assert.equal(hit.ingredient.id, 'a');
  assert.equal(hit.pkg.label, 'Box');
  assert.equal(findByBarcode(S, '9').ingredient.id, 'b');
  assert.equal(findByBarcode(S, '1234'), null);
  assert.equal(findByBarcode(S, '   '), null);
  assert.equal(findByBarcode(S, undefined), null);
});

test('loadStarter adds only names that are missing (case-insensitive) and returns the count', () => {
  const S = defaultState('en');
  const items = starterIngredients('en');
  const first = loadStarter(S, items);
  assert.equal(first, items.length);
  assert.equal(loadStarter(S, items), 0, 'running it twice does not duplicate');
  assert.equal(S.ingredients.length, items.length);
  const T = migrate({ ingredients: [{ item: 'eggs', type: 'Protein', unit: 'unit' }] });
  assert.equal(loadStarter(T, starterIngredients('en')), items.length - 1, 'existing "eggs" is kept');
  assert.equal(T.ingredients.filter((i) => i.item.toLowerCase() === 'eggs').length, 1);
});

test('starter pantry: names are unique in both languages, no weekly defaults, and the chicken conversion works', () => {
  for (const lang of ['en', 'es']) {
    const list = starterIngredients(lang);
    const names = list.map((i) => i.item.toLowerCase());
    assert.equal(new Set(names).size, names.length, `${lang} names unique`);
    const S = defaultState(lang);
    loadStarter(S, list);
    assert.equal(S.essentials.length, 0);
    assert.ok(S.ingredients.every((i) => i.type && i.unit));
  }
  const S = defaultState('en');
  loadStarter(S, starterIngredients('en'));
  const chicken = S.ingredients.find((i) => i.item === 'Chicken breast');
  assert.deepEqual(chicken.conv, { per: 200, unit: 'g' });
  near(convert(1, 'breast', 'g', chicken.conv), 200);
  S.plan = migrate({ plan: [{ id: 'm', protein: 'Chicken breast', servings: 3 }] }).plan;
  const row = shoppingRows(S).find((r) => r.x.item === 'Chicken breast');
  assert.equal(packText(row.pack), '2 × Tray (500 g)');
});

test('best-by status: expired, soon (3 days or less), ok, and nothing without a date', () => {
  assert.equal(bestByStatus('2026-12-06', '2026-12-07'), 'expired');
  assert.equal(bestByStatus('2026-12-07', '2026-12-07'), 'soon');
  assert.equal(bestByStatus('2026-12-10', '2026-12-07'), 'soon');
  assert.equal(bestByStatus('2026-12-11', '2026-12-07'), 'ok');
  assert.equal(bestByStatus('', '2026-12-07'), '');
  assert.equal(bestByStatus('not a date', '2026-12-07'), '');
});

function near(a, b) { assert.ok(Math.abs(a - b) < 1e-6, `expected ${b}, got ${a}`); }
