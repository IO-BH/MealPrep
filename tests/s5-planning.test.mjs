import test from 'node:test';
import assert from 'node:assert/strict';
import {
  migrate, defaultState, dayDiff, roomInWeek, useSoon, suggestFromPantry, recordWaste, wasteSummary,
  pantrySort, varietyWarnings, surprisePlan, copyLastWeek, saveTemplate, renameTemplate, deleteTemplate,
  applyTemplate, cookHistoryLine, applyCook, uncookMeal, startNewWeek, buildBackup, parseBackup,
  mergeBackup, cleanVariety, cleanMatrix, newMeal, saveMealAsRecipe, snapshotState, restoreSnapshot,
} from '../js/logic.js';
import { t, setLang } from '../js/i18n.js';

const TODAY = '2026-12-08';

/* A small seeded random source, so surprise results are the same on every run. */
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/* Every test starts from the same pantry and recipe book. */
function fixture(extra = {}) {
  return migrate({
    ingredients: [
      { id: 'chk', item: 'Chicken breast', type: 'Protein', q: 150, unit: 'g', stock: 500, bestBy: '2026-12-10' },
      { id: 'spi', item: 'Spinach', type: 'Cold Veggie', q: 40, unit: 'g', stock: 200, bestBy: '2026-12-05' },
      { id: 'rice', item: 'Rice', type: 'Carb', q: 80, unit: 'g', stock: 1000 },
      { id: 'sty', item: 'Teriyaki', type: 'Style', q: 0, unit: 'unit' },
      { id: 'sau', item: 'Soy sauce', type: 'Dressing Ingredient', parent: 'Teriyaki', q: 10, unit: 'ml', stock: 300, bestBy: '2026-12-11' },
    ],
    saved: [
      { id: 'r1', name: 'Chicken rice', protein: 'Chicken breast', carb: 'Rice', servings: 1, defaultServings: 2, custom: true, favorite: true },
      { id: 'r2', name: 'Teriyaki bowl', style: 'Teriyaki', carb: 'Rice', servings: 1, defaultServings: 1, custom: true },
      { id: 'r3', name: 'Spinach salad', cold: ['Spinach'], servings: 1, defaultServings: 1, custom: true },
      { id: 'r4', name: 'Plain rice', carb: 'Rice', servings: 1, defaultServings: 1, custom: true },
    ],
    ...extra,
  });
}

/* A week with `n` active portions on Monday to Thursday, lunch only. */
function weekWith(n) {
  const matrix = Object.fromEntries(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => [d, { Lunch: false, Dinner: false, Snack: false }]));
  ['Mon', 'Tue', 'Wed', 'Thu'].slice(0, n).forEach((d) => { matrix[d].Lunch = true; });
  return matrix;
}

/* ---------- day arithmetic and room ---------- */

test('dayDiff counts whole days and is NaN for a bad date', () => {
  assert.equal(dayDiff(TODAY, '2026-12-10'), 2);
  assert.equal(dayDiff(TODAY, '2026-12-05'), -3);
  assert.equal(dayDiff(TODAY, ''), NaN);
  assert.equal(dayDiff('2026-02-30', TODAY), NaN, 'not a real calendar day');
});

test('roomInWeek is active portions not yet taken by open meals, never negative', () => {
  const S = fixture({ matrix: weekWith(3) });
  assert.equal(roomInWeek(S), 3);
  S.plan.push(newMeal({ protein: 'Chicken breast' }));
  assert.equal(roomInWeek(S), 2);
  S.plan.push(newMeal({}), newMeal({}), newMeal({}), newMeal({}));
  assert.equal(roomInWeek(S), 0);
});

/* ---------- 5A: use soon ---------- */

test('useSoon: expired, today and the exact boundary are in; one day beyond is out; undated is out', () => {
  const S = fixture();
  S.ingredients.push(
    { id: 'yog', item: 'Yogurt', type: 'Protein', unit: 'g', stock: 1, bestBy: TODAY },
    { id: 'milk', item: 'Milk', type: 'Protein', unit: 'ml', stock: 1, bestBy: '2026-12-12' },
  );
  const names = useSoon(S, TODAY).map((u) => u.x.item);
  assert.deepEqual(names, ['Spinach', 'Yogurt', 'Chicken breast', 'Soy sauce'], 'sorted by date, then name');
  const spinach = useSoon(S, TODAY)[0];
  assert.equal(spinach.days, -3, 'expired items have a negative day count');
  assert.ok(!names.includes('Milk'), 'four days away is outside the default window');
  assert.ok(!names.includes('Rice'), 'an item with no best-by date is left out');
});

