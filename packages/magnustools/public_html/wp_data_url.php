<?PHP

ini_set('user_agent','Magnus tools'); # Fake user agent

$title = isset($_GET['title']) ? $_GET['title'] : '' ;
$lang = isset($_GET['lang']) ? $_GET['lang'] : '' ;
$webp = isset($_GET['webp']) ? $_GET['webp'] : '' ;

if ( $title !== '' && $lang !== '' ) {
	// Validate lang to prevent SSRF
	if ( !preg_match ( '/^[a-z\-]+$/' , $lang ) ) {
		http_response_code(400) ;
		die('Invalid language code') ;
	}
	$context = stream_context_create(array('http' => array('header'=>'Connection: close\r\n')));
	$safe_title = urlencode($title) ;
	$p = @file_get_contents ( "https://$lang.wikipedia.org/wiki/$safe_title" , false , $context ) ;
	if ( $p === false ) {
		http_response_code(404) ;
		die('Could not fetch article') ;
	}
	$cnt = preg_match_all ( '/<img (.*?)src="(\/\/upload\..+?)"/' , $p , $m ) ;
	for ( $x = 0 ; $x < $cnt ; $x++ ) {
		$missing = $m[1][$x] ;
		$url = $m[2][$x] ;

		$type = explode ( "." , $url ) ;
		$type = strtolower ( array_pop ( $type ) ) ;
		if ( $webp !== '' ) {
			$type = "webp" ;
			preg_match ( '/\/(\d+)px-/' , $url , $n ) ;
			$px = isset($n[1]) ? $n[1] : 0 ;
			$img_url = "https://toolserver.org/~magnus/cgi-bin/webp.pl?q=50&sharpness=0&px=$px&thumburl=https:$url" ;
		} else $img_url = "https:$url" ;

		$img = @file_get_contents ( $img_url , false , $context ) ;
		if ( $img === false ) continue ;
		$img = base64_encode ( $img ) ;
		$img = "data:image/$type;base64,$img" ;
		$p = str_replace ( $url , $img , $p ) ;
	}
	print $p ;
}
