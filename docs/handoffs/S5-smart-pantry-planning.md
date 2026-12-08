# Handoff S5 – Smart pantry and planning

Target release (suggested): **8.5.0** · Primary device: **Android** · Size: medium to large, split into checkpoints 5A and 5B, plus the optional 5C · Depends on: **S2** (`bestBy`, package model), **S3** (`usage`, week workflow, `startNewWeek`), **S4** (search for the "use what you have" result list, undo) · Unlocks: nothing; it is a leaf session.

## Opening prompt (paste into the new chat)

> I'm working on MealPrep (attached `MealPrep_SourceBundle.html`). Follow `docs/handoffs/S5-smart-pantry-planning.md`. Start with checkpoint 5A. Keep every rule in `logic.js` as a pure function with tests. Use the field names in the data-model registry in `docs/handoffs/S2-ingredients-purchasing.md`. Add all new text in both languages, and keep `node --test` green.

## Goal

Use the pantry before it goes off and waste less. Make the weekly plan smarter: warn about repeats, reuse last week, and suggest meals from favorites. Everything runs on the device, with no server and no nutrition data.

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

Baseline: code snapshot of **2026-10-26** (README 8.0.0). This session comes after S1–S4, so **re-read** `logic.js`, `state.js`, `ui.js` and the week-related code before editing.

## Verified facts (from the snapshot, to re-check)

- Data today: `plan[]` holds meals; `matrix` is `{Mon:{Lunch,Dinner,Snack}, …}` and records which slots are active. `saved[]` holds saved recipes with `favorite`, `defaultServings`, `recent` (ids, in `S.recent`).
- **Check before writing variety rules:** confirm how a `plan` meal is tied to a day and a slot (a meal field, or the position in `plan`). The variety rule counts repeats per week, so it needs this mapping. Write the mapping down in the session log.
- `requirementsFor()` and `activeMeals()` (both in `logic.js`) decide which meals count toward shopping and cooking. "Use what you have" and "use soon" must use the same helpers, so they agree with shopping.
- `applyCook` and `usage` (S3 3A): cooking deducts per meal and records what it took. Waste and cook history must not double-count that.
- `savedFilterCandidates` and `filterSaved` (in `logic.js`) already rank saved recipes for the "Recent" and filter views. Reuse them for the new ranking where it fits.
- `distributePortions` spreads a weekly portion target across uncooked meals (README 7.0.0).

## Scope

**In:** `logic.js` (use-soon, waste, variety, templates, surprise, history), `ui.js` (Planner strip, Pantry sort and waste log, template menu, variety chips, surprise button, saved-recipe history line), `state.js` (new top-level fields only: `waste`, `templates`, `settings`), `i18n.js`, CSS, tests, and the optional 5C leftovers and freezer.
**Out:** best-by display and the package model (S2), usage and undo (S3), search and gestures (S4), the laptop editor (S6), nutrition (backlog).

## Data-model additions (from the registry in S2)

```text
state.waste     = [{ id, ingredientId, qty, unit, reason, date }]   // reason: 'expired' | 'spoiled' | 'left-over' | 'other'
state.templates = [{ id, name, matrix, plan }]                        // plan stores meal snapshots without ids or cook state
state.settings  = { varietyMax: 2 }                                   // default 2 repeats of the same protein or style per week
state.lastWeek  = [meal snapshot]                                     // last week's meals, for copy last week
saved.lastCooked, saved.cookCount                                     // cooking history on saved recipes
```

Rules: these are additive. `migrate`, `buildBackup` and `parseBackup` must handle them, with tests. A template never stores `usage`, `cooked` or `open`.

---

## 5A – Use it before it goes off

### "Use soon" strip and pantry order

- **Use-soon list:** pure `useSoon(S, today, days = 3)` in `logic.js` returns ingredients with `bestBy` between today and `today + days`, plus those already expired. Sorted by date, then name.
- **Planner strip:** a row above the week grid ("Use soon: Chicken breast (2 days) · Spinach (expired)"). Tap opens the ingredient editor. Hidden when empty.
- **Pantry sort:** a new sort option "Best by" (soonest first, items without a date last). Reuse the existing sort bar.

### "Use what you have"

