/*
	ES6 module version of tt.js — Promise-based API
	Local copy of https://tooltranslate.toolforge.org/tt_es6.js

	===================================================================================
	MIGRATION GUIDE — upgrading from tt.js (jQuery/callback) to tt_es6.js (native/Promise)
	===================================================================================

	1. SCRIPT TAG
		 Before:  <script src='tt.js'></script>
		 After:   <script type='module'>
								import ToolTranslation from './tt_es6.js';
								// ... your code ...
							</script>
		 Or for non-module scripts, tt_es6.js also exposes window.ToolTranslation,
		 so you can load it with <script type='module' src='tt_es6.js'></script>
		 and then reference window.ToolTranslation from a regular <script> that runs later.

	2. CONSTRUCTION — the constructor no longer triggers loading. Use the static factory.
		 Before:  tt = new ToolTranslation({
								tool: 'mytool',
								callback: function () { doStuff(); }
							});
		 After:   const tt = await ToolTranslation.create({ tool: 'mytool' });
							doStuff();
		 The `callback` parameter is still accepted for backward compatibility but
		 using `await` (or `.then()`) on the returned Promise is preferred.

	3. jQuery DEPENDENCY REMOVED
		 No jQuery needed. If your page still has jQuery, that's fine — tt_es6.js
		 simply doesn't use it. The `addILdropdown()` method still accepts a jQuery
		 object as a target (it auto-unwraps to a raw DOM element).

	4. loadToolTranslation() NOW RETURNS A PROMISE
		 Before:  tt.loadToolTranslation(['de', 'fr'], function () { update(); });
		 After:   await tt.loadToolTranslation(['de', 'fr']);
							update();
		 Legacy:  The old callback signature still works but is deprecated.

	5. setLanguage() NOW RETURNS A PROMISE
		 Before:  tt.setLanguage('de', function () { update(); });
		 After:   await tt.setLanguage('de');
							update();
		 Legacy:  The old callback signature still works but is deprecated.

	6. addILdropdown() NOW RETURNS A PROMISE
		 Before:  tt.addILdropdown($('#wrapper'));  // fire-and-forget, polled internally
		 After:   await tt.addILdropdown('#wrapper');
		 You can also pass a DOM element directly instead of a CSS selector string.

	7. onUpdateInterface / onLanguageChange CALLBACKS UNCHANGED
		 These are event-style hooks, not completion callbacks, so they remain as
		 properties set via the constructor params. No changes needed.

	8. ALL SYNCHRONOUS METHODS ARE UNCHANGED
		 t(), getLanguages(), setCache(), hasLanguage(), getJoinedKeys(),
		 sanitizeHTML(), updateInterface(), replace_ttx(), log(), createCookie(),
		 getCookie() — all work exactly as before.

	===================================================================================

	intitial_params keys are:
	- tool            The name of the tool; the key in the online translation. Mandatory.
	- language        Language to load; default is "interface_language" URL parameter,
										browser/system language, or 'en' as fallback. Optional.
	- languages       Multiple languages to pre-load. Optional.
	- highlight_missing  Shows missing translations in the interface. true or false (default). Optional.
	- fallback        A fallback language, to use if a translation string is not available.
										If highlight_missing==true, fallback strings will be wrapped <i>in italics</i>. Optional.
	- callback        Legacy callback function, called once translations have been loaded.
										Prefer using the Promise returned by ToolTranslation.create(). Optional.
	- onUpdateInterface  A custom function that is called after every interface update.
	- onLanguageChange   A custom function that is called after the language was changed
											 through the standard dropdown.
	- debug           Show some console.log messages on problems. true or false (default). Optional.
*/

class ToolTranslation {

	static RTL_LANGUAGES = [
		"ar", "arc", "arz", "ks", "lrc", "mzn", "azb", "nqo", "pnb",
		"ps", "sd", "ug", "ur", "yi", "ckb", "dv", "fa", "glk", "he"
	];

