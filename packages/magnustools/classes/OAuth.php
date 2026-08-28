<?php

namespace Toolforge ;

class OAuth {

	var $use_tag_parameter = true ;
	var $tag_parameter_whitelist = ['distributed-game'];
	var $use_cookies = true ;
	var $testing = false ;
	var $tool ;
	var $debugging = false ;
	var $language , $project ;
	var $ini_file , $params ;
	var $mwOAuthUrl = '' ;
	var $publicMwOAuthUrl;
	var $mwOAuthIW = 'mw';
	var $userinfo ;
	var $apiUrl = '' ;

	var $auto_detect_lag = false ;
	var $delay_after_create_s = 2 ;
	var $delay_after_edit_s = 1 ;
	var $delay_after_upload_s = 1 ;
	var $cookie_best_before = 60*60*24*30*3 ;
	
	function __construct ( $t , $l = '' , $p = '' , $oauth_url = '' ) {
		if ( is_array($t) ) { 
			foreach ( $t AS $k => $v ) {
				$this->$k = $v ;
			}
		} else {
			$this->tool = $t ;
			$this->language = $l ;
			$this->project = $p ;
			$this->ini_file = "/data/project/$t/oauth.ini" ;
			
			if ( $l == 'commons' ) $this->apiUrl = 'https://commons.wikimedia.org/w/api.php' ;
			elseif ( $p == 'mediawiki' ) $this->apiUrl = 'https://www.mediawiki.org/w/api.php' ;
			elseif ( $l != '' && $p != '' && $l != 'wikidata' ) $this->apiUrl = "https://$l.$p.org/w/api.php" ;
		}

		if ( $oauth_url != '' ) {
			$this->mwOAuthUrl = $oauth_url ;
			$this->publicMwOAuthUrl = $oauth_url ;
			$parts = parse_url( $oauth_url ) ;
			if ( isset( $parts['scheme'] , $parts['host'] ) ) {
				$this->apiUrl = $parts['scheme'] . '://' . $parts['host'] . '/w/api.php' ;
			}
		} elseif ( !isset( $this->publicMwOAuthUrl ) ) {
			$this->publicMwOAuthUrl = $this->mwOAuthUrl;
		}

		$this->loadIniFile() ;
		$this->setupSession() ;
		$this->loadToken() ;

		if ( isset( $_GET['oauth_verifier'] ) && $_GET['oauth_verifier'] ) {
			$this->fetchAccessToken();
		}

	}

	function sleepAfterEdit ( $type ) {
		if ( $this->auto_detect_lag ) { 
			$url = $this->apiUrl . '?action=query&meta=siteinfo&format=json&maxlag=-1' ;
			$t = @file_get_contents ( $url ) ;
			if ( $t !== false ) {
				$j = @json_decode ( $t ) ;
				if ( isset($j->error->lag) ) {
					$lag = $j->error->lag ;
					if ( $lag > 1 ) sleep ( $lag * 3 ) ;
					return ;
				}
			}
		}

		if ( $type == 'create' ) sleep ( $this->delay_after_create_s ) ;
		if ( $type == 'edit' ) sleep ( $this->delay_after_edit_s ) ;
		if ( $type == 'upload' ) sleep ( $this->delay_after_upload_s ) ;
	}

	function getCookiePath() {
		return '/' ;  
	}
	
	function logout () {
		$this->setupSession() ;
		session_start();
		setcookie ( 'tokenKey' , '' , 1 , $this->getCookiePath() ) ;
		setcookie ( 'tokenSecret' , '' , 1 , $this->getCookiePath() ) ;
		$_SESSION['tokenKey'] = '' ;
		$_SESSION['tokenSecret'] = '' ;
		session_write_close();
	}
	
	function setupSession() {
		
		session_name( $this->tool );
		$path = dirname ( $_SERVER['SCRIPT_NAME'] ?? '/' ) ;
		if ( $path == '' || $path == '.' || $path == '\\' ) $path = '/' ;
		$params = session_get_cookie_params();
		session_set_cookie_params( [
			'lifetime' => $params['lifetime'] ,
			'path' => $path ,
			'secure' => $params['secure'] ?? false ,
			'httponly' => $params['httponly'] ?? true ,
			'samesite' => $params['samesite'] ?? 'Lax' ,
		] ) ;
	}
	
