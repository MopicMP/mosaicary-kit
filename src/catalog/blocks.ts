/**
 * The catalogue's blocks, each its own element, to be put wherever a host likes:
 *
 * ```html
 * <mosaicary-tabs></mosaicary-tabs>          the tabs: skins, models, builds
 * <mosaicary-search></mosaicary-search>      the search box
 * <mosaicary-filters></mosaicary-filters>    the filter panel, or some of its groups (`groups`)
 * <mosaicary-cards></mosaicary-cards>        the cards, paging by themselves as they are scrolled
 * <mosaicary-found></mosaicary-found>        how many were found
 * <mosaicary-credit></mosaicary-credit>      the link to mosaicary.com
 * ```
 *
 * Blocks with the same `catalogue` name (`main` when left out) are one catalogue (./store.ts).
 * Each also takes `lang`, and the first block of a catalogue to say them settles `origin`, `kinds`
 * and `size`. A card picked is announced by the cards block as `mosaicary-pick` (`{ kind, item,
 * sheet }`), which leaves the block and bubbles through the page.
 *
 * Two blocks stand on their own, without a catalogue: `<mosaicary-card>`, one card for an item the
 * host has (`card.item = skin`), and `<mosaicary-skin-preview>`, a skin's figure as on a card.
 */

import { SITE, fileOf, type Skin } from '../index.js';
import { type Arms, type SkinSheet } from '../skin/index.js';
import { cardOf, el, markOf, skinFigure, type Picked } from './card.js';
import { icon } from './icons.js';
import { CARDS, CREDIT, FIGURE, HUNT, PANEL, SCOPES, TAG_PICKER, TOKENS } from './style.js';
import { CATEGORIES, FORMATS, KINDS, SORTS, TAGS_MOST, catalogueNamed, narrowed, type CatalogItem, type CatalogKind, type Catalogue, type CatalogueFailure } from './store.js';
import { wordsFor, type CatalogWords } from './words.js';
import { followLang, langOf, unfollowLang } from './lang.js';
import { fitToPage, refit, stopFitting } from './theme.js';

/** The element's base where there is a DOM; a stand-in where there is none, so that importing this on a server does not throw. */
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/** Something drawn in its own shadow, in the site's look, with words in the reader's language. */
abstract class Drawn extends Base {
  /** Words in place of the shipped ones, for a language the blocks do not have. */
  #customWords: Partial<CatalogWords> | null = null;
  get words(): Partial<CatalogWords> | null { return this.#customWords; }
  set words(value: Partial<CatalogWords> | null) {
    this.#customWords = value;
    if (this.root && this.isConnected) this.refreshWords();
  }
  protected refreshWords(): void {}
  /** The page's language changed and this block has no `lang` of its own (./lang.ts). */
  langChanged(): void {
    if (this.root && this.isConnected) this.refreshWords();
  }
  connectedCallback(): void {
    followLang(this);
    fitToPage(this, this.shadow());
  }
  disconnectedCallback(): void {
    unfollowLang(this);
    stopFitting(this);
  }
  protected root: ShadowRoot | null = null;
  protected abstract css: string;

  protected say(): CatalogWords {
    return { ...wordsFor(langOf(this)), ...(this.words ?? {}) } as CatalogWords;
  }

  protected reader(): string {
    return langOf(this);
  }

  protected shadow(): ShadowRoot {
    if (!this.root) {
      this.root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = TOKENS + this.css;
      this.root.append(style, document.createElement('div'));
    }
    return this.root;
  }

  /** The block's own content, under its style. */
  protected get body(): HTMLDivElement {
    return this.shadow().lastElementChild as HTMLDivElement;
  }
}

/** A block of a catalogue: joins the catalogue its `catalogue` attribute names, and draws again when it changes. */
abstract class Joined extends Drawn {
  static observedAttributes = ['catalogue', 'lang', 'origin', 'kinds', 'size', 'accent', 'surface'];
  protected shelf: Catalogue | null = null;
  /** Which of the catalogue's events this block draws itself again on. */
  protected abstract listens: string[];
  #off: (() => void)[] = [];

  connectedCallback(): void {
    super.connectedCallback();
    this.shadow();
    this.#join();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#leave();
  }

