/**
 * The Mosaicary banner: a wall of skin faces with the site's head, its name, what it is and its
 * address over it, the same picture as the Mosaicary channel's banner, drawn for whatever room it
 * is given. It is one link, to the skin shelf of mosaicary.com in the reader's language.
 *
 * ```html
 * <mosaicary-banner></mosaicary-banner>                          8:1 of the width it is given
 * <mosaicary-banner style="height: 90px"></mosaicary-banner>     a strip
 * <mosaicary-banner style="width: 300px; height: 250px"></mosaicary-banner>
 * ```
 *
 * Nothing is cut to fit: the parts are laid out anew for every size, from the whole picture (head,
 * name, line, address) through a single row, down to the head alone, and the faces behind are
 * sized to the room. Without a height of its own it is `--mosaicary-banner-ratio` (8 / 1) of its
 * width; any height a host gives it wins.
 *
 * Attributes: `lang`, `origin` (another copy of the site), `from` (a short name of the host, added
 * to the link as `?from=`, so that a launcher, which sends no referrer, can still be told apart).
 * Colours follow `--mosaicary-color-scheme` like the other blocks; each can be set on its own
 * (`--mosaicary-banner-ground`, `-name`, `-line`, `-address`).
 *
 * The faces and the head are files of the site (`/brand/`), not of this package: the faces are
 * skins found on players, and the head is the site's mark.
 */

import { SITE } from '../index.js';
import { wordsFor, WORDS, type CatalogWords } from './words.js';
import { followLang, langOf, unfollowLang } from './lang.js';
import { fitToPage, stopFitting } from './theme.js';

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/** The faces' file: 8x8 faces, `ATLAS_COLUMNS` to a row, `ATLAS_FACES` in all, most downloaded first. */
const ATLAS_COLUMNS = 30;
const ATLAS_FACES = 600;
const FAMILY = 'Mosaicary Plex';

const STYLE = `
:host {
  --_ground: light-dark(#e6ecf2, #0d1218);
  --_veil: light-dark(rgb(230 236 242 / 0.28), rgb(13 18 24 / 0.38));
  --_glow: light-dark(rgb(230 236 242 / 0.96), rgb(13 18 24 / 0.96));
  --_glow-mid: light-dark(rgb(230 236 242 / 0.9), rgb(13 18 24 / 0.92));
  --_name: light-dark(#0f141a, #ffffff);
  --_line: light-dark(#4b5767, #a9b4c2);
  --_address: light-dark(#176da4, #5ab8f5);
  --_shadow: light-dark(rgb(30 40 55 / 0.28), rgb(0 0 0 / 0.6));
  display: block; position: relative; overflow: hidden; isolation: isolate;
  /* As wide as the room even when only a height is given: with an automatic width, the ratio would set it. */
  width: -webkit-fill-available; width: -moz-available; width: stretch;
  aspect-ratio: var(--mosaicary-banner-ratio, 8 / 1);
  border-radius: var(--mosaicary-radius, 6px);
  color-scheme: var(--mosaicary-color-scheme, var(--_scheme, dark));
  background: var(--mosaicary-banner-ground, var(--_ground));
}
@supports not (color: light-dark(#000, #fff)) {
  :host {
    --_ground: #0d1218; --_veil: rgb(13 18 24 / 0.38); --_glow: rgb(13 18 24 / 0.96); --_glow-mid: rgb(13 18 24 / 0.92);
    --_name: #ffffff; --_line: #a9b4c2; --_address: #5ab8f5; --_shadow: rgb(0 0 0 / 0.6);
  }
}
a { position: absolute; inset: 0; display: block; color: inherit; text-decoration: none; border-radius: inherit; }
a:focus-visible { outline: 2px solid var(--mosaicary-banner-address, var(--_address)); outline-offset: -2px; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.veil { position: absolute; inset: 0; background: var(--mosaicary-banner-veil, var(--_veil)); transition: background-color 0.15s ease; }
a:hover .veil { background: transparent; }
.glow {
  position: absolute; inset: 0;
  background: radial-gradient(ellipse var(--rx, 50%) var(--ry, 50%) at 50% 50%,
    var(--mosaicary-banner-glow, var(--_glow)) 0%, var(--mosaicary-banner-glow-mid, var(--_glow-mid)) 62%, transparent 100%);
}
.content {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  display: flex; align-items: center; gap: var(--gap); white-space: nowrap;
  font-family: '${FAMILY}', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
}
.content.column { flex-direction: column; text-align: center; }
.content.column .words, .content.column .small { align-items: center; }
.icon { display: block; flex: none; width: var(--icon); height: var(--icon); image-rendering: auto;
  filter: drop-shadow(0 calc(var(--icon) * 0.06) calc(var(--icon) * 0.13) var(--_shadow)); }
.words { display: flex; flex-direction: column; gap: var(--gap-words); }
.content.row .words { flex-direction: row; align-items: center; gap: var(--gap-row); }
.small { display: flex; flex-direction: column; gap: var(--gap-words); }
.name { font-size: var(--name); font-weight: 600; line-height: 1; letter-spacing: -0.013em; color: var(--mosaicary-banner-name, var(--_name)); }
.line, .address { font-size: var(--small); font-weight: 500; line-height: 1.2; }
.line { color: var(--mosaicary-banner-line, var(--_line)); }
.line.wrap { white-space: normal; max-width: var(--wrap); text-wrap: balance; }
.address { color: var(--mosaicary-banner-address, var(--_address)); }
a:hover .address { text-decoration: underline; text-underline-offset: 0.15em; }
[hidden] { display: none !important; }
`;

