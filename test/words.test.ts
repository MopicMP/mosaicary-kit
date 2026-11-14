import { describe, expect, it } from 'vitest';
import { WORDS, wordsFor } from '../src/catalog/words.js';

describe('built-in component languages', () => {
  it('ships all fourteen site languages and resolves regional tags', () => {
    expect(Object.keys(WORDS).sort()).toEqual(['en','ru','zh','es','pt','de','fr','ja','ko','uk','tr','pl','it','nl'].sort());
    expect(wordsFor('de-AT')).toBe(WORDS.de);
    expect(wordsFor('JA-jp')).toBe(WORDS.ja);
    expect(wordsFor('unknown')).toBe(WORDS.en);
  });
  it('covers the catalogue, converter, viewer and skin cautions in every language', () => {
    for (const [code, words] of Object.entries(WORDS)) {
      for (const [key, value] of Object.entries(words)) {
        const said = typeof value === 'function' ? value(2 as never) : value;
        expect(said, `${code}.${key}`).toBeTruthy();
        if (typeof said === 'string') expect(said).not.toMatch(/undefined|\{n\}|\{format\}/);
      }
      expect(words.convertChoose).toBeTruthy();
      expect(words.clipNames.walk).toBeTruthy();
      expect(words.seeThrough).toBeTruthy();
    }
    expect(WORDS.de!.play).toBe('Abspielen');
    expect(WORDS.ja!.tabs.models).toBe('モデル');
  });
  it('uses plural rules for Slavic counts, including fractions, and invariant languages', () => {
    expect([1,2,5,21,1.5].map(WORDS.ru!.blocks)).toEqual(['1 блок','2 блока','5 блоков','21 блок','1,5 блока']);
    expect([1,2,5,21].map(WORDS.pl!.blocks)).toEqual(['1 blok','2 bloki','5 bloków','21 bloków']);
    expect(WORDS.en!.entities(1)).toBe('1 entity');
    expect(WORDS.en!.entities(2)).toBe('2 entities');
    expect(WORDS.ja!.blocks(2)).toBe('2 ブロック');
  });
});
