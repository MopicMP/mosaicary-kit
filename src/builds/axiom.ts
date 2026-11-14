
/**
 * Axiom blueprints: what counts as one, read and checked.
 *
 * <h2>What a blueprint is</h2>
 *
 * A `.bp` file of the Axiom building mod: a piece of a world, saved to be placed again
 * — its blocks, the data of blocks that carry any (chests, signs), and its entities,
 * among them the block, item and text displays people build models out of in the game.
 * Axiom keeps them in `.minecraft/config/axiom/blueprints` and shows that folder in its
 * own blueprint browser, so a file put there by hand is a file Axiom offers.
 *
 * <h2>The file, as Axiom writes it</h2>
 *
 * Read off Axiom 5.5's own reader (`BlueprintIo.readRawBlueprint`), all big-endian:
 *
 * | Bytes | What |
 * | --- | --- |
 * | 4 | `0x0AE5BB36`, the mark of a blueprint |
 * | 4 + n | the header: a length, then an uncompressed NBT compound (name, author, tags, the thumbnail's angle, the block count) |
 * | 4 + n | the thumbnail: a length, then a PNG |
 * | 4 + n | the contents: a length, then a gzip-compressed NBT compound (`DataVersion`, `BlockRegion`, `BlockEntities`, `Entities`) |
 *
 * The thumbnail is what Axiom draws when a blueprint is saved, from the angle in the
 * header, and it is the picture mosaicary.com shows for a blueprint: drawing the blocks
 * themselves needs the game's own block textures, which are not ours to hand out.
 *
 * Plain functions with no DOM, for a page, a server and the tests alike.
 */

/** The format a blueprint is counted under, in place of a Blockbench format id. */
export const BLUEPRINT_FORMAT = 'axiom_blueprint';

/** What starts every blueprint file. */
export const BLUEPRINT_MAGIC = 0x0ae5bb36;

/**
 * How far a blueprint may go.
 *
 * The header and the picture are a few kilobytes in every blueprint looked at; the
 * contents are where size goes. What is held here is what unpacking costs: a small gzip
 * that opens into a huge compound is stopped before it fills the memory of whatever reads it.
 */
export const BLUEPRINT_LIMITS = {
  header: 64 * 1024,
  thumbnail: 2 * 1024 * 1024,
  unpacked: 64 * 1024 * 1024,
};

export class NotABlueprint extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotABlueprint';
  }
}

/** Whether these bytes begin as a blueprint does. */
export function looksLikeBlueprint(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0) === BLUEPRINT_MAGIC;
}

// ------------------------------------------------------------------ NBT

/** An NBT value as read: compounds as objects, lists and arrays as arrays, longs as bigints. */
export type Nbt = number | bigint | string | Nbt[] | { [name: string]: Nbt } | Int8Array | Int32Array | BigInt64Array;

/** Java's NBT, uncompressed and big-endian, the way `NbtIo.read(DataInput)` reads it. */
class NbtReader {
  private at = 0;
  private readonly view: DataView;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  private need(count: number): void {
    if (this.at + count > this.bytes.length) throw new NotABlueprint('the data ends in the middle of a value');
  }

  private u8(): number {
    this.need(1);
    return this.view.getUint8(this.at++);
  }

  private i32(): number {
    this.need(4);
    const value = this.view.getInt32(this.at);
    this.at += 4;
    return value;
  }

  private text(): string {
    this.need(2);
    const length = this.view.getUint16(this.at);
    this.at += 2;
    this.need(length);
    // Java writes modified UTF-8; for the names and words a blueprint carries it reads the same.
    const value = new TextDecoder().decode(this.bytes.subarray(this.at, this.at + length));
    this.at += length;
    return value;
  }

  private count(): number {
    const length = this.i32();
    if (length < 0 || length > this.bytes.length) throw new NotABlueprint('a list is longer than the data');
    return length;
  }

  /** The root: a named compound, the name thrown away. */
  root(): { [name: string]: Nbt } {
    const type = this.u8();
    if (type !== 10) throw new NotABlueprint('the data does not start with a compound');
    this.text();
    return this.value(10, 0) as { [name: string]: Nbt };
  }

  private value(type: number, depth: number): Nbt {
    if (depth > 64) throw new NotABlueprint('the data is nested too deep');
    switch (type) {
      case 1: {
        this.need(1);
        return this.view.getInt8(this.at++);
      }
      case 2: {
        this.need(2);
        const value = this.view.getInt16(this.at);
        this.at += 2;
        return value;
      }
      case 3:
        return this.i32();
      case 4: {
        this.need(8);
        const value = this.view.getBigInt64(this.at);
        this.at += 8;
        return value;
      }
      case 5: {
        this.need(4);
        const value = this.view.getFloat32(this.at);
        this.at += 4;
        return value;
      }
      case 6: {
        this.need(8);
        const value = this.view.getFloat64(this.at);
        this.at += 8;
        return value;
      }
      case 7: {
        const length = this.count();
        this.need(length);
        const value = new Int8Array(this.bytes.slice(this.at, this.at + length).buffer);
        this.at += length;
        return value;
      }
      case 8:
        return this.text();
      case 9: {
        const of = this.u8();
        const length = this.count();
        const out: Nbt[] = [];
        for (let i = 0; i < length; i++) out.push(this.value(of, depth + 1));
        return out;
      }
      case 10: {
        const out: { [name: string]: Nbt } = {};
        for (;;) {
          const inner = this.u8();
          if (inner === 0) return out;
          const name = this.text();
          out[name] = this.value(inner, depth + 1);
        }
      }
      case 11: {
        const length = this.count();
        this.need(length * 4);
        const out = new Int32Array(length);
        for (let i = 0; i < length; i++) out[i] = this.i32();
        return out;
      }
      case 12: {
        const length = this.count();
        this.need(length * 8);
        const out = new BigInt64Array(length);
        for (let i = 0; i < length; i++) {
          out[i] = this.view.getBigInt64(this.at);
          this.at += 8;
        }
        return out;
      }
      default:
        throw new NotABlueprint(`an unknown kind of value: ${type}`);
    }
  }
}

