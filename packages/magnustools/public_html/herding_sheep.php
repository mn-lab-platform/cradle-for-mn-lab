<?PHP

ini_set('memory_limit','1500M');

require_once(__DIR__ . '/php/ToolforgeCommon.php');
$tfc = new ToolforgeCommon('herding_sheep');

function format_ts ( $ts ) {
	while ( strlen ( $ts ) < 14 ) $ts .= '0' ;
	return substr($ts,0,4).'-'.substr($ts,4,2).'-'.substr($ts,6,2).' '.substr($ts,8,2).':'.substr($ts,10,2).':'.substr($ts,12,2) ;
}

$language = $tfc->getRequest ( 'language' , 'en' ) ;
$project = $tfc->getRequest ( 'project' , 'wikipedia' ) ;
$category = $tfc->getRequest ( 'category' , '' ) ;
$manual_users = $tfc->getRequest ( 'users' , '' ) ;
$timestamp = $tfc->getRequest ( 'timestamp' , '' ) ;
$timestamp_stop = $tfc->getRequest ( 'timestamp_stop' , '' ) ;
$limit = $tfc->getRequest ( 'limit' , 500 ) ;

print $tfc->getCommonHeader ( 'Herding Sheep' ) ;

print "<div>Common edits from a user group defined by a category</div>
<div>
<form method='get' class='form-inline'>
<table class='table'><tbody>
<tr><th>Project</th><td><input type='text' name='language' value='".htmlspecialchars($language, ENT_QUOTES, 'UTF-8')."'/>.<input type='text' name='project' value='".htmlspecialchars($project, ENT_QUOTES, 'UTF-8')."'/></td></tr>
<tr><th>Category</th><td><input type='text' name='category' value='".htmlspecialchars($category, ENT_QUOTES, 'UTF-8')."'/>, <i>or</i></td></tr>
<tr><th>User list</th><td><textarea name='users'>" . htmlspecialchars ( $manual_users, ENT_QUOTES, 'UTF-8' ) . "</textarea></td></tr>
<tr><th>Time range</th><td>
<input type='text' name='timestamp' value='".htmlspecialchars($timestamp, ENT_QUOTES, 'UTF-8')."'/>
&mdash;
<input type='text' name='timestamp_stop' value='".htmlspecialchars($timestamp_stop, ENT_QUOTES, 'UTF-8')."'/>
(<span style='font-family:Courier'>YYYYMMDDHHMMSS</span>, shorter allowed)</td></tr>
<tr><th>Limit</th><td><input type='number' name='limit' value='".htmlspecialchars($limit, ENT_QUOTES, 'UTF-8')."'/></td></tr>
<tr><td/><td><input type='submit' name='doit' value='Do it' class='btn btn-primary' /></td></tr>
</tbody></table>
</form>
</div>" ;


