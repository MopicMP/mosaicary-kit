/**
 * Named Binary Tag with its types kept: read, built and written back.
 *
 * shared/axiom.ts reads NBT into plain values, which is all a look inside a file needs. A
 * file turned from one format into another needs more: a chest's contents, a sign's text
 * and an entity go across untouched, and the game reads a number by its tag type, so a
 * byte must stay a byte and a long a long. Each value here carries its type.
 *
 * Big-endian, as Java writes it; strings in Java's modified UTF-8 (`mutf8`), which is plain
 * UTF-8 except for a nought and for anything outside the first plane, an emoji on a sign.
 */

export type Tag =
  | { type: 'byte'; value: number }
  | { type: 'short'; value: number }
  | { type: 'int'; value: number }
  | { type: 'long'; value: bigint }
  | { type: 'float'; value: number }
  | { type: 'double'; value: number }
  | { type: 'bytes'; value: Int8Array }
  | { type: 'string'; value: string }
  | { type: 'list'; of: TagType; value: Tag[] }
  | { type: 'compound'; value: Map<string, Tag> }
  | { type: 'ints'; value: Int32Array }
  | { type: 'longs'; value: BigInt64Array };

export type TagType = Tag['type'] | 'end';
export type Compound = Map<string, Tag>;

const IDS: TagType[] = ['end', 'byte', 'short', 'int', 'long', 'float', 'double', 'bytes', 'string', 'list', 'compound', 'ints', 'longs'];

/** NBT that does not hold together. */
export class BadNbt extends Error {}

// ------------------------------------------------------------------ building

export const byte = (value: number): Tag => ({ type: 'byte', value });
export const short = (value: number): Tag => ({ type: 'short', value });
export const int = (value: number): Tag => ({ type: 'int', value });
export const long = (value: bigint): Tag => ({ type: 'long', value });
export const float = (value: number): Tag => ({ type: 'float', value });
export const double = (value: number): Tag => ({ type: 'double', value });
export const string = (value: string): Tag => ({ type: 'string', value });
export const bytes = (value: Int8Array): Tag => ({ type: 'bytes', value });
export const ints = (value: Int32Array | number[]): Tag => ({ type: 'ints', value: value instanceof Int32Array ? value : Int32Array.from(value) });
export const longs = (value: BigInt64Array): Tag => ({ type: 'longs', value });

/** A list; an empty one is written as a list of nothing, as the game writes it. */
export function list(of: TagType, value: Tag[]): Tag {
  for (const one of value) if (one.type !== of) throw new BadNbt(`a ${one.type} in a list of ${of}`);
  return { type: 'list', of: value.length ? of : 'end', value };
}

/** A compound from an object, its entries in the order given. */
export function compound(fields: Record<string, Tag | undefined> | Compound): Tag {
  if (fields instanceof Map) return { type: 'compound', value: fields };
  const value: Compound = new Map();
  for (const [name, tag] of Object.entries(fields)) if (tag) value.set(name, tag);
  return { type: 'compound', value };
}

// ------------------------------------------------------------------ reading

export function readNamed(data: Uint8Array): { name: string; tag: Tag } {
  const reader = new Reader(data);
  const id = reader.u8();
  if (id !== 10) throw new BadNbt('the root is not a compound');
  const name = reader.text();
  return { name, tag: reader.payload('compound') };
}

/** The root compound's entries. */
export function readRoot(data: Uint8Array): Compound {
  const { tag } = readNamed(data);
  return (tag as { value: Compound }).value;
}

class Reader {
  private at = 0;
  private readonly view: DataView;
  private depth = 0;

