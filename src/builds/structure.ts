import { BLUEPRINT_LIMITS, looksLikeBlueprint, readBlueprint } from './axiom.js';
import {
  byte,
  bytes,
  compound,
  double,
  field,
  float,
  gunzip,
  gzip,
  int,
  ints,
  list,
  long,
  longs,
  numberOf,
  readRoot,
  short,
  string,
  textOf,
  writeNamed,
  type Compound,
  type Tag,
} from './nbt.js';

/**
 * A build of blocks, whichever mod saved it: Axiom's blueprint, Litematica's schematic or
 * WorldEdit's (the Sponge format). Each is read into one shape and written out of it, so a
 * build put up in any of the three can be taken away in any of the three.
 *
 * <h2>The shape</h2>
 *
 * A box around its blocks with its lowest corner at nought (around its entities, for a build
 * of displays alone), whatever empty edges the file had: its size, a palette of block states as the game
 * writes them ("minecraft:oak_stairs[facing=east,half=bottom]", air first), and one palette
 * index for every place in it, x fastest, then z, then y, the order Sponge stores them in.
 * Block entities (a chest's contents, a sign's words) and entities (among them the block,
 * item and text displays people build models from) go across as their own NBT, types kept,
 * with only their place set to the box.
 *
 * <h2>The formats</h2>
 *
 * - Axiom: read off Axiom 5.5's \`BlueprintIo\` (see shared/axiom.ts). Sections of 16³, each
 *   a palette and indices packed whole into longs, at least four bits each; what is not
 *   placed is \`structure_void\`. Block entities carry \`x y z id\`, entities their own NBT.
 * - Litematica: gzip NBT, one or more regions, each a palette (air first) and indices
 *   packed into longs across their edges, at least two bits each, y then z then x; a
 *   region's size may be negative, counting back from its position.
 * - Sponge (WorldEdit 7): gzip NBT, version 2 at the root or version 3 under \`Schematic\`;
 *   a palette of state names to numbers and the indices as variable-length integers.
 *
 * Plain functions over bytes, with no DOM: they run in a browser, a webview, Node and
 * Cloudflare Workers alike. Gzip is the platform's own (`CompressionStream`).
 */

export interface PlacedEntity {
  /** Its place in the box, in blocks. */
  pos: [number, number, number];
  id: string;
  /** Its NBT, \`id\` and \`Pos\` left out: those are the fields above. */
  data: Compound;
}

export interface PlacedBlockEntity {
  x: number;
  y: number;
  z: number;
  id: string;
  /** Its NBT, without \`x y z id\`. */
  data: Compound;
}

export interface Structure {
  name: string;
  author: string;
  tags: string[];
  /** The game's data version it was saved by, which tells the game how to update it. */
  dataVersion: number;
  /** Width (x), height (y) and length (z). */
  size: [number, number, number];
  /** Block states, the first one air. */
  palette: string[];
  /** A palette index for every place: x + z * width + y * width * length. */
  blocks: Uint32Array;
  blockEntities: PlacedBlockEntity[];
  entities: PlacedEntity[];
}

/** The formats a build may come in, by the names mosaicary.com gives them. */
export const STRUCTURE_FORMATS = {
  axiom_blueprint: { extension: 'bp' },
  litematica: { extension: 'litematic' },
  sponge_schematic: { extension: 'schem' },
} as const;
export type StructureFormat = keyof typeof STRUCTURE_FORMATS;

export function isStructureFormat(format: unknown): format is StructureFormat {
  return typeof format === 'string' && format in STRUCTURE_FORMATS;
}

/**
 * The most places a box may have to be turned into another format here: a quarter of a
 * gigabyte of places would not fit a page. 256 × 256 × 256 fits in 64 MB.
 */
export const STRUCTURE_MOST_PLACES = 256 * 256 * 256;

/** The most a Litematica or Sponge file may unpack to. */
const MOST_UNPACKED = BLUEPRINT_LIMITS.unpacked;

export class NotAStructure extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotAStructure';
  }
}

const AIR = 'minecraft:air';
const EMPTY = new Set(['minecraft:air', 'minecraft:cave_air', 'minecraft:void_air', 'minecraft:structure_void']);

// ------------------------------------------------------------------ telling them apart

