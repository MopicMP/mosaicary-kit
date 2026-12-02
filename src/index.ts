/**
 * A client for the open API of mosaicary.com: Minecraft skins, Blockbench models and builds
 * (Axiom, Litematica, WorldEdit), listed, searched and fetched.
 *
 * The API is described at https://mosaicary.com/developers. Everything here is a thin layer
 * over it: the same parameters, the same fields, typed. Nothing is cached here; the API's own
 * answers say how long they may be kept, and a browser or a webview keeps them by itself.
 *
 * Credit is a condition of the API: a catalogue of your own made from these shows the Mosaicary
 * banner (`<mosaicary-banner>`) or one link to mosaicary.com (`SITE`) once on its screen, not a
 * credit on every card. The one name a card may carry is the item's (`creditOf`), and a licence
 * that asks for its author names them. The ready catalogue in `mosaicary/catalog` does all of it.
 */

/** The site, and the API's base address. */
export const SITE = 'https://mosaicary.com';

// ------------------------------------------------------------------ what the API answers

/** Whoever drew or made something, as the person who published it credited them. */
export interface Author {
  name: string;
  url: string | null;
}

/** Whoever published something on the site, and their page there. */
export interface Publisher {
  name: string;
  page: string;
}

/** What skins, models and builds have alike. */
interface Item {
  /** Twelve characters of `[0-9A-Za-z]`, stable for the life of the item. */
  id: string;
  name: string;
  /** Its page on the site: what a credit links to. */
  page: string;
  /** `null` when the publisher drew or made it themselves. */
  author: Author | null;
  publisher: Publisher;
  /** `cc0`, `cc-by`, `cc-by-sa`, `cc-by-nc`, `arr` (all rights reserved), a software licence (`mit`, …), or `null`. */
  license: string | null;
  category: string | null;
  tags: string[];
  likes: number;
  downloads: number;
  /** When it was published, as an ISO date. */
  published: string;
}

export type Arms = 'classic' | 'slim';

/** A skin, as https://mosaicary.com/developers describes every field. */
export interface Skin extends Item {
  /**
   * The one name a card may carry under `name`: whoever drew the skin, or for a found skin the
   * player it was seen on; `null` when all those players asked to be hidden. Never the site's
   * own account. Older answers kept at the edge may lack it, so `creditOf` works it out then.
   */
  by?: string | null;
  /**
   * The picture to show for the skin in a list or on a card: today the same address as `render`.
   * Older answers kept at the edge may lack it for a minute after the site starts sending it, so
   * `pictureOf` falls back to `render`.
   */
  picture?: string;
  /** Mojang's `variant`: `classic` (4-pixel arms) or `slim` (3-pixel arms). */
  arms: Arms;
  width: number;
  height: number;
  /** The layout from before 1.8, 64×32. */
  legacy: boolean;
  /** Wider than 64: drawn only by mods that take HD skins; Mojang refuses these. */
  hd: boolean;
  /** The file. Fetching it counts as a download, unless with `?for=view` (`fileOf`). */
  png: string;
  /** A picture of the skin worn, for lists. Never `null`. */
  preview: string;
  /** The skin's front, flat, 128×256. */
  front: string;
  /** The skin worn and turned, 256×256: the same kind of picture for every skin. */
  render: string;
  /** An animated render with the eyes blinking, for a skin with `eyes`; otherwise `null`. */
  live: string | null;
  /** Found on a player's account rather than published by a person: no licence, no author. */
  found: boolean;
  wearer: string | null;
  /** Its eyes come alive with the Fresh Moves resource pack. */
  eyes: boolean;
  /**
   * Mojang's texture hash, when Mojang already serves this drawing: the last part of its address
   * on textures.minecraft.net, which is the only place the game draws a player head's skin from.
   * `null` otherwise.
   */
  texture: string | null;
}

/** A Blockbench model (`.bbmodel`). */
export interface BbModel extends Item {
  /** Blockbench's format id: `free`, `java_block`, `bedrock`, `geckolib_model`, `modded_entity`, … */
  format: string;
  /** The file, as it was uploaded. Fetching it counts as a download, unless with `?for=view`. */
  file: string;
  bytes: number;
  /** A picture of the model, or `null` while it has none. */
  preview: string | null;
  cubes: number;
  meshes: number;
  bones: number;
  animations: number;
  textures: number;
  textureWidth: number;
  textureHeight: number;
}

/** The three formats a build comes in: Axiom blueprint, Litematica schematic, WorldEdit schematic. */
export type BuildFormat = 'axiom_blueprint' | 'litematica' | 'sponge_schematic';

