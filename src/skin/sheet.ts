import { type Pixels } from './png.js';
import { facesOf, type Vec } from './faces.js';

/**
 * Reading a skin's sheet: which body it is drawn for, how the game shows it, and whether the
 * game shows it otherwise than it is drawn. The same code mosaicary.com reads every skin with.
 */


export type Arms = 'classic' | 'slim';

/** Whether a picture of this size is the layout from before 1.8, half as tall as wide. */
export function isLegacy(width: number, height: number): boolean {
  return height * 2 === width;
}

// ------------------------------------------------------------------ which body

/** A rectangle of the skin, in sixty-fourths. */
interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The faces of the arms that tell the two bodies apart, each in two halves.
 *
 * A slim arm is three pixels wide, so the back face and the underside of each arm take
 * one column fewer on the sheet than a classic one. The `shared` half is drawn on by
 * both bodies; the `classicOnly` half by the classic body only.
 */
const ARM_FACES: { shared: Zone; classicOnly: Zone }[] = [
  { shared: { x: 52, y: 20, w: 2, h: 12 }, classicOnly: { x: 54, y: 20, w: 2, h: 12 } }, // right arm, back
  { shared: { x: 48, y: 16, w: 2, h: 4 }, classicOnly: { x: 50, y: 16, w: 2, h: 4 } }, // right arm, underside
  { shared: { x: 44, y: 52, w: 2, h: 12 }, classicOnly: { x: 46, y: 52, w: 2, h: 12 } }, // left arm, back
  { shared: { x: 40, y: 48, w: 2, h: 4 }, classicOnly: { x: 42, y: 48, w: 2, h: 4 } }, // left arm, underside
];

/** Anything under this counts as nothing drawn: antialiasing leaves stray ones. */
const CLEAR = 8;

/**
 * Which body a skin is drawn for, read from the file's own pixels.
 *
 * Decided on evidence only, the rule the same check uses in CubicLauncher: paint where
 * only the classic body draws means classic; paint on those faces only where both draw
 * means slim. With neither — a blank or transparent arm — there is nothing to tell from,
 * and the answer is classic, the game's own default. The layout from before 1.8 has no
 * slim body at all.
 *
 * Read from the file and not from the game's view of it: the game makes the base layer
 * opaque, which would fill the slim body's empty columns and make every skin classic.
 */
export function armsOfPixels(pixels: Pixels): Arms {
  const { width, height, rgba } = pixels;
  const scale = Math.max(1, Math.round(width / 64));
  if (Math.round(height / scale) < 64) return 'classic';
  const inked = (zone: Zone) => {
    for (let y = zone.y; y < zone.y + zone.h; y++) {
      for (let x = zone.x; x < zone.x + zone.w; x++) {
        // The middle of the block, so one stray pixel at an edge decides nothing.
        const px = Math.min(width - 1, x * scale + (scale >> 1));
        const py = Math.min(height - 1, y * scale + (scale >> 1));
        if ((rgba[(py * width + px) * 4 + 3] ?? 0) >= CLEAR) return true;
      }
    }
    return false;
  };
  if (ARM_FACES.some((face) => inked(face.classicOnly))) return 'classic';
  if (ARM_FACES.some((face) => inked(face.shared))) return 'slim';
  return 'classic';
}

// ------------------------------------------------------------------ as the game shows it

/**
 * The legacy layout's right limbs copied into the modern left ones, mirrored, as the game
 * does it: (from x, from y, by x, by y, width, height), in sixty-fourths.
 */
const LEGACY_COPIES: [number, number, number, number, number, number][] = [
  [4, 16, 16, 32, 4, 4],
  [8, 16, 16, 32, 4, 4],
  [0, 20, 24, 32, 4, 12],
  [4, 20, 16, 32, 4, 12],
  [8, 20, 8, 32, 4, 12],
  [12, 20, 16, 32, 4, 12],
  [44, 16, -8, 32, 4, 4],
  [48, 16, -8, 32, 4, 4],
  [40, 20, 0, 32, 4, 12],
  [44, 20, -8, 32, 4, 12],
  [48, 20, -16, 32, 4, 12],
  [52, 20, -8, 32, 4, 12],
];

/** The base layer, which the game draws opaque: (x0, y0, x1, y1), in sixty-fourths. */
const BASE_LAYER: [number, number, number, number][] = [
  [0, 0, 32, 16],
  [0, 16, 64, 32],
  [16, 48, 48, 64],
];

