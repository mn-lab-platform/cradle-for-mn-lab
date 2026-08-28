/**
 * tool-translate – initialises ToolTranslation and stores the instance in
 * `state.tt`.
 *
 * This is NOT a Vue component; it is a plain utility function.  Call it once
 * before mounting your Vue app.
 *
 * The toolname is guessed from the URL path the same way the original
 * shared.js did; pass an explicit name to override.
 *
 * Usage:
 *   import { initToolTranslate } from './tool-translate.js';
 *   await initToolTranslate();             // auto-detect toolname
 *   await initToolTranslate('my-tool');    // explicit toolname
 */

import ToolTranslation from '../js_es6/tt.js';
import { setTt } from './state.js';

export function guessToolname() {
    return window.location.pathname
        .replace(/(\/|\.php|\.html{0,1})+$/, '')
        .replace(/^.*\//, '');
}

/**
 * @param {string} [toolname] – override auto-detected tool name
 * @param {Object} [options]  – additional ToolTranslation options
 * @returns {Promise<ToolTranslation>}
 */
export async function initToolTranslate(toolname, options = {}) {
    const tt = await ToolTranslation.create({
        tool: toolname || guessToolname(),
        fallback: 'en',
        highlight_missing: true,
        ...options,
    });
    setTt(tt);
    return tt;
}

export default initToolTranslate;
