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
/* S5: why an ingredient was thrown away, and the variety limit range (repeats per week). */
export const WASTE_REASONS = ['expired', 'spoiled', 'left-over', 'other'];
export const VARIETY_DEFAULT = 2, VARIETY_MIN = 1, VARIETY_MAX = 7;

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
    ingredients: [], saved: [], plan: [], checks: {}, recent: [], essentials: [], extras: [], storeOrders: {},
    theme: 'sunset', customTheme: null, lang: lang === 'es' ? 'es' : 'en',
    matrix: defaultMatrix(),
    waste: [], templates: [], lastWeek: [], settings: { varietyMax: VARIETY_DEFAULT, cheapest: false },
  };
}

/** The schedule matrix: every day and slot is a boolean; a missing value falls back to the default (Snack off). */
export function cleanMatrix(mx) {
  const src = mx && typeof mx === 'object' ? mx : {};
  const out = {};
  for (const d of DAYS) {
    out[d] = {};
    for (const sl of SLOTS) {
      out[d][sl] = src[d] && typeof src[d][sl] === 'boolean' ? src[d][sl] : sl !== 'Snack';
    }
  }
  return out;
}

/** Repeats allowed per week before a warning: a whole number from 1 to 7, default 2. */
export function cleanVariety(v) {
  if (v == null || v === '') return VARIETY_DEFAULT;
  const n = Math.round(+v);
  return Number.isFinite(n) ? Math.min(VARIETY_MAX, Math.max(VARIETY_MIN, n)) : VARIETY_DEFAULT;
}

function newEssentialIngredient(name) {
  return { id: uid(), item: name, type: ESSENTIAL_TYPE, parent: '', q: 1, unit: 'unit', stock: 0, pkgs: [], notes: '' };
}

