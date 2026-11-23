/**
 * The blocks' looks: mosaicary.com's own (its colours, radius, font and the shapes of its cards
 * and filter panel), split so that each block carries only what it draws. Every colour is a custom
 * property a host may set on the element, or on a parent: they inherit into the blocks.
 */

/** The site's backdrop where its author chose none: slate. */
export const BACKDROP = '#2c3644';

export const TOKENS = `
/*
 * The colours, mixed from two: the surface the blocks stand on and the ink drawn over it. The
 * surface is the host's --mosaicary-surface, else the colour read from behind the block on its page
 * (--_page, ./theme.ts), else the site's own canvas. Light or dark is --mosaicary-color-scheme, else
 * what that surface is (--_scheme). A --mosaicary-* colour set by the host wins over its mixed one.
 * Where light-dark() is not understood, the site's dark colours.
 */
:host {
  --_accent: light-dark(#176da4, #4fc3f7);
  --_surface: var(--mosaicary-surface, var(--_page, light-dark(#eef2f6, #101318)));
  --_ink: light-dark(#18202b, #eceff1);
  --_canvas: var(--_surface);
  --_panel: color-mix(in oklab, var(--_surface), var(--_ink) 3%);
  --_tile: color-mix(in oklab, var(--_surface), var(--_ink) 6%);
  --_tile-hot: color-mix(in oklab, var(--_surface), var(--_ink) 10%);
  /* Chosen buttons: the accent faintly over a tile, so a host's accent colours them too. */
  --_tile-on: color-mix(in oklab, var(--mosaicary-accent, var(--_accent)) 16%, var(--mosaicary-tile, var(--_tile)));
  --_text: var(--_ink);
  --_dim: color-mix(in oklab, var(--_ink) 60%, var(--_surface));
  --_edge: color-mix(in oklab, var(--_surface), var(--_ink) 14%);
  --_edge-hover: color-mix(in oklab, var(--_surface), var(--_ink) 24%);
  --_overlay: light-dark(#00000033, #00000055);
  --_tooltip: light-dark(#ffffff, color-mix(in oklab, var(--_surface), black 35%));
  --_caution: light-dark(#b26a00, #ffb74d);
  --_good: light-dark(#2e7d32, #81c784);
  --_warn: light-dark(#c62828, #e57373);
  /* Behind a figure: the surface a step towards the ink, lighter in the middle (FIGURE). */
  --_backdrop: color-mix(in oklab, var(--_surface), var(--_ink) 13%);
}
@supports not (color: light-dark(#000, #fff)) {
  :host {
    --_accent: #4fc3f7;
    --_canvas: #101318;
    --_panel: #161a20;
    --_tile: #1b2028;
    --_tile-hot: #232a34;
    --_tile-on: #27313e;
    --_text: #eceff1;
    --_dim: #8a99a6;
    --_edge: #2c333d;
    --_edge-hover: #3a4450;
    --_overlay: #00000055;
    --_tooltip: #0c0f13;
    --_caution: #ffb74d;
    --_good: #81c784;
    --_warn: #e57373;
    --_backdrop: #2c3644;
  }
}
:host {
  color: var(--mosaicary-text, var(--_text));
  /* The page's own letters. */
  font-family: var(--mosaicary-font-family, inherit);
  font-size: var(--mosaicary-font-size, 16px);
  line-height: var(--mosaicary-line-height, 1.4);
  color-scheme: var(--mosaicary-color-scheme, var(--_scheme, dark));
}
* { box-sizing: border-box; }
button { font: inherit; color: inherit; cursor: pointer; border: 1px solid transparent; background: none; border-radius: var(--mosaicary-radius, 6px); }
button:disabled { cursor: default; opacity: 0.35; }
input, select { font: inherit; color: inherit; }
svg { display: block; flex: none; }
a { color: inherit; }
button:focus-visible, a:focus-visible, [tabindex]:focus-visible { outline: 2px solid var(--mosaicary-accent, var(--_accent)); outline-offset: 2px; }
[data-hint] { position: relative; }
[data-hint]:hover::after, [data-hint]:focus-visible::after {
  content: attr(data-hint); position: absolute; z-index: 5; top: calc(100% + 6px); right: 0;
  width: max-content; max-width: 15rem; padding: 0.35rem 0.5rem; white-space: normal; text-align: left;
  font-size: 0.75em; line-height: 1.35; font-weight: 400; letter-spacing: 0; text-transform: none; color: var(--mosaicary-text, var(--_text));
  background: var(--mosaicary-tooltip, var(--_tooltip)); border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px); pointer-events: none;
}
`;

