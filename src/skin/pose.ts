/**
 * A skin's figure as mosaicary.com draws every one: the twelve boxes mid-stride, turned to an
 * angle and looked at from a little above, without perspective, lit from above and in front.
 * The site's cards and its `/api/skins/{id}/render.png` stand on the same numbers, so a skin
 * drawn here looks as it does there.
 *
 * In the player's own terms: x to the wearer's left, y up from the feet, z towards the front,
 * in pixels. The viewer's: x right, y up, z towards them.
 */

import { dot, facesOf, minus, normal, plus, type Box, type Face, type Vec } from './faces.js';

export interface Part {
  from: Vec;
  to: Vec;
  /** Where the box's texture starts, for the base layer and for the outer one. */
  base: [number, number];
  outer: [number, number];
  /** How much bigger the outer layer is than the base, in pixels, on every side. */
  grow: number;
  /** The joint the box turns about. */
  pivot: Vec;
  /** Degrees about the joint: forward (the far end towards the front), and out from the body. */
  swing: number;
  spread: number;
}

/** The stride, in degrees: about what the game shows at a walk, a little short of a run. */
const LEG_SWING = 22;
const ARM_SWING = 26;
const ARM_SPREAD = 3;

/**
 * The twelve boxes in model pixels, in the step NameMC draws its shelf at: the left leg and
 * the right arm forward, the other two back, the arms a little away from the body. The joints
 * are the game's own.
 */
export function partsOf(slim: boolean): Part[] {
  const arm = slim ? 3 : 4;
  return [
    { from: [-4, 0, -2], to: [0, 12, 2], base: [0, 16], outer: [0, 32], grow: 0.25, pivot: [-2, 12, 0], swing: -LEG_SWING, spread: 0 },
    { from: [0, 0, -2], to: [4, 12, 2], base: [16, 48], outer: [0, 48], grow: 0.25, pivot: [2, 12, 0], swing: LEG_SWING, spread: 0 },
    {
      from: [-4 - arm, 12, -2],
      to: [-4, 24, 2],
      base: [40, 16],
      outer: [40, 32],
      grow: 0.25,
      pivot: [-5, 22, 0],
      swing: ARM_SWING,
      spread: ARM_SPREAD,
    },
    { from: [-4, 12, -2], to: [4, 24, 2], base: [16, 16], outer: [16, 32], grow: 0.25, pivot: [0, 12, 0], swing: 0, spread: 0 },
    {
      from: [4, 12, -2],
      to: [4 + arm, 24, 2],
      base: [32, 48],
      outer: [48, 48],
      grow: 0.25,
      pivot: [5, 22, 0],
      swing: -ARM_SWING,
      spread: ARM_SPREAD,
    },
    { from: [-4, 24, -4], to: [4, 32, 4], base: [0, 0], outer: [32, 0], grow: 0.5, pivot: [0, 24, 0], swing: 0, spread: 0 },
  ];
}

/** Looked at from this far above, in degrees. */
const PITCH = 20;

/** Where the light comes from, in the viewer's terms. */
export const LIGHT: Vec = normal([0.3, 0.75, 0.6]);

/** How bright a face is that looks this way, in the viewer's terms: half in shadow, the rest by the light. */
export const brightOf = (facing: Vec) => 0.5 + 0.5 * Math.max(0, dot(facing, LIGHT));

/** A brightness as a drawing keeps it, in thirty-seconds. */
export const levelOf = (bright: number) => Math.round(bright * 32) / 32;

/** A direction turned with a limb: forward about x first, then out from the body about z. */
function bend([x, y, z]: Vec, part: Part): Vec {
  const forward = (-part.swing * Math.PI) / 180;
  const [cf, sf] = [Math.cos(forward), Math.sin(forward)];
  const [y1, z1] = [y * cf - z * sf, y * sf + z * cf];
  // Out from the body is towards -x on the right side and +x on the left.
  const out = ((part.pivot[0] < 0 ? -part.spread : part.spread) * Math.PI) / 180;
  const [co, so] = [Math.cos(out), Math.sin(out)];
  return [x * co - y1 * so, x * so + y1 * co, z1];
}

/**
 * The camera, turned `turn` degrees from facing the figure (negative shows its right side): a
 * point or a direction of the model in the viewer's terms.
 */
