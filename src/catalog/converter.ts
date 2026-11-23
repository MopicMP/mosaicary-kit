/**
 * `<mosaicary-build-converter>`: a build into the format a player builds with. A file dropped on
 * it or chosen, or a build from the API (`converter.build = build`), and a button for each of the
 * three formats: Axiom, Litematica, WorldEdit. Blocks, chests' contents and entities go across
 * (`convertBuild` in `mosaicary/builds`). Runs in the page: nothing is sent anywhere.
 *
 * A build from the API is fetched when a button is pressed, not before: that is the player taking
 * the file, which the site counts as a download, and only then.
 *
 * Attributes: `lang`, `origin` (another copy of the site, for a build from the API).
 */

import { blockCount, buildFileName, convertBuild, readStructure, type StructureFormat } from '../builds/index.js';
import { createClient, type Build } from '../index.js';
import { el } from './card.js';
import { icon } from './icons.js';
import { TOKENS } from './style.js';
import { fitToPage, stopFitting } from './theme.js';
import { wordsFor, type CatalogWords } from './words.js';
import { followLang, langOf, unfollowLang } from './lang.js';

const CSS = `
:host { display: block; }
.drop {
  display: flex; flex-direction: column; align-items: center; gap: 0.6rem; padding: 1.1rem 1rem; text-align: center;
  color: var(--mosaicary-dim, var(--_dim)); font-size: 0.85em; background: var(--mosaicary-tile, var(--_tile));
  border: 1px dashed var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px);
}
.drop.over { border-color: var(--mosaicary-accent, var(--_accent)); color: var(--mosaicary-text, var(--_text)); background: var(--mosaicary-tile-on, var(--_tile-on)); }
.choose {
  height: var(--mosaicary-control-height, 30px); padding: 0 0.75rem; font-size: 0.85em; color: var(--mosaicary-text, var(--_text));
  background: var(--mosaicary-tile-hot, var(--_tile-hot)); border-color: var(--mosaicary-edge, var(--_edge));
}
.choose:hover { border-color: var(--mosaicary-accent, var(--_accent)); }
.about { margin-top: 0.6rem; font-size: 0.85em; }
.about b { display: block; font-size: 0.92em; color: var(--mosaicary-text, var(--_text)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.about span { color: var(--mosaicary-dim, var(--_dim)); }
.formats { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.6rem; }
.format {
  display: inline-flex; align-items: center; gap: 0.4rem; height: var(--mosaicary-control-height, 32px); padding: 0 0.75rem; font-size: 0.85em; font-weight: 600;
  color: var(--mosaicary-text, var(--_text)); background: var(--mosaicary-tile, var(--_tile)); border-color: var(--mosaicary-edge, var(--_edge));
}
.format:hover:not(:disabled) { color: var(--mosaicary-good, var(--_good)); border-color: var(--mosaicary-good, var(--_good)); }
.format small { font-weight: 400; color: var(--mosaicary-dim, var(--_dim)); }
.say { margin-top: 0.6rem; font-size: 0.85em; color: var(--mosaicary-dim, var(--_dim)); }
.say.failed { color: var(--mosaicary-warn, var(--_warn)); }
`;

const FORMATS: StructureFormat[] = ['axiom_blueprint', 'litematica', 'sponge_schematic'];
const NAMES: Record<StructureFormat, string> = { axiom_blueprint: 'Axiom', litematica: 'Litematica', sponge_schematic: 'WorldEdit' };

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/** What the converter holds: a file in hand, or a build from the API to be fetched on a press. */
type Held = { name: string; format: StructureFormat; blocks: number; entities: number; bytes: () => Promise<Uint8Array> };