/**
 * The skin as the game draws it: always the modern square layout, at the file's scale.
 *
 * The steps are the game's own, in its order: a legacy skin is copied into a square
 * sheet and its right limbs mirrored into the left ones; its hat is cleared if it has no
 * transparent pixel at all (an old convention, from when a solid hat meant "no hat");
 * then the base layer is made opaque on every skin.
 *
 * With `opaqueBase` false the last step is left out: the skin as it is drawn, which is what
 * the site shows (see `seeThroughOf`). Reading it, its eyes or its prints, is always done on
 * the game's view.
 */
export function gameView(pixels: Pixels, opaqueBase = true): Pixels {
  const scale = Math.max(1, Math.round(pixels.width / 64));
  const side = 64 * scale;
  const rgba = new Uint8ClampedArray(side * side * 4);
  const legacy = isLegacy(pixels.width, pixels.height);
  for (let y = 0; y < Math.min(pixels.height, side); y++) {
    rgba.set(pixels.rgba.subarray(y * pixels.width * 4, y * pixels.width * 4 + side * 4), y * side * 4);
  }
  const at = (x: number, y: number) => (y * side + x) * 4;

  if (legacy) {
    for (const [fx, fy, bx, by, w, h] of LEGACY_COPIES) {
      for (let y = 0; y < h * scale; y++) {
        for (let x = 0; x < w * scale; x++) {
          const from = at(fx * scale + x, fy * scale + y);
          // Mirrored across the block's width, which is what turns a right limb left.
          const to = at((fx + bx) * scale + (w * scale - 1 - x), (fy + by) * scale + y);
          rgba.copyWithin(to, from, from + 4);
        }
      }
    }
    // The hat: cleared when there is no see-through pixel anywhere in it.
    let solid = true;
    for (let y = 0; y < 32 * scale && solid; y++) {
      for (let x = 32 * scale; x < 64 * scale; x++) {
        if (rgba[at(x, y) + 3]! < 128) {
          solid = false;
          break;
        }
      }
    }
    // Cleared in the hat's rows only. The game clears all thirty-two and then makes rows 16
    // to 32 opaque again, being the base layer there: the right arm and the body's back. Drawn
    // as drawn (`opaqueBase` false) nothing makes them opaque again, and cleared, every old
    // skin with a solid hat lost its right arm.
    if (solid) {
      for (let y = 0; y < 16 * scale; y++) {
        for (let x = 32 * scale; x < 64 * scale; x++) rgba[at(x, y) + 3] = 0;
      }
    }
  }

  if (opaqueBase) {
    for (const [x0, y0, x1, y1] of BASE_LAYER) {
      for (let y = y0 * scale; y < y1 * scale; y++) {
        for (let x = x0 * scale; x < x1 * scale; x++) rgba[at(x, y) + 3] = 255;
      }
    }
  }
  return { width: side, height: side, rgba };
}

/**
 * Pixels of the outer layer the game draws otherwise than they are, by alpha: under the first
 * it leaves them out, as it does nothing at all (its cut-off is a tenth); from the second up
 * they look solid either way. Between them the game draws solid what is drawn half through.
 */
const HALF_SEEN: readonly [number, number] = [26, 230];

/** How many such places a skin needs before it is marked: one stray pixel shows nobody anything. */
const SEEN_OTHERWISE = 3;

/**
 * Whether the game shows this skin otherwise than the site does: see-through places in its
 * base layer, which the game fills in (`gameView`), or half see-through pixels in the outer
 * one (`HALF_SEEN`), which the game draws solid. Mods show them as drawn (ETF with "Allow skin
 * transparency"), and so does the site, with a mark on the card saying so.
 *
 * Read on the skin as drawn (`gameView(pixels, false)`), on the faces the body is made of
 * only, for the body it is worn on: the empty corners of the sheet are nobody's business, and
 * a slim skin read as classic would show its arms' unused columns as holes.
 */
export function seeThroughOf(drawn: Pixels, arms: Arms): boolean {
  const drawing = drawingOf(drawn);
  const alpha = (x: number, y: number) => drawing[(y * 64 + x) * 4 + 3]!;
  let seen = 0;
  for (const part of bodyOf(arms)) {
    const size: Vec = [part.to[0] - part.from[0], part.to[1] - part.from[1], part.to[2] - part.from[2]];
    for (const [uv, isBase] of [
      [part.base, true],
      [part.outer, false],
    ] as const) {
      for (const { rect } of facesOf(part.from, part.to, uv, size)) {
        const [x0, y0, w, h] = rect;
        for (let y = y0; y < y0 + h; y++) {
          for (let x = x0; x < x0 + w; x++) {
            const a = alpha(x, y);
            if (isBase ? a < 255 : a >= HALF_SEEN[0] && a < HALF_SEEN[1]) seen++;
            if (seen >= SEEN_OTHERWISE) return true;
          }
        }
      }
    }
  }
  return false;
}

