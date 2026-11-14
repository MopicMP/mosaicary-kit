import { describe, expect, it } from 'vitest';

import { armsOf, readSkin } from '../src/skin/index.js';
import { encodePng, type Pixels } from '../src/skin/png.js';

/**
 * Reading a skin's file, on skins this test paints itself: which arms, whether the game shows it
 * otherwise than drawn, and the old layout.
 */

/** The base layer of a modern skin, as the game reads it: head, body and limbs. */
const BASE: [number, number, number, number][] = [
  [0, 0, 32, 16],
  [0, 16, 56, 32],
  [16, 48, 48, 64],
];

/** A 64×64 skin with every base-layer place painted grey and the outer layer empty. */
function solid(width = 64, height = 64): Pixels {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const paint = (x0: number, y0: number, x1: number, y1: number, alpha = 255) => {
    for (let y = y0; y < Math.min(y1, height); y++) {
      for (let x = x0; x < x1; x++) rgba.set([120, 120, 130, alpha], (y * width + x) * 4);
    }
  };
  for (const [x0, y0, x1, y1] of BASE) paint(x0, y0, x1, y1);
  return { width, height, rgba };
}

function clear(pixels: Pixels, x0: number, y0: number, w: number, h: number): Pixels {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) pixels.rgba[(y * pixels.width + x) * 4 + 3] = 0;
  return pixels;
}

/** A slim skin: the columns only the classic body draws on, left empty on both arms' backs and undersides. */
function slim(): Pixels {
  const skin = solid();
  clear(skin, 54, 20, 2, 12);
  clear(skin, 50, 16, 2, 4);
  clear(skin, 46, 52, 2, 12);
  clear(skin, 42, 48, 2, 4);
  return skin;
}

describe('which arms', () => {
  it('reads classic where the classic-only columns are painted, and slim where they are not', async () => {
    expect(await armsOf(await encodePng(solid()))).toBe('classic');
    expect(await armsOf(await encodePng(slim()))).toBe('slim');
  });

  it('takes the arms it is told rather than reading them', async () => {
    expect((await readSkin(await encodePng(solid()), 'slim')).arms).toBe('slim');
  });
});

describe('what the game shows otherwise', () => {
  it('finds nothing in a skin painted solid, and a slim one read as slim', async () => {
    expect((await readSkin(await encodePng(solid()))).seeThrough).toBe(false);
    expect((await readSkin(await encodePng(slim()))).seeThrough).toBe(false);
  });

  it('marks a hole in the base layer, which the game fills in', async () => {
    const holed = clear(solid(), 20, 22, 2, 2);
    expect((await readSkin(await encodePng(holed))).seeThrough).toBe(true);
  });

  it('does not mark a stray pixel or two', async () => {
    const one = clear(solid(), 20, 22, 1, 1);
    expect((await readSkin(await encodePng(one))).seeThrough).toBe(false);
  });

  it('says the size and the old layout', async () => {
    const old = await readSkin(await encodePng(solid(64, 32)));
    expect(old).toMatchObject({ width: 64, height: 32, legacy: true, hd: false });
    expect(old.drawing.length).toBe(64 * 64 * 4);
  });
});