/** Which of the three these bytes are, by their start; null for none of them. */
export async function structureFormatOf(data: Uint8Array): Promise<StructureFormat | null> {
  if (looksLikeBlueprint(data)) return 'axiom_blueprint';
  if (data.length < 2 || data[0] !== 0x1f || data[1] !== 0x8b) return null;
  try {
    const root = await rootOf(data);
    if (root.has('Regions') && root.has('Metadata')) return 'litematica';
    // Version 3 under Schematic, or (as some writers do) at the root; versions 1 and 2 at the root.
    if (root.has('Schematic') || root.has('Blocks') || root.has('Palette') || root.has('BlockData')) return 'sponge_schematic';
  } catch {
    return null;
  }
  return null;
}

async function rootOf(data: Uint8Array): Promise<Compound> {
  return readRoot(await gunzip(data, MOST_UNPACKED));
}

/** Any of the three, read into the common shape. */
export async function readStructure(data: Uint8Array): Promise<{ format: StructureFormat; structure: Structure }> {
  const format = await structureFormatOf(data);
  if (format === 'axiom_blueprint') return { format, structure: await fromBlueprint(data) };
  if (format === 'litematica') return { format, structure: fromLitematic(await rootOf(data)) };
  if (format === 'sponge_schematic') return { format, structure: fromSponge(await rootOf(data)) };
  throw new NotAStructure('not a blueprint, a Litematica schematic or a WorldEdit schematic');
}

/** Any of the three, written out of the common shape. */
export async function writeStructure(
  structure: Structure,
  format: StructureFormat,
  options: { thumbnail?: Uint8Array; now?: number } = {},
): Promise<Uint8Array> {
  if (format === 'axiom_blueprint') return toBlueprint(structure, options.thumbnail ?? BLANK_PNG);
  if (format === 'litematica') return gzip(writeNamed('', toLitematic(structure, options.now ?? Date.now())));
  return gzip(writeNamed('', toSponge(structure, options.now ?? Date.now())));
}

// ------------------------------------------------------------------ block states

/** "minecraft:oak_stairs[facing=east]" into its name and properties. */
export function parseState(state: string): { name: string; props: Record<string, string> } {
  const open = state.indexOf('[');
  const name = withSpace(open < 0 ? state : state.slice(0, open));
  const props: Record<string, string> = {};
  if (open >= 0) {
    for (const pair of state.slice(open + 1, state.lastIndexOf(']')).split(',')) {
      const at = pair.indexOf('=');
      if (at > 0) props[pair.slice(0, at).trim()] = pair.slice(at + 1).trim();
    }
  }
  return { name, props };
}

/** The other way, properties in name order, as the game writes them. */
export function stateText(name: string, props: Record<string, string>): string {
  const keys = Object.keys(props).sort();
  return keys.length ? `${withSpace(name)}[${keys.map((key) => `${key}=${props[key]}`).join(',')}]` : withSpace(name);
}

function withSpace(name: string): string {
  const trimmed = name.trim();
  return trimmed.includes(':') ? trimmed : `minecraft:${trimmed}`;
}

/** A palette entry as Axiom and Litematica keep one: \`{Name, Properties}\`. */
function stateFromTag(tag: Tag | undefined): string {
  if (tag?.type !== 'compound') return AIR;
  const props: Record<string, string> = {};
  const properties = field(tag.value, 'Properties', 'compound');
  if (properties) for (const [key, value] of properties.value) props[key] = textOf(value);
  return stateText(textOf(tag.value.get('Name'), AIR), props);
}

function stateToTag(state: string): Tag {
  const { name, props } = parseState(state);
  const entries = Object.entries(props);
  return compound({
    Name: string(name),
    Properties: entries.length ? compound(Object.fromEntries(entries.map(([key, value]) => [key, string(value)]))) : undefined,
  });
}

// ------------------------------------------------------------------ the box

/** A box being filled from places anywhere, its corner found as it goes. */
class Gatherer {
  readonly palette = [AIR];
  private readonly index = new Map<string, number>([[AIR, -1]]);
  private readonly places: number[] = [];
  private min = [Infinity, Infinity, Infinity];
  private max = [-Infinity, -Infinity, -Infinity];
  readonly blockEntities: PlacedBlockEntity[] = [];
  readonly entities: PlacedEntity[] = [];

  put(x: number, y: number, z: number, state: string) {
    let at = this.index.get(state);
    if (at === undefined) {
      // Air of any kind is not a block; known once, as -1, so it is not parsed again.
      at = EMPTY.has(parseState(state).name) ? -1 : this.palette.length;
      if (at >= 0) this.palette.push(state);
      this.index.set(state, at);
    }
    if (at < 0) return;
    this.places.push(x, y, z, at);
    this.grow(x, y, z);
  }