/** A build: a piece of a world, saved by Axiom, Litematica or WorldEdit. */
export interface Build extends Item {
  format: BuildFormat;
  /** The file, in the format it was uploaded in. `mosaicary/builds` turns it into the other two. */
  file: string;
  bytes: number;
  /** A picture of the build (an Axiom blueprint's own thumbnail), or `null`. */
  preview: string | null;
  /** How many blocks it places, air left out. */
  blocks: number;
  /** How many entities it carries: block, item and text displays among them. */
  entities: number;
}

/** One page of a list. */
export interface Page<T> {
  items: T[];
  page: number;
  per: number;
  total: number;
  pages: number;
  /** The whole address of the next page of the same question, or `null` on the last page. */
  next: string | null;
}

// ------------------------------------------------------------------ what can be asked

type Sort = 'new' | 'popular' | 'downloads';

interface ListQuery {
  /** Words to look for in the name, the tags and the names of the publisher and authors; every word has to match. */
  q?: string;
  category?: string;
  /** Items carrying any of these tags (at most 10), or with `allTags` every one of them. */
  tags?: string[];
  allTags?: boolean;
  sort?: Sort;
  page?: number;
  /** 1 to 100. */
  per?: number;
}

export interface SkinQuery extends ListQuery {
  arms?: Arms;
  /** `64`: only the sizes Mojang accepts. `hd`: only wider ones. */
  size?: '64' | 'hd';
  category?: 'girls' | 'boys' | 'characters' | 'creatures';
  /** `published`: only skins people published. `found`: only skins found on players. */
  source?: 'all' | 'published' | 'found';
  /** Only skins whose eyes come alive with Fresh Moves. */
  eyes?: boolean;
}

export interface BbModelQuery extends ListQuery {
  category?: 'characters' | 'creatures' | 'weapons' | 'wearables' | 'vehicles' | 'furniture' | 'blocks' | 'machines' | 'items';
  /** Only models of this Blockbench format. */
  format?: string;
  /** Only models with animations. */
  animated?: boolean;
}

export interface BuildQuery extends ListQuery {
  category?: 'nature' | 'blocks' | 'vehicles' | 'roads' | 'holidays' | 'creatures' | 'furniture';
  format?: BuildFormat;
}

/** A tag and how many listed items carry it. */
export interface TagCount {
  tag: string;
  count: number;
}

// ------------------------------------------------------------------ the client

/** A refusal from the API: its status, its code (`no`) and its short English sentence. */
export class MosaicaryError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Seconds to wait, for a `429`. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'MosaicaryError';
  }
}

export interface ClientOptions {
  /** The site's address; another only for a copy of the site run locally. */
  origin?: string;
  /**
   * A developer key (`mosd_…`), for a server that needs more than one address's allowance.
   * Never in a page or an app on people's devices: anybody can read it there.
   */
  key?: string;
  /** Another `fetch`: Electron's `net.fetch`, Tauri's HTTP plugin, a mock in tests. */
  fetch?: typeof fetch;
  /**
   * The name your program goes by (`SomeLauncher/1.2`), sent as its User-Agent outside a browser;
   * `mosaicary-kit/<version>` when left out. The site refuses model and build files to the default
   * names of HTTP libraries (`node`, `python-requests`, `curl`…), which is what scrapers send; a
   * program that says who it is gets them. In a browser the browser names itself, and nothing is set.
   */
  agent?: string;
}

/** This package's own name and version, for the User-Agent it sends outside a browser. */
export const KIT_AGENT = 'mosaicary-kit/0.3.0 (+https://github.com/MopicMP/mosaicary-kit)';

export interface Client {
  skins: {
    list(query?: SkinQuery): Promise<Page<Skin>>;
    get(id: string): Promise<Skin>;
    tags(query?: { size?: '64' | 'hd' }): Promise<TagCount[]>;
  };
  models: {
    list(query?: BbModelQuery): Promise<Page<BbModel>>;
    get(id: string): Promise<BbModel>;
  };
  builds: {
    list(query?: BuildQuery): Promise<Page<Build>>;
    get(id: string): Promise<Build>;
  };
  /**
   * The bytes of a skin's, a model's or a build's file. `view: true` for a file that is only
   * shown (a 3D preview), which the site does not count as a download; leave it out when a
   * player takes the file, which is what the count is for.
   */
  file(item: Skin | BbModel | Build, options?: { view?: boolean }): Promise<Uint8Array>;
}

