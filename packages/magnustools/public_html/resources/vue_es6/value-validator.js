/**
 * <value-validator> component – an editable input that validates a value for a
 * given Wikidata property, based on its datatype and format constraints.
 *
 * Requires `state.wd` (WikiData instance) and optionally `state.tt`.
 *
 * Supported datatypes:
 *   external-id, commonsMedia, P373 (Commons category), string,
 *   monolingualtext, time, globe-coordinate (via wbparsevalue)
 *
 * Props:
 *   prop          {String}  – property ID, e.g. "P31"
 *   init          {String}  – initial string value
 *   buttons       {Boolean} – show ✔/✘ action buttons
 *   snak          {Object}  – pre-fill from an existing snak (datavalue + datatype)
 *   hide_property {Boolean} – hide the property link shown on invalid input
 *
 * Events emitted:
 *   setvalue {Object} – { is_valid, string_value, statement }  (on each keystroke)
 *   enter    {Object} – same as setvalue, on Enter key
 *   cancel           – on Escape key
 *
 * Usage:
 *   <value-validator prop="P21" @enter="onSave" @cancel="onCancel"></value-validator>
 */

import { state, wikidataApiUrl, commonsApiUrl, ttMixin } from './state.js';
import { apiGetJSON } from './api-request.js';
import { loadItems, sparqlItems } from './wd-compat.js';