  grow(x: number, y: number, z: number) {
    this.min = [Math.min(this.min[0]!, x), Math.min(this.min[1]!, y), Math.min(this.min[2]!, z)];
    this.max = [Math.max(this.max[0]!, x), Math.max(this.max[1]!, y), Math.max(this.max[2]!, z)];
  }

  /**
   * The box: everything moved so its lowest corner is at nought. The corner is the blocks',
   * so that the same build in any format is the same box; with no block at all, the
   * entities' instead.
   */
  done(about: Pick<Structure, 'name' | 'author' | 'tags' | 'dataVersion'>): Structure {
    if (!Number.isFinite(this.min[0]!)) {
      for (const one of this.entities) this.grow(Math.floor(one.pos[0]), Math.floor(one.pos[1]), Math.floor(one.pos[2]));
    }
    const empty = !Number.isFinite(this.min[0]!);
    const corner: [number, number, number] = empty ? [0, 0, 0] : (this.min as [number, number, number]);
    const size: [number, number, number] = empty
      ? [1, 1, 1]
      : [this.max[0]! - corner[0] + 1, this.max[1]! - corner[1] + 1, this.max[2]! - corner[2] + 1];
    const [w, h, l] = size;
    if (w * h * l > STRUCTURE_MOST_PLACES) throw new NotAStructure(`too big to turn into another format here: ${w}×${h}×${l}`);
    const blocks = new Uint32Array(w * h * l);
    for (let i = 0; i < this.places.length; i += 4) {
      const x = this.places[i]! - corner[0];
      const y = this.places[i + 1]! - corner[1];
      const z = this.places[i + 2]! - corner[2];
      if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= l) continue;
      blocks[x + z * w + y * w * l] = this.places[i + 3]!;
    }
    return {
      ...about,
      size,
      palette: this.palette,
      blocks,
      blockEntities: this.blockEntities.map((one) => ({ ...one, x: one.x - corner[0], y: one.y - corner[1], z: one.z - corner[2] })),
      entities: this.entities.map((one) => ({ ...one, pos: [one.pos[0] - corner[0], one.pos[1] - corner[1], one.pos[2] - corner[2]] })),
    };
  }
}

/** One block of a box, at its place. */
export interface PlacedBlock {
  x: number;
  y: number;
  z: number;
  /** Without the `minecraft:` in front. */
  name: string;
  props: Record<string, string>;
}

/** The blocks of a box, one entry each, air left out. */
export function placedBlocks(structure: Structure): PlacedBlock[] {
  const [w, , l] = structure.size;
  const parsed = structure.palette.map((state) => {
    const { name, props } = parseState(state);
    return { name: name.replace(/^minecraft:/, ''), props, empty: EMPTY.has(name) };
  });
  const out: PlacedBlock[] = [];
  structure.blocks.forEach((at, i) => {
    const state = parsed[at];
    if (!state || state.empty) return;
    out.push({ x: i % w, y: Math.floor(i / (w * l)), z: Math.floor(i / w) % l, name: state.name, props: state.props });
  });
  return out;
}

/** How many places hold a block. */
export function blockCount(structure: Structure): number {
  const empty = structure.palette.map((state) => EMPTY.has(parseState(state).name));
  let count = 0;
  for (const at of structure.blocks) if (!empty[at]) count++;
  return count;
}

// ------------------------------------------------------------------ entities

function entityFrom(tag: Tag, offset: [number, number, number] = [0, 0, 0]): PlacedEntity | null {
  if (tag.type !== 'compound') return null;
  const pos = field(tag.value, 'Pos', 'list');
  if (!pos || pos.value.length !== 3) return null;
  const data: Compound = new Map(tag.value);
  data.delete('Pos');
  data.delete('id');
  return {
    pos: [numberOf(pos.value[0]) + offset[0], numberOf(pos.value[1]) + offset[1], numberOf(pos.value[2]) + offset[2]],
    id: textOf(tag.value.get('id')),
    data,
  };
}

function entityTag(entity: PlacedEntity): Tag {
  const value: Compound = new Map();
  if (entity.id) value.set('id', string(entity.id));
  value.set('Pos', list('double', entity.pos.map((one) => double(one))));
  for (const [name, tag] of entity.data) value.set(name, tag);
  return compound(value);
}

