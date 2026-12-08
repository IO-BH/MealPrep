/*
 * Pure helpers for the offline laptop editor (S6). No DOM, no storage, no network.
 *
 * Business rules come from js/logic.js. The build (tools/build-editor.mjs) inlines logic.js,
 * i18n.js and this file into one page, and strips the import lines below, so every name used
 * here must also exist in logic.js.
 *
 * The editor keeps the backup as the raw envelope it opened and edits that object in place.
 * Fields the editor does not know therefore survive a round trip. Only the lists the rules
 * need (ingredients, recipes, the week plan, essentials, extras) are read through a view.
 */
import {
  BACKUP_FORMAT, BACKUP_SCHEMA, buildBackup, parseBackup, defaultState, backupCounts, summarizeRestore,
  upsertIngredient, deleteIngredient, addEssential, removeEssential, ingredientRefCount, cleanDate,
  uid, lc,
} from '../../js/logic.js';

/* ---------- editor text (English and Spanish) ---------- */

const EN = {
  title: 'MealPrep laptop editor', open: 'Open backup…', export: 'Export…', help: 'Help', langToggle: 'Español',
  dropHint: 'Drop a MealPrep backup file here, or use Open backup. The file stays on this computer.',
  tabIngredients: 'Ingredients', tabRecipes: 'Recipes', tabEssentials: 'Essentials & extras', tabWeek: 'Week (view only)',
  search: 'Search by name', newIngredient: 'New ingredient', noSelection: 'Select an ingredient, or create one.',
  name: 'Name', type: 'Type', parent: 'Parent (dressing ingredient)', amount: 'Amount per serving', unit: 'Unit',
  stock: 'Stock', bestBy: 'Best by', minStock: 'Keep at least', notes: 'Notes',
  conversion: 'Conversion (1 unit equals)', convPer: 'Amount', convUnit: 'Unit',
  packages: 'Packages', pkgLabel: 'Label', pkgSize: 'Size', pkgUnit: 'Unit', pkgPreferred: 'Preferred',
  barcode: 'Barcode', store: 'Store', price: 'Price', addPackage: 'Add package', remove: 'Remove',
  save: 'Save', cancel: 'Cancel', delete: 'Delete', confirmDelete: 'Delete {name}? {refs}',
  refs: 'It is used in {n} meals.', newRecipe: 'Saved recipes',
  protein: 'Protein', carb: 'Carb', style: 'Style', cold: 'Cold veggies', hot: 'Hot veggies', dressings: 'Dressings',
  servings: 'Servings', defaultServings: 'Default servings', favorite: 'Favorite',
  essentials: 'Weekly essentials', addEssential: 'Add essential', needed: 'Needed',
  extras: 'Off-list extras', extraName: 'Extra', qty: 'Amount', addExtra: 'Add extra',
  weekTitle: 'Week plan and schedule (view only)', weekReadOnly: 'The week plan, schedule and waste log are shown here only. Change them in the app.',
  matrix: 'Schedule', planList: 'Planned meals', wasteCount: 'Waste entries', none: 'None',
  exportTitle: 'Review before download', changes: 'What changed (compared with the file you opened)',
  section_ingredients: 'Ingredients', section_recipes: 'Saved recipes', section_plan: 'Week plan',
  section_essentials: 'Weekly essentials', section_stock: 'Pantry stock changed', added: 'added', changed: 'changed', removed: 'removed',
  blocked: 'Fix these problems before you can download.', problems: 'Problems', noProblems: 'No problems found.',
  warnings: 'Warnings (these do not block the download)',
  download: 'Download', close: 'Close', ready: 'Ready to download',
  reason_notJson: 'This file is not valid JSON, so it was not opened.',
  reason_notBackup: 'This is not a MealPrep backup, so it was not opened.',
  reason_noIngredients: 'This backup has no ingredient list, so it was not opened.',
  opened: 'Opened {file}.', converted: 'This file is from an older format. It was converted when opened, and fields the editor does not know were dropped.',
  confirmReplace: 'Replace the backup you are editing? Changes that are not downloaded will be lost.',
  confirmLeave: 'You have changes that are not downloaded.',
  err_duplicate: 'Another ingredient is already called “{name}”. Names must be unique.',
  err_empty: 'The name is required.', err_missing: 'That ingredient no longer exists.',
  notInList: ' (not in list)', essExists: 'That essential is already on the list.',
  saved: 'Saved.', deleted: 'Deleted.', noFile: 'No backup is open yet.',
  viewOnlyNote: 'Waste entries are added on the phone.',
  code_emptyName: 'The name is empty.', code_dupName: 'The name is used by another ingredient (case does not count).',
  code_badDate: 'Best by must be a real date in YYYY-MM-DD form.', code_pkgNoSize: 'A package has no size.',
  code_pkgTwoPreferred: 'More than one package is marked preferred.', code_barcodeNotText: 'The barcode must be text.',
  code_negative: 'The number is negative.', code_refMissing: 'Refers to an ingredient that is not in the list.',
  section_ingredient: 'Ingredient', section_recipe: 'Recipe', section_plan: 'Planned meal', section_essential: 'Essential', section_extra: 'Extra',
  helpText: 'Open a backup from the phone (menu → Backup). Edit ingredients, packages, recipes, essentials and extras. Every name is checked before you download. Download the file and restore it on the phone with Backup → Restore, which shows a preview first.',
  helpPrivacy: 'Nothing is saved in this browser and nothing is uploaded. Close the page to forget the file. Use Export to keep your work.',
};

