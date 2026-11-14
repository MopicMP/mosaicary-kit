/**
 * Reading a PNG into pixels, anywhere: a page, a webview, Node, a Worker.
 *
 * <h2>Why a decoder of our own</h2>
 *
 * The page could ask the browser, and the Worker cannot ask anybody: it has no canvas
 * and no image library. A skin is checked on both sides of the upload — the page counts
 * it, and the Worker checks a small one again itself — and the two have to come to the
 * same pixels, so they read with the same code. The inflating is the platform's own
 * (`DecompressionStream`), which every browser, Node and the Workers runtime have; what
 * is here is the part around it: the chunks, the five line filters, the colour types and
 * the interlacing.
 *
 * <h2>What it guards against</h2>
 *
 * A PNG says in its header how big its pixels are, and the inflated data can only ever
 * be one size. Reading stops the moment it has more than that, so a small file that
 * inflates to gigabytes costs a few kilobytes of work and not the process. The size
 * itself is held to `most` pixels, which a caller sets from what it is willing to hold.
 */

export class NotAPng extends Error {}

/** The facts of the header, readable from the first thirty-three bytes. */
export interface PngHeader {
  width: number;
  height: number;
  depth: number;
  colour: number;
  interlaced: boolean;
}

/** A decoded picture: four bytes to a pixel, rows from the top. */
export interface Pixels {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** How many channels each colour type has. */
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** Which bit depths each colour type may have, as the PNG standard lists them. */
const DEPTHS: Record<number, number[]> = {
  0: [1, 2, 4, 8, 16],
  2: [8, 16],
  3: [1, 2, 4, 8],
  4: [8, 16],
  6: [8, 16],
};

export function looksLikePng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIGNATURE.every((byte, i) => bytes[i] === byte);
}

function u32(bytes: Uint8Array, at: number): number {
  return ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
}

/** The header alone, without touching anything compressed. */
export function pngHeader(bytes: Uint8Array): PngHeader {
  if (!looksLikePng(bytes)) throw new NotAPng('not a PNG');
  if (bytes.length < 33 || String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') {
    throw new NotAPng('a PNG without its header');
  }
  const width = u32(bytes, 16);
  const height = u32(bytes, 20);
  const depth = bytes[24]!;
  const colour = bytes[25]!;
  const interlace = bytes[28]!;
  if (width === 0 || height === 0) throw new NotAPng('a picture of no size');
  if (!DEPTHS[colour]?.includes(depth)) throw new NotAPng('an unknown kind of PNG');
  if (bytes[26] !== 0 || bytes[27] !== 0 || interlace > 1) throw new NotAPng('an unknown kind of PNG');
  return { width, height, depth, colour, interlaced: interlace === 1 };
}

/** Every chunk of the file that matters here, in order. */
function chunksOf(bytes: Uint8Array): { idat: Uint8Array[]; palette: Uint8Array | null; trns: Uint8Array | null } {
  const idat: Uint8Array[] = [];
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length = u32(bytes, at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const start = at + 8;
    const end = start + length;
    if (end + 4 > bytes.length) throw new NotAPng('the file ends in the middle of a chunk');
    const data = bytes.subarray(start, end);
    if (type === 'IDAT') idat.push(data);
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IEND') break;
    at = end + 4;
  }
  if (idat.length === 0) throw new NotAPng('a PNG with no pixels in it');
  return { idat, palette, trns };
}

/** The inflated image data, refused the moment it grows past what the header allows. */
async function inflate(parts: Uint8Array[], expected: number): Promise<Uint8Array> {
  const stream = new Blob(parts as Uint8Array<ArrayBuffer>[]).stream().pipeThrough(new DecompressionStream('deflate'));
  const reader = stream.getReader();
  const out = new Uint8Array(expected);
  let filled = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (filled + value.length > expected) {
        // Trailing bytes past the last line are allowed by some encoders only as
        // padding; anything more is a picture larger than it says it is.
        throw new NotAPng('more pixels than the header says');
      }
      out.set(value, filled);
      filled += value.length;
    }
  } catch (why) {
    void reader.cancel().catch(() => undefined);
    if (why instanceof NotAPng) throw why;
    throw new NotAPng('the pixels do not inflate');
  }
  if (filled < expected) throw new NotAPng('fewer pixels than the header says');
  return out;
}

/** The seven passes of Adam7, as (start x, start y, step x, step y). */
const ADAM7 = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const;

/** One pass as the encoder laid it out: its size in pixels, or none when it is empty. */
interface Pass {
  x: number;
  y: number;
  dx: number;
  dy: number;
  width: number;
  height: number;
}