	function loadIniFile () {
		$candidates = [
			$this->ini_file ,
			'/data/project/cradle/oauth.ini' ,
			'/opt/cradle/oauth.ini' ,
			dirname ( __DIR__ , 3 ) . '/oauth.ini' ,
		] ;
		$found = '' ;
		foreach ( $candidates AS $path ) {
			if ( $path != '' && is_readable ( $path ) ) {
				$found = $path ;
				break ;
			}
		}
		if ( $found == '' ) throw new \Exception ( 'OAuth ini file not found; tried: ' . implode ( ', ' , $candidates ) ) ;
		$this->ini_file = $found ;
		$this->params = parse_ini_file ( $this->ini_file ) ;
		if ( $this->params === false ) throw new \Exception ( "Cannot parse ini file '{$this->ini_file}'" ) ;
		if ( isset ( $this->params['settings'] ) && is_array ( $this->params['settings'] ) ) {
			$this->params = $this->params['settings'] ;
		}
		$this->gUserAgent = $this->params['agent'];
		if ( !isset($this->gUserAgent) or $this->gUserAgent == '' ) throw new \Exception ( "Cannot get user agent from ini file '{$this->ini_file}'" ) ;
		$this->gConsumerKey = $this->params['consumerKey'];
		if ( !isset($this->gConsumerKey) or $this->gConsumerKey == '' ) throw new \Exception ( "Cannot get consumer key from ini file '{$this->ini_file}'" ) ;
		$this->gConsumerSecret = $this->params['consumerSecret'];
		if ( !isset($this->gConsumerSecret) or $this->gConsumerSecret == '' ) throw new \Exception ( "Cannot get consumer secret from ini file '{$this->ini_file}'" ) ;
	}
	
	
	function loadToken() {
		$this->gTokenKey = '';
		$this->gTokenSecret = '';
		session_start();
		if ( isset( $_SESSION['tokenKey'] ) ) {
			$this->gTokenKey = $_SESSION['tokenKey'];
			$this->gTokenSecret = $_SESSION['tokenSecret'];
		} elseif ( $this->use_cookies and isset( $_COOKIE['tokenKey'] ) ) {
			$this->gTokenKey = $_COOKIE['tokenKey'];
			$this->gTokenSecret = $_COOKIE['tokenSecret'];
		}
		session_write_close();
	}

