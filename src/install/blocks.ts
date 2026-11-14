import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import { zipEntries } from './zip.js';

/**
 * The game's blocks for the build viewer (`<mosaicary-build>`), laid out in a folder: `blocks.json`
 * (every block state file and block model, by name) and the textures those models and the viewer's
 * own drawings of chests, heads, banners and the like ask for, under `textures/`. The same folder
 * mosaicary.com draws its builds from.
 *
 * Taken from the player's own copy of the game when there is one (`.minecraft/versions`), or from
 * Mojang's servers, as a launcher takes it; the download is checked against Mojang's own hash.
 * These are Mojang's files: serve them to your viewer, do not offer them as a download.
 */

/** The entity textures the viewer's own drawings use (src/stage/blueprint.ts). */
const ENTITY = ['chest', 'shulker', 'banner', 'skeleton', 'zombie', 'creeper', 'piglin', 'player/wide', 'enderdragon', 'decorated_pot', 'conduit', 'copper_golem', 'end_portal'];
const ENTITY_FILES: Record<string, string[]> = {
  banner: ['banner_base.png', 'base.png'],
  skeleton: ['skeleton.png', 'wither_skeleton.png'],
  zombie: ['zombie.png'],
  creeper: ['creeper.png'],
  piglin: ['piglin.png'],
  'player/wide': ['steve.png'],
  enderdragon: ['dragon.png'],
  decorated_pot: ['decorated_pot_base.png', 'decorated_pot_side.png'],
  conduit: ['base.png'],
  end_portal: ['end_portal.png'],
};

const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';

export interface InstallOptions {
  /** The folder to lay the blocks out in. Only `blocks.json` and `textures/` in it are replaced. */
  out: string;
  /** A client jar to read, in place of finding or downloading one. */
  jar?: string;
  /** The game's version (`1.21.4`, `26.3`); the latest release when left out. */
  version?: string;
  /** Where the game is installed; the usual place for this system when left out. */
  minecraft?: string;
  /** Told what is happening, a line at a time. */
  log?: (line: string) => void;
}

export interface Installed {
  version: string;
  /** Where the jar came from: a path, or Mojang's address. */
  from: string;
  blockstates: number;
  models: number;
  textures: number;
  out: string;
}

/** Where the game keeps itself on this system. */
export function minecraftFolder(): string {
  if (process.platform === 'win32') return path.join(process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming'), '.minecraft');
  if (process.platform === 'darwin') return path.join(homedir(), 'Library', 'Application Support', 'minecraft');
  return path.join(homedir(), '.minecraft');
}

async function json<T>(address: string): Promise<T> {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`${address} answered ${answer.status}`);
  return answer.json() as Promise<T>;
}

/** The jar of a version, from disk when the game has it, otherwise from Mojang. */
async function clientOf(options: InstallOptions): Promise<{ bytes: Buffer; version: string; from: string }> {
  const log = options.log ?? (() => undefined);
  if (options.jar) return { bytes: readFileSync(options.jar), version: options.version ?? path.basename(options.jar, '.jar'), from: options.jar };
  let version = options.version;
  type Manifest = { latest: { release: string }; versions: { id: string; url: string }[] };
  let manifest: Manifest | null = null;
  if (!version) {
    const got = await json<Manifest>(MANIFEST);
    manifest = got;
    version = got.latest.release;
    log(`latest release: ${version}`);
  }
  const local = path.join(options.minecraft ?? minecraftFolder(), 'versions', version, `${version}.jar`);
  if (existsSync(local)) return { bytes: readFileSync(local), version, from: local };
  const listed = manifest ?? (await json<Manifest>(MANIFEST));
  const entry = listed.versions.find((one) => one.id === version);
  if (!entry) throw new Error(`Mojang has no version ${version}`);
  const about = await json<{ downloads: { client: { url: string; sha1: string; size: number } } }>(entry.url);
  const client = about.downloads.client;
  log(`downloading ${version} from Mojang (${Math.round(client.size / 1048576)} MB)`);
  const answer = await fetch(client.url);
  if (!answer.ok) throw new Error(`${client.url} answered ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  if (createHash('sha1').update(bytes).digest('hex') !== client.sha1) throw new Error('the download does not match Mojang’s hash');
  return { bytes, version, from: client.url };
}

/** Lays the game's blocks out in `options.out`. */
export async function installBlocks(options: InstallOptions): Promise<Installed> {
  const { bytes, version, from } = await clientOf(options);
  const entries = zipEntries(bytes);
  const prefix = 'assets/minecraft/';
  const blockstates: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const textures: [string, Buffer][] = [];
  const wantedEntity = (rest: string) => {
    const folder = ENTITY.find((one) => rest.startsWith(`${one}/`) && !rest.slice(one.length + 1).includes('/'));
    if (!folder) return false;
    const file = rest.slice(folder.length + 1);
    return file.endsWith('.png') && (ENTITY_FILES[folder]?.includes(file) ?? true);
  };
  for (const entry of entries) {
    if (!entry.name.startsWith(prefix) || entry.name.endsWith('/')) continue;
    const rest = entry.name.slice(prefix.length);
    if (rest.startsWith('blockstates/') && rest.endsWith('.json')) {
      blockstates[rest.slice('blockstates/'.length, -'.json'.length)] = JSON.parse(entry.read().toString('utf8'));
    } else if (rest.startsWith('models/block/') && rest.endsWith('.json')) {
      models[rest.slice('models/block/'.length, -'.json'.length)] = JSON.parse(entry.read().toString('utf8'));
    } else if (rest.startsWith('textures/block/') && rest.endsWith('.png')) {
      textures.push([rest.slice('textures/'.length), entry.read()]);
    } else if (rest.startsWith('textures/entity/') && wantedEntity(rest.slice('textures/entity/'.length))) {
      textures.push([rest.slice('textures/'.length), entry.read()]);
    }
  }
  if (!Object.keys(blockstates).length) throw new Error(`${from} has no block states: not a Minecraft client jar`);

  mkdirSync(options.out, { recursive: true });
  rmSync(path.join(options.out, 'textures'), { recursive: true, force: true });
  writeFileSync(path.join(options.out, 'blocks.json'), JSON.stringify({ version, blockstates, models }));
  for (const [name, data] of textures) {
    const to = path.join(options.out, 'textures', name);
    mkdirSync(path.dirname(to), { recursive: true });
    writeFileSync(to, data);
  }
  return { version, from, blockstates: Object.keys(blockstates).length, models: Object.keys(models).length, textures: textures.length, out: options.out };
}
