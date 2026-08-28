<?PHP

ini_set('memory_limit','500M');
set_time_limit ( 60 * 10 ) ; // Seconds

require_once(__DIR__ . '/php/ToolforgeCommon.php');
$tfc = new ToolforgeCommon('uploader_distribution');

print $tfc->getCommonHeader ( 'Uploader distribution' ) ;

$cat1 = $tfc->getRequest ( 'cat1' , '' ) ;
$cat2 = $tfc->getRequest ( 'cat2' , '' ) ;
$lang = $tfc->getRequest ( 'lang' , 'commons' ) ;
$project = $tfc->getRequest ( 'project' , 'wikimedia' ) ;

print "<form method='get' class='form form-inline inline-form'>Project: " ;
print "<input name='lang' value='" . htmlspecialchars($lang, ENT_QUOTES, 'UTF-8') . "' type='text' />" ;
print "<input name='project' value='" . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . "' type='text' />" ;
print "<input type='submit' value='Do it!' name='doit' class='btn btn-primary' />" ;
print "<div><input name='cat1' value='" . htmlspecialchars($cat1, ENT_QUOTES, 'UTF-8') . "' type='text' placeholder='Primary category tree root' /></div>" ;
print "<div><textarea style='width:100%' rows='5' name='cat2' placeholder='Categories for intersection (one per row, no prefix)'>" . htmlspecialchars($cat2, ENT_QUOTES, 'UTF-8') . "</textarea></div>" ;
print "</form>" ;

if ( isset($_REQUEST['doit']) ) {
	$url = "http://tools.wmflabs.org/quick-intersection/index.php?lang=$lang&project=$project&cats=" . urlencode($cat1."\n".$cat2) . "&ns=6&depth=12&max=30000&start=0&format=html&redirects=none&format=json&sparse=1" ;
	$j = json_decode ( file_get_contents ( $url ) ) ;

	$db = $tfc->openDB ( 'commons' , 'wikimedia' ) ;
	$treecats = $tfc->getPagesInCategory ( $db , str_replace(' ','_',$cat1) , 20 , 14 , true ) ;

	$files = array() ;
	foreach ( $j->pages AS $p ) {
		$p = preg_replace ( '/^.+?:/' , '' , $p ) ;
		$files[] = $db->real_escape_string ( $p ) ;
	}

	$users = array() ;
	$sql = "SELECT img_user_text,(SELECT cl_to FROM page,categorylinks WHERE page_namespace=6 and page_title=img_name AND cl_to IN ('" . implode ( "','" , $treecats ) . "')  AND cl_from=page_id LIMIT 1) AS cat FROM image WHERE img_name IN ('" . implode ( "','" , $files ) . "')" ;
	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']');
	while($o = $result->fetch_object()){
		$users[$o->img_user_text][$o->cat]++ ;
	}
	$users_sum = array() ;
	foreach ( $users AS $k => $v ) $users_sum[$k] = count($v) ;
	arsort ( $users_sum ) ;

	print "<style>span.third { display:none;font-size:8pt; }</style>" ;
	print "<div>" ;
	print "<table class='table table-striped'>" ;
	print "<thead><tr><th>User</th><th># distinct (sub)categories</th><th>Categories (<a href='#' onclick='$(\"span.third\").toggle();return false'>toggle</a>)</th></tr></thead>" ;
	print "<tbody>\n" ;
	foreach ( $users_sum AS $u => $cnt ) {
		print "<tr>" ;
		print "<td><a href='//" . htmlspecialchars($lang, ENT_QUOTES, 'UTF-8') . "." . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . ".org/wiki/User:" . $tfc->urlEncode($u) . "'>" . htmlspecialchars($u, ENT_QUOTES, 'UTF-8') . "</a></td>" ;
		print "<td style='font-family:courier;text-align:right;'>" . $cnt . "</td>" ;
		print "<td><span class='third'>" . htmlspecialchars(implode(", ",array_keys($users[$u])), ENT_QUOTES, 'UTF-8') . "</span></td>" ;
		print "</tr>\n" ;
	}
	print "</tbody></table>" ;
	print "</div>" ;

}


print $tfc->getCommonFooter() ;

?>