function blockEntityFrom(tag: Tag, x: number, y: number, z: number, id: string, drop: string[]): PlacedBlockEntity | null {
  if (tag.type !== 'compound') return null;
  const data: Compound = new Map(tag.value);
  for (const name of drop) data.delete(name);
  return { x, y, z, id, data };
}

// ------------------------------------------------------------------ Axiom

async function fromBlueprint(data: Uint8Array): Promise<Structure> {
  const head = readBlueprint(data);
  const contents = await gunzip(data.subarray(head.parts.contents[0], head.parts.contents[1]), BLUEPRINT_LIMITS.unpacked);
  const root = readRoot(contents);
  const box = new Gatherer();
  for (const section of field(root, 'BlockRegion', 'list')?.value ?? []) {
    if (section.type !== 'compound') continue;
    const [sx, sy, sz] = ['X', 'Y', 'Z'].map((name) => numberOf(section.value.get(name)) * 16) as [number, number, number];
    const states = field(section.value, 'BlockStates', 'compound')?.value;
    const palette = (field(states, 'palette', 'list')?.value ?? []).map(stateFromTag);
    if (!palette.length) continue;
    const packed = field(states, 'data', 'longs')?.value;
    const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
    const per = Math.floor(64 / bits);
    const mask = (1n << BigInt(bits)) - 1n;
    for (let i = 0; i < 4096; i++) {
      let at = 0;
      if (palette.length > 1 && packed) {
        const word = packed[Math.floor(i / per)];
        if (word === undefined) break;
        at = Number((BigInt.asUintN(64, word) >> BigInt((i % per) * bits)) & mask);
      }
      box.put(sx + (i & 15), sy + (i >> 8), sz + ((i >> 4) & 15), palette[at] ?? AIR);
    }
  }
  for (const tag of field(root, 'BlockEntities', 'list')?.value ?? []) {
    if (tag.type !== 'compound') continue;
    const [x, y, z] = ['x', 'y', 'z'].map((name) => numberOf(tag.value.get(name))) as [number, number, number];
    const one = blockEntityFrom(tag, x, y, z, textOf(tag.value.get('id')), ['x', 'y', 'z', 'id']);
    if (one) box.blockEntities.push(one);
  }
  for (const tag of field(root, 'Entities', 'list')?.value ?? []) {
    const one = entityFrom(tag);
    if (one) box.entities.push(one);
  }
  return box.done({ name: head.name, author: head.author, tags: head.tags, dataVersion: numberOf(root.get('DataVersion')) });
}

