<?php

error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

function cradle_api_json ( $out , $http_code = 200 ) {
	if ( !headers_sent() ) {
		http_response_code ( $http_code ) ;
		header ( 'Content-Type: application/json' ) ;
	}
	print json_encode ( $out , JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) ;
	exit ( 0 ) ;
}

register_shutdown_function ( function () {
	$e = error_get_last() ;
	if ( !$e || !in_array ( $e['type'] , [ E_ERROR , E_PARSE , E_CORE_ERROR , E_COMPILE_ERROR ] , true ) ) return ;
	cradle_api_json ( [
		'error' => 'PHP fatal: ' . $e['message'] ,
		'status' => 'ERROR' ,
		'data' => [] ,
		'result' => '' ,
		'file' => $e['file'] ,
		'line' => $e['line'] ,
	] , 500 ) ;
} ) ;

set_exception_handler ( function ( $e ) {
	cradle_api_json ( [
		'error' => $e->getMessage() ,
		'status' => 'ERROR' ,
		'data' => [] ,
		'result' => '' ,
		'class' => get_class ( $e ) ,
	] , 500 ) ;
} ) ;

$autoload = __DIR__ . '/../vendor/autoload.php' ;
if ( !is_readable ( $autoload ) ) {
	cradle_api_json ( [
		'error' => 'Composer autoload missing at ' . $autoload . '; rebuild image with composer install' ,
		'status' => 'ERROR' ,
		'data' => [] ,
		'result' => '' ,
	] , 500 ) ;
}

require_once $autoload ;
require_once __DIR__ . '/config.php' ;

$host = parse_url ( $cradle_config['wikibase_base'] , PHP_URL_HOST ) ?: ( $_SERVER['HTTP_HOST'] ?? 'localhost' ) ;
$oauth_url = $cradle_config['oauth_url'] ;
$api_url = $cradle_config['wikibase_api'] ;

$widar = new \Toolforge\Widar ( 'cradle' , $oauth_url ) ;

if ( !$widar->oa ) {
	$msg = $widar->oauth_init_error ?: 'OAuth not configured' ;
	cradle_api_json ( [
		'error' => $msg ,
		'status' => 'ERROR' ,
		'data' => [] ,
		'result' => '' ,
	] ) ;
}

$cradle_base = rtrim($cradle_config['cradle_url'], '/');
$action = isset($_REQUEST['action']) ? (string) $_REQUEST['action'] : '';

if (session_status() !== PHP_SESSION_ACTIVE) {
	session_name('cradle');
	session_start();
}

if ($action === 'authorize') {
	$return_to = isset($_REQUEST['return_to']) ? trim((string) $_REQUEST['return_to']) : '';
	if ($return_to !== '' && strpos($return_to, $cradle_base) === 0) {
		$_SESSION['cradle_return_to'] = $return_to;
	} else {
		unset($_SESSION['cradle_return_to']);
	}
}

$forward_url = $cradle_config['cradle_url'] . '/';
if (!empty($_GET['oauth_verifier']) && !empty($_SESSION['cradle_return_to'])) {
	$candidate = $_SESSION['cradle_return_to'];
	if (strpos($candidate, $cradle_base) === 0) {
		$forward_url = $candidate;
	}
	unset($_SESSION['cradle_return_to']);
}
session_write_close();

$widar->attempt_verification_auto_forward($forward_url);
$widar->authorization_callback = $cradle_config['cradle_api'];
$widar->oa->mwOAuthUrl = $oauth_url;
$widar->oa->publicMwOAuthUrl = $oauth_url;
$widar->oa->apiUrl = $api_url;

if ( $widar->render_reponse ( true ) ) exit ( 0 ) ;

cradle_api_json ( [
	'error' => 'No action handled' ,
	'status' => 'ERROR' ,
	'data' => [] ,
	'result' => '' ,
] ) ;
