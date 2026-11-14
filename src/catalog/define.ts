/** Importing this registers every block: `<mosaicary-catalog>` and the blocks it is made of (src/catalog/index.ts). */
import { defineBlocks } from './index.js';

defineBlocks();

// The elements' and events' types come with the import that defines them.
export type * from './index.js';