export const SCOPES = `
.scopes { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.scope {
  height: var(--mosaicary-control-height, 30px); padding: 0 0.75rem; font-size: 0.85em; color: var(--mosaicary-dim, var(--_dim));
  background: var(--mosaicary-tile, var(--_tile)); border-color: var(--mosaicary-edge, var(--_edge));
}
.scope:hover { color: var(--mosaicary-text, var(--_text)); background: var(--mosaicary-tile-hot, var(--_tile-hot)); }
.scope.on { color: var(--mosaicary-accent, var(--_accent)); border-color: var(--mosaicary-accent, var(--_accent)); background: var(--mosaicary-tile-on, var(--_tile-on)); }
`;

export const HUNT = `
.hunt {
  display: flex; align-items: center; gap: 0.45rem; min-width: 0; height: var(--mosaicary-control-height, 30px); padding: 0 0.55rem; color: var(--mosaicary-dim, var(--_dim));
  background: var(--mosaicary-tile, var(--_tile)); border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px);
}
.hunt:focus-within { border-color: var(--mosaicary-accent, var(--_accent)); }
.hunt input { flex: 1; width: 100%; min-width: 0; font-size: 0.85em; color: var(--mosaicary-text, var(--_text)); background: none; border: 0; outline: none; }
`;

/** The studio backdrop a figure stands on: lighter behind it, darker to the corners. */
export const FIGURE = `
.card-figure {
  --laid: var(--mosaicary-backdrop, var(--backdrop, var(--_backdrop)));
  position: relative; isolation: isolate; aspect-ratio: var(--mosaicary-card-ratio, 1 / 1); overflow: hidden; display: grid; place-items: center;
  background-color: var(--laid);
  background-image: var(--mosaicary-backdrop-image, radial-gradient(120% 95% at 50% 42%, color-mix(in oklab, var(--laid) 78%, white) 0%, var(--laid) 38%, color-mix(in oklab, var(--laid) 45%, black) 100%));
}
.model-picture { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; }
img.model-picture.pixels { image-rendering: pixelated; }
.model-none { color: var(--mosaicary-edge, var(--_edge)); }
.card-marks { position: absolute; top: 0.35rem; right: 0.4rem; z-index: 1; display: flex; gap: 0.25rem; }
.mark { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 4px; color: var(--mosaicary-dim, var(--_dim)); background: var(--mosaicary-overlay, var(--_overlay)); cursor: help; }
.mark.caution { color: var(--mosaicary-caution, var(--_caution)); }
.mark.done { color: var(--mosaicary-good, var(--_good)); }
`;

