import { readSkin, type Arms, type SkinSheet } from '../skin/index.js';

/**
 * Skins' files read once and kept, for the cards and the viewer: a card scrolled away and back,
 * or a skin opened in the viewer after its card, does not ask for the file again.
 *
 * Kept is the reading (a 64×64 drawing, sixteen kilobytes), not a picture: a canvas is let go
 * when its card is far from the view, and painted again from this when it comes back.
 */

/** About eight megabytes of drawings; the oldest go first. */
const KEPT_MOST = 500;
const kept = new Map<string, Promise<SkinSheet>>();

/**
 * A skin's file at `address`, read. Asked with `?for=view` by the caller: these files are only
 * shown, and the site does not count them as downloads.
 */
export function sheetOf(address: string, arms?: Arms): Promise<SkinSheet> {
  const key = `${address}#${arms ?? ''}`;
  let sheet = kept.get(key);
  if (!sheet) {
    sheet = fetch(address).then(async (answer) => {
      if (!answer.ok) throw new Error(`status ${answer.status}`);
      return readSkin(new Uint8Array(await answer.arrayBuffer()), arms);
    });
    // A file that did not come is not kept: the next look asks again.
    sheet.catch(() => kept.delete(key));
    kept.set(key, sheet);
    if (kept.size > KEPT_MOST) kept.delete(kept.keys().next().value!);
  }
  return sheet;
}
