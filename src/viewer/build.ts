/**
 * `<mosaicary-build>`: a build in 3D, as mosaicary.com's blueprint window shows it. Every block
 * drawn with the game's own block model and textures (the site's own code, src/stage/blueprint.ts),
 * on the site's studio backdrop, turned by dragging, closer with the wheel.
 *
 * ```html
 * <mosaicary-build src="tree.litematic" blocks="/mosaicary-blocks/"></mosaicary-build>
 * ```
 *
 * `blocks` is where the game's blocks are: the folder the `mosaicary-blocks` installer laid out,
 * served at an address the page can fetch; or `viewer.blockFiles` for a host that reads them its
 * own way. Without them, an Axiom blueprint shows the picture Axiom took of it, and a Litematica
 * or WorldEdit build says what is missing. A build from the API: `viewer.build = build`, whose file
 * is fetched with `?for=view` (shown, not downloaded).
 *
 * Attributes: `src`, `blocks`, `lang`.
 */

import { fileOf, type Build } from '../index.js';
import { looksLikeBlueprint, readBlueprint } from '../builds/axiom.js';
import { el } from '../catalog/card.js';
import { followLang, langOf, unfollowLang } from '../catalog/lang.js';
import { icon } from '../catalog/icons.js';
import { FIGURE, TOKENS } from '../catalog/style.js';
import { fitToPage, stopFitting } from '../catalog/theme.js';
import { wordsFor, type CatalogWords } from '../catalog/words.js';
import { buildFigure } from '../stage/figure.js';
import { Stage } from '../stage/stage.js';
import { ANGLED } from '../stage/view.js';
import { blockFilesAt, buildAsProject, TooBigToDraw, type BlockFiles } from './blocks.js';
import { STAGE_CSS } from './skin.js';

const BUILD_CSS = `
.picture { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; image-rendering: pixelated; }
.wait.over { inset: auto 0 0 0; padding: 0.6rem; background: #000000aa; }
`;

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

export class MosaicaryBuild extends Base {
  static observedAttributes = ['src', 'blocks', 'lang'];
  #customWords: Partial<CatalogWords> | null = null;
  get words(): Partial<CatalogWords> | null { return this.#customWords; }
  set words(value: Partial<CatalogWords> | null) {
    this.#customWords = value;
    this.#refreshWords();
  }
  /** The page's language changed and this viewer has no `lang` of its own (catalog/lang.ts). */
  langChanged(): void {
    this.#refreshWords();
  }
  /** New words under the same build: the tools again, the figure and the camera kept. */
  #refreshWords(): void {
    if (!this.#root || !this.isConnected) return;
    if (this.#stage) {
      const body = this.#root.lastElementChild as HTMLDivElement;
      body.querySelectorAll('.tools, .hint, .note').forEach((node) => node.remove());
      this.#tools(body, this.#words());
    } else void this.#load();
  }
  #root: ShadowRoot | null = null;
  #stage: Stage | null = null;
  #files: BlockFiles | null = null;
  #asked = 0;
  #abort: AbortController | null = null;

  /** A build from the API: its file as shown (`?for=view`). */
  set build(build: Build) {
    this.setAttribute('src', fileOf(build, { view: true }));
  }

  /** Where the game's blocks are read from, for a host that reads them its own way. */
  set blockFiles(files: BlockFiles | null) {
    this.#files = files;
    if (this.#root && this.isConnected) void this.#load();
  }

  connectedCallback(): void {
    if (!this.#root) {
      this.#root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = TOKENS + FIGURE + STAGE_CSS + BUILD_CSS;
      this.#root.append(style, el('div', 'frame'));
    }
    followLang(this);
    fitToPage(this, this.#root);
    void this.#load();
  }

  disconnectedCallback(): void {
    unfollowLang(this);
    stopFitting(this);
    this.#drop();
  }

  attributeChangedCallback(name: string): void {
    if (!this.#root || !this.isConnected) return;
    if (name === 'lang') this.#refreshWords();
    else void this.#load();
  }

  #words(): CatalogWords {
    return { ...wordsFor(langOf(this)), ...(this.words ?? {}) } as CatalogWords;
  }

  #drop(): void {
    this.#abort?.abort();
    this.#abort = null;
    if (!this.#stage) return;
    this.#stage.dispose();
    this.#stage.figure.dispose();
    this.#stage = null;
  }

  async #load(): Promise<void> {
    const asked = ++this.#asked;
    const words = this.#words();
    const body = this.#root!.lastElementChild as HTMLDivElement;
    this.#drop();
    const box = el('div', 'card-figure');
    const canvas = el('canvas', 'stage');
    canvas.setAttribute('aria-hidden', 'true');
    const wait = el('div', 'wait', words.loading);
    box.append(canvas, wait);
    body.replaceChildren(box);
    const src = this.getAttribute('src');
    if (!src) return wait.remove();
    const abort = new AbortController();
    this.#abort = abort;

    let bytes: Uint8Array;
    try {
      const answer = await fetch(src, { signal: abort.signal });
      if (!answer.ok) throw new Error(`status ${answer.status}`);
      bytes = new Uint8Array(await answer.arrayBuffer());
    } catch {
      if (asked === this.#asked) wait.textContent = words.noPicture;
      return;
    }
    if (asked !== this.#asked) return;

    /** In place of the 3D: the picture Axiom took of a blueprint, when it is one, and why. */
    const instead = (why: string) => {
      const thumbnail = looksLikeBlueprint(bytes) ? readBlueprint(bytes).thumbnail : null;
      if (thumbnail?.length) {
        const img = el('img', 'picture');
        img.alt = '';
        img.src = URL.createObjectURL(new Blob([thumbnail as Uint8Array<ArrayBuffer>], { type: 'image/png' }));
        canvas.replaceWith(img);
        wait.classList.add('over');
      }
      wait.textContent = why;
    };

    const base = this.getAttribute('blocks');
    const files = this.#files ?? (base ? blockFilesAt(base) : null);
    if (!files) return instead(words.buildNeedsBlocks);
    try {
      const project = await buildAsProject(bytes, files, abort.signal);
      const figure = await buildFigure(project, abort.signal);
      if (asked !== this.#asked) return figure.dispose();
      try {
        this.#stage = new Stage(canvas, figure, null, { home: ANGLED });
      } catch {
        figure.dispose();
        return instead(words.noWebgl);
      }
      wait.remove();
      this.#tools(body, words);
    } catch (why) {
      if (asked !== this.#asked || abort.signal.aborted) return;
      instead(why instanceof TooBigToDraw ? words.buildTooBig(why.blocks) : words.buildNeedsBlocks);
    }
  }

  #tools(body: HTMLDivElement, words: CatalogWords): void {
    const stage = this.#stage!;
    const tools = el('div', 'tools');
    const back = el('button', 'tool');
    back.type = 'button';
    back.title = words.asItWas;
    back.setAttribute('aria-label', words.asItWas);
    back.innerHTML = icon('rotate-ccw', 15);
    back.addEventListener('click', () => {
      stage.held.look = { spin: ANGLED.spin, tilt: ANGLED.tilt };
      stage.held.closer = 1;
      stage.held.pan = { x: 0, y: 0 };
      stage.redraw();
    });
    tools.append(back);
    const touch = globalThis.matchMedia?.('(pointer: coarse)').matches;
    body.append(tools, el('div', 'hint', touch ? words.turnHintTouch : words.turnHint));
  }
}
