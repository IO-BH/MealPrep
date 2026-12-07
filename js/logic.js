/*
 * Pure data rules for MealPrep. No DOM, no storage, no globals.
 * Every function takes the state object explicitly, so it can be tested in Node.
 */

export const TYPES = [
  'Protein', 'Carb', 'Hot Veggie', 'Cold Veggie', 'Hot and Cold Veggie',
  'Style', 'Dressing', 'Dressing Ingredient', 'Weekly Essential',
];
export const ESSENTIAL_TYPE = 'Weekly Essential';
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SLOTS = ['Lunch', 'Dinner', 'Snack'];
export const THEMES = ['sunset', 'espresso', 'sage', 'ocean', 'berry', 'slate'];
export const BACKUP_FORMAT = 'MealPrep Planner backup';
export const BACKUP_SCHEMA = 'mealprep.backup.v1'; // data-format marker, not a release name

/* ---------- small helpers ---------- */

let seq = 0;
export const uid = () =>
  Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);

const str = (v) => (v == null ? '' : String(v).trim());
const num = (v, d = 0) => { const n = +v; return Number.isFinite(n) ? n : d; };
const nonneg = (v, d = 0) => Math.max(0, num(v, d));
const strList = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export const lc = (s) => String(s ?? '').toLowerCase();
const r6 = (n) => Math.round(n * 1e6) / 1e6;

export const fmt = (n) => {
  n = num(n);
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
};

/* ---------- default state and migration ---------- */

