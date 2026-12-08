# Handoff S1 – Mobile UI (type scale, compact controls, Android behavior)

Target release (suggested): **8.1.0** · Primary device: **Android, installed PWA** · Size: medium · Mostly CSS plus small UI changes · Depends on: none · Unlocks: S2 (2C reuses the picker), S4 (reuses the sheet and back behavior).

## Opening prompt (paste into the new chat)

> I'm working on MealPrep (attached `MealPrep_SourceBundle.html`). Follow `docs/handoffs/S1-mobile-ui.md`. Start with checkpoint 1A. Show me the before/after of each change and keep `node --test` green. Don't touch the data model.

## Goal

The app should look and feel consistent on an Android phone: one readable type scale, slimmer controls that are still easy to tap, no dead or conflicting CSS, and a back button that behaves like a native app.

## Project context (same in every handoff)

MealPrep is an offline-first installable PWA: vanilla JS ES modules, no build step, no dependencies. Data is in `localStorage` (`mealprep.state`). Hosted on GitHub Pages (public). Main device: Android.

```text
index.html · manifest.webmanifest · service-worker.js
css/app.css  css/themes.css  css/mobile.css
js/logic.js (pure rules) · state.js · i18n.js · dom.js · theme.js · ui.js · main.js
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

**Type sizes today.** Root is `html,body{font:15px/1.35 system-ui,…}` in `app.css` line 1, so `1rem = 15px`. The root size is fixed, so Android's text-size setting has no effect.

| Element | CSS | Computed |
|---|---|---|
| Bottom nav label `.navLabel` / `.navBtn` | `.68rem` (≥ 640 px: `.74rem`) | **10.2 px** |
| Field labels `.field label`, group headers `.pantryGroup`, `.shopGroup` | `.72rem` | 10.8 px |
| Section titles `.themeTitle` | `.7rem` | 10.5 px |
| `.meta` hints | `.74rem` | 11.1 px |
| Schedule buttons `.matrixBtn` | `.72rem` (mobile.css `.68rem`) | 10.2–10.8 px |
| `.toggle`, `.chip` (veggies, dressings, filters) | `.76rem` | 11.4 px |
| `.servingHint` | `.78rem` | 11.7 px |
| `.selectorBtn` (Protein, Carb, Style, types, units) | no size → inherits | **15 px** |
| `.sortBar button`, `.btn`, inputs | no size → inherits | **15 px** |
| Card titles `.head h2` | `1.05rem` | 15.75 px |
| `.burger` menu button | `font-size:21px` (fixed) | 21 px |

So the same screen mixes 10–11 px labels with 15 px pills. That is the "some feel too large, others little" effect.

**Control sizes.** `.selectorBtn{min-height:44px;padding:8px 12px;border-radius:999px}` and `.meal .toggle,.meal .serve{min-height:44px;padding:8px 12px}`. `.serve` in `app.css` is **27 × 27 px**, which conflicts with the 44 px rule for `.meal .serve`; decide which one wins. `.btn,.toggle,.chip,.choice,.matrixBtn{min-height:40px}`. The ingredient editor shows **9 type pills + 10 unit pills** (`UNITS` in ui.js) as wrapping pills.

**Dead CSS (confirmed in the snapshot).** These selectors have no reference in `index.html` or `js/*.js`: `.top`, `.tabs`, `.tab` (and `.tab[data-p=…]`), `.stockrow`, `.stocklow` (reserved for S3 low stock, keep it), `.pkg`, `.pkggrid`, `.pkgrow` (JS uses `.pkgRow`), `.essential` (JS uses `.essentialRow`), `.serve` in `.meal .serve` (JS uses `.serveBtn`), `.meal-toggle`, `.pill`, `.active-green`, `.mobileConverted`, `.langBtn`, `.sortCard`. **Still grep before deleting**, because S2 may start using some of these names. Also note the `max-width:340px` rule that hides tab text with `font-size:0` and CSS `::after` labels; with `.tab` gone, delete that rule too.

**Conflicts.** `mobile.css` contains three blocks all headed `/* Overlay and interaction rules */`, many with `!important`. `themes.css` uses `!important` in its "Contrast-safe semantic theme tokens" block to beat `app.css`.

**Manifest/theme colors.** `manifest.webmanifest` has `theme_color #568465` and `background_color #f4f7f0`. `index.html` has `<meta name="theme-color" content="#cd623c" id="themeMeta">`, and the default theme (Sunset) is `--a #cd623c`, `--bg #fff8ef`. The installed-app splash therefore uses sage while the app opens orange. The manifest cannot follow the user's theme.