	function getOAuthURL ( $action , $append_separator = false ) {
		$url = $this->mwOAuthUrl . '/' . $action ;
		if ( $append_separator ) $url .= strpos( $url, '?' ) ? '&' : '?';
		return $url ;
	}

	
	function fetchAccessToken() {
		$url = $this->getOAuthURL ( 'token' , true ) ;
		$url .= http_build_query( [
			'format' => 'json',
			'oauth_verifier' => $_GET['oauth_verifier'],

			
			'oauth_consumer_key' => $this->gConsumerKey,
			'oauth_token' => $this->gTokenKey,
			'oauth_version' => '1.0',
			'oauth_nonce' => md5( microtime() . mt_rand() ),
			'oauth_timestamp' => time(),

			
			'oauth_signature_method' => 'HMAC-SHA1',
		] );
		$this->signature = $this->sign_request( 'GET', $url );
		$url .= "&oauth_signature=" . urlencode( $this->signature );
		$ch = curl_init();
		curl_setopt( $ch, CURLOPT_URL, $url );
		curl_setopt( $ch, CURLOPT_SSL_VERIFYPEER, false );
		curl_setopt( $ch, CURLOPT_SSL_VERIFYHOST, 0 );
		curl_setopt( $ch, CURLOPT_USERAGENT, $this->gUserAgent );
		curl_setopt( $ch, CURLOPT_HEADER, 0 );
		curl_setopt( $ch, CURLOPT_RETURNTRANSFER, 1 );
		$data = curl_exec( $ch );

		if ( !$data ) {

			throw new \Exception ( 'Curl error: ' . htmlspecialchars( curl_error( $ch ) ) ) ;
		}
		curl_close( $ch );
		$token = json_decode( $data );
		if ( is_object( $token ) && isset( $token->error ) ) {

			throw new \Exception ( 'Error retrieving token2: ' . htmlspecialchars( json_encode($token) ) ) ;
		}
		if ( !is_object( $token ) || !isset( $token->key ) || !isset( $token->secret ) ) {

			throw new \Exception ( 'Invalid response from token request' ) ;
		}

		
		session_start();
		$_SESSION['tokenKey'] = $this->gTokenKey = $token->key;
		$_SESSION['tokenSecret'] = $this->gTokenSecret = $token->secret;
		if ( $this->use_cookies ) {
			$t = time()+$this->cookie_best_before ;
			setcookie ( 'tokenKey' , $_SESSION['tokenKey'] , $t , $this->getCookiePath() ) ;
			setcookie ( 'tokenSecret' , $_SESSION['tokenSecret'] , $t , $this->getCookiePath() ) ;
		}
		session_write_close();
	}

	
	function sign_request( $method, $url, $params = [] ) {

		$parts = parse_url( $url );

		
		$scheme = isset( $parts['scheme'] ) ? $parts['scheme'] : 'http';
		$host = isset( $parts['host'] ) ? $parts['host'] : '';
		$port = isset( $parts['port'] ) ? $parts['port'] : ( $scheme == 'https' ? '443' : '80' );
		$path = isset( $parts['path'] ) ? $parts['path'] : '';
		if ( ( $scheme == 'https' && $port != '443' ) ||
			( $scheme == 'http' && $port != '80' ) 
		) {
			
			$host = "$host:$port";
		}

		
		$pairs = [];
		parse_str( isset( $parts['query'] ) ? $parts['query'] : '', $query );
		$query += $params;
		unset( $query['oauth_signature'] );
		if ( $query ) {
			$query = array_combine(
				
				array_map( 'rawurlencode', array_keys( $query ) ),
				array_map( 'rawurlencode', array_values( $query ) )
			);
			ksort( $query, SORT_STRING );
			foreach ( $query as $k => $v ) {
				$pairs[] = "$k=$v";
			}
		}

		$toSign = rawurlencode( strtoupper( $method ) ) . '&' .
			rawurlencode( "$scheme://$host$path" ) . '&' .
			rawurlencode( join( '&', $pairs ) );
		$key = rawurlencode( $this->gConsumerSecret ) . '&' . rawurlencode( $this->gTokenSecret );
		return base64_encode( hash_hmac( 'sha1', $toSign, $key, true ) );
	}

	
	function doAuthorizationRedirect($callback='') {
		
		
		$this->gTokenSecret = '';
		$url = $this->getOAuthURL ( 'initiate' , true ) ;
		$query = [
			'format' => 'json',
		
			
			'oauth_callback' => 'oob', 
			'oauth_consumer_key' => $this->gConsumerKey,
			'oauth_version' => '1.0',
			'oauth_nonce' => md5( microtime() . mt_rand() ),
			'oauth_timestamp' => time(),

			
			'oauth_signature_method' => 'HMAC-SHA1',
		] ;
		if ( $callback!='' ) $query['oauth_callback'] = $callback ;
		$url .= http_build_query( $query );
		$signature = $this->sign_request( 'GET', $url );
		$url .= "&oauth_signature=" . urlencode( $signature );
		$ch = curl_init();
		curl_setopt( $ch, CURLOPT_URL, $url );
		curl_setopt( $ch, CURLOPT_SSL_VERIFYPEER, false );
		curl_setopt( $ch, CURLOPT_SSL_VERIFYHOST, 0 );
		curl_setopt( $ch, CURLOPT_USERAGENT, $this->gUserAgent );
		curl_setopt( $ch, CURLOPT_HEADER, 0 );
		curl_setopt( $ch, CURLOPT_RETURNTRANSFER, 1 );
		$data = curl_exec( $ch );
		if ( !$data ) {
			header( "HTTP/1.1 500 Internal Server Error" );
			throw new \Exception ( 'Curl error: ' . htmlspecialchars( curl_error( $ch ) ) ) ;
		}
		curl_close( $ch );
		$token = json_decode( $data );
		if ( $token === NULL ) {
			throw new \Exception ( $data ) ;
		}
		if ( is_object( $token ) && isset( $token->error ) ) {
			header( "HTTP/1.1 500 Internal Server Error" );
			$token->callback = $callback ;
			throw new \Exception ( 'Error retrieving token1: ' . htmlspecialchars( json_encode($token) ) ) ;
		}
		if ( !is_object( $token ) || !isset( $token->key ) || !isset( $token->secret ) ) {
			header( "HTTP/1.1 500 Internal Server Error" );
			throw new \Exception ( 'Invalid response from token request' ) ;
		}

		
		session_start();
		$_SESSION['tokenKey'] = $token->key;
		$_SESSION['tokenSecret'] = $token->secret;
		if ( $this->use_cookies ) {
			$t = time()+60*60*24*30 ; 
			setcookie ( 'tokenKey' , $_SESSION['tokenKey'] , $t , $this->getCookiePath() ) ;
			setcookie ( 'tokenSecret' , $_SESSION['tokenSecret'] , $t , $this->getCookiePath() ) ;
		}
		session_write_close();

		
		$url = $this->getOAuthURL ( 'authorize' , true ) ;
		$arr = [
			'oauth_token' => $token->key,
			'oauth_consumer_key' => $this->gConsumerKey,
		] ;
		if ( $callback != '' ) $arr['callback'] = $callback ;
		$url .= http_build_query( $arr );
		header( "Location: $url" );
		echo 'Please see <a href="' . htmlspecialchars( $url ) . '">' . htmlspecialchars( $url ) . '</a>';
	}