const ES = {
  title: 'Editor de MealPrep para portátil', open: 'Abrir copia…', export: 'Exportar…', help: 'Ayuda', langToggle: 'English',
  dropHint: 'Suelta aquí un archivo de copia de MealPrep, o usa Abrir copia. El archivo se queda en este equipo.',
  tabIngredients: 'Ingredientes', tabRecipes: 'Recetas', tabEssentials: 'Básicos y extras', tabWeek: 'Semana (solo lectura)',
  search: 'Buscar por nombre', newIngredient: 'Nuevo ingrediente', noSelection: 'Selecciona un ingrediente o crea uno.',
  name: 'Nombre', type: 'Tipo', parent: 'Padre (ingrediente de aderezo)', amount: 'Cantidad por porción', unit: 'Unidad',
  stock: 'Existencias', bestBy: 'Consumir antes de', minStock: 'Mantener al menos', notes: 'Notas',
  conversion: 'Conversión (1 unidad equivale a)', convPer: 'Cantidad', convUnit: 'Unidad',
  packages: 'Presentaciones', pkgLabel: 'Etiqueta', pkgSize: 'Tamaño', pkgUnit: 'Unidad', pkgPreferred: 'Preferida',
  barcode: 'Código de barras', store: 'Tienda', price: 'Precio', addPackage: 'Añadir presentación', remove: 'Quitar',
  save: 'Guardar', cancel: 'Cancelar', delete: 'Eliminar', confirmDelete: '¿Eliminar {name}? {refs}',
  refs: 'Se usa en {n} comidas.', newRecipe: 'Recetas guardadas',
  protein: 'Proteína', carb: 'Carbohidrato', style: 'Estilo', cold: 'Vegetales fríos', hot: 'Vegetales calientes', dressings: 'Aderezos',
  servings: 'Porciones', defaultServings: 'Porciones por defecto', favorite: 'Favorita',
  essentials: 'Básicos semanales', addEssential: 'Añadir básico', needed: 'Necesario',
  extras: 'Extras fuera de la lista', extraName: 'Extra', qty: 'Cantidad', addExtra: 'Añadir extra',
  weekTitle: 'Plan y horario de la semana (solo lectura)', weekReadOnly: 'El plan, el horario y el registro de desperdicio se muestran aquí solo para consulta. Cámbialos en la app.',
  matrix: 'Horario', planList: 'Comidas planeadas', wasteCount: 'Registros de desperdicio', none: 'Ninguno',
  exportTitle: 'Revisa antes de descargar', changes: 'Qué cambió (comparado con el archivo abierto)',
  section_ingredients: 'Ingredientes', section_recipes: 'Recetas guardadas', section_plan: 'Plan semanal',
  section_essentials: 'Básicos semanales', section_stock: 'Existencias cambiadas', added: 'añadidos', changed: 'cambiados', removed: 'quitados',
  blocked: 'Corrige estos problemas antes de poder descargar.', problems: 'Problemas', noProblems: 'No se encontraron problemas.',
  warnings: 'Avisos (no impiden la descarga)',
  download: 'Descargar', close: 'Cerrar', ready: 'Listo para descargar',
  reason_notJson: 'Este archivo no es JSON válido, así que no se abrió.',
  reason_notBackup: 'Este archivo no es una copia de MealPrep, así que no se abrió.',
  reason_noIngredients: 'Esta copia no tiene lista de ingredientes, así que no se abrió.',
  opened: 'Se abrió {file}.', converted: 'Este archivo es de un formato anterior. Se convirtió al abrirlo, y los campos que el editor no conoce se quitaron.',
  confirmReplace: '¿Reemplazar la copia que editas? Los cambios no descargados se perderán.',
  confirmLeave: 'Tienes cambios sin descargar.',
  err_duplicate: 'Ya existe un ingrediente llamado “{name}”. Los nombres deben ser únicos.',
  err_empty: 'El nombre es obligatorio.', err_missing: 'Ese ingrediente ya no existe.',
  notInList: ' (no está en la lista)', essExists: 'Ese básico ya está en la lista.',
  saved: 'Guardado.', deleted: 'Eliminado.', noFile: 'Todavía no hay una copia abierta.',
  viewOnlyNote: 'Los registros de desperdicio se añaden en el teléfono.',
  code_emptyName: 'El nombre está vacío.', code_dupName: 'Otro ingrediente usa este nombre (no importan mayúsculas).',
  code_badDate: 'Consumir antes de debe ser una fecha real en formato AAAA-MM-DD.', code_pkgNoSize: 'Una presentación no tiene tamaño.',
  code_pkgTwoPreferred: 'Más de una presentación está marcada como preferida.', code_barcodeNotText: 'El código de barras debe ser texto.',
  code_negative: 'El número es negativo.', code_refMissing: 'Hace referencia a un ingrediente que no está en la lista.',
  section_ingredient: 'Ingrediente', section_recipe: 'Receta', section_plan: 'Comida planeada', section_essential: 'Básico', section_extra: 'Extra',
  helpText: 'Abre una copia desde el teléfono (menú → Copia de seguridad). Edita ingredientes, presentaciones, recetas, básicos y extras. Cada nombre se revisa antes de descargar. Descarga el archivo y restaura en el teléfono con Copia de seguridad → Restaurar, que muestra una vista previa primero.',
  helpPrivacy: 'No se guarda nada en este navegador y no se sube nada. Cierra la página para olvidar el archivo. Usa Exportar para conservar tu trabajo.',
};

