# MealPrep – Handoff

Prepared: 2026-12-07
Owner: Ignacio Ortiz Bofill
Repo: `io-bh/MealPrep` (public) · Pages URL: https://io-bh.github.io/MealPrep/
Local folder: `C:\Users\ortizboi\OneDrive - WWT\!Personal\MealPrep`

This document describes the release marked **8.0.0 (stable)** in `README.md`, what is and is not verified, and a prioritized list of enhancements. Version numbers are deliberately not repeated elsewhere, following the project convention that they live only in `README.md`.

---

## 1. Scope and confidence of this review

| Area | Reviewed? | Source |
|---|---|---|
| README, release history, checklist | Yes, in full | `MealPrep_Claude.zip` (OneDrive) |
| `index.html`, `css/*`, `docs/*` | Yes, in full | same zip |
| `service-worker.js`, `js/dom.js`, `js/i18n.js` (most of it), `tests/logic.test.mjs`, `tools/build-source-bundle.mjs`, `package.json` | Yes | same zip |
| `js/logic.js`, `js/state.js`, `js/ui.js`, `js/theme.js`, `js/main.js` | **No, not read** | not available in the text I could retrieve |
| `manifest.webmanifest` | **No, not read** | not available |
| Live site behaviour, GitHub repo contents | **No** | could not be fetched |

Consequences:

- Statements about `logic.js` come from `docs/ARCHITECTURE.html` and from what `tests/logic.test.mjs` asserts, not from the source.
- The review is of the **zip snapshot (modified 2026-10-26 UTC)**. The staged file list in the repo matches that structure, but any later edits in the repo or Codespace were not seen.
- Nothing was executed. `node --test` was not run.

## 2. Current status

- The repo is public and GitHub Pages is publishing from branch `main`.
- At last check the Pages URL showed only a placeholder page (title "MealPrep", text "Meal planner and inventory tracker"). That is consistent with only `README.md` being on the remote.
- `git status` in the Codespace showed the full app **staged but not committed** (modified `README.md`; new `css/`, `docs/`, `icons/`, `index.html`, `js/`, `manifest.webmanifest`, `package.json`, `service-worker.js`, `tests/`, `tools/`).
- **Immediate next step:** `git commit`, `git push origin main`, wait for the Pages deployment, hard refresh, then install from the browser.

## 3. What the app is

An offline-first, installable PWA for weekly meal planning, pantry tracking and package-aware shopping. No server, accounts or build step; all data stays in the browser.

- **Planner:** Monday–Sunday × Lunch/Dinner/Snack matrix sets the weekly portion target; "Distribute portions" spreads it across uncooked meals.
- **Meals:** protein, carb, style, hot/cold veg, dressings, servings; saved recipes with favorites and "Recent".
- **Pantry:** per-ingredient stock with package-aware steppers; "Cook meals and update pantry" deducts usage and marks meals cooked.
- **Shopping:** needs + weekly defaults − stock, grouped/sorted, least-waste package combination, copy to clipboard, "Add checked purchases to pantry".
- **Backups:** JSON export/restore with preview and rollback; older backup shapes still restore.
- **Themes and language:** six presets plus custom theme with automatic contrast; English and Spanish.

## 4. Architecture (from ARCHITECTURE.html)

```text
index.html              application shell
manifest.webmanifest    install identity
service-worker.js       offline support (network-first, 4 s timeout)
css/                    app.css · themes.css · mobile.css
js/                     logic · state · i18n · dom · theme · ui · main   (native ES modules)
tests/logic.test.mjs    unit tests for logic.js
docs/                   HELP.html · ARCHITECTURE.html · MealPrep_SourceBundle.html
tools/                  build-source-bundle.mjs
icons/                  standard + maskable 192/512
```

Dependency direction (no cycles): `logic` and `i18n` import nothing; `dom → i18n`; `state → logic, dom, i18n`; `theme` and `ui → state, logic, dom, i18n`; `main → everything`.

Rules the code base is built around:

1. Each behavior exists once; nothing wraps or replaces another function at run time.
2. Business rules live in `logic.js` as functions of the state object and are unit tested.
3. State changes go through `commit()` (save, then re-render all). High-frequency edits call `save()` and re-render only the affected view.
4. Views are renderers of state with delegated listeners attached once in `initUi()`.
5. All visible text goes through `t()` or `data-i18n`; every key must exist in both languages.

### Data model (storage key `mealprep.state`)

