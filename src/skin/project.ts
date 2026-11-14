import type { Project } from '../stage/bbmodel.js';
import { bodyOf, type Arms, type Part } from './sheet.js';

/**
 * The model a skin is painted on, as a Blockbench project: the body mosaicary.com's window shows,
 * made the same way, so that the 3D viewer (`<mosaicary-skin>`) draws it with the site's own
 * drawing code and its two clips, standing and walking.
 *
 * Built in Blockbench's own skin format: box UV, one texture, bones that turn. The texture is the
 * skin as drawn, see-through places kept, embedded, so it needs nothing from outside.
 */

/** A part's outer box: its own grown side by side by `reach`. */
function reached(part: Part): { from: [number, number, number]; to: [number, number, number] } {
  const [lx, hx, ly, hy, lz, hz] = part.reach!;
  return {
    from: [part.from[0] - lx, part.from[1] - ly, part.from[2] - lz],
    to: [part.to[0] + hx, part.to[1] + hy, part.to[2] + hz],
  };
}

/**
 * A key of a clip: one value per axis at a moment, in degrees. Linear between keys and written as
 * plain numbers, which is all standing and walking need.
 */
function keys(times: number[], values: [number, number, number][]): Project[] {
  return times.map((time, i) => ({
    channel: 'rotation',
    time,
    interpolation: 'catmullrom',
    data_points: [{ x: values[i]![0], y: values[i]![1], z: values[i]![2] }],
  }));
}

/** The bone the whole body hangs from. */
export const SKIN_ROOT = 'skin-bone-root';

/** The two clips every skin has: standing, and walking. The bones are named by their uuids. */
function clipsOf(bone: Record<string, string>): Project[] {
  // Standing: the arms sway outward and back, slowly, as the game's idle does.
  const idle = {
    uuid: 'skin-idle',
    name: 'idle',
    loop: 'loop',
    length: 4,
    animators: {
      [bone.right_arm!]: { name: 'right_arm', type: 'bone', keyframes: keys([0, 2, 4], [[0, 0, 0], [-2, 0, 3], [0, 0, 0]]) },
      [bone.left_arm!]: { name: 'left_arm', type: 'bone', keyframes: keys([0, 2, 4], [[0, 0, 0], [2, 0, -3], [0, 0, 0]]) },
    },
  };
  // Walking: arms and legs swing against each other, a stride a second.
  const swing = 32;
  const walk = {
    uuid: 'skin-walk',
    name: 'walk',
    loop: 'loop',
    length: 1,
    animators: {
      [bone.right_arm!]: { name: 'right_arm', type: 'bone', keyframes: keys([0, 0.5, 1], [[swing, 0, 0], [-swing, 0, 0], [swing, 0, 0]]) },
      [bone.left_arm!]: { name: 'left_arm', type: 'bone', keyframes: keys([0, 0.5, 1], [[-swing, 0, 0], [swing, 0, 0], [-swing, 0, 0]]) },
      [bone.right_leg!]: { name: 'right_leg', type: 'bone', keyframes: keys([0, 0.5, 1], [[-swing, 0, 0], [swing, 0, 0], [-swing, 0, 0]]) },
      [bone.left_leg!]: { name: 'left_leg', type: 'bone', keyframes: keys([0, 0.5, 1], [[swing, 0, 0], [-swing, 0, 0], [swing, 0, 0]]) },
    },
  };
  return [idle, walk];
}

/** A skin's model, its texture a data URL of the skin as drawn (`readSkin(png)` and a canvas, or the file itself). */
export function skinProject(texture: string, arms: Arms, name = 'skin'): Project {
  const elements: Project[] = [];
  const outliner: Project[] = [];
  const bone: Record<string, string> = {};
  for (const part of bodyOf(arms)) {
    const base = `skin-${part.name}`;
    const outer = `skin-${part.name}-outer`;
    elements.push(
      {
        name: part.name,
        uuid: base,
        type: 'cube',
        box_uv: true,
        from: part.from,
        to: part.to,
        origin: part.pivot,
        ...(part.baseOff ? { inflate: part.baseOff } : {}),
        uv_offset: part.base,
      },
      {
        name: `${part.name}_outer`,
        uuid: outer,
        type: 'cube',
        box_uv: true,
        ...(part.reach ? reached(part) : { from: part.from, to: part.to, inflate: part.off }),
        origin: part.pivot,
        uv_offset: part.outer,
      },
    );
    const group = `skin-bone-${part.name}`;
    bone[part.name] = group;
    outliner.push({ name: part.name, uuid: group, origin: part.pivot, rotation: [0, 0, 0], children: [base, outer] });
  }
  return {
    meta: { format_version: '5.0', model_format: 'skin', box_uv: true },
    name,
    resolution: { width: 64, height: 64 },
    elements,
    outliner: [{ name: 'root', uuid: SKIN_ROOT, origin: [0, 12, 0], rotation: [0, 0, 0], children: outliner }],
    // Faces drawn from the front only: where two faces of touching boxes lie in one plane looking
    // opposite ways, drawn from both sides both were drawn there, and flickered as the limbs moved.
    textures: [{ name: 'skin', uuid: 'skin-texture', id: '0', source: texture, render_sides: 'front' }],
    animations: clipsOf(bone),
  };
}
