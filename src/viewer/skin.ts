/**
 * `<mosaicary-skin>`: a skin in 3D, as mosaicary.com's skin window shows it. The same drawing code
 * as the site's (a Blockbench project of the body, built with three.js), on the site's studio
 * backdrop, turned by dragging, closer with the wheel or two fingers, moved with the right button,
 * back to where it started with a double click. It stands or walks: the two clips every skin has.
 *
 * ```html
 * <mosaicary-skin src="https://mosaicary.com/api/skins/9kPQ3TKUhrI8.png?for=view" arms="slim"></mosaicary-skin>
 * ```
 *
 * Or given a skin from the API (`viewer.skin = skin`), which takes its file with `?for=view` (shown,
 * not downloaded) and its arms. Under it, what the game shows otherwise (see-through places, the
 * old layout) when there is something. Once read, `sheet` holds what the file says and a
 * `mosaicary-read` event carries it.
 *
 * Attributes: `src`, `arms` (`classic` or `slim`; read from the picture when left out), `lang`,
 * `clip` (`idle` or `walk`, `idle` by default), `still` (not playing to begin with).
 */

import { fileOf, type Skin } from '../index.js';
import { el } from '../catalog/card.js';
import { icon } from '../catalog/icons.js';
import { sheetOf } from '../catalog/sheets.js';
import { FIGURE, TOKENS } from '../catalog/style.js';
import { fitToPage, stopFitting } from '../catalog/theme.js';
import { wordsFor, type CatalogWords } from '../catalog/words.js';
import { followLang, langOf, unfollowLang } from '../catalog/lang.js';
import { encodePng } from '../skin/png.js';
import { skinProject } from '../skin/project.js';
import { type Arms, type SkinSheet } from '../skin/index.js';
import { buildFigure } from '../stage/figure.js';
import { motionOf } from '../stage/motion.js';
import { Stage } from '../stage/stage.js';
import { ANGLED } from '../stage/view.js';

export const STAGE_CSS = `
:host { display: block; }
/*
 * Without a height of its own the stage takes its width times --mosaicary-stage-ratio. Given a
 * height (on the element, or by a flex or grid parent), the stage fills what the tools leave of
 * it, so nothing spills over what comes below.
 */
.frame { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.card-figure { aspect-ratio: var(--mosaicary-stage-ratio, 1 / 1); flex: 1 1 auto; min-height: 0; border-radius: var(--mosaicary-radius, 6px); }
.tools, .hint, .note { flex: none; }
.stage { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
.stage:active { cursor: grabbing; }
.wait { position: absolute; inset: 0; display: grid; place-items: center; padding: 1rem; text-align: center; color: var(--mosaicary-dim, var(--_dim)); font-size: 0.85em; }
.tools { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.35rem; margin-top: 0.5rem; }
.tool {
  display: inline-flex; align-items: center; gap: 0.35rem; height: var(--mosaicary-control-height, 30px); padding: 0 0.6rem; font-size: 0.82em;
  color: var(--mosaicary-dim, var(--_dim)); background: var(--mosaicary-tile, var(--_tile)); border-color: var(--mosaicary-edge, var(--_edge));
}
.tool:hover { color: var(--mosaicary-text, var(--_text)); background: var(--mosaicary-tile-hot, var(--_tile-hot)); }
.tool.on { color: var(--mosaicary-accent, var(--_accent)); border-color: var(--mosaicary-accent, var(--_accent)); background: var(--mosaicary-tile-on, var(--_tile-on)); }
.hint { margin-top: 0.4rem; text-align: center; color: var(--mosaicary-dim, var(--_dim)); font-size: 0.75em; }
.note { margin-top: 0.5rem; padding: 0.5rem 0.6rem; border-radius: var(--mosaicary-radius, 6px); font-size: 0.8em; color: var(--mosaicary-text, var(--_text)); background: color-mix(in oklab, var(--mosaicary-caution, var(--_caution)) 14%, transparent); }
`;

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/** The skin as drawn, see-through places kept, as a PNG data URL: the texture of its model. */
async function textureOf(drawing: Uint8Array): Promise<string> {
  const png = await encodePng({ width: 64, height: 64, rgba: new Uint8ClampedArray(drawing) });
  let text = '';
  for (let at = 0; at < png.length; at += 0x8000) text += String.fromCharCode(...png.subarray(at, at + 0x8000));
  return `data:image/png;base64,${btoa(text)}`;
}