**Navigation (confirmed).** Panes switch with `openPane()`. Nothing is pushed to `history` anywhere in the code (`history` and `popstate` do not appear in `js/`). Sheets, the menu and dialogs close via `closeSheets()`, `closeMenu()` and `<dialog>`. On Android, the back gesture therefore leaves the installed app.

## Scope

**In:** `css/*`, `index.html`, the rendering functions in `ui.js` for selectors and pickers, `dom.js` (sheet open/close), `main.js` (menu), manifest values, small i18n additions for labels.
**Out:** data model, package and unit logic (S2), the consistent sheet pattern and gestures (S4), sheet focus and ARIA (S3 3C).

**Shared outputs for later sessions.** `js/picker.js` with `openPicker()` (S2 2C uses it for "+ New"). The shared control classes (S2 and S4 use them). The overlay stack from 1C (S4 extends it).

---

## 1A – Type scale and CSS cleanup (do first)

### Proposal (adjust after seeing it on the phone)

```css
:root{
  --fs-1: .75rem;    /* 12px  captions, nav labels, group headers */
  --fs-2: .875rem;   /* 14px  meta, chips, toggles, selector pills, field labels */
  --fs-3: 1rem;      /* 16px  body, buttons, inputs */
  --fs-4: 1.125rem;  /* 18px  card titles */
  --fs-5: 1.25rem;   /* 20px  top bar title */
}
html{font-size:100%}   /* instead of the fixed 15px, so Android's text-size setting applies */
```

Rules: nothing below `--fs-1`; no `font-size` literal outside the tokens; buttons and inputs set `font-size` explicitly so they never depend on inheritance.

### Tasks

- [x] Add the tokens (in `app.css` `:root`), set `html{font-size:100%}`, set body text to `--fs-3`.
- [x] Replace every `font-size:` in `app.css`, `mobile.css`, `themes.css` with a token (`grep -n "font-size" css/*.css`). Includes the burger's fixed `21px`.
- [x] Bottom nav: label `--fs-1`, icon ~22 px, bar height 56–64 px + safe-area inset (keep `env(safe-area-inset-bottom)`).
- [x] Verify every dead-CSS candidate with `grep -rn "<name>" index.html js/`, then delete. Optional: `tools/find-unused-css.mjs` lists class selectors not referenced in `index.html` or `js/`.
- [x] Merge the three overlay blocks in `mobile.css` into labeled sections (menu, sheets, selectors, pantry, shopping). Remove `!important` where order or specificity can do the job; keep it only where a theme must win, with a comment saying why.
- [ ] Re-check **all six presets and a custom light and dark theme**: colors must be unchanged.

### Acceptance

- `grep -n "font-size" css/*.css` shows only token usage, and no token is smaller than 12 px.
- Before/after screenshots at **360×800** for Planner, Meals (expanded card), Pantry, Shopping, Ingredients, an open editor sheet, and the menu.
- Android **Settings → Display → Font size = Large**: text grows and nothing is clipped.
- `node --test` green (no logic changes expected).

## 1B – Compact controls and picker

### Problem

Selector pills, toggles and chips are separate styles with different font sizes and heights; wrapping 44 px pills make long lists tall. Ingredient types and units are shown as 19 pills.

### Proposal

1. **One shared control style** for `.selectorBtn`, `.toggle`, `.chip`:
   - font `--fs-2`, visible height about **36 px**, horizontal padding 12 px, gap 6–8 px.
   - Keep the **tap area ≥ 44 px** with an invisible pseudo-element (`position:relative` + `::after{content:"";position:absolute;inset:-4px}`). Keep ≥ 8 px gaps so tap areas don't overlap. WCAG 2.2 AA only requires 24 px, but Android guidance is 48 dp, so keep the hit area generous and make the visual lighter.
   - Selected state filled; unselected outlined and quiet.