| Field | Shape |
|---|---|
| `ingredients[]` | `{id, item, type, parent, q, unit, stock, pkgs:[{label, qty}], notes}`; names unique ignoring case |
| `plan[]`, `saved[]` | meals `{id, name, custom, protein, carb, style, cold[], hot[], dressings[], servings, open, source, cooked}`; saved also `favorite`, `defaultServings`. Meals reference ingredients **by name**; `upsertIngredient` rewrites references on rename |
| `essentials[]` | `{id, ingredientId, name, qty, needed}` |
| `checks` | `{ingredientId: true}` |
| `matrix` | `{Mon:{Lunch,Dinner,Snack}, …}` |
| `recent[]`, `theme`, `customTheme`, `lang` | recent recipe ids, theme, custom colors, `en`/`es` |

Other keys: `mealprep.state.unreadable` (raw copy of data that failed to parse). Older keys (`mealprep.v13` and before) are read once, migrated, and never modified.

### Calculation rules

- Needs = Σ over uncooked meals with servings > 0 of (amount × servings), plus children of chosen dressings/style.
- Shopping rows = needs + enabled weekly defaults − stock; rows with nothing left are hidden.
- `choosePacks` minimises leftover, then package count; its search is capped so odd sizes cannot freeze the UI (test asserts < 1.5 s for 100 000 with sizes 1/2/3).
- Cooking subtracts needs of open meals from stock (never below zero) and marks them cooked. Receiving credits whole packages, including leftover.

### Offline and updates

`service-worker.js` pre-caches `ASSETS`, then serves every same-origin GET network-first (`cache: 'no-cache'`), falling back to cache after 4 s or on failure. Updating needs no cache-name bump. Adding a JS/CSS/doc file requires adding it to `ASSETS`.

## 5. Working on the project

```bash
python3 -m http.server 8000   # then open http://localhost:8000 (file:// does not work)
node --test                   # Node 18+, no dependencies
node tools/build-source-bundle.mjs   # run LAST; regenerates docs/MealPrep_SourceBundle.html
```

Release checklist (from README): tests pass → exercise meal/ingredient/recipe/pantry/shopping/cooking/backup → check every theme + custom light/dark → check 320 px in EN and ES → relaunch offline after one online visit → record release in README history → rebuild source bundle.

Conventions: version numbers only in `README.md`; terminology "saved recipes", "Remove from this week", "Download data backup", "Restore data from backup"; backup file name `MealPrepPlanner_YYYY-MM-DD.json`; no import cycles; add every new string to both languages.

## 6. Findings and recommended enhancements

Effort is my rough estimate (S ≤ 1 h, M ≤ half a day, L > half a day). "Evidence" says what in the reviewed material supports the item.

### Priority 1 – do first

| # | Enhancement | Why | Evidence | Effort |
|---|---|---|---|---|
| 1 | **Commit and push the staged app, then verify the live site** | Pages currently shows only the README placeholder | `git status` output | S |
| 2 | **Verify `manifest.webmanifest` for a sub-path host** (`start_url`, `scope`, `id`, icon paths must resolve under `/MealPrep/`) | Install and offline break silently if these are root-absolute | Manifest not read; Pages hosts under `/MealPrep/` | S |
| 3 | **Scope service-worker cache cleanup to this app's prefix** (e.g. delete only caches starting `mealprep-`) | `activate` deletes every cache whose name is not `mealprep-offline`. On `io-bh.github.io`, any other project site shares the origin's cache storage, so two apps could erase each other's caches | `service-worker.js` activate handler | S |
| 4 | **Add LICENSE and `.gitignore`**; run a secrets/personal-data check before pushing | Repo is public; no license means default all-rights-reserved | Public repo decision | S |
| 5 | **Update README "Deploy" and in-app Help install text** with GitHub Pages steps and Windows (Edge/Chrome) and iPhone (Safari → Add to Home Screen) install paths | Help only covers Android; `installBtn` is hidden by default and iOS has no install prompt | `index.html`, `docs/HELP.html` | S |

### Priority 2 – protects the user's data and quality

