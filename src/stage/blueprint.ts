import type { Nbt } from '../builds/axiom.js';
import type { Project } from './bbmodel.js';
import { pace } from './pace.js';

/**
 * A build as a Blockbench project: every block drawn with the game's own block model and
 * textures, so the 3D stage draws a build the way it draws any model, as mosaicary.com does.
 *
 * <h2>Why a project</h2>
 *
 * A Minecraft block model is the format Blockbench grew out of: boxes with a texture and
 * a UV square on each face, turned in quarter steps. Written out as a project it needs no
 * renderer of its own, and the figure it makes turns, comes closer and is photographed
 * like every other model on the site.
 *
 * <h2>Blocks the game draws with code</h2>
 *
 * Chests, shulker boxes, banners, heads, the decorated pot, the conduit, the copper golem
 * statue, fluids and the end portal have no block model: the game draws them with entity
 * models. Each is drawn here from boxes in the places and texture squares the game's own
 * models use, front to the north, then turned by the block's facing or rotation.
 *
 * <h2>Where the files come from</h2>
 *
 * Nothing of the game is in this file. Block states, models and textures are asked of a
 * `BlockSource` (src/viewer/blocks.ts): a folder the `mosaicary-blocks` installer laid out from
 * the player's own copy of the game, or from Mojang's servers. They are Mojang's, and never part
 * of this package.
 */

/** One block of a blueprint, in blueprint space. */
export interface PlacedBlock {
  x: number;
  y: number;
  z: number;
  /** Without the `minecraft:` in front. */
  name: string;
  props: Record<string, string>;
}

/** A texture as the project carries it: a PNG data URL and its size. */
export interface BlockTexture {
  source: string;
  width: number;
  height: number;
}

/** Where block states, models and textures come from. */
export interface BlockSource {
  blockstate(name: string): unknown;
  model(name: string): unknown;
  /**
   * A texture by its path under `textures/` (`block/stone.png`), multiplied by a tint when
   * given, and cut to its first frame when asked (an animated block texture is a strip).
   */
  texture(path: string, tint: [number, number, number] | null, firstFrame: boolean): Promise<BlockTexture | null>;
}

const AIR = new Set(['air', 'cave_air', 'void_air', 'structure_void', 'barrier', 'light', 'moving_piston']);

/** Whether a block is one nothing is drawn for: air, and the markers only builders see. */
export function drawsNothing(name: string): boolean {
  return AIR.has(name);
}

/**
 * The most a blueprint may hold to be drawn in a browser: blocks read, and boxes left once
 * hidden faces are dropped. Measured on the Community Blueprint Pack (4022 themed
 * blueprints, median 344 blocks): drawn in a headless Chrome, 64 000 boxes took seconds,
 * 92 000 sixteen, 111 000 thirty-five and 160 000 over three minutes. Boxes do not follow
 * blocks: fences and rails make several per block, and a road of 2.4 million blocks is
 * 333 000 once its buried faces go. The block ceiling stops the reading before it fills
 * memory; the box ceiling is the one that matters. 45 blueprints of that pack are over it.
 */
export const BLUEPRINT_MOST_BLOCKS = 500_000;
export const BLUEPRINT_MOST_BOXES = 100_000;

/** A blueprint too big to draw here; the picture Axiom made stands in for it. */
export class TooBigToDraw extends Error {
  constructor(readonly blocks: number) {
    super(`too big to draw: ${blocks} blocks`);
  }
}

/** The blocks of a blueprint's contents: Minecraft's sections, palette and packed indices. */
export function blueprintBlocks(root: { [name: string]: Nbt }): PlacedBlock[] {
  const out: PlacedBlock[] = [];
  const regions = Array.isArray(root.BlockRegion) ? root.BlockRegion : [];
  for (const one of regions) {
    const section = one as { X?: number; Y?: number; Z?: number; BlockStates?: { palette?: Nbt[]; data?: BigInt64Array } };
    const palette = (section.BlockStates?.palette ?? []) as { Name?: string; Properties?: Record<string, string> }[];
    const data = section.BlockStates?.data;
    if (!palette.length) continue;
    // Packed as the game packs a chunk section: whole entries to a long, never across two,
    // at least four bits each, y then z then x.
    const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
    const per = Math.floor(64 / bits);
    const mask = (1n << BigInt(bits)) - 1n;
    const [sx, sy, sz] = [section.X ?? 0, section.Y ?? 0, section.Z ?? 0];
    for (let i = 0; i < 4096; i++) {
      let index = 0;
      if (palette.length > 1 && data) {
        const word = data[Math.floor(i / per)];
        if (word === undefined) break;
        index = Number((BigInt.asUintN(64, word) >> BigInt((i % per) * bits)) & mask);
      }
      const state = palette[index];
      const name = String(state?.Name ?? '').replace(/^minecraft:/, '');
      if (!name || AIR.has(name)) continue;
      if (out.length >= BLUEPRINT_MOST_BLOCKS) throw new TooBigToDraw(out.length);
      out.push({ x: sx * 16 + (i & 15), y: sy * 16 + (i >> 8), z: sz * 16 + ((i >> 4) & 15), name, props: state?.Properties ?? {} });
    }
  }
  return out;
}