export function readNbt(bytes: Uint8Array): { [name: string]: Nbt } {
  return new NbtReader(bytes).root();
}

// ------------------------------------------------------------------ the file

/** What a blueprint says about itself, and what it holds. */
export interface Blueprint {
  name: string;
  author: string;
  tags: string[];
  /** The header's own version of the format. */
  version: number;
  /** The blocks it places, by its own count, air left out unless it keeps air. */
  blocks: number;
  /** The thumbnail Axiom drew, as a PNG. */
  thumbnail: Uint8Array;
  /** Where the three parts of the file are, so the contents can be read when wanted. */
  parts: { header: [number, number]; thumbnail: [number, number]; contents: [number, number] };
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The header and the thumbnail, without unpacking the contents. Refused with a reason. */
export function readBlueprint(bytes: Uint8Array): Blueprint {
  if (!looksLikeBlueprint(bytes)) throw new NotABlueprint('not an Axiom blueprint');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 4;
  const part = (what: string, most: number): [number, number] => {
    if (at + 4 > bytes.length) throw new NotABlueprint(`the file ends before its ${what}`);
    const length = view.getInt32(at);
    at += 4;
    if (length < 0 || length > most || at + length > bytes.length) throw new NotABlueprint(`its ${what} does not fit in the file`);
    const range: [number, number] = [at, at + length];
    at += length;
    return range;
  };
  const header = part('header', BLUEPRINT_LIMITS.header);
  const thumbnail = part('picture', BLUEPRINT_LIMITS.thumbnail);
  const contents = part('contents', bytes.length);
  if (at !== bytes.length) throw new NotABlueprint('there is more in the file after the blueprint');

  const head = readNbt(bytes.subarray(header[0], header[1]));
  const picture = bytes.slice(thumbnail[0], thumbnail[1]);
  if (picture.length < 8 || !PNG.every((byte, i) => picture[i] === byte)) throw new NotABlueprint('its picture is not a PNG');
  const text = (value: Nbt | undefined) => (typeof value === 'string' ? value : '');
  const number = (value: Nbt | undefined) => (typeof value === 'number' ? value : 0);
  return {
    name: text(head.Name).trim(),
    author: text(head.Author).trim(),
    tags: Array.isArray(head.Tags) ? head.Tags.filter((one): one is string => typeof one === 'string') : [],
    version: number(head.Version),
    blocks: number(head.BlockCount),
    thumbnail: picture,
    parts: { header, thumbnail, contents },
  };
}

/** The contents unpacked and read: `DataVersion`, `BlockRegion`, `BlockEntities`, `Entities`. */
export async function blueprintRoot(bytes: Uint8Array, blueprint: Blueprint): Promise<{ [name: string]: Nbt }> {
  const packed = bytes.slice(blueprint.parts.contents[0], blueprint.parts.contents[1]);
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const pieces: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > BLUEPRINT_LIMITS.unpacked) {
      await reader.cancel();
      throw new NotABlueprint('its contents unpack to more than 64 MB');
    }
    pieces.push(value);
  }
  const whole = new Uint8Array(total);
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return readNbt(whole);
}

/** The contents unpacked: how many block entities and entities it carries, and which entities. */
export async function blueprintContents(bytes: Uint8Array, blueprint: Blueprint): Promise<{
  dataVersion: number;
  blockEntities: number;
  entities: number;
  kinds: Record<string, number>;
}> {
  const root = await blueprintRoot(bytes, blueprint);
  const list = (value: Nbt | undefined) => (Array.isArray(value) ? value : []);
  const kinds: Record<string, number> = {};
  for (const one of list(root.Entities)) {
    const id = one && typeof one === 'object' && !Array.isArray(one) && !ArrayBuffer.isView(one) ? (one as { id?: Nbt }).id : undefined;
    const kind = typeof id === 'string' ? id.replace(/^minecraft:/, '') : 'unknown';
    kinds[kind] = (kinds[kind] ?? 0) + 1;
  }
  return {
    dataVersion: typeof root.DataVersion === 'number' ? root.DataVersion : 0,
    blockEntities: list(root.BlockEntities).length,
    entities: list(root.Entities).length,
    kinds,
  };
}
