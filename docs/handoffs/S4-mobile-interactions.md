# Handoff S4 – Mobile interactions and UI polish

Target release (suggested): **8.4.0** · Primary device: **Android, installed PWA** · Size: medium · Mostly `ui.js` behavior and CSS · Depends on: **S1** (picker, shared controls, back stack) and **S3 3A** (the undo toast with an action, and `S.lastBackup` from S3 3B for the status line).

## Opening prompt (paste into the new chat)

> I'm working on MealPrep (attached `MealPrep_SourceBundle.html`). Follow `docs/handoffs/S4-mobile-interactions.md`. Start with checkpoint 4A. Every gesture must have a button alternative. Keep the business rules in `logic.js` with tests, add all new text in both languages, and keep `node --test` green.

## Goal

Make the daily use of the app feel fast and native on a phone: act on rows with a swipe, add things with one thumb, find anything with one search, undo mistakes instead of confirming them, and see at a glance whether data is saved and backed up. Nothing depends on a gesture alone.

## Project context (same in every handoff)

MealPrep is an offline-first installable PWA: vanilla JS ES modules, no build step, no dependencies. Data is in `localStorage` (`mealprep.state`). Hosted on GitHub Pages (public). Main device: Android.

```text
index.html · manifest.webmanifest · service-worker.js
css/app.css  css/themes.css  css/mobile.css
js/logic.js (pure rules) · state.js · i18n.js · dom.js · theme.js · ui.js · main.js · picker.js (S1) · starter.js (S2)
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

Baseline: code snapshot of **2026-10-26** (README 8.0.0). This session comes after S1–S3, so **re-read** `ui.js`, `dom.js`, `main.js`, `logic.js` and the CSS before editing. Line numbers and names below come from the snapshot and may have moved.

## Verified facts (from the snapshot, to re-check)

- Renderers in `ui.js`: `renderWeek`, `mealCard`, `renderMeals`, `onMealsClick`, `mealAction`, `renderSaved`, `onSavedClick`, `renderPantry`, `onPantryClick`, `cookMeals`, `renderShopping`, `onShoppingChange`, `renderEssentials`, `renderIngredients`. Shopping rows are delegated `[data-buy]` checkboxes; pantry rows use `[data-stock-minus]` and `[data-stock-plus]` with `setPantryStock`.
- Panes switch with `openPane()`. The bottom nav is shown and hidden by the sheets (README 6.0.0).
- Confirm dialogs (`confirmDo`) are used for destructive actions today, for example "Delete all ingredients" and "Mark as not cooked".
- Toasts (`toast` in `dom.js`) use `role="status"` and `aria-live`. S3 3A gives them an optional action button.
- The top bar has a burger button (`#burger`), a title (`#topTitle`) and the menu (`#menu`). Search does not exist yet.
- Empty states are plain text (`meals.noneOfType`, `shop.empty`), with no next step.
- S3 3B adds `S.lastBackup`, and the menu shows it. S4 reuses it for the status line.

## Scope

**In:** `ui.js` (gestures, quick add, search rendering, undo wiring, empty states), `dom.js` (toast and sheet pattern), `index.html` (quick-add button and search in the top bar), `css/*` for the new controls, `i18n.js`, pure helpers in `logic.js` (search ranking, quick-add targets), tests.
**Out:** the type scale and control sizes (S1), data-model changes (S2), backup and restore (S3), planning and waste (S5), the laptop editor (S6).

---

## 4A – Gestures and quick actions

### Tasks

