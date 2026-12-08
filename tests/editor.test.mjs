import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  readBackupText, docView, saveIngredient, removeIngredientById, saveRecipe, saveEssential, addEssentialByName,
  removeEssentialById, addExtra, saveExtra, removeExtra, validateDoc, isBlocked, changeSummary, exportDoc,
  exportFileName, EDITOR_DICT,
} from '../tools/editor/editor-core.js';
import { BACKUP_FORMAT, BACKUP_SCHEMA, buildBackup, parseBackup, defaultState } from '../js/logic.js';
import { buildEditorHtml, buildEditorCode } from '../tools/build-editor.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TODAY = new Date('2026-12-08T09:00:00Z');

/* A small backup in the current envelope. It carries fields the editor has never heard of. */
function fixture() {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA,
    exportedAt: '2026-10-25T20:00:00.000Z',
    data: {
      lang: 'en', theme: 'sunset', customTheme: null,
      matrix: { Mon: { Lunch: true, Dinner: true, Snack: false } },
      ingredients: [
        { id: 'chk', item: 'Chicken breast', type: 'Protein', q: 150, unit: 'g', stock: 500, notes: '', zzNote: 'keep me',
          pkgs: [{ label: 'Pack', qty: 1000, unit: 'g', preferred: true, store: 'Costco', price: 9.5 }] },
        { id: 'spi', item: 'Spinach', type: 'Cold Veggie', q: 40, unit: 'g', stock: 200, notes: '', pkgs: [] },
        { id: 'rice', item: 'Rice', type: 'Carb', q: 80, unit: 'g', stock: 1000, notes: '', pkgs: [] },
        { id: 'sty', item: 'Teriyaki', type: 'Style', q: 0, unit: 'unit', notes: '', pkgs: [] },
        { id: 'sau', item: 'Soy sauce', type: 'Dressing Ingredient', parent: 'Teriyaki', q: 10, unit: 'ml', stock: 300, notes: '', pkgs: [] },
        { id: 'dre', item: 'Sesame dressing', type: 'Dressing', q: 1, unit: 'unit', notes: '', pkgs: [] },
      ],
      savedMeals: [
        { id: 'r1', name: 'Chicken rice', protein: 'Chicken breast', carb: 'Rice', style: 'Teriyaki', cold: ['Spinach'], hot: [],
          dressings: [], servings: 1, defaultServings: 2, custom: true, favorite: true, open: true, cooked: false, futureMealField: 7 },
      ],
      currentMealPlan: [
        { id: 'p1', name: '', protein: 'Chicken breast', carb: 'Rice', style: '', cold: ['Spinach'], hot: [], dressings: ['Sesame dressing'],
          servings: 2, custom: false, open: true, cooked: false },
      ],
      weeklyEssentials: [{ id: 'e1', ingredientId: 'rice', name: 'Rice', qty: 1, needed: true }],
      shoppingChecks: { spi: true },
      recent: ['r1'],
      extras: [{ id: 'x1', name: 'Paper towels', qty: 1, unit: 'roll', checked: false }],
      storeOrders: { Costco: ['Protein'] },
      waste: [], templates: [], lastWeek: [], settings: { varietyMax: 2 },
      futureSection: { keep: true },
    },
  };
}

const openDoc = (raw) => {
  const res = readBackupText(JSON.stringify(raw));
  assert.equal(res.ok, true, res.reason);
  return res.doc;
};
const ing = (doc, id) => doc.data.ingredients.find((i) => i.id === id);
const problemCodes = (doc) => validateDoc(doc).map((p) => `${p.section}:${p.code}`);

/* ---------- opening ---------- */

