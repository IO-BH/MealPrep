# Handoff S2 – Ingredients, purchasing and stores

Target release (suggested): **8.2.0** · Primary device: **Android** · Size: large, split into four checkpoints you can stop between · Depends on: S1 recommended (picker and control style) · Unlocks: S5 (best-by), S6 (editor fields).

## Opening prompt (paste into the new chat)

> I'm working on MealPrep (attached `MealPrep_SourceBundle.html`). Follow `docs/handoffs/S2-ingredients-purchasing.md`. Start with checkpoint 2A (logic and tests only, no UI). Don't edit existing test assertions; add new ones. Old backups must keep working and upgrade when I edit an ingredient.

## Goal

1. Purchase sizes become useful: a package has its own unit (a 500 g tray, a 1 L bottle, a dozen), the app converts between units, and the pantry and shopping list show what to actually buy.
2. Adding an ingredient is possible right where you need it: while building a meal, by voice, or by scanning a package.
3. Pantry items can carry a best-by date, and shopping can include one-off items.
4. Stores are part of the purchase model, so the list can be grouped and used in the shop.
5. A fresh install isn't an empty wall: sample pantry, restore, or add your own.
6. Existing data keeps working and upgrades the moment you edit an ingredient.

## Project context (same in every handoff)

MealPrep is an offline-first installable PWA: vanilla JS ES modules, no build step, no dependencies. Data is in `localStorage` (`mealprep.state`). Hosted on GitHub Pages (public). Main device: Android.

```text
index.html · manifest.webmanifest · service-worker.js
css/app.css  css/themes.css  css/mobile.css
js/logic.js (pure rules) · state.js · i18n.js · dom.js · theme.js · ui.js · main.js · (picker.js from S1)
tests/logic.test.mjs · tools/build-source-bundle.mjs · docs/ · docs/handoffs/ · icons/
```

Rules (docs/ARCHITECTURE.html):

1. Each behavior exists once; nothing wraps or replaces another function at run time.
2. Business rules live in `logic.js` as pure functions of the state and are unit tested.
3. State changes go through `commit()` (save + re-render all). High-frequency edits call `save()` and re-render only the affected view.
4. Views are renderers; delegated listeners are attached once in `initUi()`.
5. All visible text goes through `t()` or `data-i18n`; every key exists in **both** `en` and `es`.
6. No import cycles: `logic` and `i18n` import nothing; `dom → i18n`; `state → logic, dom, i18n`; `theme`, `ui → state, logic, dom, i18n`; `main → all`.

Release rules: version numbers only in `README.md` release history · any new JS/CSS/doc file goes into `ASSETS` in `service-worker.js` · `node --test` passes · rebuild the bundle **last** (`node tools/build-source-bundle.mjs`) · check 320 px in EN and ES · relaunch offline after one online visit.

Baseline: code snapshot of **2026-10-26** (README 8.0.0). If the repo changed since, re-read the files before editing.

## Verified facts (from the snapshot)

**Data model today** (`logic.js`, `ARCHITECTURE.html`):

```text
ingredient = { id, item, type, parent, q, unit, stock, pkgs:[{label, qty}], notes }
meal       = { id, name, custom, protein, carb, style, cold[], hot[], dressings[], servings, open, source, cooked }
```

