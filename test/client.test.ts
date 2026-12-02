import { describe, expect, it } from 'vitest';

import { MosaicaryError, createClient, creditOf, fileOf, type Build, type Skin } from '../src/index.js';
import { MOJANG_SKINS, MojangError, wearSkin } from '../src/skin/index.js';

/**
 * What the client sends and how it reads what comes back, against a stand-in for the site.
 * That proves the client says what it means to; whether the site answers as described is
 * `live.test.ts`, against the site itself.
 */
function standIn(answer: (url: URL, init?: RequestInit) => Response) {
  const asked: { url: URL; init?: RequestInit }[] = [];
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    asked.push({ url, init });
    return answer(url, init);
  }) as typeof globalThis.fetch;
  return { fetch, asked };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const skin = {
  id: 'AbCdEf123456',
  name: 'Blue hoodie',
  png: 'https://mosaicary.com/api/skins/AbCdEf123456.png',
  page: 'https://mosaicary.com/models/AbCdEf123456',
  author: null,
  publisher: { name: 'MopicMP', page: 'https://mosaicary.com/u/x' },
  arms: 'slim',
  hd: false,
} as unknown as Skin;

describe('asking', () => {
  it('writes a list query the way the API reads it', async () => {
    const { fetch, asked } = standIn(() => json({ skins: [], page: 2, per: 10, total: 0, pages: 0 }));
    const client = createClient({ fetch });
    const page = await client.skins.list({ q: 'blue hoodie', arms: 'slim', size: '64', tags: ['hoodie', 'blue'], allTags: true, eyes: true, page: 2, per: 10 });
    const said = asked[0]!.url;
    expect(said.origin + said.pathname).toBe('https://mosaicary.com/api/skins');
    expect(Object.fromEntries(said.searchParams)).toEqual({ q: 'blue hoodie', arms: 'slim', size: '64', tag: 'hoodie,blue', tags: 'all', eyes: '1', page: '2', per: '10' });
    expect(page).toEqual({ items: [], page: 2, per: 10, total: 0, pages: 0, next: null });
  });

  it('leaves out what was not asked, and reads each kind from its own field', async () => {
    const { fetch, asked } = standIn((url) =>
      json(url.pathname === '/api/builds' ? { builds: [{ id: 'b' }], page: 1, per: 48, total: 1, pages: 1 } : { models: [{ id: 'm' }], page: 1, per: 48, total: 1, pages: 1 }),
    );
    const client = createClient({ fetch, origin: 'http://localhost:8787/' });
    expect((await client.builds.list({ format: 'litematica', eyes: undefined } as never)).items).toEqual([{ id: 'b' }]);
    expect((await client.models.list({ animated: false })).items).toEqual([{ id: 'm' }]);
    expect(asked[0]!.url.toString()).toBe('http://localhost:8787/api/builds?format=litematica');
    expect(asked[1]!.url.toString()).toBe('http://localhost:8787/api/bbmodels');
  });

  it('sends a developer key as a bearer token, and only when given', async () => {
    const { fetch, asked } = standIn(() => json({ id: 'AbCdEf123456' }));
    await createClient({ fetch, key: 'mosd_test' }).skins.get('AbCdEf123456');
    await createClient({ fetch }).skins.get('AbCdEf123456');
    expect(new Headers(asked[0]!.init?.headers).get('authorization')).toBe('Bearer mosd_test');
    expect(new Headers(asked[1]!.init?.headers).get('authorization')).toBeNull();
  });

  it('names itself outside a browser, as the program using it when told, since the site refuses files to an HTTP library’s default name', async () => {
    const { fetch, asked } = standIn(() => json({ id: 'AbCdEf123456' }));
    await createClient({ fetch }).skins.get('AbCdEf123456');
    await createClient({ fetch, agent: 'SomeLauncher/1.2' }).skins.get('AbCdEf123456');
    expect(new Headers(asked[0]!.init?.headers).get('user-agent')).toMatch(/^mosaicary-kit\//);
    expect(new Headers(asked[1]!.init?.headers).get('user-agent')).toBe('SomeLauncher/1.2');
  });

  it('does not send an id that is no id to the site', async () => {
    const { fetch, asked } = standIn(() => json({}));
    expect(() => createClient({ fetch }).skins.get('../admin')).toThrow(MosaicaryError);
    expect(asked).toHaveLength(0);
  });
});

describe('refusals', () => {
  it('carry the status, the code and the wait', async () => {
    const { fetch } = standIn(() => json({ no: 'files_today', error: 'fifty files a day' }, 429, { 'retry-after': '3600' }));
    const refused = await createClient({ fetch }).file(skin).catch((why: unknown) => why);
    expect(refused).toBeInstanceOf(MosaicaryError);
    expect(refused).toMatchObject({ status: 429, code: 'files_today', message: 'fifty files a day', retryAfter: 3600 });
  });

  it('stay readable when the answer is not JSON', async () => {
    const { fetch } = standIn(() => new Response('<html>bad gateway</html>', { status: 502, statusText: 'Bad Gateway' }));
    await expect(createClient({ fetch }).skins.get('AbCdEf123456')).rejects.toMatchObject({ status: 502, code: 'http_502' });
  });
});

describe('files and credit', () => {
  it('marks a file that is only shown, so the site does not count it', () => {
    expect(fileOf(skin)).toBe('https://mosaicary.com/api/skins/AbCdEf123456.png');
    expect(fileOf(skin, { view: true })).toBe('https://mosaicary.com/api/skins/AbCdEf123456.png?for=view');
    const build = { file: 'https://mosaicary.com/api/models/x/file?v=2' } as Build;
    expect(fileOf(build, { view: true })).toBe('https://mosaicary.com/api/models/x/file?v=2&for=view');
  });

  it('credits the author, or without one the publisher, linked to the item’s page', () => {
    expect(creditOf(skin)).toEqual({ name: 'MopicMP', href: skin.page });
    expect(creditOf({ ...skin, author: { name: 'Someone', url: null } })).toEqual({ name: 'Someone', href: skin.page });
  });

  it('names the player a found skin was seen on, never the site’s own account', () => {
    const found = { ...skin, found: true, wearer: 'SpacedSix', publisher: { name: 'Mosaicary Skins', page: 'https://mosaicary.com/u/MosaicarySkn' } } as Skin;
    expect(creditOf(found)).toEqual({ name: 'SpacedSix', href: skin.page });
    expect(creditOf({ ...found, wearer: null })).toBeNull();
  });

  it('takes the name the site gives in `by` when there is one', () => {
    expect(creditOf({ ...skin, by: 'Painter' })).toEqual({ name: 'Painter', href: skin.page });
    expect(creditOf({ ...skin, found: true, by: null })).toBeNull();
  });
});

describe('putting a skin on', () => {
  it('uploads the file as Mojang asks, with the variant and the token', async () => {
    const { fetch, asked } = standIn(() => json({ id: 'uuid', name: 'Player' }));
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47]);
    expect(await wearSkin({ accessToken: 'token', png, arms: 'slim', fetch })).toEqual({ id: 'uuid', name: 'Player' });
    const { url, init } = asked[0]!;
    expect(url.toString()).toBe(MOJANG_SKINS);
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token');
    const form = init?.body as FormData;
    expect(form.get('variant')).toBe('slim');
    const file = form.get('file') as File;
    expect(file.type).toBe('image/png');
    expect([...new Uint8Array(await file.arrayBuffer())]).toEqual([...png]);
  });

  it('reads Mojang’s refusal, and the firewall’s page too', async () => {
    const said = standIn(() => json({ errorMessage: 'Invalid image' }, 400));
    await expect(wearSkin({ accessToken: 't', png: new Uint8Array(), arms: 'classic', fetch: said.fetch })).rejects.toMatchObject({ status: 400, message: 'Invalid image' });
    const wall = standIn(() => new Response('<html>The request is blocked</html>', { status: 403 }));
    await expect(wearSkin({ accessToken: 't', png: new Uint8Array(), arms: 'classic', fetch: wall.fetch })).rejects.toBeInstanceOf(MojangError);
  });
});
