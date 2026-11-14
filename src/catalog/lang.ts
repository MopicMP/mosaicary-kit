/**
 * Which language an element speaks, and following the page's language as it changes.
 *
 * An element's own `lang` wins; without one, the nearest parent's, across the shadow roots it sits
 * in (a block inside `<mosaicary-catalog>` asks the catalogue's parents); then the browser's.
 * Applications switch language by changing `lang` on `<html>` or on a wrapper without reloading,
 * so every element that has no `lang` of its own is told when any `lang` on the page changes.
 */

/** An element's language: its own `lang`, a parent's (through shadow roots), the browser's. */
export function langOf(node: Element): string {
  let at: Element | null = node;
  while (at) {
    const found = at.closest('[lang]')?.getAttribute('lang');
    if (found) return found;
    at = (at.getRootNode() as ShadowRoot).host ?? null;
  }
  return globalThis.navigator?.language ?? 'en';
}

/** Something that draws its words again when the page's language changes. */
export interface LangFollower extends Element {
  langChanged(): void;
}

const followers = new Set<LangFollower>();
let watching: MutationObserver | null = null;

function tell(): void {
  for (const one of followers) if (!one.hasAttribute('lang')) one.langChanged();
}

/** Starts telling `element` about changes of `lang` anywhere in the document; from `connectedCallback`. */
export function followLang(element: LangFollower): void {
  followers.add(element);
  if (watching || typeof MutationObserver === 'undefined') return;
  watching = new MutationObserver(tell);
  watching.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'], subtree: true });
}

/** Stops it; from `disconnectedCallback`. The observer goes when nothing follows. */
export function unfollowLang(element: LangFollower): void {
  followers.delete(element);
  if (followers.size || !watching) return;
  watching.disconnect();
  watching = null;
}
