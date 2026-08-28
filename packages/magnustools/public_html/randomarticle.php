<?PHP

ini_set('memory_limit','500M');
//set_time_limit ( 60 * 10 ) ; // Seconds

require_once(__DIR__ . '/php/ToolforgeCommon.php');
$tfc = new ToolforgeCommon('randomarticle');

$lang = $tfc->getRequest ( 'lang' , 'en' ) ;
$project = $tfc->getRequest ( 'family' , 'wikipedia' ) ;
$categories = $tfc->getRequest ( 'categories' , '' ) ;
$depth = $tfc->getRequest ( 'd' , 3 ) ;

if ( $categories == '' ) {
	print $tfc->getCommonHeader ( 'Random article' ) ;
	print "<div class='lead'>Loads a random article from a category tree</div>" ;
	print "<form method='get' class='form-inline'><table class='table table-striped'><tbody>
	<tr><th>Site</th><td><input type='text' name='lang' value='".htmlspecialchars($lang, ENT_QUOTES, 'UTF-8')."' />.<input type='text' name='project' value='".htmlspecialchars($project, ENT_QUOTES, 'UTF-8')."' /></td></tr>
	<tr><th>Category</th><td><input type='text' name='categories' value='".htmlspecialchars($categories, ENT_QUOTES, 'UTF-8')."' />, depth <input type='number' name='d' value='".htmlspecialchars($depth, ENT_QUOTES, 'UTF-8')."' /></td></tr>
	</tbody><tfoot>
	<tr><td/><td><input class='btn btn-primary' type='submit' value='Do it!'> (will auto-forward to random article)</td></tr>
	</tfoot></table></form>" ;
	print $tfc->getCommonFooter() ;
	exit ( 0 ) ;
}

$db = $tfc->openDB ( $lang , $project ) ;
$pages = $tfc->getPagesInCategory ( $db , $categories , $depth , 0 , true ) ;
$k = array_rand ( $pages , 1 ) ;
$page = $pages[$k] ;


header('Content-type: text/html');
header("Cache-Control: no-cache, must-revalidate");

print "<html><head>" ;
print "<meta http-equiv='refresh' content='0;url=//$lang.$project.org/wiki/" . urlencode($page) . "'> " ;
print "</head></html>" ;

?>