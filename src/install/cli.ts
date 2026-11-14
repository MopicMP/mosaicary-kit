#!/usr/bin/env node
/**
 * `npx mosaicary-blocks`: the game's blocks for the build viewer, in a folder.
 *
 *   npx mosaicary-blocks [--out folder] [--version 1.21.4] [--jar client.jar] [--minecraft .minecraft]
 *
 * The folder is `./mosaicary-blocks` when not given. The latest release when no version is given;
 * taken from the game's own folder when it has that version, otherwise from Mojang's servers.
 */

import { installBlocks } from './blocks.js';

const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};

if (args.includes('--help') || args.includes('-h')) {
  console.log('npx mosaicary-blocks [--out folder] [--version 1.21.4] [--jar client.jar] [--minecraft .minecraft]');
  process.exit(0);
}

try {
  const done = await installBlocks({
    out: option('out') ?? 'mosaicary-blocks',
    version: option('version'),
    jar: option('jar'),
    minecraft: option('minecraft'),
    log: (line) => console.log(line),
  });
  console.log(`${done.version}: ${done.blockstates} block states, ${done.models} models, ${done.textures} textures -> ${done.out}`);
} catch (why) {
  console.error(why instanceof Error ? why.message : String(why));
  process.exit(1);
}
