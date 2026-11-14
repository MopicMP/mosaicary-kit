/**
 * Skins: reading a skin's file, drawing it worn, and putting it on a player.
 *
 * - `readSkin` — which body a skin is drawn for (classic or slim arms, read from its pixels),
 *   whether the game shows it otherwise than it is drawn (see-through places), the old layout;
 * - `paintSkin` — the skin worn, mid-stride, on a canvas, at any angle;
 * - `wearSkin`, `wearFromMosaicary` — onto a Minecraft account through Mojang.
 *
 * Reading runs anywhere (a page, Node, a Worker); painting needs a canvas.
 */

import { decodePng } from './png.js';
import { armsOfPixels, drawingOf, gameView, isLegacy, seeThroughOf, type Arms } from './sheet.js';

export { MOJANG_SKINS, MojangError, wearFromMosaicary, wearSkin, type WearOptions } from './wear.js';
export { CARD_TURN, paintSkin, type PaintOptions } from './paint.js';
export { decodePng, type Pixels } from './png.js';
export { armsOfPixels, drawingOf, gameView, isLegacy, seeThroughOf, type Arms } from './sheet.js';

/** What a skin's file says about it. */
export interface SkinSheet {
  /**
   * The body it is drawn for, read from the pixels: paint where only the classic body draws
   * means classic, paint there only where both draw means slim, and with neither (a blank or
   * transparent arm) classic, the game's default. Mojang's own `variant`, where known, is right
   * more often: a found skin's `arms` in the API comes from Mojang.
   */
  arms: Arms;
  width: number;
  height: number;
  /** Wider than 64: drawn only by mods that take HD skins; Mojang refuses these. */
  hd: boolean;
  /** The layout from before 1.8, 64×32: the game mirrors the right arm and leg into the left. */
  legacy: boolean;
  /**
   * The game shows it otherwise than it is drawn: see-through places in its base layer, which the
   * game fills in, or half see-through pixels in its outer layer, which the game draws solid. As
   * drawn only with mods (Entity Texture Features with "Allow skin transparency", say).
   */
  seeThrough: boolean;
  /** The drawing at 64×64 as drawn, see-through places kept: what `paintSkin` takes. */
  drawing: Uint8Array;
}

/** The most pixels a skin's file may open into here: 2048 × 2048, the widest HD skin there is. */
const MOST_PIXELS = 2048 * 2048;

/** Reads a skin's PNG. `arms` in place of reading them, when the API already says (`skin.arms`). */
export async function readSkin(png: Uint8Array, arms?: Arms): Promise<SkinSheet> {
  const pixels = await decodePng(png, MOST_PIXELS);
  const body = arms ?? armsOfPixels(pixels);
  const drawing = drawingOf(gameView(pixels, false));
  return {
    arms: body,
    width: pixels.width,
    height: pixels.height,
    hd: pixels.width > 64,
    legacy: isLegacy(pixels.width, pixels.height),
    seeThrough: seeThroughOf({ width: 64, height: 64, rgba: new Uint8ClampedArray(drawing) }, body),
    drawing,
  };
}

/** Which body a skin's PNG is drawn for: `classic` or `slim`, what Mojang calls `variant`. */
export async function armsOf(png: Uint8Array): Promise<Arms> {
  return armsOfPixels(await decodePng(png, MOST_PIXELS));
}
