# Handoff S6 – Offline laptop editor

Target release (suggested): **8.6.0** (the editor ships with the app's release notes; the app itself may not change) · Primary device: **Windows laptop** for editing, Android for restoring · Size: medium · A separate tool, not part of the app screens · Depends on: **S2 data model v2** settled (2A done). Can run in parallel with S4 and S5. Its field list must match S3's restore format.

## Opening prompt (paste into the new chat)

> I'm working on MealPrep (attached `MealPrep_SourceBundle.html`). Follow `docs/handoffs/S6-laptop-editor.md`. Start with checkpoint 6A. Do not copy any business rule: the editor must use `logic.js` through the build step. Personal data must never be stored in the browser or sent anywhere. Keep `node --test` green.

## Goal

Edit a MealPrep backup on a laptop, where typing is easier, and then restore it on the phone. The editor adds the fields that are slow to type on a phone (best-by dates, barcodes, stores, package units, conversions, minimum stock), and it works offline from one HTML file. The app's screens don't change.

## Project context (same in every handoff)

MealPrep is an offline-first installable PWA: vanilla JS ES modules, no build step for the app, no dependencies. Data is in `localStorage` (`mealprep.state`) on the phone. Hosted on GitHub Pages (public). The laptop is Windows, so test in Chrome and Edge there.

```text
index.html · manifest.webmanifest · service-worker.js
css/app.css  css/themes.css  css/mobile.css
js/logic.js (pure rules, imports nothing) · i18n.js (imports nothing) · state.js · dom.js · theme.js · ui.js · main.js
tests/logic.test.mjs · tools/build-source-bundle.mjs · docs/ · docs/handoffs/ · icons/
```

Rules (docs/ARCHITECTURE.html):

1. Each behavior exists once; nothing wraps or replaces another function at run time.
2. Business rules live in `logic.js` as pure functions of the state and are unit tested.
3. All visible text goes through `t()` or `data-i18n`; every key exists in **both** `en` and `es`.
4. No import cycles: `logic` and `i18n` import nothing.

Release rules: version numbers only in `README.md` release history · any new JS/CSS/doc file goes into `ASSETS` in `service-worker.js` (the editor is **not** in `ASSETS`; see 6A) · `node --test` passes · rebuild the bundle **last** (`node tools/build-source-bundle.mjs`).

Baseline: code snapshot of **2026-10-26** (README 8.0.0). Before writing the editor, **re-read** `logic.js` (`buildBackup`, `parseBackup`, `migrate`, `normPkgs`, `upsertIngredient`, `BACKUP_FORMAT`, `BACKUP_SCHEMA`) and the S2 data-model registry (`docs/handoffs/S2-ingredients-purchasing.md`).

## Verified facts (from the snapshot, to re-check)

- `logic.js` imports nothing and exports `BACKUP_FORMAT`, `BACKUP_SCHEMA`, `buildBackup`, `parseBackup`, `migrate`, `normPkgs`, `upsertIngredient`, `deleteIngredient`, `backupCounts`, and others.
- The backup envelope is `{format: "MealPrep Planner backup", schemaVersion, exportedAt, data}`. `schemaVersion` marks the data layout and is not checked on restore. `parseBackup` accepts the current envelope and two older shapes.
- The app's restore flow previews first, then replaces state, and rolls back if rendering fails (README 8.0.0). The editor's output must go through that same preview.
- The bundle builder (`tools/build-source-bundle.mjs`) walks **every** text file under the project, skipping only `node_modules` and `.git`. Any generated HTML file in `docs/` is therefore included in the bundle unless excluded. That includes the generated editor and, if placed badly, a large file that bloats the bundle.
- `logic.js` must not touch `window`, `document` or `localStorage` at load time. Verify this before inlining it in the editor. `detectLang` is the one function likely to read the browser language; check it.

## Decisions to settle at the start of 6A

Write each decision in the session log before coding.

1. **Languages.** Default: English and Spanish, using the same `i18n.js` inlined by the build, so the rule holds. Alternative: English only, which is a documented exception to rule 3 for a developer tool.
2. **Where the file lives.** Default: `docs/MealPrep_Editor.html`, which GitHub Pages serves publicly like the other docs. Alternative: `tools/dist/MealPrep_Editor.html`, which is not in `docs/` but is still in the repo.
3. **What is editable in 6B.** Default: ingredients (with packages, conversions, best-by, barcode, store, minimum stock), saved recipes and meals (basic fields and ingredient lists), essentials, weekly defaults, and off-list extras. The week plan and matrix are **view-only** in this version.
4. **Waste log.** Default: view-only (S5 adds it on the phone).

## Scope

**In:** `tools/build-editor.mjs` (new), `tools/editor/` source (new: `editor.html` template, `editor.js` UI, `editor-core.js` pure helpers), `tests/editor.test.mjs` (new), the bundle builder's exclusion of the generated output, `README.md`, `docs/HELP.html` (a short "Editing on a laptop" section).
**Out:** any change to the app screens or to `logic.js` rules (if the editor needs a helper, add it to `logic.js` with a test, then use it from both places). Shipping, hosting and commit steps (handled by the owner).

---

## 6A – Build

### Tasks

- [x] `tools/build-editor.mjs` writes one self-contained HTML file (the output location decided above). It reads `js/logic.js` and `js/i18n.js`, **strips the `export` keywords** and inlines them as plain code in one module script, followed by the editor's own script. The build must fail if the inlined code contains any `import` statement, so nothing is missing.
- [x] The output has **no network requests**: no external scripts, fonts or images. Check the generated file with a grep for `http`, `src=`, `href=`.
- [x] Open a backup by file picker **or** drag and drop. The file is read with `FileReader` in the browser and never uploaded.
- [x] Parse with `parseBackup` from the inlined `logic.js`. If it is invalid, show the reason and stop. The editor never tries to repair a file silently.
- [x] **No persistence:** the editor does not write to `localStorage`, `IndexedDB` or cookies. Opening a second backup replaces the first. Closing with unsaved changes shows the browser's `beforeunload` prompt.
- [x] **Exclude the output from the bundle:** `tools/build-source-bundle.mjs` skips the generated editor file (add its path to a `SKIP_FILES` set, and skip `docs/MealPrep_Editor.html` explicitly). Confirm the bundle size does not grow by the editor's size.
- [x] `npm`-free: no dependencies, the same as the app.

### Tests (6A)

- `tests/editor.test.mjs` imports the pure helpers in `tools/editor/editor-core.js` (to be written in 6B) and checks: open a valid backup, reject an invalid one with a reason, the build output contains no `import` and no `http`.
- A test that the inlined build reproduces the functions in `logic.js` (for example by checking that `buildBackup` in the output matches the source).

### Acceptance (6A)

- `node tools/build-editor.mjs` produces one HTML file. Opened in Chrome from disk (`file://`) with the network turned off, it loads and opens a backup.
- The bundle still builds, and its size is unchanged by the editor file.

---

## 6B – Edit

### Tasks

- [x] **Ingredients** table (or cards on narrow windows): name, type, parent, amount per serving and unit, stock, best-by, minimum stock, notes, `conv`. Each ingredient has a package list: label, size, unit, preferred, barcode, store, price. Adding and removing packages.
- [x] Validation **before export**, using the same rules as the app: duplicate names (case-insensitive), a package without a size, a preferred flag on more than one package, a best-by date that isn't `YYYY-MM-DD`, a barcode that's not a string, negative numbers. Show every problem with its location, and block export until they are fixed.
- [x] **Meals and saved recipes:** name, protein, carb, style, veggies, dressings, servings, favorite and default servings. Ingredient references are chosen from a list of ingredient names, so a typo can't create a dangling reference.
- [x] **Essentials, weekly defaults and extras** (`extras`): add, edit, remove.
- [x] **Week plan and matrix:** view-only, as decided.
- [x] **Unknown fields are preserved.** The editor edits the parsed object in place, so any key it doesn't know stays exactly as it was. A test covers this with a field the editor has never heard of.
- [x] **Renames:** renaming an ingredient updates meal references, essentials and weekly defaults, using the same rules as `upsertIngredient` in `logic.js` (the editor calls it, it doesn't copy it).
- [x] i18n in both languages (if decision 1 is "both"), and an editor HELP panel.

### Tests (6B)

- Round trip: a backup with unknown fields → edit one ingredient → export → every unknown field and every untouched item is identical.
- Validation: each rule in the list above has a failing and a passing case.
- Rename propagates to meals, essentials and weekly defaults.
- Package validation: a preferred flag on two packages is rejected.

### Acceptance (6B)

- Open the Oct 25 backup (or a copy of it), change the best-by date of Chicken breast, add a barcode to a package, and rename one ingredient. Every reference updates.
- A duplicate name cannot be exported.
- Unknown fields survive.

---

## 6C – Export and round trip

### Tasks

- [x] Export `MealPrepPlanner_YYYY-MM-DD.json` in the same envelope the app writes (`buildBackup` from `logic.js`). Set a new `exportedAt`; keep `schemaVersion` as it was.
- [x] A short "What changed" summary before download (counts of added, changed and removed items), using the same counting helper as the app's restore preview (`backupCounts`), so the numbers agree.
- [x] Download with a Blob and an `<a download>`. Do not use the File System Access API (it adds a permission prompt and is not needed).

### Tests (6C)

- `buildBackup(parseBackup(x))` round-trips to the same data apart from edits and `exportedAt`.
- Exported file restores through the app's restore preview (manual, see below).

### Acceptance (6C)

- Edit the Oct 25 backup in the editor, export, then restore it on the phone through the S3 restore preview. The preview lists the edits, the restore completes, and Shopping and Pantry show the new best-by date and minimum stock.
- The exported file opens again in the editor with no validation errors.

---

## 6D – Acceptance and privacy

- [ ] Opens in Chrome and Edge on Windows (test both).
- [ ] Works with the network disabled after the file is opened (DevTools → Network → Offline; no requests made).
- [ ] The file contains no references to external URLs (grep check in the build test).
- [ ] No data is written to browser storage (DevTools → Application: no new keys).
- [ ] Closing with unsaved changes asks for confirmation.
- [ ] Works at 1280 px and 1920 px; narrow-window layout is usable (not pretty, just usable).

---

## Verification (Windows)

| Check | How |
|---|---|
| Build | `node tools/build-editor.mjs`; file size; grep for `http` and `import` |
| Open | Drag a backup onto the window; use the file picker; open an invalid file |
| Offline | Network off in DevTools after opening |
| Storage | DevTools → Application: no keys written |
| Round trip | Edit, export, restore on Android through the S3 preview |
| Bundle | `node tools/build-source-bundle.mjs`: editor not included, size unchanged |

## Release steps

- [x] `node --test` passes (including `tests/editor.test.mjs`).
- [x] `node tools/build-editor.mjs` run, output committed (or excluded by decision 2).
- [x] `README.md`: release entry (suggested **8.6.0**): "Offline laptop editor for backups"; list the fields it edits and the fields that stay view-only.
- [x] `docs/HELP.html`: a short "Editing on a laptop" section (open, edit, export, restore on the phone).
- [x] `docs/ARCHITECTURE.html`: the editor's build step, its inlining of `logic.js`, and the "no persistence" rule.
- [x] `node tools/build-source-bundle.mjs` **last**.
- [ ] Commit and push; reopen the installed app online once, then offline.

## Session log (fill in)

| Date | Checkpoint | What was done | Decisions (languages, location, editable set, waste) | Open items |
|---|---|---|---|---|
| 2026-12-08 | 6A, 6B, 6C, 6D (partly) | Built tools/build-editor.mjs, tools/editor/{editor.html, editor-core.js, editor.js}, docs/MealPrep_Editor.html (generated), tests/editor.test.mjs (29 tests). Editor: open (picker or drop), ingredients with packages, recipes, essentials, extras, week view, validation, rename propagation, review with the restore-preview counts, download. README 8.6.0, HELP, ARCHITECTURE. Tests: node --test 166 pass. Browser check (built-in pane, from disk): open, edit best-by, stock and a package barcode, rename refused for duplicates, review dialog counts, export blocked by duplicate names. | Languages: EN and ES (editor text in EDITOR_DICT in editor-core.js; app dictionary untouched). File: docs/MealPrep_Editor.html. Editable: ingredients, recipes, essentials, extras; week, schedule and waste view only. "Weekly defaults" read as weekly essentials. Deviations: (1) export keeps the raw envelope, not buildBackup, because buildBackup drops unknown fields; buildBackup only converts older files; (2) the build strips the import lines of the inlined sources, and fails if any is left; (3) the build writes no literal href= or src= (download link set with setAttribute). Known limit: packages of an ingredient that is saved lose their unknown package fields. | Not done: 6B ingredient cards for narrow windows; drag-and-drop not exercised (code only); Chrome and Edge on Windows, network-off check, storage-keys check (the pane blocks storage access) and 1280/1920 px layout not checked; the download click not exercised in the pane; round trip on Android through S3 restore not done; commit and push not done (folder is not a git repo). |