export const EDITOR_DICT = { en: EN, es: ES };

/** Editor text in one language; {name}-style parameters are filled in. English is the fallback. */
export function et(lang, key, params) {
  const L = EDITOR_DICT[lang === 'es' ? 'es' : 'en'];
  const s = L[key] ?? EN[key] ?? key;
  return params ? s.replace(/\{(\w+)\}/g, (_, k) => params[k] ?? '') : s;
}

/* ---------- opening a file ---------- */

/* The lists the editor works on. Missing ones are created empty, as parseBackup already treats them. */
const LIST_KEYS = ['ingredients', 'savedMeals', 'currentMealPlan', 'weeklyEssentials', 'extras'];
const MEAL_LISTS = ['savedMeals', 'currentMealPlan'];

/**
 * Reads the text of one backup file. Returns { ok, doc, converted } or { ok: false, reason }.
 * reason is 'notJson', 'notBackup' or 'noIngredients'. Nothing is repaired silently: a bad file stops here.
 */
export function readBackupText(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return { ok: false, reason: 'notJson' }; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, reason: 'notBackup' };
  let parsed;
  try {
    parsed = parseBackup(raw, defaultState('en'));
  } catch {
    return { ok: false, reason: raw.format === BACKUP_FORMAT ? 'noIngredients' : 'notBackup' };
  }
  let doc;
  if (parsed.meta.legacy) {
    // Older shapes are converted once, through the app's own migration, and the user is told.
    doc = buildBackup(parsed.state);
  } else {
    doc = structuredClone(raw);
  }
  const d = doc.data;
  for (const k of LIST_KEYS) if (!Array.isArray(d[k])) d[k] = [];
  if (!d.shoppingChecks || typeof d.shoppingChecks !== 'object') d.shoppingChecks = {};
  for (const k of MEAL_LISTS) {
    for (const m of d[k]) {
      if (!m || typeof m !== 'object') continue;
      for (const f of ['cold', 'hot', 'dressings']) {
        if (!Array.isArray(m[f])) m[f] = f === 'cold' && Array.isArray(m.veggies) ? m.veggies : [];
      }
    }
  }
  return { ok: true, doc, converted: !!parsed.meta.legacy };
}

/* ---------- the view the rules work on ---------- */

