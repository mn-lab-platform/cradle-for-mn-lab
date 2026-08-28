/**
 * <mastodon-button> component – share a message/URL to a user-chosen
 * Mastodon instance.  The last-used instance is persisted in localStorage.
 *
 * Props:
 *   message {String} – text to share
 *   target  {String} – URL to append after the message
 *
 * Usage:
 *   <mastodon-button message="Hello" target="https://example.org"></mastodon-button>
 */

import { state } from './state.js';

export default {
    name: 'mastodon-button',
    props: ['message', 'target'],
    data() {
        return { instance: '', ls_key: 'mastodon-instance' };
    },
    created() {
        this.instance = localStorage.getItem(this.ls_key) || '';
    },
    mounted() {
        if (state.tt) state.tt.updateInterface(this.$el);
    },
    updated() {
        if (state.tt) state.tt.updateInterface(this.$el);
    },
    methods: {
        onclick() {
            if (this.instance !== '') return this.open_tab();
            this.edit_instance(() => this.open_tab());
        },
        edit_instance(callback) {
            const tt = state.tt;
            const prompt_text = tt ? tt.t('enter_mastodon_instance') : 'Enter your Mastodon instance (e.g. mastodon.social)';
            const instance = window.prompt(prompt_text, this.instance);
            if (instance) {
                localStorage.setItem(this.ls_key, instance);
                this.instance = instance;
                if (typeof callback === 'function') callback();
            }
        },
        open_tab() {
            const url = 'https://' + this.instance + '/share?text=' +
                encodeURIComponent(this.message) + '%0A' + encodeURIComponent(this.target);
            window.open(url, 'mastodon').focus();
        },
    },
    template: `
<div class="btn-group">
    <button href="#" rel="noreferrer noopener" target="mastodon" class="mastodon-button btn btn-outline-secondary" tt="mastodon_share_label" @click='onclick'>
    </button>
    <button v-if="instance!=''" href="#" @click.prevent="edit_instance" class="btn btn-outline-secondary" :tt_title="instance">✏️</button>
</div>`,
};
