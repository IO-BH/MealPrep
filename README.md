# Meal Prep & Pantry Planner

An offline-first, installable web app for planning weekly meals, tracking pantry stock, and generating a shopping list that accounts for package sizes. It runs entirely in the browser. There is no server, account, or build step, and data stays on the device.

## What it does

- **Planner**: choose which meal slots are active each week.
- **Meals**: build meals from ingredients, set servings, save and reuse recipes.
- **Pantry**: track stock per ingredient with package-size-aware steppers.
- **Shopping**: needs minus stock, grouped by category, with the least-waste package combination and weekly defaults.
- **Cooking**: one tap subtracts what the open meals used and marks them cooked.
- **Backups**: export and restore with a preview; older backups still restore.
- **Themes and language**: six presets plus a custom theme with automatic contrast; English and Spanish.

## Structure

```
index.html              application shell
manifest.webmanifest    install identity
service-worker.js       offline support
css/                    app.css, themes.css, mobile.css
js/                     logic, state, i18n, dom, nav, picker, gestures, theme, ui, starter, scan, main (native ES modules)
tests/                  unit tests for the pure logic
docs/                   HELP.html (users), ARCHITECTURE.html (developers), MealPrep_SourceBundle.html
tools/                  build-source-bundle.mjs
icons/                  standard and maskable icons
```

See `docs/ARCHITECTURE.html` for module responsibilities, the data model and the conventions that keep the code maintainable.

## Run locally

```
python3 -m http.server 8000
```

Open <http://localhost:8000>. The app uses ES modules and a service worker, so it must be served over HTTP(S). Opening `index.html` directly from the file system does not work.

## Test

```
node --test
```

Requires Node 18 or newer and has no dependencies.

## Deploy

Upload every file with its relative path to any static host that serves HTTPS, then open the URL and choose **Install app**. Files are fetched network-first, so a new deployment reaches users on their next online visit. No cache name needs changing. If you add a JavaScript file, add it to `ASSETS` in `service-worker.js`.

## Data and compatibility

Data is stored in `localStorage` under `mealprep.state`. Version 8.2.0 adds optional fields only: package `unit`, `preferred`, `barcode`, `store` and `price`; ingredient `conv` and `bestBy`; and the shopping `extras` and `storeOrders` lists. Older backups and saved data load unchanged, and an ingredient is rewritten in the new shape only when you open and save it. On first run the app reads the storage keys used by earlier releases (`mealprep.v13` and before), migrates the data, and leaves the old keys untouched. Stored data that cannot be parsed is copied to `mealprep.state.unreadable` and can be downloaded from the menu. Version 8.4.0 adds one device-only key, `mealprep.ui`, for recent searches and dismissed hints. It is never part of a backup and changes no saved data. Version 8.5.0 adds optional top-level fields only: `waste`, `templates`, `lastWeek` and `settings`, and optional `lastCooked` and `cookCount` on saved recipes, plus `cookedBefore` on a cooked meal. Older data loads unchanged. Backups carry the new fields; an older backup restores with empty lists and the default variety limit of 2.

## Release checklist

1. `node --test` passes.
2. Exercise meal, ingredient, saved-recipe, pantry, shopping, cooking and backup flows.
3. Check every built-in theme and a custom light and dark theme.
4. Check at 320 px width in English and Spanish.
5. Relaunch offline after one online visit.
6. Record the release in the history below.
7. Run `node tools/build-source-bundle.mjs` last. It writes `docs/MealPrep_SourceBundle.html`, a single upload-friendly page with every text source file, its path, and a checksum inventory of the icons.

## Terminology and backup rules

- Weekly-plan actions use "Remove from this week".
- Reusable definitions are called "saved recipes".
- Backup controls are "Download data backup" and "Restore data from backup".
- Exported files are named `MealPrepPlanner_YYYY-MM-DD.json`.
- Restoring validates and previews the file before replacing anything, accepts older backup shapes, and rolls back on failure.

---

## Release history

Version numbers appear in this file only.