- [x] **Swipe a shopping row** to check it off (right swipe) and back. It uses the same `onShoppingChange` path as the checkbox, so there is only one implementation. Threshold about 60 px, vertical scroll wins if the movement is mostly vertical. Undo toast after each change.
- [x] **Swipe a pantry row** to step stock down (left) or up (right) by `pantryStep`. Same function as the ± buttons (`setPantryStock`).
- [x] **Swipe a meal card** to cook (right) or remove from the week (left). Cook uses the existing `cookMeals` path for that meal; remove uses `mealAction`. Both show an undo toast.
- [x] **Floating + button** above the bottom nav, visible on Planner, Meals, Pantry and Shopping. It opens a quick-add sheet with three choices: **Meal**, **Ingredient** (S2 quick-add), **Shopping item** (S2 `extras`). Reachable by thumb and sized as a 56 px target.
- [x] **Long-press menu** (about 500 ms, with `contextmenu` suppressed) on meals, ingredients and shopping rows. The menu lists the same actions as the buttons, so it is never the only route.
- [x] **Haptic tick** on check-off, cook and save: `navigator.vibrate(10)`, guarded by `'vibrate' in navigator`. Put the helper in `dom.js`.
- [x] **Gesture discoverability.** The first time each gesture screen is shown, a one-line hint ("Swipe to check off"). Dismissed for good with a button, stored with the other UI prefs.

### Tests

- Pure helper `swipeAction(dx, dy, threshold)` in `logic.js` returns `'left' | 'right' | null` (test the vertical-wins case, threshold edges and negative numbers).
- A shopping check through the swipe helper gives the same result as the checkbox path.

### Acceptance

- Each gesture has a visible button or menu alternative, and the same change happens either way.
- Pulling down or scrolling vertically on a row does not trigger a swipe.
- Undo restores the row exactly.
- The + button is reachable in one thumb movement on a 412×915 screen.

---

## 4B – Search and input

### Tasks