// ------------------------------------------------------------------ block models

interface Face {
  uv?: number[];
  texture?: string;
  cullface?: string;
  rotation?: number;
  tintindex?: number;
}
interface Element {
  from: number[];
  to: number[];
  rotation?: { origin: number[]; axis: 'x' | 'y' | 'z'; angle: number };
  faces?: Record<string, Face>;
}
interface Model {
  textures: Record<string, unknown>;
  elements: Element[] | null;
}
interface Applied {
  model: string;
  x?: number;
  y?: number;
}

const SIDES = ['north', 'east', 'south', 'west', 'up', 'down'] as const;
type Side = (typeof SIDES)[number];
const STEP: Record<Side, [number, number, number]> = {
  north: [0, 0, -1],
  south: [0, 0, 1],
  east: [1, 0, 0],
  west: [-1, 0, 0],
  up: [0, 1, 0],
  down: [0, -1, 0],
};

/** The biome colours the game multiplies tinted faces by, for one temperate place. */
const TINTS: Record<string, [number, number, number]> = {
  grass: [145, 189, 89],
  foliage: [119, 171, 47],
  spruce: [97, 153, 97],
  birch: [128, 167, 85],
  mangrove: [146, 198, 72],
  lily: [32, 128, 48],
  water: [63, 118, 228],
};

/**
 * The colour a face marked for tinting is multiplied by, or none.
 *
 * The mark is in the model, the colour in the game's code, and a block the code gives no
 * colour stays as drawn: cherry and pale oak leaves share the tinted leaves model and are
 * pink and grey, not green.
 */
function tintOf(block: PlacedBlock): [number, number, number] | null {
  const name = block.name;
  if (name.includes('water') || name === 'bubble_column') return TINTS.water!;
  if (name === 'cherry_leaves' || name === 'pale_oak_leaves') return null;
  if (name === 'spruce_leaves') return TINTS.spruce!;
  if (name === 'birch_leaves') return TINTS.birch!;
  if (name === 'mangrove_leaves') return TINTS.mangrove!;
  if (name.includes('leaves') || name.includes('vine')) return TINTS.foliage!;
  if (name === 'lily_pad') return TINTS.lily!;
  if (name === 'redstone_wire') return wireColour(Number(block.props.power ?? 0));
  return TINTS.grass!;
}