export class MosaicaryBuildConverter extends Base {
  static observedAttributes = ['lang', 'origin'];
  #customWords: Partial<CatalogWords> | null = null;
  get words(): Partial<CatalogWords> | null { return this.#customWords; }
  set words(value: Partial<CatalogWords> | null) {
    this.#customWords = value;
    if (this.#root) this.#draw();
  }
  #root: ShadowRoot | null = null;
  #held: Held | null = null;
  #said: { text: string; failed: boolean } | null = null;

  connectedCallback(): void {
    if (!this.#root) {
      this.#root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = TOKENS + CSS;
      this.#root.append(style, document.createElement('div'));
    }
    followLang(this);
    fitToPage(this, this.#root);
    this.#draw();
  }

  disconnectedCallback(): void {
    unfollowLang(this);
    stopFitting(this);
  }

  /** The page's language changed and this converter has no `lang` of its own (./lang.ts). */
  langChanged(): void {
    this.#draw();
  }

  attributeChangedCallback(): void {
    if (this.#root) this.#draw();
  }

  /** A build from the API, to be offered in the three formats. */
  set build(build: Build) {
    const client = createClient({ origin: this.getAttribute('origin') || undefined });
    this.#held = { name: build.name, format: build.format, blocks: build.blocks, entities: build.entities, bytes: () => client.file(build) };
    this.#said = null;
    this.#draw();
  }

  /** A build's file, to be offered in the three formats. */
  async take(file: Blob & { name?: string }): Promise<void> {
    const words = this.#words();
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { format, structure } = await readStructure(bytes);
      const name = (file.name ?? '').replace(/\.(bp|litematic|schem|schematic)$/i, '') || structure.name || 'build';
      this.#held = { name, format, blocks: blockCount(structure), entities: structure.entities.length, bytes: async () => bytes };
      this.#said = null;
    } catch {
      this.#held = null;
      this.#said = { text: words.convertNot, failed: true };
    }
    this.#draw();
  }

  #words(): CatalogWords {
    return { ...wordsFor(langOf(this)), ...(this.words ?? {}) } as CatalogWords;
  }

  #draw(): void {
    const root = this.#root;
    if (!root) return;
    const words = this.#words();
    const body = root.lastElementChild as HTMLDivElement;

    const drop = el('div', 'drop');
    drop.append(words.convertDrop);
    const input = el('input', 'file-input');
    input.type = 'file';
    input.accept = '.bp,.litematic,.schem,.schematic';
    input.hidden = true;
    input.addEventListener('change', () => input.files?.[0] && this.take(input.files[0]));
    const choose = el('button', 'choose', words.convertChoose);
    choose.type = 'button';
    choose.addEventListener('click', () => input.click());
    drop.append(choose, input);
    drop.addEventListener('dragover', (event) => {
      event.preventDefault();
      drop.classList.add('over');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (event) => {
      event.preventDefault();
      drop.classList.remove('over');
      const file = event.dataTransfer?.files[0];
      if (file) void this.take(file);
    });
    body.replaceChildren(drop);

    const held = this.#held;
    if (held) {
      const about = el('div', 'about');
      about.append(el('b', '', held.name));
      const facts = [NAMES[held.format], held.blocks > 0 ? words.blocks(held.blocks) : '', held.entities > 0 ? words.entities(held.entities) : ''].filter(Boolean).join(' · ');
      about.append(el('span', '', facts));
      const formats = el('div', 'formats');
      for (const format of FORMATS) {
        const button = el('button', 'format');
        button.type = 'button';
        button.innerHTML = icon('download', 14);
        button.append(NAMES[format]);
        if (format === held.format) button.append(el('small', '', words.convertSame));
        button.title = words.convertAs(NAMES[format]);
        button.addEventListener('click', () => this.#save(held, format, button));
        formats.append(button);
      }
      body.append(about, formats);
    }
    if (this.#said) body.append(el('div', this.#said.failed ? 'say failed' : 'say', this.#said.text));
  }

  async #save(held: Held, format: StructureFormat, button: HTMLButtonElement): Promise<void> {
    const words = this.#words();
    button.disabled = true;
    this.#say(words.convertWorking, false);
    try {
      const bytes = await convertBuild(await held.bytes(), format);
      const link = el('a', '');
      link.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
      link.download = buildFileName(held.name, format);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      this.#say('', false);
      this.dispatchEvent(new CustomEvent('mosaicary-convert', { detail: { format, bytes, name: link.download }, bubbles: true, composed: true }));
    } catch (why) {
      this.#say(why instanceof Error ? why.message : String(why), true);
    } finally {
      button.disabled = false;
    }
  }

  #say(text: string, failed: boolean): void {
    this.#said = text ? { text, failed } : null;
    const body = this.#root?.lastElementChild;
    body?.querySelector('.say')?.remove();
    if (text) body?.append(el('div', failed ? 'say failed' : 'say', text));
  }
}