export const CARDS = `
.cards { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--mosaicary-gap, 0.75em); grid-template-columns: var(--mosaicary-card-columns, repeat(auto-fill, minmax(min(100%, var(--mosaicary-card-min-width, 10.5em)), 1fr))); }
.card {
  position: relative; display: flex; flex-direction: column; min-width: 0; cursor: pointer;
  background: var(--mosaicary-tile, var(--_tile)); border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px); overflow: hidden;
}
.card:hover { border-color: var(--mosaicary-edge-hover, var(--_edge-hover)); }
.card:focus-visible { outline: none; border-color: var(--mosaicary-accent, var(--_accent)); }
.card.selected { border-color: var(--mosaicary-accent, var(--_accent)); box-shadow: 0 0 0 1px var(--mosaicary-accent, var(--_accent)); }
.card-top {
  display: flex; flex-direction: column; justify-content: center; min-height: 3.7rem;
  padding: 0.4rem 0.6rem 0.35rem; border-bottom: 1px solid var(--mosaicary-edge, var(--_edge)); background: var(--mosaicary-panel, var(--_panel));
}
.card-name { display: block; color: var(--mosaicary-accent, var(--_accent)); font-size: 0.92em; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-decoration: none; }
.card-said { font-size: 0.72em; color: var(--mosaicary-dim, var(--_dim)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.card-get {
  position: absolute; right: 0.4rem; bottom: 0.4rem; z-index: 1; display: grid; place-items: center; width: 24px; height: 24px;
  border-radius: 4px; color: var(--mosaicary-dim, var(--_dim)); background: var(--mosaicary-overlay, var(--_overlay)); opacity: 0; transition: opacity 0.12s ease;
}
.card:hover .card-get, .card:focus-within .card-get { opacity: 1; }
.card-get:hover { color: var(--mosaicary-good, var(--_good)); background: var(--mosaicary-tile-hot, var(--_tile-hot)); }
@media (hover: none) { .card-get { opacity: 1; } }
.card-foot {
  display: flex; justify-content: space-between; align-items: center; gap: 0.3rem; padding: 0.35rem 0.6rem;
  border-top: 1px solid var(--mosaicary-edge, var(--_edge)); font-size: 0.8em; color: var(--mosaicary-dim, var(--_dim));
}
.card-foot [data-hint]:hover::after { top: auto; bottom: calc(100% + 6px); left: 0; right: auto; }
.model { padding: 0 4px; border-radius: 3px; background: var(--mosaicary-tile-on, var(--_tile-on)); font-size: 0.7em; color: var(--mosaicary-dim, var(--_dim)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.model.slim { color: var(--mosaicary-accent, var(--_accent)); }
.likes { display: flex; align-items: center; gap: 0.25rem; margin-left: auto; }
.say { padding: 1.2rem 0.5rem; color: var(--mosaicary-dim, var(--_dim)); text-align: center; font-size: 0.9em; }
.say:empty { padding: 0; }
.say.failed { color: var(--mosaicary-warn, var(--_warn)); }
.more { height: 1px; }
@container (max-width: 26rem) { .cards { grid-template-columns: var(--mosaicary-card-columns, repeat(auto-fill, minmax(min(100%, var(--mosaicary-card-min-width, calc((100% - var(--mosaicary-gap, .5em)) / 2))), 1fr))); gap: var(--mosaicary-gap, 0.5em); } }
`;

export const PANEL = `
.filters { background: var(--mosaicary-panel, var(--_panel)); border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px); }
.filters-top {
  display: flex; align-items: center; gap: 0.5rem; padding: 0.55rem 0.5rem 0.55rem 0.75rem; border-bottom: 1px solid var(--mosaicary-edge, var(--_edge));
  font-size: 0.82em; text-transform: uppercase; letter-spacing: 0.06em; color: var(--mosaicary-dim, var(--_dim));
}
.filters-top span { margin-right: auto; }
.icon-button { display: grid; place-items: center; width: 28px; height: 28px; color: var(--mosaicary-dim, var(--_dim)); }
.icon-button:hover:not(:disabled) { color: var(--mosaicary-text, var(--_text)); background: var(--mosaicary-tile-hot, var(--_tile-hot)); }
.group { border-bottom: 1px solid var(--mosaicary-edge, var(--_edge)); }
.group:last-child { border-bottom: 0; }
.group h3 {
  display: flex; align-items: center; gap: 0.4rem; margin: 0; padding-right: 0.5rem;
  font-size: 0.72em; font-weight: 600; text-transform: uppercase; letter-spacing: 0.07em; color: var(--mosaicary-dim, var(--_dim));
}
.group-title { display: flex; align-items: center; gap: 0.35rem; flex: 1; min-width: 0; padding: 0.5rem 0.25rem 0.5rem 0.6rem; text-align: left; color: inherit; text-transform: inherit; letter-spacing: inherit; border: 0; }
.group-title:hover { color: var(--mosaicary-text, var(--_text)); }
.group-value { margin-left: 0.25rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 400; text-transform: none; letter-spacing: normal; color: var(--mosaicary-accent, var(--_accent)); }
.caret { transition: transform 0.12s ease; }
.group.shut .caret { transform: rotate(-90deg); }
.group-body { padding: 0 0.6rem 0.7rem; }
.group.shut .group-body { display: none; }
.row { display: flex; gap: 0.3rem; }
.row.wrap { flex-wrap: wrap; }
.row.wrap .chip { flex: 1 0 auto; padding: 0 0.55rem; }
.chip { display: grid; place-items: center; flex: 1; height: var(--mosaicary-control-height, 30px); min-width: 0; color: var(--mosaicary-dim, var(--_dim)); background: var(--mosaicary-tile, var(--_tile)); border-color: var(--mosaicary-edge, var(--_edge)); }
.chip:hover { color: var(--mosaicary-text, var(--_text)); background: var(--mosaicary-tile-hot, var(--_tile-hot)); }
.chip.on { color: var(--mosaicary-accent, var(--_accent)); border-color: var(--mosaicary-accent, var(--_accent)); background: var(--mosaicary-tile-on, var(--_tile-on)); }
.chip[data-hint]:hover::after, .chip[data-hint]:focus-visible::after { right: auto; left: 50%; transform: translateX(-50%); }
.chip-word { font-size: 0.8em; font-weight: 600; letter-spacing: 0.01em; padding: 0 0.3rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.any-all { display: flex; border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: 5px; overflow: hidden; }
.any-all button { height: 20px; padding: 0 0.4rem; font-size: 0.68em; font-weight: 600; letter-spacing: 0; text-transform: none; color: var(--mosaicary-dim, var(--_dim)); border: 0; border-radius: 0; }
.any-all button.on { color: var(--mosaicary-accent, var(--_accent)); background: var(--mosaicary-tile-on, var(--_tile-on)); box-shadow: inset 0 0 0 1px var(--mosaicary-accent, var(--_accent)); border-radius: 4px; }
.pick-list {
  position: relative; display: flex; align-items: center; height: var(--mosaicary-control-height, 34px); padding: 0 0.6rem;
  background: var(--mosaicary-tile, var(--_tile)); border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px); color: var(--mosaicary-dim, var(--_dim));
}
.pick-list:focus-within { border-color: var(--mosaicary-accent, var(--_accent)); }
.pick-list select { appearance: none; -webkit-appearance: none; flex: 1; min-width: 0; height: 100%; padding-right: 1.4rem; font-size: 0.85em; color: var(--mosaicary-text, var(--_text)); background: none; border: 0; outline: none; cursor: pointer; }
.pick-list select option { color: #111; }
.pick-list svg { position: absolute; right: 0.55rem; pointer-events: none; }
.chosen { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.45rem; }
.chosen button { display: inline-flex; align-items: center; gap: 0.25rem; height: 24px; padding: 0 0.3rem 0 0.5rem; font-size: 0.78em; color: var(--mosaicary-accent, var(--_accent)); background: var(--mosaicary-tile-on, var(--_tile-on)); border-color: var(--mosaicary-accent, var(--_accent)); }
.found { display: flex; align-items: center; gap: 0.45rem; padding: 0.6rem 0.75rem; font-size: 0.82em; color: var(--mosaicary-dim, var(--_dim)); }
`;