/**
 * A state-shaped view over the raw envelope, for the logic.js rules. The arrays are the same objects
 * as in the document, so in-place rule changes land in the document. syncDoc writes replaced arrays back.
 */
export function docView(doc) {
  const d = doc.data;
  return {
    lang: d.lang, ingredients: d.ingredients, saved: d.savedMeals, plan: d.currentMealPlan,
    essentials: d.weeklyEssentials, extras: d.extras, checks: d.shoppingChecks,
  };
}

export function syncDoc(doc, view) {
  const d = doc.data;
  d.ingredients = view.ingredients;
  d.savedMeals = view.saved;
  d.currentMealPlan = view.plan;
  d.weeklyEssentials = view.essentials;
  d.extras = view.extras;
  return doc;
}

/* ---------- edits ---------- */

const clampNum = (v) => Math.max(0, Number(v) || 0);

/**
 * Creates (id=null) or updates an ingredient from a form draft. Uses upsertIngredient from logic.js,
 * so duplicates and renames behave as in the app. Stock is set here because the rule leaves it alone.
 */
export function saveIngredient(doc, draft, id = null) {
  const view = docView(doc);
  const conv = Number(draft.convPer) > 0 && String(draft.convUnit || '').trim()
    ? { per: Number(draft.convPer), unit: String(draft.convUnit).trim() } : null;
  const res = upsertIngredient(view, { ...draft, conv }, id);
  if (res.ok) {
    const x = view.ingredients.find((i) => i.id === res.id);
    if (x && draft.stock !== undefined) x.stock = clampNum(draft.stock);
  }
  syncDoc(doc, view);
  return res;
}

/** Removes an ingredient and its essential link. Recipes that used it keep the name, as in the app. */
export function removeIngredientById(doc, id) {
  const view = docView(doc);
  const ok = deleteIngredient(view, id);
  syncDoc(doc, view);
  return ok;
}

/** How many planned meals and recipes use an ingredient, for the delete prompt. */
export function ingredientUses(doc, id) {
  const view = docView(doc);
  const x = view.ingredients.find((i) => i.id === id);
  return x ? ingredientRefCount(view, x.item) : 0;
}

/** Changes a recipe's fields. Only the known fields are written; anything else on the recipe stays. */
export function saveRecipe(doc, id, draft) {
  const m = doc.data.savedMeals.find((x) => x.id === id);
  if (!m) return false;
  const name = String(draft.name ?? '').trim();
  const list = (v) => (Array.isArray(v) ? v.map((s) => String(s).trim()).filter(Boolean) : []);
  Object.assign(m, {
    name,
    custom: !!name,
    protein: String(draft.protein ?? '').trim(),
    carb: String(draft.carb ?? '').trim(),
    style: String(draft.style ?? '').trim(),
    cold: list(draft.cold), hot: list(draft.hot), dressings: list(draft.dressings),
    servings: Math.max(0, Math.round(Number(draft.servings) || 0)),
    defaultServings: Math.max(0, Math.round(Number(draft.defaultServings) || 0)),
    favorite: !!draft.favorite,
  });
  return true;
}

export function saveEssential(doc, id, { qty, needed }) {
  const e = doc.data.weeklyEssentials.find((x) => x.id === id);
  if (!e) return false;
  e.qty = clampNum(qty);
  e.needed = !!needed;
  return true;
}

export function addEssentialByName(doc, name) {
  const view = docView(doc);
  const res = addEssential(view, name);
  syncDoc(doc, view);
  return res;
}

export function removeEssentialById(doc, id) {
  const view = docView(doc);
  const ok = removeEssential(view, id);
  syncDoc(doc, view);
  return ok;
}

export function addExtra(doc, { name, qty, unit }) {
  const n = String(name ?? '').trim();
  if (!n) return null;
  const x = { id: uid(), name: n, qty: clampNum(qty), unit: String(unit ?? '').trim(), checked: false };
  doc.data.extras.push(x);
  return x;
}

export function saveExtra(doc, id, { name, qty, unit }) {
  const x = doc.data.extras.find((e) => e.id === id);
  const n = String(name ?? '').trim();
  if (!x || !n) return false;
  Object.assign(x, { name: n, qty: clampNum(qty), unit: String(unit ?? '').trim() });
  return true;
}

export function removeExtra(doc, id) {
  const before = doc.data.extras.length;
  doc.data.extras = doc.data.extras.filter((e) => e.id !== id);
  return doc.data.extras.length < before;
}

