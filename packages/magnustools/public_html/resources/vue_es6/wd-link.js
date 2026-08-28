/**
 * <wd-link> component – renders a link to a Wikidata entity (item, property,
 * or lexeme), loading the label via the WikiData batch API.
 *
 * <wd-desc> component – renders a Wikidata entity description, with optional
 * autodesc fallback or primary display.
 *
 * Both components use a shared internal WikiData instance (wd_link_wd) that
 * is created automatically.  You may optionally pass a custom `wd` instance
 * as a prop to use a different one (e.g. the shared `state.wd`).
 *
 * Props for <wd-link>:
 *   item        {String}  – entity ID, e.g. "Q42", "P31", "L123"
 *   wd          {Object}  – WikiData instance (optional override)
 *   label       {String}  – fixed label (skips API lookup)
 *   as_text     {Boolean} – render as plain text instead of a link
 *   smallq      {Boolean} – append the item ID in small brackets
 *   language    {String}  – language code for label lookup
 *   string_prop {String}  – property ID; shows the value of this string
 *                           property next to the label
 *
 * Props for <wd-desc>:
 *   item              {String}  – entity ID
 *   wd                {Object}  – WikiData instance (optional override)
 *   language          {String}  – language code
 *   mode              {String}  – "long" enables long autodesc mode
 *   autodesc_fallback {Boolean} – show autodesc when manual description is empty
 *   autodesc_first    {Boolean} – show autodesc by default (toggle available)
 *
 * Usage:
 *   <wd-link item="Q42"></wd-link>
 *   <wd-link item="Q42" as_text="1" language="de"></wd-link>
 *   <wd-desc item="Q42" autodesc_fallback="1"></wd-desc>
 */

import { state } from './state.js';
import { loadItems } from './wd-compat.js';

const WD_LINK_BASE = 'https://www.wikidata.org/wiki/';
const WD_NS_PREFIXES = { Q: '', P: 'Property:', L: 'Lexeme:' };

// Shared WikiData instance used when no `wd` prop is supplied.
// Prefers state.wd if set; otherwise creates a private instance lazily.
let _wd_link_wd = null;
function getDefaultWd() {
    if (state.wd) return state.wd;
    if (!_wd_link_wd) _wd_link_wd = new WikiData();
    return _wd_link_wd;
}

// ─── helpers ────────────────────────────────────────────────────────────────

function normalizeItemId(item) {
    if (typeof item === 'undefined') return '';
    if (/^\d+$/.test('' + item)) return 'Q' + item;
    return ('' + item).toUpperCase();
}

function itemTitle(item) {
    const id = normalizeItemId(item);
    const ns = WD_NS_PREFIXES[id[0]] || '';
    return ns + id.replace('-', '#');
}

// ─── <wd-link> ───────────────────────────────────────────────────────────────

export const WdLink = {
    name: 'wd-link',
    props: ['item', 'wd', 'label', 'as_text', 'smallq', 'language', 'string_prop'],
    data() {
        return { use_label: '', url: '', string_prop_value: '', loadSeq: 0 };
    },
    created() {
        this._loadItem();
    },
    watch: {
        item() { this._loadItem(); },
    },
    methods: {
        _loadItem() {
            const me = this;
            const seq = ++me.loadSeq;
            me.string_prop_value = '';
            if (typeof me.item === 'undefined' || me.item === '') return;
            me.use_label = normalizeItemId(me.item);
            me.url = WD_LINK_BASE + itemTitle(me.item);

            if (typeof me.label !== 'undefined' && me.label !== '') {
                me.use_label = me.label;
                return;
            }

            const wdInstance = me.wd || getDefaultWd();
            loadItems(wdInstance, [normalizeItemId(me.item)]).then(() => {
                if (seq !== me.loadSeq) return;
                const i = wdInstance.getItem(normalizeItemId(me.item));
                if (typeof i === 'undefined') return;
                me.use_label = (typeof me.language === 'undefined') ? i.getLabel() : i.getLabel(me.language);
                if (typeof me.string_prop !== 'undefined') {
                    me.string_prop_value = i.getStringsForProperty(me.string_prop).join('; ');
                }
            });
        },
        getItemID() { return normalizeItemId(this.item); },
    },
    template: `
<span v-if='item=="LAST"'>LAST</span>
<span v-else-if='typeof item!="undefined"'>
    <span v-if='as_text' class="wd-link-as-text">{{use_label}}</span>
    <a v-else :href='url' target='_blank' class='wikidata'>{{use_label}}</a>
    <small v-if='string_prop_value!=""'>({{string_prop_value}})</small>
    <small v-if='smallq'>[{{getItemID()}}]</small>
</span>`,
};

// ─── <wd-desc> ───────────────────────────────────────────────────────────────

export const WdDesc = {
    name: 'wd-desc',
    props: ['item', 'autodesc_fallback', 'autodesc_first', 'wd', 'language', 'mode'],
    data() {
        return { loaded: false, description: '', use_autodesc: false, show_autodesc: false, loadSeq: 0 };
    },
    created() {
        this._loadDesc();
    },
    watch: {
        item() { this._loadDesc(); },
    },
    methods: {
        _loadDesc() {
            const me = this;
            const seq = ++me.loadSeq;
            me.loaded = false;
            me.description = '';
            me.show_autodesc = (me.autodesc_first * 1 > 0);
            me.use_autodesc = !!(me.autodesc_first || me.autodesc_fallback);
            if (me.getItemID() === '') return;

            const wdInstance = me.wd || getDefaultWd();
            loadItems(wdInstance, [me.getItemID()]).then(() => {
                if (seq !== me.loadSeq) return;
                const i = wdInstance.getItem(me.getItemID());
                if (typeof i === 'undefined') return;
                me.description = i.getDesc(me.language);
                if (me.description === '' && me.use_autodesc) me.show_autodesc = true;
                me.loaded = true;
            });
        },
        getItemID() { return normalizeItemId(this.item); },
    },
    template: `
<span>
    <span v-if='loaded'>
        <span v-if='show_autodesc'>
            <autodesc :item='item' :mode='mode=="long"?"long":""' :key='item'/>
        </span>
        <span v-else>{{description}}</span>
        <span v-if='use_autodesc && description!=""' style='margin-left:0.2rem;'>
            <a href='#' @click.prevent='show_autodesc=!show_autodesc' :title='"show "+(show_autodesc?"manual":"autodesc")'>↻</a>
        </span>
    </span>
    <span v-else>...</span>
</span>`,
};

// Default export is the more commonly used component.
export default WdLink;