function cameraOf(turn: number) {
  const yaw = (turn * Math.PI) / 180;
  const pitch = (PITCH * Math.PI) / 180;
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return ([x, y, z]: Vec): Vec => {
    const across = x * cy - z * sy;
    const toward = x * sy + z * cy;
    return [across, y * cp - toward * sp, toward * cp + y * sp];
  };
}

/** Where one part's outer layer reaches: a quarter or half a pixel off the base. */
export function layerOf(part: Part): Box {
  const g = part.grow;
  return { from: [part.from[0] - g, part.from[1] - g, part.from[2] - g], to: [part.to[0] + g, part.to[1] + g, part.to[2] + g] };
}

/** One box of the figure as the viewer sees it. */
export interface Posed {
  part: Part;
  /** How near its middle is, for drawing the farthest first. */
  depth: number;
  base: Face[];
  outer: Face[];
  /** The corners of everything it draws, outer layer included, to fit the figure by. */
  corners: [Vec, Vec];
  /** A point of the box where the viewer sees it: turned about the joint, then by the camera. */
  seen: (point: Vec) => Vec;
  /** A direction of the box as the viewer sees it. */
  turned: (direction: Vec) => Vec;
}

/** The figure turned `turn` degrees, its boxes the farthest first. */
export function posedOf(slim: boolean, turn: number): Posed[] {
  const camera = cameraOf(turn);
  const parts = partsOf(slim).map((part): Posed => {
    const size: Vec = [part.to[0] - part.from[0], part.to[1] - part.from[1], part.to[2] - part.from[2]];
    const g = part.grow;
    const layer = layerOf(part);
    const seen = (point: Vec) => camera(plus(bend(minus(point, part.pivot), part), part.pivot));
    const turned = (direction: Vec) => camera(bend(direction, part));
    const middle: Vec = [(part.from[0] + part.to[0]) / 2, (part.from[1] + part.to[1]) / 2, (part.from[2] + part.to[2]) / 2];
    return {
      part,
      depth: seen(middle)[2],
      base: facesOf(part.from, part.to, part.base, size),
      outer: facesOf([part.from[0] - g, part.from[1] - g, part.from[2] - g], [part.to[0] + g, part.to[1] + g, part.to[2] + g], part.outer, size),
      corners: [layer.from, layer.to],
      seen,
      turned,
    };
  });
  return parts.sort((a, b) => a.depth - b.depth);
}

/** How the figure sits in a picture: model pixels to picture pixels, and where its origin lands. */
export interface Fit {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** The figure fitted to a picture by the corners of every box as the viewer sees them: nine tenths of it, in the middle. */
export function fitOf(parts: Posed[], width: number, height: number): Fit {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { corners, seen } of parts) {
    const [a, b] = corners;
    for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) {
      const [sx, sy] = seen([x, y, z]);
      left = Math.min(left, sx);
      right = Math.max(right, sx);
      top = Math.min(top, -sy);
      bottom = Math.max(bottom, -sy);
    }
  }
  const room = width * 0.9;
  const scale = Math.min(room / (right - left), room / (bottom - top));
  return {
    scale,
    offsetX: (width - (right - left) * scale) / 2 - left * scale,
    offsetY: (height - (bottom - top) * scale) / 2 - top * scale,
  };
}

/** A map of the unit square onto the picture, as `setTransform` takes it: a, b, c, d, e, f. */
export type Placement = [number, number, number, number, number, number];

/** Where a face's rectangle lands in the picture. */
export function placeOf(face: Face, seen: (point: Vec) => Vec, { scale, offsetX, offsetY }: Fit): Placement {
  const [ox, oy] = seen(face.at);
  const [ax, ay] = seen(plus(face.at, face.across));
  const [dx, dy] = seen(plus(face.at, face.down));
  // The camera's y is up and the picture's is down.
  return [(ax - ox) * scale, (oy - ay) * scale, (dx - ox) * scale, (oy - dy) * scale, ox * scale + offsetX, -oy * scale + offsetY];
}

/** How much larger than itself a face of the base is drawn, as a share of its side: the seams between faces do not show the background through. */
export const SEAM = 0.01;