2. **Ingredient editor:** Type → native `<select>`; Unit → native `<select>` with groups (Weight, Volume, Count, Other) plus a "Custom…" option that reveals the existing text field. Keep `UNITS` and `TYPES` as the single source of options. (Do **not** touch the package section; S2 rewrites it.)
3. **Picker sheet** `openPicker({title, items, multi, selected, onChange, onNew})`: bottom sheet, search box (shown when there are more than ~8 items), list rows with ≥ 48 px tap height, check marks for multi-select, "Done". `onNew` is optional and **unused in S1** (S2 2C wires "+ New" to it).
   - Put it in a new `js/picker.js` (imports `dom` and `i18n` only) → add to `ASSETS`.
4. **Meal card:**
   - Protein / Carb / Style (single choice): if ≤ 6 items, show slim inline pills; otherwise show one field-style button with the current value ("Chicken breast ▾") that opens the picker.
   - Dressings / cold / hot veggies (multi): selected items as slim removable pills + a "Choose…" button opening the picker when the list has more than ~8 items.
   - Servings stepper keeps 44 px tap targets but uses the shared sizes.
   - Collapsed meal summary shows title, servings and cooked state on one line where possible.
5. Ingredient type filter row and sort bars use the same slim style (they already scroll horizontally).

### Tasks

- [x] Shared control CSS and the pseudo-element tap area.
- [x] Type and Unit selects in the editor (`openIngredient`, `onIngFormClick`, `saveIngredient`: replace the `#ft` hidden input and `#unitSelector` pills; keep `#fuText` for custom units).
- [x] `js/picker.js` + rendering hooks in `mealCard()` and `onMealsClick()`; add to `ASSETS`.
- [x] New i18n keys in **both** languages (picker title, search placeholder, done, none found, "Choose…").
- [ ] Remove unused `.selectorGroup` wrap rules if nothing else uses them.

### Acceptance

- Protein, Carb and Style each take at most two lines at 360 px with 8 ingredients; with 20 ingredients they collapse to a single field plus picker.
- Every control can be tapped reliably with a thumb (judge on the phone; no overlapping tap areas).
- The ingredient editor no longer shows the 19-pill wall; Type and Unit work with a screen reader (native select).
- Selecting, de-selecting and saving a meal still behaves exactly as before (`data-pick` and `data-t` handlers, or their replacements; names are still stored as strings).
- EN and ES both complete; 320 px layout intact.

## 1C – Android behavior and install polish

### Tasks

