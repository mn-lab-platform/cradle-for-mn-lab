/**
 * magnustools Vue ES6 component library – barrel export.
 *
 * Import individual components by name, or import everything and register
 * them all at once:
 *
 *   // Individual import
 *   import WdLink from './vue_es6/wd-link.js';
 *   Vue.component('wd-link', WdLink);
 *
 *   // Register all at once
 *   import { registerAll } from './vue_es6/index.js';
 *   registerAll(Vue);
 *
 * Shared state (wd, widar, tt) lives in state.js:
 *   import { setWd, setTt } from './vue_es6/state.js';
 *   setWd(new WikiData());
 *   setTt(new ToolTranslation({ tool: 'my-tool', fallback: 'en' }));
 *
 * ToolTranslation can also be initialised via the helper:
 *   import { initToolTranslate } from './vue_es6/tool-translate.js';
 *   initToolTranslate();   // auto-detects tool name from URL
 */

export { state, setWd, setWidar, setTt, setWidarApiUrl } from './state.js';
export { initToolTranslate, guessToolname } from './tool-translate.js';

export { default as Autodesc }          from './autodesc.js';
export { default as CommonsThumbnail }  from './commons-thumbnail.js';
export { default as MapPreview }        from './map-preview.js';
export { default as MastodonButton }    from './mastodon-button.js';
export { default as Publication }       from './publication.js';
export { default as ToolNavbar }        from './tool-navbar.js';
export { default as TypeaheadSearch }   from './typeahead-search.js';
export { default as ValueValidator }    from './value-validator.js';
export { default as WdDate }            from './wd-date.js';
export { default as WdLink, WdDesc }    from './wd-link.js';
export { default as Widar }             from './widar.js';
export {
    default as WikidataMap,
    MapSource,
    MapSourceMnM,
    MapSourceCommons,
    MapSourceWikidata,
    MapSourceFlickr,
} from './wikidatamap.js';

/**
 * Register every component with a Vue instance (or Vue itself).
 *
 * @param {Object} VueInstance – Vue constructor or a local Vue instance
 */
export function registerAll(VueInstance) {
    const components = {
        'autodesc':          () => import('./autodesc.js').then(m => m.default),
        'commons-thumbnail': () => import('./commons-thumbnail.js').then(m => m.default),
        'map-preview':       () => import('./map-preview.js').then(m => m.default),
        'mastodon-button':   () => import('./mastodon-button.js').then(m => m.default),
        'publication':       () => import('./publication.js').then(m => m.default),
        'tool-navbar':       () => import('./tool-navbar.js').then(m => m.default),
        'typeahead-search':  () => import('./typeahead-search.js').then(m => m.default),
        'value-validator':   () => import('./value-validator.js').then(m => m.default),
        'wd-date':           () => import('./wd-date.js').then(m => m.default),
        'wd-link':           () => import('./wd-link.js').then(m => m.default),
        'wd-desc':           () => import('./wd-link.js').then(m => m.WdDesc),
        'widar':             () => import('./widar.js').then(m => m.default),
        'wikidata-map':      () => import('./wikidatamap.js').then(m => m.default),
    };
    for (const [name, loader] of Object.entries(components)) {
        VueInstance.component(name, (resolve) => loader().then(resolve));
    }
}
