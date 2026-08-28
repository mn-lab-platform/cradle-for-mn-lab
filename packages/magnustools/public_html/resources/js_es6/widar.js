/**
 * WiDaR (Wikidata Remote editor) client — ES6 module, jQuery-free.
 *
 * Migration from the old js/widar.js:
 *
 *   Before (global, jQuery, callback):
 *     <script src=".../js/widar.js"></script>
 *     var widar = new WiDaR(function () { ... });
 *
 *   After (ES6 module, fetch, async/await):
 *     import { WiDaR } from '.../js_es6/widar.js';
 *     const widar = await WiDaR.create();          // logs in automatically
 *     if (widar.isLoggedIn()) { ... }
 *
 *   Or without auto-login:
 *     const widar = new WiDaR();
 *     await widar.getInfo();
 */

const DEFAULT_API = '/widar/index.php';

async function fetchJSON(url, params = {}) {
    const target = new URL(url, location.href);
    for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
    const res = await fetch(target);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export class WiDaR {
    /**
     * @param {string} [api] WiDaR API endpoint
     */
    constructor(api) {
        this.api = api || DEFAULT_API;
        this.is_logged_in = false;
        this.userinfo = {};
        this.tool_hashtag = '';
    }

    /**
     * Factory that creates an instance and fetches login state.
     * @param {string} [api] WiDaR API endpoint
     * @returns {Promise<WiDaR>}
     */
    static async create(api) {
        const instance = new WiDaR(api);
        await instance.getInfo();
        return instance;
    }

    isLoggedIn() {
        return this.is_logged_in;
    }

    getUserName() {
        if (!this.isLoggedIn()) return undefined;
        return this.userinfo.name;
    }

    /**
     * Fetch login / rights info from the WiDaR API.
     */
    async getInfo() {
        try {
            const d = await fetchJSON(this.api, { action: 'get_rights', botmode: 1 });
            this.is_logged_in = false;
            this.userinfo = {};
            if (d?.result?.query?.userinfo) {
                this.userinfo = d.result.query.userinfo;
                if (this.userinfo.name) this.is_logged_in = true;
            }
        } catch {
            this.is_logged_in = false;
            this.userinfo = {};
        }
    }

    /**
     * Run a generic Wikidata API action through WiDaR.
     * @param {Object} o  The action payload (passed as JSON)
     * @returns {Promise<Object>} API response
     */
    async genericAction(o) {
        return fetchJSON(this.api, {
            action: 'generic',
            json: JSON.stringify(o),
            tool_hashtag: this.tool_hashtag,
            botmode: 1,
        });
    }

    // ── HTML helpers ─────────────────────────────────────────────────────

    escapeAttribute(s) {
        return s
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#x27;')
            .replace(/\//g, '&#x2F;');
    }

    getLoginLink(text) {
        return `<a target='_blank' href='${this.api}?action=authorize'>${text}</a>`;
    }

    getUserLink(text) {
        if (this.is_logged_in) {
            const name = this.getUserName();
            const href = '//www.wikidata.org/wiki/User:' + this.escapeAttribute(encodeURIComponent(name));
            return `<a target='_blank' href='${href}'>${name}</a>`;
        }
        return this.getLoginLink(text);
    }
}

export default WiDaR;
