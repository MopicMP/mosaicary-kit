# mosaicary

Building blocks for putting [mosaicary.com](https://mosaicary.com) into a launcher, a mod's web
panel or a site: Minecraft skins, Blockbench models and builds (Axiom, Litematica, WorldEdit).

- **Catalogue blocks**: tabs, search, filters, cards, a found count, a credit link. Put each where
  it fits your layout; blocks with the same name work as one catalogue. Or all of them at once.
- **3D viewers**: a skin standing or walking, a build with the game's own blocks, turned by dragging.
- **Skin tools**: a skin's figure as on the site's cards, which arms it is drawn for, whether the game
  shows it otherwise than drawn (see-through places), putting it on a player through Mojang.
- **Build tools**: Axiom, Litematica and WorldEdit read, written and turned into one another, as code
  or as a drop-a-file block; an installer for the game's block textures the 3D view needs.
- **A client** for the open API, typed.

What it looks like: the blocks are mosaicary.com's own, so [the site](https://mosaicary.com) is the
live example. Every colour is a CSS custom property you can set to fit your own look; React and Vue
have their own entry points, and the controls speak the site's fourteen languages.

```sh
npm install mosaicary
```

Until the package reaches npm, install it from the [GitHub release](https://github.com/MopicMP/mosaicary-kit/releases/tag/v0.1.0):

```sh
curl -LO https://github.com/MopicMP/mosaicary-kit/releases/download/v0.1.0/mosaicary-0.1.0.tgz
npm install ./mosaicary-0.1.0.tgz
```

The documentation, with live examples, is at [mosaicary.com/kit](https://mosaicary.com/kit). The API
is described at [mosaicary.com/developers](https://mosaicary.com/developers): open, no key, any origin.

## Credit, and a link

Wherever a skin, a model or a build is shown, name its author (or, without one, its publisher) and
link the name to its page; a catalogue of your own made from these links to
[mosaicary.com](https://mosaicary.com). These are the
[API's conditions](https://mosaicary.com/developers#credit). The cards do the first by themselves, and
`<mosaicary-credit>` is the second, ready to place; `creditOf(item)` gives both for your own drawing.

## The catalogue

```html
<script type="module">import 'mosaicary/catalog/define';</script>

<!-- All at once, as the site lays it out -->
<mosaicary-catalog kinds="skins,builds" size="64"></mosaicary-catalog>

<!-- Or block by block, wherever they fit: these four are one catalogue -->
<mosaicary-search></mosaicary-search>
<mosaicary-filters groups="arms,category" bare></mosaicary-filters>
<mosaicary-cards></mosaicary-cards>
<mosaicary-credit></mosaicary-credit>
```

| Block | What it is |
| ----- | ---------- |
| `<mosaicary-tabs>` | skins, models, builds |
| `<mosaicary-search>` | the search box |
| `<mosaicary-filters>` | the filter panel; `groups` picks some of `arms`, `format`, `animations`, `category`, `order`, `tags`; `bare` leaves out its head and count |
| `<mosaicary-cards>` | the cards, the next page asked for by itself as they are scrolled |
| `<mosaicary-found>` | how many were found |
| `<mosaicary-credit>` | the link to mosaicary.com |
| `<mosaicary-card>` | one card for an item you have: `card.item = skin` |
| `<mosaicary-skin-preview>` | a skin's figure as on the site's cards: `src` and `arms`, or `preview.skin = skin` |
| `<mosaicary-build-converter>` | a build into the format a player builds with: a file dropped or chosen, or `converter.build = build` |

Blocks with the same `catalogue` attribute (`main` when left out) are one catalogue. The first to say
them settles `kinds`, `size` (`64`: only skins Mojang accepts) and `origin`; each takes `lang` (all 14 site languages; the page's otherwise).
Use `element.words` to replace labels or add another language.

A card picked is announced as `mosaicary-pick`, `{ kind, item, sheet }`, which bubbles through the
page; what to do with it is yours. `kind` tells the item's type to TypeScript: after
`if (detail.kind === 'skins')`, `detail.item` is a `Skin`. The picked card is shown as chosen;
`preventDefault()` on the event keeps it from being. `selected="<id>"` on `<mosaicary-cards>` or
`<mosaicary-catalog>` marks a card as chosen from outside, such as the skin a player has on.

A page that does not come is said in the visitor's language with a button to try again, and
announced as `mosaicary-error` with the API's `status`, `code` and `retryAfter` (`null` for a network
failure), for an application that reports it its own way.

To draw everything yourself, use the state the blocks share:

```js
import { catalogueNamed } from 'mosaicary/catalog';

const shelf = catalogueNamed('main');
shelf.addEventListener('items', ({ detail }) => draw(detail.items));
shelf.addEventListener('state', () => showStatus(shelf.loading, shelf.failure));
shelf.setFilter({ category: 'girls', arms: 'slim' });
shelf.more();  // the next page, when your list reaches its end
shelf.retry(); // a failed page again: at once, or once the API's Retry-After has passed
```

## Customising components

All visual variables inherit from any parent, including through the complete catalogue's
nested blocks. Set them on a wrapper, or override one component. Labels are supplied through
`element.words`; the complete catalogue passes them to its child blocks.

### Light and dark

The elements are dark unless told otherwise. One variable on any parent switches all of them:

```css
.my-mosaicary { --mosaicary-color-scheme: light; }       /* light */
.my-mosaicary { --mosaicary-color-scheme: light dark; }  /* as the visitor's system is */
```

Each colour below still wins over both palettes where you set it. Browsers without CSS
`light-dark()` (before 2024) show the dark palette.

| Variable | Used for |
| -------- | -------- |
| `--mosaicary-accent` | links, chosen buttons, focus |
| `--mosaicary-canvas` | behind the complete catalogue |
| `--mosaicary-panel` | the filter panel |
| `--mosaicary-tile`, `--mosaicary-tile-hot`, `--mosaicary-tile-on` | cards and buttons: at rest, under the pointer, chosen |
| `--mosaicary-text`, `--mosaicary-dim` | text, quieter text |
| `--mosaicary-edge`, `--mosaicary-edge-hover` | borders |
| `--mosaicary-tooltip`, `--mosaicary-overlay` | hints, dimming over a picture |
| `--mosaicary-good`, `--mosaicary-caution`, `--mosaicary-warn` | a done conversion, a skin the game shows otherwise, a failure |
| `--mosaicary-backdrop`, `--mosaicary-backdrop-image` | behind figures and builds |

```css
.my-mosaicary {
  --mosaicary-accent: #4fc3f7;
  --mosaicary-panel: #161a20;
  --mosaicary-text: #eceff1;
  --mosaicary-edge: #2c333d;
  --mosaicary-font-family: system-ui;
  --mosaicary-font-size: 16px;
  --mosaicary-radius: 12px;
  --mosaicary-gap: 16px;
  --mosaicary-card-min-width: 180px;
  --mosaicary-card-columns: repeat(3, minmax(0, 1fr));
  --mosaicary-backdrop: #2c3644;
  --mosaicary-backdrop-image: none;
  --mosaicary-stage-ratio: 16 / 9;
  --mosaicary-control-height: 36px;
  --mosaicary-tag-list-height: 16em;
  --mosaicary-sidebar-width: 18em;
}
```

Every named surface is exposed as a CSS part: `cards`, `card`, `card-top`, `card-name`,
`card-figure`, `card-foot`, `card-get`, `filters`, `filter-tags`, `group-title`, `group-body`,
`tag-picker`, `tag-search`, `tag-options`, `tag-option`, `tag-mode`, `hunt`, `search-input`,
`stage`, `tools`, `tool`, `hint`, `drop`, `choose`, `formats`, `format`, and `card-selected` on the
chosen card, `say` and `retry` where a failure is said. The complete catalogue
forwards its child blocks' parts, so `mosaicary-catalog::part(card)` works too.

```css
mosaicary-catalog::part(card) { border-width: 2px; }
mosaicary-filters::part(tag-options) { max-height: 220px; }
mosaicary-build-converter::part(drop) { padding: 2rem; }
```

The tags filter is a searchable multiple selection (at most ten), with any/all matching.
Skin suggestions come from the tags API; model and build suggestions accumulate from loaded
items, without fetching the complete catalogue. Selected tags remain available after filtering.
Resource attribution and the link to Mosaicary remain required by the API conditions.

## The 3D viewers

```html
<script type="module">import 'mosaicary/viewer/define';</script>

<mosaicary-skin src="https://mosaicary.com/api/skins/9kPQ3TKUhrI8.png?for=view" arms="slim"></mosaicary-skin>
<mosaicary-build src="tree.litematic" blocks="/mosaicary-blocks/"></mosaicary-build>
```

```js
document.querySelector('mosaicary-skin').skin = skin;   // a skin from the API
document.querySelector('mosaicary-build').build = build; // a build from the API
```

mosaicary.com's own stage on three.js: the studio backdrop, drag to turn, the wheel or two fingers to
come closer, the right button to move, a double click back. A skin stands or walks. A build is drawn
with the game's own block models and textures, which this package does not carry: they come from the
installer below. Without them an Axiom blueprint shows the picture Axiom took of it.

`mosaicary/viewer` is apart from the catalogue, so a catalogue alone does not bring three.js along.

Without a height of its own, a viewer's stage is its width times `--mosaicary-stage-ratio` (square by
default) with the buttons below it. Given a height, on the element or by a flex or grid parent, the
stage takes what the buttons leave, so nothing spills over what follows:

```css
mosaicary-skin { height: 360px; }
```

## React

React 18 passes objects to custom elements as text and does not hear their events; React 19 does,
but not always as you would expect. `mosaicary/react` has a component for each element that works
the same in both, typed:

```tsx
import { MosaicaryCatalog } from 'mosaicary/react';
import { MosaicarySkin } from 'mosaicary/react/viewer';

function Wardrobe() {
  const [skin, setSkin] = useState<Skin | null>(null);
  return <>
    <MosaicaryCatalog kinds="skins" size="64" lang={lang} selected={skin?.id}
      onPick={({ detail }) => { if (detail.kind === 'skins') setSkin(detail.item); }} />
    {skin && <MosaicarySkin skin={skin} still style={{ height: 360 }} />}
  </>;
}
```

Importing them registers the elements. A `ref` is the element itself, for `take(file)` on the
converter. `react` is an optional peer dependency: nothing else in the package needs it.

## Vue

Vue passes objects as properties and listens to the elements' events by itself (`:skin="skin"`,
`@mosaicary-pick="picked"`). Tell it which tags are not its components, or it warns about each:

```js
// vite.config.js
import vue from '@vitejs/plugin-vue';
import { isMosaicaryElement } from 'mosaicary/vue';

export default { plugins: [vue({ template: { compilerOptions: { isCustomElement: isMosaicaryElement } } })] };
```

### The game's blocks

```sh
npx mosaicary-blocks --out public/mosaicary-blocks
```

Lays the game's block states, models and textures out in a folder for `<mosaicary-build blocks="…">`:
from the player's own copy of the game when it has the version (`.minecraft/versions`), otherwise from
Mojang's servers, checked against Mojang's hash, as a launcher downloads the game. `--version` (the
latest release by default), `--jar` (a client jar to read), `--minecraft` (where the game is). From
code: `installBlocks({ out })` in `mosaicary/install` (Node). A launcher reading the folder its own way
passes `viewer.blockFiles = { blocks(), texture(path) }`.

These are Mojang's files: serve them to your viewer, do not offer them as a download.

## The client

```js
import { createClient, creditOf, fileOf } from 'mosaicary';

const mosaicary = createClient();
const { items } = await mosaicary.skins.list({ q: 'hoodie', size: '64', arms: 'slim' });
const models = await mosaicary.models.list({ category: 'creatures', animated: true });
const builds = await mosaicary.builds.list({ category: 'vehicles', format: 'axiom_blueprint' });
```

Outside a browser the client names itself (`createClient({ agent: 'SomeLauncher/1.2' })` to name
your program): the site refuses model and build files to the default names of HTTP libraries, which
is what scrapers send. In a browser the browser names itself.

`mosaicary.file(item)` fetches an item's bytes, which the site counts as a download; `{ view: true }`
(or `fileOf(item, { view: true })`) for a file you only show. A refusal throws `MosaicaryError` with
`status`, `code` and `retryAfter`. Ask for the next page when somebody scrolls, not for every page at
once.

## Builds in any format

```js
import { convertBuild, buildFileName } from 'mosaicary/builds';

const litematic = await convertBuild(bytes, 'litematica'); // or 'sponge_schematic', 'axiom_blueprint'
save(buildFileName('Tall tree 14', 'litematica'), litematic); // "Tall tree 14.litematic"
```

Blocks, block states, block entities and entities go across. Litematica 5 to 7 and Sponge 1 to 3 are
read; Litematica 7 and Sponge 3 are written. An Axiom blueprint goes into
`.minecraft/config/axiom/blueprints`, Litematica into `.minecraft/schematics`, WorldEdit into
`config/worldedit/schematics`.

## Skins

```js
import { readSkin, armsOf, paintSkin, wearFromMosaicary } from 'mosaicary/skin';

const sheet = await readSkin(png); // { arms, width, height, hd, legacy, seeThrough, drawing }
const arms = await armsOf(png);    // 'classic' or 'slim', Mojang's `variant`
await wearFromMosaicary(mosaicary, skin, minecraftAccessToken);
```

`arms` is read from the pixels. `seeThrough` is true when the game will show the skin otherwise than
drawn: see-through places in the base layer, which it fills in, or half see-through pixels in the
outer layer, which it draws solid. Putting a skin on runs where the player's access token is (a
launcher's main process): Mojang takes only a file upload, 64 pixels wide.

## Tests

```sh
npm test
MOSAICARY_SAMPLES=path/to/builds npm test      # every .litematic, .schem and .bp there, too
MOSAICARY_JAR=path/to/client.jar npm test      # the block installer, on a jar
MOSAICARY_LIVE=https://mosaicary.com npm test  # against the site (files with ?for=view only)
```

## Languages

Catalogue blocks, the build converter and both 3D viewers include English, Russian,
Chinese, Spanish, Portuguese, German, French, Japanese, Korean, Ukrainian, Turkish,
Polish, Italian and Dutch. Set `lang="de"` on an element, or on any parent (`<html lang>`
will do). An element without a `lang` of its own follows its parents' as it changes, so an
application that switches language without reloading needs nothing more; a viewer keeps its
skin and its camera. Regional tags use the base language; unknown languages use English.
Resource names and author descriptions stay in their original language.

```html
<mosaicary-catalog lang="de"></mosaicary-catalog>
<mosaicary-skin lang="ja" src="skin.png"></mosaicary-skin>
```

Override selected labels with `.words`. Top-level fields fall back to the selected
language. Nested dictionaries are replaced as a whole, so spread the built-in
entries when changing just one:

```js
import { wordsFor } from 'mosaicary/catalog';
const base = wordsFor('de');
catalogue.lang = 'de';
catalogue.words = {
  search: 'Suche in unserem Katalog',
  tabs: { ...base.tabs, skins: 'Unsere Skins' },
};
```

For another language, pass your `CatalogWords` dictionary to each independent
component, or once to `mosaicary-catalog`, which forwards it to its nested blocks.
Count labels are functions: use `Intl.PluralRules` and the language's number format.
Updating `.words` refreshes controls without losing a loaded viewer file.

## Licence

MIT, by [MopicMP](https://github.com/MopicMP) for [mosaicary.com](https://mosaicary.com). The icons are
[Lucide](https://lucide.dev) (ISC, `licenses/lucide.txt`). Each skin, model and build has its own
licence, in its `license` field; the game's blocks are Mojang's.
