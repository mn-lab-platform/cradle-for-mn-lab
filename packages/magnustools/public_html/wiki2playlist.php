<?PHP

require_once ( __DIR__ . '/php/ToolforgeCommon.php' ) ;
$tfc = new ToolforgeCommon('wiki2playlist') ;

$language = $tfc->getRequest ( 'language' , 'commons' ) ;
$project = $tfc->getRequest ( 'project' , 'wikimedia' ) ;
if ( $language == 'commons' ) $project = 'wikimedia' ;
$page = $tfc->getRequest ( 'page' , '' ) ;
$category = $tfc->getRequest ( 'category' , '' ) ;
$depth = $tfc->getRequest ( 'depth' , '0' ) ;
$format = $tfc->getRequest ( 'format' , 'm3u' ) ;

if ( isset ( $_REQUEST['doit'] ) ) {
	$project2 = $project ;
	if ( $language == 'commons' ) $project2 = 'wikipedia' ;

	$lines = array () ;
	$playlist = "playlist" ;
	if ( $category != '' ) {
		// NOTE: db_get_images_in_category() is undefined/broken; this category code path does not work.
		$fs = db_get_images_in_category ( $language , $category , $depth , $project ) ;
		foreach ( $fs AS $f ) {
			if ( strtolower ( substr ( $f , - 4 , 4 ) ) != '.ogg' ) continue ;
			$lines[] = "*$f" ;
		}
		$playlist = str_replace ( ' ' , '_' , $category ) ;
		asort ( $lines ) ;
	} else {
		$wiki = $tfc->getWikiForLanguageProject ( $language , $project ) ;
		$server = $tfc->getWebserverForWiki ( $wiki ) ;
		$page_url = "https://{$server}/w/index.php?title=" . urlencode(str_replace(' ', '_', $page)) . "&action=raw" ;
		$text = file_get_contents ( $page_url ) ;
		$lines = explode ( "\n" , $text ) ;
	}
	$playlist = "$language.$project-$playlist" ;

	$files = array () ;
	foreach ( $lines AS $l ) {
		if ( substr ( $l , 0 , 1 ) != '*' ) continue ;
		while ( substr ( $l , 0 , 1 ) == '*' ) $l = substr ( $l , 1 ) ;
		$l = trim ( $l ) ;
		$f = new stdClass() ;
		$f->filename = $l ;
		$f->title = ucfirst ( trim ( str_replace ( '_' , ' ' , str_ireplace ( '.ogg' , '' , $f->filename ) ) ) ) ;
		$f->language = $language ;
		$f->project = $project ;
		$f->upload_project = $project2 ;
		$wiki_for_file = $tfc->getWikiForLanguageProject ( $f->language , $f->upload_project ) ;
		$f->url = "//" . $tfc->getWebserverForWiki ( $wiki_for_file ) . "/wiki/Special:Redirect/file/" . rawurlencode(str_replace(' ', '_', $f->filename)) ;

		$data_url = "https://{$f->language}.{$f->project}.org/w/api.php?action=query&titles=File:" . urlencode($f->filename) . "&prop=imageinfo&iiprop=metadata&format=json" ;
		$data = json_decode ( file_get_contents ( $data_url ) , true ) ;

		if ( isset ( $data['query']['pages'] ) ) {
			$data = array_shift ( $data['query']['pages'] ) ;
			if ( isset ( $data['imageinfo'][0]['metadata'] ) ) {
				$data = $data['imageinfo'][0]['metadata'] ;
				foreach ( $data AS $d ) {
					if ( $d['name'] == 'length' ) {
						$f->length = round ( $d['value'] ) ;
					}
				}
			}
		}

		$files[] = $f ;
	}

	if ( $format == 'm3u' ) {
		header("Content-Type: audio/mpegurl");
		header("Content-Disposition: filename=$playlist.m3u");
		print "#EXTM3U\n" ;
		foreach ( $files AS $f ) {
			print "#EXTINF:" ;
			if ( isset ( $f->length ) ) print $f->length ;
			else print "-1" ;
			print "," . $f->title . "\n" ;
			print $f->url . "\n" ;
		}
	}

} else {
	$m3u_checked = $format == 'm3u' ? 'checked' : '' ;
	print $tfc->getCommonHeader ( "Wiki2playlist" ) ;

	print "<div>Generates a .M3U playlist for audio/video files hosted on Commons, from a Wiki list or category.</div>
	<form method='get' action='./wiki2playlist.php' class='form-inline'><table class='table table-condensed'>
	<tr><th>Project</th><td>
	<input type='text' name='language' value='".htmlspecialchars($language, ENT_QUOTES, 'UTF-8')."' /> .
	<input type='text' name='project' value='".htmlspecialchars($project, ENT_QUOTES, 'UTF-8')."' />
	</td></tr>
	<tr><th>Page with playlist</th><td><input type='text' name='page' value='".htmlspecialchars($page, ENT_QUOTES, 'UTF-8')."' />, <i>or</i></td></tr>
	<tr><th>Category</th><td><input type='text' name='category' value='".htmlspecialchars($category, ENT_QUOTES, 'UTF-8')."' /></td></tr>
	<tr><th>Category depth</th><td><input type='text' name='depth' value='".htmlspecialchars($depth, ENT_QUOTES, 'UTF-8')."' /></td></tr>
	<tr><th>Format</th><td>
	<label><input type='radio' name='format' value='m3u' id='m3u' $m3u_checked /> Extended M3U</label>
	</td></tr>
	<tr><td><a href='https://commons.wikimedia.org/wiki/User:Magnus_Manske/playlist'>Example playlist</a></td><td><input type='submit' name='doit' value='Do it' class='btn btn-primary' /></td></tr>
	</table></form>" ;

	print $tfc->getCommonFooter() ;
}
