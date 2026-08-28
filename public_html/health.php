<?php

header ( 'Content-Type: application/json' ) ;

$out = [
	'php' => PHP_VERSION ,
	'autoload' => is_readable ( __DIR__ . '/../vendor/autoload.php' ) ,
	'oauth_paths' => [] ,
	'widar' => null ,
] ;

foreach ( [
	'/data/project/cradle/oauth.ini' ,
	'/opt/cradle/oauth.ini' ,
	dirname ( __DIR__ ) . '/oauth.ini' ,
] AS $path ) {
	$out['oauth_paths'][$path] = is_readable ( $path ) ;
}

$autoload = __DIR__ . '/../vendor/autoload.php' ;
if ( is_readable ( $autoload ) ) {
	require_once $autoload ;
	try {
		$widar = new \Toolforge\Widar ( 'cradle' ) ;
		$out['widar'] = [
			'oauth_ok' => (bool) $widar->oa ,
			'oauth_init_error' => $widar->oauth_init_error ?: null ,
		] ;
	} catch ( \Throwable $e ) {
		$out['widar'] = [ 'exception' => $e->getMessage() ] ;
	}
}

echo json_encode ( $out , JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) ;
