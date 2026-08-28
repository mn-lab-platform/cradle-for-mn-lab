<?PHP

require_once(__DIR__ . '/php/ToolforgeCommon.php');
$tfc = new ToolforgeCommon('quick_counter');

$user = trim ( $tfc->getRequest ( 'user' , '' ) ) ;
$project = explode ( '.' , $tfc->getRequest ( 'project' , 'en.wikipedia' ) ) ;

print $tfc->getCommonHeader('Quick edit counter') ;

if ( $user == '' or count($project) != 2 ) {
	print "<div class='lead'>Use the same parameters as <a href='/supercount/index.php'>supercount</a>!</div>" ;
	print "<div><form method='get' class='form-inline'>" ;
	print "User <input name='user' type='text' value='" . htmlspecialchars($user, ENT_QUOTES, 'UTF-8') . "' placeholder='User name' /> on <input type='text' name='project' value='" . htmlspecialchars(implode('.',$project), ENT_QUOTES, 'UTF-8') . "' /> " ;
	print "<input type='submit' value='Show edit counts' class='btn btn-primary' />" ;
	print "</form></div>" ;
} else {
	$db = $tfc->openDB ( $project[0] , $project[1] ) ;
	$uid = -1 ;
	$sql = "select * from user where user_name='" . $db->real_escape_string($user) . "'" ;
	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']'."\n$sql\n");
	while($o = $result->fetch_object()) $uid = $o->user_id ;
	if ( $uid == -1 ) {
		print "No such user \"" . htmlspecialchars($user, ENT_QUOTES, 'UTF-8') . "\"!" ;
		exit ( 0 ) ;
	}

	$data = array() ;
	$sql = "select page_namespace,count(*) AS cnt from revision_userindex,page,actor WHERE page_id=rev_page and rev_actor=actor_id and actor_user=$uid group by page_namespace order by cnt desc" ;
	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']'."\n$sql\n");
	while($o = $result->fetch_object()) {
		$data[$o->page_namespace]['rev'] = $o->cnt ;
		$data[$o->page_namespace]['del'] = 0 ;
	}

	$sql = "select ar_namespace,count(*) as cnt from archive_userindex,actor where ar_actor=actor_id and actor_user=$uid group by ar_namespace order by cnt desc" ;
	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']'."\n$sql\n");
	while($o = $result->fetch_object()) {
		$data[$o->ar_namespace]['del'] = $o->cnt ;
		if ( !isset($data[$o->ar_namespace]['rev']) ) $data[$o->ar_namespace]['rev'] = 0 ;
	}


	$total = 0 ;
	$t1 = 0 ;
	$t2 = 0 ;
	print "<div class='lead'>Edits by " . htmlspecialchars($user, ENT_QUOTES, 'UTF-8') . " on " . htmlspecialchars(implode('.',$project), ENT_QUOTES, 'UTF-8') . "</div>" ;
	print "<table class='table table-condensed table-striped' style='width:50%'>" ;
	print "<thead><tr><th>Namespace</th><th>Live</th><th>Deleted</th><th>Total</th></tr></thead><tbody>" ;
	foreach ( $data AS $ns => $o ) {
		$t = $o['rev'] + $o['del'] ;
		print "<tr>" ;
		print "<td>" . htmlspecialchars($ns, ENT_QUOTES, 'UTF-8') . "</td>" ;
		print "<td style='text-align:right;font-family:Courier'>" . number_format($o['rev']) . "</td>" ;
		print "<td style='text-align:right;font-family:Courier'>" . number_format($o['del']) . "</td>" ;
		print "<td style='text-align:right;font-family:Courier'>" . number_format($t) . "</td>" ;
		print "</tr>" ;
		$total += $t ;
		$t1 += $o['rev'] ;
		$t2 += $o['del'] ;
	}
	print "</tbody>" ;
	print "<tfoot><tr><th>Total</th>" ;
	print "<td style='text-align:right;font-family:Courier'>" . number_format($t1) . "</td>" ;
	print "<td style='text-align:right;font-family:Courier'>" . number_format($t2) . "</td>" ;
	print "<td style='text-align:right;font-family:Courier'>" . number_format($total) . "</td>" ;
	print "</tr></tfoot>" ;
	print "</table>" ;
}

print $tfc->getCommonFooter() ;

?>