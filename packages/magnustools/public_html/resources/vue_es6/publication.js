/**
 * <publication> component – displays a Wikidata publication with authors,
 * journal, volume, issue, pages, and date.  Requires `state.wd` to be set.
 *
 * Props:
 *   item        {String} – Wikidata item ID of the publication, e.g. "Q42"
 *   num_authors {Number} – max authors before "et al." truncation (default 2)
 *
 * Usage:
 *   <publication item="Q21972555" num_authors="3"></publication>
 */

import { state } from './state.js';
import { loadItems } from './wd-compat.js';

export default {
    name: 'publication',
    props: ['item', 'num_authors'],
    data() {
        return {
            loaded: false,
            i: {},
            meta_props: ['P698', 'P356'],
            authors: [],
            journal_q: '',
            et_al: false,
            max_authors_before_et_al: 2,
        };
    },
    created() {
        const me = this;
        me.journal_q = '';
        if (typeof me.num_authors !== 'undefined') me.max_authors_before_et_al = me.num_authors * 1;

        loadItems(state.wd, [me.item]).then(() => {
            me.i = state.wd.getItem(me.item);
            let cnt = 1;
            if (typeof me.i !== 'undefined') {
                if (me.i.hasClaims('P1433')) {
                    me.journal_q = me.i.getClaimItemsForProperty('P1433', true)[0];
                }
                for (const claim of me.i.getClaimsForProperty('P2093')) {
                    let pos = (((claim.qualifiers || {}).P1545 || [])[0] || {});
                    pos = (typeof pos === 'undefined') ? cnt++ : pos.datavalue.value * 1;
                    me.authors[pos - 1] = { label: claim.mainsnak.datavalue.value };
                }
                for (const claim of me.i.getClaimsForProperty('P50')) {
                    let pos = (((claim.qualifiers || {}).P1545 || [])[0] || {});
                    pos = (typeof pos === 'undefined') ? cnt++ : pos.datavalue.value * 1;
                    me.authors[pos - 1] = { q: claim.mainsnak.datavalue.value.id };
                }
                while (me.authors.length > me.max_authors_before_et_al) {
                    me.authors.pop();
                    me.et_al = true;
                }
            }
            me.loaded = true;
        });
    },
    template: `
<div v-if='loaded'>
    <div v-if='typeof i=="undefined"'><i>Can't find publication "{{item}}"</i></div>
    <div v-else style='display:flex;flex-direction:column'>
        <div style='font-weight:bold'>
            <a class='scholia' target='_blank' :href='"https://tools.wmflabs.org/scholia/work/"+item'>{{i.getLabel()}}</a>
        </div>
        <div>
            <span v-for='(a,pos) in authors'>
                <span v-if='pos>0'>, </span>
                <span v-if='typeof a.q!="undefined"'>
                    <a :href='"https://tools.wmflabs.org/scholia/author/"+a.q' target='_blank' class='scholia'>
                        <wd-link :item='a.q' as_text='1'></wd-link>
                    </a>
                </span>
                <span v-if='typeof a.label!="undefined"'>{{a.label}}</span>
            </span>
            <span v-if='et_al'><i>, et al.</i></span>
        </div>
        <div>
            <span v-if='journal_q!=""'>
                <i>
                    <a :href='"https://tools.wmflabs.org/scholia/venue/"+journal_q' class='scholia' target='_blank'>
                        <wd-link :item='journal_q' as_text='1'></wd-link>
                    </a>
                </i>
            </span>
            <span v-if='i.hasClaims("P478")'>vol {{i.getFirstStringForProperty("P478")}}</span>
            <span v-if='i.hasClaims("P433")'>&nbsp;issue {{i.getFirstStringForProperty("P433")}}</span>
            <span v-if='i.hasClaims("P304")'>, {{i.getFirstStringForProperty("P304")}}</span>
            <span v-if='i.hasClaims("P577")'>,
                <wd-date :tv='(i.getClaimsForProperty("P577",true))[0].mainsnak.datavalue.value'></wd-date>
            </span>
        </div>
        <div v-for='prop in meta_props'>
            <div v-if='i.hasClaims(prop)' style='display:flex;flex-direction:row'>
                <div><wd-link :item='prop' as_text='1'></wd-link>:&nbsp;</div>
                <div v-for='v in i.getStringsForProperty(prop)'>
                    <a class='external' target="_blank" :href='"https://www.ncbi.nlm.nih.gov/pubmed/?term="+v'>{{v}}</a>
                </div>
            </div>
        </div>
    </div>
</div>`,
};
