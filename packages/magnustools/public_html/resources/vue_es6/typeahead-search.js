/**
 * <typeahead-search> component – live Wikidata entity / full-text search with
 * keyboard navigation.  Requires `state.wd` (WikiData instance) and optionally
 * `state.tt` (ToolTranslation).
 *
 * Props:
 *   type            {String}  – "item" (default) or "property"
 *   fulltext        {Boolean} – use wikidata full-text search instead of entity search
 *   initial         {String}  – pre-fill the query box (triggers a search unless noinitialsearch)
 *   language        {String}  – BCP-47 language; falls back to tt.language
 *   limit           {Number}  – max results (default 10)
 *   noinitialsearch {Boolean} – pre-fill without triggering a search
 *   initial_q       {String}  – pre-select an entity by QID (loads its label)
 *   nofocus         {Boolean} – do not auto-focus the input on mount
 *
 * Events emitted:
 *   setq   {String} – entity ID selected by the user
 *   cancel         – Escape pressed
 *
 * Usage:
 *   <typeahead-search type="item" @setq="onSelect"></typeahead-search>
 */

import { state, wikidataApiUrl, ttMixin } from './state.js';
import { apiGetJSON } from './api-request.js';
import { loadItems } from './wd-compat.js';

export default {
    name: 'typeahead-search',
    mixins: [ttMixin],
    props: ['type', 'fulltext', 'initial', 'language', 'limit', 'noinitialsearch', 'initial_q', 'nofocus'],
    data() {
        return {
            query: '',
            last_query: '',
            results: [],
            q: '',
            is_search_running: false,
            is_search_done: false,
            timeout: '',
            key_select_position: -1,
            last_emit: '',
            searchSeq: 0,
        };
    },
    created() {
        const me = this;
        if (typeof me.initial !== 'undefined' && me.initial.trim() !== '') {
            me.query = me.initial.trim();
            if (!me.noinitialsearch) me.doSearch();
        } else if (typeof me.initial_q !== 'undefined' && me.initial_q.trim() !== '') {
            me.q = me.initial_q;
            loadItems(state.wd, [me.initial_q]).then(() => {
                const i = state.wd.getItem(me.initial_q);
                if (typeof i === 'undefined') return;
                me.last_query = i.getLabel(me.getLanguage()).trim();
                me.query = me.last_query;
            });
        }
    },
    mounted() {
        if (typeof this.nofocus === 'undefined') this.$refs.search.focus();
    },
    beforeDestroy() {
        clearTimeout(this.timeout);
    },
    watch: {
        initial_q(new_q) {
            const me = this;
            loadItems(state.wd, [new_q]).then(() => {
                const i = state.wd.getItem(new_q);
                const r = {
                    id: new_q,
                    label: (typeof i === 'undefined' ? new_q : i.getLabel(me.getLanguage())),
                };
                me.onSelectResult(r);
            });
        },
    },
    methods: {
        getLanguage() {
            return this.language || (state.tt ? state.tt.language : 'en');
        },
        clearLastSearch() {
            this.is_search_done = false;
            this.is_search_running = true;
            this.key_select_position = -1;
        },
        doSearch() {
            const me = this;
            const query = me.query.trim();
            if (query === '') return me.clearLastSearch();
            if (query === me.last_query) return;
            me.last_query = query;
            me.$emit('searching', true);
            me.clearLastSearch();
            me.results = [];

            const language = me.getLanguage();
            const seq = ++me.searchSeq;

            if (me.fulltext) {
                apiGetJSON(wikidataApiUrl(), {
                    action: 'query',
                    list: 'search',
                    srnamespace: (me.type === 'property' ? 120 : 0),
                    srlimit: (me.limit || 10),
                    srsearch: query,
                    format: 'json',
                }).then((d) => {
                    if (seq !== me.searchSeq) return;
                    const to_load = [];
                    for (const v of d.query.search) to_load.push(v.title);
                    me.loadSearchResultItems(to_load);
                }).catch(() => {
                    if (seq !== me.searchSeq) return;
                    me.processResults();
                });
            } else {
                apiGetJSON(wikidataApiUrl(), {
                    action: 'wbsearchentities',
                    language,
                    type: (me.type || 'item'),
                    limit: (me.limit || 10),
                    search: query,
                    format: 'json',
                }).then((d) => {
                    if (seq !== me.searchSeq) return;
                    const to_load = [];
                    for (const v of d.search) to_load.push(v.title);
                    me.loadSearchResultItems(to_load);
                }).catch(() => {
                    if (seq !== me.searchSeq) return;
                    me.processResults();
                });
            }
        },
        loadSearchResultItems(to_load) {
            const me = this;
            const language = me.getLanguage();
            for (const q of to_load) me.results.push({ id: q });

            loadItems(state.wd, to_load).then(() => {
                for (const r of me.results) {
                    const i = state.wd.getItem(r.id);
                    if (typeof i === 'undefined') continue;
                    r.label = i.getLabel(language);
                    r.description = i.getDesc(language);
                    r.url = i.getURL();
                    r.entity = i;
                }
                me.processResults();
            });
        },
        processResults() {
            this.$emit('searching', false);
            this.is_search_done = true;
            this.is_search_running = false;
        },
        onSelectResult(r) {
            if (typeof r === 'undefined') return;
            this.last_query = r.label;
            this.query = r.label;
            this.q = r.id;
            this.is_search_done = false;
            if (this.last_emit !== this.q) {
                this.$emit('setq', this.q);
                this.last_emit = this.q;
            }
            this.results = [];
        },
        onKeyUp() {
            if (!this.is_search_done) return;
            this.key_select_position = Math.max(0, this.key_select_position - 1);
        },
        onKeyDown() {
            if (!this.is_search_done) {
                this.last_query = '';
                return this.doSearch();
            }
            this.key_select_position = Math.min(this.results.length - 1, this.key_select_position + 1);
        },
        isRowMarked(index) {
            return this.key_select_position === index;
        },
        onKeyRelease() {
            if (this.fulltext) return;
            clearTimeout(this.timeout);
            this.timeout = setTimeout(() => this.doSearch(), 200);
        },
        onKeyEnter() {
            if (this.key_select_position >= 0) this.onSelectResult(this.results[this.key_select_position]);
            else this.doSearch();
        },
        onKeyEscape() {
            this.is_search_done = false;
            this.key_select_position = -1;
            this.$emit('cancel');
        },
    },
    template: `
<div :q='q' style='display:inline-block;'>
    <form class='form'>
        <div style='white-space:nowrap;'>
            <div style='display:inline'>
                <div class='typeahead_search_results_query_overlay'>{{q}}</div>
                <input type='text' ref='search' class='form-control typeahead_search_results_query'
                    v-model='query'
                    @keyup='onKeyRelease'
                    @keyup.esc='onKeyEscape'
                    @keyup.up='onKeyUp'
                    @keyup.down='onKeyDown'
                    @keyup.enter='onKeyEnter'
                    autofocus />
            </div>
            <button class='btn btn-outline-primary' @click.prevent='doSearch'>🔍</button>
        </div>
        <ul class="mt-1 list-group typeahead_search_results" v-if='is_search_done'>
            <li v-if='results.length==0' class='list-group-item'>
                <i>Nothing found</i>
            </li>
            <li v-for='(r, idx) in results' class='list-group-item typeahead_search_results_row' :class='{typeahead_search_results_row_marked: isRowMarked(idx)}'>
                <div @click.prevent='onSelectResult(r)' style='flex-grow:1'>
                    <div><b>{{r.label}}</b></div>
                    <div>{{r.description}}</div>
                </div>
                <div>
                    <a class='wikidata' target='_blank' :href='r.url'>
                        <small>[{{r.id}}]</small>
                    </a>
                </div>
            </li>
        </ul>
    </form>
</div>`,
};