- Pure `suggestFromPantry(S, today)` in `logic.js`: rank saved recipes by how many **soon-to-expire** ingredients they use (requirements from `requirementsFor` for each saved recipe, so sub-ingredients count). Break ties by stock on hand, then by name. Recipes that use none of them are not listed.
- A section at the top of **Saved recipes** ("Use what's expiring") with the top 5. Each row shows the matched ingredients ("uses Chicken breast, Spinach") and an **Add to week** button that uses the existing `addSavedToPlan`.
- Empty when nothing is expiring: the section is hidden, not an empty box.

### Waste log

- **Discard** on an ingredient (Pantry row, and in the ingredient editor under More): ask for a quantity (default: the whole stock), a reason (expired, spoiled, left over, other) and then set stock down by that amount. The amount is recorded in `waste`.
- Pure `recordWaste(S, ingredientId, qty, reason, today)` in `logic.js`. It clamps stock at 0 and returns the entry. Unit-test clamping and the unknown-ingredient case.
- **Monthly summary** on the Pantry screen (a collapsible "Waste this month"): total count and quantity per ingredient, most wasted first. Pure `wasteSummary(waste, monthStart)`, unit-tested.
- Undo for "Discard" (S4 snapshot helper) so a mis-tap is recoverable.

### Tasks (5A)

- [x] `useSoon`, `suggestFromPantry`, `recordWaste`, `wasteSummary`, with tests.
- [x] Planner strip; Pantry "Best by" sort; the Discard action and its sheet.
- [x] "Use what's expiring" section in Saved recipes; **Add to week** wiring.
- [x] Waste summary on the Pantry screen.
- [x] i18n (EN and ES), HELP.

### Tests (5A)

- `useSoon`: empty, expired, exact boundary (today and `today + days`), undated items excluded.
- `suggestFromPantry`: sub-ingredients counted, no match excluded, tie-break order.
- `recordWaste`: stock clamps at 0, entry shape, unknown ingredient returns `null`.
- `wasteSummary`: month boundaries, totals per ingredient.

### Acceptance (5A)

- An ingredient with a best-by two days away shows in the Planner strip; tapping it opens the editor.
- Saved recipes lists a recipe that uses an expiring ingredient, and Add to week puts it on the plan.
- Discarding 200 g of an item with 500 g stock leaves 300 g and shows in the monthly waste summary. Undo restores the stock and removes the entry.

---

## 5B – Planning intelligence

### Variety warnings

- Pure `varietyWarnings(S, varietyMax)` in `logic.js`: counts how often each **protein** and each **style** appears in the active week and returns the ones above the threshold, with the meal slots that use them.
- Show a chip on the Planner ("Chicken breast appears 3 times this week") that opens the week grid with those slots highlighted. No warning blocks adding a meal; it only informs.
- Threshold in settings (`S.settings.varietyMax`, default 2, range 1–7). Settings live in the menu.

### Copy last week and templates

- **Copy last week:** copies the previous week's **meal snapshots** into the current week's empty slots, with new ids and no cooked or usage state. Needs `S.lastWeek`. `startNewWeek` (S3) does not store it today, so this session changes `startNewWeek` to save the week's meal snapshots into `S.lastWeek` before it clears them. Add a test for that.
- **Templates:** "Save this week as a template" (name, matrix and plan snapshots), "Apply template" (fills empty slots only, never overwrites a planned meal), rename, delete. A template is a list of meal snapshots, not references, so deleting a saved recipe doesn't break it.

### Surprise me

- A **Surprise me** button fills empty active slots from favorites first, then recent saved recipes, then the rest. It respects `varietyMax`: a candidate is skipped if adding it would push its protein or style over the limit.
- Pure `surprisePlan(S, rng, varietyMax)` in `logic.js` takes an injectable `rng` (default `Math.random`), so tests are deterministic. It never overwrites a planned meal. It returns the list of additions, so the UI can show "Added 4 meals" and an **Undo**.

### Cooking history

- Each saved recipe shows "Last cooked 3 weeks ago · cooked 5 times", derived from `cooked` meals and dates (store `lastCooked` ISO date and `cookCount` on the saved recipe when a cook happens; additive, documented in the registry, stripped from duplicates the same way as `usage`).
- A **Most cooked** list at the top of Saved recipes (top 5 by `cookCount`).
- Pure `cookHistoryLine(recipe, today, lang)` in `logic.js`, unit-tested for "never", "today", "1 week ago" and plurals in EN and ES.

