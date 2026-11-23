/**
 * The catalogue of mosaicary.com for a page, a webview or a launcher's window: blocks to put
 * wherever a host likes (./blocks.ts), the state they share (./store.ts), and the whole catalogue
 * at once, `<mosaicary-catalog>`, which is the same blocks laid out as the site lays them out.
 *
 * ```html
 * <script type="module">import 'mosaicary/catalog/define';</script>
 * <mosaicary-catalog kinds="skins,builds" size="64" lang="es"></mosaicary-catalog>
 * ```
 *
 * What a person picks is announced with a `mosaicary-pick` event (`{ kind, item, sheet }`); what
 * to do with it (put a skin on, download a build, open a model) is the host's. The catalogue opens
 * with the Mosaicary banner, the credit the API asks for (`<mosaicary-banner>`, or
 * `<mosaicary-credit>` as words, for a catalogue put together from blocks). Its colours and
 * letters are taken from the page it stands on (./theme.ts); `accent` and `surface` set them.
 *
 * Attributes: `kinds` (`skins`, `models`, `builds`, comma-separated, all three by default),
 * `lang`, `size` (`64` for only the skins Mojang accepts), `origin` (another copy of the site),
 * `catalogue` (the name its blocks share, for a host that adds blocks of its own to it), `accent`
 * and `surface` (colours: the host's own accent, and the surface in place of the page's), `from`
 * (a short name of the host for the banner's link).
 */

import { HUNT, SCOPES, TOKENS } from './style.js';
import { el } from './card.js';
import { MosaicaryCard, MosaicaryCards, MosaicaryCredit, MosaicaryFilters, MosaicaryFound, MosaicarySearch, MosaicarySkinPreview, MosaicaryTabs } from './blocks.js';
import { MosaicaryBuildConverter } from './converter.js';
import { MosaicaryBanner } from './banner.js';
import { wordsFor, type CatalogWords } from './words.js';
import { followLang, langOf, unfollowLang } from './lang.js';
import { fitToPage, fittedStyle, refit, stopFitting } from './theme.js';

const LAYOUT = `
/* Painted only when the host names a surface: a surface read from the page is the page itself, showing through. */
:host { display: block; container-type: inline-size; background: var(--mosaicary-canvas, var(--mosaicary-surface, transparent)); }
/* The inset from the edges: none when the catalogue stands on the page itself (--_flush, ./theme.ts), so it lines up with the page's own column. */
:host { --_inset: var(--mosaicary-padding, var(--_flush, 1rem)); }
.banner { display: block; margin: var(--_inset) var(--_inset) 0; height: var(--mosaicary-banner-height, clamp(52px, 9cqw, 112px)); }
.top { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding: 0.9rem var(--_inset) 0; }
.top mosaicary-search { flex: 1 1 12rem; min-width: 0; max-width: 22rem; margin-left: auto; }
.open-filters { display: none; }
.body { display: grid; grid-template-columns: minmax(0, 1fr) var(--mosaicary-sidebar-width, 15.5em); gap: var(--mosaicary-gap, 1em); align-items: start; padding: max(var(--_inset), 0.9rem) var(--_inset) var(--_inset); }
.side { position: sticky; top: 1rem; max-height: calc(100vh - 2rem); overflow-y: auto; overscroll-behavior: contain; }
@container (max-width: 44rem) {
  .body { grid-template-columns: minmax(0, 1fr); }
  .side { position: static; max-height: none; order: -1; display: none; }
  .side.open { display: block; }
  .open-filters { display: grid; }
  .top mosaicary-search { max-width: none; }
}
`;


const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/** A name for a catalogue that did not say one, so that two on one page stay apart. */
let made = 0;