  attributeChangedCallback(name?: string): void {
    if (!this.isConnected || !this.root) return;
    if (name === 'accent' || name === 'surface') return refit(this);
    this.#leave();
    this.#join();
  }

  #join(): void {
    const shelf = catalogueNamed(this.getAttribute('catalogue') || 'main');
    this.shelf = shelf;
    for (const type of this.listens) {
      const heard = (event: Event) => this.heard(type, event as CustomEvent);
      shelf.addEventListener(type, heard);
      this.#off.push(() => shelf.removeEventListener(type, heard));
    }
    this.draw();
    const kinds = (this.getAttribute('kinds') ?? '').split(',').map((one) => one.trim()).filter((one): one is CatalogKind => KINDS.includes(one as CatalogKind));
    shelf.configure({
      origin: this.getAttribute('origin') || undefined,
      kinds: kinds.length ? [...new Set(kinds)] : undefined,
      size: this.getAttribute('size') === '64' ? '64' : undefined,
    });
  }

  #leave(): void {
    for (const off of this.#off) off();
    this.#off = [];
  }

  protected refreshWords(): void { this.draw(); }

  /** Draws the block whole. */
  protected abstract draw(): void;

  /** One of the catalogue's events; by default, drawn whole again. */
  protected heard(_type: string, _event: CustomEvent): void {
    this.draw();
  }
}

// ------------------------------------------------------------------ tabs, search, count, credit

export class MosaicaryTabs extends Joined {
  protected css = SCOPES;
  protected listens = ['filters'];

  protected draw(): void {
    const shelf = this.shelf!;
    // One kind is nothing to choose between: no lone tab.
    if (shelf.kinds.length < 2) return this.body.replaceChildren();
    const words = this.say();
    const scopes = el('div', 'scopes');
    scopes.setAttribute('role', 'group');
    for (const kind of shelf.kinds) {
      const tab = el('button', kind === shelf.kind ? 'scope on' : 'scope', words.tabs[kind]);
      tab.type = 'button';
      tab.setAttribute('aria-pressed', String(kind === shelf.kind));
      tab.addEventListener('click', () => shelf.setKind(kind));
      scopes.append(tab);
    }
    this.body.replaceChildren(scopes);
  }
}

/** How long typing has to pause before the search goes out. */
const TYPING_MS = 350;

export class MosaicarySearch extends Joined {
  protected css = HUNT + ':host { display: block; }';
  protected listens = ['filters'];
  #input: HTMLInputElement | null = null;
  #typing: ReturnType<typeof setTimeout> | null = null;

