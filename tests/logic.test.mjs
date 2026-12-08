import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang, autoWords } from '../js/i18n.js';

setLang('en');
const EN = autoWords();
import {
  migrate, defaultState, requirements, shoppingRows, choosePacks, packText, applyCook, receivePurchases,
  upsertIngredient, deleteIngredient, addEssential, removeEssential, newMeal, saveMealAsRecipe,
  duplicateMeal, distributePortions, buildBackup, parseBackup, filterSaved, addSavedToPlan,
} from '../js/logic.js';

const ing = (o) => ({ item: 'X', type: 'Protein', q: 1, unit: 'g', stock: 0, pkgs: [], ...o });
function sample() {
  return migrate({
    ingredients: [
      ing({ id: 'c', item: 'Chicken breast', q: 150, pkgs: [{ label: 'Tray', qty: 500 }] }),
      ing({ id: 'r', item: 'Rice', type: 'Carb', q: 80, pkgs: [{ label: 'Bag', qty: 1000 }] }),
      ing({ id: 'b', item: 'Broccoli', type: 'Hot Veggie', q: 100 }),
      ing({ id: 'd', item: 'Ranch', type: 'Dressing', q: 1, unit: 'tbsp' }),
      ing({ id: 'bm', item: 'Buttermilk', type: 'Dressing Ingredient', parent: 'Ranch', q: 2, unit: 'tbsp' }),
    ],
    plan: [{ id: 'm1', protein: 'Chicken breast', carb: 'Rice', hot: ['Broccoli'], dressings: ['Ranch'], servings: 4 }],
  });
}
const need = (S) => Object.fromEntries(shoppingRows(S).map((r) => [r.x.item, r.needed]));

test('requirements multiply by servings and expand dressing sub-ingredients', () => {
  assert.deepEqual(need(sample()), { 'Chicken breast': 600, Rice: 320, Broccoli: 400, Buttermilk: 8 });
});

test('pantry stock reduces what is needed', () => {
  const S = sample(); S.ingredients[0].stock = 600;
  assert.equal(need(S)['Chicken breast'], undefined);
});

test('cooking deducts stock, marks meals cooked, and does not re-add them to shopping', () => {
  const S = sample(); S.ingredients[0].stock = 600;
  const r = applyCook(S);
  assert.equal(r.meals, 1);
  assert.equal(S.ingredients[0].stock, 0);
  assert.equal(S.plan[0].cooked, true);
  assert.deepEqual(need(S), {});
  assert.equal(applyCook(S).meals, 0);           // cooking twice does nothing
});

test('renaming a dressing carries its sub-ingredients and the meals along', () => {
  const S = sample();
  const res = upsertIngredient(S, { item: 'Ranch Dressing', type: 'Dressing', q: 1, unit: 'tbsp' }, 'd');
  assert.ok(res.ok);
  assert.deepEqual(S.plan[0].dressings, ['Ranch Dressing']);
  assert.equal(S.ingredients.find((i) => i.id === 'bm').parent, 'Ranch Dressing');
  assert.equal(need(S).Buttermilk, 8);
});

test('duplicate ingredient names are rejected (case-insensitive) and empty names too', () => {
  const S = sample();
  assert.equal(upsertIngredient(S, { item: 'rice', type: 'Carb' }).error, 'duplicate');
  assert.equal(upsertIngredient(S, { item: '  ', type: 'Carb' }).error, 'empty');
  assert.ok(upsertIngredient(S, { item: 'Rice', type: 'Carb', q: 90 }, 'r').ok);   // editing itself is fine
});

test('migrate makes duplicate names unique and fixes bad data without throwing', () => {
  const S = migrate({ ingredients: [ing({ item: 'Rice' }), ing({ item: 'rice' }), null, { item: '' }, 5], plan: [null, { servings: 'x' }] });
  assert.deepEqual(S.ingredients.map((i) => i.item), ['Rice', 'rice (2)']);
  assert.equal(S.plan.length, 1);
  assert.equal(S.plan[0].servings, 1);
  assert.doesNotThrow(() => migrate('garbage'));
  assert.doesNotThrow(() => migrate(null));
});

test('shopping checks migrate from names to ids and survive renames', () => {
  const S = migrate({ ingredients: [ing({ id: 'r', item: 'Rice', type: 'Carb' })], checks: { Rice: true, ghost: true } });
  assert.deepEqual(S.checks, { r: true });
  const T = sample(); T.checks.r = true;
  upsertIngredient(T, { item: 'Basmati', type: 'Carb', q: 80 }, 'r');
  assert.equal(T.checks.r, true);
});

test('weekly essentials: add, merge into shopping, quantity 0 is kept, remove cleans up', () => {
  const S = sample();
  assert.equal(addEssential(S, 'Milk').status, 'added');
  assert.equal(addEssential(S, 'milk').status, 'exists');
  assert.equal(need(S).Milk, 1);
  S.essentials[0].qty = 0;
  assert.equal(migrate(S).essentials[0].qty, 0);
  assert.equal(need(S).Milk, undefined);
  removeEssential(S, S.essentials[0].id);
  assert.equal(S.ingredients.some((i) => i.item === 'Milk'), false);
});

test('removing an essential keeps its ingredient when there is stock', () => {
  const S = sample(); addEssential(S, 'Eggs'); S.ingredients.find((i) => i.item === 'Eggs').stock = 6;
  removeEssential(S, S.essentials[0].id);
  assert.ok(S.ingredients.some((i) => i.item === 'Eggs'));
});