export class MosaicarySkin extends Base {
  static observedAttributes = ['src', 'arms', 'lang'];
  /** Words in place of the shipped ones. */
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
  /** New words under the same skin: the tools again, the figure and the camera kept. */
  #refreshWords(): void {
    if (!this.#root || !this.isConnected) return;
    if (this.#stage) {
      const body = this.#root.lastElementChild as HTMLDivElement;
      body.querySelectorAll('.tools, .hint, .note').forEach((node) => node.remove());
      this.#tools(body, this.#words());
    } else void this.#load();
  }
  /** What the file says, once read; null before. */
  sheet: SkinSheet | null = null;
  #root: ShadowRoot | null = null;
  #stage: Stage | null = null;
  #asked = 0;

  /** A skin from the API: its file as shown (`?for=view`) and its arms. */
  set skin(skin: Skin) {
    this.setAttribute('arms', skin.arms);
    this.setAttribute('src', fileOf(skin, { view: true }));
  }

  connectedCallback(): void {
    if (!this.#root) {
      this.#root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = TOKENS + FIGURE + STAGE_CSS;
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
    if (!this.#stage) return;
    this.#stage.dispose();
    this.#stage.figure.dispose();
    this.#stage = null;
  }

  async #load(): Promise<void> {
    const asked = ++this.#asked;
    const body = this.#root!.lastElementChild as HTMLDivElement;
    const words = this.#words();
    this.#drop();
    this.sheet = null;
    const box = el('div', 'card-figure');
    const canvas = el('canvas', 'stage');
    canvas.setAttribute('aria-hidden', 'true');
    box.append(canvas);
    body.replaceChildren(box);
    const src = this.getAttribute('src');
    if (!src) return;
    const arms = this.getAttribute('arms');
    try {
      const sheet = await sheetOf(src, arms === 'slim' || arms === 'classic' ? (arms as Arms) : undefined);
      const project = skinProject(await textureOf(sheet.drawing), sheet.arms);
      const figure = await buildFigure(project);
      if (asked !== this.#asked) return figure.dispose();
      const motion = motionOf(project, figure);
      let stage: Stage;
      try {
        stage = new Stage(canvas, figure, motion, { home: ANGLED });
      } catch {
        figure.dispose();
        box.append(el('div', 'wait', words.noWebgl));
        return;
      }
      this.#stage = stage;
      this.sheet = sheet;
      const first = motion.clips.find((one) => one.name === (this.getAttribute('clip') === 'walk' ? 'walk' : 'idle')) ?? null;
      stage.clip = first;
      stage.playing = !this.hasAttribute('still');
      this.#tools(body, words);
      this.dispatchEvent(new CustomEvent('mosaicary-read', { detail: { sheet }, bubbles: true, composed: true }));
    } catch {
      if (asked === this.#asked) box.append(el('div', 'wait', words.noPicture));
    }
  }

  /** Under the stage, as under the site's: play or stop, the two clips, as it was; then the hint and the caution. */
  #tools(body: HTMLDivElement, words: CatalogWords): void {
    const stage = this.#stage!;
    const tools = el('div', 'tools');
    const play = el('button', 'tool');
    play.type = 'button';
    const showPlay = () => {
      play.innerHTML = icon(stage.playing ? 'pause' : 'play', 15);
      play.classList.toggle('on', stage.playing);
      play.title = stage.playing ? words.stop : words.play;
      play.setAttribute('aria-label', play.title);
    };
    play.addEventListener('click', () => {
      stage.playing = !stage.playing;
      showPlay();
    });
    showPlay();
    tools.append(play);
    const chips: HTMLButtonElement[] = [];
    for (const clip of this.#stage!.motion?.clips ?? []) {
      const chip = el('button', stage.clip === clip ? 'tool on' : 'tool', words.clipNames[clip.name] ?? clip.name);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        stage.clip = clip;
        stage.playing = true;
        showPlay();
        for (const one of chips) one.classList.toggle('on', one === chip);
      });
      chips.push(chip);
      tools.append(chip);
    }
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
    const sheet = this.sheet!;
    const caution = [sheet.seeThrough && words.seeThrough, sheet.legacy && words.legacy].filter(Boolean).join(' ');
    if (caution) body.append(el('div', 'note', caution));
  }
}