test('useSoon: empty when nothing is dated, and for a bad today', () => {
  const S = fixture();
  S.ingredients.forEach((x) => { delete x.bestBy; });
  assert.deepEqual(useSoon(S, TODAY), []);
  assert.deepEqual(useSoon(fixture(), 'not-a-date'), []);
});

/* ---------- 5A: use what you have ---------- */

test('suggestFromPantry: sub-ingredients count, non-matches are left out, most matches first', () => {
  const S = fixture();
  S.saved.push({ id: 'r5', name: 'Chicken and spinach', protein: 'Chicken breast', cold: ['Spinach'], hot: [], dressings: [], servings: 1, defaultServings: 1, custom: true });
  const rows = suggestFromPantry(S, TODAY);
  assert.equal(rows[0].recipe.name, 'Chicken and spinach');
  assert.equal(rows[0].matched.length, 2);
  const bowl = rows.find((r) => r.recipe.name === 'Teriyaki bowl');
  assert.deepEqual(bowl.matched.map((x) => x.item), ['Soy sauce'], 'the soy sauce under Teriyaki counts');
  assert.ok(!rows.some((r) => r.recipe.name === 'Plain rice'), 'a recipe that uses no expiring item is not listed');
});

test('suggestFromPantry: ties go to the higher stock on hand, then to the name', () => {
  const S = fixture();
  S.ingredients.find((x) => x.id === 'sau').stock = 900;      // Teriyaki bowl now has more stock behind it
  const order = suggestFromPantry(S, TODAY).map((r) => r.recipe.name);
  assert.deepEqual(order, ['Teriyaki bowl', 'Chicken rice', 'Spinach salad']);
});

test('suggestFromPantry: empty when nothing is expiring', () => {
  const S = fixture();
  S.ingredients.forEach((x) => { delete x.bestBy; });
  assert.deepEqual(suggestFromPantry(S, TODAY), []);
});

/* ---------- 5A: waste log ---------- */

test('recordWaste: takes the amount off stock and returns the entry', () => {
  const S = fixture();
  const entry = recordWaste(S, 'chk', 200, 'spoiled', TODAY);
  assert.equal(S.ingredients.find((x) => x.id === 'chk').stock, 300, '500 minus 200 leaves 300');
  assert.deepEqual(Object.keys(entry).sort(), ['date', 'id', 'ingredientId', 'qty', 'reason', 'unit']);
  assert.equal(entry.qty, 200);
  assert.equal(entry.unit, 'g');
  assert.equal(entry.reason, 'spoiled');
  assert.equal(entry.date, TODAY);
  assert.equal(S.waste.length, 1);
});

test('recordWaste: clamps at zero and records what was actually taken', () => {
  const S = fixture();
  const entry = recordWaste(S, 'spi', 999, 'expired', TODAY);
  assert.equal(S.ingredients.find((x) => x.id === 'spi').stock, 0);
  assert.equal(entry.qty, 200);
});

test('recordWaste: unknown ingredient, nothing to take, or a bad reason', () => {
  const S = fixture();
  assert.equal(recordWaste(S, 'nope', 5, 'expired', TODAY), null);
  S.ingredients.find((x) => x.id === 'rice').stock = 0;
  assert.equal(recordWaste(S, 'rice', 5, 'expired', TODAY), null, 'no stock, nothing recorded');
  assert.equal(S.waste.length, 0);
  assert.equal(recordWaste(fixture(), 'chk', 1, 'stolen', TODAY).reason, 'other');
});

test('wasteSummary: month boundaries are inclusive at the start and exclusive at the end', () => {
  const waste = [
    { id: 'a', ingredientId: 'chk', qty: 10, unit: 'g', reason: 'expired', date: '2026-11-30' },
    { id: 'b', ingredientId: 'chk', qty: 20, unit: 'g', reason: 'expired', date: '2026-12-01' },
    { id: 'c', ingredientId: 'chk', qty: 30, unit: 'g', reason: 'expired', date: '2026-12-31' },
    { id: 'd', ingredientId: 'chk', qty: 40, unit: 'g', reason: 'expired', date: '2027-01-01' },
  ];
  const dec = wasteSummary(waste, '2026-12-15');
  assert.equal(dec.count, 2);
  assert.equal(dec.rows[0].qty, 50);
});

