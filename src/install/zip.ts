import { inflateRawSync } from 'node:zlib';

/**
 * Reading a zip (the game's jar is one) without any program or library: the central directory at
 * its end lists every file, where it starts and how it is packed, stored or deflated. Enough for a
 * jar, which uses nothing else; a zip64 archive (over 65 535 files or 4 GB) is refused by name.
 */

export interface ZipEntry {
  name: string;
  read(): Buffer;
}

const END = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

export function zipEntries(data: Buffer): ZipEntry[] {
  let end = -1;
  // The end record is the last thing in the file, followed only by a comment of up to 64 KB.
  for (let at = data.length - 22; at >= Math.max(0, data.length - 22 - 0xffff); at--) {
    if (data.readUInt32LE(at) === END) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error('not a zip file');
  const count = data.readUInt16LE(end + 10);
  let at = data.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error('a zip64 archive, which this does not read');
  const entries: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (data.readUInt32LE(at) !== CENTRAL) throw new Error('the zip file is broken');
    const method = data.readUInt16LE(at + 10);
    const packed = data.readUInt32LE(at + 20);
    const nameLength = data.readUInt16LE(at + 28);
    const extraLength = data.readUInt16LE(at + 30);
    const commentLength = data.readUInt16LE(at + 32);
    const local = data.readUInt32LE(at + 42);
    const name = data.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;
    entries.push({
      name,
      read() {
        if (data.readUInt32LE(local) !== LOCAL) throw new Error(`the zip file is broken at ${name}`);
        const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
        const raw = data.subarray(start, start + packed);
        if (method === 0) return Buffer.from(raw);
        if (method === 8) return inflateRawSync(raw);
        throw new Error(`${name} is packed in a way this does not read (${method})`);
      },
    });
  }
  return entries;
}