	function doIdentify() {

		$url = $this->getOAuthURL ( 'identify' , false ) ;
		$headerArr = [
			
			'oauth_consumer_key' => $this->gConsumerKey,
			'oauth_token' => $this->gTokenKey,
			'oauth_version' => '1.0',
			'oauth_nonce' => md5( microtime() . mt_rand() ),
			'oauth_timestamp' => time(),

			
			'oauth_signature_method' => 'HMAC-SHA1',
		];
		$signature = $this->sign_request( 'GET', $url, $headerArr );
		$headerArr['oauth_signature'] = $signature;

		$header = [];
		foreach ( $headerArr as $k => $v ) {
			$header[] = rawurlencode( $k ) . '="' . rawurlencode( $v ) . '"';
		}
		$header = 'Authorization: OAuth ' . join( ', ', $header );
		if ( $this->testing ) print "HEADER: {$header}\n" ;

		$ch = curl_init();
		curl_setopt( $ch, CURLOPT_URL, $url );
		curl_setopt( $ch, CURLOPT_HTTPHEADER, [ $header ] );
		curl_setopt( $ch, CURLOPT_SSL_VERIFYPEER, false );
		curl_setopt( $ch, CURLOPT_SSL_VERIFYHOST, 0 );
		curl_setopt( $ch, CURLOPT_USERAGENT, $this->gUserAgent );
		curl_setopt( $ch, CURLOPT_HEADER, 0 );
		curl_setopt( $ch, CURLOPT_RETURNTRANSFER, 1 );
		$data = curl_exec( $ch );
		if ( !$data ) {
			header( "HTTP/1.1 $errorCode Internal Server Error" );
			throw new \Exception ( 'Curl error: ' . htmlspecialchars( curl_error( $ch ) ) ) ;
		}
		$err = json_decode( $data );
		if ( is_object( $err ) && isset( $err->error ) && $err->error === 'mwoauthdatastore-access-token-not-found' ) {

			return (object) ['is_authorized'=>false] ;
		}
		
		
		$fields = explode( '.', $data );
		if ( count( $fields ) !== 3 ) {
			header( "HTTP/1.1 $errorCode Internal Server Error" );
			throw new \Exception ( 'Invalid identify response: ' . htmlspecialchars( $data ) ) ;
		}

		
		$header = base64_decode( strtr( $fields[0], '-_', '+/' ), true );
		if ( $header !== false ) {
			$header = json_decode( $header );
		}
		if ( !is_object( $header ) || $header->typ !== 'JWT' || $header->alg !== 'HS256' ) {
			header( "HTTP/1.1 $errorCode Internal Server Error" );
			throw new \Exception ( 'Invalid header in identify response: ' . htmlspecialchars( $data ) ) ;
		}

		
		$sig = base64_decode( strtr( $fields[2], '-_', '+/' ), true );
		$check = hash_hmac( 'sha256', $fields[0] . '.' . $fields[1], $this->gConsumerSecret, true );
		if ( $sig !== $check ) {
			header( "HTTP/1.1 $errorCode Internal Server Error" );
			$out = 'JWT signature validation failed: ' . htmlspecialchars( $data );
			throw new \Exception ( $out ) ;
		}

		
		$payload = base64_decode( strtr( $fields[1], '-_', '+/' ), true );
		if ( $payload !== false ) {
			$payload = json_decode( $payload );
		}
		if ( !is_object( $payload ) ) {
			header( "HTTP/1.1 $errorCode Internal Server Error" );
			throw new \Exception ( 'Invalid payload in identify response: ' . htmlspecialchars( $data ) ) ;
		}
		
		$payload->is_authorized = true ;
		return $payload ;
	}

	
	function doApiQuery( $post, &$ch = null , $mode = '' , $iterations_left = 5 , $last_maxlag = -1 ) {
		if ( $iterations_left <= 0 ) return ; 

		global $maxlag ;
		if ( !isset($maxlag) ) $maxlag = 5 ;
		$maxlag *= 1 ;
		$last_maxlag *= 1 ;
		$give_maxlag = $maxlag ;
		if ( $last_maxlag != -1 ) $give_maxlag = $last_maxlag ;
		$give_maxlag *= 1 ;

		
		if ( isset($post['action']) and $post['action']=='query' and isset($post['meta']) and $post['meta']=='userinfo' ) {
			$give_maxlag = 99999 ;
		}

		$post['maxlag'] = round ( $give_maxlag * 1 ) ;
		$headerArr = [
			
			'oauth_consumer_key' => $this->gConsumerKey,
			'oauth_token' => $this->gTokenKey,
			'oauth_version' => '1.0',
			'oauth_nonce' => md5( microtime() . mt_rand() ),
			'oauth_timestamp' => time(),

			
			'oauth_signature_method' => 'HMAC-SHA1',
		];

		$to_sign = '' ;
		if ( $mode == 'upload' ) {
			$to_sign = $headerArr ;
		} else {
			$to_sign = $post + $headerArr ;
		}
		$url = $this->apiUrl ;
		if ( $mode == 'identify' ) $url .= '/identify' ;
		$signature = $this->sign_request( 'POST', $url, $to_sign );
		$headerArr['oauth_signature'] = $signature;

		$header = [];
		foreach ( $headerArr as $k => $v ) {
			$header[] = rawurlencode( $k ) . '="' . rawurlencode( $v ) . '"';
		}
		$header = 'Authorization: OAuth ' . join( ', ', $header );

		if ( !$ch ) {
			$ch = curl_init();
			
		}
		
		$post_fields = '' ;
		if ( $mode == 'upload' ) {
			$post_fields = $post ;
			$post_fields['file'] = new \CurlFile($post['file'], 'application/octet-stream', $post['filename']);
		} else {
			$post_fields = http_build_query( $post ) ;
		}
		
		curl_setopt( $ch, CURLOPT_POST, true );
		curl_setopt( $ch, CURLOPT_URL, $url );
		curl_setopt( $ch, CURLOPT_POSTFIELDS, $post_fields );
		curl_setopt( $ch, CURLOPT_HTTPHEADER, [ $header ] );
		curl_setopt( $ch, CURLOPT_SSL_VERIFYPEER, false );
		curl_setopt( $ch, CURLOPT_SSL_VERIFYHOST, 0 );
		curl_setopt( $ch, CURLOPT_USERAGENT, $this->gUserAgent );
		curl_setopt( $ch, CURLOPT_HEADER, 0 );
		curl_setopt( $ch, CURLOPT_RETURNTRANSFER, 1 );

		$data = curl_exec( $ch );

		if ( !$data ) return ;
		$ret = json_decode( $data );
		if ( $ret == null ) return ;
		
		if ( isset($ret->error) and isset($ret->error->code) and $ret->error->code == 'maxlag' ) {
			$lag = $maxlag * 1 ;
			if ( isset($ret->error->lag) ) $last_maxlag = $ret->error->lag*1 + $maxlag*1 ;
			sleep ( $lag ) ;
			$ch = null ;
			$ret = $this->doApiQuery( $post, $ch , '' , $iterations_left-1 , $last_maxlag*1 ) ;
		}
		
		return $ret ;
	}

	

	
	function getWikiBaseUrl () {
		if ( $this->apiUrl != '' ) {
			return preg_replace ( '#/w/api\.php.*$#' , '' , $this->apiUrl ) ;
		}
		if ( $this->mwOAuthUrl != '' ) {
			$parts = parse_url ( $this->mwOAuthUrl ) ;
			if ( isset( $parts['scheme'] , $parts['host'] ) ) {
				return $parts['scheme'] . '://' . $parts['host'] ;
			}
		}
		global $wikibase_base ;
		if ( isset( $wikibase_base ) && $wikibase_base != '' ) return rtrim ( $wikibase_base , '/' ) ;
		return '' ;
	}

