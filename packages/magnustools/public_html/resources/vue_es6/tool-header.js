/**
 * <tool-header> — shared header for FIST tools.
 *
 * Blue gradient header with tool name, icon, docs/git/toolforge links,
 * mobile burger menu, login status, and optional extra content via slots.
 *
 * Login display reads from state.widar (set by the <widar> component).
 * A hidden <widar> is rendered automatically to trigger the login check.
 *
 * Props:
 *   title    {String} – tool display name (e.g. "WDFIST")
 *   icon     {String} – Bootstrap Icons class (e.g. "bi-images"), optional
 *   docsUrl  {String} – URL for the "Docs" link
 *   gitUrl   {String} – URL for the "Git" link (default: fist repo)
 *   loginUrl {String} – custom login URL (default: auto-detected from widar)
 *
 * Slots:
 *   right    – extra content after login status (inside burger menu on mobile)
 *   subtitle – override the default tt="toolname" subtitle
 */

import { state } from './state.js';

let _menuIdCounter = 0;

export default {
	name: 'tool-header',
	props: {
		title:    { type: String, required: true },
		icon:     { type: String, default: '' },
		docsUrl:  { type: String, default: '' },
		gitUrl:   { type: String, default: 'https://codeberg.org/magnusmanske/fist' },
		loginUrl: { type: String, default: '' },
	},
	data() {
		return {
			menuId: 'tool-header-menu-' + (++_menuIdCounter),
		};
	},
	computed: {
		widarLoaded() {
			return state.widar && state.widar.loaded;
		},
		isLoggedIn() {
			return state.widar && state.widar.is_logged_in;
		},
		userName() {
			return (state.widar && state.widar.userinfo && state.widar.userinfo.name) || '';
		},
		userUrl() {
			if (!this.userName) return '';
			return 'https://www.wikidata.org/wiki/User:' + encodeURIComponent(this.userName.replace(/ /g, '_'));
		},
		effectiveLoginUrl() {
			if (this.loginUrl) return this.loginUrl;
			// Default: widar API authorize endpoint
			if (state.widar_api_url) return state.widar_api_url + '?action=authorize';
			return 'api.php?action=authorize';
		},
	},
	mounted() {
		if (state.tt) {
			state.tt.updateInterface(this.$el);
			const wrapper = this.$el.querySelector('.tool-header-tt-wrapper');
			if (wrapper && state.tt.addILdropdown) {
				state.tt.addILdropdown(wrapper);
			}
		}
	},
	template: `
<div class="tool-header">
	<div class="container">
		<div class="d-flex justify-content-between align-items-center">
			<div>
				<h1>
					<a href="./">
						<i v-if="icon" :class="'bi ' + icon"></i>
						{{ title }}
					</a>
				</h1>
				<div class="lead">
					<slot name="subtitle"><span tt="toolname"></span></slot>
				</div>
			</div>
			<!-- Burger button (mobile only) -->
			<button class="fist-burger d-lg-none" type="button"
				data-bs-toggle="collapse" :data-bs-target="'#' + menuId"
				:aria-controls="menuId" aria-expanded="false" aria-label="Toggle navigation">
				<i class="bi bi-list"></i>
			</button>
			<!-- Links (inline on desktop, collapsed on mobile) -->
			<div class="collapse d-lg-flex align-items-center gap-3 tool-header-menu" :id="menuId">
				<div class="header-links">
					<a v-if="docsUrl" :href="docsUrl" target="_blank" title="Documentation">
						<i class="bi bi-book me-1"></i>Docs</a>
					<a :href="gitUrl" target="_blank" title="Source code">
						<i class="bi bi-code-slash me-1"></i>Git</a>
					<a href="/wiki/" target="_blank">
						<img src="https://pac.cenagis.edu.pl/uploaded/img/2026/06/mare_nostrum_logo.png"
							style="height:18px;opacity:0.8" alt="Toolforge">
					</a>
				</div>
				<!-- Login status -->
				<div class="tool-header-login">
					<span v-if="!widarLoaded" class="text-white-50"><small>Checking login…</small></span>
					<span v-else-if="isLoggedIn">
						<i class="bi bi-person-check-fill me-1"></i>
						<a :href="userUrl" target="_blank" class="tool-header-username">{{ userName }}</a>
					</span>
					<span v-else>
						<a :href="effectiveLoginUrl" class="btn btn-sm btn-outline-light">
							<i class="bi bi-box-arrow-in-right me-1"></i>Log in via WiDar
						</a>
					</span>
				</div>
				<slot name="right"></slot>
				<div id="tooltranslate_wrapper" class="tool-header-tt-wrapper"></div>
			</div>
		</div>
	</div>
	<!-- Hidden widar to trigger login check and populate state.widar -->
	<widar v-show="false"></widar>
</div>`,
};