if ( isset ( $_REQUEST['doit'] ) ) {
	$db = $tfc->openDB ( $language , $project ) ;

	$u2 = array() ;
	if ( $manual_users != '' and $category == '' ) {
		$users = explode ( "\n" , $manual_users ) ;

	} else {
		$users = $tfc->getPagesInCategory ( $db , $category , 9 , 2 ) ;
	}
	foreach ( $users AS $u ) {
		$u2[] = str_replace ( '_' , ' ' , $db->real_escape_string ( trim ( $u ) ) ) ;
	}

	$sql = "SELECT actor_name,page_title,page_namespace,rev_timestamp FROM revision_userindex,page,actor WHERE actor_id=rev_actor AND page_namespace=0 AND rev_page=page_id AND actor_name IN ('" . implode ( "','" , $u2 ) . "')" ;
	if ( $timestamp != '' ) $sql .= " AND rev_timestamp>='" . $db->real_escape_string ( $timestamp ) . "'" ;
	if ( $timestamp_stop != '' ) $sql .= " AND rev_timestamp<='" . $db->real_escape_string ( $timestamp_stop ) . "'" ;
	$sql .= " ORDER BY rev_timestamp DESC LIMIT " . $db->real_escape_string($limit) ;

	print "<div>" . count ( $u2 ) . " users" ;
	if ( $category != '' ) print " in category <a target='_blank' href='//" . htmlspecialchars($language, ENT_QUOTES, 'UTF-8') . "." . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . ".org/wiki/Category:" . urlencode($category) . "'>" . htmlspecialchars($category, ENT_QUOTES, 'UTF-8') . "</a>" ;
	else print " in list" ;
	print ". " ;
	if ( $timestamp == '' ) print "Last " . htmlspecialchars($limit, ENT_QUOTES, 'UTF-8') . " edits" ;
	else print htmlspecialchars($limit, ENT_QUOTES, 'UTF-8') . " edits since " . format_ts ( $timestamp ) ;
	if ( $timestamp_stop != '' ) print " until " . format_ts ( $timestamp_stop ) ;
	print ":</div>" ;

	print "<div style='max-height: 500px; overflow: auto;'><table class='table table-condensed table-striped'>" ;
	print "<thead><tr><th>Page</th><th>User</th><th>Timestamp</th></thead>" ;
	print "<tbody>" ;
	$cnt = 0 ;
	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']');
	$actor_count = [];
	while($o = $result->fetch_object()){
		$page = $o->page_title ;
		$ut = str_replace ( '_' , ' ' , $o->actor_name ) ;
		if ( !isset($actor_count[$ut]) ) $actor_count[$ut] = 1;
		else $actor_count[$ut] += 1;
		print "<tr><td><a target='_blank' href='//" . htmlspecialchars($language, ENT_QUOTES, 'UTF-8') . "." . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . ".org/wiki/" . urlencode ( $page ) . "'>" . htmlspecialchars(str_replace ( '_' , ' ' , $page ), ENT_QUOTES, 'UTF-8') . "</a></td>" ;
		print "<td><a target='_blank' href='//" . htmlspecialchars($language, ENT_QUOTES, 'UTF-8') . "." . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . ".org/wiki/User:" . urlencode ( str_replace ( ' ' , '_' , $o->actor_name ) ) . "'>" . htmlspecialchars($ut, ENT_QUOTES, 'UTF-8') . "</a></td>" ;
		print "<td>" . format_ts ( $o->rev_timestamp ) . "</td></tr>" ;
		$last_ts = $o->rev_timestamp ;
		$cnt++ ;
	}
	print "</tbody></table></div>" ;

	print "<div><h2>Edits per user</h2><table class='table table-condensed table-striped'>" ;
	print "<thead><tr><th>User</th><th>Edits</th></thead>" ;
	print "<tbody>" ;
	foreach ( $actor_count AS $user => $count ) {
		print "<tr>";
		print "<td><a target='_blank' href='//" . htmlspecialchars($language, ENT_QUOTES, 'UTF-8') . "." . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . ".org/wiki/User:" . urlencode ( str_replace ( ' ' , '_' , $user ) ) . "'>" . htmlspecialchars($user, ENT_QUOTES, 'UTF-8') . "</a></td>" ;
		print "<td>{$count}</td>";
		print "</tr>";
	}
	print "</tbody></table></div>" ;

	if ( $cnt == $limit ) {
		$last_ts-- ;
		print "<div><a href='?doit=1&timestamp=" . htmlspecialchars($last_ts, ENT_QUOTES, 'UTF-8') . "&language=" . htmlspecialchars($language, ENT_QUOTES, 'UTF-8') . "&project=" . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . "&limit=" . htmlspecialchars($limit, ENT_QUOTES, 'UTF-8') . "&category=" . urlencode($category) . "'>Next " . htmlspecialchars($limit, ENT_QUOTES, 'UTF-8') . "</a></div>" ;
	}
}

print $tfc->getCommonFooter() ;