- Meals reference ingredients **by name**. `q` is the amount per serving in `unit`. `stock` is in `unit`. Package `qty` is **implicitly in the ingredient's `unit`**.
- `normPkgs(i)` keeps only `{label, qty}`. `upsertIngredient()` rebuilds packages as `{label, qty}`. `migrate()` builds ingredients from a fixed field list. **Any new field is dropped on load and on save until these functions are changed.**
- `choosePacks(x, need)` searches combinations of `x.pkgs[].qty` for least waste, then fewest packs (work capped at 200 000 iterations). `packText(pack)` → `"1 × Small + 1 × Big"` using `label || fmt(qty)`.
- `pantryStep(x)` is the **first** package with `qty > 0`, else 1. Pantry steppers add or remove that amount.
- `receivePurchases(S)` credits `needed + pack.leftover` for checked rows.
- `applyCook` deducts requirement amounts, never below 0.
- Units: `UNITS = ['g','kg','oz','lb','ml','L','unit','serving','breast','tortilla']` (ui.js). Unit is free text (`fuText`). Tests also use `tbsp`.
- Editor (`openIngredient` in ui.js): name, type pills, amount per serving, unit pills plus custom, **Parent dressing** `<select>` listing `ofType(S,'Dressing')` only, package rows (`pkgRow`: name, quantity, ×), notes.
- `requirementsFor()` adds children of **both** `m.style` and `m.dressings` (`c.parent === parent`), and `HELP.html` says "A Style can have sub-ingredients". But the editor's Parent list shows Dressings only, so the UI can't create a sub-ingredient of a Style. Confirm in the app, then fix in 2B.
- The meal card's empty state reads "No {type} ingredients yet" (`meals.noneOfType`), with no way to add from there.
- `load()` returns `'empty'` on first run. README 8.0.0: "New installs start with no ingredients or weekly defaults".
- Backups: `buildBackup` writes `data.ingredients = S.ingredients` as-is. `parseBackup` accepts the current envelope plus two older shapes (`mealprep.ingredients.v1`, and v13-style with `p1/l1/p2/l2`). `BACKUP_SCHEMA = 'mealprep.backup.v1'` is a data-layout marker and is not checked on restore. **Additive fields need no schema bump**, but each new top-level field must be added to `buildBackup`, `parseBackup` and `migrate`.
- Real-world compatibility sample: the owner's OneDrive backup `MealPrepPlanner_2026-10-25.json` (written by 7.0.0) has about 27 ingredients with package sizes, three weekly defaults named after proteins, duplicate "Lemon" and "Cucumber" entries, and one saved recipe. It is not in the project folder. Use it as the compatibility test when available.

## Data-model registry (all sessions S2–S6)

This is the one place where new fields are listed. Every field is optional and additive. Each session that adds a field must update `migrate()`, `buildBackup()` and `parseBackup()`, and add a test.

| Where | Field | Type | Added in | Purpose |
|---|---|---|---|---|
| ingredient | `conv` | `{per, unit}` | S2 2A | "1 breast ≈ 200 g" |
| ingredient | `bestBy` | `'YYYY-MM-DD'` or `''` | S2 2A | best-by date of the stock |
| ingredient | `min` | number ≥ 0 | S3 3A | low-stock threshold, in the ingredient's unit |
| package | `unit` | string | S2 2A | the package's own unit (missing = ingredient unit) |
| package | `preferred` | boolean | S2 2A | at most one per ingredient |
| package | `barcode` | string | S2 2C | links a scanned code to this package |
| package | `store` | string | S2 2A (used in 2D) | where it's bought |
| package | `price` | number ≥ 0 | S2 2D | optional |
| state | `extras` | `[{id, name, qty, unit, checked}]` | S2 2B | one-off shopping items; cleared by "Start new week" |
| state | `storeOrders` | `{[store]: [category]}` | S2 2D | category order per store |
| meal | `usage` | `[{id, q}]` | S3 3A | only while cooked; what the meal actually deducted |
| saved recipe | `lastCooked`, `cookCount` | ISO date, number | S5 5B | cooking history; stripped from duplicates like `usage` |
| state | `lastBackup` | ISO string | S3 3B | last export |
| state | `waste` | `[{id, ingredientId, qty, unit, reason, date}]` | S5 5A | waste log |
| state | `templates` | `[{id, name, matrix, plan}]` | S5 5B | saved weekly templates |
| state | `settings` | `{varietyMax, cheapest}` | S5 5B (`cheapest`: S2 2D) | variety threshold; cheapest-packs switch |
| state | `lastWeek` | `[meal snapshot]` | S5 5B | last week's meals, for "copy last week" |

Other sessions reuse these names. Do not rename them.

## Scope

**In:** `logic.js` (model, conversion, packs, starter loading, voice parsing, barcode lookup), `ui.js` (editor, pantry, shopping, meal-card hooks, voice and scan buttons), `i18n.js`, `css/*` for the new components, `js/starter.js` (new), `js/picker.js` if S1 created it, tests.
**Out:** type scale and global control styling (S1), cooking undo, low stock, new week, backup and restore (S3), the search and gesture work (S4), planning and waste (S5).

## Data model v2 – rules (write tests for each)

