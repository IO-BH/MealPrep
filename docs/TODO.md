# MealPrep – TODO

Last updated: 2026-12-08 · Primary device: **Android (installed from Chrome)** · Baseline: README release **8.0.0**, code snapshot of 2026-10-26.

This file is the master list. Work is grouped into **six sessions** that each touch one area of the code, so one chat can finish one session without re-learning the whole project. Each session has its own handoff in `docs/handoffs/`, and every handoff is self-contained: attach the bundle, paste the opening prompt, and go.

Shipping (commit, push, GitHub Pages, restoring your backup, LICENSE, `.gitignore`) is handled by the owner and is **not tracked here**.

---

## How to run a session

1. Run `node tools/build-source-bundle.mjs` so `docs/MealPrep_SourceBundle.html` is current.
2. Open a new chat. Attach **that bundle** and **the handoff** for the session.
3. Paste the "Opening prompt" from the top of the handoff.
4. Work checkpoint by checkpoint. Every checkpoint ends with the app working and `node --test` green, so you can stop after any of them.
5. At the end: fill in the handoff's **Session log**, tick the boxes below, add the release entry to `README.md`, rebuild the bundle (last), commit and push.

---

## Status

| Session | Area | Handoff | Size | Depends on | Status |
|---|---|---|---|---|---|
| **S1** | Mobile UI: type scale, compact controls, picker, Android behavior | [S1-mobile-ui.md](handoffs/S1-mobile-ui.md) | Medium | – | ☑ |
| **S2** | Ingredients, purchasing and stores: package model, best-by, editor, create-in-context, voice and barcode, stores | [S2-ingredients-purchasing.md](handoffs/S2-ingredients-purchasing.md) | Large (split into 2A–2D) | S1 recommended | ☐ |
| **S3** | Week workflow, data safety (share and restore, export), hardening | [S3-workflow-hardening.md](handoffs/S3-workflow-hardening.md) | Medium–large | none hard; 3A low-stock uses S2 package model if present | ☑ |
| **S4** | Mobile interactions and UI polish: gestures, quick add, search, undo, states | [S4-mobile-interactions.md](handoffs/S4-mobile-interactions.md) | Medium | S1 (picker, sheets); S3 3A (undo toast) | ☑ |
| **S5** | Smart pantry and planning: best-by use, waste log, planning intelligence | [S5-smart-pantry-planning.md](handoffs/S5-smart-pantry-planning.md) | Medium–large (split into 5A–5B) | S2 (best-by), S3 (week workflow) | ☐ |
| **S6** | Offline laptop editor: standalone HTML that edits a backup JSON | [S6-laptop-editor.md](handoffs/S6-laptop-editor.md) | Medium | S2 data model v2 settled; can run in parallel with S4–S5 | ☐ |

Suggested order: **S1 → S2 → S3 → S4 → S5 → S6**. S6 can start as soon as S2 2A is done, because it is a separate tool and does not change the app screens.

**Why six sessions:** S1 is mostly CSS and S4 is mostly behavior, so they stay separate to keep each one small. S2 is split by checkpoint because the package model and the UI depend on each other. S6 is a separate file in `tools/`, so it can be finished without touching the app.

---

## S1 – Mobile UI (Android first)

Your points covered: **font sizes differ between screens**, **bottom menu is tiny**, **buttons look tall and chubby**, "consider a mobile-friendly approach".

- [x] **1A Type scale and CSS cleanup**
  - [x] One type scale (tokens), minimum 12 px, no stray `rem` literals
  - [x] Root size respects the Android text-size setting (today it is a fixed `15px`)
  - [x] Bottom navigation labels and icons readable
  - [x] Delete dead CSS; merge the three "Overlay and interaction rules" blocks; remove `!important` fights
- [x] **1B Compact controls and picker**
  - [x] One shared slim style for selector pills, toggles and chips (visible ~36 px, tap area stays ≥ 44 px)
  - [x] Ingredient editor: **Type** and **Unit** become native selects instead of 9 + 10 pills
  - [x] Reusable searchable picker sheet for long lists (Protein/Carb/Style, veggies, dressings)
  - [x] Slimmer meal cards
- [x] **1C Android behavior**
  - [x] Back button/gesture closes sheet, menu or dialog first, then returns to Planner, instead of leaving the app
  - [x] Stop accidental pull-to-refresh while scrolling
  - [x] Manifest colors match the default theme (splash screen)
  - [x] Decide on orientation lock

## S2 – Ingredients, purchasing and stores

Your points covered: **ingredient vs purchase size is "incredibly basic"**, **add ingredients from the meal creation menu**, **no starter data on a new install**, **older data should upgrade when you edit an ingredient**, plus the new **best-by date**, **voice entry** and **barcode scan** ideas.

