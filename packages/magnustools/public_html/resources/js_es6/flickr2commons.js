/**
 * Flickr-to-Commons transfer library — ES6 module, jQuery-free.
 *
 * Migration from the old js/flickr2commons.js:
 *
 *   Before (global, jQuery, callbacks):
 *     <script src=".../js/flickr2commons.js"></script>
 *     flickr2commons.flickr_api_key = 'YOUR_KEY';
 *     flickr2commons.checkAuth(function (status) { ... });
 *
 *   After (ES6 module, fetch, async/await):
 *     import { Flickr2Commons } from '.../js_es6/flickr2commons.js';
 *     const f2c = new Flickr2Commons({ flickrApiKey: 'YOUR_KEY' });
 *     const status = await f2c.checkAuth();
 *
 *   All public methods now return Promises (use await or .then()).
 *   The callback-based interface is gone.
 */

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const FLICKR_API  = 'https://flickr.com/services/rest';
const FLINFO      = 'https://fist.toolforge.org/flinfo/flinfo.php';
const OAUTH_BASE  = 'https://magnustools.toolforge.org/oauth_uploader.php';

const FREE_LICENSES = {
    '4':  'CC Attribution License 2.0',
    '5':  'CC Attribution-ShareAlike License 2.0',
    '8':  'United States Government Work',
    '9':  'Cc-zero',
    '10': 'Flickr-public domain mark',
    '11': 'CC Attribution License 4.0',
    '12': 'CC Attribution-ShareAlike License 4.0',
};

const FLICKR_EXTRAS = 'description,license,date_taken,geo,tags,url_o,url_l,url_m,url_q,url_s,path_alias,original_format';

// ─── helpers ─────────────────────────────────────────────────────────────────