1. A package without `unit` means "ingredient unit". All existing data and tests keep their meaning.
2. `normPkgs`, `upsertIngredient` and `migrate` **preserve** the new fields and sanitize them: `qty ≥ 0`, strings trimmed, `preferred` boolean, `price` ≥ 0 or absent, `bestBy` a valid `YYYY-MM-DD` or empty, `barcode` trimmed.
3. Old backups restore unchanged. Nothing is rewritten until an ingredient is opened and saved, and saving writes the new shape.
4. **Changing an ingredient's unit must not silently change what a legacy package means.** Example: rice with a legacy 1000 package in `g`; switching the unit to `kg` would turn the bag into 1000 kg. On unit change, pin every package without `unit` to the **old** unit first, then offer to convert `stock` and `q` (see 2A).
5. Existing assertions in `tests/logic.test.mjs` stay unchanged and pass. `packText(choosePacks(...))` for legacy packages must still be exactly `'1 × Small + 1 × Big'`; show sizes only when a package has an explicit `unit`.

---

## 2A – Model and logic (no UI)

### Tasks

- [ ] **i18n parity test first.** Export the dictionaries from `i18n.js` (for example `export const DICT`), then add a test that `en` and `es` have the same keys and the same `{placeholders}`. This protects every string added in the rest of the session. If `es` already lacks keys, fix them (or list them) before continuing.
- [ ] `UNIT_FACTORS` in `logic.js`:
  - mass (to g): `g 1`, `kg 1000`, `oz 28.349523125`, `lb 453.59237`
  - volume (to ml): `ml 1`, `l 1000`, `tsp 4.92892159375`, `tbsp 14.78676478125`, `cup 236.5882365` (US)
  - compare units case-insensitively (`L` and `l`). `oz` is treated as weight.
- [ ] `unitFamily(u)` → `'mass' | 'volume' | null`.
- [ ] `convert(qty, from, to, conv)` → number or `null`. Same unit → unchanged. Same family → factor. Count unit ↔ mass or volume only through `conv` (`1 <ingredient.unit> = conv.per conv.unit`). Anything else → `null`.
- [ ] `pkgSizeInIngredientUnit(x, p)`: no `p.unit` → `p.qty`; otherwise `convert(p.qty, p.unit, x.unit, x.conv)`.
- [ ] `choosePacks(x, need)`: build options from convertible packages only; unconvertible ones are skipped and reported (`pack.unusable = [labels]`). Keep the return shape (`configured, parts, leftover, total`) and add per-part `size` and `unit` for display. Tie-break after waste and count: prefer the `preferred` package.
- [ ] `packText(pack)`: unchanged output for legacy packages; for packages with `unit`, render `"2 × Tray (500 g)"`.
- [ ] `pantryStep(x)`: preferred usable package, else first usable, else 1 (in ingredient units).
- [ ] `stockInPacks(x)` → e.g. `{ packs: 1.5, label: 'Tray' }` or `null` (for the pantry display).
- [ ] `normPkgs` / `upsertIngredient` / `migrate`: preserve and sanitize every new field in the registry above (`conv`, `bestBy`, package `unit/preferred/barcode/store/price`). `migrate` also keeps `extras`, `storeOrders`.
- [ ] `changeUnit(x, newUnit, { convertAmounts })`: pins legacy package units to the old unit first; if `convertAmounts` and the units are convertible, converts `stock` and `q`; returns what changed. `upsertIngredient` calls it, or exposes the option.
- [ ] `receivePurchases`: credit amounts in the ingredient unit using converted pack sizes (leftover already comes from `choosePacks`).

### Tests to add (new tests only)

- conversions: g↔kg↔lb↔oz, ml↔L↔tbsp, count↔mass only with `conv`, unknown → `null`.
- legacy ingredient (no `unit` on packages) behaves exactly as before; existing tests untouched.
- mixed packages: a 1 kg bag and a 250 g bag for 1100 g → the same waste logic as today in common units.
- `conv` case: 1 breast ≈ 200 g, tray of 500 g, need 3 breasts → 600 g → 2 trays, leftover 400 g (= 2 breasts).
- unconvertible package is skipped and reported; no throw; `configured` reflects usable packages.
- `preferred` tie-break.
- `upsertIngredient` round-trip keeps every new field; a unit change pins legacy package units; the convert-stock option works.
- backup round-trip keeps new fields; legacy `p1/l1` backup still maps to `pkgs`.
- `pantryStep` and `receivePurchases` with converted sizes.

### Acceptance

`node --test` green, old tests unmodified, new tests cover every rule above. No UI changes yet.

---

## 2B – Editor, pantry, shopping and off-list items

### Editor layout (replaces the package section; keep S1's Type and Unit selects)

