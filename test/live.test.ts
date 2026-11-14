import { describe, expect, it } from 'vitest';

import { convertBuild, structureFormatOf } from '../src/builds/index.js';
import { createClient, fileOf } from '../src/index.js';

/**
 * Against the site itself, so that what the client expects is what the site answers. Off unless
 * `MOSAICARY_LIVE` names the site (`https://mosaicary.com`, or a local copy). Files are fetched
 * with `?for=view` only: these tests look, they do not download, and the site's counters stay true.
 */
const LIVE = process.env.MOSAICARY_LIVE ?? '';
const client = createClient({ origin: LIVE || undefined });

describe.skipIf(!LIVE)('the site', () => {
  it('lists skins Mojang accepts, one of them in full, and its file is a PNG', async () => {
    const page = await client.skins.list({ size: '64', per: 2 });
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.total).toBeGreaterThanOrEqual(page.items.length);
    const first = page.items[0]!;
    expect(first.hd).toBe(false);
    expect(['classic', 'slim']).toContain(first.arms);
    const one = await client.skins.get(first.id);
    expect(one.id).toBe(first.id);
    const png = await client.file(one, { view: true });
    expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(fileOf(one, { view: true })).toContain('for=view');
  });

  it('counts the skins’ tags', async () => {
    const tags = await client.skins.tags();
    expect(tags.length).toBeGreaterThan(0);
    expect(typeof tags[0]!.count).toBe('number');
  });

  it('lists Blockbench models, and one of them in full', async () => {
    const page = await client.models.list({ per: 3 });
    expect(page.items.length).toBeGreaterThan(0);
    const one = await client.models.get(page.items[0]!.id);
    expect(one.format).not.toMatch(/^(skin_png|axiom_blueprint|litematica|sponge_schematic|figura)$/);
    expect(one.file).toMatch(/\/api\/models\/[0-9A-Za-z]+\/file/);
  });

  it('lists builds, and turns one into Litematica and WorldEdit', async () => {
    const page = await client.builds.list({ format: 'axiom_blueprint', per: 2 });
    expect(page.items.length).toBeGreaterThan(0);
    const build = await client.builds.get(page.items[0]!.id);
    expect(build.blocks + build.entities).toBeGreaterThan(0);
    const bytes = await client.file(build, { view: true });
    expect(await structureFormatOf(bytes)).toBe('axiom_blueprint');
    expect(await structureFormatOf(await convertBuild(bytes, 'litematica'))).toBe('litematica');
    expect(await structureFormatOf(await convertBuild(bytes, 'sponge_schematic'))).toBe('sponge_schematic');
  });
});
