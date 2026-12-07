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
js/                     logic, state, i18n, dom, theme, ui, main (native ES modules)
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

Data is stored in `localStorage` under `mealprep.state`. On first run the app reads the storage keys used by earlier releases (`mealprep.v13` and before), migrates the data, and leaves the old keys untouched. Stored data that cannot be parsed is copied to `mealprep.state.unreadable` and can be downloaded from the menu.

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