1. **Basics:** name · type (select) · amount per serving + unit (select, "Custom…" reveals a text field) · **Best by** (optional date, shown only when the ingredient has stock).
2. **Conversion row:** appears only when the unit is count-style (not mass or volume) **and** at least one package uses mass or volume: "About how many `g` is 1 `breast`?" → writes `conv`.
3. **Packages:** a card per package:
   - Name (text with a datalist: Bag, Box, Tray, Bottle, Can, Jar, Pack, Carton, Dozen)
   - Size (number) and **Unit** (select)
   - "Preferred" toggle (only one active)
   - live preview: `= 2.5 breasts`, or a warning `Can't convert g to breast. Add the conversion above.`
   - remove ×
   - "Add package" button
4. **More:** "Keep at least" is **not** here (S3 adds it). Notes go here. Price and store appear in 2D.
5. A legacy ingredient opened in the editor: its package unit shows the ingredient's unit, pre-selected as "same as recipe unit". Save writes it explicitly.
6. **Unit change prompt:** if the unit changes and the ingredient has stock, amount or packages, ask "Convert existing amounts?" (Convert / Keep numbers), using `changeUnit`.
7. **Style sub-ingredient fix:** the Parent select lists Dressings **and** Styles ("Parent dressing or style"). `migrate` keeps `parent` for the types that need it today. Add a short HELP note that sub-ingredients of a Style use this. Check rename and delete propagation (already generic on `parent`).

### Pantry row

- Line 2: `750 g · 1.5 trays` (when packages are usable), otherwise as today.
- The best-by date shows as "use by 12 Dec" in the row. Past-due shows as "expired"; within 3 days shows as "soon". Only display; S5 builds on it.
- The ± stepper uses `pantryStep` (the preferred pack). If the ingredient has more than one pack, a small "+ pack…" control adds a specific one.
- Keep the numeric input for exact values.

### Shopping row and off-list items

- `Chicken breast · 600 g`, then the pack line `2 × Tray (500 g) · 400 g left over`.
- Rows whose packages are unusable show "Package sizes can't be converted – edit ingredient".
- Copy-list text uses the same `packText`.
- **Off-list quick add:** a row at the bottom of Shopping ("+ Add an item not on the list") with name, amount and unit. It saves to `extras[]` and can be checked off like any row. "Start new week" (S3) clears `extras`.

### Tasks

- [ ] Rewrite `packageRowsHTML`, `openIngredient`, `onIngFormClick`, `onIngFormInput` and `saveIngredient` for package cards and the conversion row.
- [ ] Best-by field and pantry display.
- [ ] Pantry and shopping rendering changes; off-list `extras`.
- [ ] CSS for package cards (use S1 tokens and control style).
- [ ] i18n keys in both languages; update `HELP.html` and the in-app Help text for the new purchase model.
- [ ] Parent select fix and HELP wording.

### Acceptance

- Create "Chicken breast": unit `breast`, 1 per serving, tray 500 g, conversion 1 breast ≈ 200 g. The preview shows `= 2.5 breasts`. A meal with 3 servings shows `2 × Tray (500 g)` in Shopping with leftover.
- Open an **old** ingredient (from the 7.0.0 backup), change nothing, and close: data is unchanged. Open it, edit, and save: it now has explicit package units, and everything still calculates the same.
- Change rice from `g` to `kg` with "Convert": amounts and packages convert, and the shopping list still needs the same real quantity.
- A Style can get a sub-ingredient, and it shows up in Shopping when that Style is chosen.
- Add a best-by date to Chicken breast: the pantry shows "use by …"; a past date shows "expired".
- Add an off-list item "Paper towels": it appears at the bottom of Shopping and can be checked.
- EN and ES complete; 320 px layout intact.

---

## 2C – Create in context, input helpers and first run

### Create from the meal

- `openIngredient(id, opts)` accepts `{ type, name, afterSave }` (preset type, prefilled name, callback with the new ingredient id). Clear `afterSave` when the sheet closes without saving.
- Every meal picker (inline pills or the S1 picker) ends with **"+ New"**. An empty list shows a button instead of the text: "No Protein yet – **+ Add protein**".
- Type presets: Protein, Carb, Style, Dressing, cold veggie → `Cold Veggie`, hot veggie → `Hot Veggie`. The user can change the type in the editor.
- After saving: set the selection on the meal by **ingredient name** (single choice → set; multi → append), close the sheet, one `commit()`.
- A picker search with no result offers `Create "<text>"`, using `opts.name`.
- Opening the editor from a meal keeps the meal card open and in place (no scroll jump).