test('deleting an ingredient removes its essential link, check, and orphans nothing silently', () => {
  const S = sample(); addEssential(S, 'Milk'); S.checks[S.ingredients.at(-1).id] = true;
  deleteIngredient(S, S.ingredients.at(-1).id);
  assert.equal(S.essentials.length, 0);
  assert.deepEqual(S.checks, {});
  deleteIngredient(S, 'd');
  assert.equal(S.ingredients.find((i) => i.id === 'bm').parent, '');
});

test('choosePacks minimises waste, then package count', () => {
  const x = { pkgs: [{ label: 'Small', qty: 250 }, { label: 'Big', qty: 1000 }] };
  const p = choosePacks(x, 1100);
  assert.equal(packText(p), '1 × Small + 1 × Big');
  assert.equal(p.leftover, 150);
  assert.equal(choosePacks({ pkgs: [] }, 10).configured, false);
  assert.equal(choosePacks({ pkgs: [{ label: 'A', qty: 500 }] }, 500).leftover, 0);
});

test('choosePacks stays fast with awkward package sizes', () => {
  const t = Date.now();
  const p = choosePacks({ pkgs: [{ label: 'a', qty: 1 }, { label: 'b', qty: 2 }, { label: 'c', qty: 3 }] }, 100000);
  assert.ok(Date.now() - t < 1500);
  assert.ok(p.total >= 100000);
});

test('receiving purchases credits whole packages, including leftover', () => {
  const S = sample(); S.checks.r = true;
  assert.equal(receivePurchases(S), 1);
  assert.equal(S.ingredients.find((i) => i.id === 'r').stock, 1000);
  assert.deepEqual(S.checks, {});
  assert.equal(need(S).Rice, undefined);
});

test('saving a recipe again keeps its favourite flag; save-as-new creates another', () => {
  const S = sample();
  const d = saveMealAsRecipe(S, 'm1', false, EN);
  d.favorite = true;
  const again = saveMealAsRecipe(S, 'm1', false, EN);
  assert.equal(again.id, d.id);
  assert.equal(S.saved[0].favorite, true);
  assert.equal(S.saved.length, 1);
  const other = saveMealAsRecipe(S, 'm1', true, EN);
  assert.notEqual(other.id, d.id);
  assert.equal(S.saved.length, 2);
});

test('duplicate meal inserts a copy after the original without a recipe link', () => {
  const S = sample(); saveMealAsRecipe(S, 'm1', false, EN);
  const copy = duplicateMeal(S, 'm1');
  assert.equal(S.plan.length, 2);
  assert.equal(S.plan[1].id, copy.id);
  assert.equal(copy.source, null);
});

test('adding a saved recipe to the plan uses its default servings and updates Recent', () => {
  const S = sample(); const d = saveMealAsRecipe(S, 'm1', false, EN); S.recent = [];
  const m = addSavedToPlan(S, d.id);
  assert.equal(m.servings, 4);
  assert.equal(m.source, d.id);
  assert.deepEqual(S.recent, [d.id]);
  assert.equal(filterSaved(S, { filter: 'Recent' }).length, 1);
});

test('distribute spreads portions over uncooked meals only', () => {
  const S = sample(); S.plan.push(newMeal({ protein: 'Chicken breast' }), newMeal({ protein: 'Chicken breast' }));
  S.plan[0].cooked = true;
  assert.ok(distributePortions(S, 9));
  assert.deepEqual(S.plan.map((m) => m.servings), [4, 5, 4]);
});

test('a meal with zero servings contributes nothing', () => {
  const S = sample(); S.plan[0].servings = 0;
  assert.deepEqual(need(S), {});
});

test('backup round-trips and older shapes are still accepted', () => {
  const S = sample(); addEssential(S, 'Milk'); S.ingredients[0].stock = 42;
  const back = parseBackup(JSON.parse(JSON.stringify(buildBackup(S))), defaultState());
  assert.equal(back.state.ingredients[0].stock, 42);
  assert.equal(back.state.essentials.length, 1);
  assert.equal(back.state.plan.length, 1);
  const legacy = parseBackup({ schema: 'mealprep.v13', ingredients: [{ item: 'Rice', type: 'Carb', q: 1, unit: 'g', p1: 500, l1: 'Bag' }], checks: { Rice: true } }, defaultState());
  assert.deepEqual(legacy.state.ingredients[0].pkgs, [{ label: 'Bag', qty: 500 }]);
  assert.equal(Object.keys(legacy.state.checks).length, 1);
  assert.throws(() => parseBackup({ hello: 1 }, defaultState()), /invalid/);
  assert.throws(() => parseBackup(null, defaultState()), /invalid/);
  assert.throws(() => parseBackup({ format: 'MealPrep Planner backup', data: {} }, defaultState()), /invalid/);
});

test('themes: unknown or incomplete custom themes fall back safely', () => {
  assert.equal(migrate({ theme: 'custom' }).theme, 'sunset');
  assert.equal(migrate({ theme: 'nope' }).theme, 'sunset');
  assert.equal(migrate({ theme: 'custom', customTheme: { primary: '#112233', secondary: '#ddeeff', mode: 'dark' } }).theme, 'custom');
  assert.equal(migrate({ dark: true }).theme, 'espresso');
});
