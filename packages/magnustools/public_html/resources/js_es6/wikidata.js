/**
 * Wikidata entity management library.
 *
 * Provides WikiDataItem (single entity wrapper) and WikiData (API client
 * with entity store, batching, SPARQL support, and property-following).
 *
 * ES6 rewrite of resources/js/wikidata.js — jQuery-free, uses fetch/async-await.
 *
 * Usage:
 *   import { WikiData, WikiDataItem } from './wikidata.js';
 *   const wd = new WikiData();
 *   await wd.getItemBatch(['Q42']);
 *   console.log(wd.getItem('Q42').getLabel());
 */

function ucFirst(s) {
    if (s === undefined || s === '') return '';
    return s[0].toUpperCase() + s.slice(1);
}

// ─── WikiDataItem ────────────────────────────────────────────────────────────

export class WikiDataItem {
    constructor(wd, raw) {
        this.wd = wd;
        this.raw = raw;
        this.placeholder = raw === undefined;
    }

    isPlaceholder() { return this.placeholder; }
    isItem()        { return (this.raw ?? { ns: -1 }).ns === 0; }
    isProperty()    { return (this.raw ?? { ns: -1 }).ns === 120; }
    getID()         { return this.raw?.id; }

    getURL() {
        if (this.raw === undefined) return '';
        const base = this.wd?.page_path ?? 'https://www.wikidata.org/wiki/$1';
        return base.replace('$1', this.raw.title);
    }

    getPropertyList() {
        return Object.keys(this.raw?.claims ?? {});
    }

    getDatatype()  { return this.raw?.datatype; }
    getDataytpe()  { return this.getDatatype(); } // legacy typo alias

    getLink(o = {}) {
        let h = '<a ';
        for (const attr of ['target', 'class']) {
            if (o[attr] !== undefined) h += `${attr}='${o[attr]}' `;
        }
        if (o.add_q) h += `q='${this.raw.title}' `;
        h += `title='${o.desc !== undefined ? this.getDesc() : this.raw.title}' `;
        h += `href='${this.getURL()}'>`;
        if (o.title !== undefined) h += o.title;
        else if (o.ucfirst) h += ucFirst(this.getLabel());
        else h += this.getLabel();
        h += '</a>';
        return h;
    }

    getAliases(includeLabels) {
        const set = new Set();
        for (const v of Object.values(this.raw?.aliases ?? {})) {
            for (const a of v) set.add(a.value);
        }
        if (includeLabels) {
            for (const v of Object.values(this.raw?.labels ?? {})) {
                set.add(v.value);
            }
        }
        return [...set];
    }

    getAliasesForLanguage(lang, includeLabels) {
        const set = new Set();
        for (const a of (this.raw?.aliases?.[lang] ?? [])) {
            set.add(a.value);
        }
        if (includeLabels) {
            const label = this.raw?.labels?.[lang];
            if (label) set.add(label.value);
        }
        return [...set];
    }

    getStringsForProperty(p) {
        return this.getMultimediaFilesForProperty(p);
    }

    getFirstStringForProperty(p) {
        const strings = this.getStringsForProperty(p);
        return strings.length === 0 ? '' : strings[0];
    }

    getMultimediaFilesForProperty(p) {
        const ret = [];
        for (const c of this.getClaimsForProperty(p)) {
            const s = this.getClaimTargetString(c);
            if (s !== undefined) ret.push(s);
        }
        return ret;
    }

    getClaimsForProperty(p) {
        p = this.wd.convertToStringArray(p, 'P')[0];
        if (!this.raw?.claims) return [];
        return this.raw.claims[this.wd.getUnifiedID(p)] ?? [];
    }

    hasClaims(p) {
        return this.getClaimsForProperty(p).length > 0;
    }

    getClaimLabelsForProperty(p) {
        const ret = [];
        for (const c of this.getClaimsForProperty(p)) {
            const q = this.getClaimTargetItemID(c);
            if (q === undefined || !this.wd.items[q]) continue;
            ret.push(this.wd.items[q].getLabel());
        }
        return ret;
    }

    getClaimItemsForProperty(p, returnAll) {
        const ret = [];
        for (const c of this.getClaimsForProperty(p)) {
            const q = this.getClaimTargetItemID(c);
            if (q === undefined) continue;
            if (!this.wd.items[q] && !returnAll) continue;
            ret.push(q);
        }
        return ret;
    }