### Quick-add form

A new ingredient shows only name, type (preset when opened from a meal), amount per serving and unit. "More options" expands conversion, packages, best-by and notes. Editing an existing ingredient shows everything.

### Voice entry

- A mic button in the quick-add form (hidden where `SpeechRecognition` or `webkitSpeechRecognition` is missing). Language follows the app (`en-US` or `es-ES`).
- `parseQuickAdd(text, lang)` in `logic.js` is a pure function: "two pounds of chicken thighs" → `{name:'chicken thighs', qty:2, unit:'lb'}`; "tres huevos" → `{name:'huevos', qty:3, unit:'unit'}`. Unknown units stay as typed. Unit-test the English and Spanish examples plus an input with no number.
- The result fills the form. It is **always shown for confirmation**; nothing is saved from speech directly.

### Barcode scan

- A "Scan" button in the package editor and in quick add, shown only where `BarcodeDetector` exists (Android Chrome). It needs camera permission and a secure context (HTTPS or localhost).
- `findByBarcode(S, code)` in `logic.js` returns the ingredient and package that have that `barcode`, or `null`.
- Scan flow: a known code opens its ingredient. An unknown code opens the editor with the code filled in as the package's `barcode`, so the next scan recognizes it. No external product lookup in this session.
- Unit-test `findByBarcode` (trim, no match, duplicate codes resolve to the first match).

### First run

- When `S.ingredients.length === 0`, show a welcome card at the top of the Planner and in the empty Pantry and Meals states with three actions: **Load sample pantry** · **Restore data from backup** (same handler as the menu) · **Add my own** (opens the editor).
- `js/starter.js` exports `starterIngredients(lang)` (EN and ES names), using the v2 package model (proteins with trays, a rice bag, a dozen eggs, a conversion example). `loadStarter(S, items)` in `logic.js` adds only names that don't exist (case-insensitive), assigns ids, and returns the count. Unit-test it.
- Build the sample set from the cleaned-up Oct 25 backup, so it matches what you actually cook (remove duplicates, fix the three weekly defaults). **No weekly defaults** in the sample unless you want them.
- Add `js/starter.js` to `ASSETS`.

### Tasks

- [ ] `openIngredient` options and callback; "+ New" in all meal pickers; empty-state buttons.
- [ ] Quick-add layout.
- [ ] `parseQuickAdd` + mic button; `findByBarcode` + scan button; tests.
- [ ] Welcome card, `loadStarter`, `starter.js`, tests, i18n (EN and ES).
- [ ] HELP: "Add ingredients while building a meal", "Voice and barcode", "Sample pantry".

### Acceptance

- Start a meal, tap **+ New** under Protein, add "Tofu", save: the sheet closes and Tofu is selected in the meal; Shopping reflects it.
- The same flow works for a dressing and a veggie (types preset correctly).
- Speak "two pounds of chicken thighs" on Android Chrome: the form fills with name, amount and unit, and nothing saves until confirmed.
- Scan a package barcode twice: the second scan opens the same ingredient.
- On a fresh install (clear site data or a private window), the welcome card appears; "Load sample pantry" fills Pantry and Ingredients; running it twice doesn't duplicate.
- Restoring the Oct 25 backup from the welcome card works.

---

## 2D – Stretch: stores, prices and in-store shopping

- [x] Store per package (`store`). Shopping can group by store (Store sort sets the group headers).
- [x] Optional package `price`; a shopping row shows its cost when every chosen pack has a price; the list shows a total, and counts the rows without one.
- [x] **In-store mode** (moved from the backlog): one store at a time, big checkboxes, categories in that store's order. Order is saved per store in `storeOrders`.
- [x] Reorder categories with **up and down buttons** (drag is unreliable on phones; drag can be added later).
- [x] `choosePacks` optional "cheapest" objective (settings toggle), falling back to least waste when a price is missing.
- [x] Tests for cost totals, missing prices, store grouping and `storeOrders` sanitizing (`tests/s2-stores.test.mjs`).

---

## Verification (Android)

| Check | How |
|---|---|
| Old data | Restore the Oct 25 backup; open, edit one ingredient, save; compare Shopping before and after |
| New install | Chrome private window or clear site data; welcome card |
| Conversions | breast/g, egg dozen, L/ml, lb/oz, kg/g examples |
| Unit change | Rice g → kg with and without "Convert" |
| Meal flow | Create-from-meal for each type |
| Voice and scan | Speak a line; scan a package barcode twice |
| Language | EN and ES for all new text; ES layout at 320 px |
| Offline | Reopen offline after one online visit |