test('wasteSummary: totals per ingredient, most wasted first', () => {
  const waste = [
    { id: 'a', ingredientId: 'spi', qty: 100, unit: 'g', reason: 'expired', date: TODAY },
    { id: 'b', ingredientId: 'chk', qty: 60, unit: 'g', reason: 'spoiled', date: TODAY },
    { id: 'c', ingredientId: 'chk', qty: 50, unit: 'g', reason: 'other', date: '2026-12-02' },
  ];
  const s = wasteSummary(waste, TODAY);
  assert.equal(s.count, 3);
  assert.deepEqual(s.rows.map((r) => [r.ingredientId, r.qty, r.count]), [['chk', 110, 2], ['spi', 100, 1]]);
  assert.deepEqual(wasteSummary([], TODAY), { count: 0, rows: [] });
});

test('pantrySort: best by puts the soonest first and undated items last', () => {
  const rows = [
    { item: 'Rice', type: 'Carb' },
    { item: 'Milk', type: 'Protein', bestBy: '2026-12-12' },
    { item: 'Chicken breast', type: 'Protein', bestBy: '2026-12-10' },
    { item: 'Apples', type: 'Protein', bestBy: '2026-12-10' },
  ];
  assert.deepEqual(pantrySort(rows, 'bestBy').map((r) => r.item), ['Apples', 'Chicken breast', 'Milk', 'Rice']);
  assert.deepEqual(pantrySort(rows, 'category').map((r) => r.item), ['Rice', 'Apples', 'Chicken breast', 'Milk'], 'type first (Carb before Protein), then name');
  assert.equal(rows[0].item, 'Rice', 'the input is not reordered');
});

/* ---------- 5B: variety ---------- */

test('varietyWarnings: over the limit warns, equal to the limit does not', () => {
  const S = fixture();
  S.plan = [newMeal({ protein: 'Chicken breast', style: 'Teriyaki' }), newMeal({ protein: 'Chicken breast' }), newMeal({ protein: 'Chicken breast' })];
  const at3 = varietyWarnings(S, 3);
  assert.deepEqual(at3, []);
  const at2 = varietyWarnings(S, 2);
  assert.equal(at2.length, 1);
  assert.equal(at2[0].name, 'Chicken breast');
  assert.equal(at2[0].count, 3);
  assert.equal(at2[0].meals.length, 3, 'the warning lists the meals that use it');
});

test('varietyWarnings: counts styles as well as proteins, and ignores empty names', () => {
  const S = fixture();
  S.plan = [newMeal({ style: 'Teriyaki' }), newMeal({ style: 'Teriyaki' }), newMeal({ style: 'Teriyaki' }), newMeal({})];
  const w = varietyWarnings(S, 2);
  assert.deepEqual(w.map((x) => [x.kind, x.name]), [['style', 'Teriyaki']]);
});

test('cleanVariety: whole numbers from 1 to 7, default 2', () => {
  assert.equal(cleanVariety(undefined), 2);
  assert.equal(cleanVariety(''), 2);
  assert.equal(cleanVariety('x'), 2);
  assert.equal(cleanVariety(0), 1);
  assert.equal(cleanVariety(9), 7);
  assert.equal(cleanVariety('3.6'), 4);
});

test('migrate: settings are clean, and the default is 2', () => {
  assert.equal(migrate({}).settings.varietyMax, 2);
  assert.equal(migrate({ settings: { varietyMax: 12 } }).settings.varietyMax, 7);
  assert.equal(defaultState().settings.varietyMax, 2);
});

/* ---------- 5B: surprise me ---------- */