	static ACCESS_KEY_PREFIXES = {
		ie_win: 'Alt',
		chrome_win: 'Alt',
		chrome_linux: 'Alt',
		chrome_mac: 'Ctrl+Alt',
		firefox_win: 'Alt+Shift',
		firefox_linux: 'Alt+Shift',
		firefox_mac: 'Ctrl+Alt',
		safari_win: 'Alt',
		safari_mac: 'Ctrl+Alt'
	};

	// ------------------------------------------------------------------
	//  Static factory — preferred way to create an instance.
	//  Returns a Promise that resolves with a fully-initialised instance
	//  once the initial set of translations has been loaded.
	//
	//  Usage:
	//    const tt = await ToolTranslation.create({ tool: 'mytool' });
	// ------------------------------------------------------------------
	static create(intitial_params) {
		const instance = new ToolTranslation(intitial_params);
		return instance.ready;
	}

	// ------------------------------------------------------------------
	//  Constructor — sets up state and kicks off the initial load.
	//  The `ready` property is a Promise that resolves with `this` once
	//  loading completes.  External code should normally use the static
	//  `ToolTranslation.create()` factory instead of `new` directly.
	// ------------------------------------------------------------------
	constructor(intitial_params) {
		this.loaded = false;
		this.toolname = intitial_params.tool;
		this.toolinfo = {};
		this.tool_path = 'https://tools-static.wmflabs.org/tooltranslate/';
		this.translation_cache = {};
		this.language_cache = undefined;
		this.updating_interface = false;

		if (typeof this.toolname === 'undefined') {
			console.log("ToolTranslation requires parameter 'tool' with the toolname key");
			// `ready` rejects so that awaiting code gets a clear error.
			this.ready = Promise.reject(
				new Error("ToolTranslation requires parameter 'tool' with the toolname key")
			);
			return;
		}

		// Preserve the original behavior: default to false, but accept any
		// truthy or falsy value the caller passes (including 0, '', etc.)
		this.highlight_missing = false;
		this.no_interface_update = false;
		this.debug = false;
		if (typeof intitial_params.highlight_missing !== 'undefined') this.highlight_missing = intitial_params.highlight_missing;
		if (typeof intitial_params.no_interface_update !== 'undefined') this.no_interface_update = intitial_params.no_interface_update;
		if (typeof intitial_params.debug !== 'undefined') this.debug = intitial_params.debug;

		this.force_fresh = intitial_params.force_fresh ? true : false;
		this.force_fresh = true; // Caching issues on Labs :-(

		if (typeof intitial_params.fallback !== 'undefined') {
			this.fallback = intitial_params.fallback;
		}

		this.onLanguageChange = intitial_params.onLanguageChange;

		this.onUpdateInterface = (typeof intitial_params.onUpdateInterface !== 'undefined')
			? intitial_params.onUpdateInterface
			: function () { };

		// Determine initial language
		const languageFromCookie = this.getCookie('interface_language');
		const m = window.location.href.match(/[#&?]interface_language=([a-z_-]+)/);
		if (m !== null) {
			this.language = m[1];
		} else if (languageFromCookie !== '') {
			this.language = languageFromCookie;
		} else {
			this.language = window.navigator.userLanguage || window.navigator.language || 'en';
		}
		this.language = this.language.replace(/-.+$/, ''); // Main language only

		// Build list of languages to load
		const toLoad = [];
		const cookieLang = this.getCookie('interface_language');

		if (typeof intitial_params.language !== 'undefined' && intitial_params.language !== '' && intitial_params.language !== null) {
			this.language = intitial_params.language;
			if (intitial_params.language !== 'en') {
				toLoad.push(intitial_params.language);
			}
		} else if (cookieLang !== '') {
			this.language = cookieLang;
			if (cookieLang !== 'en') {
				toLoad.push(cookieLang);
			}
		}

		if (typeof intitial_params.languages !== 'undefined') {
			for (const v of intitial_params.languages) {
				if (v === 'en' || toLoad.indexOf(v) !== -1) continue;
				toLoad.push(v);
			}
		}

		toLoad.push('en');

		if (toLoad.indexOf(this.language) === -1) {
			toLoad.push(this.language);
		}

		// Kick off loading; `this.ready` resolves with `this` when done.
		const legacyCallback = intitial_params.callback;
		this.ready = this.loadToolTranslation(toLoad).then(() => {
			if (typeof legacyCallback === 'function') {
				legacyCallback();
			}
			return this;
		});
	}

	// ------------------------------------------------------------------
	//  Cookie helpers
	// ------------------------------------------------------------------

	createCookie(name, value, days) {
		let expires = '';
		if (days) {
			const date = new Date();
			date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
			expires = '; expires=' + date.toGMTString();
		}
		document.cookie = name + '=' + value + expires + '; path=/';
	}

	getCookie(cName) {
		if (document.cookie.length > 0) {
			let cStart = document.cookie.indexOf(cName + '=');
			if (cStart !== -1) {
				cStart = cStart + cName.length + 1;
				let cEnd = document.cookie.indexOf(';', cStart);
				if (cEnd === -1) {
					cEnd = document.cookie.length;
				}
				return decodeURIComponent(document.cookie.substring(cStart, cEnd));
			}
		}
		return '';
	}

	// ------------------------------------------------------------------
	//  Utility methods
	// ------------------------------------------------------------------

	log(s) {
		if (!this.debug) return;
		console.log(s);
	}

	// TODO improve, suppress all JS injection
	sanitizeHTML(s) {
		if (s === null) return 'null';
		return s.replace(/<\s*script/i, '');
	}

	// ------------------------------------------------------------------
	//  Cache / language helpers
	// ------------------------------------------------------------------

	getLanguages() {
		return Object.keys(this.translation_cache);
	}

	setCache(lang, key, text) {
		if (typeof this.translation_cache[lang] === 'undefined') {
			this.translation_cache[lang] = {};
		}
		this.translation_cache[lang][key] = text;
	}

	hasLanguage(lang) {
		return typeof this.translation_cache[lang] !== 'undefined';
	}

	getJoinedKeys() {
		const tmp = {};
		for (const lang of Object.keys(this.translation_cache)) {
			for (const k of Object.keys(this.translation_cache[lang])) {
				tmp[k] = 1;
			}
		}
		return Object.keys(tmp).sort();
	}

	// ------------------------------------------------------------------
	//  Translation lookup (synchronous)
	// ------------------------------------------------------------------

	t(key, options) {
		if (typeof options === 'undefined') options = {};
		if (typeof options.lang === 'undefined' || options.lang === '') {
			options.lang = this.language;
		}
		if (typeof this.translation_cache[options.lang] === 'undefined') return;

		if (typeof this.translation_cache[options.lang][key] !== 'undefined') {
			let ret = this.sanitizeHTML(this.translation_cache[options.lang][key]);
			if (typeof options.params !== 'undefined') {
				options.params.forEach((v, k) => {
					ret = ret.replace('$' + (k + 1), v);
				});
			}
			if (this.highlight_missing) {
				if (options.using_fallback_language) ret = '<i>' + ret + '</i>';
			}
			return ret;
		}

		if (typeof this.fallback !== 'undefined' && options.lang !== this.fallback && !options.using_fallback_language) {
			const o2 = JSON.parse(JSON.stringify(options));
			o2.using_fallback_language = true;
			o2.lang = this.fallback;
			return this.t(key, o2);
		}

		if (this.highlight_missing) {
			return "<span style='font-size:7pt;color:red'>" + key + '</span>';
		}
	}

	// ------------------------------------------------------------------
	//  Language setting — returns a Promise
	//
	//  Before (callback):  tt.setLanguage('de', function () { ... });
	//  After  (promise):   await tt.setLanguage('de');
	//
	//  The legacy callback parameter is still accepted for backward
	//  compatibility but using the returned Promise is preferred.
	// ------------------------------------------------------------------

	setLanguage(lang, callback) {
		this.language = lang;
		document.documentElement.setAttribute('lang', lang);
		if (ToolTranslation.RTL_LANGUAGES.indexOf(lang) > -1) {
			document.documentElement.setAttribute('dir', 'rtl');
		} else {
			document.documentElement.setAttribute('dir', 'ltr');
		}
		this.createCookie('interface_language', lang);
		return this.loadToolTranslation(lang).then(() => {
			if (typeof callback === 'function') callback();
		});
	}

	// ------------------------------------------------------------------
	//  DOM helpers
	// ------------------------------------------------------------------

	replace_ttx(el, h) {
		for (let i = 1; i < 10; i++) {
			const v = el.getAttribute('tt' + i);
			if (v === null) break;
			const r = new RegExp('\\$' + i, 'g');
			h = h.replace(r, v);
		}
		return h;
	}

	// ------------------------------------------------------------------
	//  Interface update (synchronous — works on the current cache)
	// ------------------------------------------------------------------

	updateInterface(root) {
		if (typeof this.translation_cache[this.language] === 'undefined') {
			this.log('No translation for ' + this.language + ' was loaded');
			return;
		}

		if (typeof root === 'undefined') root = document;
		if (!root || typeof root.querySelectorAll !== 'function') return;

		const d = this.translation_cache[this.language];

		// HTML elements with [tt]
		const ttElements = root.querySelectorAll('[tt]');
		for (const el of ttElements) {
			const key = el.getAttribute('tt');
			let h = this.t(key);
			if (typeof h === 'undefined') {
				if (this.debug) console.log('No key for ' + key + ' in ' + this.language);
				h = '';
			} else {
				h = this.replace_ttx(el, h);
			}
			el.innerHTML = h;
		}

		// title
		const ttTitleElements = root.querySelectorAll('[tt_title]');
		for (const el of ttTitleElements) {
			const key = el.getAttribute('tt_title');
			if (typeof d[key] === 'undefined') continue;
			let a = 'title';
			if (el.hasAttribute('data-original-title')) a = 'data-original-title'; // Bootstrap hover title
			let h = d[key];
			h = this.replace_ttx(el, h);
			el.setAttribute(a, this.sanitizeHTML(h));
		}

		// placeholder
		const ttPlaceholderElements = root.querySelectorAll('[tt_placeholder]');
		for (const el of ttPlaceholderElements) {
			const key = el.getAttribute('tt_placeholder');
			if (typeof d[key] === 'undefined') continue;
			el.setAttribute('placeholder', this.sanitizeHTML(d[key]));
		}

		// value (e.g. submit button)
		const ttValueElements = root.querySelectorAll('[tt_value]');
		for (const el of ttValueElements) {
			const key = el.getAttribute('tt_value');
			if (typeof d[key] === 'undefined') continue;
			el.setAttribute('value', this.sanitizeHTML(d[key]));
		}

		// Access keys
		if (typeof window.navigator !== 'undefined') {
			let os = '';
			if (/Macintosh/.test(window.navigator.userAgent)) os = 'mac';
			else if (/Windows/.test(window.navigator.userAgent)) os = 'win';
			else if (/Linux/.test(window.navigator.userAgent)) os = 'linux';

			let browser = '';
			if (/Safari/.test(window.navigator.userAgent)) browser = 'safari';
			else if (/Firefox/.test(window.navigator.userAgent)) browser = 'firefox';
			else if (/Chrome/.test(window.navigator.userAgent)) browser = 'chrome';
			else if (/Opera/.test(window.navigator.userAgent)) browser = 'opera';

			let prefix = 'Shortcut (plus crontol keys): ';
			const browserOs = browser + '_' + os;
			if (typeof ToolTranslation.ACCESS_KEY_PREFIXES[browserOs] !== 'undefined') {
				prefix = ToolTranslation.ACCESS_KEY_PREFIXES[browserOs] + '+';
			}

			const accessKeyElements = root.querySelectorAll('[accesskey]');
			for (const el of accessKeyElements) {
				let title = el.getAttribute('title');
				if (title !== null && /\[/.test(title)) continue;
				const note = '[' + prefix + el.getAttribute('accesskey') + ']';
				if (title === null || title === '') {
					title = note;
				} else {
					title += ' ' + note;
				}
				el.setAttribute('title', title);
			}
		}

		if (this.updating_interface) return; // Prevent recursion
		this.updating_interface = true;
		this.onUpdateInterface();
		this.updating_interface = false;
	}

	// ------------------------------------------------------------------
	//  Internal helper — fetch JSON with error handling.
	//  Returns the parsed JSON on success, or undefined on failure.
	// ------------------------------------------------------------------

	_fetchJSON(url) {
		return fetch(url).then(response => {
			if (response.ok) return response.json();
			throw new Error('HTTP ' + response.status + ' for ' + url);
		});
	}

	// ------------------------------------------------------------------
	//  Data loading — returns a Promise that resolves when all requested
	//  languages (and toolinfo, if needed) have been fetched.
	//
	//  Before (callback):  tt.loadToolTranslation(['de','fr'], function(){ ... });
	//  After  (promise):   await tt.loadToolTranslation(['de','fr']);
	//
	//  The legacy callback parameter is still accepted for backward
	//  compatibility but using the returned Promise is preferred.
	// ------------------------------------------------------------------

	loadToolTranslation(languages, callback) {
		if (!Array.isArray(languages)) languages = [languages]; // Enforce array

		// Only load languages we haven't already cached
		const l2 = languages.filter(lang => typeof this.translation_cache[lang] === 'undefined');

		const andDone = () => {
			if (!this.no_interface_update) this.updateInterface();
			this.loaded = true;
		};

		const invokeLegacyCallback = () => {
			if (typeof callback === 'function') callback();
		};

		if (l2.length === 0) {
			andDone();
			invokeLegacyCallback();
			return Promise.resolve();
		}

		// Build an array of fetch promises to run in parallel
		const promises = [];

		// Toolinfo (only if not loaded yet)
		if (typeof this.toolinfo.languages === 'undefined') {
			const toolinfoPromise = this._fetchJSON(
				this.tool_path + 'data/' + this.toolname + '/toolinfo.json'
			).then(d => {
				this.toolinfo = d;
			}).catch(() => {
				// toolinfo load failed — continue anyway
			});
			promises.push(toolinfoPromise);
		}

		// Individual language files
		for (const rawLang of l2) {
			// Sanitize language name
			const lang = rawLang.replace(/[^a-z_-]/g, '');
			const url = this.tool_path + 'data/' + this.toolname + '/' + lang + '.json';

			const langPromise = this._fetchJSON(url)
				.then(d => {
					this.translation_cache[lang] = d;
				})
				.catch(() => {
					this.translation_cache[lang] = {};
					this.log('Could not load translation for ' + lang);
					this.log(url);
				});
			promises.push(langPromise);
		}

		return Promise.all(promises).then(() => {
			andDone();
			invokeLegacyCallback();
		});
	}

	// ------------------------------------------------------------------
	//  Internal helper — ensures the language_cache (language-name map)
	//  is loaded. Returns a Promise that resolves with the cache object.
	// ------------------------------------------------------------------

	_ensureLanguageCache() {
		if (typeof this.language_cache !== 'undefined') {
			return Promise.resolve(this.language_cache);
		}
		// If a fetch is already in flight, reuse it so we don't fire duplicates
		if (!this._languageCachePromise) {
			this._languageCachePromise = this._fetchJSON(
				this.tool_path + 'data/languages.json'
			).then(d => {
				this.language_cache = d;
				return d;
			}).catch(err => {
				this.log('Failed to load language list: ' + err);
				this.language_cache = {};
				return this.language_cache;
			});
		}
		return this._languageCachePromise;
	}

	// ------------------------------------------------------------------
	//  Internal helper — ensures toolinfo is loaded.
	//  Returns a Promise that resolves with this.toolinfo.
	// ------------------------------------------------------------------

	_ensureToolinfo() {
		if (typeof this.toolinfo.languages !== 'undefined') {
			return Promise.resolve(this.toolinfo);
		}
		// If toolinfo was requested during loadToolTranslation it may
		// still be in flight.  Wait for `ready` first, then check again.
		return (this.ready || Promise.resolve()).then(() => {
			if (typeof this.toolinfo.languages !== 'undefined') {
				return this.toolinfo;
			}
			// Still missing — fetch explicitly
			return this._fetchJSON(
				this.tool_path + 'data/' + this.toolname + '/toolinfo.json'
			).then(d => {
				this.toolinfo = d;
				return d;
			}).catch(() => {
				this.log('Failed to load toolinfo');
				return this.toolinfo;
			});
		});
	}

	// ------------------------------------------------------------------
	//  Interface language dropdown — returns a Promise that resolves once
	//  the dropdown has been rendered into the target element.
	//
	//  `target` can be a CSS selector string, a DOM Element, or a jQuery object.
	//
	//  Before:  tt.addILdropdown($('#wrapper'));       // fire-and-forget
	//  After:   await tt.addILdropdown('#wrapper');    // awaitable
	// ------------------------------------------------------------------

	addILdropdown(target) {
		// Normalise target to a raw DOM element
		if (typeof target === 'string') {
			target = document.querySelector(target);
		} else if (target && typeof target.jquery !== 'undefined') {
			// jQuery object — unwrap to raw DOM element
			target = target[0];
		}

		if (!target) {
			this.log('addILdropdown: target element not found');
			return Promise.reject(new Error('addILdropdown: target element not found'));
		}

		// Wait for both the language-name map and toolinfo to be available,
		// then render the dropdown.
		return Promise.all([
			this._ensureLanguageCache(),
			this._ensureToolinfo()
		]).then(() => {
			this._renderILdropdown(target);
		});
	}

	// ------------------------------------------------------------------
	//  Internal — renders the language-selector dropdown into `target`.
	//  Called by addILdropdown once all data is ready.
	// ------------------------------------------------------------------

	_renderILdropdown(target) {
		if (typeof this.toolinfo.languages === 'undefined') {
			this.log('addILdropdown: toolinfo.languages not available');
			return;
		}

		this.toolinfo.languages.sort();

		let h = '';
		h += "<form class='form-inline' style='display:flex'>";
		h += "<select class='form-control custom-select'>";

		for (const language of this.toolinfo.languages) {
			let languageName = this.language_cache[language];
			if (typeof languageName === 'undefined') {
				languageName = language.toUpperCase(); // Fallback
			}
			h += "<option value='" + language + "'";
			if (language === this.language) h += ' selected';
			h += '>' + languageName + '</option>';
		}

		h += '</select>';
		h += "&nbsp;<a href='https://tooltranslate.toolforge.org/#tool=" + this.toolinfo.meta.id
			+ "' target='_blank' style='text-decoration:none;font-size:2rem;vertical-align:middle;'>&#x1f30d;</a>";
		h += '</form>';

		target.innerHTML = h;

		const selectEl = target.querySelector('select');
		if (selectEl) {
			selectEl.addEventListener('change', () => {
				const lang = selectEl.value;
				this.setLanguage(lang);
				if (typeof this.onLanguageChange !== 'undefined') {
					this.onLanguageChange(lang);
				}
			});
		}
	}
}

export default ToolTranslation;

// Also expose globally so non-module scripts can use it
if (typeof window !== 'undefined') {
	window.ToolTranslation = ToolTranslation;
}
