/**
 * Fitting the blocks into the page they are put on, without being told: the colour behind them
 * becomes their surface, light or dark follows it, and every other colour of theirs is mixed from
 * that surface (./style.ts, `TOKENS`). Letters are the page's own, inherited.
 *
 * What a host says wins over what is read: `--mosaicary-surface` or `--mosaicary-color-scheme` set
 * anywhere above a block, or the `surface` and `accent` attributes of the block itself. Any single
 * colour (`--mosaicary-tile`, `--mosaicary-edge`…) still overrides its mixed one.
 *
 * Pages change colour without reloading (a theme switch puts a class on `<html>`, the system turns
 * dark), so the colour is read again when they do.
 */

/** A block whose page colours are kept up to date: its host, and the style in its shadow they are written into. */
interface Fitted { host: HTMLElement; style: HTMLStyleElement }

const fitted = new Set<Fitted>();
let watching: MutationObserver | null = null;
let systemDark: MediaQueryList | null = null;

/** A colour as the browser reads it, any CSS form, as red, green, blue (0–255) and alpha (0–1); null for none. */
function rgbaOf(color: string): [number, number, number, number] | null {
  if (!color || color === 'transparent') return null;
  const pen = (rgbaOf.canvas ??= document.createElement('canvas')).getContext('2d', { willReadFrequently: true });
  if (!pen) return null;
  pen.clearRect(0, 0, 1, 1);
  pen.fillStyle = '#000';
  pen.fillStyle = color;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data as unknown as number[];
  return [r!, g!, b!, a! / 255];
}
rgbaOf.canvas = null as HTMLCanvasElement | null;

/** How light a colour looks, 0 to 1 (WCAG relative luminance). */
function lightness([r, g, b]: [number, number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** The colour behind an element: the first background up its parents (through shadow roots) that covers it. */
function colourBehind(node: Element): [number, number, number, number] {
  let at: Element | null = node.parentElement ?? ((node.getRootNode() as ShadowRoot).host ?? null);
  while (at) {
    const found = rgbaOf(getComputedStyle(at).backgroundColor);
    if (found && found[3] > 0.9) return found;
    at = at.parentElement ?? ((at.getRootNode() as ShadowRoot).host ?? null);
  }
  // Nothing painted: the browser's own page colour, white unless the page asks for dark.
  const scheme = getComputedStyle(document.documentElement).colorScheme;
  return /^dark\b/.test(scheme) ? [18, 18, 18, 1] : [255, 255, 255, 1];
}

function said(host: HTMLElement, property: string): string {
  return getComputedStyle(host).getPropertyValue(property).trim();
}

/** Reads the page for one block and writes what it found into the block's own style. */
function fit({ host, style }: Fitted): void {
  const rules: string[] = [];
  const accent = host.getAttribute('accent');
  const surfaceAttribute = host.getAttribute('surface');
  if (accent) rules.push(`--mosaicary-accent: ${accent};`);
  if (surfaceAttribute) rules.push(`--mosaicary-surface: ${surfaceAttribute};`);
  // What the host set from outside; the attributes above are written on the host itself, so they count too.
  const surface = surfaceAttribute || said(host, '--mosaicary-surface');
  const scheme = said(host, '--mosaicary-color-scheme');
  if (!scheme) {
    // Light or dark follows the surface: the one given, or the one read from behind.
    const behind = surface ? rgbaOf(surface) : colourBehind(host);
    if (behind) {
      if (!surface) rules.push(`--_page: rgb(${behind[0]} ${behind[1]} ${behind[2]});`, '--_flush: 0px;');
      rules.push(`--_scheme: ${lightness(behind) < 0.3 ? 'dark' : 'light'};`);
    }
  }
  const text = rules.length ? `:host { ${rules.join(' ')} }` : '';
  if (style.textContent !== text) style.textContent = text;
}

function fitAll(): void {
  for (const one of fitted) {
    if (!one.host.isConnected) continue;
    fit(one);
  }
}

/**
 * Reads the page's colours again for every block on it. Changes on `<html>` and `<body>` and the
 * system's light or dark are noticed by themselves; a page that recolours some wrapper of its own
 * calls this after.
 */
export function readPageColours(): void {
  fitAll();
}

let soon = 0;
function fitAllSoon(): void {
  if (soon) return;
  soon = requestAnimationFrame(() => {
    soon = 0;
    fitAll();
  });
}

const byHost = new WeakMap<HTMLElement, Fitted>();

/**
 * Fits a block into its page from now on: call from `connectedCallback`, once its shadow root
 * exists. The rules go in a style of their own at the start of the root: they set only what the
 * block's own style reads (`fittedStyle` gives it back to a block that redraws its root whole).
 */
export function fitToPage(host: HTMLElement, root: ShadowRoot): void {
  if (typeof document === 'undefined') return;
  let one = byHost.get(host);
  if (!one) {
    const style = document.createElement('style');
    style.dataset.fitted = '';
    one = { host, style };
    byHost.set(host, one);
  }
  if (one.style.parentNode !== root) root.prepend(one.style);
  fitted.add(one);
  fit(one);
  // A parent may get its background only after this block is put in; read once more when things settle.
  const settled = one;
  requestAnimationFrame(() => fit(settled));
  if (!watching && typeof MutationObserver !== 'undefined') {
    watching = new MutationObserver(fitAllSoon);
    const watch = { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-mode', 'data-bs-theme', 'theme'] };
    watching.observe(document.documentElement, watch);
    if (document.body) watching.observe(document.body, watch);
    systemDark = globalThis.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
    systemDark?.addEventListener('change', fitAllSoon);
  }
}

/** The style a block's page colours are written into, to put back after the block redraws its root. */
export function fittedStyle(host: HTMLElement): HTMLStyleElement | null {
  return byHost.get(host)?.style ?? null;
}

/** Stops reading the page for a block: from `disconnectedCallback`. */
export function stopFitting(host: HTMLElement): void {
  const one = byHost.get(host);
  if (one) fitted.delete(one);
  if (fitted.size || !watching) return;
  watching.disconnect();
  watching = null;
  systemDark?.removeEventListener('change', fitAllSoon);
  systemDark = null;
}

/** Reads the page again for one block: after its `accent` or `surface` attribute changed. */
export function refit(host: HTMLElement): void {
  const one = byHost.get(host);
  if (one) fit(one);
}