test('opens a valid backup, and rejects bad files with a reason', () => {
  assert.equal(readBackupText('{not json').reason, 'notJson');
  assert.equal(readBackupText('[]').reason, 'notBackup');
  assert.equal(readBackupText('{"hello":1}').reason, 'notBackup');
  assert.equal(readBackupText(JSON.stringify({ format: BACKUP_FORMAT, data: {} })).reason, 'noIngredients');
  const ok = readBackupText(JSON.stringify(fixture()));
  assert.equal(ok.ok, true);
  assert.equal(ok.converted, false);
});

test('an older-format file is converted once and reported as converted', () => {
  const res = readBackupText(JSON.stringify({ ingredients: [{ id: 'a', item: 'Rice', type: 'Carb', q: 1, unit: 'g' }] }));
  assert.equal(res.ok, true);
  assert.equal(res.converted, true);
  assert.equal(res.doc.format, BACKUP_FORMAT);
  assert.equal(res.doc.data.ingredients[0].item, 'Rice');
});

test('missing lists are created empty on open, so the editor never reads undefined', () => {
  const raw = fixture();
  delete raw.data.extras;
  delete raw.data.weeklyEssentials;
  const doc = openDoc(raw);
  assert.deepEqual(doc.data.extras, []);
  assert.deepEqual(doc.data.weeklyEssentials, []);
});

/* ---------- round trip and unknown fields ---------- */

test('opening and exporting without edits keeps every field and item', () => {
  const original = fixture();
  const doc = openDoc(original);
  const out = exportDoc(doc, TODAY);
  assert.equal(out.exportedAt, TODAY.toISOString());
  assert.equal(out.schemaVersion, BACKUP_SCHEMA);
  assert.deepEqual(out.data, doc.data);
  assert.deepEqual(
    parseBackup(structuredClone(out), defaultState('en')).state,
    parseBackup(structuredClone(original), defaultState('en')).state,
  );
});

test('an edit keeps unknown fields on the edited item and on untouched items', () => {
  const doc = openDoc(fixture());
  const untouched = JSON.stringify(doc.data.ingredients.find((i) => i.id === 'spi'));
  const res = saveIngredient(doc, {
    item: 'Chicken breast', type: 'Protein', parent: '', q: '150', unit: 'g', stock: '420', bestBy: '2026-12-10',
    min: '', convPer: '', convUnit: '', notes: 'thighs next time', pkgs: [],
  }, 'chk');
  assert.equal(res.ok, true);
  assert.equal(ing(doc, 'chk').zzNote, 'keep me');
  assert.equal(ing(doc, 'chk').bestBy, '2026-12-10');
  assert.equal(ing(doc, 'chk').stock, 420);
  assert.equal(JSON.stringify(ing(doc, 'spi')), untouched);
  assert.deepEqual(doc.data.futureSection, { keep: true });
  assert.equal(doc.data.savedMeals[0].futureMealField, 7);
});

test('a field added by a future version survives a full round trip through the editor', () => {
  const raw = fixture();
  raw.data.ingredients[0].futureField = { nested: [1, 2] };
  const doc = openDoc(raw);
  saveRecipe(doc, 'r1', { name: 'Chicken rice', protein: 'Chicken breast', carb: 'Rice', style: 'Teriyaki', cold: ['Spinach'], hot: [], dressings: [], servings: '1', defaultServings: '2', favorite: true });
  const again = readBackupText(JSON.stringify(exportDoc(doc)));
  assert.equal(again.ok, true);
  assert.deepEqual(again.doc.data.ingredients[0].futureField, { nested: [1, 2] });
});

/* ---------- validation: each rule, with a failing and a passing case ---------- */

test('duplicate names are found, case-insensitively, and cannot be saved', () => {
  const doc = openDoc(fixture());
  assert.ok(!problemCodes(doc).includes('ingredient:dupName'));
  const res = saveIngredient(doc, { item: 'rice', type: 'Carb', q: 1, unit: 'g', stock: 0, pkgs: [] }, 'spi');
  assert.ok(!res.ok);
  assert.equal(res.error, 'duplicate');
  assert.equal(ing(doc, 'spi').item, 'Spinach');
  doc.data.ingredients[1].item = 'RICE';
  assert.ok(problemCodes(doc).includes('ingredient:dupName'));
  assert.equal(isBlocked(validateDoc(doc)), true);
});