async function fetchJSON(url, params = {}) {
    const target = new URL(url, location.href);
    for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
    const res = await fetch(target);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

async function postJSON(url, params = {}) {
    const body = new URLSearchParams(params);
    const res = await fetch(url, { method: 'POST', body });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

function flickrJSON(params, apiKey) {
    return fetchJSON(FLICKR_API, { ...params, api_key: apiKey, format: 'json', nojsoncallback: 1 });
}

function commonsJSON(params) {
    return fetchJSON(COMMONS_API, { ...params, format: 'json', origin: '*' });
}

// ─── Flickr2Commons ──────────────────────────────────────────────────────────

export class Flickr2Commons {
    /**
     * @param {Object} opts
     * @param {string} opts.flickrApiKey  Flickr API key (required)
     * @param {string} [opts.flinfo]      Override flinfo endpoint
     * @param {string} [opts.oauthBase]   Override oauth_uploader endpoint
     */
    constructor({ flickrApiKey, flinfo, oauthBase } = {}) {
        this.flickrApiKey = flickrApiKey || '';
        this.flinfo = flinfo || FLINFO;
        this.oauthBase = oauthBase || OAUTH_BASE;
        this.isAuthorized = false;
        this.userinfo = {};
    }

    // ── auth ─────────────────────────────────────────────────────────────

    async checkAuth() {
        if (this.isAuthorized) return 'OK';
        const d = await fetchJSON(this.oauthBase, { action: 'get_rights', botmode: 1 });
        this.isAuthorized = d.error === 'OK';
        if (this.isAuthorized) this.userinfo = d.result.query.userinfo;
        return d.error;
    }

    // ── filename helpers ─────────────────────────────────────────────────

    generateFilenameForCommons(file, defaultPrefix = 'Unnamed Flickr file') {
        let t = file.title
            .replace(/_/g, ' ')
            .replace(/[:/|]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\.(JPG|JPEG|PNG|TIF|TIFF)$/i, '');
        if (t.length > 230) t = t.substring(0, 230);
        if (t.trim() === '') t = defaultPrefix;
        t += ' (' + file.id + ')';
        t += '.' + file.originalformat.toLowerCase();
        return t.trim();
    }

    // ── Flickr lookups ───────────────────────────────────────────────────

    async resolveUsername(user) {
        try {
            const d = await flickrJSON({ method: 'flickr.people.findByUsername', username: user }, this.flickrApiKey);
            if (d.stat === 'ok' && d.user?.nsid) return d.user.nsid;
        } catch { /* fall through */ }
        return user;
    }

    async getUserInfo(nsid) {
        try {
            const d = await flickrJSON({ method: 'flickr.people.getInfo', user_id: nsid }, this.flickrApiKey);
            if (d.stat === 'ok' && d.person) return d.person;
        } catch { /* fall through */ }
        return undefined;
    }

    async resolveGroupName(group) {
        try {
            const d = await flickrJSON({ method: 'flickr.groups.getInfo', group_path_alias: group }, this.flickrApiKey);
            if (d.stat === 'ok' && d.group?.nsid) return d.group.nsid;
        } catch { /* fall through */ }
        return group;
    }

    // ── Flickr file listing ──────────────────────────────────────────────

    /**
     * Fetch Flickr photos matching params, across all pages.
     *
     * @param {Object}   params       Flickr search params (must include `method` and `result_key`)
     * @param {number}    maxPics      0 = unlimited
     * @param {string}    tags         Comma-separated tags (empty string to skip)
     * @param {Function} [onProgress]  Optional callback({ status, page, pages, so_far })
     * @returns {Promise<Array>} Resolved with the full array of photo objects
     */
    async getFlickrFiles(params, maxPics = 0, tags = '', onProgress) {
        if (maxPics === 0) maxPics = 999999999;
        const results = [];
        const resultKey = params.result_key;

        const fetchPage = async (page) => {
            const p = {
                ...params,
                per_page: Math.min(maxPics, 500),
                page,
                extras: FLICKR_EXTRAS,
            };
            if (tags) { p.tags = tags; p.tag_mode = 'all'; }

            const d = await flickrJSON(p, this.flickrApiKey);
            if (d.stat === 'fail') throw new Error(d.message);

            let done = false;
            for (const v of d[resultKey].photo) {
                if (!(v.license in FREE_LICENSES)) continue;
                v.url_best = v.url_o ?? v.url_l ?? v.url_m;
                if (!v.url_best) continue;
                results.push(v);
                if (results.length >= maxPics) { done = true; break; }
            }
            return { pages: d[resultKey].pages, done };
        };

        const { pages, done } = await fetchPage(1);
        onProgress?.({ status: 'RUNNING', page: 1, pages, so_far: results.length });

        if (!done && pages > 1) {
            const remaining = [];
            for (let i = 2; i <= pages; i++) remaining.push(i);

            await Promise.all(remaining.map(async (pg) => {
                if (results.length >= maxPics) return;
                await fetchPage(pg);
                onProgress?.({ status: 'RUNNING', page: pg, pages, so_far: results.length });
            }));
        }

        return results;
    }

    // ── single-photo info ────────────────────────────────────────────────

    async getFileInfoFromFlickr(photoId) {
        return flickrJSON({ method: 'flickr.photos.getInfo', photo_id: photoId }, this.flickrApiKey);
    }

    async getFileSizes(photoId) {
        return flickrJSON({ method: 'flickr.photos.getSizes', photo_id: photoId }, this.flickrApiKey);
    }

    /**
     * Check whether a Flickr photo already exists on Commons.
     * Returns o with `filename_on_commons` set if found.
     */
    async getExistingCommonsFile(o) {
        const d = await this.getFileInfoFromFlickr(o.photo_id);
        if (d.stat !== 'ok') { o.error = d.message; return o; }
        o.photo = d.photo;

        const urls = [
            `"${o.photo.owner.nsid}" ${o.photo.id} flickr`,
            `www.flickr.com/photos/${o.photo.owner.nsid}/${o.photo.id}`,
        ];
        if (o.photo.owner.path_alias) {
            urls.push(`www.flickr.com/photos/${o.photo.owner.path_alias}/${o.photo.id}`);
            urls.push(`"${o.photo.owner.path_alias}" ${o.photo.id} flickr`);
        }
        for (const u of ((o.photo.urls || {}).url || [])) urls.push(u._content);

        const results = {};
        const seen = {};
        await Promise.all(urls.map(async (url) => {
            url = url.replace(/^https?:\/\//, '');
            if (seen[url]) return;
            seen[url] = true;
            try {
                const d2 = await commonsJSON({ action: 'query', list: 'search', srnamespace: 6, srsearch: url });
                for (const v of d2.query.search) results[v.title] = v;
            } catch { /* ignore */ }
        }));

        const files = Object.keys(results);
        if (files.length > 0) o.filename_on_commons = files[0].replace(/^File:/, '');
        return o;
    }

    /**
     * Find the best (largest) available size for a photo.
     * Returns o with `best_size` set (or `error`).
     */
    async getBestSize(o) {
        const d = await this.getFileSizes(o.photo_id);
        if (d.stat !== 'ok') { o.error = d.stat; return o; }
        o.sizes = d.sizes.size;
        for (const v of o.sizes) {
            if (!o.best_size || v.width * 1 > o.best_size.width * 1) o.best_size = v;
        }
        if (!o.best_size) o.error = 'Could not find any file to transfer from Flickr';
        return o;
    }

    /**
     * Find a unique filename on Commons for a photo.
     * Returns o with `filename_on_commons` set.
     */
    async createNewFilenameForCommons(o) {
        let nameBase = (o.photo.title._content || '')
            .replace(/[[\]:/]/g, '-');
        if (nameBase.length > 200) nameBase = nameBase.substring(0, 200);
        if (nameBase === '' || /^IMG_\d+$/.test(nameBase)) nameBase = 'File from Flickr ';
        nameBase += ' (' + o.photo.id + ')';

        for (let iter = 0; ; iter++) {
            let fullName = nameBase;
            if (iter > 0) fullName += ' (' + iter + ')';
            fullName += '.' + (o.photo.originalformat || 'jpg');

            const d = await commonsJSON({ action: 'query', titles: 'File:' + fullName, prop: 'imageinfo' });
            if (d.query.pages['-1'] !== undefined) {
                o.filename_on_commons = fullName;
                return o;
            }
        }
    }

    /**
     * Get the best size and find a unique Commons filename.
     */
    async uploadUnderAnyName(o) {
        o = await this.getBestSize(o);
        if (o.error) return o;
        return this.createNewFilenameForCommons(o);
    }

    // ── information template ─────────────────────────────────────────────

    async generateInformationTemplate(o) {
        const params = { id: o.photo.id, raw: 'on', repo: 'flickr', categories: ' ', format: 'json' };
        const d = await fetchJSON(this.flinfo, params);

        if (!d.wiki || d.wiki.status !== 0) {
            const status = d.wiki?.status;
            if (status === 1) o.error = 'Flinfo server failure. Try again.';
            else if (status === 3) o.error = 'Flinfo internal error.';
            else if (status === 4) o.error = "Flinfo says 'bad user'.";
            else if (status === 5) o.error = "Flinfo says 'invalid ID'.";
            else if (status === 6) o.error = "Flinfo says 'missing ID'.";
            else o.error = 'FLinfo issue: ' + status;
            return o;
        }

        const finalDesc = (o.new_desc && o.new_desc !== '') ? o.new_desc : (d.wiki.info.desc || '');

        let w = '== {{int:filedesc}} ==\n';
        w += '{{Information\n';
        w += '| Description = ' + finalDesc + '\n';
        w += '| Source      = ' + (d.wiki.info.source || '') + '\n';
        w += '| Date        = ' + (d.wiki.info.date || '') + '\n';
        w += '| Author      = ' + (d.wiki.info.author || '') + '\n';
        w += '| Permission  = ' + (d.wiki.info.permission || '') + '\n';
        w += '| other_versions=\n';
        w += '}}\n';

        if (d.wiki.geolocation?.latitude !== undefined) {
            w += '{{Location dec|' + d.wiki.geolocation.latitude + '|' + d.wiki.geolocation.longitude + '|source:' + d.wiki.geolocation.source + '}}\n';
        }

        w += '\n=={{int:license-header}}==\n';
        for (const v of (d.wiki.licenses || [])) w += '{{' + v + '}}\n';

        if (o.auto_categories === undefined || o.auto_categories) {
            w += '\n';
            for (const v of (d.wiki.categories || [])) w += '[[' + v + ']]\n';
        }

        o.information_template = w.trim();
        return o;
    }

    // ── upload ────────────────────────────────────────────────────────────

    async uploadFileToCommons(o) {
        if (!this.isAuthorized) { o.error = 'Not authorized'; return o; }

        const params = {
            action: 'upload_from_url',
            newfile: o.filename_on_commons,
            url: o.best_size.source,
            desc: o.information_template,
            ignorewarnings: 1,
            comment: 'Transferred from Flickr via #' + (o.toolname || ''),
            rand: Math.random(),
            botmode: 1,
        };

        try {
            const d = await postJSON(this.oauthBase, params);
            if ('' + d.error === 'OK') {
                o.filename_on_commons = d.res.upload.filename;
            } else {
                o.error = d.error;
                if (d.res?.error) {
                    o.error = d.res.error.info;
                    if (d.res.error.code === 'fileexists-no-change') {
                        const m = d.res.error.info.match(/\[\[:File:(.+?)\]\]/);
                        if (m) { o.filename_on_commons = m[1]; o.error = ''; }
                    }
                }
            }
        } catch {
            o.error = 'Upload failed for unknown reasons';
        }
        return o;
    }

    // ── structured data on Commons ───────────────────────────────────────

    async checkStatement(mid, property, target) {
        const d = await commonsJSON({ action: 'wbgetentities', ids: mid });
        const entity = d.entities[mid];
        if (!entity?.statements?.[property]) return false;
        for (const statement of entity.statements[property]) {
            if (statement.mainsnak?.datavalue?.value?.id === target) return true;
        }
        return false;
    }

    async getSdcIdFromName(filenameWithPrefix) {
        const d = await commonsJSON({ action: 'query', prop: 'info', titles: filenameWithPrefix });
        for (const pageId of Object.keys(d.query.pages)) {
            return 'M' + pageId;
        }
        return undefined;
    }

    async setSdcPropQRank(sdcId, property, q, rank) {
        const data = { claims: [{ type: 'statement', mainsnak: { snaktype: 'value', property, datavalue: { type: 'wikibase-entityid', value: { id: q } } }, rank }] };
        return this.sdc({ action: 'wbeditentity', id: sdcId, data: JSON.stringify(data), format: 'json' });
    }

    async sdc(sdcParams) {
        const params = { action: 'sdc', params: JSON.stringify(sdcParams), botmode: 1 };
        try {
            return await postJSON(this.oauthBase, params);
        } catch (e) {
            return { error: e.message };
        }
    }
}

export default Flickr2Commons;
