/**
 * The game's block states, models and textures for the build viewer: from a folder the
 * `mosaicary-blocks` installer laid out (src/install/blocks.ts), at an address the page can fetch,
 * or from wherever a host keeps them (`BlockFiles` of its own: a launcher reading its disk).
 *
 * They are Mojang's files. The installer takes them from the player's own copy of the game, or
 * from Mojang's servers, as a launcher does; this package carries none of them.
 */

import { blueprintRoot, looksLikeBlueprint, readBlueprint } from '../builds/axiom.js';
import { blockCount, placedBlocks, readStructure } from '../builds/structure.js';
import type { Project } from '../stage/bbmodel.js';
import { BLUEPRINT_MOST_BLOCKS, TooBigToDraw, blueprintBlocks, blueprintProject, type BlockSource, type BlockTexture } from '../stage/blueprint.js';

/** What `blocks.json` holds: every block state file and block model of the game, by name. */
export interface Blocks {
  version: string;
  blockstates: Record<string, unknown>;
  models: Record<string, unknown>;
}

/** Where the files are read from. */
export interface BlockFiles {
  /** `blocks.json`. */
  blocks(): Promise<Blocks>;
  /** A texture by its path under `textures/` (`block/stone.png`), or null when there is none. */
  texture(path: string): Promise<Blob | null>;
}

/** The files under an address the page can fetch: `https://example.com/blocks/`, or a launcher's own local server. */
export function blockFilesAt(base: string): BlockFiles {
  const root = base.endsWith('/') ? base : `${base}/`;
  return {
    async blocks() {
      const answer = await fetch(`${root}blocks.json`);
      if (!answer.ok) throw new Error('the block data did not come');
      return (await answer.json()) as Blocks;
    },
    async texture(path) {
      const answer = await fetch(`${root}textures/${path}`);
      return answer.ok ? answer.blob() : null;
    },
  };
}

/** Block sources made, by their files, so a page with many builds reads `blocks.json` and each texture once. */
const made = new WeakMap<BlockFiles, Promise<BlockSource>>();

/** The source the build model asks for blocks: textures cut to their first frame and tinted on a canvas, as the site's are. */
export function blockSourceOf(files: BlockFiles): Promise<BlockSource> {
  let source = made.get(files);
  if (!source) {
    source = files.blocks().then((data) => {
      const textures = new Map<string, Promise<BlockTexture | null>>();
      return {
        blockstate: (name: string) => data.blockstates[name] ?? null,
        model: (name: string) => data.models[name] ?? null,
        texture(path: string, tint: [number, number, number] | null, firstFrame: boolean) {
          const key = `${path}|${tint?.join(',') ?? ''}|${firstFrame}`;
          let one = textures.get(key);
          if (!one) {
            one = (async () => {
              const blob = await files.texture(path);
              if (!blob) return null;
              const picture = await createImageBitmap(blob);
              const width = picture.width;
              const height = firstFrame ? Math.min(picture.height, picture.width) : picture.height;
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const pen = canvas.getContext('2d');
              if (!pen) return null;
              pen.drawImage(picture, 0, 0);
              if (tint) {
                const pixels = pen.getImageData(0, 0, width, height);
                for (let i = 0; i < pixels.data.length; i += 4) {
                  pixels.data[i] = (pixels.data[i]! * tint[0]) / 255;
                  pixels.data[i + 1] = (pixels.data[i + 1]! * tint[1]) / 255;
                  pixels.data[i + 2] = (pixels.data[i + 2]! * tint[2]) / 255;
                }
                pen.putImageData(pixels, 0, 0);
              }
              return { source: canvas.toDataURL('image/png'), width, height };
            })().catch(() => null);
            textures.set(key, one);
          }
          return one;
        },
      };
    });
    // Files that did not come are not kept: the next build asks again.
    source.catch(() => made.delete(files));
    made.set(files, source);
  }
  return source;
}

/**
 * A build in any of the three formats as a Blockbench project the stage draws: a blueprint read
 * straight from its sections, Litematica's and WorldEdit's through the common shape. Too many
 * blocks to draw in good time is `TooBigToDraw`.
 */
export async function buildAsProject(bytes: Uint8Array, files: BlockFiles, signal?: AbortSignal): Promise<Project> {
  if (looksLikeBlueprint(bytes)) {
    const blueprint = readBlueprint(bytes);
    if (blueprint.blocks > BLUEPRINT_MOST_BLOCKS) throw new TooBigToDraw(blueprint.blocks);
    const root = await blueprintRoot(bytes, blueprint);
    signal?.throwIfAborted();
    return blueprintProject(blueprintBlocks(root), await blockSourceOf(files), blueprint.name || 'blueprint', signal);
  }
  const { structure } = await readStructure(bytes);
  const blocks = blockCount(structure);
  if (blocks > BLUEPRINT_MOST_BLOCKS) throw new TooBigToDraw(blocks);
  signal?.throwIfAborted();
  return blueprintProject(placedBlocks(structure), await blockSourceOf(files), structure.name || 'build', signal);
}

export { TooBigToDraw };
