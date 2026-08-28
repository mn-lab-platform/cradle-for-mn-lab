/**
 * Shared reactive state for magnustools Vue components.
 *
 * Usage:
 *   import { state, setWd, setWidar, setTt } from './state.js';
 *
 * Before mounting your app, call the setters for any globals you have:
 *   import WikiData from 'https://…/wikidata.js';
 *   setWd(new WikiData());
 *   setTt(new ToolTranslation({ tool: 'mytool', fallback: 'en' }));
 *
 * Optionally register fallback API URLs (used automatically after any error):
 *   setWikidataApiUrlFallback('https://www.wikidata.org/w/api.php');
 *   setCommonsApiUrlFallback('https://commons.wikimedia.org/w/api.php');
 *
 * Set a tool name to identify your app in the Api-User-Agent header:
 *   setToolName('my-tool/1.0');
 *
 * Components read from `state.wd`, `state.widar`, `state.tt` etc.
 * Because the object is Vue.observable, templates will react when you call
 * a setter after the app has started.
 */

// Vue must be available as a global (loaded before this module) when using
// Vue 2 without a build step.  In a bundled environment you can replace
// `Vue.observable` with a Vuex store or Pinia store.
const _raw = {
    wd: null,       // WikiData instance
    widar: null,    // widar component instance (set by the <widar> component itself)
    tt: null,       // ToolTranslation instance
    widar_api_url: null, // optional override for the widar API endpoint
    commons_api_url: null, // optional override for the Commons API endpoint
    wikidata_api_url: null, // optional override for the Wikidata API endpoint
};

// Vue.observable makes the object reactive so that components re-render
// when the values are replaced.
export const state = typeof Vue !== 'undefined'
    ? Vue.observable(_raw)
    : _raw; // fallback for unit-test / non-Vue environments

export function setWd(instance)          { state.wd = instance; }
export function setWidar(instance)       { state.widar = instance; }
export function setTt(instance)          { state.tt = instance; }
export function setWidarApiUrl(url)      { state.widar_api_url = url; }
export function setCommonsApiUrl(url)    { state.commons_api_url = url; }
export function setWikidataApiUrl(url)   { state.wikidata_api_url = url; }

// Tool name — sent as Api-User-Agent header per Wikimedia policy.
let _tool_name = null;
export function setToolName(name) { _tool_name = name; }
export function toolName()       { return _tool_name; }

// Fallback API URLs — used automatically after any HTTP error on the primary URL.
let _wikidata_fallback_url = null;
let _commons_fallback_url = null;
let _wikidata_fallback_active = false;
let _commons_fallback_active = false;

export function setWikidataApiUrlFallback(url) { _wikidata_fallback_url = url; }
export function setCommonsApiUrlFallback(url)  { _commons_fallback_url = url; }

// Default API URLs — use state overrides when set; use fallback after 429.
export function wikidataApiUrl() {
    if (_wikidata_fallback_active && _wikidata_fallback_url) return _wikidata_fallback_url;
    return state.wikidata_api_url || 'https://www.wikidata.org/w/api.php';
}
export function commonsApiUrl() {
    if (_commons_fallback_active && _commons_fallback_url) return _commons_fallback_url;
    return state.commons_api_url  || 'https://commons.wikimedia.org/w/api.php';
}

/**
 * Called by api-request.js when any HTTP error is received on `url`.
 * If `url` matches a primary API URL and a fallback is registered, activates
 * the fallback and returns the fallback URL to use for the retry.
 * Returns the original `url` if no fallback applies (or already on fallback).
 */
export function getFallbackUrl(url) {
    const wdPrimary = state.wikidata_api_url || 'https://www.wikidata.org/w/api.php';
    if (url === wdPrimary && _wikidata_fallback_url) {
        _wikidata_fallback_active = true;
        return _wikidata_fallback_url;
    }
    const commonsPrimary = state.commons_api_url || 'https://commons.wikimedia.org/w/api.php';
    if (url === commonsPrimary && _commons_fallback_url) {
        _commons_fallback_active = true;
        return _commons_fallback_url;
    }
    return url;
}

/**
 * Vue mixin that calls state.tt.updateInterface(this.$el) in mounted/updated.
 * Use: mixins: [ttMixin]
 */
export const ttMixin = {
    mounted()  { if (state.tt && this.$el instanceof Element) state.tt.updateInterface(this.$el); },
    updated()  { if (state.tt && this.$el instanceof Element) state.tt.updateInterface(this.$el); },
};
