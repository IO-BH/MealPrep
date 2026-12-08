import test from 'node:test';
import assert from 'node:assert/strict';
import {
  migrate, defaultState, applyCook, uncookMeal, uncookMeals, newMeal, duplicateMeal, saveMealAsRecipe,
  shoppingRows, upsertIngredient, startNewWeek, newWeekCounts, isLow, allPlannedCooked, autoName, mealTitle,
  backupAge, summarizeRestore, mergeBackup, shoppingCsv, pantryCsv, buildBackup, parseBackup, cleanMin,
} from '../js/logic.js';
import { setLang, autoWords } from '../js/i18n.js';

/* Word sets for each language, built the same way the app builds them. */
const wordsFor = (lang) => { setLang(lang); return autoWords(); };
const EN = wordsFor('en');
const ES = wordsFor('es');
setLang('en');

const ing = (o) => ({ type: 'Protein', q: 1, unit: 'g', stock: 0, pkgs: [], ...o });

/* Two meals that both need chicken; rice runs out during the second cook. */
function kitchen() {
  return migrate({
    ingredients: [
      ing({ id: 'c', item: 'Chicken', q: 100, stock: 500 }),
      ing({ id: 'r', item: 'Rice', type: 'Carb', q: 80, stock: 150 }),
    ],
    plan: [
      { id: 'm1', protein: 'Chicken', carb: 'Rice', servings: 2 },
      { id: 'm2', protein: 'Chicken', carb: 'Rice', servings: 2 },
    ],
  });
}
const stockOf = (S) => Object.fromEntries(S.ingredients.map((x) => [x.id, x.stock]));

/* ---------- 3A: cooking usage and undo ---------- */

test('cook records what each meal actually took, one meal after another', () => {
  const S = kitchen();
  applyCook(S);
  assert.deepEqual(stockOf(S), { c: 100, r: 0 });
  assert.deepEqual(S.plan[0].usage, [{ id: 'c', q: 200 }, { id: 'r', q: 150 }]);
  assert.deepEqual(S.plan[1].usage, [{ id: 'c', q: 200 }, { id: 'r', q: 0 }], 'rice was already gone');
  assert.ok(S.plan.every((m) => m.cooked));
});

test('un-cooking one meal restores exactly its usage; un-cooking both returns the original stock', () => {
  const S = kitchen();
  applyCook(S);
  assert.equal(uncookMeal(S, 'm1').changed, true);
  assert.deepEqual(stockOf(S), { c: 300, r: 150 });
  assert.equal('usage' in S.plan[0], false);
  assert.equal(S.plan[0].cooked, false);
  uncookMeal(S, 'm2');
  assert.deepEqual(stockOf(S), { c: 500, r: 150 });
});

test('Undo of a cook batch puts back the original stock and meals', () => {
  const S = kitchen();
  const ids = S.plan.map((m) => m.id);
  applyCook(S);
  assert.equal(uncookMeals(S, ids), 2);
  assert.deepEqual(stockOf(S), { c: 500, r: 150 });
  assert.ok(S.plan.every((m) => !m.cooked && !('usage' in m)));
});

test('a meal cooked before usage was recorded un-cooks without restoring anything (legacy)', () => {
  const S = migrate({
    ingredients: [ing({ id: 'c', item: 'Chicken', q: 100, stock: 50 })],
    plan: [{ id: 'old', protein: 'Chicken', servings: 1, cooked: true }],
  });
  const res = uncookMeal(S, 'old');
  assert.deepEqual(res, { changed: true, legacy: true });
  assert.equal(S.ingredients[0].stock, 50);
  assert.equal(S.plan[0].cooked, false);
});

test('duplicating a meal and saving it as a recipe never carry usage', () => {
  const S = kitchen();
  applyCook(S);
  const copy = duplicateMeal(S, 'm1');
  assert.equal('usage' in copy, false);
  const recipe = saveMealAsRecipe(S, 'm1', true, EN);
  assert.equal('usage' in recipe, false);
  assert.equal('usage' in newMeal(S.plan[0]), false);
});

/* ---------- 3A: low stock and restock ---------- */

test('min: a low ingredient appears in shopping as a restock line; stock above min does not', () => {
  const S = migrate({ ingredients: [
    ing({ id: 'r', item: 'Rice', type: 'Carb', stock: 200, min: 500 }),
    ing({ id: 'o', item: 'Oil', stock: 900, min: 500 }),
    ing({ id: 'n', item: 'Nuts', stock: 0 }),
  ] });
  const rows = shoppingRows(S);
  assert.deepEqual(rows.map((r) => [r.x.item, r.needed, r.sources]), [['Rice', 300, ['restock']]]);
  assert.equal(isLow(S.ingredients[0]), true);
  assert.equal(isLow(S.ingredients[1]), false);
  assert.equal(isLow(S.ingredients[2]), false, 'no min means never low');
});

