/**
 * Where a skin's pictures land on its boxes: the faces of a box by Minecraft's box UV, and the
 * little vector arithmetic the figure is drawn with.
 *
 * In the player's own terms: x to the wearer's left, y up from the feet, z towards the front,
 * in pixels.
 */

export type Vec = [number, number, number];

export const plus = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scaled = (v: Vec, by: number): Vec => [v[0] * by, v[1] * by, v[2] * by];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function normal(v: Vec): Vec {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

export interface Face {
  /** The rectangle of the texture: x, y, width, height. */
  rect: [number, number, number, number];
  /**
   * Where the rectangle's top left corner lands, and where its two edges point, in the model.
   * Every face is written so that down × across points out of the box: the texture reads the
   * right way round from outside, and that is how a face turned away is told apart.
   */
  at: Vec;
  across: Vec;
  down: Vec;
}

/** The six faces of a box, by Minecraft's box UV. */
export function facesOf(from: Vec, to: Vec, [u, v]: readonly [number, number], size: Vec): Face[] {
  const [w, h, d] = size;
  const [x0, y0, z0] = from;
  const [x1, y1, z1] = to;
  const [wide, tall, deep] = [x1 - x0, y1 - y0, z1 - z0];
  return [
    // Front, then the wearer's left side, back, right side; the top, and the bottom.
    { rect: [u + d, v + d, w, h], at: [x0, y1, z1], across: [wide, 0, 0], down: [0, -tall, 0] },
    { rect: [u + d + w, v + d, d, h], at: [x1, y1, z1], across: [0, 0, -deep], down: [0, -tall, 0] },
    { rect: [u + 2 * d + w, v + d, w, h], at: [x1, y1, z0], across: [-wide, 0, 0], down: [0, -tall, 0] },
    { rect: [u, v + d, d, h], at: [x0, y1, z0], across: [0, 0, deep], down: [0, -tall, 0] },
    { rect: [u + d, v, w, d], at: [x0, y1, z0], across: [wide, 0, 0], down: [0, 0, deep] },
    { rect: [u + d + w, v, w, d], at: [x0, y0, z1], across: [wide, 0, 0], down: [0, 0, -deep] },
  ];
}

/** A box by two corners, the lowest and the highest. */
export interface Box {
  from: Vec;
  to: Vec;
}
