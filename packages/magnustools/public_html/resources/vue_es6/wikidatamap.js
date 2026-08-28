/**
 * <wikidata-map> component and Map Source classes for displaying geo-located
 * entries from multiple data sources on a Leaflet map.
 *
 * Requires: Leaflet CSS (loaded externally), `state.widar` for editing actions,
 * `state.tt` for translations.
 *
 * ─── Map Source classes ──────────────────────────────────────────────────────
 *
 * MapSource          – base class; extend to create a new source
 * MapSourceMnM       – Mix'n'Match catalog entries
 * MapSourceCommons   – geolocated files from Wikimedia Commons
 * MapSourceWikidata  – Wikidata items with P625 coordinates (via SPARQL)
 * MapSourceFlickr    – Flickr photos with geo data (requires API key)
 *
 * ─── <wikidata-map> component ───────────────────────────────────────────────
 *
 * Props:
 *   mapdata {Object} – { sources: { id: MapSource, … }, layers: [ LayerDef, … ] }
 *   entry   {Object} – { source: sourceId, id: entryId } — focus on this entry
 *
 * LayerDef shape:
 *   { source, name, color, radius, weight, visible_from_start, filter_entry }
 *
 * Events emitted:
 *   open-marker         { layer, entry }
 *   double-click-marker { layer, entry, entry_num }
 *
 * Usage:
 *   import { MapSourceWikidata } from './wikidatamap.js';
 *   const mapdata = {
 *     sources: { wd: new MapSourceWikidata() },
 *     layers:  [{ source:'wd', name:'Wikidata', color:'blue', visible_from_start:true }],
 *   };
 *   // in template: <wikidata-map :mapdata="mapdata" :entry="focusedEntry"></wikidata-map>
 */

import { state, commonsApiUrl, ttMixin } from './state.js';
import { apiGetJSON, apiGet } from './api-request.js';

// ─── MapSource (base) ────────────────────────────────────────────────────────

export class MapSource {
    constructor() {
        this.cache = {};
        this.name = '';
        this.status = '';
    }

    load_all(callback) {
        if (typeof callback === 'function') callback();
    }

    *iterate_all() {
        for (const element of Object.values(this.cache)) yield element;
    }

    getEntry(id) { return this.cache[id]; }

    mapHasChanged(data, callback) { callback(false); }
}

// ─── MapSourceMnM ────────────────────────────────────────────────────────────

export class MapSourceMnM extends MapSource {
    constructor(catalog_id) {
        super();
        this.name = 'mnm';
        this.api = 'https://mix-n-match.toolforge.org/api.php';
        this.catalog_id = catalog_id;
        this.is_incomplete = false;
        apiGet(this.api, { query: 'get_catalog_info', catalog: this.catalog_id }, 'json')
        .then((d) => {
            this.catalog = d.data[0];
        });
    }

    mapHasChanged(data, callback) { callback(false); }

    action_remove_match(data, callback) {
        const entry = data.entry.aux.entry;
        apiGet(this.api, {
            query: 'remove_q',
            tusc_user: state.widar.getUserName(),
            entry: entry.id,
        }, 'json').then((d) => {
            if (d.status !== 'OK') { alert(d.status); return callback(false); }
            entry.q = entry.user = entry.username = entry.timestamp = null;
            data.entry.aux.status = 'unmatched';
            data.entry.desc = entry.ext_desc;
            data.entry.actions = [
                { label: 'Match to item', action: 'match_to_item', type: 'outline-primary' },
                { label: 'Create new item', action: 'create_new_item', type: 'outline-success' },
            ];
            callback(true);
        });
    }

    action_confirm_match(data, callback) {
        this.set_match(data, 'Q' + data.entry.aux.entry.q, callback);
    }

    action_match_to_item(data, callback) {
        const prompt_text = state.tt ? state.tt.t('enter_q_number') : 'Enter Q number';
        let q = prompt(prompt_text, data.last_clipboard_text);
        if (q === null) return callback(false);
        q = 'Q' + q.replace(/\D/, '');
        if (q === 'Q') return callback(false);
        this.set_match(data, q, callback);
    }