  protected draw(): void {
    const shelf = this.shelf!;
    if (this.#input) {
      this.#input.placeholder = this.say().search;
      this.#input.setAttribute('aria-label', this.say().search);
      // Not drawn again while somebody types in it: only brought in line with the catalogue.
      if (this.#input !== this.root?.activeElement && this.#input.value.trim() !== shelf.q) this.#input.value = shelf.q;
      return;
    }
    const words = this.say();
    const hunt = el('label', 'hunt');
    hunt.innerHTML = icon('search', 14);
    const input = el('input', 'search-input');
    input.type = 'search';
    input.placeholder = words.search;
    input.setAttribute('aria-label', words.search);
    input.value = shelf.q;
    input.addEventListener('input', () => {
      if (this.#typing) clearTimeout(this.#typing);
      this.#typing = setTimeout(() => this.shelf?.setQuery(input.value.trim()), TYPING_MS);
    });
    hunt.append(input);
    this.#input = input;
    this.body.replaceChildren(hunt);
  }
}

export class MosaicaryFound extends Joined {
  protected css = ':host { display: inline-block; color: var(--mosaicary-dim, var(--_dim)); font-size: calc(var(--mosaicary-font-size, 16px) * .82); }';
  protected listens = ['state'];

  protected draw(): void {
    const total = this.shelf!.total;
    this.body.textContent = total === null ? '' : this.say().found(total);
  }
}

/** The link to mosaicary.com a catalogue made from the API carries. */
export class MosaicaryCredit extends Drawn {
  static observedAttributes = ['lang'];
  protected css = CREDIT;

  protected refreshWords(): void { this.#draw(); }

  connectedCallback(): void {
    super.connectedCallback();
    this.#draw();
  }

  #draw(): void {
    const link = el('a', 'credit', this.say().catalogue);
    link.href = SITE;
    link.target = '_blank';
    // Not followed: a link every partner's page carries is the kind search engines count as
    // spread by a widget, and the credit is there for the reader, not for a ranking.
    link.rel = 'noopener nofollow';
    this.body.replaceChildren(link);
  }

  attributeChangedCallback(): void {
    if (this.root) this.#draw();
  }
}

// ------------------------------------------------------------------ filters

/** The groups of the panel, in its order; each tab shows those it has. */
const GROUPS = ['arms', 'format', 'animations', 'category', 'order', 'tags'] as const;
type Group = (typeof GROUPS)[number];
const GROUPS_OF: Record<CatalogKind, Group[]> = {
  skins: ['arms', 'category', 'order', 'tags'],
  models: ['animations', 'category', 'order', 'tags'],
  builds: ['format', 'category', 'order', 'tags'],
};
const SORT_ICONS = { new: 'clock', popular: 'heart', download: 'download', downloads: 'download' } as const;

/**
 * The filter panel, as the site's: sections with their title and what is chosen, rows of icon
 * buttons with hints, the category as a list, the order, the tags. `groups` picks some of them
 * (`arms,category`); `bare` leaves out the panel's head and count, for a group put on its own.
 */
export class MosaicaryFilters extends Joined {
  static observedAttributes = [...Joined.observedAttributes, 'groups', 'bare'];
  protected css = PANEL + TAG_PICKER + ':host { display: block; }';
  protected listens = ['filters', 'state', 'items'];
  #shut = new Set<string>();
  #tagsOpen = false;
  #tagQuery = '';
  #knownTags = new Map<CatalogKind, Set<string>>();

  protected heard(type: string): void {
    if (type === 'state') {
      const count = this.root?.querySelector('.found span');
      const total = this.shelf!.total;
      if (count) count.textContent = total === null ? '' : this.say().found(total);
      return;
    }
    if (type === 'items' && this.shelf!.kind === 'skins') return;
    this.draw();
  }

  protected draw(): void {
    const shelf = this.shelf!;
    const words = this.say();
    const f = shelf.filtersOf();
    const asked = (this.getAttribute('groups') ?? '').split(',').map((one) => one.trim()).filter(Boolean);
    const groups = GROUPS_OF[shelf.kind].filter((one) => !asked.length || asked.includes(one));
    const bare = this.hasAttribute('bare');
    const panel = el('div', bare ? '' : 'filters');

    if (!bare) {
      const head = el('div', 'filters-top');
      head.append(el('span', '', words.filters));
      const reset = el('button', 'icon-button');
      reset.type = 'button';
      reset.title = words.reset;
      reset.setAttribute('aria-label', words.reset);
      reset.innerHTML = icon('rotate-ccw', 15);
      reset.disabled = !narrowed(f);
      reset.addEventListener('click', () => { this.#tagQuery = ''; this.#tagsOpen = false; shelf.resetFilters(); });
      head.append(reset);
      panel.append(head);
    }

    for (const group of groups) {
      if (group === 'arms') {
        panel.append(
          this.#section('arms', words.arms, f.arms === 'slim' ? 'Alex' : f.arms === 'classic' ? 'Steve' : words.armsAny, () =>
            icons([
              { on: f.arms === null, hint: words.armsAny, body: icon('globe'), pick: () => shelf.setFilter({ arms: null }) },
              { on: f.arms === 'classic', hint: words.armsClassic, word: 'Steve', pick: () => shelf.setFilter({ arms: 'classic' }) },
              { on: f.arms === 'slim', hint: words.armsSlim, word: 'Alex', pick: () => shelf.setFilter({ arms: 'slim' }) },
            ]),
          ),
        );
      } else if (group === 'format') {
        panel.append(
          this.#section('format', words.format, f.format ? words.formats[f.format] : words.formatAny, () =>
            icons([
              { on: f.format === null, hint: words.formatAny, body: icon('globe'), pick: () => shelf.setFilter({ format: null }) },
              ...FORMATS.map((one) => ({ on: f.format === one, hint: words.formats[one], word: words.formats[one], pick: () => shelf.setFilter({ format: one }) })),
            ]),
          ),
        );
      } else if (group === 'animations') {
        panel.append(
          this.#section('animations', words.animations, f.animated ? words.animated : words.animationsAny, () =>
            icons([
              { on: !f.animated, hint: words.animationsAny, body: icon('globe'), pick: () => shelf.setFilter({ animated: false }) },
              { on: f.animated, hint: words.animated, body: icon('clapperboard'), pick: () => shelf.setFilter({ animated: true }) },
            ]),
          ),
        );
      } else if (group === 'category') {
        panel.append(
          this.#section('category', words.category, f.category ? (words.categories[f.category] ?? f.category) : '', () =>
            pickList(
              words.anyCategory,
              CATEGORIES[shelf.kind].map((one) => ({ value: one, label: words.categories[one] ?? one })),
              f.category ?? '',
              (value) => shelf.setFilter({ category: value || null }),
            ),
          ),
        );
      } else if (group === 'order') {
        panel.append(
          this.#section('order', words.order, words.sorts[f.sort], () =>
            icons(SORTS.map((one) => ({ on: f.sort === one, hint: words.sorts[one], body: icon(SORT_ICONS[one]), pick: () => shelf.setFilter({ sort: one }) }))),
          ),
        );
      } else if (group === 'tags') {
        panel.append(this.#section('tags', words.tags, f.tags.length ? `${f.tags.length}/${TAGS_MOST}` : '', () => this.#tags()));
      }
    }

    if (!bare) {
      const found = el('div', 'found');
      found.innerHTML = icon('sparkles', 14);
      found.append(el('span', '', shelf.total === null ? '' : words.found(shelf.total)));
      panel.append(found);
    }
    const focused = this.root?.activeElement as HTMLInputElement | null;
    const focusedTag = focused?.dataset.tag;
    const searchingTags = focused?.classList.contains('tag-search');
    const caret = searchingTags ? focused?.selectionStart : null;
    this.body.replaceChildren(panel);
    if (focusedTag) [...panel.querySelectorAll<HTMLInputElement>('[data-tag]')].find((el) => el.dataset.tag === focusedTag)?.focus({ preventScroll: true });
    if (searchingTags) {
      const input = panel.querySelector<HTMLInputElement>('.tag-search');
      input?.focus({ preventScroll: true });
      if (caret !== null && caret !== undefined) input?.setSelectionRange(caret, caret);
    }
  }

