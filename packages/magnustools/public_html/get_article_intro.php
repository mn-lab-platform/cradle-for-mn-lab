<?php

require_once ( __DIR__ . '/php/ToolforgeCommon.php' ) ;
$tfc = new ToolforgeCommon('get_article_intro') ;
require_once ( __DIR__ . '/legacy.php' ) ;

function dewikify ( $p , $lang ) {

	$p = preg_replace ( "/<ref[^>]+\/>/" , '' , $p ) ;
	$p = preg_replace ( "/<ref.+?<\/ref>/" , '' , $p ) ;

	$p = preg_replace ( "/\[\[([^|\]]+)\|([^\]]+)\]\]/" , '$2' , $p ) ;

	# Make nice "direct" interlanguage links
	$l2 = "[[" ;
	$p2 = explode ( $l2 , " " . $p ) ;
	$p = trim ( array_shift ( $p2 ) ) . ' ' ;
	foreach ( $p2 AS $part ) {
		$part2 = explode ( ']]' , ' ' . $part ) ;
		if ( count ( $part2 ) > 1 ) {
			$e1 = trim ( array_shift ( $part2 ) ) ;
			$e2 = implode ( $part2 ) ;
			$part = $e1 . $e2 ;
		}
		$p .= $part ;
	}

	# Remove templates
	if ( $lang == 'fr' ) {
	    $f = '/\{\{date\|([^|\}]+)\|([^|\}]+)\|([^|\}]+)\}\}/i' ;
	    $r = '${1} ${2} ${3}' ;
	    $p = preg_replace ( $f , $r , $p ) ;
	}

	while ( false !== strpos ( $p , '{{' ) ) {
		$p2 = explode ( '{{' , ' '.$p , 2 ) ;
		$p = substr ( array_shift ( $p2 ) , 1 ) ;
		$p2 = explode ( '}}' , array_pop ( $p2 ) , 2 ) ;
		$p .= array_pop ( $p2 ) ;
	}

	$p = preg_replace ( '/\(\s*\)/' , '' , $p ) ;
	$p = str_replace ( '[]' , '' , $p ) ;
	$p = str_replace ( '}}' , '' , $p ) ;

	$p = preg_replace ( '/\([ ,;.]+/' , '(' , $p ) ;
	$p = preg_replace ( '/\s+\)/' , ')' , $p ) ;
	$p = preg_replace ( '/\s*\(\s*\)\s*/' , ' ' , $p ) ;

	$p = preg_replace ( '/\s+/' , ' ' , $p ) ;
	$p = preg_replace ( "/''+/" , '' , $p ) ;

	return $p ;
}

$lang = $tfc->getRequest ( 'language' , 'en' ) ;
$project = $tfc->getRequest ( 'project' , 'wikipedia' ) ;
$title = $tfc->getRequest ( 'title' , '' ) ;
$callback = $tfc->getRequest ( 'callback' , '' ) ;

if ( $title == '' ) {

	print $tfc->getCommonHeader ( "Get article intro" ) ;
	print "
	<div>Generates a JSONP object with an article intro (first paragraph or so).</div>
	<form method='get' class='form-inline'>
	<table class='table table-condensed'>
	<tr><th>Project</th><td><input type='text' name='lang' value='".htmlspecialchars($lang, ENT_QUOTES, 'UTF-8')."'/>.<input type='text' name='project' value='".htmlspecialchars($project, ENT_QUOTES, 'UTF-8')."'/></td></tr>
	<tr><th>Title</th><td><input type='text' name='title' value='".htmlspecialchars($title, ENT_QUOTES, 'UTF-8')."'/></td></tr>
	<tr><th>Callback</th><td><input type='text' name='callback' value='".htmlspecialchars($callback, ENT_QUOTES, 'UTF-8')."'/> (function to call for JSONP)</td></tr>
	<tr><td/><td><input type='submit' class='btn btn-primary' value='Do it!'/></td></tr>
	</table>
	</form>
	" ;

} else {
	$wiki = $tfc->getWikiForLanguageProject ( $lang , $project ) ;
	$text = $tfc->getWikiPageText ( $wiki , $title ) ;
	$p = get_initial_paragraph ( $text , $lang ) ;
	$p = dewikify ( $p , $lang ) ;

	// Sanitize JSONP callback to prevent XSS
	$callback = preg_replace ( '/[^a-zA-Z0-9_.]/' , '' , $callback ) ;

	header('Content-type: application/json; charset=utf-8');
	print "$callback(" ;
	print json_encode ( $p ) ;
	print ");" ;
}
