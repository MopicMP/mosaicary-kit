/**
 * A catalogue's state without any look: which tab, what is searched, how it is filtered, what has
 * come so far and whether more is coming. Every block of one catalogue (the tabs, the search, the
 * filters, the cards, the count) reads and changes the same one, found by its name, so the blocks
 * can stand anywhere in a page and still work as one: the search in a launcher's title bar, the
 * cards in its side panel.
 *
 * Also usable on its own, by a host that draws everything itself:
 *
 * ```js
 * const shelf = catalogueNamed('main');
 * shelf.addEventListener('items', ({ detail }) => draw(detail.items));
 * shelf.setFilter({ category: 'girls' });
 * shelf.more();
 * ```
 *
 * Events: `reset` (the list was emptied: another tab, search or filter), `items` (`{ items }` that
 * came), `state` (loading, a failure, the count), `filters` (the tab, the search or a filter changed).
 */

import { MosaicaryError, createClient, type BbModel, type Build, type Client, type Page, type Skin, type TagCount } from '../index.js';

export type CatalogKind = 'skins' | 'models' | 'builds';
export type CatalogItem = Skin | BbModel | Build;

export const KINDS: CatalogKind[] = ['skins', 'models', 'builds'];

/** Each tab's categories, as the API takes them. */
export const CATEGORIES: Record<CatalogKind, string[]> = {
  skins: ['girls', 'boys', 'characters', 'creatures'],
  models: ['characters', 'creatures', 'weapons', 'wearables', 'vehicles', 'furniture', 'blocks', 'machines', 'items'],
  builds: ['nature', 'blocks', 'vehicles', 'roads', 'holidays', 'creatures', 'furniture'],
};
export const SORTS = ['new', 'popular', 'downloads'] as const;
export const FORMATS = ['axiom_blueprint', 'litematica', 'sponge_schematic'] as const;
/** The most tags one question may name, as the API takes them. */
export const TAGS_MOST = 10;

/** What a tab is filtered by. Kept per tab, so going to another tab and back keeps them. */
export interface Filters {
  category: string | null;
  sort: (typeof SORTS)[number];
  arms: 'classic' | 'slim' | null;
  animated: boolean;
  format: (typeof FORMATS)[number] | null;
  tags: string[];
  tagsAll: boolean;
}

export const NO_FILTERS: Filters = { category: null, sort: 'new', arms: null, animated: false, format: null, tags: [], tagsAll: false };

/** Whether anything but the order narrows the list. */
export function narrowed(f: Filters): boolean {
  return f.category !== null || f.arms !== null || f.animated || f.format !== null || f.tags.length > 0;
}

/** What the blocks may say about the catalogue they stand in; the first to say wins. */
export interface CatalogueOptions {
  origin?: string;
  kinds?: CatalogKind[];
  /** `64`: only the skins Mojang accepts. */
  size?: '64';
  per?: number;
}

/**
 * How long a failed page waits before it is asked again: doubled after every failure in a row, up
 * to a minute, so a refusal that stays is not asked every few seconds for ever.
 */
const RETRY_MS = 5000;
const RETRY_MOST_MS = 60_000;

/**
 * Why the last page did not come. `status`, `code` and `retryAfter` are the API's when it refused
 * (`MosaicaryError`); a network failure has only `message`, the browser's own words.
 */
export interface CatalogueFailure {
  message: string;
  status: number | null;
  code: string | null;
  /** Seconds the API asked to wait, for a `429`. */
  retryAfter: number | null;
}

/** What a `Catalogue` announces; `detail` is set only for `items`. */
export interface CatalogueEventMap {
  /** A page came: the new items, in `detail.items`; `catalogue.items` holds them all. */
  items: CustomEvent<{ items: CatalogItem[] }>;
  /** The list was emptied for a new question: a search, a filter, another tab. */
  reset: CustomEvent<undefined>;
  /** The question changed: the tab, the search or a filter. */
  filters: CustomEvent<undefined>;
  /** Loading, failing (`failure`) or the count (`total`) changed. */
  state: CustomEvent<undefined>;
}