| # | Enhancement | Why | Evidence | Effort |
|---|---|---|---|---|
| 6 | **Backup safety net:** show "last backup" date in the menu and nudge after N days or after large changes; optionally auto-save to a chosen file where the File System Access API exists | All data is in `localStorage`; the only protection is manual backup. Public hosting does not sync anything | README "Data and backups"; Help warns clearing storage removes data | M |
| 7 | **Cross-device transfer:** share/import a backup via Web Share, or a QR/short-code flow | Installing on phone and PC gives two independent datasets | Storage design | M–L |
| 8 | **GitHub Actions workflow** running `node --test` on push and pull request | Tests exist but nothing enforces them; repo is already on GitHub | `package.json` has `test`; no workflow listed in staged files | S |
| 9 | **Tests beyond `logic.js`:** `state.js` load/save/unreadable path, and one browser smoke test (e.g. Playwright) covering add ingredient → add meal → shopping → cook → backup restore | Only pure logic is covered; UI wiring, rendering and storage failure paths are not | `tests/logic.test.mjs` is the only test file | M |
| 10 | **Undo for destructive actions** (cook, clear week, wipe) and **restore stock when un-cooking** | "Mark as not cooked" explicitly does not restore stock, so a mistaken cook cannot be fully reversed | README 8.0.0 "Changed" | M |
| 11 | **Update-available toast** when a new service worker takes control | Network-first updates are silent; a user can run mixed old/new sessions without knowing | `skipWaiting` + `clients.claim` | S |
| 12 | **Show app version/build somewhere in the UI** (e.g. menu footer), generated from the README header by the build tool rather than hand-edited | With silent updates and multiple installs, "which build am I on?" is otherwise unanswerable. Needs a decision, because it touches the "versions only in README" convention | README convention | S–M |

### Priority 3 – product and polish

| # | Enhancement | Why | Evidence | Effort |
|---|---|---|---|---|
| 13 | **Week lifecycle:** "Start new week" that archives the current plan and resets cooked flags; optional history | Plan is a single current week; the only reset is "Clear this week's meal plan" | Data model has one `plan[]` | M |
| 14 | **Accessibility pass on sheets:** give `.back/.sheet` overlays `role="dialog"`, `aria-modal`, labelled titles, focus trap and focus return; keep Escape-to-close | Sheets are plain `div`s; only `confirm` and `backupPreview` use native `<dialog>`. Good already: 44 px targets, `aria-live` toast, focus outlines, contrast engine | `index.html`, `css/mobile.css` | M |
| 15 | **Units:** conversions (g/kg, oz/lb, ml/l) and mixed-unit warnings | `unit` is free text on each ingredient; no conversion layer is documented | Data model | M–L |
| 16 | **Low-stock thresholds / expiry dates** | CSS defines `.stocklow`, but the documented model has no threshold field. Confirm how low stock is currently decided (not verified) | `css/app.css`, ARCHITECTURE.html | M |
| 17 | **Content-Security-Policy meta tag** (`script-src 'self'`) | Hardens a public site; requires moving inline `style="…"` attributes and the inline `<style>` in docs pages to CSS | `index.html`, `docs/*.html` | M |
| 18 | **Shopping extras:** Web Share and print view, optional store-aisle ordering | Copy to clipboard is the only output today | `shop.copy` | S–M |
| 19 | **Make the service worker robust to partial responses** (`cache.put` only for status 200) | `response.ok` includes 206 responses, which `cache.put` rejects | `service-worker.js` `networkFirst` | S |

## 7. Risks and decisions to record

- **Public repo and site.** The decision was made because nothing sensitive is stored in the source. The app's data is in each visitor's own browser, so other visitors do not see Ignacio's data. Before every push, confirm no personal exports, backups (`MealPrepPlanner_*.json`) or credentials are in the tree. `.gitignore` should exclude `MealPrepPlanner_*.json`.
- **Shared origin.** Every project on `io-bh.github.io` shares one origin, so `localStorage`, `IndexedDB` and Cache Storage are shared across them. Keep storage keys and cache names prefixed (see item 3).
- **Data is device-local.** No sync exists. See items 6 and 7.
- **Private hosting was considered and rejected.** Private-repo Pages is not available on the free plan; Tailscale Serve and Cloudflare Access were discussed as alternatives if privacy is ever needed.

## 8. Version lineage (inference)

Files found in the OneDrive `MealPrep` folder, oldest to newest by modified time (all 2026-10-24/25, UTC times from search metadata):

`MealPrep_Planner_v6.html` → `MealPrep_Planner.html` → `MealPrep_PWA_Package.zip` → `MealPrep_PWA_Modular_v3.zip` → `MealPrep_v7.zip` → `MealPrep_0.1.1-alpha.zip` (+ `mealprep alpha rewrite.docx`) → **`MealPrep_Claude.zip` (8.0.0, newest)**.

The 0.1.1-alpha design doc locked "no migration layer, no legacy backup compatibility, breaking schema". The 8.0.0 release keeps migration and legacy backup support, so the alpha line appears to be **superseded** rather than continued. Treat that as an inference; confirm before deleting anything.

## 9. Suggested order of work

1. Commit, push, verify the live site, confirm manifest scope (items 1–2).
2. Fix cache cleanup, add LICENSE/`.gitignore`, update install docs (items 3–5).
3. Add CI and a `state.js` test (items 8–9), then backup reminder (item 6).
4. Re-run the release checklist, rebuild the source bundle last, and record the release in `README.md`.
