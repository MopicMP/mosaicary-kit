/**
 * A card as mosaicary.com draws one, and a skin's figure on the site's backdrop: what the cards
 * block, the single card and the skin preview are made of.
 */

import { fileOf, type BbModel, type Build, type Skin } from '../index.js';
import { paintSkin, type Arms, type SkinSheet } from '../skin/index.js';
import { icon, type IconName } from './icons.js';
import { sheetOf } from './sheets.js';
import type { CatalogItem, CatalogKind } from './store.js';
import type { CatalogWords } from './words.js';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) { node.className = className; node.setAttribute('part', className.split(/\s+/).filter((name) => !['on', 'shut', 'failed', 'over', 'open'].includes(name)).join(' ')); }
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A mark in a figure's corner: a small icon, its meaning in a hint, readable from the keyboard. */
export function markOf(tone: string, name: IconName, says: string): HTMLSpanElement {
  const sign = el('span', tone ? `mark ${tone}` : 'mark');
  sign.innerHTML = icon(name, 13);
  sign.tabIndex = 0;
  sign.dataset.hint = says;
  sign.setAttribute('role', 'img');
  sign.setAttribute('aria-label', says);
  // Reading a mark does not open the card.
  sign.addEventListener('click', (event) => event.stopPropagation());
  return sign;
}

/** A figure with no picture, as the site draws one: a box. */
export function none(): HTMLSpanElement {
  const box = el('span', 'model-none');
  box.innerHTML = icon('box', 34);
  return box;
}

type WithNear = HTMLElement & { near?: (seen: boolean) => void };

/**
 * How far beyond the view a figure keeps its picture and first asks for its file. Farther, its
 * canvas is let go and painted again on the way back: a canvas is a quarter to a whole megabyte at
 * a screen's density, and a list scrolled through by the thousand kept every one.
 */
let nearby: IntersectionObserver | null = null;
function watchNear(target: WithNear, near: (seen: boolean) => void): void {
  nearby ??= new IntersectionObserver(
    (seen) => {
      for (const one of seen) (one.target as WithNear).near?.(one.isIntersecting);
    },
    { rootMargin: '1200px 0px' },
  );
  target.near = near;
  nearby.observe(target);
}

/**
 * A skin drawn worn into `figure` from its file at `src` (asked with `?for=view`: shown, not
 * downloaded), once it comes near the view, with a caution in `marks` when the game shows it
 * otherwise: see-through places, or the layout from before 1.8. `fallback` stands in should the
 * file not come.
 */
export function skinFigure(
  figure: HTMLElement,
  marks: HTMLElement,
  src: string,
  arms: Arms | undefined,
  words: CatalogWords,
  { fallback, onRead }: { fallback?: string; onRead?: (sheet: SkinSheet) => void } = {},
): void {
  const canvas = el('canvas', 'model-picture');
  canvas.setAttribute('aria-hidden', 'true');
  figure.append(canvas);
  let sheet: SkinSheet | null = null;
  let asked = false;
  const paint = () => {
    if (sheet && canvas.isConnected && figure.clientWidth) paintSkin(canvas, sheet.drawing, { slim: sheet.arms === 'slim', size: figure.clientWidth });
  };
  watchNear(figure, (seen) => {
    if (!seen) {
      canvas.width = 0;
      return;
    }
    if (sheet) return paint();
    if (asked) return;
    asked = true;
    sheetOf(src, arms).then(
      (read) => {
        sheet = read;
        if (read.seeThrough || read.legacy) {
          marks.append(markOf('caution', 'triangle-alert', [read.seeThrough && words.seeThrough, read.legacy && words.legacy].filter(Boolean).join(' ')));
        }
        onRead?.(read);
        paint();
      },
      () => {
        asked = false;
        if (!fallback) return canvas.replaceWith(none());
        const img = el('img', 'model-picture');
        img.src = fallback;
        img.alt = '';
        img.addEventListener('error', () => img.replaceWith(none()), { once: true });
        canvas.replaceWith(img);
      },
    );
  });
}

