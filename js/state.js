/*
 * The single owner of application state.
 * S is one live object. Change it, then call commit() to save and re-render.
 */
import { migrate } from './logic.js';
import { toast } from './dom.js';
import { t } from './i18n.js';

export const STORAGE_KEY = 'mealprep.state';
export const UNREADABLE_KEY = 'mealprep.state.unreadable';
const OLDER_KEYS = ['mealprep.v13', 'mealprep.v12', 'mealprep.v11', 'mealprep.app.v2'];

export const S = {};
const listeners = [];
let saveWarned = false;

export function replaceState(next) {
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, next);
}

export const onChange = (fn) => { listeners.push(fn); };

/**
 * Loads saved data. Returns 'ok', 'upgraded' (read from an older storage key),
 * 'empty' (first run) or 'unreadable' (stored data was corrupt; a copy is kept).
 */
export function load() {
  let raw = null, key = null;
  try {
    for (const k of [STORAGE_KEY, ...OLDER_KEYS]) {
      const v = localStorage.getItem(k);
      if (v) { raw = v; key = k; break; }
    }
  } catch { /* storage blocked: run with defaults */ }

  if (!raw) { replaceState(migrate(null)); return 'empty'; }
  try {
    replaceState(migrate(JSON.parse(raw)));
    return key === STORAGE_KEY ? 'ok' : 'upgraded';
  } catch {
    // Keep the first copy of unreadable data: an existing copy is never overwritten.
    try { if (localStorage.getItem(UNREADABLE_KEY) == null) localStorage.setItem(UNREADABLE_KEY, raw); } catch { /* ignore */ }
    replaceState(migrate(null));
    return 'unreadable';
  }
}

let lastSaveOk = true;

/** False when the last save() failed: the status line then says the data is not saved. */
export const saveHealthy = () => lastSaveOk;

export function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(S));
    lastSaveOk = true;
    return true;
  } catch {
    lastSaveOk = false;
    if (!saveWarned) { saveWarned = true; toast(t('data.saveFailed'), 5000); }
    return false;
  }
}

export function commit() {
  save();
  for (const fn of listeners) fn();
}

export function readUnreadable() {
  try { return localStorage.getItem(UNREADABLE_KEY); } catch { return null; }
}