  /** Searchable multiple selection, with the selected values kept inside the dropdown. */
  #tags(): HTMLElement {
    const shelf = this.shelf!;
    const words = this.say();
    const f = shelf.filtersOf();
    let known = this.#knownTags.get(shelf.kind);
    if (!known) { known = new Set(); this.#knownTags.set(shelf.kind, known); }
    for (const item of shelf.items) for (const tag of item.tags) known.add(tag);
    const counts = shelf.kind === 'skins' ? shelf.tagCounts : null;
    const names = [...new Set([...(counts?.map((one) => one.tag) ?? known), ...f.tags])];
    names.sort((a, b) => Number(f.tags.includes(b)) - Number(f.tags.includes(a)) || a.localeCompare(b, this.reader()));
    const box = el('div', 'tag-field');
    const picker = el('details', 'tag-picker');
    picker.open = this.#tagsOpen;
    picker.addEventListener('toggle', () => { if (picker.isConnected) this.#tagsOpen = picker.open; });
    const summary = el('summary', 'tag-summary', `${words.pickTag}${f.tags.length ? ` · ${f.tags.length}/${TAGS_MOST}` : ''}`);
    summary.insertAdjacentHTML('beforeend', icon('chevron-down', 14));
    const search = el('input', 'tag-search');
    search.type = 'search'; search.placeholder = words.pickTag;
    search.setAttribute('aria-label', words.pickTag); search.value = this.#tagQuery;
    const options = el('div', 'tag-options');
    const rows: { name: string; row: HTMLElement }[] = [];
    for (const name of names) {
      const row = el('label', 'tag-option');
      const checkbox = el('input', 'tag-checkbox'); checkbox.type = 'checkbox'; checkbox.value = name; checkbox.dataset.tag = name;
      checkbox.checked = f.tags.includes(name);
      checkbox.disabled = !checkbox.checked && f.tags.length >= TAGS_MOST;
      checkbox.addEventListener('change', () => {
        this.#tagsOpen = true;
        const selected = this.shelf!.filtersOf().tags;
        const tags = checkbox.checked ? [...new Set([...selected, name])].slice(0, TAGS_MOST) : selected.filter((tag) => tag !== name);
        shelf.setFilter({ tags });
      });
      row.append(checkbox, el('span', 'tag-name', name));
      const count = counts?.find((one) => one.tag === name)?.count;
      if (count !== undefined) row.append(el('small', 'tag-count', count.toLocaleString(this.reader())));
      rows.push({ name, row }); options.append(row);
    }
    const empty = el('div', 'tag-empty', words.none);
    options.append(empty);
    const filter = () => {
      this.#tagQuery = search.value;
      let shown = 0;
      for (const { name, row } of rows) { row.hidden = !name.toLocaleLowerCase(this.reader()).includes(search.value.trim().toLocaleLowerCase(this.reader())); if (!row.hidden) shown++; }
      empty.hidden = shown > 0;
    };
    search.addEventListener('input', filter); filter();
    picker.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); picker.open = false; this.#tagsOpen = false; summary.focus(); }
    });
    picker.append(summary, search, options);
    const mode = el('select', 'tag-mode'); mode.setAttribute('aria-label', words.tags);
    for (const [all, text] of [[false, words.tagsAny], [true, words.tagsAll]] as const) {
      const option = el('option', '', text); option.value = all ? 'all' : 'any'; option.selected = f.tagsAll === all; mode.append(option);
    }
    mode.addEventListener('change', () => shelf.setFilter({ tagsAll: mode.value === 'all' }));
    box.append(picker, mode);
    return box;
  }

  /** One section: its title with what is chosen beside it, folding when pressed. */
  #section(key: string, title: string, value: string, body: () => HTMLElement, aside?: HTMLElement): HTMLElement {
    const group = el('section', this.#shut.has(key) ? 'group shut' : 'group');
    group.setAttribute('part', `group filter-${key}`);
    const head = el('h3', '');
    const fold = el('button', 'group-title');
    fold.type = 'button';
    fold.setAttribute('aria-expanded', String(!this.#shut.has(key)));
    fold.innerHTML = icon('chevron-down', 14).replace('<svg ', '<svg class="caret" ');
    fold.append(title);
    if (value) fold.append(el('span', 'group-value', value));
    fold.addEventListener('click', () => {
      if (this.#shut.has(key)) this.#shut.delete(key);
      else this.#shut.add(key);
      group.classList.toggle('shut', this.#shut.has(key));
      fold.setAttribute('aria-expanded', String(!this.#shut.has(key)));
    });
    head.append(fold);
    if (aside) head.append(aside);
    const inner = el('div', 'group-body');
    inner.append(body());
    group.append(head, inner);
    return group;
  }
}

/** A row of buttons, one chosen: an icon or a short word each, its meaning in a hint. */
function icons(options: { on: boolean; hint: string; body?: string; word?: string; pick: () => void }[]): HTMLElement {
  // A row of words wraps where the panel is narrow, rather than cutting them: Litematica, WorldEdit.
  const row = el('div', options.filter((one) => one.word).length > 2 ? 'row wrap' : 'row');
  for (const option of options) {
    const button = el('button', option.on ? 'chip on' : 'chip');
    button.type = 'button';
    button.dataset.hint = option.hint;
    button.setAttribute('aria-label', option.hint);
    button.setAttribute('aria-pressed', String(option.on));
    if (option.body) button.innerHTML = option.body;
    else button.append(el('span', 'chip-word', option.word ?? ''));
    button.addEventListener('click', option.pick);
    row.append(button);
  }
  return row;
}

function pickList(placeholder: string, choices: { value: string; label: string }[], chosen: string, onPick: (value: string) => void): HTMLElement {
  const box = el('label', 'pick-list');
  const select = el('select', 'select');
  select.setAttribute('aria-label', placeholder);
  const first = el('option', '', placeholder);
  first.value = '';
  select.append(first);
  for (const one of choices) {
    const option = el('option', '', one.label);
    option.value = one.value;
    option.selected = one.value === chosen;
    select.append(option);
  }
  select.addEventListener('change', () => onPick(select.value));
  box.append(select);
  box.insertAdjacentHTML('beforeend', icon('chevron-down', 14));
  return box;
}

// ------------------------------------------------------------------ cards

/**
 * The cards: the site's cards in a grid, the next page asked for by itself as the end comes into
 * view, and said in words while it loads, when it fails (with a button to try again, and asked
 * again later by itself), and when nothing is found.
 *
 * `selected` (an item's id) marks one card as chosen; picking a card chooses it, unless the host
 * calls `preventDefault()` on the `mosaicary-pick` event. A failed page is announced as
 * `mosaicary-error` with the API's status and code (`CatalogueFailure`).
 */
export class MosaicaryCards extends Joined {
  static observedAttributes = [...Joined.observedAttributes, 'selected'];
  protected css = CARDS + FIGURE + ':host { display: block; container-type: inline-size; } .say.failed { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.6rem; } .retry { height: var(--mosaicary-control-height, 30px); padding: 0 0.75rem; color: var(--mosaicary-text, var(--_text)); background: var(--mosaicary-tile-hot, var(--_tile-hot)); border-color: var(--mosaicary-edge, var(--_edge)); } .retry:hover { border-color: var(--mosaicary-accent, var(--_accent)); }';
  protected listens = ['reset', 'items', 'state'];
  #end: IntersectionObserver | null = null;
  /** The failure last announced, so that one failure is announced once. */
  #announced: CatalogueFailure | null = null;

  /** The id of the card shown as chosen. */
  get selected(): string | null { return this.getAttribute('selected'); }
  set selected(id: string | null) {
    if (id) this.setAttribute('selected', id);
    else this.removeAttribute('selected');
  }

  attributeChangedCallback(name?: string): void {
    if (name === 'selected') return this.#mark();
    super.attributeChangedCallback(name);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#end?.disconnect();
  }

  protected heard(type: string, event: CustomEvent): void {
    if (type === 'reset') return this.draw();
    if (type === 'items') return this.#append(event.detail.items);
    this.#say();
    this.#watch();
  }

  protected draw(): void {
    const cards = el('ul', 'cards');
    const state = el('div', 'say');
    state.setAttribute('role', 'status');
    this.body.replaceChildren(cards, state, el('div', 'more'));
    this.#append(this.shelf!.items);
    this.#say();
    this.#watch();
  }

  #append(items: CatalogItem[]): void {
    const cards = this.root?.querySelector('.cards');
    if (!cards) return;
    const words = this.say();
    const kind = this.shelf!.kind;
    for (const item of items) cards.append(cardOf(item, kind, words, this.reader(), (picked) => this.#pick(picked)));
    this.#mark();
  }

  #pick(picked: Picked): void {
    const event = new CustomEvent<Picked>('mosaicary-pick', { detail: picked, bubbles: true, composed: true, cancelable: true });
    if (this.dispatchEvent(event)) this.selected = picked.item.id;
  }

  /** The chosen card marked, every other one not. */
  #mark(): void {
    const chosen = this.selected;
    for (const card of this.root?.querySelectorAll<HTMLElement>('.card') ?? []) {
      const on = card.dataset.id === chosen;
      card.classList.toggle('selected', on);
      card.setAttribute('part', on ? 'card card-selected' : 'card');
      card.setAttribute('aria-pressed', String(on));
    }
  }

  #say(): void {
    const state = this.root?.querySelector('.say');
    if (!state) return;
    const shelf = this.shelf!;
    const words = this.say();
    state.classList.toggle('failed', !!shelf.failed);
    if (shelf.failure && shelf.failure !== this.#announced) {
      this.#announced = shelf.failure;
      this.dispatchEvent(new CustomEvent<CatalogueFailure>('mosaicary-error', { detail: shelf.failure, bubbles: true, composed: true }));
    }
    if (shelf.failed) {
      // The visitor reads why in their language; the browser's or the API's own words stay in the hint for the developer.
      const text = el('span', 'say-text', words.failed(shelf.failed));
      text.title = shelf.failed;
      const retry = el('button', 'retry', words.retry);
      retry.type = 'button';
      retry.addEventListener('click', () => void shelf.retry());
      state.replaceChildren(text, retry);
      return;
    }
    state.textContent = shelf.loading
        ? words.loading
        : shelf.items.length === 0 && shelf.page >= 1
          ? shelf.q || narrowed(shelf.filtersOf())
            ? words.none
            : words.empty
          : '';
  }

  /** Watches the end of the list anew: observing again reports at once whether it is in view, so a tall window fills itself. */
  #watch(): void {
    const end = this.root?.querySelector('.more');
    if (!end) return;
    this.#end ??= new IntersectionObserver((seen) => {
      if (seen.some((one) => one.isIntersecting)) void this.shelf?.more();
    }, { rootMargin: '400px 0px' });
    this.#end.disconnect();
    if (this.shelf!.page < this.shelf!.pages) this.#end.observe(end);
  }
}