function passesOf(header: PngHeader): Pass[] {
  if (!header.interlaced) {
    return [{ x: 0, y: 0, dx: 1, dy: 1, width: header.width, height: header.height }];
  }
  return ADAM7.map(([x, y, dx, dy]) => ({
    x,
    y,
    dx,
    dy,
    width: Math.ceil((header.width - x) / dx),
    height: Math.ceil((header.height - y) / dy),
  })).filter((pass) => pass.width > 0 && pass.height > 0);
}

function rowBytesOf(width: number, header: PngHeader): number {
  return Math.ceil((width * CHANNELS[header.colour]! * header.depth) / 8);
}

/** The five line filters undone in place, line by line. */
function unfilter(data: Uint8Array, at: number, width: number, height: number, header: PngHeader): Uint8Array {
  const stride = rowBytesOf(width, header);
  const bpp = Math.max(1, (CHANNELS[header.colour]! * header.depth) >> 3);
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const kind = data[at]!;
    at++;
    const line = y * stride;
    const above = line - stride;
    for (let i = 0; i < stride; i++) {
      const raw = data[at + i]!;
      const left = i >= bpp ? out[line + i - bpp]! : 0;
      const up = y > 0 ? out[above + i]! : 0;
      const corner = y > 0 && i >= bpp ? out[above + i - bpp]! : 0;
      let value: number;
      switch (kind) {
        case 0:
          value = raw;
          break;
        case 1:
          value = raw + left;
          break;
        case 2:
          value = raw + up;
          break;
        case 3:
          value = raw + ((left + up) >> 1);
          break;
        case 4: {
          const p = left + up - corner;
          const pa = Math.abs(p - left);
          const pb = Math.abs(p - up);
          const pc = Math.abs(p - corner);
          value = raw + (pa <= pb && pa <= pc ? left : pb <= pc ? up : corner);
          break;
        }
        default:
          throw new NotAPng('an unknown line filter');
      }
      out[line + i] = value & 0xff;
    }
    at += stride;
  }
  return out;
}

/** CRC-32 of a chunk's type and data, as every PNG chunk ends with. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crcOf(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crcOf(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * Pixels written as a PNG: eight-bit RGBA, no filters, no interlacing.
 *
 * For pictures the page builds and draws itself, such as a skin as the game shows it.
 * Plain on purpose — the bytes depend on nothing but the pixels and the platform's
 * deflate, and a picture this size is a few kilobytes either way.
 */
export async function encodePng(pixels: Pixels): Promise<Uint8Array<ArrayBuffer>> {
  return joined([new Uint8Array(SIGNATURE), headerChunk(pixels), chunk('IDAT', await deflated(pixels)), chunk('IEND', new Uint8Array(0))]);
}

/** The pixels as a PNG's image data: unfiltered lines, deflated. */
async function deflated({ width, height, rgba }: Pixels): Promise<Uint8Array> {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}

