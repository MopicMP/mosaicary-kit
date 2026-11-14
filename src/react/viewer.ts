/**
 * The 3D viewers as React components, for React 18 and 19:
 *
 * ```tsx
 * import { MosaicarySkin } from 'mosaicary/react/viewer';
 *
 * <MosaicarySkin skin={skin} still style={{ height: 360 }} />
 * ```
 *
 * Importing this registers them, as `mosaicary/viewer/define` does, and brings three.js.
 */

import '../viewer/define.js';
import type { Build, Skin } from '../index.js';
import type { CatalogWords } from '../catalog/words.js';
import type { ReadDetail } from '../events.js';
import type { BlockFiles } from '../viewer/blocks.js';
import type { MosaicaryBuild as BuildElement, MosaicarySkin as SkinElement } from '../viewer/index.js';
import { wrap } from './wrap.js';

interface Speaks {
  lang?: string;
  words?: Partial<CatalogWords> | null;
}

export const MosaicarySkin = wrap<SkinElement, Speaks & {
  /** A skin file's address; with `?for=view` on mosaicary.com, so that showing it is not a download. */
  src?: string;
  arms?: 'classic' | 'slim';
  /** A skin from the API, in place of `src` and `arms`. */
  skin?: Skin;
  /** The clip it starts with: `idle` (standing) or `walk`. */
  clip?: 'idle' | 'walk';
  /** Not playing until the visitor starts it. */
  still?: boolean;
  onRead?: (event: CustomEvent<ReadDetail>) => void;
}>('mosaicary-skin', { properties: ['skin', 'words'], flags: ['still'], events: { onRead: 'mosaicary-read' } }, 'MosaicarySkin');

export const MosaicaryBuild = wrap<BuildElement, Speaks & {
  /** A build file's address. */
  src?: string;
  /** A build from the API, in place of `src`. */
  build?: Build;
  /** Where the game's blocks are served (`npx mosaicary-blocks`). */
  blocks?: string;
  /** The game's blocks read some other way, in place of `blocks`. */
  blockFiles?: BlockFiles | null;
}>('mosaicary-build', { properties: ['build', 'blockFiles', 'words'] }, 'MosaicaryBuild');