- [ ] **2A Model and logic (no UI)**
  - [x] i18n parity test (en and es have identical keys), so new text can't be forgotten
  - [x] Package v2: own unit, preferred flag, store (optional)
  - [x] Unit conversion (weight, volume) plus "1 breast ≈ 200 g" style conversion on the ingredient
  - [x] `choosePacks`, pantry step and receive-purchases use converted sizes
  - [x] Optional **best-by date** on the ingredient's stock (`bestBy`, one date, the earliest); additive field only
  - [x] Optional **barcode** on a package (`barcode`, string); additive field only
  - [x] Old data keeps working untouched; it upgrades when the ingredient is edited and saved
  - [x] Changing an ingredient's unit pins old package units and offers to convert stock
  - [ ] Document the final data model v2 in `ARCHITECTURE.html` (S6 depends on it)
- [x] **2B Editor, pantry and shopping UI**
  - [x] Package cards (name, size, unit, preferred, live "= 2.5 breasts" preview, warnings)
  - [x] Pantry shows stock in units and packs; stepper uses the preferred pack
  - [x] Best-by field in the pantry row; past-due and "soon" marked
  - [x] Shopping rows show pack text with sizes; unusable packages flagged
  - [x] **Off-list quick add** at the bottom of Shopping for one-off items (`extras[]`, cleared by "Start new week")
  - [x] Fix: a **Style** can't get sub-ingredients in the editor today (Parent list shows Dressings only)
- [x] **2C Create in context, input helpers and first run**
  - [x] "+ New" inside every meal picker, type preset, new ingredient auto-selected in the meal
  - [x] Quick-add form (name, type, amount, unit) with the rest under "More"
  - [x] **Voice entry** in the quick-add form: mic button (Web Speech API, hidden where unsupported) turns "add two pounds of chicken thighs" into name, amount and unit. The parser is a pure function in `logic.js` with tests. The result is always shown for confirmation before saving.
  - [x] **Barcode scan** in the package editor and quick-add (`BarcodeDetector`, hidden where unsupported). A scanned code is linked to an ingredient and package the first time, then recognized locally. No external lookup in this session.
  - [x] Empty-state welcome: Load sample pantry · Restore backup · Add my own
- [x] **2D Stretch: stores, prices and in-store shopping**
  - [x] Store per package; shopping grouped by store
  - [x] Shopping total (prices optional)
  - [x] **In-store mode:** big checkboxes, one store at a time, categories in your own order (arrows to reorder, saved per store)

## S3 – Week workflow, data safety, hardening

- [x] **3A Cooking and week workflow**
  - [x] Cooking records what it deducted; **Mark as not cooked restores stock**; Undo toast after cooking
  - [x] Low-stock threshold per ingredient, "Low" flag and restock lines in Shopping
  - [x] "Start new week" (drops cooked meals, clears ticks, clears off-list extras)
- [x] **3B Data safety, share and restore**
  - [x] "Last backup" date, gentle reminder
  - [x] **Share backup** through the Android share sheet (phone ↔ PC transfer)
  - [x] **Open a backup with MealPrep:** manifest `share_target` so an installed app can receive a backup JSON from the share sheet or a file picker (Android Chrome, installed app only; the normal file picker stays as the fallback)
  - [x] **Restore preview shows a summary of changes:** counts of meals, ingredients, pantry and plan that will be added, changed or removed, before anything is replaced
  - [x] **Restore as merge or replace:** merge adds new items and updates matching ones (by id or name); replace stays the default
  - [x] **Export:** CSV of the shopping list and of the pantry; print stylesheet for a paper shopping list
  - [x] "Update available – Reload" toast
  - [x] Service worker: limit cache cleanup to `mealprep-*` caches (shared `io-bh.github.io` origin); don't cache partial (206) responses
- [x] **3C Quality**
  - [x] Sheets as proper dialogs (role, label, focus in/out, Tab trap)
  - [x] Meal auto-names translated (today "Rice Bowl", "Wraps" and four ingredient names are hard-coded English)
  - [x] Tests for `state.js` load/save/unreadable path
  - [x] GitHub Actions workflow running `node --test`
- [x] **3D Optional Android niceties** (launcher shortcuts · keep screen on while shopping or cooking · follow system dark mode on first run)

## S4 – Mobile interactions and UI polish

Medium. Mostly `ui.js` and CSS, on top of the S1 picker and sheets. Every gesture gets a button alternative, so nothing depends on swiping alone.

- [x] **4A Gestures and quick actions**
  - [x] Swipe a shopping row to check it off; swipe a pantry row to change stock; swipe a meal card to cook or remove it (each with undo)
  - [x] Floating **+** above the bottom nav for quick add (meal, ingredient or shopping item), reachable by thumb
  - [x] Long-press menu for meals, ingredients and shopping rows (same actions as the buttons)
  - [x] Haptic tick on check-off, cook and save (`navigator.vibrate`, guarded)
- [x] **4B Search and input**
  - [x] Search icon in the top bar: one search across meals, saved recipes, ingredients and pantry, results grouped by type
  - [x] Quantity fields use `inputmode="decimal"`; `enterkeyhint="next"` moves between fields
