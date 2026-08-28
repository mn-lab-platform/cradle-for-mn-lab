<?PHP

require_once ( __DIR__ . '/php/ToolforgeCommon.php' ) ;
$tfc = new ToolforgeCommon('update_article_counter') ;
require_once ( __DIR__ . '/legacy.php' ) ;
ini_set('memory_limit','64M');


$language = $tfc->getRequest ( 'language' , 'en' ) ;
$project = $tfc->getRequest ( 'project' , 'wikipedia' ) ;
$page = $tfc->getRequest ( 'page' , '' ) ;
$depth = 10 ;

//  <span name='articlecount' category='Eifel'>1476</span>

print $tfc->getCommonHeader ( 'Update article counter' ) ;


if ( $page != '' ) {
	$sep1 = '<span ' ;
	$sep2 = '</span>' ;
	$wiki = $tfc->getWikiForLanguageProject ( $language , $project ) ;
	$server = $tfc->getWebserverForWiki ( $wiki ) ;
	$url = "https://{$server}/w/index.php?title=" . urlencode(str_replace(' ', '_', $page)) . "&action=raw" ;
	$orig_text = file_get_contents ( $url ) ;
	$text = explode ( $sep1 , ' ' . $orig_text ) ;
	$res = array_shift ( $text ) ;
	$res = substr ( $res , 1 ) ;
	foreach ( $text AS $t ) {
		$res .= $sep1 ;
		$s = explode ( '>' , $t , 2 ) ;
		if ( count ( $s ) != 2 ) {
			$res .= $t ;
			continue ;
		}
		if ( !preg_match ( '/articlecount/' , $s[0] ) ) {
			$res .= $t ;
			continue ;
		}
		$res .= $s[0] . '>' ;
		$u = explode ( 'category=' , $s[0] , 2 ) ;
		$u = array_pop ( $u ) ;
		$category = substr ( trim ( $u ) , 1 , -1 ) ;

		$s = explode ( $sep2 , $s[1] , 2 ) ;

		print "Untersuche Kategorie \"" . htmlspecialchars($category, ENT_QUOTES, 'UTF-8') . "\" ... " ; $tfc->flush() ;

		$done = array () ;
		$db = $tfc->openDB ( $language , $project ) ;
		$articles = $tfc->getPagesInCategory ( $db , $category , $depth , 0 ) ;

		print count ( $articles ) . " Artikel gefunden.<br/>" ;

		$res .= count ( $articles ) . $sep2 . $s[1] ;
	}

	if ( $res == $orig_text ) {
		print "<b>" . htmlspecialchars($page, ENT_QUOTES, 'UTF-8') . "</b> hat sich bezüglich der Artikelzahlen nicht verändert." ;
	} else {
		print cGetEditButton ( $res , $page , $language , $project , "Updating article counter(s)" , "Edit (diff)" , false , false , true , true ) ;
	}


} else {
	print "
	<div>Counts articles in a WikiProject, and creates an edit button to change the number in the project page (you might have to add an XSS exception).</div>
	<div>Example usage : <pre>https://tools.wmflabs.org/magnustools/update_article_counter.php?language=de&amp;project=wikipedia&amp;page=Portal:Eifel</pre></div>
	<div>The page must contain a tag like this: <pre>&lt;span name='articlecount' category='Eifel'&gt;1476&lt;/span&gt;</pre></div>
	" ;
}


print "</body>" ;
print "</html>\n" ;
$tfc->flush() ;