test('surprisePlan: fills the room, never overwrites, favorites first, returns the additions', () => {
  const S = fixture({ matrix: weekWith(4) });
  S.plan = [newMeal({ name: 'Keep me', custom: true, servings: 1, protein: 'Tofu' })];
  const before = structuredClone(S.plan[0]);
  const added = surprisePlan(S, seeded(), 2);
  assert.equal(added.length, 3, 'four portions, one already planned');
  assert.equal(S.plan.length, 4);
  assert.deepEqual(S.plan[0], before, 'the planned meal is untouched');
  assert.ok(added.some((m) => m.name === 'Chicken rice'), 'the favorite is among the additions');
  assert.ok(added.every((m) => m.source && m.id && m.cooked === false));
});

test('surprisePlan: deterministic with a seeded rng', () => {
  const run = () => {
    const S = fixture({ matrix: weekWith(3) });
    return surprisePlan(S, seeded(42), 3).map((m) => m.source);
  };
  assert.deepEqual(run(), run());
});

test('surprisePlan: respects the variety limit', () => {
  const S = fixture({ matrix: weekWith(3) });
  S.saved.push({ id: 'r6', name: 'Another chicken', protein: 'Chicken breast', cold: [], hot: [], dressings: [], servings: 1, defaultServings: 1, custom: true });
  const added = surprisePlan(S, seeded(3), 1);
  const chicken = added.filter((m) => m.protein === 'Chicken breast');
  assert.ok(chicken.length <= 1, 'a second chicken would pass the limit of one');
});

test('surprisePlan: nothing to do when the week is full', () => {
  const S = fixture({ matrix: weekWith(1) });
  S.plan = [newMeal({ protein: 'Tofu' })];
  assert.deepEqual(surprisePlan(S, seeded(), 2), []);
  assert.equal(S.plan.length, 1);
});

/* ---------- 5B: copy last week and templates ---------- */

test('startNewWeek keeps the week as lastWeek snapshots; an empty week does not replace it', () => {
  const S = fixture({ matrix: weekWith(2) });
  S.plan = [newMeal({ protein: 'Chicken breast', servings: 2, source: 'r1' })];
  S.plan[0].cooked = true;
  S.plan[0].usage = [{ id: 'chk', q: 10 }];
  S.plan.push(newMeal({ carb: 'Rice', servings: 1 }));
  startNewWeek(S);
  assert.equal(S.lastWeek.length, 2, 'both meals were kept in the snapshot, cooked or not');
  for (const snap of S.lastWeek) {
    assert.ok(!('id' in snap) && !('usage' in snap) && !('cooked' in snap) && !('open' in snap) && !('source' in snap));
  }
  S.plan = [];
  startNewWeek(S);
  assert.equal(S.lastWeek.length, 2, 'an empty week keeps the stored one');
});

test('copyLastWeek: new ids, no cook state, fills only the room', () => {
  const S = fixture({ matrix: weekWith(2) });
  S.lastWeek = [{ protein: 'Chicken breast', servings: 2, custom: false }, { carb: 'Rice', servings: 1, custom: false }];
  S.plan = [newMeal({ protein: 'Tofu' })];
  const added = copyLastWeek(S);
  assert.equal(added.length, 1, 'one portion of room left');
  assert.equal(S.plan.length, 2);
  assert.equal(S.plan[0].protein, 'Tofu', 'the planned meal is kept');
  assert.equal(added[0].protein, 'Chicken breast');
  assert.ok(added[0].id, 'the copy gets a fresh id');
  assert.equal(added[0].cooked, false);
  assert.equal(added[0].usage, undefined);
});

test('templates: save, rename, delete; a template keeps its meals after the recipe is deleted', () => {
  const S = fixture({ matrix: weekWith(2) });
  S.plan = [newMeal({ protein: 'Chicken breast', servings: 2, source: 'r1', name: 'From recipe', custom: true })];
  S.plan[0].usage = [{ id: 'chk', q: 5 }];
  S.plan[0].cooked = true;
  const tpl = saveTemplate(S, 'Standard week', 'tpl1');
  assert.equal(tpl.plan.length, 1);
  assert.equal(tpl.plan[0].source, undefined, 'no link to the recipe');
  assert.equal(tpl.plan[0].usage, undefined, 'no stock use');
  assert.equal(tpl.plan[0].cooked, undefined, 'no cook state');
  assert.equal(tpl.plan[0].id, undefined, 'no ids');
  assert.equal(saveTemplate(S, '   '), null, 'a template needs a name');
  assert.equal(renameTemplate(S, 'tpl1', 'Busy week'), true);
  assert.equal(S.templates[0].name, 'Busy week');
  // Delete the recipe the meal came from: the template still has the meal.
  S.saved = S.saved.filter((r) => r.id !== 'r1');
  S.plan = [];
  assert.equal(S.templates[0].plan[0].name, 'From recipe');
  assert.equal(deleteTemplate(S, 'tpl1'), true);
  assert.equal(S.templates.length, 0);
});

