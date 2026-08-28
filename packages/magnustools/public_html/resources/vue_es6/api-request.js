/**
 * Shared HTTP request helpers with automatic error recovery and fallback URLs.
 *
 * When a fallback URL is registered (via state.js), ANY HTTP error on the
 * primary URL causes an automatic switch to the fallback.  A 429 on the
 * primary respects the Retry-After delay before retrying on the fallback;
 * other errors retry on the fallback immediately.  Once on the fallback,
 * 429 errors are retried up to 3 times; any other error is a hard failure.
 *
 * All requests go through a shared delay gate so that a 429 on one request
 * holds ALL subsequent requests until the delay expires, preventing
 * stampedes after a rate-limit hit.
 *
 * For URLs that use JSONP (`?callback=?`), the helper strips the JSONP
 * parameter and adds `origin=*` so that we get a proper CORS response
 * with readable HTTP status codes and headers.
 *
 * Usage:
 *   import { apiGetJSON, apiGet, apiPost } from './api-request.js';
 *   apiGetJSON(url, data).then(d => { ... }).catch(err => { ... });
 */

import { getFallbackUrl, toolName } from './state.js';

let _nextRequestTime = 0;

function cleanJsonpUrl(url) {
    return url
        .replace(/\?callback=\?$/, '')
        .replace(/\?callback=\?&/, '?');
}

function needsOriginParam(url) {
    return /\.wikimedia\.org\/|\.wikidata\.org\/|\.toolforge\.org\//.test(url);
}

const MAX_FALLBACK_RETRIES = 3;

function retryDelay(response) {
    const retryAfter = response.headers.get('Retry-After');
    let delay = retryAfter ? parseFloat(retryAfter) * 1000 : 5000;
    if (delay < 1000) delay = 1000;
    return delay;
}

function buildUrl(baseUrl, data, method) {
    const url = new URL(cleanJsonpUrl(baseUrl), location.href);
    if (data && typeof data === 'object' && method !== 'POST') {
        if (needsOriginParam(baseUrl) && !data.origin) data.origin = '*';
        for (const [k, v] of Object.entries(data)) {
            url.searchParams.set(k, v);
        }
    }
    return url;
}

function buildFetchOptions(method, data, baseUrl) {
    const opts = { method: method || 'GET' };
    const agent = toolName();
    if (agent) opts.headers = { 'Api-User-Agent': agent };

    if (method === 'POST' && data && typeof data === 'object') {
        const body = new URLSearchParams();
        if (needsOriginParam(baseUrl) && !data.origin) data.origin = '*';
        for (const [k, v] of Object.entries(data)) body.set(k, v);
        opts.body = body;
    }
    return opts;
}

/**
 * Core request function. Returns a native Promise.
 */
function makeRequest({ url: baseUrl, data, dataType, method }) {
    method = method || 'GET';
    let currentUrl = buildUrl(baseUrl, data, method).href;
    const fetchOpts = buildFetchOptions(method, data, baseUrl);
    let fallbackRetries = 0;

    return new Promise((resolve, reject) => {
        function doRequest() {
            const now = Date.now();
            const waitTime = Math.max(0, _nextRequestTime - now);
            setTimeout(() => {
                const fetchUrl = method === 'POST' ? buildUrl(currentUrl, null, method).href : currentUrl;
                fetch(fetchUrl, fetchOpts)
                    .then(response => {
                        if (response.ok) {
                            if (dataType === 'json') return response.json();
                            return response.text();
                        }

                        // Check for fallback
                        const fallbackUrl = getFallbackUrl(currentUrl);
                        const hasFallback = fallbackUrl !== currentUrl;

                        if (hasFallback) {
                            currentUrl = fallbackUrl;
                            if (method !== 'POST') {
                                // Rebuild URL with new base but same params
                                const newUrl = new URL(fallbackUrl, location.href);
                                if (data && typeof data === 'object') {
                                    if (needsOriginParam(fallbackUrl) && !data.origin) data.origin = '*';
                                    for (const [k, v] of Object.entries(data)) newUrl.searchParams.set(k, v);
                                }
                                currentUrl = newUrl.href;
                            }

                            if (response.status === 429) {
                                const delay = retryDelay(response);
                                _nextRequestTime = Math.max(_nextRequestTime, Date.now() + delay);
                                setTimeout(doRequest, delay);
                            } else {
                                doRequest();
                            }
                            return;
                        }

                        // Already on fallback — retry 429 up to limit
                        if (response.status === 429 && fallbackRetries < MAX_FALLBACK_RETRIES) {
                            fallbackRetries++;
                            const delay = retryDelay(response);
                            _nextRequestTime = Math.max(_nextRequestTime, Date.now() + delay);
                            setTimeout(doRequest, delay);
                            return;
                        }

                        reject(response);
                    })
                    .then(result => {
                        if (result !== undefined) resolve(result);
                    })
                    .catch(reject);
            }, waitTime);
        }

        doRequest();
    });
}

/**
 * Replacement for $.getJSON(url, data, callback).
 * Returns a native Promise.
 */
export function apiGetJSON(url, data) {
    return makeRequest({ url, data, dataType: 'json' });
}

/**
 * Replacement for $.get(url, data, callback, dataType).
 * Returns a native Promise.
 */
export function apiGet(url, data, dataType) {
    return makeRequest({ url, data, dataType });
}

/**
 * Replacement for $.post(url, data, callback, dataType).
 * Returns a native Promise.
 */
export function apiPost(url, data, dataType) {
    return makeRequest({ url, data, dataType, method: 'POST' });
}
