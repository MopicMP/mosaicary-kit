/**
 * Putting a skin on a Minecraft account, through Mojang's own endpoint.
 *
 * Mojang takes the picture as a file upload only. The JSON form that named the picture by its
 * address (`{"variant", "url"}`) has been refused by Mojang's firewall since October 2026, with
 * status 403 and an HTML page, so this always uploads.
 *
 * This runs where the player's access token is: the main process of a launcher, its Rust or
 * Node side. Mojang's API answers no cross-origin request, so a web page cannot call it, and a
 * token has no business in one anyway.
 */

import type { Arms, Client, Skin } from '../index.js';

export const MOJANG_SKINS = 'https://api.minecraftservices.com/minecraft/profile/skins';

/** A refusal from Mojang: its status and what it said. */
export class MojangError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'MojangError';
  }
}

export interface WearOptions {
  /** The player's Minecraft access token (`Authorization: Bearer …` at Mojang). */
  accessToken: string;
  /** The skin file, a PNG of 64×64 or 64×32. */
  png: Uint8Array;
  /** `classic` or `slim`: what Mojang calls `variant`. */
  arms: Arms;
  /** Another `fetch`: Electron's `net.fetch`, say. */
  fetch?: typeof fetch;
}

/** Uploads a skin to the player's account. Resolves with Mojang's answer: the player's profile. */
export async function wearSkin({ accessToken, png, arms, fetch: ask = globalThis.fetch.bind(globalThis) }: WearOptions): Promise<unknown> {
  const form = new FormData();
  form.set('variant', arms);
  form.set('file', new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' }), 'skin.png');
  const answer = await ask(MOJANG_SKINS, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}` },
    body: form,
  });
  const text = await answer.text();
  if (!answer.ok) {
    let message = text.slice(0, 200) || answer.statusText;
    try {
      const said = JSON.parse(text) as { errorMessage?: string; error?: string };
      message = said.errorMessage ?? said.error ?? message;
    } catch {
      // An HTML page from the firewall, or nothing: the status says enough.
    }
    throw new MojangError(answer.status, message);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * A skin from mosaicary.com put on the player: its file fetched (a download, as the player
 * takes it) and uploaded to Mojang with its own arms. An HD skin is refused before anything is
 * fetched, since Mojang takes only 64 wide; list with `size: '64'` to offer only those.
 */
export async function wearFromMosaicary(client: Client, skin: Skin, accessToken: string, options: { fetch?: typeof fetch } = {}): Promise<unknown> {
  if (skin.hd) throw new MojangError(400, 'Mojang takes only skins 64 pixels wide; this one is HD');
  const png = await client.file(skin);
  return wearSkin({ accessToken, png, arms: skin.arms, ...options });
}