- [x] **Back gesture and button.** Keep a small stack of open overlays (menu, sheets, confirm and backup dialogs). On opening one, `history.pushState({overlay:id}, '')`; on `popstate`, close the top overlay. When the UI closes it by X, backdrop or Escape, consume the pushed entry (`history.back()` guarded so it doesn't double-fire). For panes: back on Meals, Pantry or Shopping returns to Planner; back on Planner exits. Implement around `openSheet`/`closeSheets` (dom.js), `openMenu`/`closeMenu` (main.js), `openPane` (ui.js). Native `<dialog>` may already close on platform back in some browsers; verify before adding custom handling.
- [x] **Pull-to-refresh.** Add `overscroll-behavior-y:contain` on `html,body`, so scrolling lists in the installed app doesn't reload the page. Verify on device.
- [x] **Manifest colors.** Make `theme_color` and `background_color` match the default theme (Sunset `#cd623c` / `#fff8ef`), or change the default theme to Sage so it matches the icon. Pick one, and update `index.html`'s `theme-color` to match.
- [x] **Orientation.** Decide whether to keep `portrait-primary` (safe for phones) or switch to `any` so a tablet, foldable or kitchen stand can use landscape. If `any`, check the 820 px `main` column.
- [ ] Optional: first-run theme follows system dark mode (`matchMedia('(prefers-color-scheme: dark)')` → Espresso or Slate when no saved theme). Touches the `migrate()` default; keep it outside `logic.js` if it needs `window`. (Also listed in S3 3D; do it in one place only.)
- [ ] Optional: replace emoji nav icons with inline SVG for consistent rendering across Android vendors.

### Acceptance

- Open menu → back closes the menu, not the app. Open a sheet → back closes the sheet. Open Pantry → back → Planner → back → the app closes.
- Open a sheet, close it with ×, then press back: the app does not need two presses.
- Pulling down in a long Pantry list does not refresh the page.
- Cold start of the installed app shows a splash that matches the opening theme.

---

## Tests

No logic changes are planned, so `node --test` should stay green unchanged. If you add a pure helper (for example the overlay stack), put it in `logic.js` or a new pure module and add a unit test.

## Manual verification matrix (Android)

| Axis | Values |
|---|---|
| Width | 320 (DevTools), 360×800, 412×915 |
| Panes | Planner · Meals (collapsed and expanded) · Pantry · Shopping · Ingredients · Help · menu · editor sheet · theme sheet · saved-recipes sheet |
| Themes | Sunset · Espresso · Sage · Ocean · Berry · Slate · custom light · custom dark |
| Language | EN · ES (long Spanish words in nav labels and buttons) |
| System font size | Default · Large |
| Install | Reinstall or refresh the installed app after the change (network-first, so it updates on the next online open) |

## Release steps

- [x] `node --test` passes.
- [x] New files in `ASSETS` (`js/picker.js`, anything else new).
- [x] `README.md`: release entry (suggested **8.1.0**) listing what changed; update the "Structure" list if you added a module.
- [x] `docs/ARCHITECTURE.html`: mention `picker.js` in the layout and dependency list.
- [x] `node tools/build-source-bundle.mjs` **last**.
- [ ] Commit and push; reopen the installed app online once, then offline.

## Session log (fill in)

| Date | Checkpoint | What was done | Decisions | Open items |
|---|---|---|---|---|
| 2026-12-07 | 1A Type scale and CSS cleanup | Type tokens `--fs-1…5` in `app.css`; root `html{font-size:100%}`; body and buttons use tokens; every `font-size` is a token except the root `100%`. Shared control CSS (pills, toggles, chips, sort buttons) moved into `app.css` in this pass. Dead CSS removed (`.top`, `.tabs`, `.tab`, `.stockrow`, `.pkg`, `.pkggrid`, `.pkgrow`, `.essential`, `.serve`, `.meal-toggle`, `.pill`, `.active-green`, `.mobileConverted`, `.langBtn`, `.sortCard`). The three overlay blocks in `mobile.css` merged into labeled sections. `!important` removed except `.hide` and the disabled-control rule. Bottom nav labels 12 px, icons 20 px. | Kept `.stocklow` (S3). Kept `.selectorGroup` (still used). Schedule grid uses the later override (54 px + minmax 68 px). | Re-check all six presets and both custom themes in a browser. Screenshots at 360×800 not taken (no device or preview server available). Android Font size = Large not checked. |
| 2026-12-07 | 1B Compact controls and picker | Shared slim pills (36 px visible, 44 px tap area via `::after`, 8 px gaps). New `js/picker.js` (`openPicker`, `#pickerSheet`, search above 8 items, Done, optional `onNew`). Meal fields: single choice shows pills up to 6 items, then a "Choose… ▾" field; multi choice shows selected pills plus "Choose…" above 8 items. Ingredient editor: Type and Unit are native selects; Unit grouped (weight, volume, count, other) with "Custom…" revealing the text field. New i18n keys in EN and ES. `picker.js` added to `ASSETS`. | Thresholds 6 (single) and 8 (multi). Picker reused by S2 2C via `onNew`. Single choice: tapping the chosen item clears it (as the old pills did). | Not checked on a phone. Tap reliability and 320 px EN/ES layout still to verify. |
| 2026-12-07 | 1C Android behavior | New `js/nav.js`: one history entry per open overlay (menu, sheets, picker) and one for the sub-pane. Back closes the top overlay, then returns to Planner, then leaves. UI closes give the entry back, so no extra press. Dialogs (confirm, backup) left to the browser. Pull-to-refresh contained with `overscroll-behavior-y:contain`. Manifest `theme_color` `#cd623c` and `background_color` `#fff8ef` (Sunset default). | Orientation kept at `portrait-primary` (landscape layouts not verified). Manifest follows the default theme only (it cannot follow the user's choice). | Back behavior and pull-to-refresh need a run on the installed Android app. Not done: first-run dark-mode default (optional), inline SVG nav icons (optional). |
| 2026-12-07 | Release | `node --test`: 20 pass, 0 fail (before and after each checkpoint). README 8.1.0 entry. `docs/ARCHITECTURE.html` lists `nav.js` and `picker.js`. Bundle rebuilt last. | Version 8.1.0. | Commit and push not done (folder is not a git repo). Device checks in the manual matrix still to run. |
