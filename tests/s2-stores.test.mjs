import test from 'node:test';
import assert from 'node:assert/strict';
import {
  migrate, defaultState, shoppingRows, choosePacks, upsertIngredient, buildBackup, parseBackup,
  sortShoppingRows, shoppingTotal, storeNames, categoryOrder, moveCategory, sortForStore, TYPES,
} from '../js/logic.js';

/* S2 2D: prices, the cheapest objective, totals, stores, in-store order and their sanitizing. */

const chicken = (pkgs) => ({ id: 'c', item: 'Chicken', type: 'Protein', q: 1, unit: 'g', stock: 0, pkgs });
const BIG = { label: 'Big', qty: 1000, price: 5 };
const SMALL = { label: 'Small', qty: 500, price: 2 };
const labels = (pack) => pack.parts.map((p) => [p.label, p.count]);

test('choosePacks: cost is the sum of the chosen packages, and null when one of them has no price', () => {
  const pack = choosePacks(chicken([BIG, SMALL]), 800);
  assert.deepEqual(labels(pack), [['Big', 1]], 'least waste, then fewest packs');
  assert.equal(pack.cost, 5);
  assert.equal(pack.parts[0].price, 5);
  assert.equal(pack.parts[0].store, '');

  const partial = chicken([BIG, { label: 'Small', qty: 500 }]);
  assert.equal(choosePacks(partial, 800).cost, 5, 'the chosen Big is priced');
  assert.equal(choosePacks(partial, 500).cost, null, 'the chosen Small has no price');
  assert.equal(choosePacks(chicken([BIG]), 0).cost, null, 'nothing needed: no cost');
});

test('choosePacks cheapest: the lower total wins when every package has a price', () => {
  const x = chicken([BIG, SMALL]);
  assert.deepEqual(labels(choosePacks(x, 1000)), [['Big', 1]], 'default: least waste');
  const cheap = choosePacks(x, 1000, { cheapest: true });
  assert.deepEqual(labels(cheap), [['Small', 2]], 'two Smalls cost 4, one Big costs 5');
  assert.equal(cheap.cost, 4);
  assert.equal(cheap.leftover, 0);
});

test('choosePacks cheapest: falls back to least waste when a package has no price', () => {
  const x = chicken([BIG, { label: 'Small', qty: 500 }]);
  const pack = choosePacks(x, 1000, { cheapest: true });
  assert.deepEqual(labels(pack), [['Big', 1]]);
  assert.equal(pack.cost, 5);
});

test('shoppingRows: the cheapest setting changes the packs and the row cost', () => {
  const S = migrate({
    ingredients: [{ id: 'c', item: 'Chicken', type: 'Protein', unit: 'g', pkgs: [BIG, SMALL] }],
    essentials: [{ ingredientId: 'c', qty: 1000 }],
  });
  assert.equal(shoppingRows(S)[0].pack.cost, 5);
  S.settings.cheapest = true;
  const row = shoppingRows(S)[0];
  assert.deepEqual(labels(row.pack), [['Small', 2]]);
  assert.equal(row.pack.cost, 4);
});

test('shoppingTotal: adds the priced rows and counts the rest', () => {
  const S = migrate({
    ingredients: [
      { id: 'a', item: 'Chicken', type: 'Protein', unit: 'g', pkgs: [BIG] },
      { id: 'b', item: 'Rice', type: 'Carb', unit: 'g', pkgs: [{ label: 'Bag', qty: 500 }] },
      { id: 'c', item: 'Lettuce', type: 'Cold Veggie', unit: 'g', pkgs: [{ label: 'Head', qty: 300, price: 1.25 }] },
    ],
    essentials: [{ ingredientId: 'a', qty: 1000 }, { ingredientId: 'b', qty: 500 }, { ingredientId: 'c', qty: 300 }],
  });
  const rows = shoppingRows(S);
  assert.equal(rows.find((r) => r.x.item === 'Rice').pack.cost, null);
  assert.deepEqual(shoppingTotal(rows), { total: 6.25, priced: 2, unpriced: 1 });
  assert.deepEqual(shoppingTotal([]), { total: 0, priced: 0, unpriced: 0 });
});

test('stores: a row takes the store of its first chosen package; no store sorts last', () => {
  const S = migrate({
    ingredients: [
      { id: 'a', item: 'Chicken', type: 'Protein', unit: 'g', pkgs: [{ label: 'Big', qty: 1000, store: 'Costco' }] },
      { id: 'b', item: 'Rice', type: 'Carb', unit: 'g', pkgs: [{ label: 'Bag', qty: 500 }] },
      { id: 'c', item: 'Tofu', type: 'Protein', unit: 'g', pkgs: [{ label: 'Pack', qty: 400, store: 'market' }] },
    ],
    essentials: [{ ingredientId: 'a', qty: 1000 }, { ingredientId: 'b', qty: 500 }, { ingredientId: 'c', qty: 400 }],
  });
  const rows = shoppingRows(S);
  assert.equal(rows.find((r) => r.x.item === 'Chicken').store, 'Costco');
  assert.equal(rows.find((r) => r.x.item === 'Rice').store, '');
  assert.deepEqual(storeNames(S), ['Costco', 'market']);
  assert.deepEqual(sortShoppingRows(rows, 'store').map((r) => r.x.item), ['Chicken', 'Tofu', 'Rice']);
});

