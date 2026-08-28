<?PHP

set_time_limit ( 60 * 10 ) ; // Seconds

require_once(__DIR__ . '/php/ToolforgeCommon.php');
$tfc = new ToolforgeCommon('metronom');

$blocksize = 50 ;

$language = $tfc->getRequest ( 'language' , 'en' ) ;
$project = $tfc->getRequest ( 'project' , 'wikipedia' ) ;
$month = $tfc->getRequest ( 'month' , date('Ym',strtotime("first day of previous month")) ) ;
$user = str_replace ( '_' , ' ' , $tfc->getRequest ( 'user' , '' ) ) ;

print $tfc->getCommonHeader ( 'Metronom' ) ;

print "<div>
Pageviews for articles <b>you</b> created!
</div>
<form class='inline-form'>
<table class='table table-condensed'>
<tr><th>Wiki</th><td><input type='text' name='language' value='" . htmlspecialchars($language, ENT_QUOTES, 'UTF-8') . "' />.wikipedia</td></tr>
<tr><th>Month</th><td><input type='text' name='month' value='" . htmlspecialchars($month, ENT_QUOTES, 'UTF-8') . "' /> (YYYYMM; not before 201508)</td></tr>
<tr><th>User</th><td><input name='user' type='text' value='" . htmlspecialchars($user, ENT_QUOTES, 'UTF-8') . "' /> <input type='submit' class='btn btn-primary' name='doit' value='Do it!' /></td></tr>
</table>
</form>" ;

$tfc->flush();

if ( $user != '' && isset ( $_REQUEST['doit'] ) ) {
	$db = $tfc->openDB ( $language , $project ) ;
	$sql = "select page_title,rev_timestamp FROM page,revision_userindex,actor where rev_actor=actor_id AND page_id=rev_page and page_is_redirect=0 and page_namespace=0 and actor_name='" . $db->real_escape_string($user) . "' and rev_parent_id=0" ;
	if(!$result = $db->query($sql)) die('There was an error running the query [' . $db->error . ']');
	$pages = array() ;
	$creation_date = array() ;
	while($o = $result->fetch_object()){
		$pages[] = $o->page_title ;
		$creation_date[$o->page_title] = substr ( $o->rev_timestamp , 0 , 4 ) . '-' . substr ( $o->rev_timestamp , 4 , 2 ) . '-' . substr ( $o->rev_timestamp , 6 , 2 ) ;
	}
	print "<p>User \"" . htmlspecialchars($user, ENT_QUOTES, 'UTF-8') . "\" has started " . count ( $pages ) . " articles on " . htmlspecialchars($language, ENT_QUOTES, 'UTF-8') . "." . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . ".</p>" ;
	print "<p>Checking view stats for " . htmlspecialchars($month, ENT_QUOTES, 'UTF-8') . ". This may take a lot of time. Reload will not save you.</p>" ;
	$tfc->flush() ;

	$year = substr ( $month , 0 , 4 ) ;
	$month = substr ( $month , 4 , 2 ) ;
	$a_date = "$year-$month-01";
	$ldom = date("t", strtotime($a_date));
	$first = "$year$month"."01" ;
	$last = "$year$month$ldom" ;

	$views = array() ;
	foreach ( $pages AS $k => $page ) {
		if ( $project == 'wikipedia' ) $wiki = $language ;
		else $wiki = $language.$project ; // Not supported

		$url = "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/$language.$project/all-access/user/".urlencode($page)."/daily/$first/$last" ;
		$j = json_decode ( file_get_contents ( $url ) ) ;
		if ( $j === null ) {
			print "<div>Problem accessing view data for <a href='" . htmlspecialchars($url, ENT_QUOTES, 'UTF-8') . "'>" . htmlspecialchars($page, ENT_QUOTES, 'UTF-8') . "</a>, views will not be counted." ;
			continue ;
		}


		$views[$page] = 0 ;

		foreach ( $j->items AS $i ) {
			$views[$page] += $i->views ;
		}

	}

	arsort ( $views , SORT_NUMERIC ) ;

	$total = 0 ;
	print "<table class='table-condensed table-striped'><thead><tr><th>Page</th><th>Created on</th><th>Views in $year-$month</th></tr></thead><tbody>" ;
	foreach ( $views AS $page => $cnt ) {
		print "<tr>" ;
		print "<td><a target='_blank' href='//" . htmlspecialchars($language, ENT_QUOTES, 'UTF-8') . "." . htmlspecialchars($project, ENT_QUOTES, 'UTF-8') . ".org/wiki/" . urlencode($page) . "'>" . htmlspecialchars(str_replace ( '_' , ' ' , $page ), ENT_QUOTES, 'UTF-8') . "</a></td>" ;
		print "<td style='font-family:Courier;font-size:9pt'>" . htmlspecialchars($creation_date[$page], ENT_QUOTES, 'UTF-8') . "</td>" ;
		print "<td style='text-align:right;font-family:Courier;font-size:9pt'>" . htmlspecialchars($cnt, ENT_QUOTES, 'UTF-8') . "</td>" ;
		print "</tr>" ;
		$total += 1*$cnt ;
	}
	print "</tbody><tfoot><tr><th colspan=2>Total views</th><th style='text-align:right;font-family:Courier;font-size:9pt'>$total</th></tr></tfoot></table>" ;

}


print $tfc->getCommonFooter() ;
