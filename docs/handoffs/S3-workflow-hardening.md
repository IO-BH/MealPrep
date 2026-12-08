# Handoff S3 – Week workflow, data safety (share, restore, export) and hardening

Target release (suggested): **8.3.0** · Primary device: **Android** · Size: medium to large, four checkpoints you can stop between · Depends on: S2 recommended (3A low stock uses the S2 unit helpers; "start new week" clears S2's `extras`) · Unlocks: S5 (week templates use this week workflow), S6 (restore format).

## Opening prompt (paste into the new chat)

> I'm working on MealPrep (attached `MealPrep_SourceBundle.html`). Follow `docs/handoffs/S3-workflow-hardening.md`. Start with checkpoint 3A. Keep every business rule in `logic.js` with tests, add all new text in both languages, and keep `node --test` green.

## Goal

Make the weekly routine safer and smoother: cooking can be undone, low stock is visible, a new week is one action, backups are easy to make and move between phone and PC, restore shows what it will change, the shopping list can be exported, and the app is more robust (accessibility, tests, CI, service-worker edge cases).

## Project context (same in every handoff)

MealPrep is an offline-first installable PWA: vanilla JS ES modules, no build step, no dependencies. Data is in `localStorage` (`mealprep.state`). Hosted on GitHub Pages (public). Main device: Android.

```text
index.html · manifest.webmanifest · service-worker.js
css/app.css  css/themes.css  css/mobile.css
js/logic.js (pure rules) · state.js · i18n.js · dom.js · theme.js · ui.js · main.js · (picker.js from S1, starter.js from S2)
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

Baseline: code snapshot of **2026-10-26** (README 8.0.0). If S1 and S2 were done first, re-read the changed files (`ui.js`, `logic.js`, `i18n.js`, CSS) before editing. The data-model registry is in `S2-ingredients-purchasing.md`; use its field names exactly.

## Verified facts (from the snapshot)

**Cooking and meals**

- `applyCook(S)`: for each active meal's requirements, `x.stock = max(0, stock − q)`, then `m.cooked = true`. It **does not record what it deducted**, and the clamp at 0 loses information.
- "Mark as not cooked" (`mealAction('uncook')` in `ui.js`) only flips `cooked`. Its confirm text (`meals.uncookText`) says pantry stock is not restored.
- `normMeal(m)` starts with `...m`, so extra meal fields survive load and migrate. But `newMeal(base)` strips only `id, open, cooked, favorite, defaultServings`, and `saveMealAsRecipe` clones the whole meal. A new `usage` field would leak into duplicated meals and saved recipes unless it is stripped in both.
- The toast (`toast(message, ms)` in `dom.js`) has `pointer-events:none` and no action.
- "Clear this week's meal plan…" (`clearWeek`) empties `S.plan` and `S.checks`. There is no "start new week".
- `.stocklow` is styled in `app.css` and `themes.css` but unused. No ingredient has a threshold.

**Backup and updates**

- The export handler is `$('#exp').onclick` in `initBackup()` (`main.js`). It downloads `MealPrepPlanner_YYYY-MM-DD.json` through a Blob and an `<a download>`. Nothing records when the last backup happened.
- `migrate()` rebuilds state from a fixed field list, so a new top-level field (`lastBackup`, `extras`, `waste`, `templates`, `settings`, `storeOrders`) must be added there to persist.
- `parseBackup(raw, current)` returns a preview that the restore dialog shows; restore replaces state and rolls back on render failure (README 8.0.0). The preview currently shows only counts from `backupCounts`.
- **Service worker (`service-worker.js`):** install pre-caches `ASSETS`, then `skipWaiting()`. `activate` deletes **every cache whose name is not `mealprep-offline`**. `networkFirst` caches when `response.ok`, which is also true for partial (206) responses, and `cache.put` rejects those. The `fetch` handler returns early for any non-GET request, so **a POST to the app's own URL goes to the network** (relevant to the share target in 3B). The origin `io-bh.github.io` is shared with any other project site you publish there.
- Updates are silent: a new service worker takes control, but already-loaded JS stays old until reload.

**Dialogs and text**

- Sheets (`.back` > `.sheet`) are plain `div`s with no `role="dialog"`, `aria-modal`, label, focus move or focus trap. `confirm` and `backupPreview` are native `<dialog>`s. Escape closes the menu and sheets (`main.js`). Toasts use `role="status"` and `aria-live`.
- `autoName(m)` in `logic.js`: a hard-coded `SHORT` map (`Chicken breast → Chicken`, `Lean ground turkey → Turkey`, `Salmon fillet → Salmon`, `Extra-firm tofu → Tofu`), English words `Rice Bowl`, `Bowl`, `Wraps`, a fallback `Meal`, and regexes `/rice/i`, `/quinoa|couscous/i`, `/tortilla/i` tested against ingredient names. In Spanish mode the names stay English. `saveMealAsRecipe` stores the generated name.
- `state.js` exports `load`, `save`, `commit`, `replaceState`, `readUnreadable`, with try/catch around `localStorage`. It has no tests. It imports `dom.js` and `i18n.js`, which don't touch `document` at module load, so it is probably importable in Node with a `localStorage` shim. Verify this before writing the test.

## Scope

**In:** `logic.js`, `ui.js`, `main.js`, `dom.js`, `state.js` (read-only unless a field is added), `i18n.js`, `service-worker.js`, `manifest.webmanifest` (share target, shortcuts), CSS for new elements, tests, `.github/workflows/test.yml`.
**Out:** type scale and selectors (S1), package and unit model (S2), gestures, search and general undo (S4), planning and waste (S5), the laptop editor (S6).

---

## 3A – Cooking and week workflow

### Cooking usage and undo

`applyCook` records, on each cooked meal, what it actually deducted:

```text
meal.usage = [{ id: <ingredientId>, q: <amount actually deducted> }]   // only while cooked
```

- Several meals can share an ingredient and stock is clamped at 0, so deduct **per meal in sequence**. Un-cooking then restores exactly what that meal took.
- `uncookMeal(S, mealId)`: adds `usage` back to stock, deletes `usage`, sets `cooked = false`. A meal cooked before this change has no `usage`: un-cooking behaves as today (no restore), and the confirm text says so for that meal.
- Strip `usage` in `newMeal` and in `saveMealAsRecipe`, so duplicates and recipes never carry it.
- Update `meals.uncookText` (both languages): "Stock used by this meal will be put back."
- **Undo toast** after "Cook meals and update pantry". Extend `toast(message, ms, { label, onClick })`: a clickable state and a longer timeout only when an action is present (currently `pointer-events:none`). Undo reverts that cook batch (all meals just cooked) using `uncookMeal`.

### Low stock

- `min` (number ≥ 0, in the ingredient's unit). Editor: "Keep at least" under More. Preserve it in `migrate`, `upsertIngredient` and the backup (additive, no schema bump).
- `isLow(x)`: `min > 0 && stock < min`. Use the S2 conversion helpers if the unit differs from the stock unit.
- Pantry: a "Low" marker (reuse `.stocklow` styling) and a "Low" filter chip.
- Shopping: low ingredients add a restock line. Rule: `restock = max(0, min − stock)` for ingredients with `min > 0`, added to the meal need with source label "Restock". Weekly defaults keep working as today. Put it in `shoppingRows` with tests. It must not change results for ingredients without `min`.

### Start new week

- Menu item, and a prompt when every planned meal is cooked: "Start a new week". It removes cooked meals, clears shopping ticks (`S.checks`) and **clears S2's `extras`**, keeps uncooked meals, and keeps the schedule matrix. The confirm text lists exactly what will happen.
- `startNewWeek(S)` in `logic.js` returns counts (removed meals, cleared ticks, cleared extras). Unit-test it.
- "Clear this week's meal plan…" stays unchanged.

### Tasks

- [x] `applyCook` / `uncookMeal` / `usage` in `logic.js`, plus `newMeal` and `saveMealAsRecipe` stripping.
- [x] Toast with an action in `dom.js` and CSS; Undo wiring in `cookMeals()`.
- [x] `min` field, `isLow`, the restock rule, Pantry marker and filter, editor field.
- [x] `startNewWeek`, the menu item and prompt.
- [x] i18n (EN and ES), HELP text.

### Tests to add

- cook records usage; two meals sharing one ingredient with limited stock; un-cook restores exactly the deducted amounts; a legacy cooked meal (no `usage`) un-cooks without restoring.
- duplicate and save-as-recipe do not carry `usage`.
- `min`: shopping lines appear only when low; unchanged for items without `min`; migrate and backup keep `min`.
- `startNewWeek` drops only cooked meals, clears checks and extras, and keeps the matrix.

### Acceptance

- Cook, then tap Undo: stock and meals are exactly as before. Cook, then "Mark as not cooked" later: stock is restored.
- An ingredient with `min` 500 and stock 200 appears in Shopping as a restock line and in Pantry as Low.
- Existing backups restore and behave as before.

---

## 3B – Data safety, share and restore

### Tasks

- [x] **Last backup date.** `S.lastBackup` (ISO string), set by the export handler and preserved by `migrate()`. The menu shows it under "Download data backup" ("Last backup: 3 days ago" or "never"). A dismissible banner in Pantry when there is data and no backup in 14 days (or ever). Date helper `backupAge(lastBackupISO, now)` in `logic.js`, unit-tested (never, today, 20 days, bad string).
- [x] **Share backup.** Menu item "Share data backup" with `navigator.canShare({files:[file]})` and `navigator.share({files, title})`, where `file` is a `File` named `MealPrepPlanner_YYYY-MM-DD.json`. Hidden where unsupported. Keep the download item.
- [x] **Open a backup with MealPrep (share target).** Add `share_target` to `manifest.webmanifest`: `action` `./index.html`, `method` `POST`, `enctype` `multipart/form-data`, `params.files` accepting `application/json` (and `.json`). This works only for an installed app on Android Chrome. **Required service-worker change:** the `fetch` handler must handle `POST` to the share-target URL. Read the file from `formData`, store it in the Cache API or IndexedDB, and redirect to `./index.html?import=1`. The app reads it on boot, shows the restore preview, and clears it. Without this, GitHub Pages returns 405 for the POST. The normal file picker stays as the fallback.
- [x] **Restore preview with a summary of changes.** Before anything is replaced, the preview lists what will be added, changed or removed, per type: meals, saved recipes, ingredients, pantry stock, plan, weekly defaults, essentials. The summary comes from a pure `summarizeRestore(current, incoming)` in `logic.js`, unit-tested.
- [x] **Restore as merge or replace.** Replace stays the default. Merge follows these rules, and each rule gets a test:
  - ingredients: match by id, else by name (case-insensitive). A match is updated from the backup. An unmatched ingredient is added, and a name conflict gets a suffix.
  - saved recipes: match by id. A match is updated and an unmatched one is added.
  - pantry stock: taken from the backup for matched ingredients.
  - current week plan, meal matrix and shopping ticks: **kept** from the current state.
  - `extras`, `waste`, `templates`, `settings`: taken from the backup only if the current state has none.
  Implement as a pure `mergeBackup(current, incoming)` in `logic.js`.
- [x] **Export shopping list and pantry as CSV.** A pure `shoppingCsv(rows)` and `pantryCsv(S)` in `logic.js` (quote fields, UTF-8 with BOM so Excel and Spanish accents work). Menu items: "Export shopping list (CSV)" and "Export pantry (CSV)". Test quoting, commas, quotes and accents.
- [x] **Print stylesheet.** `@media print` in `mobile.css` (or a `print.css`): shopping list only, no nav, no sheets, black on white, one column. Test with "Print shopping list" in the menu.
- [x] **Update toast.** In `initPwa`, remember whether the page had a controller at load. On `controllerchange` (and only then), show "A new version is ready" with a **Reload** action, using the new toast action. Never reload automatically, because data entry may be in progress.
- [x] **Service worker hardening:**
  - `activate`: delete only caches whose names start with `mealprep-` and are not the current one.
  - `networkFirst`: cache only `response.status === 200` (skip 206 and opaque responses).
  - Share-target POST handler (above).
  - Add any new files from S1 and S2 to `ASSETS` (check against the actual `js/`, `css/` and `docs/` listing).
- [x] Optional: show whether persistent storage was granted (`navigator.storage.persisted()`) in the menu footer.

### Tests to add

- `backupAge`: never, today, 20 days, bad string.
- `summarizeRestore`: counts for added, changed and removed items per type.
- `mergeBackup`: each rule above, including the name-conflict suffix and the "keep current plan" rule.
- `shoppingCsv` and `pantryCsv`: quoting, commas, quotes, accents.
- Restore of a legacy backup through merge and through replace.

### Acceptance

- Export sets "Last backup: today". The date survives a reload. A restore of an older backup keeps the current `lastBackup`.
- The restore preview lists what will change. Merge keeps this week's plan and ticks; replace resets them to the backup's.
- Share sheet opens on Android Chrome with the JSON attached. Opening that JSON with MealPrep from the share sheet shows the restore preview. Restoring it on another device works.
- Deploy a change: the installed app shows the update toast, and Reload picks up the new files.
- The CSV opens in Excel with correct accents. The printed shopping list has no nav or sheets.
- With two apps on the same `github.io` origin, loading one no longer deletes the other's caches (check `caches.keys()` in DevTools).

---

## 3C – Quality

### Tasks

- [x] **Sheets as dialogs.** Add `role="dialog"`, `aria-modal="true"` and `aria-labelledby` to every `.back > .sheet`. In `openSheet`, remember the opener and move focus to the first control; in `closeSheets`, restore focus; trap Tab inside the open sheet; keep Escape. Check against S1's back handling.
- [x] **Translated auto-names.** Make `autoName` language-aware without importing `i18n` into `logic.js` (rule 6). Pass a small `words` object (`{ meal, riceBowl, bowl, wraps }`) and the short-name table from the caller, or move them into i18n keys. Decide how rice, quinoa and tortilla detection works in Spanish (`arroz`, `quinoa|cuscús`, `tortilla`). Saved recipes keep their stored name. "Use automatic name" regenerates in the current language. Update tests that call `autoName` or `mealTitle` by adding cases; don't weaken existing ones.
- [x] **`state.js` tests.** New `tests/state.test.mjs` with a `localStorage` shim on `globalThis`: `load()` returns `'empty'` on first run, `'ok'` for the current key, `'upgraded'` for `mealprep.v13`, and `'unreadable'` for corrupt JSON (raw copy kept in `mealprep.state.unreadable`, never overwritten). `save()` returns `false` and warns once when storage throws.
- [x] **CI.** `.github/workflows/test.yml`: on push and pull request to `main`, `actions/checkout`, `actions/setup-node` (Node 20), `node --test`. No dependencies to install.
- [ ] **Optional browser smoke test** (add ingredient → add meal → shopping → cook → backup restore). It needs Playwright or jsdom as a dev dependency, which breaks the "no dependencies" rule. Decide explicitly. If yes, keep it in a separate `e2e/` folder with its own `package.json`, so `node --test` in the root stays dependency-free.

### Acceptance

- TalkBack: opening a sheet announces its title; focus moves in and returns to the opener.
- Spanish mode shows Spanish auto-names; English is unchanged.
- `node --test` runs the new state tests. GitHub Actions shows a green check on the next push.

---

## 3D – Optional Android niceties

- [x] **Share shopping list.** `navigator.share({title, text})` next to "Copy shopping list" (hidden when unsupported).
- [x] **Launcher shortcuts.** `shortcuts` in the manifest (Shopping, Pantry) that open `./index.html?pane=shop` and `?pane=pantry`. Read the parameter in `main.js` and call `openPane`.
- [x] **Keep screen on while shopping or cooking.** Screen Wake Lock with a toggle ("Keep screen on") in the Meals and Shopping panes. Release it on pane change and on visibility change.
- [x] **System dark mode on first run**, if S1 didn't do it (see S1 1C).

---

## Manual verification (Android)

| Check | How |
|---|---|
| Cook and undo | Two meals sharing an ingredient with low stock; cook; Undo; cook again; un-cook one meal |
| Old data | Restore an old backup; everything still calculates; no `usage` anywhere |
| Backup and share | Export, check "Last backup"; Share to Drive or Teams; open the JSON from the share sheet with MealPrep; restore on desktop Chrome |
| Merge and replace | Restore one backup in each mode; compare the plan and ticks before and after |
| CSV and print | Export both CSVs and open in Excel; print the shopping list |
| Update toast | Push a trivial change, then reopen the installed app online |
| Offline | Reopen offline after one online visit |
| Accessibility | TalkBack on a sheet and a confirm dialog; Large font size |
| Language | EN and ES for all new text; 320 px |

## Release steps

- [x] `node --test` passes (including new test files).
- [x] New files in `ASSETS` (if any). Workflow file committed (no new app files; `.github/workflows/test.yml` added).
- [x] `README.md`: release entry (suggested **8.3.0**): undo for cooking, low stock, new week, last backup, share and open-with-MealPrep, restore preview with merge, CSV and print export, update toast, service-worker fixes, dialog accessibility, translated auto-names, CI. Update the "Changed" notes that say stock is not restored on un-cook.
- [x] `docs/ARCHITECTURE.html`: data model (`usage`, `min`, `lastBackup`), offline strategy (new cleanup rule, share-target POST), backup and restore (merge rules).
- [x] `docs/HELP.html`: cooking undo, low stock, new week, sharing and restoring a backup, CSV and print.
- [x] `node tools/build-source-bundle.mjs` **last** (run after this step).

- [ ] Commit and push; reopen the installed app online once, then offline.

## Session log (fill in)

| Date | Checkpoint | What was done | Decisions | Open items |
|---|---|---|---|---|
| 2026-12-07 | 3A–3D (all) | Usage per cooked meal, Undo toast, Mark as not cooked restores stock, `min` and restock lines, Pantry Low marker and filter, Start new week (menu and card). Backup date, reminder, share, share target, restore summary, merge, CSV, print, update toast, SW hardening. Sheet dialog roles and focus, Spanish auto-names, state and CI tests, shortcuts, share list, wake lock, dark theme on first run. | Restock = max(needs, min) − stock, labelled “Restock” only when min drives it. `lastBackup` is device-only (never in a backup). Merge keeps plan, matrix and ticks; extras and storeOrders only when current has none. Reminder dismissal is per page visit. Auto-names use words from i18n (`autoWords`), so logic.js has no language code. Optional browser smoke test not added (dev dependency). Shipping left to the owner. | Not on a real Android device: share sheet, share target, wake lock, print, update toast still need a manual check. `docs/MealPrep_SourceBundle.html` rebuilt last. |
