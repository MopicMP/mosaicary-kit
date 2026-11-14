import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  blockCount,
  buildFileName,
  convertBuild,
  placedBlocks,
  readBlueprint,
  readStructure,
  stateText,
  structureFormatOf,
  writeStructure,
  type Structure,
  type StructureFormat,
} from '../src/builds/index.js';
import { byte, compound, int, list, readNamed, string, writeNamed } from '../src/builds/nbt.js';

/**
 * Builds in all three formats, read and written.
 *
 * The boxes here are made by the tests themselves. Files the mods saved are not kept in this
 * repository, since they are other people's; point `MOSAICARY_SAMPLES` at a folder of
 * `.litematic`, `.schem` and `.bp` files to read and turn those too.
 */
const SAMPLES = process.env.MOSAICARY_SAMPLES ?? '';
const FORMATS: StructureFormat[] = ['axiom_blueprint', 'litematica', 'sponge_schematic'];

/** Every block of a box, as "x,y,z state", so two boxes compare place by place. */
function places(structure: Structure): Set<string> {
  return new Set(placedBlocks(structure).map((one) => `${one.x},${one.y},${one.z} ${stateText(one.name, one.props)}`));
}

/** Four kinds of block in a box of three by two by two, a chest with a stone in it, and a block display. */
function box(): Structure {
  const chest = compound({
    Items: list('compound', [compound({ Slot: byte(0), id: string('minecraft:stone'), count: int(3) })]),
  });
  return {
    name: 'Test',
    author: 'Mosaicary',
    tags: ['test'],
    dataVersion: 4440,
    size: [3, 2, 2],
    palette: [
      'minecraft:air',
      'minecraft:stone',
      'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]',
      'minecraft:chest[facing=north,type=single,waterlogged=false]',
    ],
    blocks: Uint32Array.from([1, 2, 3, 0, 1, 2, 1, 1, 0, 0, 1, 1]),
    blockEntities: [{ x: 2, y: 0, z: 0, id: 'minecraft:chest', data: chest.type === 'compound' ? chest.value : new Map() }],
    entities: [
      {
        pos: [1.5, 2, 0.5],
        id: 'minecraft:block_display',
        data: new Map([['block_state', compound({ Name: string('minecraft:glowstone') })]]),
      },
    ],
  };
}

describe('a box made here', () => {
  it('goes into each format and back, every block in its place', async () => {
    const structure = box();
    for (const format of FORMATS) {
      const written = await writeStructure(structure, format, { now: 0 });
      expect(await structureFormatOf(written), format).toBe(format);
      const back = (await readStructure(written)).structure;
      expect(places(back), format).toEqual(places(structure));
      expect(blockCount(back), format).toBe(9);
    }
  });

  it('keeps the chest whole, with what is in it, and the display where it stood', async () => {
    const structure = box();
    for (const format of FORMATS) {
      const back = (await readStructure(await writeStructure(structure, format, { now: 0 }))).structure;
      const chest = back.blockEntities.find((one) => one.x === 2 && one.y === 0 && one.z === 0);
      expect(chest?.id, format).toBe('minecraft:chest');
      const items = chest?.data.get('Items');
      expect(items?.type === 'list' && items.value.length, format).toBe(1);
      expect(back.entities.length, format).toBe(1);
      expect(back.entities[0]?.id, format).toBe('minecraft:block_display');
      expect(back.entities[0]?.pos, format).toEqual([1.5, 2, 0.5]);
    }
  });

  it('is turned from any format into any other by one call', async () => {
    const before = places(box());
    for (const from of FORMATS) {
      const source = await writeStructure(box(), from, { now: 0 });
      for (const to of FORMATS) {
        const turned = await convertBuild(source, to);
        expect(await structureFormatOf(turned), `${from} to ${to}`).toBe(to);
        expect(places((await readStructure(turned)).structure), `${from} to ${to}`).toEqual(before);
        if (from === to) expect(turned, `${from} kept as it is`).toBe(source);
      }
    }
  });

  it('keeps a blueprint’s picture when it stays a blueprint, and gives one made from a schematic a PNG', async () => {
    const picture = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const blueprint = await writeStructure(box(), 'axiom_blueprint', { thumbnail: picture });
    expect([...readBlueprint(blueprint).thumbnail]).toEqual([...picture]);
    const fromSchematic = await convertBuild(await writeStructure(box(), 'litematica', { now: 0 }), 'axiom_blueprint');
    expect([...readBlueprint(fromSchematic).thumbnail.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });

  it('refuses bytes that are none of the three', async () => {
    expect(await structureFormatOf(new TextEncoder().encode('not a build'))).toBeNull();
    await expect(readStructure(new TextEncoder().encode('not a build'))).rejects.toThrow();
  });
});

describe('the parts', () => {
  it('writes and reads NBT strings the way Java does, an emoji and a nought included', () => {
    const tag = compound({ text: string('Привет 🙂 \u0000 end'), n: int(-5) });
    const { tag: back } = readNamed(writeNamed('', tag));
    expect(back.type === 'compound' && back.value.get('text')).toEqual(string('Привет 🙂 \u0000 end'));
    expect(back.type === 'compound' && back.value.get('n')).toEqual(int(-5));
  });

  it('names a file for each format, without what a file system refuses', () => {
    expect(buildFileName('Tall tree 14', 'litematica')).toBe('Tall tree 14.litematic');
    expect(buildFileName('Bus: 13 / red', 'sponge_schematic')).toBe('Bus 13 red.schem');
    expect(buildFileName('  ', 'axiom_blueprint')).toBe('build.bp');
  });
});

describe.skipIf(!SAMPLES || !existsSync(SAMPLES))('files the mods saved (MOSAICARY_SAMPLES)', () => {
  const files = SAMPLES && existsSync(SAMPLES) ? readdirSync(SAMPLES).filter((one) => /\.(litematic|schem|bp)$/.test(one)) : [];

  it('reads every one and takes it into each format and back, every block in its place', async () => {
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const { structure } = await readStructure(new Uint8Array(readFileSync(join(SAMPLES, name))));
      expect(blockCount(structure) + structure.entities.length, name).toBeGreaterThan(0);
      expect(structure.palette[0], name).toBe('minecraft:air');
      const before = places(structure);
      for (const format of FORMATS) {
        const back = (await readStructure(await writeStructure(structure, format, { now: 0 }))).structure;
        expect(places(back), `${name} as ${format}`).toEqual(before);
        expect(back.blockEntities.length, `${name} as ${format}: block entities`).toBe(structure.blockEntities.length);
        expect(back.entities.length, `${name} as ${format}: entities`).toBe(structure.entities.length);
      }
    }
  }, 120_000);
});