test('min does not change shopping for ingredients that have no min', () => {
  const S = kitchen();
  S.plan = migrate({ plan: [{ id: 'm', protein: 'Chicken', servings: 3 }] }).plan;   // needs 300 chicken
  assert.equal(shoppingRows(S).find((r) => r.x.id === 'c'), undefined, '500 in stock covers 300');
  S.ingredients[0].stock = 0;
  const row = shoppingRows(S).find((r) => r.x.id === 'c');
  assert.equal(row.needed, 300);
  assert.deepEqual(row.sources, ['meals'], 'no restock label without min');
});

test('min above the meal need buys up to min; a meal need above min is bought in full', () => {
  const S = migrate({
    ingredients: [ing({ id: 'c', item: 'Chicken', q: 100, stock: 100, min: 500 })],
    plan: [{ id: 'm', protein: 'Chicken', servings: 3 }],
  });
  const row = shoppingRows(S)[0];
  assert.equal(row.needed, 400, 'need 300 is below min 500, so buy to 500 (400 more)');
  assert.deepEqual(row.sources, ['meals', 'restock']);
  S.ingredients[0].min = 100;
  assert.equal(shoppingRows(S)[0].needed, 200, 'need 300 over min 100: bought in full, no restock label');
  assert.deepEqual(shoppingRows(S)[0].sources, ['meals']);
});

test('min is kept by migrate, by the editor save, and by backup and restore', () => {
  const S = migrate({ ingredients: [ing({ id: 'r', item: 'Rice', stock: 1, min: 500 })] });
  assert.equal(S.ingredients[0].min, 500);
  upsertIngredient(S, { item: 'Rice', type: 'Carb', unit: 'g', q: 80, min: '250' }, 'r');
  assert.equal(S.ingredients[0].min, 250);
  upsertIngredient(S, { item: 'Rice', type: 'Carb', unit: 'g', q: 80, min: '' }, 'r');
  assert.equal('min' in S.ingredients[0], false, 'an empty field removes the amount');
  assert.equal(cleanMin('-4'), 0);
  S.ingredients[0].min = 500;
  const restored = parseBackup(JSON.parse(JSON.stringify(buildBackup(S))), defaultState('en'));
  assert.equal(restored.state.ingredients[0].min, 500);
});

/* ---------- 3A: start a new week ---------- */

test('start new week drops only cooked meals, clears ticks and off-list items, and keeps the schedule', () => {
  const S = kitchen();
  S.plan[0].cooked = true;
  S.checks = { c: true };
  S.extras = [{ id: 'e', name: 'Bread', qty: 1, unit: '', checked: false }];
  S.matrix.Mon.Snack = true;
  const before = JSON.stringify(S.matrix);
  assert.deepEqual(newWeekCounts(S), { removed: 1, cleared: 1, extras: 1 });
  assert.deepEqual(startNewWeek(S), { removed: 1, cleared: 1, extras: 1 });
  assert.deepEqual(S.plan.map((m) => m.id), ['m2']);
  assert.deepEqual(S.checks, {});
  assert.deepEqual(S.extras, []);
  assert.equal(JSON.stringify(S.matrix), before);
});

test('the new-week prompt needs at least one planned meal and all of them cooked', () => {
  const S = kitchen();
  assert.equal(allPlannedCooked(S), false);
  S.plan.forEach((m) => { m.cooked = true; });
  assert.equal(allPlannedCooked(S), true);
  assert.equal(allPlannedCooked(defaultState('en')), false, 'an empty plan is not "all cooked"');
});

/* ---------- 3A: automatic names in both languages ---------- */

test('automatic names: English is unchanged, Spanish uses Spanish words and rice, quinoa and tortilla detection', () => {
  assert.equal(autoName({ protein: 'Chicken breast', carb: 'Brown rice', style: '' }, EN), 'Chicken Rice Bowl');
  assert.equal(autoName({ protein: 'Extra-firm tofu', carb: 'Quinoa', style: 'Thai' }, EN), 'Thai Tofu Quinoa Bowl');
  assert.equal(autoName({ protein: 'Lean ground turkey', carb: 'Tortillas' }, EN), 'Turkey Wraps');
  assert.equal(autoName({ protein: 'Pechuga de pollo', carb: 'Arroz integral' }, ES), 'Pollo Bowl de arroz');
  assert.equal(autoName({ protein: 'Pavo molido magro', carb: 'Cuscús' }, ES), 'Pavo Cuscús Bowl');
  assert.equal(autoName({ protein: 'Pavo molido magro', carb: 'Tortillas' }, ES), 'Pavo Wraps');
  assert.equal(mealTitle({ custom: true, name: 'My bowl', protein: 'Tofu' }, ES), 'My bowl', 'a custom name is kept');
});