test('a package without a size is an error; a sized package is not', () => {
  const doc = openDoc(fixture());
  assert.ok(!problemCodes(doc).includes('ingredient:pkgNoSize'));
  ing(doc, 'chk').pkgs.push({ label: 'Tub', qty: 0 });
  assert.ok(problemCodes(doc).includes('ingredient:pkgNoSize'));
});

test('a preferred flag on more than one package is rejected', () => {
  const doc = openDoc(fixture());
  ing(doc, 'chk').pkgs.push({ label: 'Tub', qty: 500, unit: 'g', preferred: true });
  assert.ok(problemCodes(doc).includes('ingredient:pkgTwoPreferred'));
  ing(doc, 'chk').pkgs[1].preferred = false;
  assert.ok(!problemCodes(doc).includes('ingredient:pkgTwoPreferred'));
});

test('best-by must be a real YYYY-MM-DD date', () => {
  const doc = openDoc(fixture());
  ing(doc, 'chk').bestBy = '2026-02-30';
  assert.ok(problemCodes(doc).includes('ingredient:badDate'));
  ing(doc, 'chk').bestBy = '2026-12-10';
  assert.ok(!problemCodes(doc).includes('ingredient:badDate'));
});

test('a barcode that is not text is rejected', () => {
  const doc = openDoc(fixture());
  ing(doc, 'chk').pkgs[0].barcode = 4006381333931;
  assert.ok(problemCodes(doc).includes('ingredient:barcodeNotText'));
  ing(doc, 'chk').pkgs[0].barcode = '4006381333931';
  assert.ok(!problemCodes(doc).includes('ingredient:barcodeNotText'));
});

test('negative numbers are rejected in ingredients, recipes, essentials and extras', () => {
  const doc = openDoc(fixture());
  assert.deepEqual(problemCodes(doc).filter((c) => c.endsWith(':negative')), []);
  ing(doc, 'chk').stock = -1;
  doc.data.savedMeals[0].servings = -2;
  doc.data.weeklyEssentials[0].qty = -3;
  doc.data.extras[0].qty = -4;
  const codes = problemCodes(doc);
  assert.ok(codes.includes('ingredient:negative'));
  assert.ok(codes.includes('recipe:negative'));
  assert.ok(codes.includes('essential:negative'));
  assert.ok(codes.includes('extra:negative'));
});

test('a reference to a missing ingredient is only a warning, and does not block', () => {
  const doc = openDoc(fixture());
  doc.data.currentMealPlan[0].protein = 'Tofu';
  const p = validateDoc(doc).find((x) => x.code === 'refMissing');
  assert.equal(p.severity, 'warning');
  assert.equal(isBlocked(validateDoc(doc)), false);
});

test('an invalid file cannot be exported past the blocking problems', () => {
  const doc = openDoc(fixture());
  doc.data.ingredients[0].item = '';
  assert.equal(isBlocked(validateDoc(doc)), true);
});

/* ---------- editing rules ---------- */

test('renaming an ingredient updates meals, essentials and sub-ingredient parents', () => {
  const doc = openDoc(fixture());
  const res = saveIngredient(doc, { item: 'Chicken thigh', type: 'Protein', q: 150, unit: 'g', stock: 500, pkgs: [] }, 'chk');
  assert.equal(res.ok, true);
  assert.equal(doc.data.savedMeals[0].protein, 'Chicken thigh');
  assert.equal(doc.data.currentMealPlan[0].protein, 'Chicken thigh');
  assert.equal(ing(doc, 'chk').item, 'Chicken thigh');
  const rename = saveIngredient(doc, { item: 'Teriyaki sauce', type: 'Style', q: 0, unit: 'unit', stock: 0, pkgs: [] }, 'sty');
  assert.equal(rename.ok, true);
  assert.equal(ing(doc, 'sau').parent, 'Teriyaki sauce');
  assert.equal(doc.data.savedMeals[0].style, 'Teriyaki sauce');
  assert.equal(doc.data.currentMealPlan[0].style, '');
});