    getSnakObject(s) {
        const o = {};
        if (!s?.datavalue) return o;
        const { type, value } = s.datavalue;
        switch (type) {
            case 'wikibase-entityid':
                o.type = 'item';
                o.q = 'Q' + value['numeric-id'];
                o.key = o.q;
                break;
            case 'string':
                o.type = 'string';
                o.s = value;
                o.key = value;
                break;
            case 'time':
                o.type = 'time';
                Object.assign(o, value);
                o.key = o.time;
                break;
            case 'globecoordinate':
                o.type = 'globecoordinate';
                Object.assign(o, value);
                o.key = `${o.latitude}/${o.longitude}`;
                break;
            case 'quantity':
                o.type = 'quantity';
                Object.assign(o, value);
                o.key = o.amount;
                break;
            case 'monolingualtext':
                o.type = 'monolingualtext';
                Object.assign(o, value);
                break;
        }
        return o;
    }

    getClaimObjectsForProperty(p) {
        const ret = [];
        for (const c of this.getClaimsForProperty(p)) {
            const o = this.getSnakObject(c.mainsnak);
            if (o.type === undefined) continue;
            o.rank = c.rank;
            o.qualifiers = {};
            for (const [qp, qv] of Object.entries(c.qualifiers ?? {})) {
                o.qualifiers[qp] = qv.map(v => this.getSnakObject(v));
            }
            ret.push(o);
        }
        return ret;
    }

    getDesc(language) {
        if (language === undefined) {
            for (const lang of this.wd.main_languages) {
                const d = this.getDesc(lang);
                if (d !== '') return d;
            }
            return '';
        }
        return this.raw?.descriptions?.[language]?.value ?? '';
    }

    setDesc(lang, value) {
        if (!this.raw) this.raw = {};
        if (!this.raw.descriptions) this.raw.descriptions = {};
        this.raw.descriptions[lang] = { language: lang, value };
    }

    getLabelDefaultLanguage() {
        const fallback = this.getID();
        for (const lang of this.wd.main_languages) {
            if (this.getLabel(lang) !== fallback) return lang;
        }
        return '';
    }

    getLabel(language) {
        const itemId = this.getID();
        let label = itemId;

        if (language === undefined) {
            for (const lang of this.wd.main_languages) {
                const l = this.getLabel(lang);
                if (l !== label) return l;
            }
            return label;
        }

        if (this.raw) {
            if (this.raw.labels) {
                label = this.raw.labels[language]?.value ?? label;
            } else if (this.raw.lemmas) {
                for (const code in this.raw.lemmas) {
                    if (this.raw.lemmas[code]?.value !== undefined) {
                        label = this.raw.lemmas[code].value;
                        break;
                    }
                }
            } else if (this.raw.representations) {
                for (const code in this.raw.representations) {
                    if (this.raw.representations[code]?.value !== undefined) {
                        label = this.raw.representations[code].value;
                        break;
                    }
                }
            } else if (this.raw.glosses) {
                label = this.raw.glosses[language]?.value ?? label;
            }
        }

        if (language !== 'mul' && label === itemId) {
            label = this.getLabel('mul');
        }
        return label;
    }

    getWikiLinks() {
        return this.raw?.sitelinks ?? {};
    }

    getClaimRank(claim) {
        return claim?.rank ?? 'normal';
    }

    getClaimTargetItemID(claim) {
        const value = claim?.mainsnak?.datavalue?.value;
        if (value?.['entity-type'] !== 'item') return undefined;
        return value.id;
    }

    getClaimTargetString(claim) {
        const dv = claim?.mainsnak?.datavalue;
        if (dv?.type !== 'string') return undefined;
        return dv.value;
    }

    getClaimDate(claim) {
        const dv = claim?.mainsnak?.datavalue;
        if (dv?.type !== 'time') return undefined;
        return dv.value;
    }

    getTargets(p) {
        const ret = [];
        for (const c of this.getClaimsForProperty(p)) {
            const id = this.getClaimTargetItemID(c);
            if (id !== undefined) ret.push(id);
        }
        return ret;
    }