test('a saved recipe keeps the name it was saved with, even after the language changes', () => {
  const S = migrate({ plan: [{ id: 'm', protein: 'Pechuga de pollo', carb: 'Arroz integral', servings: 1 }] });
  const recipe = saveMealAsRecipe(S, 'm', false, ES);
  assert.equal(recipe.name, 'Pollo Bowl de arroz');
  assert.equal(S.saved[0].name, 'Pollo Bowl de arroz');
});

/* ---------- 3B: backup age ---------- */

test('backupAge: never, today, 20 days, and a bad string', () => {
  const now = new Date(2026, 11, 7, 18);               // local 7 Dec 2026, 18:00
  assert.equal(backupAge(null, now), null, 'never');
  assert.equal(backupAge('', now), null, 'empty');
  assert.equal(backupAge(new Date(2026, 11, 7, 9).toISOString(), now), 0, 'today');
  assert.equal(backupAge(new Date(2026, 10, 17, 9).toISOString(), now), 20, '20 days');
  assert.equal(backupAge('not a date', now), null, 'bad string');
  assert.equal(backupAge(new Date(2026, 11, 9, 9).toISOString(), now), 0, 'a future date counts as today');
});

test('migrate keeps a valid lastBackup and drops a bad one', () => {
  assert.equal(migrate({ lastBackup: '2026-12-01T10:00:00.000Z' }).lastBackup, '2026-12-01T10:00:00.000Z');
  assert.equal('lastBackup' in migrate({ lastBackup: 'nope' }), false);
});

/* ---------- 3B: restore summary and merge ---------- */

function twoStates() {
  const current = migrate({
    ingredients: [
      ing({ id: 'a', item: 'Rice', type: 'Carb', stock: 1, q: 80 }),
      ing({ id: 'b', item: 'Oil', stock: 5 }),
    ],
    saved: [{ id: 'R1', name: 'Bowl', protein: 'Tofu' }],
    plan: [{ id: 'M1', protein: 'Tofu', servings: 2 }],
    checks: { a: true },
  });
  const incoming = migrate({
    ingredients: [
      ing({ id: 'a', item: 'Rice', type: 'Carb', stock: 9, q: 80 }),
      ing({ id: 'c', item: 'Eggs', stock: 12, unit: 'unit' }),
    ],
    saved: [{ id: 'R1', name: 'Bowl', protein: 'Tofu' }, { id: 'R2', name: 'Wrap', protein: 'Tofu' }],
    plan: [{ id: 'M9', protein: 'Chicken breast', servings: 1 }],
  });
  return { current, incoming };
}

test('summarizeRestore counts added, changed and removed per section, and pantry changes', () => {
  const { current, incoming } = twoStates();
  const s = summarizeRestore(current, incoming);
  assert.deepEqual(s.ingredients, { added: 1, changed: 1, removed: 1 });   // Eggs added, Rice changed, Oil removed
  assert.deepEqual(s.saved, { added: 1, changed: 0, removed: 0 });         // Wrap added
  assert.equal(s.pantry.changed, 1);                                       // Rice stock 1 → 9
});

test('summarizeRestore: the same ingredient with fields in another order is not a change', () => {
  const a = migrate({ ingredients: [ing({ id: 'a', item: 'Rice', type: 'Carb', stock: 3 })] });
  const b = migrate({ ingredients: [{ stock: 3, type: 'Carb', item: 'Rice', id: 'a', unit: 'g', q: 1 }] });
  assert.deepEqual(summarizeRestore(a, b).ingredients, { added: 0, changed: 0, removed: 0 });
});

test('summarizeRestore counts planned meals added and removed', () => {
  const { current, incoming } = twoStates();
  assert.deepEqual(summarizeRestore(current, incoming).plan, { added: 1, changed: 0, removed: 1 });
});

test('merge: ingredients match by name (case-insensitive) and take the backup stock; the current id is kept', () => {
  const { current, incoming } = twoStates();
  const S = mergeBackup(current, migrate({ ingredients: [ing({ id: 'zz', item: 'RICE', type: 'Carb', stock: 40, q: 80 })] }));
  const rice = S.ingredients.filter((i) => i.item.toLowerCase() === 'rice');
  assert.equal(rice.length, 1);
  assert.equal(rice[0].id, 'a');
  assert.equal(rice[0].stock, 40);
  assert.ok(S.ingredients.some((i) => i.id === 'b'), 'unmatched current ingredients are kept');
  assert.equal(incoming.ingredients.length, 2, 'incoming is not changed');
});