export interface Catalogue {
  addEventListener<K extends keyof CatalogueEventMap>(type: K, listener: (event: CatalogueEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof CatalogueEventMap>(type: K, listener: (event: CatalogueEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void;
}

export class Catalogue extends EventTarget {
  kinds: CatalogKind[] = KINDS;
  kind: CatalogKind = 'skins';
  q = '';
  items: CatalogItem[] = [];
  total: number | null = null;
  page = 0;
  pages = Infinity;
  loading = false;
  failed: string | null = null;
  /** The same failure with the API's status and code, for a host that says it its own way. */
  failure: CatalogueFailure | null = null;
  /** When a failed page may be asked again. */
  retryAt = 0;
  /** The skins' tags and how many carry each, once fetched; null before. */
  tagCounts: TagCount[] | null = null;

  #options: CatalogueOptions = {};
  #client: Client | null = null;
  #filters = new Map<CatalogKind, Filters>();
  #fails = 0;
  /** Not before this may a refused page be asked again, even by hand: the API's `Retry-After`. */
  #notBefore = 0;
  #asked = 0;
  #tagsAsked = false;

  constructor(readonly name: string) {
    super();
  }

  /** Settles the origin, the tabs and the size; a block calls this with its attributes. */
  configure(options: CatalogueOptions): void {
    const changed = (Object.keys(options) as (keyof CatalogueOptions)[]).some((key) => options[key] !== undefined && this.#options[key] === undefined);
    if (!changed) return;
    for (const [key, value] of Object.entries(options)) {
      if (value !== undefined && (this.#options as Record<string, unknown>)[key] === undefined) (this.#options as Record<string, unknown>)[key] = value;
    }
    this.#client = null;
    if (options.kinds?.length) {
      this.kinds = options.kinds;
      if (!this.kinds.includes(this.kind)) this.kind = this.kinds[0]!;
    }
    this.restart();
  }

  get client(): Client {
    this.#client ??= createClient({ origin: this.#options.origin });
    return this.#client;
  }

  filtersOf(kind: CatalogKind = this.kind): Filters {
    let filters = this.#filters.get(kind);
    if (!filters) {
      filters = { ...NO_FILTERS, tags: [] };
      this.#filters.set(kind, filters);
    }
    return filters;
  }

  setKind(kind: CatalogKind): void {
    if (!this.kinds.includes(kind) || kind === this.kind) return;
    this.kind = kind;
    this.restart();
  }

  setQuery(q: string): void {
    if (q === this.q) return;
    this.q = q;
    this.restart();
  }

  setFilter(change: Partial<Filters>): void {
    Object.assign(this.filtersOf(), change);
    this.restart();
  }

  /** Every filter of the tab back as it was, the order kept. */
  resetFilters(): void {
    this.#filters.set(this.kind, { ...NO_FILTERS, tags: [], sort: this.filtersOf().sort });
    this.restart();
  }

  /** Empties the list for the question as it now stands; the cards ask for the first page as they see their end. */
  restart(): void {
    this.#asked++;
    this.items = [];
    this.total = null;
    this.page = 0;
    this.pages = Infinity;
    this.loading = false;
    this.failed = null;
    this.failure = null;
    this.retryAt = 0;
    this.#notBefore = 0;
    this.#fails = 0;
    this.#emit('filters');
    this.#emit('reset');
    this.#emit('state');
    if (this.kind === 'skins') void this.loadTags();
  }

  /** Whether another page may be asked for now. */
  get wanting(): boolean {
    return !this.loading && this.page < this.pages && (!this.failed || Date.now() >= this.retryAt);
  }

  /**
   * The failed page again without the growing pause: what a "try again" button does. At once,
   * unless the API asked to wait (`429` with `Retry-After`); then as soon as that wait is over.
   */
  retry(): Promise<void> {
    this.retryAt = this.#notBefore;
    const wait = this.#notBefore - Date.now();
    if (wait <= 0) return this.more();
    return new Promise((done) => setTimeout(() => done(this.more()), wait));
  }

  /** The next page, if there is one and nothing is on its way. */
  async more(): Promise<void> {
    if (!this.wanting) return;
    const asked = this.#asked;
    this.loading = true;
    this.failed = null;
    this.failure = null;
    this.#emit('state');
    const f = this.filtersOf();
    const common = {
      q: this.q || undefined,
      category: (f.category ?? undefined) as never,
      sort: f.sort,
      tags: f.tags.length ? f.tags : undefined,
      allTags: f.tagsAll && f.tags.length > 1,
      page: this.page + 1,
      per: this.#options.per ?? 36,
    };
    try {
      const api = this.client;
      const got: Page<CatalogItem> =
        this.kind === 'skins'
          ? await api.skins.list({ ...common, size: this.#options.size, arms: f.arms ?? undefined })
          : this.kind === 'models'
            ? await api.models.list({ ...common, animated: f.animated })
            : await api.builds.list({ ...common, format: f.format ?? undefined });
      if (asked !== this.#asked) return;
      this.#fails = 0;
      this.items.push(...got.items);
      this.total = got.total;
      this.page = got.page;
      this.pages = got.pages;
      this.#emit('items', { items: got.items });
    } catch (why) {
      if (asked !== this.#asked) return;
      this.failed = why instanceof Error ? why.message : String(why);
      this.failure = why instanceof MosaicaryError
        ? { message: why.message, status: why.status, code: why.code, retryAfter: why.retryAfter }
        : { message: this.failed, status: null, code: null, retryAfter: null };
      const asks = why instanceof MosaicaryError && why.retryAfter ? why.retryAfter * 1000 : 0;
      this.#notBefore = asks ? Date.now() + asks : 0;
      const wait = Math.max(asks, Math.min(RETRY_MOST_MS, RETRY_MS * 2 ** this.#fails++));
      this.retryAt = Date.now() + wait;
      // Said again once the wait is over, so that the cards look whether their end is still in view.
      setTimeout(() => asked === this.#asked && this.#emit('state'), wait);
    } finally {
      if (asked === this.#asked) {
        this.loading = false;
        this.#emit('state');
      }
    }
  }

  /** The skins' tags, once a visit. */
  async loadTags(): Promise<void> {
    if (this.#tagsAsked) return;
    this.#tagsAsked = true;
    try {
      this.tagCounts = await this.client.skins.tags(this.#options.size ? { size: this.#options.size } : {});
      this.#emit('filters');
    } catch {
      // Without counts the tag list is simply not offered; asked again on the next visit.
      this.#tagsAsked = false;
    }
  }

  #emit(type: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

const named = new Map<string, Catalogue>();

/** The catalogue of this name, made the first time anything asks for it. */
export function catalogueNamed(name = 'main'): Catalogue {
  let shelf = named.get(name);
  if (!shelf) {
    shelf = new Catalogue(name);
    named.set(name, shelf);
  }
  return shelf;
}