/* ---------- validation (the rules the app applies, checked before export) ---------- */

/* Codes that are shown but do not block the download. */
const WARNING_CODES = new Set(['refMissing']);

const isNeg = (v) => v !== '' && v != null && Number.isFinite(Number(v)) && Number(v) < 0;

/**
 * Every problem in the document, with its place: [{ section, name, field, code, severity }].
 * severity is 'error' (blocks export) or 'warning'. An empty list means the file is clean.
 */
export function validateDoc(doc) {
  const d = doc.data, out = [];
  const add = (section, name, field, code) =>
    out.push({ section, name, field, code, severity: WARNING_CODES.has(code) ? 'warning' : 'error' });

  const seen = new Set();
  for (const x of d.ingredients) {
    const name = String(x.item ?? '').trim() || '—';
    const key = lc(x.item).trim();
    if (!key) add('ingredient', name, 'item', 'emptyName');
    else if (seen.has(key)) add('ingredient', name, 'item', 'dupName');
    seen.add(key);
    for (const f of ['q', 'stock', 'min']) if (isNeg(x[f])) add('ingredient', name, f, 'negative');
    if (x.conv && isNeg(x.conv.per)) add('ingredient', name, 'conversion', 'negative');
    if (x.bestBy != null && x.bestBy !== '' && !cleanDate(x.bestBy)) add('ingredient', name, 'bestBy', 'badDate');
    let preferred = 0;
    for (const p of Array.isArray(x.pkgs) ? x.pkgs : []) {
      if (!p || typeof p !== 'object') continue;
      if (p.preferred === true) preferred++;
      if (!(Number(p.qty) > 0)) add('ingredient', name, 'package', 'pkgNoSize');
      if (isNeg(p.qty) || isNeg(p.price)) add('ingredient', name, 'package', 'negative');
      if (p.barcode != null && typeof p.barcode !== 'string') add('ingredient', name, 'barcode', 'barcodeNotText');
    }
    if (preferred > 1) add('ingredient', name, 'package', 'pkgTwoPreferred');
  }

  const names = new Set(d.ingredients.map((x) => lc(x.item).trim()));
  const missing = (v) => !!v && !names.has(lc(v).trim());
  for (const [section, list] of [['recipe', d.savedMeals], ['plan', d.currentMealPlan]]) {
    for (const m of list) {
      const name = String(m.name || m.protein || m.id || '—');
      for (const f of ['servings', 'defaultServings']) if (isNeg(m[f])) add(section, name, f, 'negative');
      for (const f of ['protein', 'carb', 'style']) if (missing(m[f])) add(section, name, f, 'refMissing');
      for (const f of ['cold', 'hot', 'dressings']) for (const v of m[f] || []) if (missing(v)) add(section, name, f, 'refMissing');
    }
  }

  const ids = new Set(d.ingredients.map((x) => x.id));
  for (const e of d.weeklyEssentials) {
    const name = String(e.name || e.id || '—');
    if (!ids.has(e.ingredientId)) add('essential', name, 'ingredient', 'refMissing');
    if (isNeg(e.qty)) add('essential', name, 'qty', 'negative');
  }
  for (const x of d.extras) {
    const name = String(x.name || '—');
    if (isNeg(x.qty)) add('extra', name, 'qty', 'negative');
  }
  return out;
}

/** True when any problem blocks the download. */
export const isBlocked = (problems) => problems.some((p) => p.severity === 'error');

/* ---------- review and export ---------- */

/**
 * What changed since the file was opened, counted with the app's own restore preview rules
 * (summarizeRestore and backupCounts), so the numbers match what the phone will show.
 */
export function changeSummary(baseline, doc) {
  const before = parseBackup(structuredClone(baseline), defaultState('en')).state;
  const after = parseBackup(structuredClone(doc), defaultState('en')).state;
  return { changes: summarizeRestore(before, after), counts: backupCounts(after) };
}

/**
 * The document to download: the same envelope, with a new exportedAt and the schemaVersion kept.
 * It is not rebuilt with buildBackup, because that would drop the fields the editor does not know.
 */
export function exportDoc(doc, now = new Date()) {
  const out = structuredClone(doc);
  out.format = BACKUP_FORMAT;
  out.schemaVersion = out.schemaVersion || BACKUP_SCHEMA;
  out.exportedAt = now.toISOString();
  return out;
}

export function exportFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `MealPrepPlanner_${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}