### 8.6.0

Offline laptop editor for backups (session S6). The app’s screens and rules do not change.

**Added**
- **Laptop editor** (`docs/MealPrep_Editor.html`): open a MealPrep backup on a Windows laptop, edit it, and download it to restore on the phone. It is one offline file built by `node tools/build-editor.mjs`, in English and Spanish. It runs the app’s own rules from `logic.js` and never stores or uploads the data.
- **Editable**: ingredients (name, type, parent, amount, unit, stock, best by, keep at least, notes, conversion, and packages with label, size, unit, preferred, barcode, store and price); saved recipes (name, protein, carb, style, cold and hot veggies, dressings, servings, favorite); weekly essentials; off-list extras.
- **Checked before download**: duplicate names, a package without a size, more than one preferred package, a best-by date that is not YYYY-MM-DD, a barcode that is not text, and negative numbers block the download and show where. A reference to a missing ingredient is a warning only.
- **Review before download**: what was added, changed or removed since the file was opened, counted with the same rules as the restore preview.

**Kept as they are**
- Fields the editor does not know, and everything it does not change, are written back exactly.
- The week plan, the schedule and the waste log are view only in this version.

**Not in 8.6.0**
- Packages of an ingredient that you edit keep only the package fields the editor knows. Unknown fields inside a package are dropped when that ingredient is saved.
- Checks in Edge, and on a real Windows laptop with the network off, are in the manual matrix in the session handoff.

### 8.5.0

Smart pantry and planning (session S5, checkpoints 5A and 5B).

**Added**
- **Use soon**: a strip at the top of the Planner lists ingredients whose best-by date is within three days, and the ones already expired. Tapping one opens its editor. Hidden when empty.
- **Pantry sort "Best by"**: soonest date first, undated items last. The default order stays By category.
- **Use what’s expiring**: at the top of Saved recipes, the five recipes that use the most soon-to-expire ingredients, each with the matched items and **Add to this week**.
- **Discard** on each pantry row and in the ingredient editor (under More options): take an amount off stock with a reason (expired, spoiled, left over, other). Undo puts the stock back.
- **Waste this month**: a collapsible summary on the Pantry screen, with the total and each ingredient, most wasted first.
- **Variety warnings**: a chip on the Planner for any protein or style that appears more often than the limit this week. Tapping it opens Meals with those meals highlighted. It informs only; nothing is blocked.
- **Variety limit** in the menu: 1 to 7 repeats per week, default 2.
- **Surprise me**: fills the room in the week from favorites, then recent recipes, then the rest, never over the variety limit. Undo removes exactly the meals it added.
- **Copy last week**: copies last week’s meals into the room left in this week. Start a new week stores the week first.
- **Templates**: save this week as a named template (its schedule and meals), apply it to fill the room, rename or delete it. A template keeps its meals even if the saved recipe is deleted.
- **Cooking history**: each saved recipe shows “Last cooked … · cooked N times”, and **Most cooked** lists the top five. Undoing a cook or marking a meal as not cooked restores the history.

**Changed**
- Start a new week keeps the week’s meals for Copy last week, when the week has any meals.
- Deleting all ingredients and pantry data also clears the waste log.
- Re-saving a meal as a recipe keeps that recipe’s favorite and cooking history.

**Not in 8.5.0**
- Leftovers and the freezer (checkpoint 5C). Its design was not settled, so it waits for a later session.
- Day and slot placement of meals. The plan has no day or slot of its own, so variety counts the whole week and templates fill the room rather than named slots.
- Checks on a real Android device (320 px in English and Spanish, the offline reopen). They are in the manual matrix.

### 8.4.0

Mobile interactions and UI polish (session S4).