	function doesClaimExist ( $claim ) {
		$q = 'Q' . str_replace('Q','',$claim['q'].'') ;
		$p = 'P' . str_replace('P','',$claim['prop'].'') ;
		$url = $this->apiUrl . '?action=wbgetentities&format=json&props=claims&ids=' . $q ;
		$j = json_decode ( file_get_contents ( $url ) ) ;

		if ( !isset ( $j->entities ) ) return false ;
		if ( !isset ( $j->entities->$q ) ) return false ;
		if ( !isset ( $j->entities->$q->claims ) ) return false ;
		if ( !isset ( $j->entities->$q->claims->$p ) ) return false ;

		$nid = 'numeric-id' ;
		$does_exist = false ;
		$cp = $j->entities->$q->claims->$p ; 
		foreach ( $cp AS $k => $v ) {
			if ( $claim['type'] == 'item' ) {
				if ( !isset($v->mainsnak) ) continue ;
				if ( !isset($v->mainsnak->datavalue) ) continue ;
				if ( !isset($v->mainsnak->datavalue->value) ) continue ;
				if ( $v->mainsnak->datavalue->value->$nid != str_replace('Q','',$claim['target'].'') ) continue ;
				$does_exist = true ;
			} elseif ( $claim['type'] == 'string' ) {
				if ( !isset($v->mainsnak) ) continue ;
				if ( !isset($v->mainsnak->datavalue) ) continue ;
				if ( !isset($v->mainsnak->datavalue->value) ) continue ;
				if ( $v->mainsnak->datavalue->value != $claim['text'] ) continue ;
				$does_exist = true ;
			} elseif ( $claim['type'] == 'date' ) {
				if ( !isset($v->mainsnak) ) continue ;
				if ( !isset($v->mainsnak->datavalue) ) continue ;
				if ( !isset($v->mainsnak->datavalue->value) ) continue ;
				if ( !isset($v->mainsnak->datavalue->value->time) ) continue ;
				if ( $v->mainsnak->datavalue->value->time != $claim['date'] ) continue ;
				if ( $v->mainsnak->datavalue->value->precision != $claim['prec'] ) continue ;
				$does_exist = true ;
			} else if ( $claim['type'] == 'monolingualtext' ) {
				if ( !isset($v->mainsnak) ) continue ;
				if ( !isset($v->mainsnak->datavalue) ) continue ;
				if ( !isset($v->mainsnak->datavalue->value) ) continue ;
				if ( !isset($v->mainsnak->datavalue->value->text) ) continue ;
				if ( $v->mainsnak->datavalue->value->text != $claim['text'] ) continue ;
				if ( $v->mainsnak->datavalue->value->language != $claim['language'] ) continue ;
				$does_exist = true ;
			} else if ( $claim['type'] == 'quantity' ) {
				if ( !isset($v->mainsnak) ) continue ;
				if ( !isset($v->mainsnak->datavalue) ) continue ;
				if ( !isset($v->mainsnak->datavalue->value) ) continue ;
				if ( !isset($v->mainsnak->datavalue->value->amount) ) continue ;
				if ( $v->mainsnak->datavalue->value->amount != $claim['amount'] ) continue ;
				if ( $v->mainsnak->datavalue->value->unit != $claim['unit'] ) continue ;
				$does_exist = true ;
			}
		}
	
		return $does_exist ;
	}

