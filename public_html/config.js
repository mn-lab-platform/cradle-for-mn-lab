'use strict';

let config = {
  "wikibase_base": "https://thesaurus.mn.cenagis.edu.pl",
  "source_page": "Mare_Nostrum_Lab_Thesaurus:Cradle",
  "langs": ["en", "pl", "de", "el", "fr"],
  "fulllangs": {
    "en": "English",
    "pl": "Polish",
    "de": "German",
    "el": "Greek",
    "fr": "French"
  }
};

(function applyWikibaseBase (c) {
  let base = (c.wikibase_base || '').replace(/\/+$/, '');
  c.wikibase_url = base + '/wiki/';
  c.wikibase_api = base + '/w/api.php';
  c.oauth_url = base + '/w/index.php?title=Special:OAuth';
  c.cradle_url = base + '/tools/cradle';
  c.cradle_api = base + '/tools/cradle/api.php';
  c.sparql_url = base + '/sparql';
  c.sparql_query_url = base + '/query';
  c.entity_url = base + '/entity/';
  c.prop_direct_url = base + '/prop/direct/';
  c.sparql_prefixes = 'PREFIX wd: <' + c.entity_url + '> PREFIX wdt: <' + c.prop_direct_url + '> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>';
  if (!c.logo_url) c.logo_url = base + '/w/images/logo.png';
})(config);

var widar_api_url = config.cradle_api;