async function toBlueprint(structure: Structure, thumbnail: Uint8Array): Promise<Uint8Array> {
  const [w, , l] = structure.size;
  const sections = new Map<string, Uint32Array>();
  const empty = structure.palette.map((state) => EMPTY.has(parseState(state).name));
  let count = 0;
  structure.blocks.forEach((at, i) => {
    if (empty[at]) return;
    count++;
    const x = i % w;
    const z = Math.floor(i / w) % l;
    const y = Math.floor(i / (w * l));
    const key = `${x >> 4},${y >> 4},${z >> 4}`;
    let section = sections.get(key);
    if (!section) {
      // Every place of the section, "not placed" until filled.
      section = new Uint32Array(4096).fill(0xffffffff);
      sections.set(key, section);
    }
    section[((y & 15) * 16 + (z & 15)) * 16 + (x & 15)] = at;
  });
  const VOID = 'minecraft:structure_void';
  const regions: Tag[] = [];
  for (const [key, section] of sections) {
    const [cx, cy, cz] = key.split(',').map(Number) as [number, number, number];
    const local: string[] = [];
    const lookup = new Map<number, number>();
    const indices = new Uint32Array(4096);
    section.forEach((at, i) => {
      let mine = lookup.get(at);
      if (mine === undefined) {
        mine = local.length;
        local.push(at === 0xffffffff ? VOID : structure.palette[at]!);
        lookup.set(at, mine);
      }
      indices[i] = mine;
    });
    const states: Record<string, Tag> = { palette: list('compound', local.map(stateToTag)) };
    if (local.length > 1) {
      const bits = Math.max(4, Math.ceil(Math.log2(local.length)));
      const per = Math.floor(64 / bits);
      const packed = new BigInt64Array(Math.ceil(4096 / per));
      for (let i = 0; i < 4096; i++) {
        const word = Math.floor(i / per);
        packed[word] = BigInt.asIntN(64, BigInt.asUintN(64, packed[word]!) | (BigInt(indices[i]!) << BigInt((i % per) * bits)));
      }
      states.data = longs(packed);
    }
    regions.push(compound({ X: int(cx), Y: int(cy), Z: int(cz), BlockStates: compound(states) }));
  }
  const contents = compound({
    DataVersion: int(structure.dataVersion),
    BlockRegion: list('compound', regions),
    BlockEntities: list(
      'compound',
      structure.blockEntities.map((one) => {
        const value: Compound = new Map(one.data);
        value.set('x', int(one.x));
        value.set('y', int(one.y));
        value.set('z', int(one.z));
        value.set('id', string(one.id));
        return compound(value);
      }),
    ),
    Entities: list('compound', structure.entities.map(entityTag)),
  });
  const header = compound({
    Version: int(2),
    Name: string(structure.name),
    Author: string(structure.author),
    Tags: list('string', structure.tags.map((tag) => string(tag))),
    ThumbnailYaw: float(135),
    ThumbnailPitch: float(30),
    LockedThumbnail: byte(0),
    BlockCount: int(count),
    ContainsAir: byte(0),
  });
  const head = writeNamed('', header);
  const packed = await gzip(writeNamed('', contents));
  const out = new Uint8Array(4 + 4 + head.length + 4 + thumbnail.length + 4 + packed.length);
  const view = new DataView(out.buffer);
  let at = 0;
  const part = (bytesOf: Uint8Array) => {
    view.setInt32(at, bytesOf.length);
    out.set(bytesOf, at + 4);
    at += 4 + bytesOf.length;
  };
  view.setUint32(at, 0x0ae5bb36);
  at += 4;
  part(head);
  part(thumbnail);
  part(packed);
  return out;
}

// ------------------------------------------------------------------ Litematica

/** Litematica's packing: entries of \`bits\` running on across the edge of one long into the next. */
function unpackLitematic(packed: BigInt64Array, bits: number, count: number): Uint32Array {
  const out = new Uint32Array(count);
  const mask = (1n << BigInt(bits)) - 1n;
  for (let i = 0; i < count; i++) {
    const start = i * bits;
    const word = Math.floor(start / 64);
    const offset = start % 64;
    let value = BigInt.asUintN(64, packed[word] ?? 0n) >> BigInt(offset);
    if (offset + bits > 64) value |= BigInt.asUintN(64, packed[word + 1] ?? 0n) << BigInt(64 - offset);
    out[i] = Number(value & mask);
  }
  return out;
}

function packLitematic(indices: Uint32Array, bits: number): BigInt64Array {
  const out = new BigUint64Array(Math.ceil((indices.length * bits) / 64));
  for (let i = 0; i < indices.length; i++) {
    const start = i * bits;
    const word = Math.floor(start / 64);
    const offset = start % 64;
    const value = BigInt(indices[i]!);
    out[word] = BigInt.asUintN(64, out[word]! | (value << BigInt(offset)));
    if (offset + bits > 64) out[word + 1] = BigInt.asUintN(64, out[word + 1]! | (value >> BigInt(64 - offset)));
  }
  return new BigInt64Array(out.buffer);
}

const litematicBits = (paletteSize: number) => Math.max(2, Math.ceil(Math.log2(Math.max(2, paletteSize))));

function vector(tag: Tag | undefined): [number, number, number] {
  const value = tag?.type === 'compound' ? tag.value : undefined;
  return [numberOf(value?.get('x')), numberOf(value?.get('y')), numberOf(value?.get('z'))];
}