test('stores: names are exact, unique and sorted; empty names are ignored', () => {
  const S = migrate({
    ingredients: [
      { id: 'a', item: 'Chicken', type: 'Protein', unit: 'g', pkgs: [{ label: 'A', qty: 1, store: 'Costco' }, { label: 'B', qty: 2, store: '  ' }] },
      { id: 'b', item: 'Tofu', type: 'Protein', unit: 'g', pkgs: [{ label: 'C', qty: 3, store: 'COSTCO' }, { label: 'D', qty: 4, store: 'Costco' }] },
    ],
  });
  assert.deepEqual([...storeNames(S)].sort(), ['COSTCO', 'Costco'], 'both spellings, each once');
  assert.deepEqual(storeNames(defaultState()), []);
});

test('storeOrders: default order, a moved category, and unknown or empty entries are dropped', () => {
  const S = defaultState();
  assert.deepEqual(categoryOrder(S, 'Costco'), TYPES);
  assert.equal(moveCategory(S, 'Costco', 'Carb', -1), true);
  assert.deepEqual(S.storeOrders.Costco.slice(0, 3), ['Carb', 'Protein', 'Hot Veggie']);
  assert.equal(moveCategory(S, 'Costco', 'Carb', -1), false, 'already first');
  assert.equal(moveCategory(S, '', 'Carb', 1), false, 'no store: nothing is saved');
  assert.equal(S.storeOrders[''], undefined);

  // Among the shown categories only: Protein moves past Hot Veggie, skipping the hidden ones.
  assert.equal(moveCategory(S, 'Costco', 'Protein', 1, ['Protein', 'Hot Veggie']), true);
  assert.deepEqual(categoryOrder(S, 'Costco').slice(0, 3), ['Carb', 'Hot Veggie', 'Protein']);

  const messy = migrate({ storeOrders: { Costco: ['Meat', 'Carb', 'Carb'] } });
  assert.deepEqual(messy.storeOrders, { Costco: ['Meat', 'Carb'] });
  assert.deepEqual(categoryOrder(messy, 'Costco').slice(0, 2), ['Carb', 'Protein'], 'unknown categories are ignored in the order');
  assert.deepEqual(migrate({ storeOrders: 'nope' }).storeOrders, {});
  assert.deepEqual(migrate({ storeOrders: { Costco: [] } }).storeOrders, {});
});

test('sortForStore: categories in the store order, then by name; unlisted categories last', () => {
  const rows = [{ x: { item: 'B', type: 'Protein' } }, { x: { item: 'A', type: 'Carb' } }, { x: { item: 'C', type: 'Dressing' } }];
  assert.deepEqual(sortForStore(rows, ['Carb', 'Protein']).map((r) => r.x.item), ['A', 'B', 'C']);
});

test('settings.cheapest: defaults to false, is cleaned, and survives a backup', () => {
  assert.equal(defaultState().settings.cheapest, false);
  assert.equal(migrate({}).settings.cheapest, false);
  assert.equal(migrate({ settings: { cheapest: 'yes' } }).settings.cheapest, false);
  assert.equal(migrate({ settings: { cheapest: true } }).settings.cheapest, true);

  const S = defaultState();
  S.settings.cheapest = true;
  const back = parseBackup(JSON.parse(JSON.stringify(buildBackup(S))), defaultState());
  assert.equal(back.state.settings.cheapest, true);
});

test('upsertIngredient: package store and price are kept and sanitized', () => {
  const S = defaultState();
  upsertIngredient(S, {
    item: 'Tofu', type: 'Protein', unit: 'g', q: 100,
    pkgs: [
      { label: 'Pack', qty: 400, store: 'Market', price: 2.5 },
      { label: 'Big', qty: 800, store: '', price: -1 },
      { label: 'Tub', qty: 500, price: '' },
    ],
  });
  const pkgs = S.ingredients[0].pkgs;
  assert.deepEqual(pkgs[0], { label: 'Pack', qty: 400, store: 'Market', price: 2.5 });
  assert.deepEqual(pkgs[1], { label: 'Big', qty: 800 }, 'empty store and negative price are dropped');
  assert.deepEqual(pkgs[2], { label: 'Tub', qty: 500 }, 'empty price is dropped');
});
