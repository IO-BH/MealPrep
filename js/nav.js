/*
 * Android back button. Each open overlay (menu, sheet, picker) and the sub-pane
 * (Meals, Pantry, Shopping, Ingredients, Help) owns one history entry. Back closes the top
 * overlay first, then returns from the sub-pane to Planner, and only then leaves the app.
 * Closing an overlay from the UI gives its entry back, so the next back press is never wasted.
 * Native dialogs (confirm, backup preview) are not tracked here: the browser closes them.
 */

const layers = [];   // open overlays, top last: { id, hide }
let inPane = false;  // a sub-pane entry sits above Planner
let pending = 0;     // history.back() calls whose popstate has not arrived yet
const queue = [];    // history changes that wait until no back call is pending
let toPlanner = () => {};

function flush() {
  while (!pending && queue.length) queue.shift()();
}

function run(fn) {
  queue.push(fn);
  flush();
}

function giveBackEntry() {
  pending++;
  history.back();
}

/** Call once at start-up. onPlanner shows Planner without touching history. */
export function initNav(onPlanner) {
  toPlanner = onPlanner;
  window.addEventListener('popstate', () => {
    if (pending) { pending--; return flush(); }  // the pop we asked for ourselves
    const top = layers.pop();
    if (top) return top.hide();
    if (inPane) { inPane = false; toPlanner(); }
  });
}

/** Registers an open overlay. hide() must only hide it on screen; it must not touch history. */
export function openLayer(id, hide) {
  if (layers.some((l) => l.id === id)) return;
  layers.push({ id, hide });
  run(() => history.pushState({ mealprep: 'layer' }, ''));
}

/** Closes an overlay from the UI and gives back its history entry. */
export function closeLayer(id) {
  const i = layers.findIndex((l) => l.id === id);
  if (i < 0) return;
  const [layer] = layers.splice(i, 1);
  layer.hide();
  if (i === layers.length) run(giveBackEntry);
}

/** Called when Planner gives way to a sub-pane. */
export function enterPane() {
  inPane = true;
  run(() => history.pushState({ mealprep: 'pane' }, ''));
}

/** Called when a sub-pane returns to Planner from the UI. */
export function leavePane() {
  if (!inPane) return;
  inPane = false;
  run(giveBackEntry);
}
