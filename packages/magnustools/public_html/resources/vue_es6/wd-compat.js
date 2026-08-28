/**
 * Compatibility shim for old (callback) and new (async) WikiData APIs.
 *
 * Components should call these helpers instead of wd.getItemBatch() etc.
 * directly. When the old js/wikidata.js is retired, replace these calls
 * with direct `await wd.getItemBatch(items)` and delete this file.
 */

/**
 * Load entities into the WikiData item store.
 * @param {Object} wd   WikiData instance (old or new)
 * @param {Array}  items  Entity IDs to load
 * @returns {Promise} Resolves when all items are available via wd.getItem()
 */
export function loadItems(wd, items) {
    return new Promise(resolve => {
        const result = wd.getItemBatch(items, resolve);
        if (result?.then) result.then(resolve);
    });
}

/**
 * Run a SPARQL query and return entity IDs.
 * @param {Object} wd    WikiData instance (old or new)
 * @param {string} query SPARQL query
 * @returns {Promise<Array>} Resolves with an array of entity ID strings
 */
export function sparqlItems(wd, query) {
    return new Promise((resolve, reject) => {
        const result = wd.loadSPARQLitems(query, resolve, reject);
        if (result?.then) result.then(resolve, reject);
    });
}