**Added**
- **Swipe rows**: right on a shopping row checks it off, left unchecks; left or right on a pantry row steps stock down or up by one package; right on a meal cooks it, left removes it from the week. Every swipe has a button or menu item doing the same. Vertical scrolling never starts a swipe.
- **Long-press menu** (about half a second) on meals, ingredients and shopping rows, listing the same actions as their buttons.
- **+ button** above the bottom bar on Planner, Meals, Pantry and Shopping: add a meal, an ingredient or a shopping item.
- **Search** in the top bar: one box for meals, saved recipes, ingredients and pantry, grouped by type, accent-insensitive, with recent searches.
- **Undo** for removing a meal from the week, deleting a weekly default, checking off a shopping row (box or swipe), and removing an off-list item. One level, and it restores exactly the data that changed.
- **Cook this meal** in the meal menu, for one meal at a time.
- **Empty states** on each screen with one next step.
- **Save status line** at the top of the Planner and in the menu: "Saved on this device · last backup 3 Dec", or "Not saved" if a save fails.
- **Gesture hints**, one line per screen, dismissed for good with a button.
- Haptic tick on check-off, cook and save where the device supports it.
- Busy text on backup, CSV export and restore while they run.
- Reduced motion: transitions and animations are switched off when the system asks for it.
- Numeric keyboard for amounts; Enter moves to the next field in the ingredient editor and the off-list form.

**Changed**
- Removing a meal from the week, a weekly default or an off-list item now offers **Undo** instead of a confirm dialog. Confirms stay for uncooking a meal, clearing the week, deleting an ingredient or a saved recipe, and cooking all meals.
- Top bar has a search button; the bottom-right + button is new.

**Not in 8.4.0**
- Checks on a real Android device (swipes, haptics, Enter key, reduced motion, 320 px in English and Spanish). They are in the manual matrix.
- Removing a package in the ingredient editor is still a draft change; it is undone by Cancel, not by Undo.

### 8.3.0

Week workflow, data safety, sharing and hardening (session S3).

**Added**
- Cooking records what each meal took from the pantry. An **Undo** message appears after cooking. **Mark as not cooked** puts the stock back. Meals cooked in older versions cannot be restored, and the confirm text says so.
- **Keep at least** per ingredient: pantry marks low stock, a Low filter, and Shopping adds Restock lines.
- **Start new week** in the menu and as a card once every planned meal is cooked. Cooked meals, shopping ticks and off-list items are cleared; uncooked meals and the schedule stay.
- **Last backup** date in the menu, and a Pantry reminder after 14 days (or when there has never been a backup).
- **Share data backup** from the Android share sheet, and **Open a backup with MealPrep**: share a backup JSON to the installed app and review it in the restore preview.
- Restore preview lists what will be added, changed or removed. **Merge** mode updates matching ingredients and recipes and keeps this week’s plan and shopping ticks. **Replace** stays the default.
- **Export shopping list (CSV)** and **Export pantry (CSV)**, readable in Excel. **Print shopping list** with a print stylesheet.
- **Share list** next to Copy, where the browser supports it.
- Launcher shortcuts for Shopping and Pantry. **Keep screen on** while on Meals or Shopping.
- The first launch uses the dark theme when the device prefers dark mode.
- Storage status in the menu: whether the browser has agreed to keep the data.
- Automatic meal names follow the language (for example “Pollo Bowl de arroz”). Saved recipes keep the name they were saved with.

**Changed**
- An update that arrives while the app is open shows a **Reload** message. The app no longer waits for a reload on its own.
- Sheets are dialogs for screen readers: they have a title, focus moves in when they open and returns when they close, and Tab stays inside.
- Unreadable saved data is copied once; an existing copy is never overwritten.
- The service worker removes only `mealprep-*` caches (the site may share its origin with other projects) and does not cache partial responses.
- The restore summary and the merge are pure functions with tests.

**Data**
- Optional fields only: ingredient `min`, meal `usage` (cooked meals only), and the device-only `lastBackup`. Older backups restore unchanged. A backup never carries `lastBackup`.

**Tests**
- `node --test` covers cooking and undo, restock, new week, backup age, restore summary and merge, CSV, and stored-data handling. A GitHub Actions workflow runs the tests on each push and pull request to `main`.