test('merge: an unmatched ingredient is added, and a name clash gets a suffix', () => {
  const current = migrate({ ingredients: [ing({ id: 'a', item: 'Brown rice', type: 'Carb' }), ing({ id: 'b', item: 'White rice', type: 'Carb' })] });
  const backup = migrate({ ingredients: [ing({ id: 'a', item: 'White rice', type: 'Carb', stock: 2 }), ing({ id: 'n', item: 'Quinoa', type: 'Carb' })] });
  const S = mergeBackup(current, backup);
  const names = S.ingredients.map((i) => i.item).sort();
  assert.deepEqual(names, ['Quinoa', 'White rice', 'White rice (2)'], 'the id-match was renamed, with a suffix to avoid the clash');
  assert.equal(S.ingredients.find((i) => i.id === 'a').item, 'White rice (2)');
  assert.ok(S.ingredients.some((i) => i.item === 'Quinoa'));
});

test('merge keeps this week’s plan, meal matrix and shopping ticks; recipes match by id', () => {
  const { current, incoming } = twoStates();
  const S = mergeBackup(current, incoming);
  assert.deepEqual(S.plan, current.plan);
  assert.deepEqual(S.checks, current.checks);
  assert.deepEqual(S.matrix, current.matrix);
  assert.deepEqual(S.saved.map((r) => r.id), ['R1', 'R2']);
});

test('merge: extras and store orders come from the backup only when the current data has none', () => {
  const current = migrate({ ingredients: [] });
  const backup = migrate({ ingredients: [], extras: [{ name: 'Bread', qty: 1, unit: '' }], storeOrders: { Market: ['Produce'] } });
  const merged = mergeBackup(current, backup);
  assert.deepEqual(merged.extras.map((e) => e.name), ['Bread']);
  assert.deepEqual(merged.storeOrders, { Market: ['Produce'] });
  const busy = mergeBackup(migrate({ ingredients: [], extras: [{ name: 'Milk' }] }), backup);
  assert.deepEqual(busy.extras.map((e) => e.name), ['Milk']);
});

test('merge and replace both restore a legacy backup without errors', () => {
  const { current } = twoStates();
  const legacy = parseBackup({ ingredients: [{ item: 'Lentils', type: 'Protein', unit: 'g', q: 50 }] }, current).state;
  assert.ok(mergeBackup(current, legacy).ingredients.some((i) => i.item === 'Lentils'));
  assert.equal(legacy.ingredients.length, 1);
});

test('merge leaves the current state untouched', () => {
  const { current, incoming } = twoStates();
  const before = JSON.stringify(current);
  mergeBackup(current, incoming);
  assert.equal(JSON.stringify(current), before);
});

/* ---------- 3B: CSV ---------- */

test('shopping CSV quotes commas and quotes and keeps accents; header and CRLF lines', () => {
  const rows = [
    { x: { type: 'Carb', item: 'Rice, "brown"', unit: 'g' }, needed: 150, pack: { configured: false }, sources: ['meals'] },
    { x: { type: 'Hot Veggie', item: 'Brócoli', unit: 'g' }, needed: 100, pack: { configured: false }, sources: ['essential', 'restock'] },
  ];
  const csv = shoppingCsv(rows, { headers: ['Category', 'Item', 'Amount', 'Unit', 'Packages', 'Sources'] });
  assert.equal(csv,
    'Category,Item,Amount,Unit,Packages,Sources\r\n' +
    'Carb,"Rice, ""brown""",150,g,,meals\r\n' +
    'Hot Veggie,Brócoli,100,g,,essential + restock\r\n');
});

test('pantry CSV lists stock, best-by and keep-at-least, quoted where needed', () => {
  const S = migrate({ ingredients: [
    ing({ id: 'e', item: 'Eggs, large', type: 'Protein', unit: 'unit', stock: 2, min: 6, bestBy: '2026-12-20' }),
  ] });
  const csv = pantryCsv(S, { headers: ['Category', 'Ingredient', 'Stock', 'Unit', 'Packages', 'Best by', 'Keep at least'] });
  assert.equal(csv, 'Category,Ingredient,Stock,Unit,Packages,Best by,Keep at least\r\nProtein,"Eggs, large",2,unit,,2026-12-20,6\r\n');
});
