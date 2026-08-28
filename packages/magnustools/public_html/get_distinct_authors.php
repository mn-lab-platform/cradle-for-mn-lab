<?PHP

@set_time_limit ( 10*60 ) ; # Time limit 10min

require_once ( __DIR__ . '/php/ToolforgeCommon.php' ) ;
$tfc = new ToolforgeCommon('get_distinct_authors') ;

$language = $tfc->getRequest ( 'language' , 'en' ) ;
$project = $tfc->getRequest ( 'project' , 'wikipedia' ) ;
$page = $tfc->getRequest ( 'page' , '' ) ;
$pages = $tfc->getRequest ( 'pages' , '' ) ;
if ( $pages == '' ) $pages = array() ;
else $pages = explode ( "|" , str_replace ( "\n" , '|' , $pages ) ) ;
if ( $page != '' ) $pages[] = $page ;

if ( count ( $pages ) == 0 ) {

	print $tfc->getCommonHeader ( "Get distinct authors" ) ;
	print "
	<div>Generates a distinct list of authors for a set of articles.</div>
	<form method='get' class='form-inline'>
	<table class='table table-condensed'>
	<tr><th>Project</th><td><input type='text' name='language' value='".htmlspecialchars($language, ENT_QUOTES, 'UTF-8')."'/>.<input type='text' name='project' value='".htmlspecialchars($project, ENT_QUOTES, 'UTF-8')."'/> (for wikidata, use \"en.wikidata\")</td></tr>
	<tr><th>Articles</th><td><textarea name='pages' rows='5' cols='80' style='width:100%'>" . htmlspecialchars(implode ( "\n" , $pages ), ENT_QUOTES, 'UTF-8') . "</textarea></td></tr>
	<tr><td/><td><input type='submit' class='btn btn-primary' value='Do it!'/></td></tr>
	</table>
	</form>
	" ;

} else {

	$db = $tfc->openDB ( $language , $project ) ;
	$authors = array () ;

	$p = array() ;
	foreach ( $pages AS $page ) {
		$page = trim ( $page ) ;
		if ( $page == '' ) continue ;
		$page = $db->real_escape_string ( str_replace ( ' ' , '_' , $page ) ) ;
		$p[] = $page ;
	}

	$sql = "select page_id from page where page_namespace=0 AND page_title IN (\"" . implode ( '","' , $p ) . "\")" ;
	$sql = "SELECT actor_name,count(*) AS cnt FROM revision_userindex,actor WHERE actor_id=rev_actor AND actor_user IS NOT NULL AND rev_page IN ($sql) GROUP BY actor_name" ;

	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']');
	while($o = $result->fetch_object()){
		$authors[$o->actor_name] = $o->cnt * 1 ;
	}

	arsort ( $authors ) ;

	header('Content-type: text/plain; charset=utf-8');
	foreach ( $authors AS $a => $cnt ) print "$a\t($cnt edits)\n" ;
}