// ------------------------------------------------------------------ fingerprints

/**
 * The drawing at 64×64, whatever it was drawn at.
 *
 * An HD skin comes down by averaging, weighted by how solid each pixel is, so the same
 * character drawn at 512 and saved down to 64 lands in the same place. A pixel that is
 * all but transparent is four zeroes: the colour a file keeps under nothing is not part
 * of the picture, and editors disagree about what to leave there.
 */
export function drawingOf(view: Pixels): Uint8Array<ArrayBuffer> {
  const scale = Math.max(1, Math.round(view.width / 64));
  const out = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const i = ((y * scale + dy) * view.width + x * scale + dx) * 4;
          const alpha = view.rgba[i + 3]!;
          r += view.rgba[i]! * alpha;
          g += view.rgba[i + 1]! * alpha;
          b += view.rgba[i + 2]! * alpha;
          weight += alpha;
        }
      }
      const solid = weight / (scale * scale);
      if (weight === 0 || solid < CLEAR) continue;
      const to = (y * 64 + x) * 4;
      out[to] = Math.round(r / weight);
      out[to + 1] = Math.round(g / weight);
      out[to + 2] = Math.round(b / weight);
      out[to + 3] = Math.round(solid);
    }
  }
  return out;
}

// ------------------------------------------------------------------ the model it is painted on

/** One part of the body: where it is, where it turns, and where its paint starts. */
export interface Part {
  name: string;
  from: [number, number, number];
  to: [number, number, number];
  pivot: [number, number, number];
  /** Where the base layer's paint starts, and the outer layer's. */
  base: [number, number];
  outer: [number, number];
  /**
   * How far the hat stands off the head, all round: half a pixel, as in the game. The other
   * parts say it side by side (`reach`).
   */
  off: number;
  /** How far the outer layer of a part other than the head stands off its box, side by side: `[-x, +x, -y, +y, -z, +z]`. */
  reach?: [number, number, number, number, number, number];
  /** How far the base layer stands off its box, for the body alone. */
  baseOff?: number;
}

/**
 * The player's body as Blockbench's skin format builds it, facing north.
 *
 * The right arm and leg are the player's right, which, facing north, is the east side.
 * A slim arm is a pixel narrower on the outside and hangs half a pixel lower, as in the
 * game.
 */
export function bodyOf(arms: Arms): Part[] {
  const w = arms === 'slim' ? 3 : 4;
  const drop = arms === 'slim' ? 0.5 : 0;
  const box = (name: string, from: [number, number, number], to: [number, number, number], pivot: [number, number, number]) => ({
    name,
    from,
    to,
    pivot,
  });
  return [
    { name: 'head', from: [-4, 24, -4], to: [4, 32, 4], pivot: [0, 24, 0], base: [0, 0], outer: [32, 0], off: 0.5 },
    // Outward a quarter; at the sides, where the sleeves are, just past the body.
    { ...box('body', [-4, 12, -2], [4, 24, 2], [0, 24, 0]), base: [16, 16], outer: [16, 32], off: 0, baseOff: 0.025, reach: [0.04, 0.04, 0.25, 0.25, 0.25, 0.25] },
    // Toward the body a sleeve starts two hundredths inside the arm, not a third of a pixel.
    { ...box('right_arm', [4, 12, -2], [4 + w, 24, 2], [5, 22 - drop, 0]), base: [40, 16], outer: [40, 32], off: 0, reach: [0.02, 0.3, 0.3, 0.3, 0.3, 0.3] },
    { ...box('left_arm', [-4 - w, 12, -2], [-4, 24, 2], [-5, 22 - drop, 0]), base: [32, 48], outer: [48, 48], off: 0, reach: [0.3, 0.02, 0.3, 0.3, 0.3, 0.3] },
    // The two trouser legs meet in the middle with three hundredths in common; outward, between the leg and the body.
    { ...box('right_leg', [0, 0, -2], [4, 12, 2], [1.9, 12, 0]), base: [0, 16], outer: [0, 32], off: 0, reach: [0.015, 0.0125, 0.2, 0.2, 0.2, 0.2] },
    { ...box('left_leg', [-4, 0, -2], [0, 12, 2], [-1.9, 12, 0]), base: [16, 48], outer: [0, 48], off: 0, reach: [0.0125, 0.015, 0.16, 0.16, 0.16, 0.16] },
  ];
}
