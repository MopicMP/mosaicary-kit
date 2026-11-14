import { MOST_PAN, NO_PAN, radiiPerPicture, type Look, type Pan } from './view.js';

/**
 * Turning a figure by hand, as mosaicary.com's windows turn theirs: drag to turn, the wheel or two
 * fingers to come closer, the right or middle button (or Shift) to move it, a double click back to
 * where it started. The same numbers as the site's, so the two feel like one tool.
 */

/** Where the hand has the figure: its angle, how close, how far moved off the middle. */
export interface Held {
  look: Look;
  closer: number;
  pan: Pan;
}

export interface HandlingOptions {
  /** 1 or -1: which way a drag to the right turns it. */
  way: 1 | -1;
  /** How much closer than the whole figure in view one may come. */
  nearest: number;
  mostTilt: number;
  /** Where a double click goes back to. */
  home: Look;
}

/** The furthest one may stand back, as a share of "the whole figure in view". */
const FURTHEST = 0.35;

/** Listens on `target` and changes `held` in place, calling `changed` after each change. Returns how to stop listening. */
export function handle(target: HTMLElement, held: Held, changed: () => void, options: HandlingOptions): () => void {
  const fingers = new Map<number, { x: number; y: number }>();
  let turning: { x: number; y: number; from: Look } | null = null;
  let pinching: { apart: number; closer: number; middle: { x: number; y: number } | null; pan: Pan } | null = null;
  let moving: { x: number; y: number; from: Pan } | null = null;

  const closeness = (at: number) => Math.min(options.nearest, Math.max(FURTHEST, at));
  const bounded = (at: number) => Math.max(-MOST_PAN, Math.min(MOST_PAN, at));
  const perPixel = () => {
    const tall = Math.max(1, target.clientHeight);
    return radiiPerPicture(target.clientWidth / tall, held.closer) / tall;
  };
  const movedBy = (from: Pan, dx: number, dy: number): Pan => {
    const per = perPixel();
    return { x: bounded(from.x - dx * per), y: bounded(from.y + dy * per) };
  };
  const apart = () => {
    const [one, two] = [...fingers.values()];
    return one && two ? Math.hypot(one.x - two.x, one.y - two.y) : 0;
  };
  const middle = () => {
    const [one, two] = [...fingers.values()];
    return one && two ? { x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 } : null;
  };
  const movesInstead = (event: PointerEvent) => event.pointerType === 'mouse' && (event.button === 1 || event.button === 2 || event.shiftKey);
  const turnFrom = (point: { x: number; y: number }) => {
    turning = { x: point.x, y: point.y, from: { ...held.look } };
  };

  const took = (event: PointerEvent) => {
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    target.setPointerCapture(event.pointerId);
    if (fingers.size >= 2) {
      turning = null;
      moving = null;
      pinching = { apart: apart(), closer: held.closer, middle: middle(), pan: held.pan };
    } else if (movesInstead(event)) {
      turning = null;
      moving = { x: event.clientX, y: event.clientY, from: held.pan };
    } else {
      turnFrom({ x: event.clientX, y: event.clientY });
    }
  };

  const moved = (event: PointerEvent) => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinching) {
      const wide = apart();
      if (wide > 0 && pinching.apart > 0) held.closer = closeness(pinching.closer * (wide / pinching.apart));
      const mid = middle();
      if (mid && pinching.middle) held.pan = movedBy(pinching.pan, mid.x - pinching.middle.x, mid.y - pinching.middle.y);
      return changed();
    }
    if (moving) {
      held.pan = movedBy(moving.from, event.clientX - moving.x, event.clientY - moving.y);
      return changed();
    }
    if (!turning) return;
    held.look = {
      spin: turning.from.spin + options.way * (event.clientX - turning.x) * 0.012,
      tilt: Math.max(-options.mostTilt, Math.min(options.mostTilt, turning.from.tilt + (event.clientY - turning.y) * 0.009)),
    };
    changed();
  };

  const left = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    if (fingers.size < 2) pinching = null;
    moving = null;
    const [one] = [...fingers.values()];
    if (one) turnFrom(one);
    else turning = null;
  };

  // The right button moves the figure, so its menu does not open; the middle one does not scroll.
  const quiet = (event: Event) => event.preventDefault();
  const noArrows = (event: MouseEvent) => {
    if (event.button === 1) event.preventDefault();
  };
  const rolled = (event: WheelEvent) => {
    event.preventDefault();
    held.closer = closeness(held.closer * (event.deltaY < 0 ? 1.12 : 1 / 1.12));
    changed();
  };
  const twice = () => {
    held.look = { spin: options.home.spin, tilt: options.home.tilt };
    held.closer = options.home.closer ?? 1;
    held.pan = options.home.pan ?? NO_PAN;
    changed();
  };

  target.addEventListener('pointerdown', took);
  target.addEventListener('pointermove', moved);
  target.addEventListener('pointerup', left);
  target.addEventListener('pointercancel', left);
  target.addEventListener('wheel', rolled, { passive: false });
  target.addEventListener('dblclick', twice);
  target.addEventListener('contextmenu', quiet);
  target.addEventListener('mousedown', noArrows);
  return () => {
    target.removeEventListener('pointerdown', took);
    target.removeEventListener('pointermove', moved);
    target.removeEventListener('pointerup', left);
    target.removeEventListener('pointercancel', left);
    target.removeEventListener('wheel', rolled);
    target.removeEventListener('dblclick', twice);
    target.removeEventListener('contextmenu', quiet);
    target.removeEventListener('mousedown', noArrows);
    fingers.clear();
  };
}