/** Calendar-valid YYYY-MM-DD, or '' (best-by dates). */
export function cleanDate(v) {
  const s = str(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? '' : s;
}

/** 'expired', 'soon' (3 days or less), 'ok', or '' without a date. todayIso is YYYY-MM-DD. */
export function bestByStatus(bestBy, todayIso) {
  const d = cleanDate(bestBy), today = cleanDate(todayIso);
  if (!d || !today) return '';
  const days = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
  return days < 0 ? 'expired' : days <= 3 ? 'soon' : 'ok';
}

/** "Keep at least" amount in the ingredient's unit: a positive number, or 0 for none. */
export function cleanMin(v) {
  const n = num(v);
  return n > 0 ? r6(n) : 0;
}

/** A count-unit conversion: 1 <ingredient unit> = per <unit>. Returns null when unusable. */
export function cleanConv(c) {
  if (!c || typeof c !== 'object') return null;
  const per = num(c.per), unit = str(c.unit);
  return per > 0 && unit ? { per, unit } : null;
}

/** Keeps every package field of the current model and drops anything malformed. */
export function cleanPkg(p) {
  const o = { label: str(p.label), qty: nonneg(p.qty) };
  const unit = str(p.unit);
  if (unit) o.unit = unit;
  if (p.preferred === true) o.preferred = true;
  const barcode = str(p.barcode);
  if (barcode) o.barcode = barcode;
  const store = str(p.store);
  if (store) o.store = store;
  if (p.price !== '' && p.price != null && Number.isFinite(+p.price) && +p.price >= 0) o.price = +p.price;
  return o;
}

/** At most one package per ingredient is preferred: the first one wins. */
function onePreferred(pkgs) {
  let seen = false;
  for (const p of pkgs) {
    if (!p.preferred) continue;
    if (seen) delete p.preferred;
    seen = true;
  }
  return pkgs;
}

function normPkgs(i) {
  if (Array.isArray(i.pkgs)) {
    return onePreferred(i.pkgs
      .filter((p) => p && typeof p === 'object')
      .map(cleanPkg)
      .filter((p) => p.label || p.qty));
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
  // Device-only: the date of the last backup made on this device. Never part of a backup file.
  const lastBackup = str(x.lastBackup);
  if (lastBackup && Number.isFinite(Date.parse(lastBackup))) s.lastBackup = lastBackup;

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
    const out = {
      id, item, type,
      parent: type === 'Dressing Ingredient' ? str(i.parent) : '',
      q: nonneg(i.q), unit: str(i.unit) || 'unit', stock: nonneg(i.stock),
      pkgs: normPkgs(i), notes: str(i.notes),
    };
    const conv = cleanConv(i.conv), bestBy = cleanDate(i.bestBy), min = cleanMin(i.min);
    if (conv) out.conv = conv;
    if (bestBy) out.bestBy = bestBy;
    if (min) out.min = min;
    s.ingredients.push(out);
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
    .map(normMeal).filter(Boolean).map(withCookHistory);
  const savedIds = new Set(s.saved.map((m) => m.id));

  // S5 additions: all optional, all clean. Nothing here is required by older data.
  s.waste = (Array.isArray(x.waste) ? x.waste : []).filter((w) => w && typeof w === 'object')
    .map((w) => ({
      id: str(w.id) || uid(), ingredientId: str(w.ingredientId), qty: nonneg(w.qty), unit: str(w.unit),
      reason: WASTE_REASONS.includes(w.reason) ? w.reason : 'other', date: cleanDate(w.date),
    }))
    .filter((w) => w.ingredientId && w.qty > 0);
  s.templates = (Array.isArray(x.templates) ? x.templates : []).filter((tp) => tp && typeof tp === 'object')
    .map((tp) => ({
      id: str(tp.id) || uid(), name: str(tp.name), matrix: cleanMatrix(tp.matrix),
      plan: (Array.isArray(tp.plan) ? tp.plan : []).map(normMeal).filter(Boolean).map(snapshotMeal),
    }))
    .filter((tp) => tp.name);
  s.lastWeek = (Array.isArray(x.lastWeek) ? x.lastWeek : []).map(normMeal).filter(Boolean).map(snapshotMeal);
  s.settings = {
    varietyMax: cleanVariety(x.settings && x.settings.varietyMax),
    cheapest: !!(x.settings && x.settings.cheapest === true),   // S2 2D: pick packs by price when every pack has one
  };
  s.recent = strList(x.recent).filter((id) => savedIds.has(id));

  // Shopping checks are keyed by ingredient id. Older data used names.
  if (x.checks && typeof x.checks === 'object') {
    for (const [k, v] of Object.entries(x.checks)) {
      if (!v) continue;
      const ing = s.ingredients.find((i) => i.id === k) || s.ingredients.find((i) => i.item === k);
      if (ing) s.checks[ing.id] = true;
    }
  }

  s.extras = (Array.isArray(x.extras) ? x.extras : [])
    .filter((e) => e && typeof e === 'object')
    .map((e) => ({ id: str(e.id) || uid(), name: str(e.name), qty: nonneg(e.qty), unit: str(e.unit), checked: e.checked === true }))
    .filter((e) => e.name);
  if (x.storeOrders && typeof x.storeOrders === 'object' && !Array.isArray(x.storeOrders)) {
    for (const [k, v] of Object.entries(x.storeOrders)) {
      const store = str(k), cats = [...new Set(strList(v))];
      if (store && cats.length) s.storeOrders[store] = cats;
    }
  }

  s.matrix = cleanMatrix(x.matrix);
  return s;
}

/** A saved recipe's cooking history: a clean last-cooked date and a positive count, or neither. */
function withCookHistory(r) {
  const out = { ...r };
  const last = cleanDate(r.lastCooked), count = Math.max(0, Math.round(num(r.cookCount)));
  if (last) out.lastCooked = last; else delete out.lastCooked;
  if (count > 0) out.cookCount = count; else delete out.cookCount;
  return out;
}

/* ---------- lookups ---------- */

export const byId = (S, id) => S.ingredients.find((i) => i.id === id);
export const byName = (S, name) => S.ingredients.find((i) => i.item === name);
export const ofType = (S, type) => S.ingredients.filter((i) => i.type === type);
export const veggies = (S, type) => S.ingredients.filter((i) => i.type === type || i.type === 'Hot and Cold Veggie');

/* ---------- meals ---------- */

export const isBlankMeal = (m) => !m.protein && !m.carb && !m.style && !(m.custom && m.name);

/**
 * Automatic meal name. `w` holds the words for the current language (see autoWords in i18n.js),
 * so logic.js never reads the language itself: { meal, riceBowl, bowl, wraps, short, rice, quinoa, tortilla }.
 */
export function autoName(m, w) {
  const p = (Object.hasOwn(w.short, m.protein) ? w.short[m.protein] : '') || m.protein || w.meal;
  const c = m.carb || '', st = m.style || '';
  if (w.rice.test(c)) return [st, p, w.riceBowl].filter(Boolean).join(' ');
  if (w.quinoa.test(c)) return [st, p, c, w.bowl].filter(Boolean).join(' ');
  if (w.tortilla.test(c)) return [st, p, w.wraps].filter(Boolean).join(' ');
  return [st, p, c].filter(Boolean).join(' ');
}

export const mealTitle = (m, w) => (m.custom && m.name ? m.name : autoName(m, w));
export const mealMeta = (m) =>
  [m.protein, m.carb, m.style, ...m.cold, ...m.hot, ...m.dressings].filter(Boolean).join(' · ');

export function newMeal(base = {}) {
  // usage and cookedBefore (what cooking took, and the recipe's history before it) belong to one cooked meal only.
  // lastCooked and cookCount belong to the saved recipe, never to a meal copied from it.
  const { id, open, cooked, favorite, defaultServings, usage, cookedBefore, lastCooked, cookCount, ...rest } = structuredClone(base);
  return normMeal({ name: '', custom: false, servings: 1, ...rest, id: uid(), open: true, cooked: false });
}

/**
 * A meal as a plain snapshot for lastWeek and templates: no id, no cook state, no link to a recipe.
 * Deleting a saved recipe later cannot break a snapshot.
 */
export function snapshotMeal(m) {
  const { id, open, cooked, usage, cookedBefore, source, favorite, defaultServings, ...rest } = structuredClone(m);
  return rest;
}

export function duplicateMeal(S, id) {
  const i = S.plan.findIndex((m) => m.id === id);
  if (i < 0) return null;
  const copy = newMeal({ ...S.plan[i], source: null });
  S.plan.splice(i + 1, 0, copy);
  return copy;
}

/** Saves a planned meal as a reusable recipe. asNew=true always creates a new recipe. */
export function saveMealAsRecipe(S, mealId, asNew = false, words) {
  const m = S.plan.find((x) => x.id === mealId);
  if (!m) return null;
  const id = asNew || !m.source ? uid() : m.source;
  const { usage, cookedBefore, ...copy } = structuredClone(m);
  const d = normMeal({ ...copy, id, defaultServings: m.servings, source: null, open: false, cooked: false });
  d.name = mealTitle(m, words);
  d.custom = true;
  const j = S.saved.findIndex((x) => x.id === id);
  if (j >= 0) {
    // Re-saving keeps the recipe's favorite and cooking history.
    const old = S.saved[j];
    d.favorite = old.favorite;
    if (old.lastCooked) d.lastCooked = old.lastCooked;
    if (old.cookCount) d.cookCount = old.cookCount;
    S.saved[j] = d;
  } else S.saved.unshift(d);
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

/* ---------- units and conversion ---------- */

/** Mass to grams, volume to millilitres. oz is treated as weight. Keys are lower case. */
export const UNIT_FACTORS = {
  g: ['mass', 1], kg: ['mass', 1000], oz: ['mass', 28.349523125], lb: ['mass', 453.59237],
  ml: ['volume', 1], l: ['volume', 1000], tsp: ['volume', 4.92892159375],
  tbsp: ['volume', 14.78676478125], cup: ['volume', 236.5882365],
};

export function unitFamily(u) {
  return UNIT_FACTORS[lc(str(u))]?.[0] ?? null;
}

/**
 * Converts qty between units. Same unit is unchanged; mass and volume convert by factor.
 * A count unit (breast, dozen, …) converts to mass or volume only through `conv`,
 * which means 1 <count unit> = conv.per conv.unit. Anything else returns null.
 */
export function convert(qty, from, to, conv) {
  const a = lc(str(from)), b = lc(str(to));
  if (!a || !b) return null;
  if (a === b) return qty;
  const fa = UNIT_FACTORS[a], fb = UNIT_FACTORS[b];
  if (fa && fb) return fa[0] === fb[0] ? r6(qty * fa[1] / fb[1]) : null;
  const c = cleanConv(conv);
  if (!c || !UNIT_FACTORS[lc(c.unit)]) return null;
  if (!fa && fb) return convert(qty * c.per, c.unit, b);   // count → measure
  if (fa && !fb) {                                          // measure → count
    const m = convert(qty, a, c.unit);
    return m == null ? null : r6(m / c.per);
  }
  return null;
}

/** Size of a package in the ingredient's own unit, or null when it cannot be converted. */
export function pkgSizeInIngredientUnit(x, p) {
  if (!p.unit || lc(p.unit) === lc(x.unit)) return p.qty;
  return convert(p.qty, p.unit, x.unit, x.conv);
}

const pkgLabel = (p) => p.label || `${fmt(p.qty)}${p.unit ? ` ${p.unit}` : ''}`;

/** Packages with a size that can be used in this ingredient's unit, in stored order. */
function usablePkgs(x) {
  return (x.pkgs || [])
    .filter((p) => p.qty > 0)
    .map((p) => ({ p, size: pkgSizeInIngredientUnit(x, p) }))
    .filter((u) => u.size > 0);
}

/**
 * Finds the package combination that covers `need` (ingredient unit) with the least waste,
 * then the fewest packages, then the most preferred package. Packages that cannot be
 * converted are skipped and listed in `unusable`. Work is bounded so odd sizes cannot freeze the app.
 */
export function choosePacks(x, need, { cheapest = false } = {}) {
  const usable = usablePkgs(x);
  const unusable = (x.pkgs || []).filter((p) => p.qty > 0 && !(pkgSizeInIngredientUnit(x, p) > 0)).map(pkgLabel);
  const configured = usable.length > 0;
  if (!configured || !(need > 0)) return { configured, parts: [], leftover: 0, total: Math.max(0, need), unusable, cost: null };
  const options = usable.map((u) => ({ ...u, size: r6(u.size) }));
  const pref = options.findIndex((o) => o.p.preferred);
  // Price decides only when the user asked for it and every usable package has a price. Otherwise: least waste.
  const priced = !!cheapest && options.every((o) => typeof o.p.price === 'number');
  const EPS = 1e-9;
  let best = null, budget = 200000;
  const counts = new Array(options.length).fill(0);

  // a beats b: lower cost first (when priced), then least waste, then fewest packs, then the preferred package.
  const beats = (a, b) => {
    if (priced && Math.abs(a.cost - b.cost) > EPS) return a.cost < b.cost;
    if (Math.abs(a.left - b.left) > EPS) return a.left < b.left;
    if (a.count !== b.count) return a.count < b.count;
    return a.prefCount > b.prefCount;
  };
  const consider = (total, count) => {
    if (total + EPS < need) return;
    const left = Math.max(0, total - need);
    const prefCount = pref >= 0 ? counts[pref] : 0;
    const cost = priced ? options.reduce((s, o, i) => s + counts[i] * o.p.price, 0) : 0;
    const cand = { left, count, prefCount, cost, counts: [...counts], total };
    if (!best || beats(cand, best)) best = cand;
  };
  (function walk(i, total, count) {
    if (budget <= 0) return;
    if (i === options.length) { budget--; consider(total, count); return; }
    for (let k = 0; ; k++) {
      counts[i] = k;
      walk(i + 1, total + k * options[i].size, count + k);
      if (total + k * options[i].size + EPS >= need || budget <= 0) break;
    }
    counts[i] = 0;
  })(0, 0, 0);

  if (!best) {
    const k = Math.ceil(need / options[0].size - EPS);
    best = { left: k * options[0].size - need, count: k, prefCount: 0, counts: options.map((_, i) => (i === 0 ? k : 0)), total: k * options[0].size };
  }
  const chosen = options.map((o, i) => ({ o, count: best.counts[i] })).filter((c) => c.count > 0);
  // The cost of a shopping row exists only when every chosen package has a price.
  const cost = chosen.every((c) => typeof c.o.p.price === 'number')
    ? r6(chosen.reduce((s, c) => s + c.count * c.o.p.price, 0)) : null;
  return {
    configured: true,
    parts: chosen.map((c) => ({
      label: c.o.p.label, qty: c.o.p.qty, unit: c.o.p.unit || '', size: c.o.size, count: c.count,
      store: c.o.p.store || '', price: typeof c.o.p.price === 'number' ? c.o.p.price : null,
    })),
    leftover: r6(best.left),
    total: r6(best.total),
    unusable,
    cost,
  };
}

/** "2 × Tray (500 g)" for packages with their own unit; "1 × Small + 1 × Big" for legacy ones. */
export const packText = (pack) =>
  pack.parts.map((p) => `${p.count} × ${p.unit ? (p.label ? `${p.label} (${fmt(p.qty)} ${p.unit})` : `${fmt(p.qty)} ${p.unit}`) : (p.label || fmt(p.qty))}`).join(' + ');

/** How many packs of the preferred (or first usable) package the pantry stock is worth. */
export function stockInPacks(x) {
  const usable = usablePkgs(x);
  const pick = usable.find((u) => u.p.preferred) || usable[0];
  if (!pick) return null;
  return { packs: r6((x.stock || 0) / pick.size), label: pkgLabel(pick.p) };
}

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
  // An ingredient with a "keep at least" amount joins the list even when no meal or default needs it.
  for (const x of S.ingredients) if (x.min > 0 && !map.has(x.id)) map.set(x.id, { x, q: 0, sources: new Set() });
  return [...map.values()]
    .map((r) => {
      const min = r.x.min || 0;
      // Buy enough for the meals and defaults, and never end below the keep-at-least amount.
      const needed = r6(Math.max(0, Math.max(r.q, min) - r.x.stock));
      const sources = [...r.sources];
      if (needed > 1e-9 && min > r.q) sources.push('restock');
      return { x: r.x, q: r.q, sources, needed };
    })
    .filter((r) => r.needed > 1e-9)
    .map((r) => {
      const pack = choosePacks(r.x, r.needed, { cheapest: !!S.settings?.cheapest });
      // A row belongs to the store of its first chosen package that names one ('' = no store).
      return { ...r, pack, store: pack.parts.find((p) => p.store)?.store || '' };
    });
}

/** Estimated cost of shopping rows: the sum of the rows that have a cost, and how many rows do not. */
export function shoppingTotal(rows) {
  const priced = rows.filter((r) => r.pack && r.pack.cost != null);
  return {
    total: r6(priced.reduce((s, r) => s + r.pack.cost, 0)),
    priced: priced.length,
    unpriced: rows.length - priced.length,
  };
}

export function sortShoppingRows(rows, mode, checks = {}) {
  const byName_ = (a, b) => a.x.item.localeCompare(b.x.item);
  const copy = [...rows];
  if (mode === 'name') return copy.sort(byName_);
  if (mode === 'status') return copy.sort((a, b) => (!!checks[a.x.id] - !!checks[b.x.id]) || byName_(a, b));
  // Store: rows with a store first (by store name), rows without one last.
  if (mode === 'store') {
    const key = (r) => (r.store ? `0${r.store}` : '1');
    return copy.sort((a, b) => key(a).localeCompare(key(b)) || a.x.type.localeCompare(b.x.type) || byName_(a, b));
  }
  return copy.sort((a, b) => a.x.type.localeCompare(b.x.type) || byName_(a, b));
}

/* ---------- stores (S2 2D) ---------- */

/** Every store named on a package, sorted. Names are exact: rows group by the same spelling. */
export function storeNames(S) {
  const set = new Set();
  for (const x of S.ingredients) for (const p of x.pkgs || []) if (p.store) set.add(p.store);
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** A store's category order: its saved order first, then the other categories in the default order. */
export function categoryOrder(S, store) {
  const saved = [...new Set((S.storeOrders?.[store] || []).filter((c) => TYPES.includes(c)))];
  return [...saved, ...TYPES.filter((c) => !saved.includes(c))];
}

/**
 * Moves one category up (dir -1) or down (dir 1) in a store's order. `present` lists the
 * categories shown, so the move skips the ones that have no rows here. Returns false at the ends.
 */
export function moveCategory(S, store, type, dir, present = []) {
  if (!store) return false;
  const order = categoryOrder(S, store);
  const shown = order.filter((c) => !present.length || present.includes(c));
  const i = shown.indexOf(type), j = i + dir;
  if (i < 0 || j < 0 || j >= shown.length) return false;
  const a = order.indexOf(type), b = order.indexOf(shown[j]);
  [order[a], order[b]] = [order[b], order[a]];
  S.storeOrders[store] = order;
  return true;
}

/** In-store order: categories in the store's order, then by name. Checked rows are moved to the end by the caller. */
export function sortForStore(rows, order) {
  const rank = (type) => { const i = order.indexOf(type); return i < 0 ? order.length : i; };
  return [...rows].sort((a, b) => rank(a.x.type) - rank(b.x.type) || a.x.item.localeCompare(b.x.item));
}

/**
 * Cooking uses up ingredients for every open meal, one meal after another (stock is clamped at 0,
 * so a shared ingredient is only partly available to later meals). Each meal records what it
 * actually took in `usage`, so un-cooking can put exactly that back.
 */
export function applyCook(S, ids = null, today = '') {
  // ids limits cooking to those meals (the per-meal swipe and menu item); null means every open meal.
  const meals = ids ? S.plan.filter((m) => ids.includes(m.id) && isActiveMeal(m)) : activeMeals(S);
  const items = new Set();
  const day = cleanDate(today);
  for (const m of meals) {
    const usage = [];
    for (const { x, q } of requirementsFor(S, [m])) {
      const before = x.stock;
      x.stock = r6(Math.max(0, before - q));
      usage.push({ id: x.id, q: r6(before - x.stock) });
      items.add(x.id);
    }
    m.usage = usage;
    m.cooked = true;
    // S5 cooking history: a meal from a saved recipe counts as one more cook of that recipe on `today`.
    const recipe = m.source ? S.saved.find((r) => r.id === m.source) : null;
    if (recipe && day) {
      m.cookedBefore = { lastCooked: recipe.lastCooked || null, cookCount: recipe.cookCount || 0 };
      recipe.lastCooked = day;
      recipe.cookCount = (recipe.cookCount || 0) + 1;
    }
  }
  return { meals: meals.length, items: items.size };
}

/**
 * Un-cooks one meal and puts back what it took from the pantry. A meal cooked before usage was
 * recorded has nothing to put back (legacy: true).
 */
export function uncookMeal(S, mealId) {
  const m = S.plan.find((x) => x.id === mealId);
  if (!m || !m.cooked) return { changed: false, legacy: false };
  const legacy = !Array.isArray(m.usage);
  for (const u of m.usage || []) {
    const x = byId(S, u.id);
    if (x && u.q > 0) x.stock = r6(x.stock + u.q);
  }
  // Cooking history goes back to what it was before this meal was cooked.
  const recipe = m.source ? S.saved.find((r) => r.id === m.source) : null;
  if (recipe && m.cookedBefore) {
    if (m.cookedBefore.lastCooked) recipe.lastCooked = m.cookedBefore.lastCooked; else delete recipe.lastCooked;
    if (m.cookedBefore.cookCount > 0) recipe.cookCount = m.cookedBefore.cookCount; else delete recipe.cookCount;
  }
  delete m.cookedBefore;
  delete m.usage;
  m.cooked = false;
  return { changed: true, legacy };
}

/** Un-cooks several meals (the Undo after cooking). Returns how many changed. */
export function uncookMeals(S, mealIds) {
  return mealIds.reduce((n, id) => n + (uncookMeal(S, id).changed ? 1 : 0), 0);
}

/**
 * Starts next week: drops cooked meals, clears shopping ticks and off-list items.
 * Uncooked meals and the weekly schedule are kept. Returns the counts for the confirm text.
 */
export function newWeekCounts(S) {
  return {
    removed: S.plan.filter((m) => m.cooked).length,
    cleared: Object.values(S.checks).filter(Boolean).length,
    extras: S.extras.length,
  };
}

export function startNewWeek(S) {
  const counts = newWeekCounts(S);
  // S5: keep this week's meals for "Copy last week". An empty week does not replace the stored one.
  if (S.plan.length) S.lastWeek = S.plan.map(snapshotMeal);
  S.plan = S.plan.filter((m) => !m.cooked);
  S.checks = {};
  S.extras = [];
  return counts;
}

/** True when there is at least one planned meal and every one of them is cooked. */
export const allPlannedCooked = (S) => S.plan.length > 0 && S.plan.every((m) => m.cooked);

/** Pantry stock is below the ingredient's "keep at least" amount (both in the ingredient's unit). */
export const isLow = (x) => (x.min || 0) > 0 && (x.stock || 0) < x.min;

/** Adds checked purchases to the pantry, including the leftover from whole packages. */
export function receivePurchases(S) {
  const rows = shoppingRows(S).filter((r) => S.checks[r.x.id]);
  for (const r of rows) {
    r.x.stock = r6(r.x.stock + r.needed + r.pack.leftover);
    delete S.checks[r.x.id];
  }
  return rows.length;
}

/** Pantry ± step, in the ingredient's unit: the preferred usable package, else the first usable one, else 1. */
export function pantryStep(x) {
  const usable = usablePkgs(x);
  const pick = usable.find((u) => u.p.preferred) || usable[0];
  return pick ? pick.size : 1;
}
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

/**
 * Changes an ingredient's unit without changing what its packages mean.
 * Packages without their own unit are pinned to the old unit first. With convertAmounts,
 * stock and the per-serving amount are converted (factor from the old unit to the new one).
 * Returns { pinned, factor } where factor is null when nothing was converted.
 */
export function changeUnit(x, newUnit, { convertAmounts = false, conv } = {}) {
  const oldUnit = x.unit;
  const to = str(newUnit) || 'unit';
  const pinned = (x.pkgs || []).filter((p) => !p.unit).length;
  if (lc(oldUnit) === lc(to)) return { pinned: 0, factor: null };
  for (const p of x.pkgs || []) if (!p.unit) p.unit = oldUnit;
  let factor = null;
  if (convertAmounts) {
    factor = convert(1, oldUnit, to, conv ?? x.conv);
    if (factor != null) x.stock = r6(x.stock * factor);
    else factor = null;
  }
  x.unit = to;
  return { pinned, factor };
}

/** Creates (id=null) or updates an ingredient. Renames propagate to meals and sub-ingredients. */
export function upsertIngredient(S, draft, id = null, { convertAmounts = false } = {}) {
  const item = str(draft.item);
  if (!item) return { error: 'empty' };
  const clash = S.ingredients.find((i) => i.id !== id && lc(i.item) === lc(item));
  if (clash) return { error: 'duplicate', name: clash.item };
  const x = id ? byId(S, id) : null;
  if (id && !x) return { error: 'missing' };
  const type = TYPES.includes(draft.type) ? draft.type : 'Protein';
  const unit = str(draft.unit) || 'unit';
  const conv = cleanConv(draft.conv);
  const bestBy = cleanDate(draft.bestBy);
  let min = cleanMin(draft.min);
  const pkgs = (draft.pkgs || []).map(cleanPkg).filter((p) => p.label || p.qty);
  const old = x ? x.item : null;
  let q = nonneg(draft.q), factor = null;
  if (x && lc(x.unit) !== lc(unit)) {
    // Packages from before the unit model keep the old unit; amounts convert only on request.
    const oldUnit = x.unit;
    for (const p of pkgs) if (!p.unit) p.unit = oldUnit;
    const res = changeUnit(x, unit, { convertAmounts, conv });
    factor = res.factor;
    if (factor != null) { q = r6(q * factor); min = r6(min * factor); }
  }
  onePreferred(pkgs);
  const fields = {
    item, type,
    parent: type === 'Dressing Ingredient' ? str(draft.parent) : '',
    q, unit, pkgs, notes: str(draft.notes),
  };
  if (!x) {
    const n = { id: uid(), stock: 0, ...fields };
    if (conv) n.conv = conv;
    if (bestBy) n.bestBy = bestBy;
    if (min) n.min = min;
    S.ingredients.push(n);
    return { ok: true, id: n.id };
  }
  Object.assign(x, fields);
  if (conv) x.conv = conv; else delete x.conv;
  if (bestBy) x.bestBy = bestBy; else delete x.bestBy;
  if (min) x.min = min; else delete x.min;
  if (old !== item) renameReferences(S, old, item);
  for (const e of S.essentials) if (e.ingredientId === x.id) e.name = x.item;
  return { ok: true, id, factor };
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

/* ---------- quick add, voice, barcodes, sample pantry ---------- */

const NUMBER_WORDS = {
  en: { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5, dozen: 12 },
  es: { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, media: 0.5, medio: 0.5, docena: 12 },
};
/* Spoken unit words → the app's unit names. Only these are read as units; anything else stays in the name. */
const UNIT_WORDS = {
  en: { pound: 'lb', pounds: 'lb', lb: 'lb', lbs: 'lb', ounce: 'oz', ounces: 'oz', oz: 'oz', gram: 'g', grams: 'g', g: 'g',
    kilo: 'kg', kilos: 'kg', kg: 'kg', liter: 'L', liters: 'L', litre: 'L', litres: 'L', l: 'L',
    milliliter: 'ml', milliliters: 'ml', ml: 'ml', cup: 'cup', cups: 'cup', tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp',
    teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp' },
  es: { libra: 'lb', libras: 'lb', lb: 'lb', onza: 'oz', onzas: 'oz', oz: 'oz', gramo: 'g', gramos: 'g', g: 'g',
    kilo: 'kg', kilos: 'kg', kg: 'kg', litro: 'L', litros: 'L', l: 'L', mililitro: 'ml', mililitros: 'ml', ml: 'ml',
    taza: 'cup', tazas: 'cup', cucharada: 'tbsp', cucharadas: 'tbsp', cucharadita: 'tsp', cucharaditas: 'tsp' },
};
const FILLER = new Set(['of', 'de', 'del']);
const DOZEN = new Set(['dozen', 'docena']);

/**
 * Reads a spoken line such as "two pounds of chicken thighs" or "tres huevos".
 * Pure: the result fills the form, and nothing is saved from it.
 */
export function parseQuickAdd(text, lang = 'en') {
  const L = lang === 'es' ? 'es' : 'en';
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  let qty = 1, unit = 'unit';
  let i = 0;
  const first = words[0] ? lc(words[0]) : '';
  if (first && (/^\d+([.,]\d+)?$/.test(first) || NUMBER_WORDS[L][first] != null)) {
    qty = /\d/.test(first) ? Number(first.replace(',', '.')) : NUMBER_WORDS[L][first];
    i = 1;
    if (words[i] && DOZEN.has(lc(words[i]))) { qty *= 12; unit = 'unit'; i++; }   // "a dozen", "un docena"
    else if (words[i] && UNIT_WORDS[L][lc(words[i])]) { unit = UNIT_WORDS[L][lc(words[i])]; i++; }
  }
  while (i < words.length && FILLER.has(lc(words[i]))) i++;
  const name = words.slice(i).join(' ');
  return { name, qty: qty > 0 ? qty : 1, unit };
}

/** The ingredient and package that carry this barcode, or null. Duplicate codes resolve to the first match. */
export function findByBarcode(S, code) {
  const c = str(code);
  if (!c) return null;
  for (const ingredient of S.ingredients) {
    const pkg = (ingredient.pkgs || []).find((p) => p.barcode === c);
    if (pkg) return { ingredient, pkg };
  }
  return null;
}

/** Adds sample ingredients whose names are not in the pantry yet (case-insensitive). Returns how many were added. */
export function loadStarter(S, items) {
  let added = 0;
  for (const it of Array.isArray(items) ? items : []) {
    if (S.ingredients.some((i) => lc(i.item) === lc(it.item))) continue;
    if (upsertIngredient(S, it).ok) added++;
  }
  return added;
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

/* ---------- S5: pantry and planning rules ---------- */

/*
 * How the week is modelled: a planned meal has no day or slot of its own. The schedule matrix only
 * says how many portions are active, so "room" in the week is the active portions not yet taken by
 * an open meal. Variety counts the whole plan; nothing points at a particular day.
 */

/** Whole days from one YYYY-MM-DD to another (to minus from). NaN when either is not a date. */
export function dayDiff(from, to) {
  const a = cleanDate(from), b = cleanDate(to);
  if (!a || !b) return NaN;
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
}

/** Portions in the schedule that no open meal has taken yet. Never negative. */
export const roomInWeek = (S) => Math.max(0, activePortions(S) - openMeals(S).length);

/**
 * Ingredients whose best-by date is `days` or fewer days after `today`, expired ones included.
 * Sorted by date, then name. Returns { x, days } where days < 0 means expired. Undated ones are left out.
 */
export function useSoon(S, today, days = 3) {
  if (!cleanDate(today)) return [];
  return S.ingredients
    .map((x) => ({ x, days: dayDiff(today, x.bestBy) }))
    .filter((u) => Number.isFinite(u.days) && u.days <= days)
    .sort((a, b) => a.days - b.days || a.x.item.localeCompare(b.x.item));
}

/**
 * Saved recipes that use soon-to-expire ingredients, most matches first. Sub-ingredients count, because
 * requirementsFor is the same rule shopping uses. Ties go to the higher stock on hand, then the name.
 * Returns { recipe, matched: [ingredient], stock } and leaves out recipes with no match.
 */
export function suggestFromPantry(S, today, days = 3) {
  const soon = new Set(useSoon(S, today, days).map((u) => u.x.id));
  if (!soon.size) return [];
  const rows = [];
  for (const r of S.saved) {
    // A recipe with no default servings still counts its ingredients once.
    const reqs = requirementsFor(S, [{ ...r, servings: r.defaultServings || r.servings || 1 }]);
    const matched = reqs.map((q) => q.x).filter((x) => soon.has(x.id));
    if (!matched.length) continue;
    rows.push({ recipe: r, matched, stock: matched.reduce((n, x) => n + (x.stock || 0), 0) });
  }
  return rows.sort((a, b) => b.matched.length - a.matched.length || b.stock - a.stock ||
    a.recipe.name.localeCompare(b.recipe.name));
}

/**
 * Takes `qty` out of an ingredient's stock as waste. The amount taken is clamped to the stock on hand,
 * so stock never goes below 0. Returns the waste entry, or null for an unknown ingredient or nothing to take.
 * The entry records the amount actually taken, in the ingredient's unit.
 */
export function recordWaste(S, ingredientId, qty, reason, today) {
  const x = byId(S, ingredientId);
  if (!x) return null;
  const taken = r6(Math.min(Math.max(0, num(qty)), x.stock || 0));
  if (!(taken > 0)) return null;
  x.stock = r6(x.stock - taken);
  const entry = {
    id: uid(), ingredientId, qty: taken, unit: x.unit,
    reason: WASTE_REASONS.includes(reason) ? reason : 'other', date: cleanDate(today) || '',
  };
  if (!Array.isArray(S.waste)) S.waste = [];
  S.waste.push(entry);
  return entry;
}

/**
 * Waste recorded in the calendar month that starts at `monthStart` (any date in that month works).
 * Returns the total entry count and one row per ingredient, most wasted first (by amount, then count).
 */
export function wasteSummary(waste, monthStart) {
  const first = cleanDate(monthStart);
  if (!first) return { count: 0, rows: [] };
  const day1 = `${first.slice(0, 8)}01`;
  const next = new Date(`${day1}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const end = next.toISOString().slice(0, 10);
  const perIngredient = new Map();
  let count = 0;
  for (const w of Array.isArray(waste) ? waste : []) {
    const date = cleanDate(w && w.date);
    if (!date || date < day1 || date >= end) continue;
    count++;
    const row = perIngredient.get(w.ingredientId) || { ingredientId: w.ingredientId, unit: w.unit || '', qty: 0, count: 0 };
    row.qty = r6(row.qty + num(w.qty));
    row.count++;
    perIngredient.set(w.ingredientId, row);
  }
  return { count, rows: [...perIngredient.values()].sort((a, b) => b.qty - a.qty || b.count - a.count) };
}

/**
 * Pantry order. 'category' is type then name. 'bestBy' puts the soonest date first, then name;
 * items without a best-by date come last, by name. Returns a new array.
 */
export function pantrySort(rows, mode = 'category') {
  const byItem = (a, b) => a.item.localeCompare(b.item);
  if (mode === 'bestBy') {
    return [...rows].sort((a, b) => {
      const da = cleanDate(a.bestBy), db = cleanDate(b.bestBy);
      if (da && db) return da.localeCompare(db) || byItem(a, b);
      if (da || db) return da ? -1 : 1;
      return byItem(a, b);
    });
  }
  return [...rows].sort((a, b) => a.type.localeCompare(b.type) || byItem(a, b));
}

/**
 * Variety: protein and style names that appear more than `varietyMax` times in the plan. Each row
 * lists the meal ids that use it. Empty names are not counted. Most repeated first.
 */
export function varietyWarnings(S, varietyMax = VARIETY_DEFAULT) {
  const max = cleanVariety(varietyMax);
  const out = [];
  for (const kind of ['protein', 'style']) {
    const groups = new Map();
    for (const m of S.plan) {
      const name = m[kind];
      if (!name) continue;
      const g = groups.get(name) || { kind, name, meals: [] };
      g.meals.push(m.id);
      groups.set(name, g);
    }
    for (const g of groups.values()) {
      if (g.meals.length > max) out.push({ ...g, count: g.meals.length });
    }
  }
  return out.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Plan counts per protein and style, for the variety checks below. */
function varietyCounts(plan) {
  const counts = { protein: new Map(), style: new Map() };
  for (const m of plan) {
    for (const kind of ['protein', 'style']) if (m[kind]) counts[kind].set(m[kind], (counts[kind].get(m[kind]) || 0) + 1);
  }
  return counts;
}

/**
 * Surprise me: fills the room in the week from saved recipes, favorites first, then recent ones, then the
 * rest. Each tier is shuffled with `rng` (a function returning 0 to 1; inject a seeded one in tests).
 * A recipe is skipped when adding it would push its protein or style past `varietyMax`.
 * Adds to S.plan and returns the meals added, so the UI can offer Undo for exactly those.
 */
export function surprisePlan(S, rng = Math.random, varietyMax = VARIETY_DEFAULT) {
  const room = roomInWeek(S);
  if (room <= 0 || !S.saved.length) return [];
  const max = cleanVariety(varietyMax);
  const shuffle = (list) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const recent = S.recent.map((id) => S.saved.find((r) => r.id === id)).filter(Boolean);
  const favorites = shuffle(S.saved.filter((r) => r.favorite));
  const recentOnly = recent.filter((r) => !r.favorite);
  const rest = shuffle(S.saved.filter((r) => !r.favorite && !recent.includes(r)));
  const counts = varietyCounts(S.plan);
  const fits = (r) => ['protein', 'style'].every((k) => !r[k] || (counts[k].get(r[k]) || 0) < max);
  const added = [];
  for (const r of [...favorites, ...recentOnly, ...rest]) {
    if (added.length >= room) break;
    if (!fits(r)) continue;
    const m = newMeal({ ...r, servings: r.defaultServings || r.servings, source: r.id });
    S.plan.push(m);
    added.push(m);
    for (const k of ['protein', 'style']) if (r[k]) counts[k].set(r[k], (counts[k].get(r[k]) || 0) + 1);
  }
  return added;
}

/** Copy last week: the stored week's meal snapshots fill the room in order. Returns the meals added. */
export function copyLastWeek(S) {
  const room = roomInWeek(S);
  if (room <= 0 || !S.lastWeek.length) return [];
  const added = S.lastWeek.slice(0, room).map((snap) => newMeal(snap));
  S.plan.push(...added);
  return added;
}

/** Saves this week as a template: its schedule matrix and its meal snapshots. Returns the template, or null without a name. */
export function saveTemplate(S, name, id = uid()) {
  const n = str(name);
  if (!n) return null;
  const tpl = { id, name: n, matrix: cleanMatrix(S.matrix), plan: S.plan.map(snapshotMeal) };
  if (!Array.isArray(S.templates)) S.templates = [];
  S.templates.push(tpl);
  return tpl;
}

export function renameTemplate(S, id, name) {
  const tpl = S.templates.find((x) => x.id === id), n = str(name);
  if (!tpl || !n) return false;
  tpl.name = n;
  return true;
}

export function deleteTemplate(S, id) {
  const before = S.templates.length;
  S.templates = S.templates.filter((x) => x.id !== id);
  return S.templates.length < before;
}

/**
 * Applies a template: its schedule replaces the current one, then its meals fill the room in the week.
 * Planned meals are never overwritten or removed. Returns the meals added.
 */
export function applyTemplate(S, id) {
  const tpl = S.templates.find((x) => x.id === id);
  if (!tpl) return [];
  S.matrix = cleanMatrix(tpl.matrix);
  const room = roomInWeek(S);
  const added = tpl.plan.slice(0, room).map((snap) => newMeal(snap));
  S.plan.push(...added);
  return added;
}

/**
 * Cooking history line for a saved recipe, e.g. "Last cooked 3 weeks ago · cooked 5 times".
 * `tr` is the translator (t from i18n.js) so this stays free of language state. Plural keys use .one and .other.
 */
export function cookHistoryLine(recipe, today, tr) {
  const last = cleanDate(recipe && recipe.lastCooked);
  const count = Math.max(0, Math.round(num(recipe && recipe.cookCount)));
  if (!last || !count) return tr('cook.never');
  const plural = (key, n) => tr(`${key}.${n === 1 ? 'one' : 'other'}`, { n });
  const ago = dayDiff(last, today);
  let when;
  if (!Number.isFinite(ago) || ago <= 0) when = tr('cook.lastToday');
  else if (ago < 7) when = plural('cook.daysAgo', ago);
  else when = plural('cook.weeksAgo', Math.floor(ago / 7));
  return `${when} · ${plural('cook.times', count)}`;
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
      extras: S.extras, storeOrders: S.storeOrders,
      waste: S.waste, templates: S.templates, lastWeek: S.lastWeek, settings: S.settings,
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
        checks: d.shoppingChecks, recent: d.recent, extras: d.extras, storeOrders: d.storeOrders,
        waste: d.waste, templates: d.templates, lastWeek: d.lastWeek, settings: d.settings,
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

/* ---------- backup age ---------- */

const localDay = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Whole calendar days (on this device) since the last backup: 0 means today.
 * Returns null when there was no backup or the stored date is not a date.
 */
export function backupAge(lastBackupISO, now = new Date()) {
  const last = str(lastBackupISO);
  const when = Date.parse(last);
  const today = now instanceof Date ? now : new Date(now);
  if (!last || !Number.isFinite(when) || Number.isNaN(today.getTime())) return null;
  const days = Math.round((localDay(today) - localDay(new Date(when))) / 864e5);
  return Math.max(0, days);
}

/* ---------- restore: summary and merge ---------- */

/* Field order does not count as a change: a stored record and its backup copy can list fields differently. */
const canonical = (v) => JSON.stringify(v, (k, x) =>
  (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
const sameJson = (a, b) => canonical(a) === canonical(b);

/**
 * What a restore would add, change or remove, per section. Sections are matched by id
 * (ingredients by id, weekly defaults by ingredient, planned meals and recipes by id).
 * Pantry stock counts ingredients whose stock differs.
 */
export function summarizeRestore(current, incoming) {
  const out = {};
  const diff = (key, a, b, keyOf) => {
    const before = new Map(a.map((x) => [keyOf(x), x]));
    const after = new Map(b.map((x) => [keyOf(x), x]));
    let added = 0, changed = 0, removed = 0;
    for (const [k, x] of after) {
      if (!before.has(k)) added++;
      else if (!sameJson(before.get(k), x)) changed++;
    }
    for (const k of before.keys()) if (!after.has(k)) removed++;
    out[key] = { added, changed, removed };
  };
  diff('saved', current.saved, incoming.saved, (m) => m.id);
  diff('plan', current.plan, incoming.plan, (m) => m.id);
  diff('ingredients', current.ingredients, incoming.ingredients, (i) => i.id);
  diff('essentials', current.essentials, incoming.essentials, (e) => e.ingredientId);
  const stock = new Map(current.ingredients.map((i) => [i.id, i.stock]));
  out.pantry = { changed: incoming.ingredients.filter((i) => stock.has(i.id) && stock.get(i.id) !== i.stock).length };
  return out;
}

/**
 * Merge restore. Ingredients match by id, else by name (case-insensitive): a match is updated from
 * the backup (including pantry stock), and an unmatched one is added. A name that would clash
 * gets a " (2)" suffix. Saved recipes match by id. Weekly defaults are added when missing.
 * This week's plan, meal matrix and shopping ticks are kept. Extras and store orders are taken
 * from the backup only when the current data has none. Returns a new state; `current` is untouched.
 */
export function mergeBackup(current, incoming) {
  const S = structuredClone(current);
  const taken = (name, except) => S.ingredients.some((i) => i !== except && lc(i.item) === lc(name));
  const uniqueName = (name, except) => {
    let n = name, k = 2;
    while (taken(n, except)) n = `${name} (${k++})`;
    return n;
  };
  const resultId = new Map();   // backup ingredient id -> id in the merged state

  for (const inc of incoming.ingredients) {
    const hit = S.ingredients.find((i) => i.id === inc.id) || S.ingredients.find((i) => lc(i.item) === lc(inc.item));
    if (hit) {
      const oldName = hit.item;
      const item = uniqueName(inc.item, hit);
      S.ingredients[S.ingredients.indexOf(hit)] = { ...structuredClone(inc), id: hit.id, item };
      if (oldName !== item) renameReferences(S, oldName, item);
      resultId.set(inc.id, hit.id);
    } else {
      const item = uniqueName(inc.item);
      S.ingredients.push({ ...structuredClone(inc), item });
      resultId.set(inc.id, inc.id);
    }
  }

  for (const e of incoming.essentials) {
    const ingredientId = resultId.get(e.ingredientId);
    if (!ingredientId || S.essentials.some((x) => x.ingredientId === ingredientId)) continue;
    const x = byId(S, ingredientId);
    const id = S.essentials.some((y) => y.id === e.id) ? uid() : e.id;
    S.essentials.push({ ...e, id, ingredientId, name: x ? x.item : e.name });
  }

  for (const r of incoming.saved) {
    const j = S.saved.findIndex((x) => x.id === r.id);
    const copy = structuredClone(r);
    if (j >= 0) S.saved[j] = copy; else S.saved.push(copy);
  }

  if (!S.extras.length && incoming.extras.length) S.extras = structuredClone(incoming.extras);
  if (!Object.keys(S.storeOrders).length && Object.keys(incoming.storeOrders).length) {
    S.storeOrders = structuredClone(incoming.storeOrders);
  }

  // S5: waste entries and templates are added by id (a clash keeps the current copy). Waste follows
  // the ingredient it was recorded against, even when a name match changed its id. Settings and the
  // current week's snapshot stay as they are; the backup's last week fills in only when there is none.
  S.waste = S.waste || []; S.templates = S.templates || []; S.lastWeek = S.lastWeek || [];
  const wasteIds = new Set(S.waste.map((w) => w.id));
  for (const w of incoming.waste || []) {
    if (wasteIds.has(w.id)) continue;
    wasteIds.add(w.id);
    S.waste.push({ ...structuredClone(w), ingredientId: resultId.get(w.ingredientId) || w.ingredientId });
  }
  const tplIds = new Set(S.templates.map((tp) => tp.id));
  for (const tp of incoming.templates || []) {
    if (tplIds.has(tp.id)) continue;
    tplIds.add(tp.id);
    S.templates.push(structuredClone(tp));
  }
  if (!S.lastWeek.length && (incoming.lastWeek || []).length) S.lastWeek = structuredClone(incoming.lastWeek);
  return S;
}

/* ---------- CSV export ---------- */

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csvLine = (cells) => cells.map(csvCell).join(',');

/**
 * Shopping list as CSV text (CRLF lines). `opts.headers` are the column names and
 * `opts.label` turns a stored key (type, source) into its display text. The caller adds the BOM.
 */
export function shoppingCsv(rows, { headers = ['Category', 'Item', 'Amount', 'Unit', 'Packages', 'Sources'], label = (k) => k } = {}) {
  const lines = [csvLine(headers), ...rows.map((r) => csvLine([
    label(r.x.type), r.x.item, fmt(r.needed), r.x.unit,
    r.pack.configured ? packText(r.pack) : '', r.sources.map(label).join(' + '),
  ]))];
  return lines.join('\r\n') + '\r\n';
}

/** Pantry as CSV text (CRLF lines), sorted like the Pantry screen. Options as in shoppingCsv. */
export function pantryCsv(S, { headers = ['Category', 'Ingredient', 'Stock', 'Unit', 'Packages', 'Best by', 'Keep at least'], label = (k) => k } = {}) {
  const rows = [...S.ingredients].sort((a, b) => a.type.localeCompare(b.type) || a.item.localeCompare(b.item));
  const lines = [csvLine(headers), ...rows.map((x) => csvLine([
    label(x.type), x.item, fmt(x.stock), x.unit,
    x.pkgs.map((p) => [p.label, p.qty ? `${fmt(p.qty)}${p.unit ? ` ${p.unit}` : ''}` : ''].filter(Boolean).join(' ')).join('; '),
    x.bestBy || '', x.min ? fmt(x.min) : '',
  ]))];
  return lines.join('\r\n') + '\r\n';
}

/* ---------- S4: gestures, search, undo, save status ---------- */

/**
 * Direction of a swipe: 'right' or 'left' when the move is at least `threshold` px and mostly
 * sideways. A move that is mostly vertical is scrolling, so it returns null.
 */
export function swipeAction(dx, dy, threshold = 60) {
  const x = Number(dx), y = Number(dy);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const limit = Math.max(0, Number.isFinite(Number(threshold)) ? Number(threshold) : 60);
  if (Math.abs(y) >= Math.abs(x)) return null;
  if (x > 0 && x >= limit) return 'right';
  if (x < 0 && x <= -limit) return 'left';
  return null;
}

/** Lower-case text with accents and combining marks removed, so "jamon" matches "Jamón". */
export const foldText = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

const listOf = (v) => (Array.isArray(v) ? v : []);

/**
 * One search over meals, saved recipes, ingredients and pantry stock. Every word of the query must
 * appear (accent-insensitive). Within a group, names that start with the query come first, then
 * words that start with the first term, then the rest. `words` are the automatic-name words
 * (autoWords() in i18n.js), so a meal found by its generated name shows that name.
 */
export function searchAll(S, query, lang = 'en', words = null) {
  const empty = { meals: [], saved: [], ingredients: [], pantry: [] };
  const q = foldText(query).replace(/\s+/g, ' ');
  if (!q) return empty;
  const terms = q.split(' ');
  const collator = new Intl.Collator(lang === 'es' ? 'es' : 'en', { sensitivity: 'base' });
  const rank = (items, textOf, labelOf) => items
    .map((x) => {
      const hay = foldText(textOf(x));
      if (!terms.every((term) => hay.includes(term))) return null;
      const label = labelOf(x), l = foldText(label);
      const score = l.startsWith(q) ? 0 : l.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(terms[0])) ? 1 : 2;
      return { id: x.id, label, score };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score || collator.compare(a.label, b.label));

  const mealLabel = (m) => (m.custom && m.name ? m.name : words ? autoName(m, words) : [m.protein, m.carb, m.style].filter(Boolean).join(' · '));
  const mealText = (m) => [mealLabel(m), m.protein, m.carb, m.style, ...listOf(m.dressings), ...listOf(m.cold), ...listOf(m.hot)].filter(Boolean).join(' ');
  const recipeLabel = (m) => m.name || mealLabel(m);
  const ingText = (x) => [x.item, x.parent].filter(Boolean).join(' ');
  return {
    meals: rank(listOf(S.plan), mealText, mealLabel),
    saved: rank(listOf(S.saved), (m) => `${recipeLabel(m)} ${mealText(m)}`, recipeLabel),
    ingredients: rank(listOf(S.ingredients), ingText, (x) => x.item),
    pantry: rank(listOf(S.ingredients).filter((x) => (x.stock || 0) > 0), ingText, (x) => x.item),
  };
}

/** Recent searches, newest first: the query goes to the front, a repeat moves up, and the list keeps `max` entries. */
export function pushRecent(list, query, max = 5) {
  const clean = listOf(list).filter((x) => typeof x === 'string' && x.trim());
  const q = String(query ?? '').trim();
  const rest = clean.filter((x) => foldText(x) !== foldText(q));
  return (q ? [q, ...rest] : rest).slice(0, max);
}

/** The data an Undo brings back. Settings, the schedule matrix and the backup date are never part of it. */
const SNAPSHOT_KEYS = ['saved', 'plan', 'ingredients', 'essentials', 'checks', 'extras', 'waste'];

/** A deep copy of the undoable data, taken before a change. */
export function snapshotState(S) {
  return Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, structuredClone(S[k])]));
}

/** Puts the snapshot back. Only the snapshot's keys change; everything else in S is left as it is. */
export function restoreSnapshot(S, snap) {
  for (const k of SNAPSHOT_KEYS) if (k in snap) S[k] = structuredClone(snap[k]);
  return S;
}

/**
 * Status line for the Planner and the menu. Returns the message key and the backup date (ISO).
 * `saveOk` false means the last save failed: the data is not on this device.
 */
export function saveStatus(lastBackupISO, saveOk = true) {
  if (!saveOk) return { key: 'status.notSaved', at: '' };
  if (!lastBackupISO || Number.isNaN(Date.parse(lastBackupISO))) return { key: 'status.noBackup', at: '' };
  return { key: 'status.backup', at: lastBackupISO };
}