export const CREDIT = `
.credit { color: var(--mosaicary-accent, var(--_accent)); text-decoration: none; font-size: 0.8em; }
.credit:hover { text-decoration: underline; }
`;

/** Tags stay in a searchable dropdown even when many are selected. */
export const TAG_PICKER = `
.tag-field { display: grid; gap: .45em; }
.tag-picker { border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px); background: var(--mosaicary-tile, var(--_tile)); overflow: hidden; }
.tag-summary { display: flex; align-items: center; justify-content: space-between; gap: .4em; padding: .6em; font-size: .85em; cursor: pointer; list-style: none; color: var(--mosaicary-text, var(--_text)); }
.tag-summary::-webkit-details-marker { display: none; }
.tag-search { display: block; width: calc(100% - 1em); margin: 0 .5em .5em; padding: .45em; min-width: 0; border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px); background: var(--mosaicary-panel, var(--_panel)); font-size: .85em; }
.tag-options { max-height: var(--mosaicary-tag-list-height, 14em); overflow: auto; overscroll-behavior: contain; padding: .3em; }
.tag-option { display: flex; gap: .45em; align-items: center; padding: .35em; font-size: .82em; cursor: pointer; }
.tag-option[hidden], .tag-empty[hidden] { display: none; }
.tag-option:has(input:checked) { background: var(--mosaicary-tile-on, var(--_tile-on)); border-radius: var(--mosaicary-radius, 6px); }
.tag-checkbox { accent-color: var(--mosaicary-accent, var(--_accent)); flex: none; }
.tag-name { overflow: hidden; text-overflow: ellipsis; }
.tag-count { color: var(--mosaicary-dim, var(--_dim)); margin-left: auto; }
.tag-mode { width: 100%; padding: .5em; font-size: .8em; background: var(--mosaicary-tile, var(--_tile)); border: 1px solid var(--mosaicary-edge, var(--_edge)); border-radius: var(--mosaicary-radius, 6px); }
.tag-empty { padding: .5em; font-size: .8em; color: var(--mosaicary-dim, var(--_dim)); }
`;
