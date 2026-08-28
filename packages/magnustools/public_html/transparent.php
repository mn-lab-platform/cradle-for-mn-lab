<?PHP

require_once(__DIR__ . '/php/ToolforgeCommon.php');
$tfc = new ToolforgeCommon('transparent');

print $tfc->getCommonHeader ( 'Trans-parent' ) ;
print "<div>Find a translator!</div>" ;

$planguage = $tfc->getRequest ( 'planguage' , 'en' ) ;
$project = $tfc->getRequest ( 'project' , 'wikipedia' ) ;
$tlanguage = $tfc->getRequest ( 'tlanguage' , '' ) ;

if ( isset ( $_REQUEST['doit'] ) ) {
	$db = $tfc->openDB ( $planguage,$project ) ;
	$sql = "select distinct rc_user from recentchanges where rc_user>0 order by rc_timestamp desc limit 2000" ;
	$uids = array() ;
	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']');
	while($o = $result->fetch_object()){
		$uids[] = $o->rc_user ;
	}

	$l2 = $db->real_escape_string ( $tlanguage ) ;
	$l2 = strtolower ( $l2 ) ;
	$sql = "select /* SLOW_OK NM */ * from page,categorylinks,user where page_namespace=2 and cl_to=\"User_$l2-N\" and cl_from=page_id and page_title=replace(user_name,' ','_') and user_id IN (" . implode(',',$uids) . ")" ;
	print "<ol>" ;
	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']');
	while($o = $result->fetch_object()){
		print "<li><a href='https://".htmlspecialchars($planguage, ENT_QUOTES, 'UTF-8').".".htmlspecialchars($project, ENT_QUOTES, 'UTF-8').".org/wiki/User:" . htmlspecialchars($o->page_title, ENT_QUOTES, 'UTF-8') . "' target='_blank'>" . htmlspecialchars($o->user_name, ENT_QUOTES, 'UTF-8') . "</a></li>" ;
	}
	print "</ol>" ;
}

print "<form method='post'>" ;
print "<table class='table'>" ;
print "<tr><th>Project Language</th><td><input type='text' size=100 name='planguage' value='".htmlspecialchars($planguage, ENT_QUOTES, 'UTF-8')."' /></td></tr>" ;
print "<tr><th>Project</th><td><input type='text' size=100 name='project' value='".htmlspecialchars($project, ENT_QUOTES, 'UTF-8')."' /></td></tr>" ;
print "<tr><th>Other language</th><td><input type='text' size=100 name='tlanguage' value='".htmlspecialchars($tlanguage, ENT_QUOTES, 'UTF-8')."' /></td></tr>" ;
print "<tr><th/><td><input class='btn btn-primary' type='submit' name='doit' value='Do it' /></td></tr>" ;
print "</table>" ;
print "</form>" ;


print $tfc->getCommonFooter() ;