    set_match(data, q, callback) {
        const self = this;
        const entry = data.entry.aux.entry;
        let value = entry.ext_id;
        let prop;
        if (self.catalog.wd_prop !== null && self.catalog.wd_qual === null) {
            prop = 'P' + self.catalog.wd_prop;
        } else {
            prop = 'P973';
            value = entry.ext_url;
            if (!value) {
                data.entry.aux.status = 'fullmatch';
                data.entry.desc = entry.ext_desc + '\nMatched to [[' + q + ']]';
                data.entry.actions = [{ label: 'Remove match', action: 'remove_match', type: 'outline-danger' }];
                return self._setEntryQ(entry, q, callback);
            }
        }
        const summary = 'Matched to [[:toollabs:mix-n-match/#/entry/' + entry.id + '|' + entry.ext_name + ' (#' + entry.id + ')]]';
        const params = { botmode: 1, action: 'set_string', id: q, prop, text: value, summary };
        state.widar.run(params, (d) => {
            if (d.error !== 'OK') { alert(d.error); return callback(false); }
            data.entry.aux.status = 'fullmatch';
            data.entry.desc = entry.ext_desc + '\nMatched to [[' + q + ']]';
            data.entry.actions = [{ label: 'Remove match', action: 'remove_match', type: 'outline-danger' }];
            self._setEntryQ(entry, q, callback);
        });
    }

    _setEntryQ(entry, q, callback) {
        apiGet(this.api, {
            query: 'set_entry_q',
            entry: entry.id,
            q: q.replace(/\D/g, ''),
        }, 'json').then((d) => {
            callback(d.status === 'OK');
        });
    }

    action_create_new_item(data, callback) {
        const self = this;
        const entry = self.cache[data.entry.id];
        const entry_id = entry.aux.entry_id;
        apiGet(self.api, { query: 'prep_new_item', entry_ids: '' + entry_id }, 'json').then((d) => {
            if (d.status !== 'OK' || typeof d.data === 'undefined') {
                alert('Problem creating item: ' + d.status);
                return callback();
            }
            const summary = 'New item based on [[:toollabs:mix-n-match/#/entry/' + entry_id + '|' + entry.aux.entry.ext_name + ' (#' + entry_id + ')]]';
            const params = {
                action: 'generic',
                summary,
                json: JSON.stringify({ action: 'wbeditentity', new: 'item', data: d.data }),
            };
            state.widar.run(params, (d2) => {
                if (d2.error !== 'OK') { alert(d2.error); return callback(); }
                const q = d2.res.entity.id.replace(/\D/g, '');
                if (!q || q === '0') { alert('Missing/invalid QID'); return callback(); }
                entry.aux.status = 'fullmatch';
                entry.desc = entry.aux.entry.ext_desc + '\nMatched to [[Q' + q + ']]';
                entry.actions = [{ label: 'Remove match', action: 'remove_match', type: 'outline-danger' }];
                self._setEntryQ(entry.aux.entry, q, callback);
            });
        });
    }

    mnm_entry2map_entry(entry) {
        const e = {
            id: '' + entry.id,
            label: entry.ext_name,
            desc: entry.ext_desc,
            url: entry.ext_url,
            url2: 'https://mix-n-match.toolforge.org/#/entry/' + entry.id,
            lat: entry.lat,
            lon: entry.lon,
            aux: { entry_id: entry.id, entry },
            actions: [],
        };
        if (entry.user === null) {
            e.aux.status = 'unmatched';
            e.actions.push({ label: 'Match to item', action: 'match_to_item', type: 'outline-primary' });
            e.actions.push({ label: 'Create new item', action: 'create_new_item', type: 'outline-success' });
        } else if (entry.user === 0) {
            e.aux.status = 'automatch';
            e.aux.q = entry.q;
            e.desc += '\nPreliminarily matched to [[Q' + entry.q + ']]';
            e.actions.push({ label: 'Confirm match', action: 'confirm_match', type: 'outline-primary' });
            e.actions.push({ label: 'Remove match', action: 'remove_match', type: 'outline-danger' });
            e.actions.push({ label: 'Create new item', action: 'create_new_item', type: 'outline-success' });
        } else {
            e.aux.status = 'fullmatch';
            e.desc += '\nMatched to [[Q' + entry.q + ']]';
            e.actions.push({ label: 'Remove match', action: 'remove_match', type: 'outline-danger' });
        }
        return e;
    }

