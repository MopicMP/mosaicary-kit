/**
 * The catalogue's elements and the build converter as React components, for React 18 and 19:
 *
 * ```tsx
 * import { MosaicaryCatalog } from 'mosaicary/react';
 *
 * <MosaicaryCatalog kinds="skins" size="64" lang="de" onPick={({ detail }) => {
 *   if (detail.kind === 'skins') setSkin(detail.item);
 * }} />
 * ```
 *
 * Importing this registers the elements, as `mosaicary/catalog/define` does. The 3D viewers are in
 * `mosaicary/react/viewer`, so that a catalogue alone does not bring three.js. A `ref` is the
 * element itself: `converter.current.take(file)`.
 */

import '../catalog/define.js';
import type { BbModel, Build, Skin } from '../index.js';
import type { Picked } from '../catalog/card.js';
import type { MosaicaryBanner as BannerElement, MosaicaryBuildConverter as ConverterElement, MosaicaryCard as CardElement, MosaicaryCards as CardsElement, MosaicaryCatalog as CatalogElement, MosaicaryCredit as CreditElement, MosaicaryFilters as FiltersElement, MosaicaryFound as FoundElement, MosaicarySearch as SearchElement, MosaicarySkinPreview as SkinPreviewElement, MosaicaryTabs as TabsElement } from '../catalog/index.js';
import type { CatalogueFailure } from '../catalog/store.js';
import type { CatalogWords } from '../catalog/words.js';
import type { ConvertDetail, ReadDetail } from '../events.js';
import { wrap } from './wrap.js';

/** What every element takes: its language and words in place of the shipped ones. */
export interface Speaks {
  /** `en`, `ru`, `de-AT`…; without it, the nearest parent's `lang`, followed as it changes. */
  lang?: string;
  words?: Partial<CatalogWords> | null;
}

/** What every block of a catalogue takes. */
export interface Joins extends Speaks {
  /** The name its blocks share; `main` when left out. */
  catalogue?: string;
  /** `skins`, `models`, `builds`, comma-separated: the tabs. The first block of a catalogue to say it settles it. */
  kinds?: string;
  /** `64`: only the skins Mojang accepts. */
  size?: '64';
  /** Another copy of the site. */
  origin?: string;
}

export interface Picks {
  /** A card was picked. `preventDefault()` keeps it from being shown as chosen. */
  onPick?: (event: CustomEvent<Picked>) => void;
}

export interface Fails {
  /** A page did not come; the cards say so and offer to try again. */
  onError?: (event: CustomEvent<CatalogueFailure>) => void;
}

export interface Chooses {
  /** The id of the card shown as chosen: what the player has on, say. */
  selected?: string | null;
}

const CATALOGUE = { properties: ['words'], events: { onPick: 'mosaicary-pick', onError: 'mosaicary-error' } } as const;
const SPEAKS = { properties: ['words'] } as const;

export const MosaicaryCatalog = wrap<CatalogElement, Joins & Picks & Fails & Chooses>('mosaicary-catalog', CATALOGUE, 'MosaicaryCatalog');
export const MosaicaryTabs = wrap<TabsElement, Joins>('mosaicary-tabs', SPEAKS, 'MosaicaryTabs');
export const MosaicarySearch = wrap<SearchElement, Joins>('mosaicary-search', SPEAKS, 'MosaicarySearch');
export const MosaicaryFilters = wrap<FiltersElement, Joins & {
  /** Some of `arms`, `format`, `animations`, `category`, `order`, `tags`, comma-separated. */
  groups?: string;
  /** Without the panel's head and count, for a group put on its own. */
  bare?: boolean;
}>('mosaicary-filters', { ...SPEAKS, flags: ['bare'] }, 'MosaicaryFilters');
export const MosaicaryCards = wrap<CardsElement, Joins & Picks & Fails & Chooses>('mosaicary-cards', CATALOGUE, 'MosaicaryCards');
export const MosaicaryFound = wrap<FoundElement, Joins>('mosaicary-found', SPEAKS, 'MosaicaryFound');
export const MosaicaryCredit = wrap<CreditElement, Speaks>('mosaicary-credit', SPEAKS, 'MosaicaryCredit');
export const MosaicaryBanner = wrap<BannerElement, Speaks & {
  /** Another copy of the site. */
  origin?: string;
  /** A short name of the host, added to the link as `?from=`. */
  from?: string;
}>('mosaicary-banner', SPEAKS, 'MosaicaryBanner');
export const MosaicaryCard = wrap<CardElement, Speaks & Picks & {
  /** A skin, a model or a build from the API. */
  item?: Skin | BbModel | Build | null;
}>('mosaicary-card', { properties: ['item', 'words'], events: { onPick: 'mosaicary-pick' } }, 'MosaicaryCard');
export const MosaicarySkinPreview = wrap<SkinPreviewElement, Speaks & {
  src?: string;
  arms?: 'classic' | 'slim';
  /** A skin from the API, in place of `src` and `arms`. */
  skin?: Skin;
  onRead?: (event: CustomEvent<ReadDetail>) => void;
}>('mosaicary-skin-preview', { properties: ['skin', 'words'], events: { onRead: 'mosaicary-read' } }, 'MosaicarySkinPreview');
export const MosaicaryBuildConverter = wrap<ConverterElement, Speaks & {
  origin?: string;
  /** A build from the API, offered in the three formats. A file goes in through the ref: `take(file)`. */
  build?: Build;
  onConvert?: (event: CustomEvent<ConvertDetail>) => void;
}>('mosaicary-build-converter', { properties: ['build', 'words'], events: { onConvert: 'mosaicary-convert' } }, 'MosaicaryBuildConverter');

export type { ElementComponent, ElementProps } from './wrap.js';
