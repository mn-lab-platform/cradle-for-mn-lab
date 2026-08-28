/**
 * <autodesc> component – fetches and displays automatic Wikidata descriptions
 * from autodesc.toolforge.org.
 *
 * Props:
 *   item        {String}  – Wikidata item ID, e.g. "Q42"
 *   mode        {String}  – "short" (default) or "long"
 *   language    {String}  – BCP-47 language code; falls back to tt.language
 *   add_manual  {Boolean} – also show the manual description
 *   highlight   {Boolean} – (reserved) highlight missing translations
 *
 * Usage (after registering):
 *   <autodesc item="Q42" mode="short" language="en"></autodesc>
 */

import { state } from './state.js';
import { apiGetJSON } from './api-request.js';

// Module-level cache shared across all component instances.
const _loading = {};
const _cache = {};
const _cache_keys = [];   // insertion order for LRU eviction
const _CACHE_MAX = 500;

function _cacheSet(key, value) {
    if (typeof _cache[key] !== 'undefined') {
        _cache[key] = value;
        return;
    }
    if (_cache_keys.length >= _CACHE_MAX) {
        const oldest = _cache_keys.shift();
        delete _cache[oldest];
    }
    _cache[key] = value;
    _cache_keys.push(key);
}

export default {
    name: 'autodesc',
    props: ['item', 'mode', 'language', 'add_manual', 'highlight'],
    data() {
        return { loaded: false, data: {}, error_message: '', key: '' };
    },
    created() {
        this.loadDescription();
    },
    methods: {
        loadDescription() {
            const me = this;
            me.key = me.item + '|' + (me.mode || 'short') + '|' + (me.language || 'en');

            if (typeof _cache[me.key] !== 'undefined') {
                me.data = _cache[me.key];
                me.loaded = true;
                return;
            }
            if (_loading[me.key]) {
                setTimeout(() => me.loadDescription(), 100);
                return;
            }
            _loading[me.key] = true;
            me.loaded = false;
            me.error_message = '';

            const params = {
                q: me.item,
                mode: (me.mode === '' ? 'short' : me.mode),
                links: 'text',
                format: 'json',
            };
            if (typeof me.language !== 'undefined') params.lang = me.language;
            else if (state.tt) params.lang = state.tt.language;

            apiGetJSON('https://autodesc.toolforge.org/', params)
            .then((d) => {
                me.data = d;
                _cacheSet(me.key, d);
                me.loaded = true;
            })
            .catch(() => {
                me.error_message = 'Could not load description for ' + me.item;
            })
            .finally(() => { _loading[me.key] = false; });
        },
    },
    template: `
<span :key='key'>
    <span v-if='loaded'>
        <span v-if='data.result!=""'>
            <span class='autodesc_result_text'>{{data.result.replace(/<.*?>/g,'')}}</span>
            <span v-if='add_manual' class='autodesc_manual_text'>; {{data.manual_description}}</span>
        </span>
        <span v-else class='autodesc_manual_text'>{{data.manual_description}}</span>
    </span>
    <span v-else-if='error_message!=""'><i>{{error_message}}</i></span>
    <span v-else>...</span>
</span>`,
};