  constructor(private readonly data: Uint8Array) {
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  private need(count: number) {
    if (this.at + count > this.data.length) throw new BadNbt('the data ends early');
  }

  u8(): number {
    this.need(1);
    return this.data[this.at++]!;
  }

  text(): string {
    this.need(2);
    const length = this.view.getUint16(this.at);
    this.at += 2;
    this.need(length);
    const text = fromMutf8(this.data.subarray(this.at, this.at + length));
    this.at += length;
    return text;
  }

  private count(): number {
    this.need(4);
    const count = this.view.getInt32(this.at);
    this.at += 4;
    if (count < 0) throw new BadNbt('a negative length');
    return count;
  }

  payload(type: TagType): Tag {
    switch (type) {
      case 'byte':
        this.need(1);
        return byte(this.view.getInt8(this.at++));
      case 'short': {
        this.need(2);
        const value = this.view.getInt16(this.at);
        this.at += 2;
        return short(value);
      }
      case 'int': {
        this.need(4);
        const value = this.view.getInt32(this.at);
        this.at += 4;
        return int(value);
      }
      case 'long': {
        this.need(8);
        const value = this.view.getBigInt64(this.at);
        this.at += 8;
        return long(value);
      }
      case 'float': {
        this.need(4);
        const value = this.view.getFloat32(this.at);
        this.at += 4;
        return float(value);
      }
      case 'double': {
        this.need(8);
        const value = this.view.getFloat64(this.at);
        this.at += 8;
        return double(value);
      }
      case 'bytes': {
        const count = this.count();
        this.need(count);
        const value = new Int8Array(this.data.slice(this.at, this.at + count).buffer);
        this.at += count;
        return bytes(value);
      }
      case 'string':
        return string(this.text());
      case 'list': {
        const of = IDS[this.u8()];
        if (!of) throw new BadNbt('a list of an unknown type');
        const count = this.count();
        if (of === 'end' && count > 0) throw new BadNbt('a list of nothing with something in it');
        this.deeper();
        const value: Tag[] = [];
        for (let i = 0; i < count; i++) value.push(this.payload(of));
        this.depth--;
        return { type: 'list', of, value };
      }
      case 'compound': {
        this.deeper();
        const value: Compound = new Map();
        for (;;) {
          const of = IDS[this.u8()];
          if (!of) throw new BadNbt('a tag of an unknown type');
          if (of === 'end') break;
          const name = this.text();
          value.set(name, this.payload(of));
        }
        this.depth--;
        return { type: 'compound', value };
      }
      case 'ints': {
        const count = this.count();
        this.need(count * 4);
        const value = new Int32Array(count);
        for (let i = 0; i < count; i++) value[i] = this.view.getInt32(this.at + i * 4);
        this.at += count * 4;
        return ints(value);
      }
      case 'longs': {
        const count = this.count();
        this.need(count * 8);
        const value = new BigInt64Array(count);
        for (let i = 0; i < count; i++) value[i] = this.view.getBigInt64(this.at + i * 8);
        this.at += count * 8;
        return longs(value);
      }
      default:
        throw new BadNbt(`no payload for ${type}`);
    }
  }

  private deeper() {
    // The game's own limit, which also keeps a crafted file from running the stack out.
    if (++this.depth > 512) throw new BadNbt('nested too deep');
  }
}

// ------------------------------------------------------------------ writing

/** A named root compound as bytes, uncompressed. */
export function writeNamed(name: string, root: Tag): Uint8Array {
  if (root.type !== 'compound') throw new BadNbt('the root has to be a compound');
  const writer = new Writer();
  writer.u8(10);
  writer.text(name);
  writer.payload(root);
  return writer.done();
}

class Writer {
  private buffer = new Uint8Array(1 << 16);
  private view = new DataView(this.buffer.buffer);
  private at = 0;

  private room(count: number) {
    if (this.at + count <= this.buffer.length) return;
    let size = this.buffer.length * 2;
    while (size < this.at + count) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buffer.subarray(0, this.at));
    this.buffer = next;
    this.view = new DataView(next.buffer);
  }

  u8(value: number) {
    this.room(1);
    this.buffer[this.at++] = value & 0xff;
  }

  text(value: string) {
    const encoded = toMutf8(value);
    if (encoded.length > 0xffff) throw new BadNbt('a string too long for NBT');
    this.room(2 + encoded.length);
    this.view.setUint16(this.at, encoded.length);
    this.buffer.set(encoded, this.at + 2);
    this.at += 2 + encoded.length;
  }

  private i32(value: number) {
    this.room(4);
    this.view.setInt32(this.at, value);
    this.at += 4;
  }