    load_all(callback) {
        const self = this;
        Vue.set(self, 'status', 'loading');
        if (typeof self.fixed_entries !== 'undefined') {
            for (const entry of self.fixed_entries) {
                const e = self.mnm_entry2map_entry(entry);
                self.cache[e.id] = e;
            }
            Vue.set(self, 'status', '');
            if (typeof callback === 'function') callback();
            return;
        }
        apiGet(self.api, { query: 'get_locations_in_catalog', catalog: self.catalog_id }, 'json').then((d) => {
            for (const entry of d.data) {
                const e = self.mnm_entry2map_entry(entry);
                self.cache[e.id] = e;
            }
            Vue.set(self, 'status', '');
            if (typeof callback === 'function') callback();
        });
    }
}

// ─── MapSourceCommons ────────────────────────────────────────────────────────

export class MapSourceCommons extends MapSource {
    constructor() {
        super();
        this.name = 'commons';
        this.thumb_size = 200;
        this.min_zoom = 10;
        this.max_results = 500;
        this.language = 'en';
        this.last_center = { lat: 0, lng: 0 };
    }

    mapHasChanged(data, callback) {
        const self = this;
        const center = data.bounds.getCenter();
        if (center.lat === self.last_center.lat && center.lng === self.last_center.lng) return;
        self.last_center = center;
        self.cache = {};
        if (data.zoom < self.min_zoom) {
            Vue.set(self, 'status', 'zoom in to view');
            return callback(true);
        }
        const sw = data.bounds._southWest;
        const ne = data.bounds._northEast;
        Vue.set(self, 'status', 'loading');
        apiGetJSON(commonsApiUrl(), {
            action: 'query', list: 'geosearch',
            gsbbox: ne.lat + '|' + sw.lng + '|' + sw.lat + '|' + ne.lng,
            gsnamespace: 6, gslimit: self.max_results, format: 'json',
        }).then((d) => {
            if (typeof d.query === 'undefined') {
                Vue.set(self, 'status', 'error');
                return callback(false);
            }
            let entries_returned = 0;
            for (const result of d.query.geosearch) {
                const filename = result.title.replace(/^File:/, '');
                self.cache[filename] = {
                    id: filename, label: '', desc: '',
                    lat: result.lat, lon: result.lon,
                    url: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(filename),
                    has_image: true,
                    copy2clipboard: filename,
                    image: {
                        thumbnail_url: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/' + encodeURIComponent(filename) + '?width=' + self.thumb_size + 'px&height=' + self.thumb_size + 'px',
                        page_url: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(filename),
                    },
                    aux: {},
                };
                entries_returned++;
            }
            Vue.set(self, 'status', entries_returned >= self.max_results ? 'incomplete' : '');
            callback(true);
        });
    }
}

// ─── MapSourceWikidata ───────────────────────────────────────────────────────

export class MapSourceWikidata extends MapSource {
    constructor() {
        super();
        this.name = 'wikidata';
        this.sparql_url = 'https://query.wikidata.org/bigdata/namespace/wdq/sparql';
        this.sparql_limit = 5000;
        this.thumb_size = 200;
        this.min_zoom = 10;
        this.language = 'en';
    }

    load_all(callback) {
        if (typeof this.fixed_item_ids !== 'undefined') {
            this.mapHasChanged({ zoom: 13, bounds: {} }, callback);
            return;
        }
        if (typeof callback === 'function') callback();
    }