    hasClaimItemLink(p, q) {
        q = this.wd.convertToStringArray(q, 'Q')[0];
        for (const c of this.getClaimsForProperty(p)) {
            if (this.getClaimTargetItemID(c) === q) return true;
        }
        return false;
    }

    bestRank(claims) {
        const preferred = claims.filter(c => this.getClaimRank(c) === 'preferred');
        if (preferred.length > 0) return preferred;
        const normal = claims.filter(c => this.getClaimRank(c) === 'normal');
        if (normal.length > 0) return normal;
        return claims;
    }

    followChain(o) {
        const id = this.getID();
        if (!this.wd) {
            console.error(`followChain for ${id}: no wd object set`);
            return;
        }
        if (o.hadthat === undefined) {
            o.hadthat = {};
            o.longest = [];
            o.current = [];
            o.props = this.wd.convertToStringArray(o.props, 'P');
        }
        if (id in o.hadthat) return;
        o.hadthat[id] = 1;
        o.current.push(id);
        if (o.current.length > o.longest.length) o.longest = [...o.current];

        const tried = {};
        for (const p of o.props) {
            for (const q of this.getClaimItemsForProperty(p)) {
                if (o.current.includes(q) || tried[q]) continue;
                tried[q] = true;
                this.wd.getItem(q).followChain(o);
            }
        }

        delete o.hadthat[id];
        o.current.pop();
        if (o.current.length === 0) return o.longest;
    }
}


// ─── WikiData ────────────────────────────────────────────────────────────────

export class WikiData {
    constructor() {
        this.api = 'https://www.wikidata.org/w/api.php';
        this.page_path = 'https://www.wikidata.org/wiki/$1';
        this.sparql_prefixes = '';
        this.sparql_url = 'https://query.wikidata.org/sparql';
        this.max_get_entities = 50;
        this.max_get_entities_smaller = 25;
        this.language = 'en';
        this.main_languages = [
            'mul', 'en', 'de', 'fr', 'nl', 'es', 'it', 'pl', 'pt',
            'ja', 'ru', 'hu', 'sv', 'fi', 'da', 'cs', 'sk', 'et',
            'tr', 'az', 'zh', 'el',
        ];
        this.items = {};
        this.currently_loading = {};
        this._nextRequestTime = 0;
    }

    /**
     * Low-level fetch wrapper with 429 retry and shared rate-limit gate.
     * @param {string} url  Base URL
     * @param {Object} data Query parameters to append
     * @returns {Promise<Object>} Parsed JSON response
     */
    async _apiRequest(url, data = {}, fetchOptions = {}) {
        const target = new URL(url, location.href);
        for (const [k, v] of Object.entries(data)) {
            target.searchParams.set(k, v);
        }
        while (true) {
            const wait = Math.max(0, this._nextRequestTime - Date.now());
            if (wait > 0) await new Promise(r => setTimeout(r, wait));

            const response = await fetch(target, fetchOptions);
            if (response.status === 429) {
                const ra = response.headers.get('Retry-After');
                let delay = ra ? parseFloat(ra) * 1000 : 5000;
                if (delay < 1000) delay = 1000;
                this._nextRequestTime = Math.max(this._nextRequestTime, Date.now() + delay);
                continue;
            }
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        }
    }

    clear() {
        this.items = {};
    }

    /**
     * Point the client at a different MediaWiki API endpoint and auto-detect
     * the wiki's article path.
     */
    async set_custom_api(api) {
        api = api.replace(/\?callback=\?$/, '').replace(/\?callback=\?&/, '?');
        if (this.api === api) return;
        this.api = api;
        try {
            const d = await this._apiRequest(this.api, {
                action: 'query', meta: 'siteinfo', format: 'json', origin: '*',
            });
            if (d?.query?.general) {
                this.page_path = 'https:' + d.query.general.server + d.query.general.articlepath;
            }
        } catch { /* keep existing page_path */ }
    }

    countItemsLoaded() {
        let n = 0;
        for (const v of Object.values(this.items)) {
            if (!v.isPlaceholder() && v.isItem()) n++;
        }
        return n;
    }

    getUnifiedID(name, type) {
        let ret = String(name).replace(/\s/g, '').toUpperCase();
        if (/^\d+$/.test(ret) && type !== undefined) ret = type.toUpperCase() + ret;
        return ret;
    }

