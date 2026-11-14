/**
 * Builds: Axiom blueprints (`.bp`), Litematica schematics (`.litematic`) and WorldEdit
 * schematics (`.schem`, the Sponge format), read, written and turned into one another.
 *
 * Every build on mosaicary.com comes in one of the three; this is how a launcher or a site
 * offers it in the other two, so a player takes it into whichever mod they build with.
 */

import { readBlueprint } from './axiom.js';
import { STRUCTURE_FORMATS, readStructure, writeStructure, type StructureFormat } from './structure.js';

export {
  NotAStructure,
  STRUCTURE_FORMATS,
  STRUCTURE_MOST_PLACES,
  blockCount,
  isStructureFormat,
  parseState,
  placedBlocks,
  readStructure,
  stateText,
  structureFormatOf,
  writeStructure,
  type PlacedBlock,
  type PlacedBlockEntity,
  type PlacedEntity,
  type Structure,
  type StructureFormat,
} from './structure.js';
export { BLUEPRINT_LIMITS, BLUEPRINT_MAGIC, NotABlueprint, looksLikeBlueprint, readBlueprint, type Blueprint } from './axiom.js';

/**
 * A build in another format: the same blocks, block entities and entities.
 *
 * Asked for the format it is already in, the bytes come back untouched. A blueprint keeps
 * its picture when it stays a blueprint; one made from a schematic gets a blank one, as
 * schematics carry none, and Axiom draws a new one the first time it is saved there.
 */
export async function convertBuild(data: Uint8Array, to: StructureFormat): Promise<Uint8Array> {
  const { format, structure } = await readStructure(data);
  if (format === to) return data;
  const thumbnail = format === 'axiom_blueprint' ? readBlueprint(data).thumbnail : undefined;
  return writeStructure(structure, to, { thumbnail });
}

/**
 * A file name for a build in a format: its name with what a file system refuses taken out,
 * and the format's own extension. `Tall tree 14` as Litematica is `Tall tree 14.litematic`.
 */
export function buildFileName(name: string, format: StructureFormat): string {
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'build';
  return `${clean}.${STRUCTURE_FORMATS[format].extension}`;
}