/**
 * What a card hands back when it is picked: the item, and for a skin what its file says once read.
 * `kind` tells the three apart, so `if (detail.kind === 'skins')` makes `detail.item` a `Skin`.
 */
export type Picked =
  | { kind: 'skins'; item: Skin; sheet: SkinSheet | null }
  | { kind: 'models'; item: BbModel; sheet: null }
  | { kind: 'builds'; item: Build; sheet: null };

/** A card, as the site's shelf draws it. */
export function cardOf(item: CatalogItem, kind: CatalogKind, words: CatalogWords, lang: string, onPick: (picked: Picked) => void): HTMLLIElement {
  const card = el('li', 'card');
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.dataset.id = item.id;
  let sheet: SkinSheet | null = null;
  const pick = () => onPick((kind === 'skins' ? { kind, item: item as Skin, sheet } : { kind, item, sheet: null }) as Picked);
  card.addEventListener('click', pick);
  card.addEventListener('keydown', (event) => {
    if (event.target !== card || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    pick();
  });

  // The head: a skin under whoever drew it (or the player it was found on) with its name beneath,
  // a model or a build under its own name with its author beneath. The name links to the item's
  // page on the site: the credit the API asks for.
  const skin = 'png' in item ? (item as Skin) : null;
  const credited = item.author?.name ?? item.publisher.name;
  const heading = skin ? (skin.found ? (skin.wearer ?? skin.name) : credited) : item.name;
  const said = skin ? (heading !== item.name ? item.name : '') : words.by(credited);
  const top = el('header', 'card-top');
  const name = el('a', 'card-name', heading);
  name.href = item.page;
  name.target = '_blank';
  name.rel = 'noopener';
  name.title = heading;
  name.addEventListener('click', (event) => event.stopPropagation());
  top.append(name);
  if (said) top.append(el('span', 'card-said', said));

  const figure = el('div', 'card-figure');
  const marks = el('div', 'card-marks');
  figure.append(marks);
  if (skin) {
    if (skin.hd) marks.append(markOf('', 'maximize-2', words.hd));
    skinFigure(figure, marks, fileOf(skin, { view: true }), skin.arms, words, { fallback: skin.render, onRead: (read) => (sheet = read) });
  } else {
    if ('animations' in item && item.animations > 0) marks.append(markOf('done', 'clapperboard', words.clips(item.animations)));
    if (item.preview) {
      const img = el('img', 'model-picture pixels');
      img.src = item.preview;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => img.replaceWith(none()), { once: true });
      figure.append(img);
    } else figure.append(none());
  }
  const get = el('a', 'card-get');
  get.href = fileOf(item);
  get.target = '_blank';
  get.rel = 'noopener';
  get.title = words.download;
  get.setAttribute('aria-label', words.download);
  get.innerHTML = icon('download', 14);
  get.addEventListener('click', (event) => event.stopPropagation());
  figure.append(get);

  const foot = el('footer', 'card-foot');
  if (skin) {
    const arms = el('span', skin.arms === 'slim' ? 'model slim' : 'model', skin.arms === 'slim' ? 'Alex' : 'Steve');
    arms.dataset.hint = skin.arms === 'slim' ? words.armsSlim : words.armsClassic;
    foot.append(arms);
  } else if ('blocks' in item) {
    const build = item as Build;
    foot.append(el('span', 'model', words.formats[build.format]));
    if (build.blocks > 0) foot.append(el('span', 'model', words.blocks(build.blocks)));
  } else {
    foot.append(el('span', 'model', (item as BbModel).format));
  }
  const likes = el('span', 'likes');
  likes.dataset.hint = words.likes(item.likes);
  likes.append(item.likes.toLocaleString(lang));
  likes.insertAdjacentHTML('beforeend', icon('heart', 12));
  foot.append(likes);

  card.append(top, figure, foot);
  return card;
}