    getItem(q) {
        return this.items[this.getUnifiedID(q)];
    }

    convertToStringArray(o, type) {
        if (o === undefined) return [];
        if (Array.isArray(o) || typeof o === 'object') {
            return Object.values(o).map(v => this.getUnifiedID(v, type));
        }
        return [this.getUnifiedID(o, type)];
    }

    getLinksForItems(ql, o, fallback = '') {
        const links = [];
        for (const q of this.convertToStringArray(ql, 'Q')) {
            if (this.items[q]) links.push(this.items[q].getLink(o));
        }
        return links.length === 0 ? fallback : links.join('; ');
    }

    /**
     * Load a batch of entities by ID, splitting into sub-batches as needed.
     * Returns the batch structure used.
     */
    async getItemBatch(itemList) {
        const batches = [[]];
        const seen = {};
        this.loaded_count = 0;
        this.loading_count = 0;

        for (let q of itemList) {
            if (typeof q === 'number') q = 'Q' + q;
            if (q === 'Q0') continue;
            if (!/^(?:[PQL]\d+|L\d+-[FS]\d+)/i.test(q)) continue;
            if (this.items[q] !== undefined || seen[q]) continue;
            seen[q] = true;
            if (batches.at(-1).length >= this.max_get_entities) batches.push([]);
            batches.at(-1).push(q);
            this.loading_count++;
        }

        if (batches[0].length === 0) return batches;

        // Wait if a single item is already being fetched
        if (batches[0].length === 1 && this.currently_loading[batches[0][0]]) {
            await new Promise(r => setTimeout(r, 200));
            return this.getItemBatch(batches[0]);
        }

        // Rebalance: move items from earlier batches to the last one
        if (batches.length > 1) {
            const last = batches.length - 1;
            while (batches[last].length + last <= this.max_get_entities &&
                   batches[last].length + last <= batches[0].length) {
                for (let i = 0; i < last; i++) batches[last].push(batches[i].pop());
            }
        }

        await Promise.all(batches.map(async (idList) => {
            const params = {
                action: 'wbgetentities',
                ids: idList.join('|'),
                format: 'json',
                origin: '*',
            };
            if (this.restrict_to_langs) {
                const hadLang = {};
                const sites = [], languages = [];
                for (const l of this.main_languages) {
                    if (hadLang[l]) continue;
                    hadLang[l] = true;
                    sites.push(l + 'wiki');
                    languages.push(l);
                }
                params.sites = sites.join('|');
                params.languages = languages.join('|');
            }

            for (const v of idList) this.currently_loading[v] = 1;
            try {
                const data = await this._apiRequest(this.api, params);
                for (const v of idList) delete this.currently_loading[v];
                for (const k of Object.keys(data.entities ?? {})) {
                    const q = this.getUnifiedID(k);
                    this.items[q] = new WikiDataItem(this, data.entities[q]);
                    this.loaded_count++;
                }
                this.loading_status_callback?.(this.loaded_count, this.loading_count);
            } catch {
                for (const v of idList) delete this.currently_loading[v];
                this.getjson_error_handler?.();
            }
        }));

        return batches;
    }

    /**
     * Run a SPARQL query and return the parsed JSON result.
     */
    async loadSPARQL(query) {
        const full = (this.sparql_prefixes + ' ' + query).replace(/\s+/g, ' ').trim();
        const sep = this.sparql_url.includes('?') ? '&' : '?';
        const url = this.sparql_url + sep + 'format=json';
        return this._apiRequest(url, {}, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'query=' + encodeURIComponent(full),
        });
    }

    /**
     * Run a SPARQL query and return an array of item/property IDs from the
     * first result variable.
     */
    async loadSPARQLitems(query) {
        const d = await this.loadSPARQL(query);
        if (!d) return [];
        const varname = d.head.vars[0];
        const items = [];
        for (const v of d.results.bindings) {
            if (v[varname]?.type !== 'uri') continue;
            items.push(this.itemFromBinding(v[varname]));
        }
        return items;
    }

    itemFromBinding(x) {
        return x.value.replace(/^.+\/([PQ])/, '$1');
    }
}