**Not in 8.3.0**
- A browser smoke test. It would need a development dependency, so it stays in the backlog.

### 8.2.0

Ingredients, purchasing and the first run (session S2).

**Added**
- Package model v2: a package can have its own unit (a 500 g tray, a 1 L bottle, a dozen). The app converts between mass and volume units. A count unit (breast, unit, serving) converts to grams or millilitres through a conversion (1 breast ≈ 200 g). Shopping shows packages in their own unit, for example "2 × Tray (500 g) · 2 breast left over". The pantry uses the preferred package for its ± steps and shows stock in packs.
- A preferred package per ingredient, used first for pantry steps and for ties in the shopping combination.
- A best-by date per ingredient. The pantry shows "use by 12 Dec", "soon" within three days, or "expired".
- Off-list items: "+ Add an item not on the list" at the bottom of Shopping. They can be checked off and never change the pantry.
- Create in context: "+ New" in every meal list (and "+ Add protein" when a list is empty) opens the ingredient editor with the type preset. The new ingredient is selected in that meal once saved.
- Quick add for new ingredients: name, type, amount and unit. "More options" shows conversion, packages, best-by and notes.
- Voice entry, where the browser supports it: a spoken line such as "two pounds of chicken thighs" fills the form for confirmation. Nothing is saved from speech.
- Barcode scan, where `BarcodeDetector` is available: a known code opens its ingredient; an unknown code is added to that ingredient as a package carrying the code.
- First run: a welcome card with Load sample pantry, Restore data from backup and Add my own. The sample (`js/starter.js`) adds only names that are missing, so running it twice does not duplicate.
- The Parent select lists dressings and styles, so a Style can have sub-ingredients.
- Changing an ingredient's unit asks whether to convert the existing amounts or keep the numbers. Packages without their own unit keep the old unit, so a 1000 g bag never becomes 1000 kg.
- Stores and prices: each package can name a store and an optional price (editor, package card). Shopping has a Store sort, and each row shows its store and its cost when every chosen package has a price. The list shows an estimated total; rows without a price are counted separately.
- Cheapest packs (Shopping switch): choose the combination with the lowest total. It applies only when every package has a price; otherwise the least-waste rule is used.
- Shop in store: one store at a time, with big checkboxes and categories in that store's order. Arrows change the category order, saved per store.

**Changed**
- Ingredient editor: package cards with size, unit, preferred toggle and a live preview ("= 2.5 breast", or a warning when units cannot meet).
- Shopping rows show a clear message when a package cannot be converted.
- Help text describes the new purchase model.

**Data**
- New optional fields: package `store` and `price`, `settings.cheapest`, and `storeOrders` (category order per store). Older backups restore unchanged; the new fields are written when an ingredient is saved or a setting changes.

**Not in 8.2.0**
- The pantry "+ pack…" control, and a check at 320 px in both languages (still open from checkpoint 2B).
- Cost in the copied text and CSV export; they show the list as before.

### 8.1.0

Mobile UI pass, aimed at the Android installed app.

**Added**
- Android back button: closes the open menu, sheet or picker first, then returns from Meals, Pantry, Shopping, Ingredients or Help to Planner, and only then leaves the app. Closing a sheet with × or by tapping outside it does not need an extra back press.
- A searchable picker sheet (`js/picker.js`). Long lists (more than 6 protein, carb or style items; more than 8 dressings or vegetables) open it from the meal card. The sheet closes on pick for single choice and stays open for multi choice.
- Ingredient editor: Type and Unit are native selects. Unit is grouped (weight, volume, count, other) and includes "Custom…", which reveals the free-text field.

**Changed**
- One type scale (12, 14, 16, 18 and 20 px). The root size follows Android's text-size setting, and nothing is smaller than 12 px. Bottom navigation labels and icons are larger.
- Selector pills, toggles, chips and sort buttons share one slim style (about 36 px high, 44 px tap area).
- Installed-app splash and browser theme color use the default Sunset theme (`#cd623c` on `#fff8ef`).

