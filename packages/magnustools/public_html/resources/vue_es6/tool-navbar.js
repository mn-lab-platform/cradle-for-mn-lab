/**
 * <tool-navbar> component – Bootstrap 4 navbar with a tool-name link, a
 * ToolTranslate language-switcher dropdown, and named slots for extra items.
 *
 * Requires `state.tt` (ToolTranslation instance) to enable translations and
 * the language-switcher.
 *
 * Slots:
 *   left  – additional nav items on the left side
 *   right – content on the right side of the navbar
 *
 * Usage:
 *   <tool-navbar>
 *     <template #left><li class="nav-item">…</li></template>
 *     <template #right><span>…</span></template>
 *   </tool-navbar>
 */

import { state } from './state.js';

export default {
	name: 'tool-navbar',
	mounted() {
		if (state.tt) {
			state.tt.updateInterface(this.$el);
			state.tt.addILdropdown('#tooltranslate_wrapper');
		}
	},
	template: `
<nav class="navbar navbar-expand-lg bg-light" data-bs-theme="light">
    <div class="container-fluid">
    <button class="navbar-toggler" type="button" data-bs-toggle="collapse"
        data-bs-target="#navbarSupportedContent" aria-controls="navbarSupportedContent"
        aria-expanded="false" aria-label="Toggle navigation">
        <span class="navbar-toggler-icon"></span>
    </button>
    <div class="collapse navbar-collapse" id="navbarSupportedContent">
        <ul class="navbar-nav me-auto">
            <li class="nav-item" style='margin-right:10px;'>
                <div class="btn-group" style='margin-top:9px;'>
                    <a href='#/' class="btn btn-light" tt='toolname'></a>
                </div>
            </li>
            <li class="nav-item active">
                <div id='tooltranslate_wrapper'></div>
            </li>
            <slot name='left'></slot>
        </ul>
        <slot name='right'></slot>
        <a style="margin:0px;padding:0px;margin-top:4px;margin-left:10px;" href="/wiki/" target='_blank'>
            <img src="https://pac.cenagis.edu.pl/uploaded/img/2026/06/mare_nostrum_logo.png"
                tt_title="wmf_powered" border="0" width="32px">
        </a>
    </div>
    </div>
</nav>`,
};