/** The whole catalogue: tabs and search above, the cards, the filter panel beside them, the link under them. */
export class MosaicaryCatalog extends Base {
  static observedAttributes = ['kinds', 'lang', 'size', 'origin', 'catalogue', 'selected', 'accent', 'surface', 'from'];
  #words: Partial<CatalogWords> | null = null;
  get words(): Partial<CatalogWords> | null { return this.#words; }
  set words(value: Partial<CatalogWords> | null) { this.#words = value; if (this.#root) this.#draw(); }
  #root: ShadowRoot | null = null;
  #name = `mosaicary-${++made}`;

  /** The id of the card shown as chosen: what a launcher has on, say. Set by the cards when one is picked. */
  get selected(): string | null { return this.getAttribute('selected'); }
  set selected(id: string | null) {
    if (id) this.setAttribute('selected', id);
    else this.removeAttribute('selected');
  }

  connectedCallback(): void {
    if (!this.#root) this.#root = this.attachShadow({ mode: 'open' });
    followLang(this);
    this.#draw();
    fitToPage(this, this.#root);
  }

  disconnectedCallback(): void {
    unfollowLang(this);
    stopFitting(this);
  }

  /** The page's language changed: the blocks inside follow it themselves; only the catalogue's own button is said again. */
  langChanged(): void {
    const opener = this.#root?.querySelector('.open-filters');
    if (opener) opener.textContent = this.#words?.filters ?? wordsFor(langOf(this)).filters;
  }

  attributeChangedCallback(name: string, _was: string | null, now: string | null): void {
    if (!this.#root) return;
    // Colours are read again, not drawn again.
    if (name === 'accent' || name === 'surface') return refit(this);
    // A chosen card is passed on, not drawn again: the catalogue keeps its place.
    if (name === 'selected') {
      const cards = this.#root.querySelector('mosaicary-cards');
      if (cards) (cards as MosaicaryCards).selected = now;
      return;
    }
    this.#draw();
  }

  #draw(): void {
    const root = this.#root!;
    const name = this.getAttribute('catalogue') || this.#name;
    const pass = (block: HTMLElement) => {
      block.setAttribute('exportparts', 'about any-all body chip card card-selected card-figure card-foot card-get card-marks card-name card-said card-top cards chip-word choose chosen credit drop file-input filter-arms filter-format filter-animations filter-category filter-order filter-tags filters filters-top foot format formats found group group-body group-title group-value hint hunt icon icon-button mark likes main model model-none model-picture more note open-filters pick-list picture pixels retry say say-text scope scopes search-input select side stage tag-mode tag-option tag-options tag-field tag-summary tag-checkbox tag-name tag-count tag-empty tag-picker tag-search tool tools top wait'.split(/\s+/).join(','));
      if ('words' in block) (block as HTMLElement & { words: Partial<CatalogWords> | null }).words = this.#words;
      block.setAttribute('catalogue', name);
      for (const attribute of ['kinds', 'lang', 'size', 'origin', 'selected']) {
        const value = this.getAttribute(attribute);
        if (value !== null) block.setAttribute(attribute, value);
      }
      return block;
    };
    const style = el('style', '');
    style.textContent = TOKENS + SCOPES + HUNT + LAYOUT;
    const top = el('div', 'top');
    const side = el('div', 'side');
    const opener = el('button', 'scope open-filters', this.#words?.filters ?? wordsFor(langOf(this)).filters);
    opener.type = 'button';
    opener.addEventListener('click', () => side.classList.toggle('open'));
    top.append(pass(el('mosaicary-tabs', '')), pass(el('mosaicary-search', '')), opener);
    side.append(pass(el('mosaicary-filters', '')));
    const main = el('div', 'main');
    main.append(pass(el('mosaicary-cards', '')));
    const body = el('div', 'body');
    body.append(main, side);
    // The banner leads the catalogue: under the cards it would be scrolled past and never reached.
    const banner = el('mosaicary-banner', 'banner');
    for (const attribute of ['lang', 'origin', 'from']) {
      const value = this.getAttribute(attribute);
      if (value !== null) banner.setAttribute(attribute, value);
    }
    if (this.#words) banner.words = this.#words;
    const fitted = fittedStyle(this);
    root.replaceChildren(...(fitted ? [fitted] : []), style, banner, top, body);
  }
}

/** Registers every block under its name, once; `mosaicary/catalog/define` does this on import. */
export function defineBlocks(): void {
  const blocks: [string, CustomElementConstructor][] = [
    ['mosaicary-catalog', MosaicaryCatalog],
    ['mosaicary-tabs', MosaicaryTabs],
    ['mosaicary-search', MosaicarySearch],
    ['mosaicary-filters', MosaicaryFilters],
    ['mosaicary-cards', MosaicaryCards],
    ['mosaicary-found', MosaicaryFound],
    ['mosaicary-credit', MosaicaryCredit],
    ['mosaicary-banner', MosaicaryBanner],
    ['mosaicary-card', MosaicaryCard],
    ['mosaicary-skin-preview', MosaicarySkinPreview],
    ['mosaicary-build-converter', MosaicaryBuildConverter],
  ];
  for (const [name, block] of blocks) if (!customElements.get(name)) customElements.define(name, block);
}

declare global {
  interface HTMLElementTagNameMap {
    'mosaicary-catalog': MosaicaryCatalog;
    'mosaicary-tabs': MosaicaryTabs;
    'mosaicary-search': MosaicarySearch;
    'mosaicary-filters': MosaicaryFilters;
    'mosaicary-cards': MosaicaryCards;
    'mosaicary-found': MosaicaryFound;
    'mosaicary-credit': MosaicaryCredit;
    'mosaicary-card': MosaicaryCard;
    'mosaicary-skin-preview': MosaicarySkinPreview;
    'mosaicary-build-converter': MosaicaryBuildConverter;
  }
}

export { MosaicaryCard, MosaicaryCards, MosaicaryCredit, MosaicaryFilters, MosaicaryFound, MosaicarySearch, MosaicarySkinPreview, MosaicaryTabs } from './blocks.js';
export { MosaicaryBuildConverter } from './converter.js';
export { MosaicaryBanner } from './banner.js';
export { readPageColours } from './theme.js';
export { Catalogue, catalogueNamed, CATEGORIES, FORMATS, KINDS, NO_FILTERS, SORTS, narrowed, type CatalogItem, type CatalogKind, type CatalogueOptions, type Filters } from './store.js';
export type { Picked as PickDetail } from './card.js';
export type { CatalogueFailure, CatalogueEventMap } from './store.js';
export type { ConvertDetail, ReadDetail } from '../events.js';
export { WORDS, wordsFor, type CatalogWords } from './words.js';
