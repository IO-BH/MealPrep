import test from 'node:test';
import assert from 'node:assert/strict';
import {
  migrate, defaultState, shoppingRows, choosePacks, packText, receivePurchases, upsertIngredient,
  buildBackup, parseBackup, unitFamily, convert, pkgSizeInIngredientUnit, pantryStep, stockInPacks,
  changeUnit, cleanDate,
} from '../js/logic.js';
import { DICT } from '../js/i18n.js';

const ing = (o) => ({ item: 'X', type: 'Protein', q: 1, unit: 'g', stock: 0, pkgs: [], ...o });
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg || ''} expected ${b}, got ${a}`);

/* ---------- i18n parity (protects every string added in S2) ---------- */

const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('i18n: en and es have the same keys and the same placeholders', () => {
  const en = DICT.en, es = DICT.es;
  assert.deepEqual(Object.keys(en).filter((k) => !(k in es)), [], 'keys missing in es');
  assert.deepEqual(Object.keys(es).filter((k) => !(k in en)), [], 'keys missing in en');
  for (const k of Object.keys(en)) {
    assert.equal(placeholders(es[k]), placeholders(en[k]), `placeholders differ for ${k}`);
  }
});

/* ---------- conversions ---------- */

test('unitFamily and conversions between mass units', () => {
  assert.equal(unitFamily('g'), 'mass');
  assert.equal(unitFamily('LB'), 'mass');
  assert.equal(unitFamily('L'), 'volume');
  assert.equal(unitFamily('breast'), null);
  near(convert(1, 'kg', 'g'), 1000);
  near(convert(500, 'g', 'kg'), 0.5);
  near(convert(1, 'lb', 'oz'), 16);
  near(convert(16, 'oz', 'lb'), 1);
  near(convert(1, 'lb', 'g'), 453.59237, 'lb to g');
});

test('volume conversions are case-insensitive and include tbsp and cup', () => {
  near(convert(1, 'L', 'ml'), 1000);
  near(convert(1, 'l', 'ML'), 1000);
  near(convert(1, 'tbsp', 'tsp'), 3, 'tbsp to tsp');
  near(convert(1, 'cup', 'tbsp'), 16, 'cup to tbsp');
});

test('count units convert to mass or volume only through conv', () => {
  const conv = { per: 200, unit: 'g' };          // 1 breast = 200 g
  near(convert(3, 'breast', 'g', conv), 600);
  near(convert(600, 'g', 'breast', conv), 3);
  near(convert(2, 'breast', 'kg', conv), 0.4);
  assert.equal(convert(3, 'breast', 'g'), null);  // no conv → unknown
  assert.equal(convert(1, 'dozen', 'breast', conv), null);  // two count units → unknown
  assert.equal(convert(1, 'breast', 'ml', conv), null);     // conv is mass, target is volume
  assert.equal(convert(1, 'breast', 'g', { per: 0, unit: 'g' }), null);
});

test('same unit is unchanged and unknown units give null', () => {
  assert.equal(convert(7, 'unit', 'unit'), 7);
  assert.equal(convert(7, 'Serving', 'serving'), 7);
  assert.equal(convert(1, 'pinch', 'g'), null);
  assert.equal(convert(1, '', 'g'), null);
});

/* ---------- legacy and mixed packages ---------- */

test('legacy packages (no unit) keep their meaning and show no size', () => {
  const x = ing({ item: 'Rice', unit: 'g', pkgs: [{ label: 'Small', qty: 250 }, { label: 'Big', qty: 1000 }] });
  assert.equal(pkgSizeInIngredientUnit(x, x.pkgs[0]), 250);
  assert.equal(packText(choosePacks(x, 1100)), '1 × Small + 1 × Big');
  assert.equal(pantryStep(x), 250);
});

test('mixed packages: a 1 kg bag and a 250 g bag for 1100 g give the same waste logic in g', () => {
  const x = ing({ item: 'Oats', unit: 'g', pkgs: [{ label: 'Bag', qty: 1, unit: 'kg' }, { label: 'Small', qty: 250, unit: 'g' }] });
  const p = choosePacks(x, 1100);
  assert.equal(packText(p), '1 × Bag (1 kg) + 1 × Small (250 g)');
  near(p.leftover, 150);
});

test('conv case: 1 breast ≈ 200 g, tray 500 g, need 3 breasts → 2 trays, leftover 2 breasts (400 g)', () => {
  const x = ing({ item: 'Chicken breast', unit: 'breast', conv: { per: 200, unit: 'g' }, pkgs: [{ label: 'Tray', qty: 500, unit: 'g' }] });
  near(pkgSizeInIngredientUnit(x, x.pkgs[0]), 2.5, 'tray in breasts');
  const p = choosePacks(x, 3);
  assert.equal(packText(p), '2 × Tray (500 g)');
  near(p.leftover, 2, 'leftover in breasts');
  near(convert(p.leftover, 'breast', 'g', x.conv), 400, 'leftover in grams');
  assert.deepEqual(p.unusable, []);
});

test('unconvertible package is skipped and reported; configured reflects usable packages', () => {
  const x = ing({ item: 'Chicken breast', unit: 'breast', pkgs: [{ label: 'Tray', qty: 500, unit: 'g' }] });
  let p;
  assert.doesNotThrow(() => { p = choosePacks(x, 3); });
  assert.equal(p.configured, false);
  assert.deepEqual(p.parts, []);
  assert.deepEqual(p.unusable, ['Tray']);
  assert.equal(stockInPacks(x), null);
  assert.equal(pantryStep(x), 1);
  const mixed = ing({ item: 'Eggs', unit: 'unit', pkgs: [{ label: 'Carton', qty: 500, unit: 'g' }, { label: 'Dozen', qty: 12, unit: 'unit' }] });
  const q = choosePacks(mixed, 13);
  assert.equal(q.configured, true);
  assert.equal(packText(q), '2 × Dozen (12 unit)');
  assert.deepEqual(q.unusable, ['Carton']);
});

test('preferred package wins a tie in count and waste', () => {
  const x = ing({ item: 'Milk', unit: 'ml', pkgs: [{ label: 'A', qty: 500 }, { label: 'B', qty: 500, preferred: true }] });
  const p = choosePacks(x, 500);
  assert.equal(p.parts.length, 1);
  assert.equal(p.parts[0].label, 'B');
  assert.equal(pantryStep(x), 500);
});

test('pantryStep prefers the preferred usable package, else the first usable, else 1', () => {
  const x = ing({ item: 'Rice', unit: 'g', pkgs: [{ label: 'Bag', qty: 1, unit: 'kg' }, { label: 'Small', qty: 250, unit: 'g', preferred: true }] });
  assert.equal(pantryStep(x), 250);
  const y = ing({ item: 'Rice', unit: 'g', pkgs: [{ label: 'Bag', qty: 1, unit: 'kg' }] });
  assert.equal(pantryStep(y), 1000);
  assert.equal(pantryStep(ing({ item: 'Salt', unit: 'g', pkgs: [] })), 1);
});

test('stockInPacks reports pantry stock in packs of the preferred package', () => {
  const x = ing({ item: 'Chicken breast', unit: 'breast', stock: 3, conv: { per: 200, unit: 'g' }, pkgs: [{ label: 'Tray', qty: 500, unit: 'g' }] });
  const s = stockInPacks(x);
  assert.equal(s.label, 'Tray');
  near(s.packs, 1.2, 'packs');
  assert.equal(stockInPacks(ing({ item: 'Eggs', stock: 6, pkgs: [] })), null);
});

test('packText renders legacy packages exactly as before and explicit units with their size', () => {
  assert.equal(packText({ parts: [{ label: '', qty: 6, count: 2 }] }), '2 × 6');
  assert.equal(packText({ parts: [{ label: 'Tray', qty: 500, unit: 'g', count: 2 }] }), '2 × Tray (500 g)');
  assert.equal(packText({ parts: [{ label: '', qty: 500, unit: 'g', count: 1 }] }), '1 × 500 g');
});

test('receivePurchases credits converted sizes in the ingredient unit', () => {
  const S = migrate({
    ingredients: [ing({ id: 'c', item: 'Chicken breast', type: 'Protein', unit: 'breast', q: 3, conv: { per: 200, unit: 'g' }, pkgs: [{ label: 'Tray', qty: 500, unit: 'g' }] })],
    plan: [{ id: 'm', protein: 'Chicken breast', servings: 1 }],
  });
  const row = shoppingRows(S)[0];
  assert.equal(packText(row.pack), '2 × Tray (500 g)');
  S.checks.c = true;
  receivePurchases(S);
  near(S.ingredients[0].stock, 5, 'stock after purchase: 3 needed + 2 leftover');
});

/* ---------- field preservation and sanitizing ---------- */

test('migrate keeps and sanitizes every new field (conv, bestBy, package fields)', () => {
  const S = migrate({
    ingredients: [ing({
      id: 'c', item: '  Chicken  ', type: 'Protein', unit: 'breast',
      conv: { per: '200', unit: ' g ' }, bestBy: '2026-12-12',
      pkgs: [
        { label: ' Tray ', qty: '500', unit: 'g', preferred: true, barcode: ' 123 ', store: ' Costco ', price: '7.5' },
        { label: 'Box', qty: -3, preferred: true, price: -1, barcode: '' },
      ],
    })],
  });
  const x = S.ingredients[0];
  assert.equal(x.item, 'Chicken');
  assert.deepEqual(x.conv, { per: 200, unit: 'g' });
  assert.equal(x.bestBy, '2026-12-12');
  assert.deepEqual(x.pkgs[0], { label: 'Tray', qty: 500, unit: 'g', preferred: true, barcode: '123', store: 'Costco', price: 7.5 });
  assert.equal(x.pkgs[1].preferred, undefined, 'only one package may be preferred');
  assert.equal(x.pkgs[1].price, undefined);
  assert.equal(x.pkgs[1].qty, 0);
});

test('bad conv and bestBy values are dropped, not rethrown', () => {
  assert.equal(cleanDate('2026-02-30'), '');
  assert.equal(cleanDate('12/12/2026'), '');
  assert.equal(cleanDate('2026-12-12'), '2026-12-12');
  const S = migrate({ ingredients: [ing({ item: 'Eggs', conv: { per: 0, unit: 'g' }, bestBy: 'soon' })] });
  assert.equal(S.ingredients[0].conv, undefined);
  assert.equal(S.ingredients[0].bestBy, undefined);
});

test('upsertIngredient round-trip keeps every new field', () => {
  const S = defaultState('en');
  const r = upsertIngredient(S, {
    item: 'Chicken breast', type: 'Protein', unit: 'breast', q: 1, notes: 'free range',
    conv: { per: 200, unit: 'g' }, bestBy: '2026-12-12',
    pkgs: [{ label: 'Tray', qty: 500, unit: 'g', preferred: true, store: 'Costco', barcode: '999' }],
  });
  assert.ok(r.ok);
  const x = S.ingredients[0];
  assert.deepEqual(x.conv, { per: 200, unit: 'g' });
  assert.equal(x.bestBy, '2026-12-12');
  assert.deepEqual(x.pkgs[0], { label: 'Tray', qty: 500, unit: 'g', preferred: true, store: 'Costco', barcode: '999' });
  upsertIngredient(S, { item: 'Chicken breast', type: 'Protein', unit: 'breast', q: 1, pkgs: x.pkgs }, x.id);
  assert.equal(S.ingredients[0].conv, undefined, 'removing conv in the editor removes it');
  assert.equal(S.ingredients[0].bestBy, undefined);
});

test('legacy package units are pinned when the ingredient unit changes', () => {
  const S = migrate({ ingredients: [ing({ id: 'r', item: 'Rice', unit: 'g', q: 80, stock: 500, pkgs: [{ label: 'Bag', qty: 1000 }] })] });
  const r = upsertIngredient(S, { item: 'Rice', type: 'Protein', unit: 'kg', q: 80, pkgs: [{ label: 'Bag', qty: 1000 }] }, 'r');
  assert.ok(r.ok);
  const x = S.ingredients[0];
  assert.equal(x.unit, 'kg');
  assert.equal(x.pkgs[0].unit, 'g', 'the bag is still 1000 g, not 1000 kg');
  assert.equal(x.stock, 500, 'numbers kept when the user chooses Keep numbers');
  near(pkgSizeInIngredientUnit(x, x.pkgs[0]), 1, 'bag is 1 kg');
});

test('changing rice g → kg with "Convert" converts amounts, and shopping needs the same real quantity', () => {
  const S = migrate({
    ingredients: [ing({ id: 'r', item: 'Rice', type: 'Carb', unit: 'g', q: 80, stock: 0, pkgs: [{ label: 'Bag', qty: 1000 }] })],
    plan: [{ id: 'm', carb: 'Rice', servings: 4 }],
  });
  const before = shoppingRows(S)[0];
  assert.equal(before.needed, 320);
  const r = upsertIngredient(S, { item: 'Rice', type: 'Carb', unit: 'kg', q: 80, pkgs: [{ label: 'Bag', qty: 1000 }] }, 'r', { convertAmounts: true });
  assert.ok(r.ok);
  const x = S.ingredients[0];
  near(x.q, 0.08, 'per serving in kg');
  const after = shoppingRows(S)[0];
  near(after.needed, 0.32, 'still 320 g');
  assert.equal(packText(after.pack), '1 × Bag (1000 g)');
  near(after.pack.leftover, 0.68, 'leftover in kg');
});

test('changeUnit returns what changed and leaves unknown conversions alone', () => {
  const x = ing({ item: 'Eggs', unit: 'unit', q: 1, stock: 6, pkgs: [{ label: 'Dozen', qty: 12 }] });
  const res = changeUnit(x, 'g', { convertAmounts: true });
  assert.equal(res.pinned, 1);
  assert.equal(res.factor, null, 'unit → g needs conv');
  assert.equal(x.stock, 6);
  assert.equal(x.pkgs[0].unit, 'unit');
  assert.equal(x.unit, 'g');
});

test('backup round-trip keeps new fields, extras and store orders', () => {
  const S = migrate({
    ingredients: [ing({ id: 'c', item: 'Chicken breast', unit: 'breast', conv: { per: 200, unit: 'g' }, bestBy: '2026-12-12', pkgs: [{ label: 'Tray', qty: 500, unit: 'g', store: 'Costco' }] })],
    extras: [{ id: 'e1', name: 'Paper towels', qty: 1, unit: 'roll', checked: false }, { name: '' }],
    storeOrders: { Costco: ['Meat', 'Meat', 'Dairy'], '': ['x'] },
  });
  assert.equal(S.extras.length, 1);
  assert.deepEqual(S.storeOrders, { Costco: ['Meat', 'Dairy'] });
  const back = parseBackup(JSON.parse(JSON.stringify(buildBackup(S))), defaultState());
  assert.deepEqual(back.state.ingredients[0].conv, { per: 200, unit: 'g' });
  assert.equal(back.state.ingredients[0].bestBy, '2026-12-12');
  assert.equal(back.state.ingredients[0].pkgs[0].store, 'Costco');
  assert.equal(back.state.extras[0].name, 'Paper towels');
  assert.deepEqual(back.state.storeOrders, { Costco: ['Meat', 'Dairy'] });
});

test('an old 7.0.0-style backup restores unchanged and gains no new fields until edited', () => {
  const old = { format: 'MealPrep Planner backup', schemaVersion: 'mealprep.backup.v1', data: {
    ingredients: [{ id: 'r', item: 'Rice', type: 'Carb', parent: '', q: 80, unit: 'g', stock: 0, pkgs: [{ label: 'Bag', qty: 1000 }], notes: '' }],
    savedMeals: [], currentMealPlan: [], weeklyEssentials: [], shoppingChecks: {}, recent: [],
  } };
  const { state } = parseBackup(old, defaultState());
  assert.deepEqual(state.ingredients[0].pkgs, [{ label: 'Bag', qty: 1000 }]);
  assert.equal(state.ingredients[0].conv, undefined);
  assert.deepEqual(state.extras, []);
  assert.deepEqual(state.storeOrders, {});
});