### Tasks (5B)

- [x] `varietyWarnings`, `S.settings`, Planner chip and week highlight, settings control.
- [x] `S.lastWeek`, Copy last week, templates (save, apply, rename, delete).
- [x] `surprisePlan` with the Undo result.
- [x] `lastCooked`, `cookCount`, `cookHistoryLine`, "Most cooked".
- [x] i18n (EN and ES), HELP.

### Tests (5B)

- `varietyWarnings`: counts per protein and style, threshold equal (no warning) vs over, slots listed.
- `surprisePlan`: never overwrites, respects `varietyMax`, deterministic with a seeded `rng`, returns additions for Undo.
- Templates: apply fills only empty slots; the snapshot has no `usage`, `cooked` or `open`; deleting the source recipe leaves the template intact.
- `cookHistoryLine` across the boundaries and both languages.
- `copyLastWeek`: new ids, no cook state.

### Acceptance (5B)

- Three meals with chicken in one week shows the warning chip for a threshold of 2. Changing the threshold to 3 removes it.
- Surprise me fills four empty slots, respects variety, and Undo removes exactly those four.
- Save this week as a template, start a new week, apply the template: the same meals return with no cooked state.
- A recipe cooked twice shows "cooked 2 times" and appears in Most cooked.

---

## 5C – Optional: leftovers and freezer

Start only after 5A and 5B are done. The design is not final, so settle these decisions first:

- Portions: a cooked meal records `portionsLeft` (default: servings minus eaten, with a simple "ate it" action). A "Leftovers" line on the Planner.
- Freezing: a portion can be frozen with a date (`frozen` list on the meal). A "Thaw for tomorrow" suggestion lists frozen portions older than 2 days, for the next day in the week.
- Freezer shelf life is a simple per-item setting (default 90 days); show "use by" from the freeze date, but never claim food safety guidance. Keep a note in the UI that frozen food guidance comes from the packaging.
- Tests for each pure helper, and i18n in both languages.

## Verification (Android)

| Check | How |
|---|---|
| Use soon | Set best-by dates in the editor; check the Planner strip and sort |
| Waste | Discard part of an item; check stock, summary and Undo |
| Variety | Three repeats in a week; change the threshold |
| Templates | Save, start a new week, apply |
| Surprise | Surprise on a partly planned week; Undo |
| History | Cook a recipe twice; check the line and Most cooked |
| Language | EN and ES; plurals and dates |
| Offline | Reopen offline after one online visit |

## Release steps

- [x] `node --test` passes (new tests for every helper).
- [x] New files in `ASSETS` if any.
- [x] `README.md`: release entry (suggested **8.5.0**): use-soon strip, use what you have, waste log, variety warnings, copy last week, templates, surprise me, cooking history (and leftovers if 5C is done).
- [x] `docs/ARCHITECTURE.html`: data-model additions (`waste`, `templates`, `settings`, `lastWeek`, `lastCooked`, `cookCount`), calculation notes for the new helpers.
- [x] `docs/HELP.html`: each new feature in plain language.
- [x] `node tools/build-source-bundle.mjs` **last**.
- [ ] Commit and push; reopen the installed app online once, then offline.

## Session log (fill in)

| Date | Checkpoint | What was done | Decisions | Open items |
|---|---|---|---|---|
| 2026-12-08 | 5A, 5B (5C not started) | Pure rules and tests in logic.js; UI in index.html, ui.js, app.css; EN/ES keys; README 8.5.0, ARCHITECTURE, HELP. Checked in the browser at 375 and 320 px (EN and ES): strip, chips, discard, Undo, surprise, copy last week, templates, cook history. | Plan has no day or slot per meal: variety counts the whole plan, the chip highlights Meals (not grid slots), "room" = active portions minus open meals. Templates also restore the schedule matrix. Discard default reason is expired when the date has passed, else other. Wipe clears waste. | Commit and push not done (folder is not a git repo). 5C (leftovers, freezer) not started: design open. Not run on a real Android device. Another editor changed js/ui.js (pill selectors) and css/mobile.css during this session; those changes were left as they were. |