export function detectLang() {
  const l = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return l.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function defaultMatrix() {
  return Object.fromEntries(DAYS.map((d) => [d, { Lunch: true, Dinner: true, Snack: false }]));
}

export function defaultState(lang = detectLang()) {
  return {
    ingredients: [], saved: [], plan: [], checks: {}, recent: [], essentials: [],
    theme: 'sunset', customTheme: null, lang: lang === 'es' ? 'es' : 'en',
    matrix: defaultMatrix(),
  };
}

function newEssentialIngredient(name) {
  return { id: uid(), item: name, type: ESSENTIAL_TYPE, parent: '', q: 1, unit: 'unit', stock: 0, pkgs: [], notes: '' };
}

function normPkgs(i) {
  if (Array.isArray(i.pkgs)) {
    return i.pkgs
      .filter((p) => p && typeof p === 'object')
      .map((p) => ({ label: str(p.label), qty: nonneg(p.qty) }))
      .filter((p) => p.label || p.qty);
  }
  const out = [];
  if (num(i.p1) > 0) out.push({ label: str(i.l1) || 'Package', qty: num(i.p1) });
  if (num(i.p2) > 0) out.push({ label: str(i.l2) || 'Package', qty: num(i.p2) });
  return out;
}

export function normMeal(m) {
  if (!m || typeof m !== 'object') return null;
  const out = {
    ...m,
    id: str(m.id) || uid(),
    name: str(m.name),
    protein: str(m.protein), carb: str(m.carb), style: str(m.style),
    servings: Math.max(0, Math.round(num(m.servings, 1))),
    cold: strList(m.cold ?? m.veggies), hot: strList(m.hot), dressings: strList(m.dressings),
    open: m.open !== false,
    source: m.source ? str(m.source) : null,
    cooked: !!m.cooked,
  };
  out.custom = !!(m.custom && out.name);
  delete out.veggies;
  return out;
}

/**
 * Turns anything that looks like saved state (current, older, or hand-edited)
 * into a complete, valid state object. Never throws on bad input.
 */
export function migrate(raw) {
  const x = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const s = defaultState(x.lang === 'es' || x.lang === 'en' ? x.lang : detectLang());

  const ct = x.customTheme;
  if (ct && isHex(ct.primary) && isHex(ct.secondary)) {
    s.customTheme = { primary: ct.primary, secondary: ct.secondary, mode: ct.mode === 'dark' ? 'dark' : 'light' };
  }
  s.theme = typeof x.theme === 'string' && x.theme ? x.theme : x.dark ? 'espresso' : 'sunset';
  if (s.theme === 'custom' ? !s.customTheme : !THEMES.includes(s.theme)) s.theme = 'sunset';

  // Ingredients: unique ids, unique case-insensitive names.
  const ids = new Set(), names = new Set();
  for (const i of Array.isArray(x.ingredients) ? x.ingredients : []) {
    if (!i || typeof i !== 'object') continue;
    const base = str(i.item);
    if (!base) continue;
    let item = base, n = 2;
    while (names.has(lc(item))) item = `${base} (${n++})`;
    names.add(lc(item));
    let id = str(i.id);
    if (!id || ids.has(id)) id = uid();
    ids.add(id);
    const type = TYPES.includes(i.type) ? i.type : 'Protein';
    s.ingredients.push({
      id, item, type,
      parent: type === 'Dressing Ingredient' ? str(i.parent) : '',
      q: nonneg(i.q), unit: str(i.unit) || 'unit', stock: nonneg(i.stock),
      pkgs: normPkgs(i), notes: str(i.notes),
    });
  }

  // Weekly essentials are links to ingredients.
  const linked = new Set();
  for (const e of Array.isArray(x.essentials) ? x.essentials : []) {
    if (!e || typeof e !== 'object') continue;
    const name = str(e.name);
    let ing = s.ingredients.find((i) => i.id === str(e.ingredientId)) ||
              s.ingredients.find((i) => lc(i.item) === lc(name));
    if (!ing) {
      if (!name) continue;
      ing = newEssentialIngredient(name);
      s.ingredients.push(ing);
    }
    if (linked.has(ing.id)) continue;
    linked.add(ing.id);
    s.essentials.push({
      id: str(e.id) || uid(), ingredientId: ing.id, name: ing.item,
      qty: e.qty == null ? 1 : nonneg(e.qty, 1), needed: e.needed !== false,
    });
  }

  s.plan = (Array.isArray(x.plan) ? x.plan : []).map(normMeal).filter(Boolean);
  s.saved = (Array.isArray(x.saved) ? x.saved : Array.isArray(x.savedMeals) ? x.savedMeals : [])
    .map(normMeal).filter(Boolean);
  const savedIds = new Set(s.saved.map((m) => m.id));
  s.recent = strList(x.recent).filter((id) => savedIds.has(id));

  // Shopping checks are keyed by ingredient id. Older data used names.
  if (x.checks && typeof x.checks === 'object') {
    for (const [k, v] of Object.entries(x.checks)) {
      if (!v) continue;
      const ing = s.ingredients.find((i) => i.id === k) || s.ingredients.find((i) => i.item === k);
      if (ing) s.checks[ing.id] = true;
    }
  }

  const mx = x.matrix && typeof x.matrix === 'object' ? x.matrix : {};
  for (const d of DAYS) {
    s.matrix[d] = {};
    for (const sl of SLOTS) {
      s.matrix[d][sl] = mx[d] && typeof mx[d][sl] === 'boolean' ? mx[d][sl] : sl !== 'Snack';
    }
  }
  return s;
}

/* ---------- lookups ---------- */

export const byId = (S, id) => S.ingredients.find((i) => i.id === id);
export const byName = (S, name) => S.ingredients.find((i) => i.item === name);
export const ofType = (S, type) => S.ingredients.filter((i) => i.type === type);
export const veggies = (S, type) => S.ingredients.filter((i) => i.type === type || i.type === 'Hot and Cold Veggie');

/* ---------- meals ---------- */

const SHORT = {
  'Chicken breast': 'Chicken', 'Lean ground turkey': 'Turkey',
  'Salmon fillet': 'Salmon', 'Extra-firm tofu': 'Tofu',
};

export const isBlankMeal = (m) => !m.protein && !m.carb && !m.style && !(m.custom && m.name);

export function autoName(m) {
  const p = SHORT[m.protein] || m.protein || 'Meal', c = m.carb || '', st = m.style || '';
  if (/rice/i.test(c)) return [st, p, 'Rice Bowl'].filter(Boolean).join(' ');
  if (/quinoa|couscous/i.test(c)) return [st, p, c, 'Bowl'].filter(Boolean).join(' ');
  if (/tortilla/i.test(c)) return [st, p, 'Wraps'].filter(Boolean).join(' ');
  return [st, p, c].filter(Boolean).join(' ');
}

export const mealTitle = (m) => (m.custom && m.name ? m.name : autoName(m));
export const mealMeta = (m) =>
  [m.protein, m.carb, m.style, ...m.cold, ...m.hot, ...m.dressings].filter(Boolean).join(' · ');

export function newMeal(base = {}) {
  const { id, open, cooked, favorite, defaultServings, ...rest } = structuredClone(base);
  return normMeal({ name: '', custom: false, servings: 1, ...rest, id: uid(), open: true, cooked: false });
}

export function duplicateMeal(S, id) {
  const i = S.plan.findIndex((m) => m.id === id);
  if (i < 0) return null;
  const copy = newMeal({ ...S.plan[i], source: null });
  S.plan.splice(i + 1, 0, copy);
  return copy;
}

/** Saves a planned meal as a reusable recipe. asNew=true always creates a new recipe. */
export function saveMealAsRecipe(S, mealId, asNew = false) {
  const m = S.plan.find((x) => x.id === mealId);
  if (!m) return null;
  const id = asNew || !m.source ? uid() : m.source;
  const d = normMeal({ ...structuredClone(m), id, defaultServings: m.servings, source: null, open: false, cooked: false });
  d.name = mealTitle(m);
  d.custom = true;
  const j = S.saved.findIndex((x) => x.id === id);
  if (j >= 0) { d.favorite = S.saved[j].favorite; S.saved[j] = d; } else S.saved.unshift(d);
  m.source = id;
  S.recent = [id, ...S.recent.filter((x) => x !== id)].slice(0, 10);
  return d;
}

export function addSavedToPlan(S, recipeId) {
  const r = S.saved.find((x) => x.id === recipeId);
  if (!r) return null;
  const m = newMeal({ ...r, servings: r.defaultServings || r.servings, source: r.id });
  S.plan.push(m);
  S.recent = [r.id, ...S.recent.filter((x) => x !== r.id)].slice(0, 10);
  return m;
}

export function savedFilterCandidates(S, filter) {
  if (filter === 'Protein' || filter === 'Carb' || filter === 'Style') return ofType(S, filter);
  if (filter === 'Ingredient') return S.ingredients.filter((i) => i.type !== 'Style');
  return [];
}

export function filterSaved(S, { query = '', filter = 'All', have = new Set() } = {}) {
  const q = lc(query);
  let rows = S.saved
    .map((m) => ({ m, score: [m.protein, m.carb, m.style, ...m.cold, ...m.hot, ...m.dressings].filter((x) => have.has(x)).length }))
    .filter(({ m }) => !q || lc(`${m.name} ${mealMeta(m)}`).includes(q));
  if (filter === 'Favorites') rows = rows.filter(({ m }) => m.favorite);
  if (filter === 'Recent') {
    rows = rows.filter(({ m }) => S.recent.includes(m.id))
      .sort((a, b) => S.recent.indexOf(a.m.id) - S.recent.indexOf(b.m.id));
  }
  if (have.size) rows = rows.filter((r) => r.score === have.size).sort((a, b) => a.m.name.localeCompare(b.m.name));
  return rows;
}

/* ---------- planner ---------- */

export const activePortions = (S) =>
  DAYS.reduce((n, d) => n + SLOTS.filter((sl) => S.matrix[d][sl]).length, 0);

/** Meals that have not been cooked yet (whatever their servings). */
export const openMeals = (S) => S.plan.filter((m) => !m.cooked);
/** Meals that still need ingredients: not cooked and at least one serving. */
export const isActiveMeal = (m) => !m.cooked && m.servings > 0;
export const activeMeals = (S) => S.plan.filter(isActiveMeal);

export function distributePortions(S, total = activePortions(S)) {
  const meals = openMeals(S);
  if (!meals.length) return false;
  const base = Math.floor(total / meals.length), rem = total % meals.length;
  meals.forEach((m, i) => { m.servings = base + (i < rem ? 1 : 0); });
  return true;
}

/* ---------- requirements, shopping, packages ---------- */

/** One implementation used by both shopping and cooking. */
export function requirementsFor(S, meals) {
  const map = new Map();
  const add = (x, q) => {
    if (!x || !(q > 0)) return;
    const r = map.get(x.id) || { x, q: 0 };
    r.q += q;
    map.set(x.id, r);
  };
  for (const m of meals) {
    const n = m.servings;
    for (const name of [m.protein, m.carb, ...m.cold, ...m.hot]) {
      if (!name) continue;
      const x = byName(S, name);
      if (x) add(x, x.q * n);
    }
    for (const parent of [m.style, ...m.dressings]) {
      if (!parent) continue;
      for (const c of S.ingredients) if (c.parent === parent) add(c, c.q * n);
    }
  }
  return [...map.values()];
}
export const requirements = (S) => requirementsFor(S, activeMeals(S));

/**
 * Finds the package combination that covers `need` with the least waste,
 * then the fewest packages. Work is bounded so odd package sizes cannot freeze the app.
 */
export function choosePacks(x, need) {
  const options = (x.pkgs || []).filter((p) => p.qty > 0);
  if (!options.length || !(need > 0)) return { configured: options.length > 0, parts: [], leftover: 0, total: Math.max(0, need) };
  const EPS = 1e-9;
  let best = null, budget = 200000;
  const counts = new Array(options.length).fill(0);

  const consider = (total, count) => {
    if (total + EPS < need) return;
    const left = Math.max(0, total - need);
    if (!best || left < best.left - EPS || (Math.abs(left - best.left) <= EPS && count < best.count)) {
      best = { left, count, counts: [...counts], total };
    }
  };
  (function walk(i, total, count) {
    if (budget <= 0) return;
    if (i === options.length) { budget--; consider(total, count); return; }
    for (let k = 0; ; k++) {
      counts[i] = k;
      walk(i + 1, total + k * options[i].qty, count + k);
      if (total + k * options[i].qty + EPS >= need || budget <= 0) break;
    }
    counts[i] = 0;
  })(0, 0, 0);

  if (!best) {
    const k = Math.ceil(need / options[0].qty - EPS);
    best = { left: k * options[0].qty - need, count: k, counts: options.map((_, i) => (i === 0 ? k : 0)), total: k * options[0].qty };
  }
  return {
    configured: true,
    parts: options.map((p, i) => ({ label: p.label, qty: p.qty, count: best.counts[i] })).filter((p) => p.count > 0),
    leftover: r6(best.left),
    total: r6(best.total),
  };
}

export const packText = (pack) =>
  pack.parts.map((p) => `${p.count} × ${p.label || fmt(p.qty)}`).join(' + ');

/** Rows for the shopping list: meal requirements plus weekly defaults, minus pantry stock. */
export function shoppingRows(S) {
  const map = new Map();
  for (const r of requirements(S)) map.set(r.x.id, { x: r.x, q: r.q, sources: new Set(['meals']) });
  for (const e of S.essentials) {
    if (!e.needed || !(e.qty > 0)) continue;
    const x = byId(S, e.ingredientId);
    if (!x) continue;
    const r = map.get(x.id) || { x, q: 0, sources: new Set() };
    r.q += e.qty;
    r.sources.add('essential');
    map.set(x.id, r);
  }
  return [...map.values()]
    .map((r) => ({ x: r.x, q: r.q, sources: [...r.sources], needed: r6(Math.max(0, r.q - r.x.stock)) }))
    .filter((r) => r.needed > 1e-9)
    .map((r) => ({ ...r, pack: choosePacks(r.x, r.needed) }));
}

export function sortShoppingRows(rows, mode, checks = {}) {
  const byName_ = (a, b) => a.x.item.localeCompare(b.x.item);
  const copy = [...rows];
  if (mode === 'name') return copy.sort(byName_);
  if (mode === 'status') return copy.sort((a, b) => (!!checks[a.x.id] - !!checks[b.x.id]) || byName_(a, b));
  return copy.sort((a, b) => a.x.type.localeCompare(b.x.type) || byName_(a, b));
}

/** Cooking uses up ingredients for every open meal, then marks those meals cooked. */
export function applyCook(S) {
  const meals = activeMeals(S);
  const used = requirementsFor(S, meals);
  for (const { x, q } of used) x.stock = r6(Math.max(0, x.stock - q));
  for (const m of meals) m.cooked = true;
  return { meals: meals.length, items: used.length };
}

/** Adds checked purchases to the pantry, including the leftover from whole packages. */
export function receivePurchases(S) {
  const rows = shoppingRows(S).filter((r) => S.checks[r.x.id]);
  for (const r of rows) {
    r.x.stock = r6(r.x.stock + r.needed + r.pack.leftover);
    delete S.checks[r.x.id];
  }
  return rows.length;
}

export const pantryStep = (x) => (x.pkgs || []).find((p) => p.qty > 0)?.qty || 1;
export const setStock = (x, v) => { x.stock = r6(Math.max(0, num(v))); return x.stock; };

/* ---------- ingredients ---------- */

export function ingredientRefCount(S, name) {
  return [...S.plan, ...S.saved].filter((m) =>
    [m.protein, m.carb, m.style, ...m.cold, ...m.hot, ...m.dressings].includes(name)).length;
}

function renameReferences(S, from, to) {
  const swap = (v) => (v === from ? to : v);
  for (const m of [...S.plan, ...S.saved]) {
    for (const k of ['protein', 'carb', 'style']) m[k] = swap(m[k]);
    m.cold = m.cold.map(swap); m.hot = m.hot.map(swap); m.dressings = m.dressings.map(swap);
  }
  for (const i of S.ingredients) if (i.parent === from) i.parent = to;
}

/** Creates (id=null) or updates an ingredient. Renames propagate to meals and sub-ingredients. */
export function upsertIngredient(S, draft, id = null) {
  const item = str(draft.item);
  if (!item) return { error: 'empty' };
  const clash = S.ingredients.find((i) => i.id !== id && lc(i.item) === lc(item));
  if (clash) return { error: 'duplicate', name: clash.item };
  const type = TYPES.includes(draft.type) ? draft.type : 'Protein';
  const fields = {
    item, type,
    parent: type === 'Dressing Ingredient' ? str(draft.parent) : '',
    q: nonneg(draft.q), unit: str(draft.unit) || 'unit',
    pkgs: (draft.pkgs || []).map((p) => ({ label: str(p.label), qty: nonneg(p.qty) })).filter((p) => p.label || p.qty),
    notes: str(draft.notes),
  };
  if (!id) {
    const x = { id: uid(), stock: 0, ...fields };
    S.ingredients.push(x);
    return { ok: true, id: x.id };
  }
  const x = byId(S, id);
  if (!x) return { error: 'missing' };
  const old = x.item;
  Object.assign(x, fields);
  if (old !== item) renameReferences(S, old, item);
  for (const e of S.essentials) if (e.ingredientId === x.id) e.name = x.item;
  return { ok: true, id };
}

export function deleteIngredient(S, id) {
  const x = byId(S, id);
  if (!x) return false;
  S.ingredients = S.ingredients.filter((i) => i.id !== id);
  S.essentials = S.essentials.filter((e) => e.ingredientId !== id);
  delete S.checks[id];
  for (const i of S.ingredients) if (i.parent === x.item) i.parent = '';
  return true;
}

/* ---------- weekly essentials ---------- */

export function addEssential(S, name) {
  const n = str(name);
  if (!n) return { status: 'empty' };
  let x = S.ingredients.find((i) => lc(i.item) === lc(n));
  if (!x) { x = newEssentialIngredient(n); S.ingredients.push(x); }
  const existing = S.essentials.find((e) => e.ingredientId === x.id);
  if (existing) { existing.needed = true; return { status: 'exists' }; }
  S.essentials.push({ id: uid(), ingredientId: x.id, name: x.item, qty: 1, needed: true });
  return { status: 'added' };
}

/** Removes the default. The auto-created ingredient goes too, unless it holds stock. */
export function removeEssential(S, id) {
  const e = S.essentials.find((x) => x.id === id);
  if (!e) return false;
  S.essentials = S.essentials.filter((x) => x.id !== id);
  const x = byId(S, e.ingredientId);
  if (x && x.type === ESSENTIAL_TYPE && x.stock === 0 && !ingredientRefCount(S, x.item)) deleteIngredient(S, x.id);
  return true;
}

/* ---------- backup ---------- */

export function buildBackup(S) {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA,
    exportedAt: new Date().toISOString(),
    data: {
      lang: S.lang, theme: S.theme, customTheme: S.customTheme, matrix: S.matrix,
      ingredients: S.ingredients, savedMeals: S.saved, currentMealPlan: S.plan,
      weeklyEssentials: S.essentials, shoppingChecks: S.checks, recent: S.recent,
    },
  };
}

