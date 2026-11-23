import { LABELS } from './wordData.js';

/**
 * The catalogue's words, in the languages it ships with: mosaicary.com's own, so that a skin, a
 * filter and a caution are called the same here as there. A launcher in another language passes
 * its own (`catalog.words = { … }`); a missing top-level field uses the selected language; an unknown language uses English.
 */

export interface CatalogWords {
  tabs: { skins: string; models: string; builds: string };
  search: string;
  /** The catalogue has nothing in this tab at all. */
  empty: string;
  /** A search or a filter found nothing. */
  none: string;
  loading: string;
  /** A page did not come; the catalogue tries again by itself when scrolled. `why` is the browser's or the API's own sentence, kept for a host's words. */
  failed: (why: string) => string;
  /** The button beside it that asks again at once. */
  retry: string;
  by: (name: string) => string;
  filters: string;
  reset: string;
  found: (count: number) => string;
  arms: string;
  armsAny: string;
  armsClassic: string;
  armsSlim: string;
  category: string;
  anyCategory: string;
  categories: Record<string, string>;
  order: string;
  sorts: { new: string; popular: string; downloads: string };
  tags: string;
  pickTag: string;
  tagsAny: string;
  tagsAll: string;
  animations: string;
  animationsAny: string;
  animated: string;
  clips: (count: number) => string;
  format: string;
  formatAny: string;
  formats: { axiom_blueprint: string; litematica: string; sponge_schematic: string };
  blocks: (count: number) => string;
  likes: (count: number) => string;
  download: string;
  hd: string;
  /** The game shows the skin otherwise: see-through places filled in, half see-through ones solid. */
  seeThrough: string;
  /** The layout from before 1.8. */
  legacy: string;
  /** The build converter. */
  convertDrop: string;
  convertChoose: string;
  convertNot: string;
  convertWorking: string;
  convertAs: (format: string) => string;
  convertSame: string;
  entities: (count: number) => string;
  /** The 3D viewers. */
  noPicture: string;
  buildNeedsBlocks: string;
  buildTooBig: (blocks: number) => string;
  turnHint: string;
  turnHintTouch: string;
  play: string;
  stop: string;
  asItWas: string;
  noWebgl: string;
  clipNames: Record<string, string>;
  /** The link to mosaicary.com under every catalogue. */
  catalogue: string;
  /** What mosaicary.com is, under its name on the banner (./banner.ts). */
  banner: string;
}

const formats = { axiom_blueprint: 'Axiom', litematica: 'Litematica', sponge_schematic: 'WorldEdit' };

/** Counts use the language's plural rules, including fractions and Slavic forms. */
const forms: Record<string, { blocks: Partial<Record<Intl.LDMLPluralRule, string>>; entities: Partial<Record<Intl.LDMLPluralRule, string>> }> = {
  en: { blocks: { one: 'block', other: 'blocks' }, entities: { one: 'entity', other: 'entities' } },
  ru: { blocks: { one: 'блок', few: 'блока', many: 'блоков', other: 'блока' }, entities: { one: 'сущность', few: 'сущности', many: 'сущностей', other: 'сущности' } },
  uk: { blocks: { one: 'блок', few: 'блоки', many: 'блоків', other: 'блока' }, entities: { one: 'сутність', few: 'сутності', many: 'сутностей', other: 'сутності' } },
  pl: { blocks: { one: 'blok', few: 'bloki', many: 'bloków', other: 'bloku' }, entities: { one: 'encja', few: 'encje', many: 'encji', other: 'encji' } },
  de: { blocks: { one: 'Block', other: 'Blöcke' }, entities: { one: 'Entität', other: 'Entitäten' } },
  fr: { blocks: { one: 'bloc', other: 'blocs' }, entities: { one: 'entité', other: 'entités' } },
  es: { blocks: { one: 'bloque', other: 'bloques' }, entities: { one: 'entidad', other: 'entidades' } },
  pt: { blocks: { one: 'bloco', other: 'blocos' }, entities: { one: 'entidade', other: 'entidades' } },
  it: { blocks: { one: 'blocco', other: 'blocchi' }, entities: { one: 'entità', other: 'entità' } },
  nl: { blocks: { one: 'blok', other: 'blokken' }, entities: { one: 'entiteit', other: 'entiteiten' } },
  tr: { blocks: { other: 'blok' }, entities: { other: 'varlık' } },
  zh: { blocks: { other: '方块' }, entities: { other: '实体' } },
  ja: { blocks: { other: 'ブロック' }, entities: { other: 'エンティティ' } },
  ko: { blocks: { other: '블록' }, entities: { other: '엔티티' } },
};

export const WORDS: Record<string, CatalogWords> = Object.fromEntries(Object.entries(LABELS).map(([code, labels]) => {
  const rules = new Intl.PluralRules(code);
  const num = (n: number) => n.toLocaleString(code);
  const count = (key: 'blocks' | 'entities', n: number) => num(n) + ' ' + (forms[code]![key][rules.select(n)] ?? forms[code]![key].other);
  return [code, {
    ...labels, formats,
    by: (name: string) => name,
    failed: (why: string) => labels.failed.replace('{why}', why),
    found: (n: number) => labels.found.replace('{n}', num(n)),
    clips: (n: number) => labels.clips.replace('{n}', num(n)),
    likes: (n: number) => labels.likes.replace('{n}', num(n)),
    blocks: (n: number) => count('blocks', n),
    entities: (n: number) => count('entities', n),
    convertAs: (format: string) => labels.convertAs.replace('{format}', format),
    buildTooBig: (_n: number) => labels.buildTooBig,
  }];
}));

/** Regional tags use their base language; unknown languages use English. */
export function wordsFor(lang: string | null | undefined): CatalogWords {
  const code = (lang ?? '').toLowerCase().split('-')[0] ?? '';
  return WORDS[code] ?? WORDS.en!;
}
