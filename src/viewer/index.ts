/**
 * The 3D viewers, on mosaicary.com's own drawing code and three.js: `<mosaicary-skin>`, a skin
 * standing or walking, and `<mosaicary-build>`, a build with the game's own blocks. Apart from `mosaicary/catalog` so that a catalogue that never opens a
 * viewer does not bring three.js with it.
 *
 * ```html
 * <script type="module">import 'mosaicary/viewer/define';</script>
 * <mosaicary-skin src="…png?for=view"></mosaicary-skin>
 * ```
 */

import { MosaicaryBuild } from './build.js';
import { MosaicarySkin } from './skin.js';

/** Registers the viewers, once; `mosaicary/viewer/define` does this on import. */
export function defineViewers(): void {
  if (!customElements.get('mosaicary-skin')) customElements.define('mosaicary-skin', MosaicarySkin);
  if (!customElements.get('mosaicary-build')) customElements.define('mosaicary-build', MosaicaryBuild);
}

declare global {
  interface HTMLElementTagNameMap {
    'mosaicary-skin': MosaicarySkin;
    'mosaicary-build': MosaicaryBuild;
  }
}

export { MosaicarySkin } from './skin.js';
export { MosaicaryBuild } from './build.js';
export { blockFilesAt, blockSourceOf, buildAsProject, type BlockFiles, type Blocks } from './blocks.js';
export { Stage } from '../stage/stage.js';
export { buildFigure, type Figure } from '../stage/figure.js';
export { motionOf, type Clip, type Motion } from '../stage/motion.js';
export { skinProject } from '../skin/project.js';
export type { ConvertDetail, ReadDetail } from '../events.js';
