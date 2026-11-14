import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { installBlocks } from '../src/install/blocks.js';
import { zipEntries } from '../src/install/zip.js';

/**
 * The installer, on a client jar of the game: off unless `MOSAICARY_JAR` names one, since the jar
 * is Mojang's and not kept here. It never downloads in a test.
 */
const JAR = process.env.MOSAICARY_JAR ?? '';

describe('the zip reader', () => {
  it('refuses what is not a zip, by name', () => {
    expect(() => zipEntries(Buffer.from('not a zip at all, just some words that are long enough'))).toThrow('not a zip file');
  });
});

describe.skipIf(!JAR)('the installer, on a jar (MOSAICARY_JAR)', () => {
  it('lays out every block state, model and texture the build viewer asks for', async () => {
    const out = mkdtempSync(path.join(tmpdir(), 'mosaicary-blocks-'));
    try {
      const done = await installBlocks({ out, jar: JAR, version: 'test' });
      expect(done.blockstates).toBeGreaterThan(1000);
      expect(done.models).toBeGreaterThan(2000);
      const data = JSON.parse(readFileSync(path.join(out, 'blocks.json'), 'utf8')) as { blockstates: Record<string, unknown>; models: Record<string, unknown> };
      expect(data.blockstates.stone).toBeTruthy();
      expect(data.models.cube_all).toBeTruthy();
      expect(readdirSync(path.join(out, 'textures', 'block'))).toContain('stone.png');
      expect(readdirSync(path.join(out, 'textures', 'entity', 'chest')).length).toBeGreaterThan(0);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 120_000);
});