- [x] **4C Feedback, states and consistency**
  - [x] Undo toast for destructive actions; replace confirmation dialogs where undo is enough (keep dialogs for delete-all and restore)
  - [x] Empty states show one clear next step on every screen
  - [x] Save and backup status line: "Saved on this device · last backup 3 Dec"
  - [x] One bottom-sheet pattern for pickers, editors and confirmations
  - [x] Honor `prefers-reduced-motion` and the system font size
- [ ] **4D Acceptance**
  - [ ] Each gesture has a visible button alternative
  - [ ] Checked at 320 px and 360×800 in EN and ES
  - [ ] Undo works for every action that offers it

## S5 – Smart pantry and planning

Medium to large. Depends on S2 (best-by) and S3 (week workflow). Logic is pure and goes in `logic.js` with tests.

- [ ] **5A Use it before it goes off**
  - [ ] "Use soon" strip on the Planner, listing ingredients with a best-by date in the next few days
  - [ ] Pantry sorted by soonest best-by when chosen
  - [ ] **Use what you have:** rank saved recipes by how many soon-to-expire pantry items they use
  - [ ] **Waste log:** discard an item with a quantity and a reason; a monthly summary on the Pantry screen
- [ ] **5B Planning intelligence**
  - [ ] **Variety warnings:** flag when the same protein or style repeats more than a set number of times in a week (threshold in settings)
  - [ ] **Copy last week** and **saved weekly templates** (save, apply, rename, delete)
  - [ ] **Surprise me:** fill empty slots from favorites and recent recipes, respecting the variety threshold; never overwrites a planned meal
  - [ ] **Cooking history:** "last cooked" and "times cooked" on each saved recipe; a most-cooked list
- [ ] **5C Optional: leftovers and freezer**
  - [ ] Portions left on a cooked meal
  - [ ] Freeze date on a portion; "thaw for tomorrow" suggestion on the Planner
  - [ ] Only start this after 5A and 5B are done

## S6 – Offline laptop editor

Medium. A standalone, offline HTML file for editing a backup on a laptop, then restoring it on the phone. It adds the fields that are awkward to type on a phone (best-by, barcode, store, nutrition later) without changing the app's screens.

- [ ] **6A Build**
  - [ ] `tools/build-editor.mjs` produces one self-contained HTML file (for example `docs/MealPrep_Editor.html`) with no network requests and no dependencies
  - [ ] The build **inlines `logic.js`** (validation, migration, `parseBackup`), so the rules are not copied and can't drift
  - [ ] Open a backup by file picker or drag and drop; the file is read locally and never uploaded
- [ ] **6B Edit**
  - [ ] Tables and forms for ingredients (with packages, best-by, barcode, store), meals, saved recipes, weekly defaults and the week plan
  - [ ] Only edits fields the editor knows; **unknown fields are preserved** on export, so newer backups aren't damaged
  - [ ] Validation messages before export (duplicate names, missing package sizes), using the same checks as the app
- [ ] **6C Export and round trip**
  - [ ] Export a `MealPrepPlanner_YYYY-MM-DD.json` in the same envelope the app writes
  - [ ] Restore it in the app through the S3 restore preview
  - [ ] Test: backup → editor → export gives the same data, apart from the edits
- [ ] **6D Acceptance**
  - [ ] Works offline after the file is opened (check with DevTools, no network requests)
  - [ ] Opens in Chrome and Edge on Windows

---

## Backlog (not scheduled)

- **Nutrition or calories per ingredient** (kept here until the data model has settled; probably a later session)
- Recipe import from text or URL
- Weekly history / archive of past weeks
- Replace emoji nav icons with inline SVG (emoji look different per Android vendor)
- Move the sample pantry out of code into a downloadable JSON
- Browser smoke test (Playwright) – only if you accept a dev dependency

## Decisions already made

| Topic | Decision |
|---|---|
| Hosting | Public repo and GitHub Pages; app data stays in each browser |
| Folder name | `docs/` (lowercase) to match the existing folder, README, service worker and bundle builder. Git and Pages are case-sensitive |
| Old backups | Never rewritten on restore. New package and ingredient fields (`bestBy`, `barcode`, `store`, `extras`) are optional; an ingredient upgrades when you open it and save it |
| Version numbers | Only in `README.md` release history. Suggested: S1 → 8.1.0, S2 → 8.2.0, S3 → 8.3.0, S4 → 8.4.0, S5 → 8.5.0. S6 → 8.6.0 when the editor ships |
| Tests | Keep `node --test` with no dependencies. A browser test is optional and would add a dev dependency (see backlog) |
| Notifications and reminders | Not planned. They need a push server, and the app has none |
| Cloud sync | Not planned. Share and restore (S3 3B) is the supported way to move data between devices |
| Cooking steps and timers | Not planned. Cooking stays a single tap that deducts stock and marks the meal cooked |
| Voice and barcode | Input helpers only, optional, hidden where the browser lacks support. No external lookup services |
| Editor tool | Built from `logic.js` by a build script, never a second copy of the rules |