// ------------------------------------------------------------------ on their own

/** One card for an item the host has: `card.item = skin`. Announces `mosaicary-pick` when pressed. */
export class MosaicaryCard extends Drawn {
  static observedAttributes = ['lang'];
  protected css = CARDS + FIGURE + ':host { display: block; } .card { height: 100%; }';
  #item: CatalogItem | null = null;

  get item(): CatalogItem | null {
    return this.#item;
  }

  set item(item: CatalogItem | null) {
    this.#item = item;
    this.#draw();
  }

  protected refreshWords(): void { this.#draw(); }

  connectedCallback(): void {
    super.connectedCallback();
    this.shadow();
    this.#draw();
  }

  attributeChangedCallback(): void {
    if (this.root) this.#draw();
  }

  #draw(): void {
    if (!this.root) return;
    const item = this.#item;
    if (!item) return this.body.replaceChildren();
    const kind: CatalogKind = 'png' in item ? 'skins' : 'blocks' in item ? 'builds' : 'models';
    const card = cardOf(item, kind, this.say(), this.reader(), (picked) =>
      this.dispatchEvent(new CustomEvent<Picked>('mosaicary-pick', { detail: picked, bubbles: true, composed: true, cancelable: true })),
    );
    card.style.listStyle = 'none';
    this.body.replaceChildren(card);
  }
}

