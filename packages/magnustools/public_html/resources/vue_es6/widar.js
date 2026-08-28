/**
 * <widar> component – manages Wikidata OAuth login state and provides helper
 * methods for making authenticated Wikidata API edits via the Widar proxy.
 *
 * After mounting, the component instance is stored in `state.widar` so that
 * other components can call `state.widar.run(...)` etc.
 *
 * Props: none
 *
 * Slots:
 *   loggedin  – shown when the user is logged in (default: username + link)
 *   loggedout – shown when not logged in (default: "log_into_widar" i18n key)
 *
 * Public API (call via state.widar.*):
 *   run(params, callback, number_of_tries)
 *   newClaimDate(prop, dateString)        → claim object
 *   newClaimEntity(prop, targetQ)         → claim object
 *   newClaimString(prop, text)            → claim object
 *   runWBEditEntity(q, data, summary, tool_hashtag, callback)
 *   addClaimToItem(q, claim, summary, tool_hashtag, callback)
 *   setLabel(q, lang, label, summary, tool_hashtag, callback)
 *   setDescription(q, lang, desc, summary, tool_hashtag, callback)
 *   getUserName()                         → String
 *
 * Usage:
 *   <widar>
 *     <template #loggedin>Welcome!</template>
 *     <template #loggedout>Please log in.</template>
 *   </widar>
 */

import { state, setWidar, ttMixin } from './state.js';
import { apiGet, apiPost } from './api-request.js';

export default {
    name: 'widar',
    mixins: [ttMixin],
    props: [],
    data() {
        return {
            is_logged_in: false,
            userinfo: {},
            widar_api: '/widar/index.php',
            loaded: false,
            toolname: '',
            maximum_number_of_tries: -1,
            last_error: '',
        };
    },
    created() {
        // Register this instance as the global widar so other components can use it.
        setWidar(this);
        if (state.widar_api_url) this.widar_api = state.widar_api_url;
        this.checkLogin();
    },
    methods: {
        checkLogin() {
            const me = this;
            apiGet(me.widar_api, { action: 'get_rights', botmode: 1 }, 'json')
            .then((d) => {
                me.loaded = true;
                if (d.result && d.result.query && d.result.query.userinfo) {
                    me.is_logged_in = true;
                    me.userinfo = d.result.query.userinfo;
                }
            });
        },

        run(params, callback, number_of_tries = 0) {
            const me = this;
            if (me.maximum_number_of_tries > 0 && number_of_tries > me.maximum_number_of_tries) {
                console.log('Aborting after ' + number_of_tries + ' attempts');
                console.log(me.last_error);
                return callback();
            }
            if (me.toolname !== '' && typeof params.tool_hashtag === 'undefined') {
                params.tool_hashtag = me.toolname;
            }
            params.botmode = 1;
            apiPost(me.widar_api, params, 'json')
            .then((d) => {
                if (d.error !== 'OK') {
                    if (
                        d.error.match(/Invalid token/) ||
                        d.error.match(/happen/) ||
                        d.error.match(/Problem creating item/) ||
                        (params.action !== 'create_redirect' && d.error.match(/failed/))
                    ) {
                        me.last_error = d.error;
                        console.log('ERROR (re-trying)', params, d);
                        setTimeout(() => me.run(params, callback, number_of_tries + 1), 500);
                    } else {
                        console.log('ERROR (aborting)', params, d);
                        callback(d);
                    }
                } else {
                    callback(d);
                }
            }).catch(() => {
                console.log('Again', params);
                me.last_error = 'POST fail';
                me.run(params, callback, number_of_tries + 1);
            });
        },

        newClaimDate(prop, d) {
            let precision = 9;
            let year, month = '01', day = '01';
            let m;

            m = d.match(/^(\d+)-(\d+)-(\d+)$/);
            if (m) {
                precision = 11;
                year = '' + (m[1] * 1);
                month = '' + (m[2] * 1);
                day = '' + (m[3] * 1);
            } else {
                m = d.match(/^(\d+)-(\d+)$/);
                if (m) {
                    precision = 10;
                    year = '' + (m[1] * 1);
                    month = '' + (m[2] * 1);
                } else {
                    m = d.match(/^(\d+)$/);
                    if (m) {
                        precision = 9;
                        year = '' + (m[1] * 1);
                    } else return;
                }
            }

            if (month.length === 1) month = '0' + month;
            if (day.length === 1) day = '0' + day;
            const t = '+' + year + '-' + month + '-' + day + 'T00:00:00Z';

            return {
                mainsnak: {
                    snaktype: 'value',
                    property: prop,
                    datavalue: {
                        value: {
                            time: t, timezone: 0, before: 0, after: 0,
                            precision, calendarmodel: 'http://www.wikidata.org/entity/Q1985727',
                        },
                        type: 'time',
                    },
                    datatype: 'time',
                },
                type: 'statement',
                rank: 'normal',
            };
        },

        newClaimEntity(prop, target) {
            return {
                mainsnak: {
                    snaktype: 'value',
                    property: prop,
                    datavalue: {
                        value: {
                            'entity-type': 'item',
                            'numeric-id': target.replace(/\D/g, ''),
                            id: target,
                        },
                        type: 'wikibase-entityid',
                    },
                    datatype: 'wikibase-item',
                },
                type: 'statement',
                rank: 'normal',
            };
        },

        newClaimString(prop, text) {
            return {
                mainsnak: {
                    snaktype: 'value',
                    property: prop,
                    datavalue: { value: text.trim(), type: 'string' },
                },
                type: 'statement',
                rank: 'normal',
            };
        },

        runWBEditEntity(q, data, summary, tool_hashtag, callback) {
            const params = {
                action: 'generic',
                summary,
                tool_hashtag,
                json: JSON.stringify({ action: 'wbeditentity', id: q, data: JSON.stringify(data) }),
            };
            this.run(params, (d) => callback(d));
        },

        addClaimToItem(q, claim, summary, tool_hashtag, callback) {
            this.runWBEditEntity(q, { claims: [claim] }, summary, tool_hashtag, callback);
        },

        setLabelOrDescription(type, q, lang, label, summary, tool_hashtag, callback) {
            const params = {
                action: 'generic',
                summary,
                tool_hashtag,
                json: JSON.stringify({
                    action: (type === 'labels' ? 'wbsetlabel' : 'wbsetdescription'),
                    id: q, language: lang, value: label,
                }),
            };
            this.run(params, (d) => callback(d));
        },

        setLabel(q, lang, label, summary, tool_hashtag, callback) {
            this.setLabelOrDescription('labels', q, lang, label, summary, tool_hashtag, callback);
        },

        setDescription(q, lang, desc, summary, tool_hashtag, callback) {
            this.setLabelOrDescription('descriptions', q, lang, desc, summary, tool_hashtag, callback);
        },

        getUserName() { return this.userinfo.name; },
    },
    template: `
<div style='margin-left:5px;margin-right:5px;text-align:center' v-if="loaded">
    <div v-if='is_logged_in'>
        <slot name="loggedin">
            <div style='line-height:1.4em'>
                <span tt="welcome"></span><br/>
                <a class='wikidata' target='_blank' :href='"https://www.wikidata.org/wiki/User:"+encodeURIComponent(userinfo.name.replace(/ /g,"_"))'>{{userinfo.name}}</a>
            </div>
        </slot>
    </div>
    <div v-else>
        <slot name="loggedout">
            <i tt="log_into_widar"></i>
        </slot>
    </div>
</div>`,
};