	function getConsumerRights () {
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query',
			'meta' => 'userinfo',
			'uiprop' => 'blockinfo|groups|rights'
		], $ch );
		

		return $res ;
	}

	function setToolTag ( &$params , $summary = '' ) {
		global $tool_hashtag ;
		if ( $this->use_tag_parameter and isset($tool_hashtag) and $tool_hashtag!='undefined' and in_array($tool_hashtag,$this->tag_parameter_whitelist) ) {
			if ( isset($tool_hashtag) and $tool_hashtag != '' ) {
				if (isset($params['tags'])) $params['tags'] .= "|{$tool_hashtag}";
				else $params['tags'] = $tool_hashtag ;
			}
		} else {
			if ( isset($tool_hashtag) and $tool_hashtag != '' and $tool_hashtag!='undefined' ) {
				if ( $summary == '' ) $summary = "#{$tool_hashtag}" ;
				else $summary .= " #{$tool_hashtag}" ;
			}
		}
		if ( $summary != '' ) $params['summary'] = $summary ;
	}

	
	function setLabel ( $q , $text , $language , $summary = '' ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setLabel]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'wbsetlabel',
			'id' => $q,
			'language' => $language ,
			'value' => $text ,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);

		
		$res = $this->doApiQuery( $params , $ch );
		
		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}
	
	
	function setSitelink ( $q , $site , $title ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setLabel]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'wbsetsitelink',
			'id' => $q,
			'linksite' => $site,
			'linktitle' => $title,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);

		
		$res = $this->doApiQuery( $params , $ch );
		
		$this->last_res = $res ;
		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}
	
	
	function setDesc ( $q , $text , $language , $summary = '' ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setLabel]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'wbsetdescription',
			'id' => $q,
			'language' => $language ,
			'value' => $text ,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);

		
		$res = $this->doApiQuery( $params , $ch );
		
		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}
	
	
	function set_Alias ( $q , $text , $language , $mode ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setLabel]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'wbsetaliases',
			$mode => $text ,
			'id' => $q,
			'language' => $language ,

			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);

		
		$res = $this->doApiQuery( $params , $ch );
		
		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}
	
	
	function setPageText ( $page , $text ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setPageText]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'edit',
			'title' => $page,
			'text' => $text ,
			'minor' => '' ,
			'token' => $token,
		] ;
		$this->setToolTag($params,$summary);
		
		
		$res = $this->doApiQuery( $params, $ch );
		
		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}
	
	function addPageText ( $page , $text , $header , $summary , $section ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setPageText]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;
		
		$params = [
			'format' => 'json',
			'action' => 'edit',
			'title' => $page,
			'appendtext' => $text ,
			'sectiontitle' => $header ,
			'minor' => '' ,
			'token' => $token,
		] ;
		$this->setToolTag($params,$summary);
		
		if ( isset ( $section ) and $section != '' ) $params['section'] = $section ;
		
		
		$res = $this->doApiQuery( $params , $ch );
		
		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}
	
	function createItem ( $data = '' ) {
	
		if ( $data == '' ) $data = (object) [] ;
	
		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [createItem]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'wbeditentity',
			'new' => 'item' ,
			'data' => json_encode ( $data ) ,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);

		$res = $this->doApiQuery( $params , $ch );

		$this->last_res = $res ;
		if ( isset ( $res->error ) ) return false ;

		$this->sleepAfterEdit ( 'create' ) ;

		return true ;
	}

	function createItemFromPage ( $site , $page ) {
		$page = str_replace ( ' ' , '_' , $page ) ;
	
		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [createItemFromPage]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$data = [ 'sitelinks' => [ $site => [ "site" => $site ,"title" => $page ] ] ] ;
		$m = [] ;
		if ( preg_match ( '/^(.+)wiki(|quote)$/' , $site , $m ) ) {
			$nice_title = preg_replace ( '/\s+\(.+\)$/' , '' , str_replace ( '_' , ' ' , $page ) ) ;
			$lang = $m[1] ;
			$lang_map = [
				'als' => 'gsw',
				'bat_smg' => 'sgs',
				'be_x_old' => 'be-tarask',
				'bh' => 'bho',
				'commons' => 'en',
				'fiu_vro' => 'vro',
				'mediawiki' => 'en',
				'meta' => 'en',
				'no' => 'nb',
				'roa_rup' => 'rup',
				'simple' => 'en',
				'species' => 'en',
				'wikidata' => 'en',
				'zh_classical' => 'lzh',
				'zh_min_nan' => 'nan',
				'zh_yue' => 'yue',
			] ;
			if ( isset( $lang_map[ $lang ] ) ) $lang = $lang_map[ $lang ] ;
			$data['labels'] = [ $lang => [ 'language' => $lang , 'value' => $nice_title ] ] ;
		}

		$params = [
			'format' => 'json',
			'action' => 'wbeditentity',
			'new' => 'item' ,
			'data' => json_encode ( $data ) ,
			'token' => $token,
			'bot' => 1
		] ;
		if ( !isset($summary) ) $summary='';
		$this->setToolTag($params,$summary);

		$res = $this->doApiQuery( $params , $ch );

		$this->last_res = $res ;
		if ( isset ( $res->error ) ) return false ;

		$this->sleepAfterEdit ( 'create' ) ;

		return true ;
	}

	function removeClaim ( $id , $baserev ) {
		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [removeClaim]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;
	
	
	
		
		$params = [
			'format' => 'json',
			'action' => 'wbremoveclaims',
			'claim' => $id ,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);
		if ( isset ( $baserev ) and $baserev != '' ) $params['baserevid'] = $baserev ;

		$res = $this->doApiQuery( $params , $ch );

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}
	
	
	
	
	
	
	function setSource ( $statement , $snaks_json ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setSource]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'wbsetreference',
			'statement' => $statement ,
			'snaks' => $snaks_json ,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);
		
		

		$res = $this->doApiQuery( $params, $ch );

		$this->last_res = $res ;
		if ( isset ( $res->error ) ) {
			if ( $res->error->code == 'modification-failed' ) return true ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;

	}

	
	function createRedirect ( $from , $to ) {
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [createRedirect]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'wbcreateredirect',
			'from' => $from ,
			'to' => $to ,
			'token' => $token,
			'bot' => 1
		] ;

		$res = $this->doApiQuery( $params, $ch );

		$this->last_res = $res ;
		if ( isset ( $res->error ) ) return false ;

		$this->sleepAfterEdit ( 'create' ) ;

		return true ;
	}

	function genericAction ( $j , $summary = '' ) {
		if ( is_array($j) ) $j = (object) $j ;
		if ( !isset($j->action) ) { 
			$this->error = "No action in " . json_encode ( $j ) ;
			return false ;
		}
		
		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [genericAction]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}

		$j->token = $res->query->tokens->csrftoken;
		$j->format = 'json' ;
		$j->bot = 1 ;
		
		$params = [] ;
		foreach ( $j AS $k => $v ) $params[$k] = $v ;

		$this->setToolTag($params,$summary);

		$res = $this->doApiQuery( $params, $ch );

		$this->last_res = $res ;
		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		if ( $j->action == 'wbeditentity' and isset($j->{'new'}) ) $this->sleepAfterEdit ( 'create' ) ;
		else $this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}

	function setClaim ( $claim , $summary = '' ) {
		if ( !isset ( $claim['claim'] ) ) { 
			if ( $this->doesClaimExist($claim) ) return true ;
		}

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setClaim]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;
	

		
		$value = "" ;
		if ( $claim['type'] == 'item' ) {
			$value = '{"entity-type":"item","numeric-id":'.str_replace('Q','',$claim['target'].'').'}' ;
		} elseif ( $claim['type'] == 'string' ) {
			$value = json_encode($claim['text']) ;

		} elseif ( $claim['type'] == 'date' ) {
			$value = '{"time":"'.$claim['date'].'","timezone": 0,"before": 0,"after": 0,"precision": '.$claim['prec'].',"calendarmodel": "'.$this->getWikiBaseUrl().'/wiki/Q1985727"}' ;
		} else if ( $claim['type'] == 'location' ) {
			$value = '{"latitude":'.$claim['lat'].',"precision":0.000001,"longitude": '.$claim['lon'].',"globe": "'.$this->getWikiBaseUrl().'/wiki/Q2"}' ;
		} else if ( $claim['type'] == 'quantity' ) {
			$value = '{"amount":'.$claim['amount'].',"unit": "'.$claim['unit'].'","upperBound":'.$claim['upper'].',"lowerBound":'.$claim['lower'].'}' ;
		} else if ( $claim['type'] == 'monolingualtext' ) {
			$value = '{"text":' . json_encode($claim['text']) . ',"language":' . json_encode($claim['language']) . '}' ;
		}
		
		$params = [
			'format' => 'json',
			'action' => 'wbcreateclaim',
			'snaktype' => 'value' ,
			'property' => 'P' . str_replace('P','',$claim['prop'].'') ,
			'value' => $value ,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);
	
		if ( isset ( $claim['claim'] ) ) { 
			$params['action'] = 'wbsetqualifier' ;
			$params['claim'] = $claim['claim'] ;
		} else {
			$params['entity'] = $claim['q'] ;
		}

		$res = $this->doApiQuery( $params, $ch );

		$this->last_res = $res ;
		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;

		return true ;
	}

	function mergeItems ( $q_from , $q_to , $summary = '' ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'ignoreconflicts' => 'description' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setClaim]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;
	
		$params = [
			'format' => 'json',
			'action' => 'wbmergeitems',
			'fromid' => $q_from ,
			'toid' => $q_to ,
			'ignoreconflicts' => 'description|sitelink' ,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);

		$res = $this->doApiQuery( $params, $ch );

		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		return true ;
	}

	function deletePage ( $page , $reason ) {

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [setClaim]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>';
			return false ;
		}
		$token = $res->query->tokens->csrftoken;
		
		$params = [
			'format' => 'json',
			'action' => 'delete',
			'title' => $page ,
			'token' => $token,
			'bot' => 1
		] ;
		$this->setToolTag($params,$summary);
		if ( $reason != '' ) $params['reason'] = $reason ;
	
		$res = $this->doApiQuery( $params , $ch );

		if ( isset ( $res->error ) ) {
			$this->error = $res->error->info ;
			return false ;
		}

		$this->sleepAfterEdit ( 'edit' ) ;
		return true ;
	}

	function doUploadFromFile ( $local_file , $new_file_name , $desc , $comment , $ignorewarnings ) {
	
		$new_file_name = ucfirst ( str_replace ( ' ' , '_' , $new_file_name ) ) ;

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [uploadFromURL]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>' ;
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'upload' ,
			'comment' => $comment ,
			'text' => $desc ,
			'token' => $token ,
			'filename' => $new_file_name ,
			'file' => $local_file 
		] ;
		$this->setToolTag($params,$comment);
		if ( $ignorewarnings ) $params['ignorewarnings'] = 1 ;
		
		$res = $this->doApiQuery( $params , $ch , 'upload' );

		$this->last_res = $res ;
		if ( !isset($res->upload) ) {
			$this->error = $res->error->info ;
			return false ;
		} else if ( $res->upload->result != 'Success' ) {
			$this->error = $res->upload->result ;
			return false ;
		}

		$this->sleepAfterEdit ( 'upload' ) ;

		return true ;
	}

	function doUploadFromURL ( $url , $new_file_name , $desc , $comment = '' , $ignorewarnings = true , $summary = '' ) {
		if ( $new_file_name == '' ) {
			$a = explode ( '/' , $url ) ;
			$new_file_name = array_pop ( $a ) ;
		}
		$new_file_name = ucfirst ( str_replace ( ' ' , '_' , $new_file_name ) ) ;

		
		$basedir = '/data/project/magnustools/tmp' ;
		$tmpfile = tempnam ( $basedir , 'doUploadFromURL' ) ;
		copy($url, $tmpfile) ;

		
		$ch = null;
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query' ,
			'meta' => 'tokens'
		], $ch );
		if ( !isset( $res->query->tokens->csrftoken ) ) {
			$this->error = 'Bad API response [uploadFromURL]: <pre>' . htmlspecialchars( var_export( $res, 1 ) ) . '</pre>' ;
			unlink ( $tmpfile ) ;
			return false ;
		}
		$token = $res->query->tokens->csrftoken;

		$params = [
			'format' => 'json',
			'action' => 'upload' ,
			'comment' => $comment ,
			'text' => $desc ,
			'token' => $token ,
			'filename' => $new_file_name ,
			'file' => $tmpfile 
		] ;
		$this->setToolTag($params,$summary);
		if ( $ignorewarnings ) $params['ignorewarnings'] = 1 ;
		
		$res = $this->doApiQuery( $params , $ch , 'upload' );

		unlink ( $tmpfile ) ;
		
		$this->last_res = $res ;
		if ( $res->upload->result != 'Success' ) {
			$this->error = $res->upload->result ;
			return false ;
		}

		$this->sleepAfterEdit ( 'upload' ) ;

		return true ;
	}

	
	function isAuthOK () {

		$ch = null;

		
		$res = $this->doApiQuery( [
			'format' => 'json',
			'action' => 'query',
			'uiprop' => 'groups|rights' ,
			'meta' => 'userinfo',
		], $ch , 'userinfo' );

		if ( isset( $res->error->code ) && $res->error->code === 'mwoauth-invalid-authorization' ) {
			
			$this->error = 'You haven\'t authorized this application yet! Go <a target="_blank" href="' . htmlspecialchars( $_SERVER['SCRIPT_NAME'] ) . '?action=authorize">here</a> to do that, then reload this page.' ;
			return false ;
		}

		if ( !isset( $res->query->userinfo ) ) {
			$this->error = 'Not authorized (bad API response [isAuthOK]: ' . htmlspecialchars( json_encode( $res) ) . ')' ;
			return false ;
		}
		if ( isset( $res->query->userinfo->anon ) ) {
			$this->error = 'Not logged in. (How did that happen?)' ;
			return false ;
		}

		$this->userinfo = $res->query->userinfo ;
		

		return true ;
	}

}