/**
 * A skin's figure as on the site's cards, from any skin file: `src` (and `arms`, when known), or
 * `preview.skin = skin` for one from the API. Worn, mid-stride, on the site's backdrop, with the
 * caution when the game shows it otherwise. Fills its width and stays square; `sheet` holds what
 * the file says once read, and `mosaicary-read` carries it.
 */
export class MosaicarySkinPreview extends Drawn {
  static observedAttributes = ['src', 'arms', 'lang'];
  protected css = FIGURE + ':host { display: block; } .card-figure { border-radius: var(--mosaicary-radius, 6px); }';
  sheet: SkinSheet | null = null;

  set skin(skin: Skin) {
    this.setAttribute('arms', skin.arms);
    this.setAttribute('src', fileOf(skin, { view: true }));
  }

  protected refreshWords(): void { this.#draw(); }

  connectedCallback(): void {
    super.connectedCallback();
    this.shadow();
    this.#draw();
  }

  attributeChangedCallback(): void {
    if (this.root) this.#draw();
  }

  #draw(): void {
    const src = this.getAttribute('src');
    this.sheet = null;
    if (!src) return this.body.replaceChildren();
    const figure = el('div', 'card-figure');
    const marks = el('div', 'card-marks');
    figure.append(marks);
    const arms = this.getAttribute('arms');
    skinFigure(figure, marks, src, arms === 'slim' || arms === 'classic' ? (arms as Arms) : undefined, this.say(), {
      onRead: (sheet) => {
        this.sheet = sheet;
        this.dispatchEvent(new CustomEvent('mosaicary-read', { detail: { sheet }, bubbles: true, composed: true }));
      },
    });
    this.body.replaceChildren(figure);
  }
}

export { markOf };
