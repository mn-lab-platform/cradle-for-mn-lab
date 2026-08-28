# magnustools Vue ES6 Component Library

ES6-module versions of the Vue 2 components that live in `../vue/`.
The originals are **not** modified; this directory is a parallel, import-friendly
alternative that can be consumed with `<script type="module">`.

## Table of Contents

- [Quick Start](#quick-start)
- [Shared State](#shared-state)
- [Registering Components](#registering-components)
- [Runtime Dependencies](#runtime-dependencies)
- [CSS](#css)
- [Component Reference](#component-reference)
  - [autodesc](#autodesc)
  - [commons-thumbnail](#commons-thumbnail)
  - [map-preview](#map-preview)
  - [mastodon-button](#mastodon-button)
  - [publication](#publication)
  - [tool-navbar](#tool-navbar)
  - [tool-translate (utility)](#tool-translate-utility)
  - [typeahead-search](#typeahead-search)
  - [value-validator](#value-validator)
  - [wd-date](#wd-date)
  - [wd-link / wd-desc](#wd-link--wd-desc)
  - [widar](#widar)
  - [wikidata-map](#wikidata-map)
- [Map Source Classes](#map-source-classes)

---

## Quick Start

```html
<!-- 1. Classic <script> dependencies (Vue 2, etc.) -->
<script src="https://tools-static.wmflabs.org/cdnjs/ajax/libs/vue/2.5.13/vue.min.js"></script>
<script src="https://tools-static.wmflabs.org/tooltranslate/tt.js"></script>
<script src="https://tools-static.wmflabs.org/magnustools/resources/js/wikidata.js"></script>

<!-- 2. Component CSS -->
<link rel="stylesheet" href="vue_es6/styles.css">

<!-- 3. Your app -->
<div id="app">
  <tool-navbar></tool-navbar>
  <wd-link item="Q42"></wd-link>
</div>

<script type="module">
import { setWd }            from './vue_es6/state.js';
import { initToolTranslate } from './vue_es6/tool-translate.js';
import { registerAll }       from './vue_es6/index.js';

// Initialise shared state
setWd(new WikiData());
initToolTranslate();          // auto-detects tool name from URL

// Register every component at once
registerAll(Vue);

// Mount
new Vue({ el: '#app' });
</script>
```

You can also import **individual** components instead of using `registerAll`:

```js
import WdLink from './vue_es6/wd-link.js';
Vue.component('wd-link', WdLink);
```

A full working example is in [`demo.html`](demo.html).

---

## Shared State

Global variables that the old `.html` components expected (`wd`, `widar`, `tt`,
`widar_api_url`) are replaced by a single **reactive** state object in
`state.js`.

```js
import { state, setWd, setTt, setWidar, setWidarApiUrl } from './vue_es6/state.js';
```

| Setter              | Sets            | When to call                                           |
|---------------------|-----------------|--------------------------------------------------------|
| `setWd(instance)`   | `state.wd`      | Once, before mounting — pass your `WikiData` instance  |
| `setTt(instance)`   | `state.tt`      | Once — or use `initToolTranslate()` from `tool-translate.js` |
| `setWidar(instance)`| `state.widar`   | Called automatically by the `<widar>` component on `created` |
| `setWidarApiUrl(u)` | `state.widar_api_url` | Optional — override the Widar API endpoint       |

The object is wrapped in `Vue.observable()` so that components react when a
value is changed after the app has started.

---

## Registering Components

**All at once** (lazy-loaded):

```js
import { registerAll } from './vue_es6/index.js';
registerAll(Vue);
```

**Cherry-pick** (smaller footprint):

```js
import WdDate           from './vue_es6/wd-date.js';
import { WdLink, WdDesc } from './vue_es6/wd-link.js';

Vue.component('wd-date', WdDate);
Vue.component('wd-link', WdLink);
Vue.component('wd-desc', WdDesc);
```

---

## Runtime Dependencies

These must be loaded as classic `<script>` tags **before** the ES6 modules:

| Library               | Required by                                                  |
|-----------------------|--------------------------------------------------------------|
| Vue 2.x               | All components                                               |
| `wikidata.js`         | `wd-link`, `wd-desc`, `publication`, `typeahead-search`, `value-validator` |
| `tt.js` (ToolTranslate)| `tool-translate`, `tool-navbar`, and any component that shows translated text |
| Bootstrap 4 CSS + JS  | `tool-navbar`, `value-validator`, `typeahead-search`         |
| Leaflet 1.x CSS + JS  | `map-preview`, `wikidata-map` (auto-loaded by `wikidata-map` if missing) |

---

## CSS

All styles that were previously inlined inside the `.html` files are collected
in **`styles.css`**.  Include it once:

```html
<link rel="stylesheet" href="vue_es6/styles.css">
```

Provides classes for: `.autodesc_result_text`, `.autodesc_manual_text`,
`.typeahead_search_results*`, `.value_validator`, `.language_validator`,
`.wikidatamap_note`.

---

## Component Reference

### autodesc

Fetches and displays an automatic Wikidata description from
`autodesc.toolforge.org`.  Results are cached at the module level.

**Import:** `import Autodesc from './vue_es6/autodesc.js'`

| Prop        | Type    | Description                                       |
|-------------|---------|---------------------------------------------------|
| `item`      | String  | Wikidata item ID, e.g. `"Q42"`                    |
| `mode`      | String  | `"short"` (default) or `"long"`                   |
| `language`  | String  | BCP-47 language code; falls back to `state.tt.language` |
| `add_manual`| Boolean | Also show the manual description                  |
| `highlight` | Boolean | *(reserved)* highlight missing translations        |

```html
<autodesc item="Q42" mode="short" language="en"></autodesc>
<autodesc item="Q42" mode="long" :add_manual="true"></autodesc>
```

---

### commons-thumbnail

Displays a Wikimedia Commons file as an image, audio player, or video player
depending on the file's media type.

**Import:** `import CommonsThumbnail from './vue_es6/commons-thumbnail.js'`

| Prop            | Type    | Description                                     |
|-----------------|---------|--------------------------------------------------|
| `filename`      | String  | Commons filename without the `File:` prefix      |
| `width`         | Number  | Thumbnail width in px                            |
| `height`        | Number  | Thumbnail height (defaults to `width`)           |
| `api`           | String  | Override the Commons API URL                     |
| `nolink`        | Boolean | Render image without a wrapping link             |
| `videothumbnail`| Boolean | Render video files as a static thumbnail         |
| `loading`       | String  | Native `<img>` `loading` attribute (`"lazy"` / `"eager"`) |

```html
<commons-thumbnail filename="Example.jpg" :width="200"></commons-thumbnail>
<commons-thumbnail filename="Song.ogg" :width="300"></commons-thumbnail>
```

---

### map-preview

Renders a simple Leaflet map centred on a coordinate.  Leaflet (and its CSS)
must be loaded before this component is mounted.

**Import:** `import MapPreview from './vue_es6/map-preview.js'`

| Prop   | Type          | Description         |
|--------|---------------|---------------------|
| `lat`  | Number/String | Latitude            |
| `lon`  | Number/String | Longitude           |
| `zoom` | Number/String | Initial zoom level  |

```html
<map-preview lat="51.5" lon="-0.1" zoom="13"></map-preview>
```

---

### mastodon-button

Share a message + URL to a user-chosen Mastodon instance.  The last-used
instance is persisted in `localStorage`.

**Import:** `import MastodonButton from './vue_es6/mastodon-button.js'`

| Prop      | Type   | Description                        |
|-----------|--------|------------------------------------|
| `message` | String | Text to share                      |
| `target`  | String | URL appended after the message     |

```html
<mastodon-button message="Check this out!" target="https://example.org"></mastodon-button>
```

---

### publication

Displays a Wikidata publication with authors, journal, volume, issue, pages,
and date.  **Requires `state.wd`.**

Uses properties: P50 (author), P2093 (author name string), P1545 (series
ordinal), P1433 (published in), P478 (volume), P433 (issue), P304 (pages),
P577 (publication date), P698 (PubMed ID), P356 (DOI).

**Import:** `import Publication from './vue_es6/publication.js'`

| Prop          | Type   | Description                                   |
|---------------|--------|-----------------------------------------------|
| `item`        | String | Wikidata item ID of the publication           |
| `num_authors` | Number | Max authors before "et al." (default `2`)     |

```html
<publication item="Q21972555" num_authors="3"></publication>
```

---

### tool-navbar

Bootstrap 4 navbar with a tool-name link, a ToolTranslate language-switcher
dropdown, and named slots for extra items.  **Requires `state.tt`.**

**Import:** `import ToolNavbar from './vue_es6/tool-navbar.js'`

| Slot    | Description                                |
|---------|--------------------------------------------|
| `left`  | Additional `<li>` nav items on the left    |
| `right` | Content on the right side of the navbar    |

```html
<tool-navbar>
  <template #left>
    <li class="nav-item"><a class="nav-link" href="#/about">About</a></li>
  </template>
  <template #right>
    <span class="navbar-text">v1.0</span>
  </template>
</tool-navbar>
```

---

### tool-translate (utility)

**Not a Vue component.**  A helper function that creates a `ToolTranslation`
instance and stores it in `state.tt`.

**Import:** `import { initToolTranslate, guessToolname } from './vue_es6/tool-translate.js'`

```js
// Auto-detect tool name from URL path
initToolTranslate();

// Explicit tool name + options
initToolTranslate('my-tool', { highlight_missing: false });

// Just read the auto-detected name
const name = guessToolname();
```

---

### typeahead-search

Live Wikidata entity or full-text search with keyboard navigation (arrow keys,
Enter, Escape).  **Requires `state.wd`**, optionally `state.tt` for language.

**Import:** `import TypeaheadSearch from './vue_es6/typeahead-search.js'`

| Prop              | Type    | Description                                      |
|-------------------|---------|--------------------------------------------------|
| `type`            | String  | `"item"` (default) or `"property"`               |
| `fulltext`        | Boolean | Use Wikidata full-text search                    |
| `initial`         | String  | Pre-fill the query box (triggers a search)       |
| `language`        | String  | Language code; falls back to `state.tt.language`  |
| `limit`           | Number  | Max results (default `10`)                       |
| `noinitialsearch` | Boolean | Pre-fill without triggering a search             |
| `initial_q`       | String  | Pre-select an entity by QID (loads its label)    |
| `nofocus`         | Boolean | Don't auto-focus the input on mount              |

| Event    | Payload  | Description                    |
|----------|----------|--------------------------------|
| `setq`   | `String` | Entity ID selected by the user |
| `cancel` | —        | Escape key pressed             |

```html
<typeahead-search type="item" @setq="onSelect" @cancel="onCancel"></typeahead-search>
<typeahead-search type="property" :fulltext="true" :limit="20"></typeahead-search>
<typeahead-search initial_q="Q42" nofocus></typeahead-search>
```

---

### value-validator

Editable input that validates a value for a given Wikidata property based on
its datatype and format constraints.  **Requires `state.wd`**, optionally
`state.tt`.

Supported datatypes: `external-id`, `commonsMedia`, `P373` (Commons category),
`string`, `monolingualtext`, `time`, `globe-coordinate`.

**Import:** `import ValueValidator from './vue_es6/value-validator.js'`

| Prop            | Type    | Description                                    |
|-----------------|---------|------------------------------------------------|
| `prop`          | String  | Property ID, e.g. `"P31"`                      |
| `init`          | String  | Initial string value                           |
| `buttons`       | Boolean | Show ✔/✘ action buttons                       |
| `snak`          | Object  | Pre-fill from an existing snak                 |
| `hide_property` | Boolean | Hide the property link on invalid input        |

| Event      | Payload                                      | Description             |
|------------|----------------------------------------------|-------------------------|
| `setvalue` | `{ is_valid, string_value, statement }`       | On each keystroke       |
| `enter`    | `{ is_valid, string_value, statement }`       | On Enter key            |
| `cancel`   | —                                            | On Escape key           |

```html
<value-validator prop="P213" @enter="onSave" @cancel="onCancel"></value-validator>
<value-validator prop="P373" init="Cats" :buttons="true"></value-validator>
```

---

### wd-date

Formats a Wikidata time datavalue by precision level.

**Import:** `import WdDate from './vue_es6/wd-date.js'`

| Prop | Type   | Description                                              |
|------|--------|----------------------------------------------------------|
| `tv` | Object | Wikidata time value with `time` and `precision` fields   |

Precision mapping: `11` = day, `10` = month, `9` = year, `8` = decade,
`7` = century.

```html
<wd-date :tv="{ time: '+1952-03-11T00:00:00Z', precision: 11 }"></wd-date>
<!-- renders: 1952-03-11 -->

<wd-date :tv="{ time: '+1952-01-01T00:00:00Z', precision: 9 }"></wd-date>
<!-- renders: 1952 -->
```

---

### wd-link / wd-desc

Two components exported from the same module.

**Import:**

```js
import WdLink from './vue_es6/wd-link.js';             // default = WdLink
import { WdLink, WdDesc } from './vue_es6/wd-link.js'; // named exports
```

#### `<wd-link>`

Renders a link to a Wikidata entity, loading the label via the WikiData
batch API.  Creates its own internal `WikiData` instance if neither the `wd`
prop nor `state.wd` is provided.

| Prop          | Type    | Description                                      |
|---------------|---------|--------------------------------------------------|
| `item`        | String  | Entity ID (`"Q42"`, `"P31"`, `"L123"`)           |
| `wd`          | Object  | WikiData instance (optional override)            |
| `label`       | String  | Fixed label text (skips API lookup)              |
| `as_text`     | Boolean | Render as plain text, not a link                 |
| `smallq`      | Boolean | Append the item ID in brackets                   |
| `language`    | String  | Language code for label lookup                   |
| `string_prop` | String  | Property ID; shows that property's string value  |

```html
<wd-link item="Q42"></wd-link>
<wd-link item="Q42" as_text="1" language="de"></wd-link>
<wd-link item="P31" smallq="1"></wd-link>
```

#### `<wd-desc>`

Renders a Wikidata entity description, with optional autodesc fallback.

| Prop                | Type    | Description                                    |
|---------------------|---------|------------------------------------------------|
| `item`              | String  | Entity ID                                      |
| `wd`                | Object  | WikiData instance (optional override)          |
| `language`          | String  | Language code                                  |
| `mode`              | String  | `"long"` enables long autodesc mode            |
| `autodesc_fallback` | Boolean | Show autodesc when manual description is empty |
| `autodesc_first`    | Boolean | Show autodesc by default (toggle available)    |

```html
<wd-desc item="Q42" autodesc_fallback="1"></wd-desc>
<wd-desc item="Q42" autodesc_first="1" mode="long"></wd-desc>
```

---

### widar

Manages Wikidata OAuth login state and provides helper methods for making
authenticated Wikidata edits via the Widar proxy.

On `created`, the component registers itself as `state.widar` so that other
components (e.g. `wikidata-map`) can call its methods.

**Import:** `import Widar from './vue_es6/widar.js'`

| Slot        | Description                             |
|-------------|-----------------------------------------|
| `loggedin`  | Shown when the user is logged in        |
| `loggedout` | Shown when not logged in                |

**Public API** (accessible via `state.widar`):

| Method                              | Returns         | Description                                  |
|-------------------------------------|-----------------|----------------------------------------------|
| `run(params, callback, retries?)`   | —               | Send an authenticated request to Widar       |
| `newClaimDate(prop, dateStr)`       | Claim object    | Build a time claim (`"2024-03-11"`, `"2024-03"`, `"2024"`) |
| `newClaimEntity(prop, targetQ)`     | Claim object    | Build a wikibase-entityid claim              |
| `newClaimString(prop, text)`        | Claim object    | Build a string claim                         |
| `runWBEditEntity(q, data, summary, hashtag, cb)` | — | Generic `wbeditentity` call                  |
| `addClaimToItem(q, claim, summary, hashtag, cb)`  | — | Convenience: add one claim                   |
| `setLabel(q, lang, label, summary, hashtag, cb)`  | — | Set a label                                  |
| `setDescription(q, lang, desc, summary, hashtag, cb)` | — | Set a description                        |
| `getUserName()`                     | String          | Logged-in username                           |

```html
<widar></widar>

<!-- custom slot content -->
<widar>
  <template #loggedin>Welcome!</template>
  <template #loggedout><a href="/widar/">Please log in</a></template>
</widar>
```

```js
// Making an edit from another component or from app code:
state.widar.run(
  { action: 'set_string', id: 'Q42', prop: 'P123', text: 'value', summary: 'Adding claim' },
  (d) => console.log('Done', d)
);
```

---

### wikidata-map

Complex Leaflet map that plots entries from one or more data sources, with
interactive popups, action buttons, and dynamic loading on pan/zoom.

**Import:**

```js
import WikidataMap from './vue_es6/wikidatamap.js';
import { MapSourceWikidata, MapSourceCommons } from './vue_es6/wikidatamap.js';
```

| Prop      | Type   | Description                                                    |
|-----------|--------|----------------------------------------------------------------|
| `mapdata` | Object | `{ sources: { id: MapSource, … }, layers: [ LayerDef, … ] }`  |
| `entry`   | Object | `{ source: sourceId, id: entryId }` — focus the map here      |

**LayerDef** shape:

```js
{
  source: 'sourceId',        // key into mapdata.sources
  name: 'Layer Name',       // display name in the layer control
  color: '#ff0000',         // marker colour
  radius: 10,               // marker radius (default 10)
  weight: 1,                // marker border weight (default 1)
  visible_from_start: true, // add to map immediately
  filter_entry: (e) => true // optional filter function
}
```

| Event                | Payload                         |
|----------------------|---------------------------------|
| `open-marker`        | `{ layer, entry }`              |
| `double-click-marker`| `{ layer, entry, entry_num }`   |

```html
<wikidata-map :mapdata="mapdata" :entry="focusedEntry"
    @open-marker="onOpen">
</wikidata-map>
```

```js
// Minimal setup with a Wikidata SPARQL source:
const wd_source = new MapSourceWikidata();
wd_source.language = 'en';

const mapdata = {
  sources: { wd: wd_source },
  layers: [{
    source: 'wd',
    name: 'Wikidata',
    color: 'blue',
    visible_from_start: true,
  }],
};
```

---

## Map Source Classes

All map source classes extend the `MapSource` base class.  They are exported
from `wikidatamap.js`.

```js
import {
  MapSource,
  MapSourceMnM,
  MapSourceCommons,
  MapSourceWikidata,
  MapSourceFlickr,
} from './vue_es6/wikidatamap.js';
```

### MapSource (base class)

Override these methods in a custom subclass:

| Method                           | Description                                      |
|----------------------------------|--------------------------------------------------|
| `load_all(callback)`            | Load all entries into `this.cache`               |
| `mapHasChanged(data, callback)` | Called on pan/zoom; reload visible entries        |
| `iterate_all()`                 | Generator; yields all cached entries             |
| `getEntry(id)`                  | Return a single cached entry by ID               |

### MapSourceMnM

```js
const source = new MapSourceMnM(catalog_id);
source.fixed_entries = [...];  // optional: pre-loaded entries (skip API call)
```

Built-in actions: `match_to_item`, `confirm_match`, `remove_match`,
`create_new_item`.

### MapSourceCommons

```js
const source = new MapSourceCommons();
source.thumb_size = 200;   // thumbnail size in px
source.min_zoom   = 10;    // don't query below this zoom level
source.max_results = 500;  // Commons API limit
```

Loads geolocated files dynamically on pan/zoom.

### MapSourceWikidata

```js
const source = new MapSourceWikidata();
source.language      = 'en';
source.sparql_limit  = 5000;
source.min_zoom      = 10;
source.fixed_item_ids = ['Q42', 'Q64'];  // optional: query specific items
```

Built-in action: `add_image` (prompts for a Commons filename).

### MapSourceFlickr

```js
const source = new MapSourceFlickr('your-flickr-api-key');
source.min_zoom    = 10;
source.max_results = 250;
```

Built-in action: `upload2commons` (opens Flickr2Commons in a new tab).