/** Redstone dust by its power, as the game colours it: dark red unlit, bright red at 15. */
function wireColour(power: number): [number, number, number] {
  const f = Math.max(0, Math.min(15, power || 0)) / 15;
  const r = f * 0.6 + (f > 0 ? 0.4 : 0.3);
  const g = Math.max(0, Math.min(1, f * f * 0.7 - 0.5));
  const b = Math.max(0, Math.min(1, f * f * 0.6 - 0.7));
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/** Blocks a neighbour's face is seen through, whatever their shape. */
const SEE_THROUGH = /glass|leaves|ice$|slime|honey|spawner|grate|scaffolding|mangrove_roots|vault|trial_spawner|beacon/;

/** The game's own UV for a face of a box when the model gives none. */
function defaultUv(side: Side, from: number[], to: number[]): number[] {
  const [x0, y0, z0] = from as [number, number, number];
  const [x1, y1, z1] = to as [number, number, number];
  switch (side) {
    case 'down':
      return [x0, 16 - z1, x1, 16 - z0];
    case 'up':
      return [x0, z0, x1, z1];
    case 'north':
      return [16 - x1, 16 - y1, 16 - x0, 16 - y0];
    case 'south':
      return [x0, 16 - y1, x1, 16 - y0];
    case 'west':
      return [z0, 16 - y1, z1, 16 - y0];
    case 'east':
      return [16 - z1, 16 - y1, 16 - z0, 16 - y0];
  }
}

/** Box UV of a cube of native size w×h×d at (u, v), per side, as the game and Blockbench lay it out. */
function boxFaces(u: number, v: number, w: number, h: number, d: number): Record<Side, number[]> {
  return {
    east: [u, v + d, u + d, v + d + h],
    west: [u + d + w, v + d, u + d + w + d, v + d + h],
    up: [u + d + w, v + d, u + d, v],
    down: [u + d + 2 * w, v, u + d + w, v + d],
    south: [u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h],
    north: [u + d, v + d, u + d + w, v + d + h],
  };
}

// ------------------------------------------------------------------ blocks drawn with code

/** One box of a block the game draws with code, in block pixels, front to the north. */
interface Part {
  from: number[];
  to: number[];
  tex: string;
  tint?: [number, number, number];
  /** Cut an animated strip to its first square. */
  frame?: boolean;
  /** A box laid out on its texture at native size w×h×d from (u, v)… */
  box?: [number, number, number, number, number];
  /** …or a UV square per side, in the texture's own pixels. */
  faces?: Partial<Record<Side, number[]>>;
}

const DYES: Record<string, [number, number, number]> = {
  white: [249, 255, 254], orange: [249, 128, 29], magenta: [199, 78, 189], light_blue: [58, 179, 218],
  yellow: [254, 216, 61], lime: [128, 199, 31], pink: [243, 139, 170], gray: [71, 79, 82],
  light_gray: [157, 157, 151], cyan: [22, 156, 156], purple: [137, 50, 184], blue: [60, 68, 170],
  brown: [131, 84, 50], green: [94, 124, 22], red: [176, 46, 38], black: [29, 29, 33],
};
const COLOURS = Object.keys(DYES).sort((a, b) => b.length - a.length);
const colourOf = (name: string) => COLOURS.find((one) => name.startsWith(one + '_'));

/** The game's facing as a quarter turn about Y, the front to the north at nought. */
const FACING_Y: Record<string, number> = { north: 0, east: 90, south: 180, west: 270 };

const HEADS: Record<string, { tex: string; wide?: boolean; hat?: boolean; dragon?: boolean }> = {
  skeleton_skull: { tex: 'entity/skeleton/skeleton.png' },
  wither_skeleton_skull: { tex: 'entity/skeleton/wither_skeleton.png' },
  zombie_head: { tex: 'entity/zombie/zombie.png' },
  creeper_head: { tex: 'entity/creeper/creeper.png' },
  piglin_head: { tex: 'entity/piglin/piglin.png', wide: true },
  // With no owner written down, the game shows Steve too.
  player_head: { tex: 'entity/player/wide/steve.png', hat: true },
  dragon_head: { tex: 'entity/enderdragon/dragon.png', dragon: true },
};

function headParts(kind: string, wall: boolean): Part[] {
  const head = HEADS[kind]!;
  const y0 = wall ? 4 : 0;
  if (head.dragon) return [{ from: [2, y0, wall ? 4 : 2], to: [14, y0 + 12, wall ? 16 : 14], tex: head.tex, box: [176, 44, 16, 16, 16] }];
  const width = head.wide ? 10 : 8;
  const x0 = 8 - width / 2;
  const z0 = wall ? 8 : 4;
  const parts: Part[] = [{ from: [x0, y0, z0], to: [x0 + width, y0 + 8, z0 + 8], tex: head.tex, box: [0, 0, width, 8, 8] }];
  if (head.hat) parts.push({ from: [x0 - 0.25, y0 - 0.25, z0 - 0.25], to: [x0 + width + 0.25, y0 + 8.25, z0 + 8.25], tex: head.tex, box: [32, 0, 8, 8, 8] });
  return parts;
}

function chestParts(name: string, props: Record<string, string>): Part[] {
  const copper = /^(waxed_)?(exposed_|weathered_|oxidized_)?copper_chest$/.exec(name);
  let base = name === 'ender_chest' ? 'ender' : name === 'trapped_chest' ? 'trapped' : 'normal';
  if (copper) base = 'copper' + (copper[2] ? '_' + copper[2].replace('_', '') : '');
  const type = props.type ?? 'single';
  if (type === 'single') {
    const tex = `entity/chest/${base}.png`;
    return [
      { from: [1, 0, 1], to: [15, 10, 15], tex, box: [0, 19, 14, 10, 14] },
      { from: [1, 9, 1], to: [15, 14, 15], tex, box: [0, 0, 14, 5, 14] },
      { from: [7, 7, 0], to: [9, 11, 1], tex, box: [0, 0, 2, 4, 1] },
    ];
  }
  // A half of a double chest: fifteen pixels wide, reaching the other half.
  const tex = `entity/chest/${base}_${type}.png`;
  const [x0, x1] = type === 'left' ? [0, 15] : [1, 16];
  return [
    { from: [x0, 0, 1], to: [x1, 10, 15], tex, box: [0, 19, 15, 10, 14] },
    { from: [x0, 9, 1], to: [x1, 14, 15], tex, box: [0, 0, 15, 5, 14] },
  ];
}

function bannerParts(name: string, wall: boolean): Part[] {
  const tint = DYES[colourOf(name) ?? 'white'];
  // The game draws a banner at two thirds of its model's size.
  const s = 2 / 3;
  if (wall) {
    return [
      { from: [8 - 10 * s, 13.5, 14], to: [8 + 10 * s, 13.5 + 2 * s, 16], tex: 'entity/banner/banner_base.png', box: [0, 42, 20, 2, 2] },
      { from: [8 - 10 * s, 13.5 - 40 * s, 14 - s], to: [8 + 10 * s, 13.5, 14], tex: 'entity/banner/base.png', tint, box: [0, 0, 20, 40, 1] },
    ];
  }
  return [
    { from: [8 - s, 0, 8 - s], to: [8 + s, 42 * s, 8 + s], tex: 'entity/banner/banner_base.png', box: [44, 0, 2, 42, 2] },
    { from: [8 - 10 * s, 40 * s, 8 - s], to: [8 + 10 * s, 42 * s, 8 + s], tex: 'entity/banner/banner_base.png', box: [0, 42, 20, 2, 2] },
    { from: [8 - 10 * s, 0.5 * s, 8 - 2 * s], to: [8 + 10 * s, 40.5 * s, 8 - s], tex: 'entity/banner/base.png', tint, box: [0, 0, 20, 40, 1] },
  ];
}

const ALL_SIDES = (uv: number[]) => Object.fromEntries(SIDES.map((side) => [side, uv])) as Record<Side, number[]>;

const SIDEWAYS = ['north', 'east', 'south', 'west'];
const SIXTEEN = Array.from({ length: 16 }, (_, at) => String(at));

/**
 * The properties `drawnByCode` reads that the block's state file does not list, with their values:
 * the game keeps a chest's facing in the block, but its state file names one model for all of
 * them, so whoever places one learns of the facing only from here. Null for any other block.
 */
export function propsDrawnByCode(name: string): Record<string, string[]> | null {
  if (/(^|_)chest$/.test(name)) return { facing: SIDEWAYS, type: ['single', 'left', 'right'] };
  if (name.endsWith('shulker_box')) return { facing: ['up', 'down', ...SIDEWAYS] };
  if (name.endsWith('_wall_banner') || /_wall_(head|skull)$/.test(name)) return { facing: SIDEWAYS };
  if (name.endsWith('_banner') || HEADS[name]) return { rotation: SIXTEEN };
  if (name === 'decorated_pot' || name.endsWith('copper_golem_statue')) return { facing: SIDEWAYS };
  return null;
}

/** A block the game draws with code: its boxes and its turn. Null for one with a block model. */
function drawnByCode(name: string, props: Record<string, string>): { parts: Part[]; turn: { x: number; y: number } } | null {
  const turn = () =>
    props.rotation !== undefined ? { x: 0, y: Number(props.rotation) * 22.5 + 180 } : { x: 0, y: FACING_Y[props.facing ?? 'north'] ?? 0 };
  if (/(^|_)chest$/.test(name)) return { parts: chestParts(name, props), turn: turn() };
  if (name.endsWith('shulker_box')) {
    const colour = colourOf(name);
    const tex = colour ? `entity/shulker/shulker_${colour}.png` : 'entity/shulker/shulker.png';
    const facing = props.facing ?? 'up';
    return {
      parts: [
        { from: [0.01, 0, 0.01], to: [15.99, 8, 15.99], tex, box: [0, 28, 16, 8, 16] },
        { from: [0, 4, 0], to: [16, 16, 16], tex, box: [0, 0, 16, 12, 16] },
      ],
      // As an end rod turns: pointing up at rest, down by a half turn, sideways by a quarter.
      turn: facing === 'up' ? { x: 0, y: 0 } : facing === 'down' ? { x: 180, y: 0 } : { x: 90, y: FACING_Y[facing] ?? 0 },
    };
  }
  if (name.endsWith('_wall_banner')) return { parts: bannerParts(name, true), turn: turn() };
  if (name.endsWith('_banner')) return { parts: bannerParts(name, false), turn: turn() };
  const wallHead = /^(.*)_wall_(head|skull)$/.exec(name);
  if (wallHead) return { parts: headParts(`${wallHead[1]}_${wallHead[2]}`, true), turn: turn() };
  if (HEADS[name]) return { parts: headParts(name, false), turn: turn() };
  if (name === 'water' || name === 'lava' || name === 'bubble_column') {
    // A source a little under a full block; a flowing level the lower the further it ran.
    const level = Number(props.level ?? 0);
    const top = level === 0 || level >= 8 ? 14.2 : Math.max(2, 14 - level * 1.75);
    const lava = name === 'lava';
    const faces = ALL_SIDES([0, 16 - top, 16, 16]);
    faces.up = [0, 0, 16, 16];
    faces.down = [0, 0, 16, 16];
    return {
      parts: [{ from: [0, 0, 0], to: [16, top, 16], tex: lava ? 'block/lava_still.png' : 'block/water_still.png', ...(lava ? {} : { tint: TINTS.water }), frame: true, faces }],
      turn: { x: 0, y: 0 },
    };
  }
  if (name === 'decorated_pot') {
    return {
      parts: [
        { from: [1, 0, 1], to: [15, 16, 15], tex: 'entity/decorated_pot/decorated_pot_side.png', faces: { north: [1, 0, 15, 16], south: [1, 0, 15, 16], east: [1, 0, 15, 16], west: [1, 0, 15, 16] } },
        { from: [1, 0, 1], to: [15, 16, 15], tex: 'entity/decorated_pot/decorated_pot_base.png', faces: { up: [0, 13, 14, 27], down: [14, 13, 28, 27] } },
        { from: [4, 16, 4], to: [12, 19, 12], tex: 'entity/decorated_pot/decorated_pot_base.png', box: [0, 0, 8, 3, 8] },
      ],
      turn: turn(),
    };
  }
  if (name === 'conduit') return { parts: [{ from: [5, 5, 5], to: [11, 11, 11], tex: 'entity/conduit/base.png', box: [0, 0, 6, 6, 6] }], turn: { x: 0, y: 0 } };
  if (name.endsWith('copper_golem_statue')) {
    const stage = /(exposed|weathered|oxidized)/.exec(name)?.[1];
    const tex = `entity/copper_golem/copper_golem${stage ? '_' + stage : ''}.png`;
    return {
      parts: [
        { from: [4, 5, 5], to: [12, 11, 11], tex, box: [0, 15, 8, 6, 6] },
        { from: [4, 11, 4], to: [12, 16, 12], tex, box: [0, 0, 8, 5, 8] },
        { from: [2, 5, 6], to: [4, 11, 10], tex, box: [36, 16, 2, 6, 4] },
        { from: [12, 5, 6], to: [14, 11, 10], tex, box: [50, 16, 2, 6, 4] },
        { from: [4, 0, 6], to: [8, 5, 10], tex, box: [0, 27, 4, 5, 4] },
        { from: [8, 0, 6], to: [12, 5, 10], tex, box: [16, 27, 4, 5, 4] },
      ],
      turn: turn(),
    };
  }
  if (name === 'end_portal') return { parts: [{ from: [0, 12, 0], to: [16, 12.01, 16], tex: 'entity/end_portal/end_portal.png', faces: { up: [0, 0, 64, 64], down: [0, 0, 64, 64] } }], turn: { x: 0, y: 0 } };
  if (name === 'end_gateway') return { parts: [{ from: [0, 0, 0], to: [16, 16, 16], tex: 'entity/end_portal/end_portal.png', faces: ALL_SIDES([0, 0, 64, 64]) }], turn: { x: 0, y: 0 } };
  return null;
}

// ------------------------------------------------------------------ the project

/**
 * The project of a blueprint's blocks, its textures read through `source`. Paced (shared/pace.ts):
 * a large blueprint is seconds of this, and `signal` ends it when the page no longer wants it.
 */
export async function blueprintProject(blocks: PlacedBlock[], source: BlockSource, name: string, signal?: AbortSignal): Promise<Project> {
  const uuid = ids();
  const step = pace(signal);
  const models = new Map<string, Model | null>();
  const modelOf = (ref: string): Model | null => {
    const key = ref.replace(/^minecraft:/, '').replace(/^block\//, '');
    if (models.has(key)) return models.get(key)!;
    models.set(key, null);
    const raw = source.model(key) as { parent?: string; textures?: Record<string, unknown>; elements?: Element[] } | null;
    if (!raw) return null;
    const parent = raw.parent ? modelOf(raw.parent) : null;
    const made: Model = { textures: { ...(parent?.textures ?? {}), ...(raw.textures ?? {}) }, elements: raw.elements ?? parent?.elements ?? null };
    models.set(key, made);
    return made;
  };
  const textureName = (textures: Record<string, unknown>, key: string, depth = 0): string | null => {
    let value = textures[key.replace(/^#/, '')];
    if (value && typeof value === 'object') value = (value as { sprite?: string }).sprite;
    if (typeof value !== 'string' || depth > 8) return null;
    if (value.startsWith('#')) return textureName(textures, value, depth + 1);
    return value.replace(/^minecraft:/, '').replace(/^block\//, '');
  };
  const appliedOf = (block: PlacedBlock): Applied[] => {
    const states = source.blockstate(block.name) as { variants?: Record<string, Applied | Applied[]>; multipart?: { when?: Record<string, unknown>; apply: Applied | Applied[] }[] } | null;
    if (!states) return [];
    const has = (when: Record<string, unknown>) => Object.entries(when).every(([key, value]) => String(value).split('|').includes(String(block.props[key])));
    const first = (one: Applied | Applied[]) => (Array.isArray(one) ? one[0]! : one);
    if (states.variants) {
      for (const [key, value] of Object.entries(states.variants)) {
        const when = key === '' ? {} : Object.fromEntries(key.split(',').map((pair) => pair.split('=')));
        if (has(when)) return [first(value)];
      }
      return [];
    }
    const out: Applied[] = [];
    for (const part of states.multipart ?? []) {
      const when = part.when as { OR?: Record<string, unknown>[]; AND?: Record<string, unknown>[] } | undefined;
      const ok = !when || (when.OR ? when.OR.some(has) : when.AND ? when.AND.every(has) : has(when as Record<string, unknown>));
      if (ok) out.push(first(part.apply));
    }
    return out;
  };

  // Which places hold a full, solid block, so a face against one is left out: in a build of
  // a few thousand blocks most faces are inside walls nobody can see.
  const at = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const solid = new Set<string>();
  for (const block of blocks) {
    if (SEE_THROUGH.test(block.name)) continue;
    const applied = appliedOf(block);
    if (applied.length !== 1) continue;
    const elements = modelOf(applied[0]!.model)?.elements;
    if (elements?.length === 1) {
      const [element] = elements;
      if (element!.from.every((v) => v === 0) && element!.to.every((v) => v === 16)) solid.add(at(block.x, block.y, block.z));
    }
  }

  const textures: Project[] = [];
  const textureIds = new Map<string, number | null>();
  const textureFor = async (path: string, tint: [number, number, number] | null, firstFrame: boolean): Promise<number | null> => {
    const key = `${path}|${tint?.join(',') ?? ''}|${firstFrame}`;
    if (textureIds.has(key)) return textureIds.get(key)!;
    textureIds.set(key, null);
    const image = await source.texture(path, tint, firstFrame);
    if (!image) return null;
    const id = textures.length;
    // Block textures are laid out in sixteenths, as block models give their UVs; entity
    // textures in their own pixels, as the game's entity models do.
    const block = path.startsWith('block/');
    textures.push({
      name: key,
      id: String(id),
      uuid: uuid(),
      width: image.width,
      height: image.height,
      uv_width: block ? 16 : image.width,
      uv_height: block ? 16 : image.height,
      source: image.source,
    });
    textureIds.set(key, id);
    return id;
  };

  const elements: Project[] = [];
  const groups: Project[] = [];
  const outliner: unknown[] = [];
  const turned = (block: PlacedBlock, ids: string[], turn: { x: number; y: number }) => {
    if (!ids.length) return;
    if (!turn.x && !turn.y) {
      outliner.push(...ids);
      return;
    }
    // The block's own turn, as the game makes it: about Y, then X, both the other way round.
    const group = uuid();
    groups.push({ name: block.name, uuid: group, origin: [block.x * 16 + 8, block.y * 16 + 8, block.z * 16 + 8], rotation: [-turn.x, -turn.y, 0] });
    outliner.push({ uuid: group, children: ids });
  };

  for (const block of blocks) {
    if (step.due()) await step.rest();
    const base = [block.x * 16, block.y * 16, block.z * 16];
    const drawn = drawnByCode(block.name, block.props);
    if (drawn) {
      const ids: string[] = [];
      for (const part of drawn.parts) {
        const texture = await textureFor(part.tex, part.tint ?? null, !!part.frame);
        if (texture === null) continue;
        const uvs = part.box ? boxFaces(...part.box) : part.faces ?? {};
        const faces: Project = {};
        for (const [side, uv] of Object.entries(uvs)) faces[side] = { uv, texture };
        if (elements.length >= BLUEPRINT_MOST_BOXES) throw new TooBigToDraw(blocks.length);
        const id = uuid();
        elements.push(cube(block.name, id, base, part.from, part.to, [base[0]! + 8, base[1]! + 8, base[2]! + 8], [0, 0, 0], faces));
        ids.push(id);
      }
      turned(block, ids, drawn.turn);
      continue;
    }
    for (const applied of appliedOf(block)) {
      const model = modelOf(applied.model);
      if (!model?.elements) continue;
      const ids: string[] = [];
      for (const element of model.elements) {
        const faces: Project = {};
        for (const side of SIDES) {
          const face = element.faces?.[side];
          if (!face) continue;
          // A face against a solid neighbour is never seen. Its side is the model's, before
          // the block's turn; turned blocks are not culled, which only costs a few faces.
          if (face.cullface && !applied.x && !applied.y) {
            const [dx, dy, dz] = STEP[face.cullface as Side] ?? [0, 0, 0];
            if (solid.has(at(block.x + dx, block.y + dy, block.z + dz))) continue;
          }
          const name = textureName(model.textures, face.texture ?? '');
          if (!name) continue;
          const texture = await textureFor(`block/${name}.png`, face.tintindex !== undefined ? tintOf(block) : null, true);
          if (texture === null) continue;
          faces[side] = { uv: face.uv ?? defaultUv(side, element.from, element.to), texture, ...(face.rotation ? { rotation: face.rotation } : {}) };
        }
        if (!Object.keys(faces).length) continue;
        // Every side not drawn is hidden outright: left out, it is a side with no texture,
        // painted in marker colours, and a flat element's back shows through its front.
        for (const side of SIDES) faces[side] ??= { texture: null };
        const rotation = [0, 0, 0];
        let origin = [base[0]! + 8, base[1]! + 8, base[2]! + 8];
        if (element.rotation) {
          rotation[{ x: 0, y: 1, z: 2 }[element.rotation.axis]] = element.rotation.angle;
          origin = element.rotation.origin.map((v, i) => base[i]! + v);
        }
        if (elements.length >= BLUEPRINT_MOST_BOXES) throw new TooBigToDraw(blocks.length);
        const id = uuid();
        elements.push(cube(block.name, id, base, element.from, element.to, origin, rotation, faces));
        ids.push(id);
      }
      turned(block, ids, { x: applied.x ?? 0, y: applied.y ?? 0 });
    }
  }

  return {
    meta: { format_version: '4.10', model_format: 'free', box_uv: false },
    name,
    resolution: { width: 16, height: 16 },
    elements,
    groups,
    outliner,
    textures,
  };
}

function cube(name: string, id: string, base: number[], from: number[], to: number[], origin: number[], rotation: number[], faces: Project): Project {
  return {
    name,
    type: 'cube',
    uuid: id,
    box_uv: false,
    rescale: false,
    from: from.map((v, i) => base[i]! + v),
    to: to.map((v, i) => base[i]! + v),
    origin,
    rotation,
    faces,
  };
}

/**
 * Ids for the cubes and groups of one project, unique within it; nothing reads them as real
 * uuids. Counted per project, so that the same blueprint always comes out the same, and two
 * built at once do not share a count.
 */
function ids(): () => string {
  let counter = 0;
  return () => `b1000000-0000-4000-8000-${(++counter).toString(16).padStart(12, '0')}`;
}