function fromLitematic(root: Compound): Structure {
  const meta = field(root, 'Metadata', 'compound')?.value;
  const box = new Gatherer();
  for (const [, region] of field(root, 'Regions', 'compound')?.value ?? new Map<string, Tag>()) {
    if (region.type !== 'compound') continue;
    const position = vector(region.value.get('Position'));
    const size = vector(region.value.get('Size'));
    // A negative size counts back from the position: the region's own corner is the lower.
    const corner = position.map((at, axis) => (size[axis]! < 0 ? at + size[axis]! + 1 : at)) as [number, number, number];
    const [w, h, l] = size.map((one) => Math.abs(one)) as [number, number, number];
    const palette = (field(region.value, 'BlockStatePalette', 'list')?.value ?? []).map(stateFromTag);
    const packed = field(region.value, 'BlockStates', 'longs')?.value;
    if (w * h * l > STRUCTURE_MOST_PLACES) throw new NotAStructure(`a region too big to read here: ${w}×${h}×${l}`);
    if (packed && palette.length) {
      const indices = unpackLitematic(packed, litematicBits(palette.length), w * h * l);
      for (let i = 0; i < indices.length; i++) {
        const x = i % w;
        const z = Math.floor(i / w) % l;
        const y = Math.floor(i / (w * l));
        box.put(corner[0] + x, corner[1] + y, corner[2] + z, palette[indices[i]!] ?? AIR);
      }
    }
    for (const tag of field(region.value, 'TileEntities', 'list')?.value ?? []) {
      if (tag.type !== 'compound') continue;
      const [x, y, z] = ['x', 'y', 'z'].map((name) => numberOf(tag.value.get(name))) as [number, number, number];
      const one = blockEntityFrom(tag, corner[0] + x, corner[1] + y, corner[2] + z, textOf(tag.value.get('id')), ['x', 'y', 'z', 'id']);
      if (one) box.blockEntities.push(one);
    }
    // Entities, unlike blocks, count from the region's position itself (Litematica's own
    // `box.getPos1()`), which with a negative size is not its lowest corner.
    for (const tag of field(region.value, 'Entities', 'list')?.value ?? []) {
      const one = entityFrom(tag, position);
      if (one) box.entities.push(one);
    }
  }
  return box.done({
    name: textOf(meta?.get('Name')).trim(),
    author: textOf(meta?.get('Author')).trim(),
    tags: [],
    dataVersion: numberOf(root.get('MinecraftDataVersion')),
  });
}

function toLitematic(structure: Structure, now: number): Tag {
  const [w, h, l] = structure.size;
  const bits = litematicBits(structure.palette.length);
  const count = blockCount(structure);
  const region = compound({
    Position: compound({ x: int(0), y: int(0), z: int(0) }),
    Size: compound({ x: int(w), y: int(h), z: int(l) }),
    BlockStatePalette: list('compound', structure.palette.map(stateToTag)),
    BlockStates: longs(packLitematic(structure.blocks, bits)),
    TileEntities: list(
      'compound',
      structure.blockEntities.map((one) => {
        const value: Compound = new Map(one.data);
        value.set('id', string(one.id));
        value.set('x', int(one.x));
        value.set('y', int(one.y));
        value.set('z', int(one.z));
        return compound(value);
      }),
    ),
    Entities: list('compound', structure.entities.map(entityTag)),
    PendingBlockTicks: list('compound', []),
    PendingFluidTicks: list('compound', []),
  });
  return compound({
    MinecraftDataVersion: int(structure.dataVersion),
    Version: int(7),
    SubVersion: int(1),
    Metadata: compound({
      Name: string(structure.name || 'Mosaicary'),
      Author: string(structure.author),
      Description: string(''),
      RegionCount: int(1),
      TotalVolume: int(w * h * l),
      TotalBlocks: int(count),
      TimeCreated: long(BigInt(now)),
      TimeModified: long(BigInt(now)),
      EnclosingSize: compound({ x: int(w), y: int(h), z: int(l) }),
    }),
    Regions: compound({ [structure.name || 'Mosaicary']: region }),
  });
}

// ------------------------------------------------------------------ Sponge

function readVarints(data: Int8Array, count: number): Uint32Array {
  const out = new Uint32Array(count);
  let at = 0;
  for (let i = 0; i < count; i++) {
    let value = 0;
    let shift = 0;
    for (;;) {
      if (at >= data.length) throw new NotAStructure('the block data ends early');
      const next = data[at++]! & 0xff;
      value |= (next & 0x7f) << shift;
      if (!(next & 0x80)) break;
      shift += 7;
      if (shift > 28) throw new NotAStructure('a block index too long');
    }
    out[i] = value >>> 0;
  }
  return out;
}

function writeVarints(values: Uint32Array): Int8Array {
  const out: number[] = [];
  for (let value of values) {
    while (value >= 0x80) {
      out.push((value & 0x7f) | 0x80);
      value >>>= 7;
    }
    out.push(value);
  }
  return Int8Array.from(out.map((one) => (one > 127 ? one - 256 : one)));
}