- [x] **Search icon** in the top bar opens a search sheet (or an inline field on the top bar). One search box covers meals, saved recipes, ingredients and pantry.
- [x] **Results grouped** by type ("Meals", "Saved recipes", "Ingredients", "Pantry"), with a tap that opens the item in the right pane or editor. A result with nothing to show says "No matches" with the same text used by the existing empty states.
- [x] Pure `searchAll(S, query, lang)` in `logic.js` returns grouped results. Match case-insensitively and accent-insensitively (`normalize('NFD')` with the combining marks removed), so "jamon" finds "jamón". Rank exact prefix matches first.
- [x] Input attributes: `inputmode="decimal"` on quantity fields; `enterkeyhint="next"` on text fields that are followed by another field, and `enterkeyhint="done"` on the last one. `autocomplete="off"` on the search field.
- [x] Recent searches (last 5) are kept in `localStorage` under `mealprep.ui` (not in `mealprep.state`, so backups don't carry them).

### Tests

- `searchAll`: empty query, accents, prefix ranking, grouping, no match, a name in Spanish.

### Acceptance

- Typing "pol" finds "Pollo" and "Polenta" in one list, grouped by type.
- Searching for an ingredient opens its editor; searching for a meal opens it in the Meals pane.
- The number keyboard appears for amounts, and Enter moves to the next field.

---

## 4C – Feedback, states and consistency

### Tasks

- [x] **Undo for destructive actions.** Use the S3 toast action for actions where undo is enough: removing a meal from the week, deleting an essential, checking off a shopping row, removing a package, removing an off-list item. Keep confirm dialogs only for delete-all ingredients, restore from backup and start-new-week, because those are hard to reverse. Undo restores the previous state object snapshot taken before the change (one level), so it works for every action without special cases. Put the snapshot helper in `logic.js` and test it.
- [x] **Empty states with one next step** on every screen:
  - Planner: "Add your first meal" (opens the Meals pane with the new-meal form)
  - Meals: "Build a meal from ingredients" (opens quick add)
  - Pantry: "Add ingredients to track stock" (opens quick add)
  - Shopping: "Plan a meal to see what to buy" (opens the Planner)
  - Each button uses the existing S2 "Load sample pantry" path only when no ingredients exist.
- [x] **Save and backup status line** at the top of the Planner and in the menu: "Saved on this device · last backup 3 Dec" (or "no backup yet"). Uses `S.lastBackup` from S3. Shows "Not saved" in the rare case `save()` fails (S3's `save()` warning path).
- [x] **One bottom-sheet pattern** for pickers, editors, quick add and confirmations. One set of classes, one open and close function in `dom.js`, the same header, close button and footer. Use S1's `openPicker` as the base. Sheets keep their S3 3C dialog semantics.
- [x] **Reduced motion and text size.** Honor `prefers-reduced-motion` (no slide or fade animations; the swipe still works without animation). Use the S1 tokens, so the system font size applies.
- [x] **Loading and busy states.** Long actions (the first backup restore, CSV export) show a spinner or "Working…" text and disable their buttons during the action.

### Tests

- `snapshotState` / `restoreSnapshot` (pure, in `logic.js`): restore brings back exactly the previous meals, ingredients, plan, checks and essentials, and nothing else changes.
- Status line helper `saveStatus(lastBackupISO, now, saveOk)` returns one of the three messages (unit-tested).

### Acceptance

- Remove a meal from the week, tap Undo: the meal is back in the same slot.
- Every pane has an empty-state button that leads to the next step.
- The status line shows the real date after an export and "no backup yet" on a fresh install.
- With "Remove animations" on in Android, the sheets open without motion and remain usable.

---

## 4D – Acceptance across the app

- [ ] Each gesture has a button or menu alternative (checked with the gestures turned off in your head: use the buttons only).
- [ ] Checked at 320 px and 360×800 in EN and ES, including long Spanish words in the + menu and the search results.
- [ ] Undo works for every action that offers it, and only for the last action per item.
- [ ] No gesture triggers while a sheet or dialog is open.
- [ ] `node --test` green; the new helpers have tests.

---

## Verification (Android)

| Check | How |
|---|---|
| Swipes | Shopping row check and uncheck; pantry up and down; meal cook and remove; vertical scroll on each |
| Undo | Each undoable action; a second action replaces the first undo |
| Quick add | + button to Meal, Ingredient and Shopping item |
| Search | Accent-free query for an accented word; open each result type |
| Empty states | A fresh install (private window); each pane |
| Motion | Android "Remove animations" on |
| Offline | Reopen offline after one online visit |

## Release steps

- [x] `node --test` passes (102 tests).
- [x] New files in `ASSETS` (`js/gestures.js`).
- [x] `README.md`: release entry (suggested **8.4.0**): swipe actions, quick add, search, undo, empty states, status line, reduced motion, sheet pattern.
- [x] `docs/HELP.html` and in-app Help: swipes, the + button, search, undo, and their button alternatives.
- [x] `docs/ARCHITECTURE.html`: interaction layer (gestures in `ui.js`, sheet pattern in `dom.js`), `mealprep.ui` storage key (UI preferences, not in backups).
- [ ] `node tools/build-source-bundle.mjs` **last**.
- [ ] Commit and push; reopen the installed app online once, then offline.

## Session log (fill in)

| Date | Checkpoint | What was done | Decisions | Open items |
|---|---|---|---|---|
| 2026-12-08 | 4A–4C (all), 4D partly | Gestures in new `js/gestures.js`: swipe shopping, pantry and meal rows; long-press menus on meals, ingredients and shopping rows. + button and quick-add sheet. Search (`searchAll`, recent searches in `mealprep.ui`), grouped results, Enter moves to the next field, numeric keyboards. Undo through snapshot helpers (`snapshotState` / `restoreSnapshot`) for meal removal, weekly defaults, shopping checks and off-list removal. Empty states with one next step. Status line in Planner and menu (`saveStatus`). Shared list sheet (`openActionSheet`), busy text on backup, CSV and restore, reduced-motion rule. Hints until dismissed. New tests in `tests/s4-interactions.test.mjs`. README 8.4.0, HELP, in-app Help, ARCHITECTURE. Browser check at 375 px and 320 px (ES) with synthetic pointer events. | Gesture code in `js/gestures.js`, not `ui.js`. Undo also on the shopping checkbox. Kept confirms for uncook, clear week, ingredient and saved-recipe delete, and cook-all (not in the undo list; hard or unsafe to reverse). Package removal in the editor stays a draft change (Cancel undoes it). Pantry result group lists ingredients with stock. Hints stay until dismissed. `searchAll` takes the automatic-name words as a parameter so logic.js stays language-free. | Device checks still open: real swipes and thresholds, vibration, Enter key, "Remove animations" on Android, 360×800 and 320 px in EN, long Spanish words in the + menu and search, offline reopen. Bundle rebuild and commit/push pending (not a git repo). |