test('renaming an essential ingredient updates the essential list', () => {
  const doc = openDoc(fixture());
  saveIngredient(doc, { item: 'Brown rice', type: 'Carb', q: 80, unit: 'g', stock: 1000, pkgs: [] }, 'rice');
  assert.equal(doc.data.weeklyEssentials[0].name, 'Brown rice');
  assert.equal(doc.data.savedMeals[0].carb, 'Brown rice');
});

test('the acceptance edit: best-by, a barcode on a package, and a rename all update', () => {
  const doc = openDoc(fixture());
  saveIngredient(doc, {
    item: 'Chicken breast', type: 'Protein', q: 150, unit: 'g', stock: 500, bestBy: '2026-12-12',
    pkgs: [{ label: 'Pack', qty: 1000, unit: 'g', preferred: true, barcode: '4006381333931', store: 'Costco', price: 9.5 }],
  }, 'chk');
  assert.equal(ing(doc, 'chk').bestBy, '2026-12-12');
  assert.equal(ing(doc, 'chk').pkgs[0].barcode, '4006381333931');
  saveIngredient(doc, { item: 'Chicken thigh', type: 'Protein', q: 150, unit: 'g', stock: 500, bestBy: '2026-12-12', pkgs: [] }, 'chk');
  assert.equal(doc.data.savedMeals[0].protein, 'Chicken thigh');
});

test('deleting an ingredient also removes its essential link', () => {
  const doc = openDoc(fixture());
  assert.equal(removeIngredientById(doc, 'rice'), true);
  assert.equal(doc.data.weeklyEssentials.length, 0);
  assert.equal(doc.data.ingredients.some((i) => i.id === 'rice'), false);
});

test('recipes change only the known fields and clear the name when the name is empty', () => {
  const doc = openDoc(fixture());
  saveRecipe(doc, 'r1', { name: '', protein: 'Chicken breast', carb: 'Rice', style: '', cold: ['Spinach'], hot: [], dressings: ['Sesame dressing'], servings: '3', defaultServings: '2', favorite: false });
  const m = doc.data.savedMeals[0];
  assert.equal(m.name, '');
  assert.equal(m.custom, false);
  assert.deepEqual(m.dressings, ['Sesame dressing']);
  assert.equal(m.servings, 3);
  assert.equal(m.futureMealField, 7);
});

test('essentials: quantity, needed and removal; adding a name twice is refused', () => {
  const doc = openDoc(fixture());
  assert.equal(saveEssential(doc, 'e1', { qty: '2', needed: false }), true);
  assert.equal(doc.data.weeklyEssentials[0].qty, 2);
  assert.equal(doc.data.weeklyEssentials[0].needed, false);
  assert.equal(addEssentialByName(doc, 'Rice').status, 'exists');
  assert.equal(addEssentialByName(doc, '  ').status, 'empty');
  assert.equal(addEssentialByName(doc, 'Eggs').status, 'added');
  assert.equal(removeEssentialById(doc, 'e1'), true);
  assert.equal(doc.data.weeklyEssentials.some((e) => e.name === 'Rice'), false);
});

test('extras: add, change and remove', () => {
  const doc = openDoc(fixture());
  assert.equal(addExtra(doc, { name: '  ', qty: 1, unit: '' }), null);
  const x = addExtra(doc, { name: 'Foil', qty: '1', unit: 'roll' });
  assert.equal(doc.data.extras.length, 2);
  assert.equal(saveExtra(doc, x.id, { name: '', qty: 1, unit: '' }), false);
  assert.equal(saveExtra(doc, x.id, { name: 'Baking foil', qty: '2', unit: 'roll' }), true);
  assert.equal(removeExtra(doc, x.id), true);
  assert.equal(doc.data.extras.length, 1);
});