function fromSponge(root: Compound): Structure {
  const inner = field(root, 'Schematic', 'compound')?.value ?? root;
  const version = numberOf(inner.get('Version'), 1);
  const w = numberOf(inner.get('Width')) & 0xffff;
  const h = numberOf(inner.get('Height')) & 0xffff;
  const l = numberOf(inner.get('Length')) & 0xffff;
  if (!w || !h || !l) throw new NotAStructure('a schematic with no size');
  if (w * h * l > STRUCTURE_MOST_PLACES) throw new NotAStructure(`too big to read here: ${w}×${h}×${l}`);
  const blocks = version >= 3 ? field(inner, 'Blocks', 'compound')?.value : inner;
  const paletteTag = field(blocks, 'Palette', 'compound')?.value ?? new Map<string, Tag>();
  const palette: string[] = [];
  for (const [state, at] of paletteTag) palette[numberOf(at)] = state;
  const data = field(blocks, version >= 3 ? 'Data' : 'BlockData', 'bytes')?.value ?? new Int8Array();
  const indices = readVarints(data, w * h * l);
  const box = new Gatherer();
  for (let i = 0; i < indices.length; i++) {
    box.put(i % w, Math.floor(i / (w * l)), Math.floor(i / w) % l, palette[indices[i]!] ?? AIR);
  }
  const blockEntities = field(blocks, 'BlockEntities', 'list')?.value ?? field(inner, version >= 2 ? 'BlockEntities' : 'TileEntities', 'list')?.value ?? [];
  for (const tag of blockEntities) {
    if (tag.type !== 'compound') continue;
    const pos = field(tag.value, 'Pos', 'ints')?.value;
    if (!pos || pos.length < 3) continue;
    // Version 3 keeps the block's own data under Data; version 2 beside Pos and Id.
    const inside = field(tag.value, 'Data', 'compound');
    const one = inside
      ? { x: pos[0]!, y: pos[1]!, z: pos[2]!, id: textOf(tag.value.get('Id')), data: new Map(inside.value) }
      : blockEntityFrom(tag, pos[0]!, pos[1]!, pos[2]!, textOf(tag.value.get('Id')), ['Pos', 'Id']);
    if (one) box.blockEntities.push(one);
  }
  for (const tag of field(inner, 'Entities', 'list')?.value ?? []) {
    if (tag.type !== 'compound') continue;
    const inside = field(tag.value, 'Data', 'compound');
    const merged: Compound = new Map(inside?.value ?? tag.value);
    merged.set('Pos', tag.value.get('Pos')!);
    merged.set('id', string(textOf(tag.value.get('Id'), textOf(merged.get('id')))));
    const one = entityFrom(compound(merged));
    if (one) box.entities.push(one);
  }
  const meta = field(inner, 'Metadata', 'compound')?.value;
  return box.done({ name: textOf(meta?.get('Name')).trim(), author: textOf(meta?.get('Author')).trim(), tags: [], dataVersion: numberOf(inner.get('DataVersion')) });
}

function toSponge(structure: Structure, now: number): Tag {
  const [w, h, l] = structure.size;
  const palette: Record<string, Tag> = {};
  structure.palette.forEach((state, at) => {
    palette[state] = int(at);
  });
  return compound({
    Schematic: compound({
      Version: int(3),
      DataVersion: int(structure.dataVersion),
      Metadata: compound({ Name: string(structure.name), Author: string(structure.author), Date: long(BigInt(now)) }),
      Width: short(w > 0x7fff ? w - 0x10000 : w),
      Height: short(h > 0x7fff ? h - 0x10000 : h),
      Length: short(l > 0x7fff ? l - 0x10000 : l),
      Offset: ints([0, 0, 0]),
      Blocks: compound({
        Palette: compound(palette),
        Data: bytes(writeVarints(structure.blocks)),
        BlockEntities: list(
          'compound',
          structure.blockEntities.map((one) => compound({ Pos: ints([one.x, one.y, one.z]), Id: string(one.id), Data: compound(new Map(one.data)) })),
        ),
      }),
      Entities: list(
        'compound',
        structure.entities.map((one) => compound({ Pos: list('double', one.pos.map((at) => double(at))), Id: string(one.id), Data: compound(new Map(one.data)) })),
      ),
    }),
  });
}

/** A 1×1 PNG, see-through, for a blueprint written with no picture of its own. */
const BLANK_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  (char) => char.charCodeAt(0),
);