**Fixed**
- The meal card and ingredient editor showed 9 type pills and 10 unit pills, and mixed 10 px labels with 15 px controls. Both now use the shared type scale and controls.
- Pulling down while scrolling a list in the installed app could reload the app. Scroll overscroll is contained.
- Dead CSS removed (unused tab bar, package and essential rows, and related rules). The three overlay blocks in `mobile.css` are merged into labeled sections, and most `!important` rules are gone. The remaining ones keep disabled controls readable in every theme.

### 8.0.0 (stable)

First release with a modular codebase. The earlier layered scripts are replaced by seven native ES modules, with each behavior implemented once and the business rules in a pure, tested module.

**Fixed**
- Updates reaching installed copies: the service worker now serves network-first and no longer needs a cache-name change per release. Previously, existing installs kept stale scripts and mixed old and new files.
- Cooking made the shopping list ask you to re-buy everything. Cooked meals are now marked and excluded from needs.
- Renaming a dressing silently dropped its sub-ingredients from shopping and cooking. Renames now update meals, sub-ingredients and weekly defaults.
- *Save as new recipe* and *Duplicate meal* failed. Both work, and updating a recipe keeps its favorite flag.
- Corrupt stored data was overwritten on the next save. A raw copy is now kept and downloadable.
- The shopping sort buttons scrambled the list. Category, Name and Still needed all work.
- Duplicate ingredient names are rejected (case-insensitive); duplicates in older data are renamed on load.
- Shopping ticks are tracked by ingredient, so renames no longer lose them.
- A weekly-default quantity of 0 reverted to 1.
- Removing a weekly default left an orphan ingredient and had no confirmation.
- "Delete all ingredients" brought the weekly defaults' ingredients back.
- Shopping and cooking used two different calculations; they now share one.
- The Spanish toggle covered only part of the UI; all text and ingredient types are translated.
- Restore-from-backup is now a keyboard-accessible button. Toasts are announced to screen readers.
- Long help and dialog text was cut off on narrow screens.

**Changed**
- *Add checked purchases to pantry* credits the whole packages bought, including leftover, instead of only the amount needed.
- *Cook meals and update pantry* marks meals as cooked. *Mark as not cooked* in a meal's menu reverses that (stock is not restored). *Distribute portions* applies to uncooked meals only.
- *Recent* in saved recipes lists only recipes you actually used; adding a recipe to the week now counts as use.
- New installs start with no ingredients or weekly defaults (earlier releases created milk, eggs and coffee).
- Persistent storage is requested where the browser allows it, so the browser is less likely to evict saved data.
- Backup files no longer include an application version; `schemaVersion` marks the data layout only.
- Custom dark themes use readable warning and danger colors.
- Removed the standalone changelog document; history lives here. The source bundle is now produced by `tools/build-source-bundle.mjs` instead of by hand.

### 7.0.0 and earlier (summary)

- **7**: Task-first workflows. Pantry became the inventory workspace with search and inline stock steppers. Weekly defaults reference real ingredients and join the main shopping list, grouped by type. Compact servings stepper. The weekly schedule became a portion target that can be distributed across the week's meals. Clipboard copy verifies success and has a fallback.
- **6**: Reliability fixes. Weekly essentials gained an in-app sheet to add, select and remove. Ingredient add, save and delete were bound explicitly, with delete controls in the list. Compact theme cards with swatches. Bottom navigation hides while editors and sheets are open.
- **5**: Mobile experience. Theme controls moved to a bottom sheet and presets sync the custom colors. Monday to Sunday schedule with Lunch, Dinner and Snack. Touch-friendly selectors for protein, carb and style. Sorting controls, a one-column ingredient editor with any number of package sizes, an independently scrolling drawer, and English/Spanish for core workflows.
- **4**: Clear language and portable backups. Plain-language actions with specific confirmations, weekly meals distinguished from saved recipes, a portable backup envelope with dated filenames, backup validation, preview and rollback, and a warning against deducting pantry stock twice.