export default {
    name: 'value-validator',
    mixins: [ttMixin],
    props: ['prop', 'init', 'buttons', 'snak', 'hide_property'],
    directives: {
        focus: {
            inserted(el) { el.focus(); },
        },
    },
    data() {
        return {
            string_value: '',
            p: {},
            initialized: false,
            ready: false,
            validity_cache: {},
            is_valid: false,
            datatype: '',
            helper_q: '',
            helper_url: '',
            helper_commons_file: '',
            parsed_datavalue: {},
            timeout_handle: '',
            language_code: '',
            validity_state: '',  // '', 'valid', or 'invalid'
            validity_title: '',
        };
    },
    created() {
        if (typeof this.init !== 'undefined') this.string_value = this.init;
        if (typeof this.snak !== 'undefined') this.initFromSnak(this.snak, () => this.initProperty());
        else this.initProperty();
    },
    beforeDestroy() {
        clearTimeout(this.timeout_handle);
    },
    methods: {
        initProperty() {
            const me = this;
            loadItems(state.wd, [me.prop]).then(() => {
                me.p = state.wd.getItem(me.prop);
                me.ready = (typeof me.p !== 'undefined');
                if (me.ready) me.datatype = me.p.getDataytpe();
                me.initialized = true;
                me.checkValidValue('setvalue');
            });
        },
        initFromSnak(snak, callback) {
            const me = this;
            me.parsed_datavalue = snak.datavalue;
            if (snak.datatype === 'monolingualtext') {
                me.language_code = snak.datavalue.value.language;
                me.string_value = snak.datavalue.value.text;
                return callback();
            }
            if (snak.datatype === 'commonsMedia') {
                me.string_value = snak.datavalue.value;
                return callback();
            }
            apiGetJSON(wikidataApiUrl(), {
                action: 'wbformatvalue',
                datavalue: JSON.stringify(snak.datavalue),
                datatype: snak.datatype,
                format: 'json',
            }).then((d) => {
                const tmp = document.createElement('div');
                tmp.innerHTML = d.result;
                me.string_value = tmp.textContent;
                callback();
            }).catch(() => {
                callback();
            });
        },
        onKeyRelease() {
            clearTimeout(this.timeout_handle);
            this.timeout_handle = setTimeout(() => this.checkValidValue('setvalue'), 500);
        },
        onKeyEscape() { this.$emit('cancel'); },
        onKeyEnter() { this.checkValidValue('enter'); },
        checkValidValue(event_name) {
            const me = this;
            me.isValidValue(() => {
                if (me.is_valid) {
                    let ret = {
                        is_valid: true,
                        string_value: me.string_value.trim(),
                        statement: {
                            mainsnak: { snaktype: 'value', property: me.prop, datatype: me.datatype },
                            type: 'statement',
                            rank: 'normal',
                        },
                    };
                    if (me.datatype === 'external-id') {
                        ret.statement.mainsnak.datavalue = { value: me.string_value.trim(), type: 'string' };
                    } else if (me.datatype === 'monolingualtext') {
                        ret.statement.mainsnak.datavalue = {
                            value: { text: me.string_value.trim(), language: me.language_code.toLowerCase().trim() },
                            type: 'monolingualtext',
                        };
                    } else if (me.datatype === 'commonsMedia') {
                        ret.statement.mainsnak.datavalue = { value: me.string_value.trim(), type: 'string' };
                    } else if (me.datatype === 'string') {
                        ret.statement.mainsnak.datavalue = { value: me.string_value.trim(), type: 'string' };
                    } else if (typeof me.parsed_datavalue.type !== 'undefined') {
                        ret.statement.mainsnak.datavalue = me.parsed_datavalue;
                    } else {
                        console.log(me.datatype);
                        return;
                    }
                    ret = structuredClone(ret);
                    me.$emit(event_name, ret);
                } else {
                    me.$emit(event_name, { is_valid: false });
                }
            });
        },
        resetHelpers() {
            this.helper_q = '';
            this.helper_url = '';
            this.helper_commons_file = '';
        },
        isValidValue(callback) {
            const me = this;

            if (me.string_value.trim() === '') {
                me.is_valid = false;
                me.resetHelpers();
                me.validity_state = 'valid'; // empty = valid (no input yet)
                me.validity_title = '';
                return callback();
            }

            if (typeof me.validity_cache[me.string_value] !== 'undefined') {
                const cached = me.validity_cache[me.string_value];
                me.is_valid = cached.validity;
                me.validity_title = cached.title;
                me.validity_state = cached.validity ? 'valid' : 'invalid';
                me.helper_q = cached.helper_q;
                me.helper_url = cached.helper_url;
                me.helper_commons_file = cached.helper_commons_file;
                if (typeof callback !== 'undefined') callback();
                return;
            }

            me.validity_title = '';
            me.resetHelpers();
            let ret = false;

            if (me.prop === 'P373') { // Commons category
                apiGetJSON(commonsApiUrl(), {
                    action: 'query', prop: 'info',
                    titles: 'Category:' + me.string_value.trim(),
                    format: 'json',
                }).then((d) => {
                    const is_valid = (typeof d.query.pages['-1'] === 'undefined');
                    if (is_valid) me.helper_url = 'https://commons.wikimedia.org/wiki/Category:' + encodeURIComponent(me.string_value.replace(/ /g, '_'));
                    me.setValidity(is_valid, callback);
                }).catch(() => {
                    me.setValidity(false, callback);
                });
            } else if (me.datatype === 'commonsMedia') {
                apiGetJSON(commonsApiUrl(), {
                    action: 'query', prop: 'info',
                    titles: 'File:' + me.string_value.trim(),
                    format: 'json',
                }).then((d) => {
                    const is_valid = (typeof d.query.pages['-1'] === 'undefined');
                    if (is_valid) me.helper_commons_file = me.string_value.trim();
                    me.setValidity(is_valid, callback);
                }).catch(() => {
                    me.setValidity(false, callback);
                });
            } else if (me.datatype === 'external-id') {
                if (me.p.hasClaims('P1630')) {
                    const url = me.p.getFirstStringForProperty('P1630');
                    me.helper_url = url.replace(/\$1/, me.string_value.trim());
                }
                if (me.p.hasClaims('P1793')) {
                    for (const v of me.p.getClaimsForProperty('P1793')) {
                        const pattern = new RegExp(v.mainsnak.datavalue.value);
                        if (pattern.test(me.string_value)) ret = true;
                    }
                    if (!ret && state.tt) me.validity_title = state.tt.t('regexp_fail');
                } else {
                    ret = true;
                }
                if (ret && me.p.hasClaimItemLink('P2302', 'Q21502410')) { // Distinct value constraint
                    const sparql = 'SELECT ?q { ?q wdt:' + me.prop + ' "' + me.string_value.trim() + '"}';
                    return sparqlItems(state.wd, sparql).then((data) => {
                        if (data.length > 0) {
                            if (state.tt) me.validity_title = state.tt.t('external_id_already_used', { params: [data[0]] });
                            me.helper_q = data[0];
                        }
                        me.setValidity(data.length === 0, callback);
                    }).catch(() => {
                        me.setValidity(false, callback);
                    });
                }
                me.setValidity(ret, callback);
            } else if (me.datatype === 'string') {
                me.setValidity(true, callback);
            } else if (me.datatype === 'monolingualtext') {
                me.setValidity(me.isValidLanguageCode(me.language_code), callback);
            } else {
                apiGetJSON(wikidataApiUrl(), {
                    action: 'wbparsevalue',
                    datatype: me.datatype,
                    values: me.string_value,
                    format: 'json',
                }).then((d) => {
                    me.parsed_datavalue = {};
                    if (typeof d.error === 'undefined') {
                        me.parsed_datavalue = { value: d.results[0].value, type: d.results[0].type };
                        me.setValidity(true, callback);
                    } else {
                        me.setValidity(false, callback);
                    }
                }).catch(() => {
                    me.setValidity(false, callback);
                });
            }
        },
        isValidLanguageCode(lang) {
            return /^\S{2,}$/.test(lang);
        },
        setValidity(validity, callback) {
            const me = this;
            me.is_valid = validity;
            me.validity_state = validity ? 'valid' : 'invalid';
            if (validity) me.validity_title = '';
            const result = {
                validity,
                helper_q: me.helper_q,
                title: me.validity_title,
                helper_url: me.helper_url,
                helper_commons_file: me.helper_commons_file,
            };
            me.validity_cache[me.string_value] = result;
            if (typeof callback !== 'undefined') callback();
        },
    },
    template: `
<div style='display:inline-block;' v-if='initialized'>
    <div v-if='ready'>
        <div style='display:flex;'>
            <input v-if='datatype=="monolingualtext"' type='text' v-model='language_code'
                class='form-control language_validator' @keyup='onKeyRelease' placeholder='lang' />
            <input type='text' class='form-control value_validator' v-model='string_value'
                :class="{'is-valid': validity_state==='valid', 'is-invalid': validity_state==='invalid'}"
                :title='validity_title'
                @keyup.esc='onKeyEscape' @keyup.enter='onKeyEnter' @keyup='onKeyRelease'
                :placeholder='datatype' v-focus />
            <div v-if='typeof buttons!="undefined"' style='display:flex;'>
                <button v-if='is_valid' class='btn btn-success' @click.prevent='onKeyEnter'><span style='color:white'>✔</span></button>
                <button class='btn btn-danger' @click.prevent='onKeyEscape'><span style='color:white'>✘</span></button>
            </div>
        </div>
        <span v-if='typeof parsed_datavalue.type!="undefined"'>
            <div v-if='parsed_datavalue.type=="time"'>
                <select v-model='parsed_datavalue.value.precision' class='custom-select' style='width:auto'>
                    <option value='11' tt='day'></option>
                    <option value='10' tt='month'></option>
                    <option value='9' tt='year'></option>
                    <option value='8' tt='decade'></option>
                    <option value='7' tt='century'></option>
                </select>
                <select v-model='parsed_datavalue.value.calendarmodel' class='custom-select' style='width:auto'>
                    <option value='http://www.wikidata.org/entity/Q1985727' tt='gregorian'></option>
                    <option value='http://www.wikidata.org/entity/Q1985786' tt='julian'></option>
                </select>
            </div>
            <div v-else-if='parsed_datavalue.type=="globecoordinate"'>
                <div>{{parsed_datavalue.value.latitude}}/{{parsed_datavalue.value.longitude}} [{{parsed_datavalue.value.precision}}]</div>
                <div><wd-link :item='parsed_datavalue.value.globe.replace(/^.+\\/,"")\'></wd-link></div>
            </div>
        </span>
        <span v-if='helper_url!=""' class="alert alert-light">
            <a class='external' target='_blank' :href='helper_url' :title='p.getLabel()'>{{string_value}}</a>
        </span>
        <span v-if='helper_q!=""' class="alert alert-info">
            <b><small><wd-link :item='helper_q' smallq='1'></wd-link></small></b>
        </span>
        <span v-if='helper_commons_file!=""'>
            <commons-thumbnail :filename='helper_commons_file' :height='64'></commons-thumbnail>
        </span>
        <span v-if='!is_valid && string_value.trim()!="" && !hide_property'>
            <small><wd-link :item='prop' :label='prop'></wd-link></small>
        </span>
    </div>
    <div v-else>
        PROBLEM WITH PROPERTY "{{prop}}"
    </div>
</div>`,
};
