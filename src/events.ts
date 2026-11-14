/**
 * The events the elements send, declared for TypeScript: with any of the package's entry points
 * imported, `element.addEventListener('mosaicary-pick', ({ detail }) => …)` knows what `detail` is,
 * and so does `document`. All of them bubble out of their shadow roots.
 */

import type { Picked } from './catalog/card.js';
import type { CatalogueFailure } from './catalog/store.js';
import type { StructureFormat } from './builds/index.js';
import type { SkinSheet } from './skin/index.js';

/** `mosaicary-read`: a skin's file was read; what it says. */
export interface ReadDetail {
  sheet: SkinSheet;
}

/** `mosaicary-convert`: the converter made a file, which the browser is now saving. */
export interface ConvertDetail {
  format: StructureFormat;
  bytes: Uint8Array;
  /** The file's name with its extension: `Tall tree.litematic`. */
  name: string;
}

declare global {
  interface GlobalEventHandlersEventMap {
    /** A card was picked. Cancelable: `preventDefault()` keeps the card from being shown as chosen. */
    'mosaicary-pick': CustomEvent<Picked>;
    /** A skin's file was read, by a card, a preview or the 3D viewer. */
    'mosaicary-read': CustomEvent<ReadDetail>;
    /** The converter made a file. */
    'mosaicary-convert': CustomEvent<ConvertDetail>;
    /** A page of the catalogue did not come; the cards say so and offer to try again. */
    'mosaicary-error': CustomEvent<CatalogueFailure>;
  }
}

export type { Picked, CatalogueFailure };