/** The fonts are the document's: a face declared inside a shadow root is not used by every browser. */
const declared = new Set<string>();
function declareFont(origin: string): void {
  if (declared.has(origin) || typeof document === 'undefined') return;
  declared.add(origin);
  const subsets: [string, string][] = [
    ['cyrillic-ext', 'U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F'],
    ['cyrillic', 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116'],
    ['latin-ext', 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'],
    ['latin', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'],
  ];
  const style = document.createElement('style');
  style.dataset.mosaicary = 'banner-font';
  style.textContent = subsets.map(([name, range]) =>
    `@font-face { font-family: '${FAMILY}'; font-style: normal; font-weight: 100 700; font-display: swap; ` +
    `src: url('${origin}/brand/fonts/plex-sans-${name}.woff2') format('woff2'); unicode-range: ${range}; }`).join('\n');
  document.head.append(style);
}

/** The faces' file, once per origin, shared by every banner on the page. */
const atlases = new Map<string, Promise<HTMLImageElement>>();
function atlasOf(origin: string): Promise<HTMLImageElement> {
  let found = atlases.get(origin);
  if (!found) {
    found = new Promise((done, failed) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => done(image);
      image.onerror = () => { atlases.delete(origin); failed(new Error('the faces did not come')); };
      image.src = `${origin}/brand/banner-faces.png`;
    });
    atlases.set(origin, found);
  }
  return found;
}

/** A steady number in [0, 1) for each tile, so a banner looks the same every time it is drawn. */
function steady(i: number): number {
  let t = (i + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** What a layout shows: the head always; the name, the line and the address when they fit. */
type Shows = { name: boolean; line: boolean; address: boolean };

/** How wide each text is at a size of 1. */
interface Widths { name: number; line: number; address: number }

/** A layout fitted into a room: the name's size `n`, the size of the small words, how wide the line may wrap. */
interface Placed { n: number; small: number; wrap: number | null; w: number; h: number }

/** One way to lay the parts out; sizes of the head and gaps are in units of the name's size. */
interface Layout {
  kind: 'stack' | 'row' | 'column';
  shows: Shows;
  /** Prefer the channel's own arrangement when another is only a little larger. */
  liking: number;
  parts: { icon: number; gap: number; gapWords: number; gapRow: number };
  fit(room: { w: number; h: number }, t: Widths): Placed | null;
}

/** A layout whose parts keep one proportion: `w` and `h` of the whole, and the small words' size, in units of the name. */
function fixed(small: number, w: (t: Widths) => number, h: number): Layout['fit'] {
  return (room, t) => {
    const n = Math.min(room.w / w(t), room.h / h);
    return { n, small: small * n, wrap: null, w: w(t) * n, h: h * n };
  };
}

/**
 * Everything in one column, for a tall or narrow room: the head over the name over the line, which
 * may wrap onto up to three rows, over the address. The name as large as the width allows, then
 * smaller until the whole fits the height.
 */
function column(line: boolean): Layout['fit'] {
  return (room, t) => {
    for (let n = room.w / Math.max(2, t.name); n >= LEAST.name; n *= 0.95) {
      const small = Math.min(Math.max(0.3 * n, LEAST.small), 0.45 * n);
      if (t.address * small > room.w) continue;
      const lines = line ? Math.ceil((t.line * small * 1.08) / room.w) : 0;
      if (lines > 3) continue;
      const h = n * (2 + 0.25 + 1) + (lines ? 0.12 * n + lines * 1.2 * small : 0) + 0.1 * n + 1.2 * small;
      if (h > room.h) continue;
      const w = Math.max(2 * n, t.name * n, Math.min(room.w, t.line * small * (line ? 1 : 0)), t.address * small);
      return { n, small, wrap: lines > 1 ? room.w : null, w, h };
    }
    return null;
  };
}

const LAYOUTS: Layout[] = [
  // The channel's banner: the head, and beside it the name over the line over the address.
  {
    kind: 'stack', shows: { name: true, line: true, address: true }, liking: 1.2,
    parts: { icon: 2, gap: 0.43, gapWords: 0.12, gapRow: 0 },
    fit: fixed(1 / 3, (t) => 2 + 0.43 + Math.max(t.name, t.line / 3, t.address / 3), 2.04),
  },
  // A low strip: the head, the name, then the line over the address.
  {
    kind: 'row', shows: { name: true, line: true, address: true }, liking: 1,
    parts: { icon: 1.5, gap: 0.35, gapWords: 0.06, gapRow: 0.5 },
    fit: fixed(0.3, (t) => 1.5 + 0.35 + t.name + 0.5 + Math.max(t.line, t.address) * 0.3, 1.5),
  },
  // Tall or narrow: everything in one column.
  { kind: 'column', shows: { name: true, line: true, address: true }, liking: 1, parts: { icon: 2, gap: 0.25, gapWords: 0.12, gapRow: 0 }, fit: column(true) },
  // No room for the line: the name over the address.
  {
    kind: 'stack', shows: { name: true, line: false, address: true }, liking: 1,
    parts: { icon: 1.7, gap: 0.35, gapWords: 0.08, gapRow: 0 },
    fit: fixed(0.36, (t) => 1.7 + 0.35 + Math.max(t.name, t.address * 0.36), 1.7),
  },
  { kind: 'column', shows: { name: true, line: false, address: true }, liking: 1, parts: { icon: 2, gap: 0.25, gapWords: 0.1, gapRow: 0 }, fit: column(false) },
  // The name alone, beside the head or under it.
  {
    kind: 'stack', shows: { name: true, line: false, address: false }, liking: 1,
    parts: { icon: 1.4, gap: 0.3, gapWords: 0, gapRow: 0 },
    fit: fixed(0, (t) => 1.4 + 0.3 + t.name, 1.4),
  },
  {
    kind: 'column', shows: { name: true, line: false, address: false }, liking: 1,
    parts: { icon: 2, gap: 0.2, gapWords: 0, gapRow: 0 },
    fit: fixed(0, (t) => Math.max(2, t.name), 3.2),
  },
];

/** The smallest sizes, in CSS pixels, at which a part is still read rather than guessed. */
const LEAST = { name: 13, small: 11, icon: 14 };

/** The Mosaicary banner, `<mosaicary-banner>`. */
export class MosaicaryBanner extends Base {
  static observedAttributes = ['lang', 'origin', 'from'];
  #words: Partial<CatalogWords> | null = null;
  /** Words in place of the shipped ones; only `banner` (the line under the name) is used. */
  get words(): Partial<CatalogWords> | null { return this.#words; }
  set words(value: Partial<CatalogWords> | null) { this.#words = value; this.#fill(); }

  #root: ShadowRoot | null = null;
  #parts: {
    link: HTMLAnchorElement; canvas: HTMLCanvasElement; glow: HTMLElement; content: HTMLElement; icon: HTMLImageElement;
    words: HTMLElement; small: HTMLElement; name: HTMLElement; line: HTMLElement; address: HTMLElement;
  } | null = null;
  #sized: ResizeObserver | null = null;
  #frame = 0;
  #faces: HTMLImageElement | null = null;

  get #origin(): string {
    return (this.getAttribute('origin') || SITE).replace(/\/+$/, '');
  }

  /** The site's language closest to the reader's: the shelf the link opens. */
  get #lang(): string {
    const code = langOf(this).toLowerCase().split('-')[0] ?? 'en';
    return code in WORDS ? code : 'en';
  }

  connectedCallback(): void {
    if (!this.#root) this.#build();
    followLang(this);
    // Light or dark as the page behind it is.
    fitToPage(this, this.#root!);
    declareFont(this.#origin);
    this.#fill();
    this.#sized ??= new ResizeObserver(() => this.#soon());
    this.#sized.observe(this);
    atlasOf(this.#origin).then((image) => { this.#faces = image; this.#soon(); }, () => {});
    // The measured widths change once the face of the letters arrives.
    document.fonts?.load(`600 16px '${FAMILY}'`, 'Mosaicary').then(() => this.#soon(), () => {});
  }

  disconnectedCallback(): void {
    unfollowLang(this);
    stopFitting(this);
    this.#sized?.disconnect();
    cancelAnimationFrame(this.#frame);
  }

  attributeChangedCallback(name: string): void {
    if (!this.#root) return;
    if (name === 'origin') {
      declareFont(this.#origin);
      this.#faces = null;
      atlasOf(this.#origin).then((image) => { this.#faces = image; this.#soon(); }, () => {});
    }
    this.#fill();
  }

  /** The page's language changed and this banner has no `lang` of its own (./lang.ts). */
  langChanged(): void {
    this.#fill();
  }

  #build(): void {
    const root = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string): HTMLElementTagNameMap[K] => {
      const node = document.createElement(tag);
      node.className = name;
      node.setAttribute('part', name);
      return node;
    };
    const link = make('a', 'banner');
    link.target = '_blank';
    // Not followed, as the credit of the blocks is not (blocks.ts).
    link.rel = 'noopener nofollow';
    const canvas = make('canvas', 'wall');
    canvas.setAttribute('aria-hidden', 'true');
    const veil = make('span', 'veil');
    const glow = make('span', 'glow');
    const content = make('span', 'content');
    const icon = make('img', 'icon');
    icon.alt = '';
    icon.decoding = 'async';
    const words = make('span', 'words');
    const name = make('span', 'name');
    name.textContent = 'Mosaicary';
    const small = make('span', 'small');
    const line = make('span', 'line');
    const address = make('span', 'address');
    small.append(line, address);
    words.append(name, small);
    content.append(icon, words);
    link.append(canvas, veil, glow, content);
    root.append(style, link);
    this.#root = root;
    this.#parts = { link, canvas, glow, content, icon, words, small, name, line, address };
  }

  /** The words and the link, then the layout for them. */
  #fill(): void {
    const parts = this.#parts;
    if (!parts) return;
    const lang = this.#lang;
    const said = { ...wordsFor(lang), ...(this.#words ?? {}) };
    parts.line.textContent = said.banner;
    // A copy of the site running on the developer's own machine is still mosaicary.com to a reader.
    const host = this.#origin.replace(/^https?:\/\//, '');
    parts.address.textContent = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ? SITE.replace(/^https:\/\//, '') : host;
    const from = this.getAttribute('from');
    parts.link.href = `${this.#origin}/${lang}/skins${from ? `?from=${encodeURIComponent(from)}` : ''}`;
    parts.link.setAttribute('aria-label', `Mosaicary: ${said.banner}`);
    parts.icon.src = `${this.#origin}/brand/icon-512.png`;
    this.#soon();
  }

  #soon(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(() => this.#draw());
  }

  /** How wide each text is at a size of 1, in the banner's own letters. */
  #widths(): Widths {
    const parts = this.#parts!;
    const measure = document.createElement('canvas').getContext('2d')!;
    const at = (weight: number, text: string) => {
      measure.font = `${weight} 100px '${FAMILY}', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
      return measure.measureText(text).width / 100;
    };
    // The name's letters are drawn closer together than they measure.
    return { name: at(600, 'Mosaicary') * 0.987, line: at(500, parts.line.textContent ?? ''), address: at(500, parts.address.textContent ?? '') };
  }

  #draw(): void {
    const parts = this.#parts;
    if (!parts || !this.isConnected) return;
    const width = this.clientWidth;
    const height = this.clientHeight;
    if (!width || !height) return;

    // The parts: the richest layout whose smallest words can still be read, then the largest.
    const room = { w: width * 0.88, h: height * 0.78 };
    const widths = this.#widths();
    let best: { layout: Layout; placed: Placed; score: number; rich: number } | null = null;
    for (const layout of LAYOUTS) {
      const placed = layout.fit(room, widths);
      if (!placed) continue;
      const { n, small } = placed;
      if (n < LEAST.name || n * layout.parts.icon < LEAST.icon) continue;
      if ((layout.shows.line || layout.shows.address) && small < LEAST.small) continue;
      const rich = Number(layout.shows.name) + Number(layout.shows.line) + Number(layout.shows.address);
      const score = n * layout.liking;
      if (!best || rich > best.rich || (rich === best.rich && score > best.score)) best = { layout, placed, score, rich };
    }

    const { content, words, small, name, line, address, glow } = parts;
    let contentWidth: number;
    let contentHeight: number;
    if (best) {
      const { layout, placed } = best;
      const { n } = placed;
      const p = layout.parts;
      content.className = `content ${layout.kind}`;
      content.style.setProperty('--icon', `${n * p.icon}px`);
      content.style.setProperty('--gap', `${n * p.gap}px`);
      content.style.setProperty('--name', `${n}px`);
      content.style.setProperty('--small', `${placed.small}px`);
      content.style.setProperty('--gap-words', `${n * p.gapWords}px`);
      content.style.setProperty('--gap-row', `${n * p.gapRow}px`);
      line.classList.toggle('wrap', placed.wrap !== null);
      if (placed.wrap !== null) line.style.setProperty('--wrap', `${placed.wrap}px`);
      words.hidden = false;
      name.hidden = !layout.shows.name;
      line.hidden = !layout.shows.line;
      address.hidden = !layout.shows.address;
      small.hidden = !layout.shows.line && !layout.shows.address;
      contentWidth = placed.w;
      contentHeight = placed.h;
    } else {
      // No room for any words: the head alone.
      const side = Math.min(width, height) * 0.8;
      content.className = 'content';
      content.style.setProperty('--icon', `${side}px`);
      content.style.setProperty('--gap', '0px');
      words.hidden = true;
      contentWidth = side;
      contentHeight = side;
    }
    // The faces calm down behind the words and stay bright towards the ends.
    glow.style.setProperty('--rx', `${Math.max(contentWidth * 0.75, 40)}px`);
    glow.style.setProperty('--ry', `${Math.max(contentHeight * 1.08, 30)}px`);

    this.#wall(width, height);
  }

  /** The wall of faces, sized to the room: about four and a half rows, never smaller than a face can be told. */
  #wall(width: number, height: number): void {
    const canvas = this.#parts!.canvas;
    const scale = Math.min(globalThis.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const faces = this.#faces;
    const pen = canvas.getContext('2d');
    if (!pen || !faces) return;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.imageSmoothingEnabled = false;
    const pitch = Math.max(14, Math.min(80, height / 4.5, width / 8));
    const tile = pitch * 0.875;
    const round = tile * 0.08;
    const columns = Math.ceil(width / pitch) + 1;
    const rows = Math.ceil(height / pitch) + 1;
    const ox = (width - columns * pitch) / 2 + (pitch - tile) / 2;
    const oy = (height - rows * pitch) / 2 + (pitch - tile) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const i = r * columns + c;
        const face = i % ATLAS_FACES;
        const x = ox + c * pitch;
        const y = oy + r * pitch;
        // A little unevenness, so the wall reads as tiles laid by hand rather than a grid.
        pen.globalAlpha = 0.62 + steady(i) * 0.38;
        pen.save();
        pen.beginPath();
        if (pen.roundRect) pen.roundRect(x, y, tile, tile, round);
        else pen.rect(x, y, tile, tile);
        pen.clip();
        pen.drawImage(faces, (face % ATLAS_COLUMNS) * 8, Math.floor(face / ATLAS_COLUMNS) * 8, 8, 8, x, y, tile, tile);
        pen.restore();
      }
    }
    pen.globalAlpha = 1;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'mosaicary-banner': MosaicaryBanner;
  }
}