/** Reads current and older backup shapes. Throws Error('invalid') for anything else. */
export function parseBackup(raw, current) {
  if (raw && raw.format === BACKUP_FORMAT && raw.data && typeof raw.data === 'object') {
    const d = raw.data;
    if (!Array.isArray(d.ingredients)) throw new Error('invalid');
    return {
      meta: { exportedAt: raw.exportedAt || null, legacy: false },
      state: migrate({
        ...current, lang: d.lang ?? current.lang, theme: d.theme ?? current.theme,
        customTheme: d.customTheme ?? null, matrix: d.matrix, ingredients: d.ingredients,
        saved: d.savedMeals, plan: d.currentMealPlan, essentials: d.weeklyEssentials,
        checks: d.shoppingChecks, recent: d.recent,
      }),
    };
  }
  if (raw && raw.schema === 'mealprep.ingredients.v1' && Array.isArray(raw.ingredients)) {
    return { meta: { legacy: true }, state: migrate({ ...current, ingredients: raw.ingredients }) };
  }
  if (raw && typeof raw === 'object' &&
      (Array.isArray(raw.ingredients) || Array.isArray(raw.saved) || Array.isArray(raw.savedMeals))) {
    return {
      meta: { legacy: true },
      state: migrate({ ...current, ...raw, saved: raw.saved || raw.savedMeals || current.saved }),
    };
  }
  throw new Error('invalid');
}

export const backupCounts = (s) => ({
  ingredients: s.ingredients.length, recipes: s.saved.length, meals: s.plan.length, essentials: s.essentials.length,
});