test('applyTemplate: the schedule comes back, meals fill only the empty room, and no cook state returns', () => {
  const S = fixture({ matrix: weekWith(2) });
  saveTemplate(S, 'Two meals', 'tpl2');
  S.templates[0].plan = [{ protein: 'Chicken breast', servings: 1, custom: false }, { carb: 'Rice', servings: 1, custom: false }];
  S.matrix = weekWith(4);
  S.plan = [newMeal({ protein: 'Tofu' })];
  const added = applyTemplate(S, 'tpl2');
  assert.deepEqual(S.matrix, cleanMatrix(weekWith(2)), 'the template schedule is applied');
  assert.equal(added.length, 1, 'one portion of room left after the template schedule');
  assert.equal(S.plan.length, 2);
  assert.equal(S.plan[0].protein, 'Tofu', 'the planned meal is never overwritten');
  assert.ok(added.every((m) => !m.cooked && m.usage === undefined));
});

/* ---------- 5B: cooking history ---------- */

test('cookHistoryLine: never, today, days, weeks and plurals in English', () => {
  setLang('en');
  const tr = t;
  assert.equal(cookHistoryLine({}, TODAY, tr), 'Never cooked');
  assert.equal(cookHistoryLine({ lastCooked: TODAY, cookCount: 1 }, TODAY, tr), 'Last cooked today · cooked 1 time');
  assert.equal(cookHistoryLine({ lastCooked: '2026-12-05', cookCount: 2 }, TODAY, tr), 'Last cooked 3 days ago · cooked 2 times');
  assert.equal(cookHistoryLine({ lastCooked: '2026-12-01', cookCount: 5 }, TODAY, tr), 'Last cooked 1 week ago · cooked 5 times');
  assert.equal(cookHistoryLine({ lastCooked: '2026-11-24', cookCount: 5 }, TODAY, tr), 'Last cooked 2 weeks ago · cooked 5 times');
});

test('cookHistoryLine: the same boundaries in Spanish', () => {
  setLang('es');
  try {
    assert.equal(cookHistoryLine({}, TODAY, t), 'Sin cocinar todavía');
    assert.equal(cookHistoryLine({ lastCooked: TODAY, cookCount: 1 }, TODAY, t), 'Última vez hoy · cocinada 1 vez');
    assert.equal(cookHistoryLine({ lastCooked: '2026-12-01', cookCount: 2 }, TODAY, t), 'Última vez hace 1 semana · cocinada 2 veces');
  } finally {
    setLang('en');
  }
});

test('applyCook records one more cook on the recipe, and uncook puts the history back', () => {
  const S = fixture({ matrix: weekWith(1) });
  S.plan = [newMeal({ protein: 'Chicken breast', servings: 1, source: 'r1', custom: false })];
  applyCook(S, null, TODAY);
  const r = S.saved.find((x) => x.id === 'r1');
  assert.equal(r.cookCount, 1);
  assert.equal(r.lastCooked, TODAY);
  assert.equal(S.plan[0].cooked, true);
  assert.equal(S.plan[0].cookedBefore.cookCount, 0);
  uncookMeal(S, S.plan[0].id);
  assert.equal(r.cookCount, undefined);
  assert.equal(r.lastCooked, undefined);
  assert.equal(S.plan[0].cookedBefore, undefined);
});

test('a meal copied from a cooked recipe does not carry the recipe history', () => {
  const S = fixture();
  S.saved[0].cookCount = 4;
  S.saved[0].lastCooked = TODAY;
  const copy = newMeal({ ...S.saved[0], source: S.saved[0].id });
  assert.equal(copy.cookCount, undefined);
  assert.equal(copy.lastCooked, undefined);
  assert.equal(copy.source, 'r1', 'the link to the recipe is kept');
});