export function createClient(options: ClientOptions = {}): Client {
  const origin = (options.origin ?? SITE).replace(/\/+$/, '');
  const ask = options.fetch ?? globalThis.fetch.bind(globalThis);
  const headers: Record<string, string> = { accept: 'application/json' };
  if (options.key) headers.authorization = `Bearer ${options.key}`;
  // Only outside a page: a browser sends its own name, and a header of ours there would cost every
  // request a question beforehand (a CORS preflight), which the site answers only for keys.
  if (typeof document === 'undefined') headers['user-agent'] = options.agent ?? KIT_AGENT;

  async function answerOf(address: string, accept?: string): Promise<Response> {
    const answer = await ask(address.startsWith('http') ? address : `${origin}${address}`, {
      headers: accept ? { ...headers, accept } : headers,
    });
    if (answer.ok) return answer;
    let code = 'http_' + answer.status;
    let message = answer.statusText || `status ${answer.status}`;
    try {
      const said = (await answer.json()) as { no?: string; error?: string };
      if (said.no) code = said.no;
      if (said.error) message = said.error;
    } catch {
      // Not JSON: a proxy's page, say. The status is all there is.
    }
    const wait = Number(answer.headers.get('retry-after'));
    throw new MosaicaryError(answer.status, code, message, Number.isFinite(wait) && wait > 0 ? wait : null);
  }

  async function json<T>(address: string): Promise<T> {
    return (await answerOf(address)).json() as Promise<T>;
  }

  function queryOf(query: object): string {
    const said = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '' || value === false) continue;
      if (name === 'tags') {
        if (Array.isArray(value) && value.length) said.set('tag', value.join(','));
      } else if (name === 'allTags') said.set('tags', 'all');
      else if (value === true) said.set(name, '1');
      else said.set(name, String(value));
    }
    const text = said.toString();
    return text ? `?${text}` : '';
  }

  async function pageOf<T>(path: string, field: string, query: object): Promise<Page<T>> {
    const said = await json<Record<string, unknown> & Omit<Page<T>, 'items'>>(`${path}${queryOf(query)}`);
    return {
      items: (said[field] as T[]) ?? [],
      page: said.page,
      per: said.per,
      total: said.total,
      pages: said.pages,
      // Worked out where the site does not send it yet (an answer kept from before it did).
      next: said.next !== undefined ? said.next : said.page < said.pages ? `${origin}${path}${queryOf({ ...query, page: said.page + 1 })}` : null,
    };
  }

  const one = (path: string, id: string) => {
    if (!/^[0-9A-Za-z]{10,16}$/.test(id)) throw new MosaicaryError(404, 'no_such_model', 'not an id the site gives out');
    return `${path}/${id}`;
  };

  return {
    skins: {
      list: (query = {}) => pageOf<Skin>('/api/skins', 'skins', query),
      get: (id) => json<Skin>(one('/api/skins', id)),
      tags: async (query = {}) => (await json<{ tags: TagCount[] }>(`/api/skins/tags${queryOf(query)}`)).tags,
    },
    models: {
      list: (query = {}) => pageOf<BbModel>('/api/bbmodels', 'models', query),
      get: (id) => json<BbModel>(one('/api/bbmodels', id)),
    },
    builds: {
      list: (query = {}) => pageOf<Build>('/api/builds', 'builds', query),
      get: (id) => json<Build>(one('/api/builds', id)),
    },
    async file(item, { view = false } = {}) {
      const address = fileOf(item, { view });
      return new Uint8Array(await (await answerOf(address, '*/*')).arrayBuffer());
    },
  };
}

/** The picture to show for a skin in a list or on a card: `picture`, or `render` in an answer from before it. */
export function pictureOf(skin: Skin): string {
  return skin.picture ?? skin.render;
}

/** The address of an item's file; with `view`, one the site does not count as a download. */
export function fileOf(item: Skin | BbModel | Build, { view = false }: { view?: boolean } = {}): string {
  const address = 'png' in item ? item.png : item.file;
  if (!view) return address;
  return `${address}${address.includes('?') ? '&' : '?'}for=view`;
}

/**
 * The one name to show under an item and where it links (its page on the site): its author when
 * the publisher credited one, otherwise its publisher; for a skin found on a player, that player,
 * since its publisher is the site's own account. `null` when there is nobody to name. Mosaicary
 * itself is credited once per catalogue, with the banner or one link, not on each card.
 */
export function creditOf(item: Skin | BbModel | Build): { name: string; href: string } | null {
  const skin = 'png' in item ? item : null;
  const name =
    skin && skin.by !== undefined ? skin.by : skin?.found ? skin.wearer : (item.author?.name ?? item.publisher.name);
  return name ? { name, href: item.page } : null;
}
