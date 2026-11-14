/**
 * For a Vue project. Vue takes every unknown tag for a component it has to find, and warns once
 * for each when it finds none; the package's elements are told apart by their prefix:
 *
 * ```js
 * // vite.config.js
 * import vue from '@vitejs/plugin-vue';
 * import { isMosaicaryElement } from 'mosaicary/vue';
 *
 * export default { plugins: [vue({ template: { compilerOptions: { isCustomElement: isMosaicaryElement } } })] };
 * ```
 *
 * With that, `:skin="skin"` goes on the element as a property and `@mosaicary-pick` is its event:
 * Vue does both for custom elements by itself.
 */

/** Whether a tag is one of the package's elements. */
export function isMosaicaryElement(tag: string): boolean {
  return tag.startsWith('mosaicary-');
}