## Release steps

- [ ] `node --test` passes (old tests unchanged, new tests added).
- [ ] New files in `ASSETS` (`js/starter.js`, `js/picker.js` if new).
- [ ] `README.md`: release entry (suggested **8.2.0**). Mention package model v2, best-by, off-list items, create-from-meal, voice and barcode, sample pantry, the Style sub-ingredient fix, and in-store mode if 2D is done. Update the Structure and data-compatibility paragraphs.
- [ ] `docs/ARCHITECTURE.html`: data model table (the registry fields), calculation notes (conversion, preferred pack, best-by), module list.
- [ ] `docs/HELP.html` and in-app Help updated.
- [ ] `node tools/build-source-bundle.mjs` **last**.
- [ ] Commit and push; reopen the installed app online once, then offline.

## Session log (fill in)

| Date | Checkpoint | What was done | Decisions | Open items |
|---|---|---|---|---|
| 2026-12-07 | 2A | i18n parity test (`DICT` exported). `UNIT_FACTORS`, `unitFamily`, `convert`, `pkgSizeInIngredientUnit`, `choosePacks` (skips unusable packages, `preferred` tie-break), `packText`, `pantryStep`, `stockInPacks`, `changeUnit`, `upsertIngredient` with unit pinning and `convertAmounts`, `cleanPkg`/`cleanConv`/`cleanDate`, migrate and backup carry `conv`, `bestBy`, package fields, `extras`, `storeOrders`. New tests in `tests/s2-model.test.mjs`; the 20 original tests are unchanged. | Legacy `choosePacks` output unchanged. `choosePacks` leftover and total are in the ingredient unit. Package `preferred` is stored only when true. `bestBy` and `conv` are omitted when empty. | `ARCHITECTURE.html` data-model table not yet updated. |
| 2026-12-07 | 2B | Editor: package cards, conversion row, best-by (when stock > 0), Parent lists Dressings and Styles, unit-change prompt (Convert / Keep numbers) via `confirmDo` with a cancel option. Pantry: pack line, use-by / expired / soon. Shopping: unusable message. Off-list `extras` card with its own form. CSS in `mobile.css`. EN and ES keys. | Legacy packages are written with their unit explicitly when the editor saves them. Checked off-list items are not removed by "Add checked purchases". | "+ pack…" control in the pantry row not built. Off-list items are not cleared yet (S3 "Start new week"). Not checked on a 320 px screen. |
| 2026-12-07 | 2C | `openIngredient(id, {type, name, afterSave})`, "+ New" in pills and in the picker (`picker.js` passes the search text to `onNew`), "+ Add {type}" in empty lists, quick-add with "More options", voice (`parseQuickAdd`, with EN and ES tests), barcode (`findByBarcode` in logic, `js/scan.js` for the camera), welcome card in Planner, Pantry and Meals, `js/starter.js` and `loadStarter`. | Voice reads only known unit words; anything else stays in the name. Unknown scanned code is added as a package on the open ingredient. | Not tested in a browser or on Android (see the report). Sample pantry is hand-written, not from the 25 Oct backup, which is not in the folder. |
| 2026-12-08 | 2D | Store and price per package (editor cards, datalist of known stores). `choosePacks(x, need, {cheapest})`: cost per pack, `parts[].store`/`price`, cheapest only when every usable package has a price. `shoppingRows` adds `store` (first chosen package that names one) and the cheapest setting; `shoppingTotal`, `storeNames`, `categoryOrder`, `moveCategory` (skips hidden categories), `sortForStore`, `sortShoppingRows` "store" mode. Shopping: Store sort, total line, cheapest switch, "Shop in store" sheet with checkboxes and up/down arrows that save `storeOrders`. `settings.cheapest` in migrate and backup. Tests in `tests/s2-stores.test.mjs` (11). | Store names are exact (no case folding), so each spelling is its own group. A row's store is the first chosen package's store. Cost is estimated only when every chosen package has a price; otherwise the total skips the row and counts it. Currency is not set, so money shows two decimals with no symbol. Copy and CSV do not carry cost or store. | Not checked in a browser or on a 320 px screen (the sandbox denied the local server). Pantry "+ pack…" control still missing. ARCHITECTURE.html data-model table not updated. |
