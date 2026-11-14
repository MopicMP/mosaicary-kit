import { cross, normal, type Face, type Vec } from './faces.js';
import { SEAM, brightOf, fitOf, levelOf, placeOf, posedOf } from './pose.js';

/**
 * A skin drawn worn, mid-stride, on a canvas: the picture of every skin's card on mosaicary.com,
 * made the same way, and turned to any angle for a viewer people drag round.
 *
 * A skin is a 64×64 picture of twelve boxes, and drawing the faces of each box the viewer can see
 * is a few dozen `drawImage` calls: every face whose outside points at the viewer, an affine map
 * of its rectangle of the texture, pixels kept square, shaded by how much it faces a light above
 * and in front. Boxes go from the farthest to the nearest, the outer layer of a box straight after
 * its base. No WebGL and no library: it draws in a millisecond or two, so turning it by hand
 * draws it again on every move.
 */

/** The angle every card on the site is drawn at, and `render.png` too: the figure's right side towards the viewer. */
export const CARD_TURN = -30;

/**
 * The texture darkened to a brightness, kept per brightness for the one drawing: a face is
 * shaded by drawing it from a darker copy, so that the holes of the outer layer stay holes
 * and what shows through them is not darkened twice.
 */
function shadesOf(texture: HTMLCanvasElement) {
  const made = new Map<number, HTMLCanvasElement>();
  return (bright: number) => {
    const level = levelOf(bright);
    let shaded = made.get(level);
    if (!shaded) {
      shaded = document.createElement('canvas');
      shaded.width = 64;
      shaded.height = 64;
      const ctx = shaded.getContext('2d')!;
      ctx.drawImage(texture, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(0, 0, 0, ${1 - level})`;
      ctx.fillRect(0, 0, 64, 64);
      made.set(level, shaded);
    }
    return shaded;
  };
}

export interface PaintOptions {
  /** Drawn for slim (3-pixel) arms. */
  slim?: boolean;
  /** The canvas's size in CSS pixels, square; drawn at the screen's own density. */
  size: number;
  /** Degrees the figure is turned by: `CARD_TURN` by default, 0 facing the viewer. */
  turn?: number;
}

/**
 * Draws a skin's 64×64 drawing (`readSkin(png).drawing`) worn onto a canvas, filling it. The
 * canvas's own pixels are set to `size` times the screen's density, so it stays sharp.
 */
export function paintSkin(canvas: HTMLCanvasElement, drawing: Uint8Array | Uint8ClampedArray, { slim = false, size, turn = CARD_TURN }: PaintOptions): void {
  const texture = document.createElement('canvas');
  texture.width = 64;
  texture.height = 64;
  texture.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(drawing), 64, 64), 0, 0);
  const shade = shadesOf(texture);

  const ratio = globalThis.devicePixelRatio || 1;
  canvas.width = Math.round(size * ratio);
  canvas.height = Math.round(size * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const parts = posedOf(slim, turn);
  const fit = fitOf(parts, canvas.width, canvas.height);

  /** The faces of one box turned to the viewer, each its rectangle of the texture. */
  const drawFaces = (faces: Face[], seen: (point: Vec) => Vec, turned: (direction: Vec) => Vec, layer: 0 | 1) => {
    for (const face of faces) {
      const facing = normal(turned(cross(face.down, face.across)));
      if (facing[2] <= 1e-6) continue;
      ctx.setTransform(...placeOf(face, seen, fit));
      const [x, y, w, h] = face.rect;
      // The base a hair larger than its face; the outer layer exactly its size, holes and all.
      const bleed = layer === 0 ? SEAM : 0;
      ctx.drawImage(shade(brightOf(facing)), x, y, w, h, -bleed, -bleed, 1 + 2 * bleed, 1 + 2 * bleed);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  for (const one of parts) {
    drawFaces(one.base, one.seen, one.turned, 0);
    drawFaces(one.outer, one.seen, one.turned, 1);
  }
}
