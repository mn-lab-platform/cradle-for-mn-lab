<?php
$cradle_config = [
	'wikibase_base' => 'https://thesaurus.mn.cenagis.edu.pl',
	'source_page' => 'Mare_Nostrum_Lab_Thesaurus:Cradle',
];

$cradle_config['wikibase_base'] = rtrim ( $cradle_config['wikibase_base'] , '/' ) ;
$base = $cradle_config['wikibase_base'] ;

$cradle_config['wikibase_url'] = $base . '/wiki/' ;
$cradle_config['wikibase_api'] = $base . '/w/api.php' ;
$cradle_config['oauth_url'] = $base . '/w/index.php?title=Special:OAuth' ;
$cradle_config['cradle_url'] = $base . '/tools/cradle' ;
$cradle_config['cradle_api'] = $base . '/tools/cradle/api.php' ;
$cradle_config['sparql_url'] = $base . '/sparql' ;
$cradle_config['sparql_query_url'] = $base . '/query' ;
$cradle_config['entity_url'] = $base . '/entity/' ;
$cradle_config['prop_direct_url'] = $base . '/prop/direct/' ;

$wikidata_api_url = $cradle_config['wikibase_api'] ;
$wikibase_base = $base ;
$sparql_url = $cradle_config['sparql_url'] ;