test('re-saving a recipe keeps its favorite and cooking history', () => {
  const S = fixture({ matrix: weekWith(1) });
  S.saved[0].cookCount = 3;
  S.saved[0].lastCooked = '2026-12-01';
  const meal = newMeal({ protein: 'Chicken breast', servings: 2, source: 'r1' });
  S.plan = [meal];
  saveMealAsRecipe(S, meal.id, false, { meal: 'Meal', riceBowl: 'bowl', bowl: 'bowl', wraps: 'wraps', short: {}, rice: /rice/, quinoa: /quinoa/, tortilla: /tortilla/ });
  const r = S.saved.find((x) => x.id === 'r1');
  assert.equal(r.favorite, true);
  assert.equal(r.cookCount, 3);
  assert.equal(r.lastCooked, '2026-12-01');
});

/* ---------- migrate, backup and merge ---------- */

test('migrate: waste, templates and last week are cleaned and optional', () => {
  const S = migrate({
    waste: [{ id: 'w1', ingredientId: 'chk', qty: 5, unit: 'g', reason: 'nope', date: '2026-12-08' }, { ingredientId: '', qty: 3 }, { ingredientId: 'chk', qty: 0 }],
    templates: [{ id: 't1', name: '  Std  ', matrix: { Mon: { Lunch: true } }, plan: [{ protein: 'Tofu', usage: [], cooked: true }] }, { name: '' }],
    lastWeek: [{ protein: 'Tofu', cooked: true, source: 'x' }],
  });
  assert.equal(S.waste.length, 1);
  assert.equal(S.waste[0].reason, 'other');
  assert.equal(S.templates.length, 1);
  assert.equal(S.templates[0].name, 'Std');
  assert.equal(S.templates[0].plan[0].cooked, undefined);
  assert.equal(S.templates[0].plan[0].usage, undefined);
  assert.equal(S.lastWeek[0].source, undefined);
  assert.equal(S.matrix.Mon.Lunch, true, 'the matrix is still cleaned');
});

test('migrate: an older state with none of the S5 fields loads with empty lists', () => {
  const S = migrate({ ingredients: [], plan: [], saved: [] });
  assert.deepEqual([S.waste, S.templates, S.lastWeek], [[], [], []]);
});

test('backup round trip keeps waste, templates, last week and settings', () => {
  const S = fixture({ matrix: weekWith(2) });
  recordWaste(S, 'chk', 50, 'expired', TODAY);
  saveTemplate(S, 'Round trip', 'tRT');
  S.lastWeek = [{ protein: 'Tofu', servings: 1, custom: false }];
  S.settings.varietyMax = 4;
  const raw = JSON.parse(JSON.stringify(buildBackup(S)));
  const { state } = parseBackup(raw, defaultState());
  assert.equal(state.waste.length, 1);
  assert.equal(state.templates[0].name, 'Round trip');
  assert.equal(state.lastWeek[0].protein, 'Tofu');
  assert.equal(state.settings.varietyMax, 4);
});

test('mergeBackup: waste follows a matched ingredient, duplicates are not added, settings stay', () => {
  const current = fixture();
  current.waste = [{ id: 'w-local', ingredientId: 'chk', qty: 5, unit: 'g', reason: 'other', date: TODAY }];
  current.settings.varietyMax = 3;
  const incoming = fixture();
  incoming.waste = [
    { id: 'w-local', ingredientId: 'chk', qty: 5, unit: 'g', reason: 'other', date: TODAY },
    { id: 'w-remote', ingredientId: 'chk', qty: 9, unit: 'g', reason: 'spoiled', date: TODAY },
  ];
  incoming.settings.varietyMax = 6;
  const merged = mergeBackup(current, incoming);
  assert.deepEqual(merged.waste.map((w) => w.id).sort(), ['w-local', 'w-remote']);
  assert.equal(merged.settings.varietyMax, 3, 'the device keeps its own setting');
});

test('snapshot and restore include waste, so Undo removes a discard', () => {
  const S = fixture();
  const snap = snapshotState(S);
  recordWaste(S, 'chk', 40, 'expired', TODAY);
  assert.equal(S.waste.length, 1);
  restoreSnapshot(S, snap);
  assert.equal(S.waste.length, 0);
  assert.equal(S.ingredients.find((x) => x.id === 'chk').stock, 500);
});
