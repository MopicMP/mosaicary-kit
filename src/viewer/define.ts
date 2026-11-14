/** Importing this registers the 3D viewers (src/viewer/index.ts). */
import { defineViewers } from './index.js';

defineViewers();

// The elements' and events' types come with the import that defines them.
export type * from './index.js';