  payload(tag: Tag) {
    switch (tag.type) {
      case 'byte':
        this.room(1);
        this.view.setInt8(this.at++, tag.value);
        return;
      case 'short':
        this.room(2);
        this.view.setInt16(this.at, tag.value);
        this.at += 2;
        return;
      case 'int':
        this.i32(tag.value);
        return;
      case 'long':
        this.room(8);
        this.view.setBigInt64(this.at, tag.value);
        this.at += 8;
        return;
      case 'float':
        this.room(4);
        this.view.setFloat32(this.at, tag.value);
        this.at += 4;
        return;
      case 'double':
        this.room(8);
        this.view.setFloat64(this.at, tag.value);
        this.at += 8;
        return;
      case 'bytes':
        this.i32(tag.value.length);
        this.room(tag.value.length);
        this.buffer.set(new Uint8Array(tag.value.buffer, tag.value.byteOffset, tag.value.length), this.at);
        this.at += tag.value.length;
        return;
      case 'string':
        this.text(tag.value);
        return;
      case 'list':
        this.u8(IDS.indexOf(tag.value.length ? tag.of : 'end'));
        this.i32(tag.value.length);
        for (const one of tag.value) this.payload(one);
        return;
      case 'compound':
        for (const [name, one] of tag.value) {
          this.u8(IDS.indexOf(one.type));
          this.text(name);
          this.payload(one);
        }
        this.u8(0);
        return;
      case 'ints':
        this.i32(tag.value.length);
        this.room(tag.value.length * 4);
        for (const value of tag.value) {
          this.view.setInt32(this.at, value);
          this.at += 4;
        }
        return;
      case 'longs':
        this.i32(tag.value.length);
        this.room(tag.value.length * 8);
        for (const value of tag.value) {
          this.view.setBigInt64(this.at, value);
          this.at += 8;
        }
        return;
    }
  }

  done(): Uint8Array {
    return this.buffer.slice(0, this.at);
  }
}

/**
 * Java's modified UTF-8: each UTF-16 unit on its own, a surrogate as three bytes rather than
 * a pair as four, and a nought as two bytes. The game reads strings no other way.
 */
export function toMutf8(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 1 && unit <= 0x7f) out.push(unit);
    else if (unit <= 0x7ff) out.push(0xc0 | (unit >> 6), 0x80 | (unit & 0x3f));
    else out.push(0xe0 | (unit >> 12), 0x80 | ((unit >> 6) & 0x3f), 0x80 | (unit & 0x3f));
  }
  return Uint8Array.from(out);
}

export function fromMutf8(data: Uint8Array): string {
  const units: number[] = [];
  for (let i = 0; i < data.length; ) {
    const a = data[i]!;
    if (a < 0x80) {
      units.push(a);
      i += 1;
    } else if ((a & 0xe0) === 0xc0 && i + 1 < data.length) {
      units.push(((a & 0x1f) << 6) | (data[i + 1]! & 0x3f));
      i += 2;
    } else if ((a & 0xf0) === 0xe0 && i + 2 < data.length) {
      units.push(((a & 0x0f) << 12) | ((data[i + 1]! & 0x3f) << 6) | (data[i + 2]! & 0x3f));
      i += 3;
    } else if ((a & 0xf8) === 0xf0 && i + 3 < data.length) {
      // Plain UTF-8 from a writer that is not Java: taken as it is meant.
      const point = ((a & 0x07) << 18) | ((data[i + 1]! & 0x3f) << 12) | ((data[i + 2]! & 0x3f) << 6) | (data[i + 3]! & 0x3f);
      const over = point - 0x10000;
      units.push(0xd800 | (over >> 10), 0xdc00 | (over & 0x3ff));
      i += 4;
    } else {
      throw new BadNbt('a string that is not UTF-8');
    }
  }
  let text = '';
  for (let i = 0; i < units.length; i += 4096) text += String.fromCharCode(...units.slice(i, i + 4096));
  return text;
}

// ------------------------------------------------------------------ gzip

/** Gzip by the platform's own stream, which a browser, a Worker and Node all have. */
export async function gzip(data: Uint8Array): Promise<Uint8Array> {
  return through(data, new CompressionStream('gzip'));
}

/** Gunzip, refusing to unpack past `most` bytes: a small file can claim a huge one. */
export async function gunzip(data: Uint8Array, most: number): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) {
      await reader.cancel();
      throw new BadNbt('unpacks to more than is allowed');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function through(data: Uint8Array, transform: CompressionStream): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ------------------------------------------------------------------ reading a value

/** A field of a compound, if it is of the type asked for. */
export function field<T extends Tag['type']>(of: Compound | undefined, name: string, type: T): Extract<Tag, { type: T }> | undefined {
  const tag = of?.get(name);
  return tag?.type === type ? (tag as Extract<Tag, { type: T }>) : undefined;
}

/** A number of any numeric tag, which the game reads one for another. */
export function numberOf(tag: Tag | undefined, otherwise = 0): number {
  if (!tag) return otherwise;
  if (tag.type === 'byte' || tag.type === 'short' || tag.type === 'int' || tag.type === 'float' || tag.type === 'double') return tag.value;
  if (tag.type === 'long') return Number(tag.value);
  return otherwise;
}

export function textOf(tag: Tag | undefined, otherwise = ''): string {
  return tag?.type === 'string' ? tag.value : otherwise;
}