/** IHDR for eight-bit RGBA, no interlacing. */
function headerChunk({ width, height }: Pixels): Uint8Array {
  const head = new Uint8Array(13);
  const view = new DataView(head.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  head.set([8, 6, 0, 0, 0], 8);
  return chunk('IHDR', head);
}

function joined(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** One frame of an animated PNG after the first: a rectangle laid over the picture, and how long it stays. */
export interface ApngFrame {
  x: number;
  y: number;
  pixels: Pixels;
  /** Milliseconds. */
  delay: number;
}

/**
 * An animated PNG (APNG) that plays for ever: `first` whole, shown `firstDelay` milliseconds,
 * then each frame's rectangle put in place of what was there (blend `SOURCE`, nothing
 * disposed), and round again. A viewer that does not play APNG shows `first` alone, so the
 * file is an ordinary picture to anything that only reads PNG.
 *
 * Frames that are the same pixels are deflated once.
 */
export async function encodeApng(first: Pixels, firstDelay: number, frames: ApngFrame[]): Promise<Uint8Array<ArrayBuffer>> {
  let sequence = 0;
  const control = (x: number, y: number, { width, height }: Pixels, delay: number) => {
    const data = new Uint8Array(26);
    const view = new DataView(data.buffer);
    view.setUint32(0, sequence++);
    view.setUint32(4, width);
    view.setUint32(8, height);
    view.setUint32(12, x);
    view.setUint32(16, y);
    view.setUint16(20, Math.max(1, Math.round(delay)));
    view.setUint16(22, 1000);
    // dispose_op NONE, blend_op SOURCE.
    data.set([0, 0], 24);
    return chunk('fcTL', data);
  };
  const animation = new Uint8Array(8);
  new DataView(animation.buffer).setUint32(0, frames.length + 1);
  const parts = [new Uint8Array(SIGNATURE), headerChunk(first), chunk('acTL', animation), control(0, 0, first, firstDelay), chunk('IDAT', await deflated(first))];
  const packedOnce = new Map<Pixels, Uint8Array>();
  for (const frame of frames) {
    parts.push(control(frame.x, frame.y, frame.pixels, frame.delay));
    let packed = packedOnce.get(frame.pixels);
    if (!packed) {
      packed = await deflated(frame.pixels);
      packedOnce.set(frame.pixels, packed);
    }
    const data = new Uint8Array(4 + packed.length);
    new DataView(data.buffer).setUint32(0, sequence++);
    data.set(packed, 4);
    parts.push(chunk('fdAT', data));
  }
  parts.push(chunk('IEND', new Uint8Array(0)));
  return joined(parts);
}

/**
 * The pixels of a PNG.
 *
 * @param most the most pixels the caller is willing to hold; a header asking for more
 *   is refused before anything is inflated.
 */
export async function decodePng(bytes: Uint8Array, most = 2048 * 2048): Promise<Pixels> {
  const header = pngHeader(bytes);
  if (header.width * header.height > most) throw new NotAPng('the picture is larger than allowed');
  const { idat, palette, trns } = chunksOf(bytes);
  if (header.colour === 3 && !palette) throw new NotAPng('a palette picture without its palette');

  const passes = passesOf(header);
  const expected = passes.reduce((sum, pass) => sum + (rowBytesOf(pass.width, header) + 1) * pass.height, 0);
  const data = await inflate(idat, expected);

  const { width, height, depth, colour } = header;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const channels = CHANNELS[colour]!;
  // A sample scaled to eight bits, rounded to the nearest: the brightest value of every
  // depth becomes 255. The same arithmetic pngjs uses, so the two agree to the byte.
  const top = (1 << depth) - 1;
  const transparentGrey = colour === 0 && trns && trns.length >= 2 ? (trns[0]! << 8) | trns[1]! : -1;
  const transparentRgb =
    colour === 2 && trns && trns.length >= 6
      ? [(trns[0]! << 8) | trns[1]!, (trns[2]! << 8) | trns[3]!, (trns[4]! << 8) | trns[5]!]
      : null;

  let at = 0;
  for (const pass of passes) {
    const stride = rowBytesOf(pass.width, header);
    const lines = unfilter(data, at, pass.width, pass.height, header);
    at += (stride + 1) * pass.height;

    // One sample out of a line, at whatever depth: the raw value, not yet scaled.
    const sample = (line: number, index: number): number => {
      if (depth === 8) return lines[line + index]!;
      if (depth === 16) return (lines[line + index * 2]! << 8) | lines[line + index * 2 + 1]!;
      const bit = index * depth;
      const byte = lines[line + (bit >> 3)]!;
      return (byte >> (8 - depth - (bit & 7))) & top;
    };
    const eight = (value: number) => (depth === 8 ? value : Math.floor((value * 255) / top + 0.5));

    for (let py = 0; py < pass.height; py++) {
      const line = py * stride;
      const y = pass.y + py * pass.dy;
      for (let px = 0; px < pass.width; px++) {
        const x = pass.x + px * pass.dx;
        const to = (y * width + x) * 4;
        const first = px * channels;
        let r: number;
        let g: number;
        let b: number;
        let a = 255;
        if (colour === 3) {
          const index = sample(line, first);
          const p = index * 3;
          if (!palette || p + 2 >= palette.length) throw new NotAPng('a colour outside the palette');
          r = palette[p]!;
          g = palette[p + 1]!;
          b = palette[p + 2]!;
          a = trns && index < trns.length ? trns[index]! : 255;
        } else if (colour === 0 || colour === 4) {
          const grey = sample(line, first);
          r = g = b = eight(grey);
          if (colour === 4) a = eight(sample(line, first + 1));
          else if (grey === transparentGrey) a = 0;
        } else {
          const rr = sample(line, first);
          const gg = sample(line, first + 1);
          const bb = sample(line, first + 2);
          r = eight(rr);
          g = eight(gg);
          b = eight(bb);
          if (colour === 6) a = eight(sample(line, first + 3));
          else if (transparentRgb && rr === transparentRgb[0] && gg === transparentRgb[1] && bb === transparentRgb[2]) a = 0;
        }
        rgba[to] = r;
        rgba[to + 1] = g;
        rgba[to + 2] = b;
        rgba[to + 3] = a;
      }
    }
  }
  return { width, height, rgba };
}