test('the view is the same objects as the document, so in-place rules land in the document', () => {
  const doc = openDoc(fixture());
  const view = docView(doc);
  assert.equal(view.ingredients, doc.data.ingredients);
  assert.equal(view.saved, doc.data.savedMeals);
});

/* ---------- review, counts and export ---------- */

test('the change summary matches the app restore preview counts', () => {
  const baseline = openDoc(fixture());
  const doc = structuredClone(baseline);
  saveIngredient(doc, { item: 'Chicken breast', type: 'Protein', q: 150, unit: 'g', stock: 300, bestBy: '2026-12-10', pkgs: [] }, 'chk');
  addExtra(doc, { name: 'Foil', qty: 1, unit: 'roll' });
  const s = changeSummary(baseline, doc);
  assert.equal(s.changes.ingredients.changed, 1);
  assert.equal(s.changes.pantry.changed, 1);
  assert.equal(s.counts.ingredients, 6);
  assert.equal(s.counts.meals, 1);
});

test('the export file name follows MealPrepPlanner_YYYY-MM-DD.json and keeps the schema version', () => {
  assert.equal(exportFileName(new Date(2026, 11, 8)), 'MealPrepPlanner_2026-12-08.json');
  const out = exportDoc(openDoc(fixture()), TODAY);
  assert.equal(out.format, BACKUP_FORMAT);
  assert.equal(out.schemaVersion, BACKUP_SCHEMA);
});

test('an exported file opens again in the editor with no blocking problems', () => {
  const doc = openDoc(fixture());
  saveIngredient(doc, { item: 'Chicken breast', type: 'Protein', q: 150, unit: 'g', stock: 300, bestBy: '2026-12-10', pkgs: [] }, 'chk');
  const again = readBackupText(JSON.stringify(exportDoc(doc, TODAY)));
  assert.equal(again.ok, true);
  assert.equal(isBlocked(validateDoc(again.doc)), false);
  assert.equal(buildBackup(parseBackup(structuredClone(again.doc), defaultState('en')).state).format, BACKUP_FORMAT);
});

/* ---------- language and build rules ---------- */

test('English and Spanish editor text have the same keys', () => {
  const en = Object.keys(EDITOR_DICT.en).sort();
  const es = Object.keys(EDITOR_DICT.es).sort();
  assert.deepEqual(es.filter((k) => !en.includes(k)), []);
  assert.deepEqual(en.filter((k) => !es.includes(k)), []);
});

test('the inlined code keeps the app rules: the same buildBackup and parseBackup source as logic.js', () => {
  const logic = readFileSync(join(root, 'js/logic.js'), 'utf8');
  const code = buildEditorCode();
  for (const name of ['buildBackup', 'parseBackup', 'summarizeRestore', 'upsertIngredient']) {
    const m = logic.match(new RegExp(`export (function ${name}\\b[\\s\\S]*?\\n\\}\\n)`));
    assert.ok(m, `${name} found in logic.js`);
    assert.ok(code.includes(m[1]), `${name} is inlined unchanged`);
  }
});

test('the built page has no import statement, no network reference and no storage use', () => {
  const html = buildEditorHtml();
  assert.equal(/^\s*import\s/m.test(html), false);
  assert.equal(/https?:\/\//i.test(html), false);
  assert.equal(/href=/i.test(html), false);
  assert.equal(/src=/i.test(html), false);
  for (const word of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'fetch(', 'XMLHttpRequest']) {
    assert.equal(html.includes(word), false, `no ${word}`);
  }
});

test('the source bundle builder leaves the generated editor out', () => {
  const src = readFileSync(join(root, 'tools/build-source-bundle.mjs'), 'utf8');
  assert.ok(src.includes('docs/MealPrep_Editor.html'));
});