    action_add_image(data, callback) {
        const self = this;
        const file = prompt('Enter file name on Commons:', data.last_clipboard_text);
        if (file === null || file === '') return;
        const q = data.entry.id;
        const params = { botmode: 1, action: 'set_string', id: q, prop: 'P18', text: file, summary: 'Adding file ' + file };
        state.widar.run(params, (d) => {
            if (d.error !== 'OK') { alert(d.error); return callback(false); }
            data.entry.image = {
                thumbnail_url: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/' + encodeURIComponent(file) + '?width=' + self.thumb_size + 'px&height=' + self.thumb_size + 'px',
                page_url: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file),
            };
            data.entry.has_image = true;
            callback(true);
        });
    }

    mapHasChanged(data, callback) {
        const self = this;
        self.cache = {};
        if (data.zoom < self.min_zoom) {
            Vue.set(self, 'status', 'zoom in to view');
            return callback(true);
        }
        const bounds = data.bounds;
        let sparql = "#TOOL: Mix'n'match\n";
        sparql += 'SELECT ?q ?qLabel ?location ?image ?reason ?desc ?commonscat ?street WHERE { ';
        if (typeof self.fixed_item_ids !== 'undefined') {
            sparql += ' VALUES ?q { wd:' + self.fixed_item_ids.join(' wd:') + ' } ?q wdt:P625 ?location . ';
        } else {
            sparql += ' SERVICE wikibase:box { ?q wdt:P625 ?location . ';
            sparql += 'bd:serviceParam wikibase:cornerSouthWest "Point(' + bounds._southWest.lng + ' ' + bounds._southWest.lat + ')"^^geo:wktLiteral . ';
            sparql += 'bd:serviceParam wikibase:cornerNorthEast "Point(' + bounds._northEast.lng + ' ' + bounds._northEast.lat + ')"^^geo:wktLiteral }';
        }
        sparql += ' OPTIONAL { ?q wdt:P18 ?image } ';
        sparql += ' OPTIONAL { ?q wdt:P373 ?commonscat } ';
        sparql += ' OPTIONAL { ?q wdt:P969 ?street } ';
        sparql += ' SERVICE wikibase:label { bd:serviceParam wikibase:language "' + self.language + ',en,de,fr,es,it,nl,el" . ?q schema:description ?desc . ?q rdfs:label ?qLabel } ';
        sparql += ' } LIMIT ' + self.sparql_limit;

        Vue.set(self, 'status', 'loading');
        apiGetJSON(self.sparql_url, { query: sparql }).then((d) => {
            if (!d || !d.results || !d.results.bindings) return callback(false);
            let entries_returned = 0;
            for (const item of d.results.bindings) {
                entries_returned++;
                if (item.q.type !== 'uri') continue;
                const q = item.q.value.replace(/^.+\//, '');
                const e = {
                    id: q, label: q, desc: '',
                    url: 'https://www.wikidata.org/wiki/' + q,
                    copy2clipboard: q, has_image: false, actions: [], aux: {},
                };
                if (item.location && item.location.type === 'literal' && item.location.datatype === 'http://www.opengis.net/ont/geosparql#wktLiteral') {
                    const m = item.location.value.match(/^Point\((.+?)\s(.+?)\)$/);
                    if (!m) continue;
                    e.lat = m[2] * 1;
                    e.lon = m[1] * 1;
                } else continue;
                if (item.qLabel && item.qLabel.type === 'literal') e.label = item.qLabel.value;
                if (item.desc && item.desc.type === 'literal') e.desc = item.desc.value;
                if (item.image && item.image.type === 'uri') {
                    const image_name = decodeURIComponent(item.image.value.replace(/^.+\//, ''));
                    e.image = {
                        thumbnail_url: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/' + encodeURIComponent(image_name) + '?width=' + self.thumb_size + 'px&height=' + self.thumb_size + 'px',
                        page_url: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(image_name),
                    };
                    e.has_image = true;
                }
                if (!e.has_image) e.actions.push({ label: 'Add image', action: 'add_image', type: 'outline-success' });
                self.cache[e.id] = e;
            }
            Vue.set(self, 'status', entries_returned >= self.sparql_limit ? 'incomplete' : '');
            callback(true);
        });
    }
}

// ─── MapSourceFlickr ─────────────────────────────────────────────────────────

export class MapSourceFlickr extends MapSource {
    constructor(flickr_api_key) {
        super();
        if (!flickr_api_key) console.log('FLICKR KEY REQUIRED FOR MapSourceFlickr BUT NOT GIVEN');
        this.name = 'flickr';
        this.min_zoom = 10;
        this.max_results = 250;
        this.flickr_api_key = flickr_api_key;
        this.last_center = { lat: 0, lon: 0 };
    }

    stripHtml(html) {
        const el = document.createElement('div');
        el.innerHTML = html;
        return el.textContent || el.innerText || '';
    }

    action_upload2commons(data) {
        window.open('https://flickr2commons.toolforge.org/#/photo/' + data.entry.id, '_blank');
    }

    mapHasChanged(data, callback) {
        const self = this;
        const center = data.bounds.getCenter();
        if (center.lat === self.last_center.lat && center.lng === self.last_center.lng) return;
        self.last_center = center;
        self.cache = {};
        if (data.zoom < self.min_zoom) {
            Vue.set(self, 'status', 'zoom in to view');
            return callback(true);
        }
        Vue.set(self, 'status', 'loading');
        apiGet('https://api.flickr.com/services/rest/', {
            method: 'flickr.photos.search',
            api_key: self.flickr_api_key,
            license: '4,5,7,8,9,10',
            sort: 'interestingness-desc',
            bbox: data.bounds.toBBoxString(),
            nojsoncallback: 1,
            per_page: self.max_results,
            extras: 'description,geo,url_s,url_o,url_l,url_m',
            format: 'json',
        }, 'json').then((d) => {
            for (const v of d.photos.photo) {
                const page_url = 'https://www.flickr.com/photos/' + v.owner + '/' + v.id;
                self.cache[v.id] = {
                    id: v.id, label: v.title,
                    desc: self.stripHtml(v.description['_content']).substring(0, 150),
                    url: page_url, has_image: true,
                    lat: v.latitude, lon: v.longitude,
                    image: { thumbnail_url: v.url_s, page_url },
                    actions: [{ label: 'Upload to Commons', action: 'upload2commons', type: 'outline-success' }],
                    aux: {},
                };
            }
            Vue.set(self, 'status', '');
            callback(true);
        });
    }
}

// ─── <wikidata-map> component ────────────────────────────────────────────────

export default {
    name: 'wikidata-map',
    mixins: [ttMixin],
    props: ['mapdata', 'entry'],
    data() {
        return { loaded: false, data: {}, map: {}, entry_focus: {}, last_clipboard_text: '' };
    },
    created() {
        const self = this;
        self.loadLeaflet(() => {
            self.data = self.mapdata;
            self.createFromData();
            self.entry_focus = self.entry;
            self.focusOnEntry(self.entry_focus);
            self.loaded = true;
        });
    },
    beforeDestroy() {
        if (this.map && this.map.off) {
            this.map.off('moveend');
            this.map.off('viewreset');
            this.map.remove();
        }
    },
    watch: {
        entry(val) {
            this.entry_focus = val;
            this.focusOnEntry(val);
        },
    },
    methods: {
        focusOnEntry(entry) {
            const self = this;
            if (typeof self.map.fitBounds === 'undefined') {
                setTimeout(() => self.focusOnEntry(entry), 500);
                return;
            }
            if (typeof self.data.sources[entry.source] === 'undefined') return;
            const source_entry = self.data.sources[entry.source].getEntry(entry.id);
            if (typeof source_entry === 'undefined') return;
            self.map.fitBounds(L.latLngBounds([L.latLng(source_entry.lat, source_entry.lon)]));
        },
        escapeHTML(str) {
            if (typeof str === 'undefined') return '';
            return new Option('' + str).innerHTML;
        },
        isLeafletLoaded(callback) {
            if (typeof L === 'undefined') {
                setTimeout(() => this.isLeafletLoaded(callback), 200);
                return;
            }
            callback();
        },
        loadLeaflet(callback) {
            if (typeof L === 'undefined') {
                const script = document.createElement('script');
                script.src = 'https://tools-static.wmflabs.org/cdnjs/ajax/libs/leaflet/1.7.1/leaflet.min.js';
                document.head.append(script);
            }
            this.isLeafletLoaded(callback);
        },
        updateLayers() {
            const self = this;
            const bounds = self.map.getBounds();
            const zoom = self.map.getZoom();
            for (const [source, ds] of Object.entries(self.data.sources)) {
                ds.mapHasChanged({ bounds, zoom }, (source_has_changed) => {
                    if (source_has_changed) self.updateSourceLayers(source);
                });
            }
        },
        updateSourceLayers(source) {
            const self = this;
            for (const layer of self.data.layers) {
                if (layer.source === source) self.refillLayer(layer);
            }
        },
        refillLayer(layer) {
            layer.entries = [];
            const source = this.data.sources[layer.source];
            if (typeof layer.filter_entry !== 'function') layer.filter_entry = () => true;
            for (const entry of source.iterate_all()) {
                if (layer.filter_entry(entry)) layer.entries.push(entry);
            }
            return this.addMarkersForLayer(layer);
        },
        addMarkersForLayer(layer) {
            const self = this;
            if (typeof layer.markers !== 'undefined') {
                layer.map_layer.removeLayer(layer.markers);
                delete layer.markers;
            }
            if (typeof layer.entries === 'undefined') return;

            const markers = new L.FeatureGroup();
            layer.status = '';
            layer.markers = markers;
            layer.map_layer.addLayer(markers);

            for (const [entry_num, entry] of layer.entries.entries()) {
                let title, after_title = '';
                if (!entry.label) {
                    title = '<i>' + self.escapeHTML(entry.id) + '</i>';
                    if (entry.url2) after_title = " <small>[<a target='_blank' href='" + entry.url2 + "'>url</a>]</small>";
                } else {
                    title = '<b>' + self.escapeHTML(entry.label) + '</b>';
                    after_title = entry.url2
                        ? " <small>[<a target='_blank' href='" + entry.url2 + "'>" + self.escapeHTML(entry.id) + '</a>]</small>'
                        : ' <small>[' + self.escapeHTML(entry.id) + ']</small>';
                }
                if (entry.url) title = "<a target='_blank' href='" + entry.url + "'>" + title + '</a>';
                title += after_title;
                if (entry.copy2clipboard) {
                    title += '<span class="popup-copy" style="cursor: pointer" text="' + self.escapeHTML(entry.copy2clipboard) + '">📋</span>';
                }

                let desc = self.escapeHTML(entry.desc)
                    .replace(/\[\[(Q\d+)\]\]/, '<a target="_blank" class="wikidata" href="https://www.wikidata.org/wiki/$1">$1</a>');

                let text = '<h6>' + layer.name + '</h6>';
                text += '<div>' + title + '</div>';
                text += '<div>' + desc + '</div>';
                text += '<div><tt>' + self.escapeHTML(entry.lat) + '/' + self.escapeHTML(entry.lon) + '</tt></div>';

                if (typeof entry.image !== 'undefined') {
                    text += "<div style='text-align:center'><img src='" + entry.image.thumbnail_url + "' style='max-width:100%' /></div>";
                    text = "<div style='width:200px'>" + text + '</div>';
                }

                if (entry.actions && entry.actions.length > 0) {
                    text += "<div style='display:flex;flex-wrap:wrap;'>";
                    for (const action of entry.actions) {
                        let button_label = self.escapeHTML(action.label);
                        if (action.commons_icon) {
                            const icon_url = 'https://commons.wikimedia.org/wiki/Special:Redirect/file/' + encodeURIComponent(action.commons_icon) + '?width=32px&height=32px';
                            button_label = "<img src='" + icon_url + "' style='width:32px'/>";
                        }
                        text += "<div class='mr-1 mb-1'><button type='button' class='btn btn-sm btn-" + (action.type || 'outline-dark') + " popup-button' action='" + action.action + "'>" + button_label + '</button></div>';
                    }
                    text += '</div>';
                }

                const options = { radius: (layer.radius || 10), weight: (layer.weight || 1), color: layer.color };
                L.circleMarker({ lat: entry.lat, lon: entry.lon }, options)
                    .bindPopup(text)
                    .on('popupopen', (ev) => self.openMarker(ev, layer, entry, entry_num))
                    .addTo(markers);
                entry.marker = markers;
            }

            return markers.getBounds();
        },
        copyStringToClipboard(str) {
            const el = document.createElement('textarea');
            el.value = str;
            el.setAttribute('readonly', '');
            el.style = { position: 'absolute', left: '-9999px' };
            document.body.appendChild(el);
            el.select();
            document.execCommand('copy');
            document.body.removeChild(el);
        },
        openMarker(ev, layer, entry, entry_num) {
            const self = this;
            const popup = ev.popup._container;
            for (const s of popup.querySelectorAll('span.popup-copy')) {
                const text = s.getAttribute('text');
                s.addEventListener('click', () => {
                    self.last_clipboard_text = text;
                    self.copyStringToClipboard(text);
                    s.innerHTML = "<span style='color:green'>✓</span>";
                });
            }
            for (const button of popup.querySelectorAll('button.popup-button')) {
                const action = button.getAttribute('action');
                button.addEventListener('click', () => self.handle_action(action, layer, entry, entry_num));
            }
            self.$emit('open-marker', { layer, entry });
        },
        handle_action(action, layer, entry, entry_num) {
            const self = this;
            const source = self.data.sources[layer.source];
            const fn_name = 'action_' + action;
            if (typeof source[fn_name] === 'function') {
                source[fn_name]({ layer, entry, entry_num, last_clipboard_text: self.last_clipboard_text }, (do_update) => {
                    if (do_update) self.updateSourceLayers(layer.source);
                });
            } else {
                console.log('Source ' + layer.source + ' has no function ' + fn_name);
                alert('Not implemented yet');
            }
        },
        createFromData() {
            const self = this;
            const map_element = self.$el.querySelector('div.wikidatamap_map');
            if (!map_element) {
                setTimeout(() => self.createFromData(), 100);
                return;
            }
            map_element.style.height = self.$el.offsetHeight + 'px';

            self.map = L.map(map_element, { drawControl: false });
            L.tileLayer('https://maps.wikimedia.org/osm-intl/{z}/{x}/{y}.png', {
                attribution: '&copy; <a href="http://osm.org/copyright">OpenStreetMap</a> contributors',
            }).addTo(self.map);

            let bounds;
            self.map_layers = [];
            for (const layer of self.data.layers) {
                const fg = L.featureGroup();
                const name = "<div style='display:inline-block;background-color:" + layer.color + ";border:1px solid " + layer.color + ";width:12px;height:12px;padding-top:3px;padding-right:3px;opacity:1.0;'></div> " + layer.name;
                self.map_layers[name] = fg;
                layer.map_layer = fg;
                const layer_bounds = self.refillLayer(layer);
                if (typeof bounds === 'undefined') bounds = layer_bounds;
                else bounds.extend(layer_bounds);
                if (layer.visible_from_start) fg.addTo(self.map);
            }

            L.control.layers(null, self.map_layers).addTo(self.map);
            self.map.fitBounds(bounds);
            self.updateLayers();
            self.map.on('moveend', () => self.updateLayers());
            self.map.on('viewreset', () => self.updateLayers());
        },
    },
    template: `
<div class='mb-1'>
    <div v-if='loaded'>
        <div class='wikidatamap_map' style='width:100%; height:300px'></div>
        <div style="font-size:9pt;">
            <span v-for="(source,source_id) in data.sources" v-if='(source.status||"")!=""' class="wikidatamap_note">
                {{source.name}}:{{source.status}}
            </span>
            &nbsp;
            <span v-for="(layer,layer_id) in data.layers" v-if='(layer.status||"")!=""' class="wikidatamap_note">
                {{layer.name}}:{{layer.status}}
            </span>
        </div>
    </div>
    <div v-else><i tt='loading'></i></div>
</div>`,
};
