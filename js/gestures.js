/*
 * Row gestures: swipe to act, long press for a menu. Both are extras. Every action they start
 * also has a button or menu item (checked by the S4 acceptance list), so nothing needs a gesture.
 * A vertical movement is scrolling and never starts a swipe (swipeAction in logic.js).
 */
import { swipeAction } from './logic.js';
import { anyOverlayOpen, haptic } from './dom.js';

const SWIPE_MIN = 60;          // px: a shorter sideways move does nothing
const LONG_PRESS_MS = 500;
const CANCEL_MOVE = 10;        // px: beyond this a press is a move, not a long press
const MAX_DRAG = 120;          // px: how far the row follows the finger
const CLICK_GUARD_MS = 400;    // clicks right after a gesture are ignored (the browser may send one)

/* Controls inside a row keep their own behavior: a press on them is never a swipe or long press. */
const CONTROL = 'input,select,textarea,button:not(.summary),.toggle,.chip,.stockStepper';

let guardUntil = 0;
let guardInstalled = false;
const clamp = (v) => Math.max(-MAX_DRAG, Math.min(MAX_DRAG, v));

function installClickGuard() {
  if (guardInstalled) return;
  guardInstalled = true;
  document.addEventListener('click', (e) => {
    if (Date.now() < guardUntil) { e.preventDefault(); e.stopPropagation(); }
  }, true);
}

/**
 * Binds swipe (onSwipe(row, 'left' | 'right')) and long press (onPress(row)) to the rows of one list.
 * `selector` picks the row, `target(row)` is the element that moves while swiping.
 */
export function bindGestures({ root, selector, target = (row) => row, onSwipe, onPress }) {
  if (!root) return;
  installClickGuard();
  let g = null;   // the gesture in progress: { row, id, x, y, dx, dy, timer, pressed }
  let lastPointerType = '';

  const finish = () => {
    if (!g) return null;
    clearTimeout(g.timer);
    const el = target(g.row);
    el.classList.remove('swiping');
    el.style.transform = '';
    const done = g;
    g = null;
    return done;
  };

  root.addEventListener('pointerdown', (e) => {
    lastPointerType = e.pointerType;
    if (e.pointerType !== 'mouse' || e.button > 0 || anyOverlayOpen()) return;
    if (e.target.closest(CONTROL)) return;
    const row = e.target.closest(selector);
    if (!row || !root.contains(row)) return;
    g = { row, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, timer: 0, pressed: false };
    if (onPress) {
      g.timer = setTimeout(() => {
        if (!g) return;
        g.pressed = true;
        guardUntil = Date.now() + CLICK_GUARD_MS;
        haptic();
        onPress(row);
      }, LONG_PRESS_MS);
    }
  });

  root.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    g.dx = e.clientX - g.x;
    g.dy = e.clientY - g.y;
    if (Math.abs(g.dy) > CANCEL_MOVE && Math.abs(g.dy) >= Math.abs(g.dx)) return void finish();   // scrolling
    if (Math.abs(g.dx) > CANCEL_MOVE && Math.abs(g.dx) > Math.abs(g.dy)) clearTimeout(g.timer);
    if (Math.abs(g.dx) >= SWIPE_MIN && Math.abs(g.dx) > Math.abs(g.dy)) {
      if (onSwipe) {
        const el = target(g.row);
        el.classList.add('swiping');
        el.style.transform = `translateX(${clamp(g.dx)}px)`;
      }
    }
  });

  root.addEventListener('pointerup', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const done = finish();
    if (!done || done.pressed || !onSwipe) return;
    const dir = swipeAction(done.dx, done.dy, SWIPE_MIN);
    if (dir) {
      guardUntil = Date.now() + CLICK_GUARD_MS;
      onSwipe(done.row, dir);
    }
  });

  root.addEventListener('pointercancel', () => finish());
  // A long press opens our menu, not the browser's context menu.
  root.addEventListener('contextmenu', (e) => {
    if ((e.pointerType || lastPointerType) === 'mouse' && e.target.closest(selector)) e.preventDefault();
  });
}
