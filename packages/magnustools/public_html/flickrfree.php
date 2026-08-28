<?PHP

require_once ( __DIR__ . '/php/ToolforgeCommon.php' ) ;
$tfc = new ToolforgeCommon('flickrfree') ;

$fk = trim ( file_get_contents ( "../flickr_key.txt" ) ) ;

$licenses = array () ;
$licenses[4] = 'CC-BY 2.0' ;
$licenses[5] = 'CC-BY-SA 2.0' ;
$licenses[7] = 'Public domain' ;
$licenses[8] = 'U.S. Government' ;
$licenses[9] = 'CC-0' ;
$licenses[10] = 'Public Domain Mark' ;
$ls = implode ( ',' , array_keys($licenses) ) ;

$tdtop = "style='border-top:2px solid black'" ;
$top = '' ;
$page = 1 ;
$id_cache = array() ;

print $tfc->getCommonHeader ( 'FlickrFree' ) ;
print "<p>Recent free images uploaded on flickr</p>" ;
print "<table class='table table-condensed table-striped'>" ;

while ( 1 ) {
	$url = "https://api.flickr.com/services/rest/?method=flickr.photos.search&api_key=$fk&license=$ls&per_page=500&sort=date-posted-desc&extras=license,date_upload,owner_name,url_t,geo,tags&format=json&nojsoncallback=1" ;
	$j = json_decode ( file_get_contents ( $url ) ) ;

	foreach ( $j->photos->photo AS $f ) {
		$license = $f->license ;
		if ( !isset($licenses[$license]) ) continue ;
		if ( isset ( $id_cache[$f->id] ) ) continue ;
		$id_cache[$f->id] = 1 ;
		$display_title = htmlspecialchars ( $f->title , ENT_QUOTES , 'UTF-8' ) ;
		if ( $f->title == '' ) $display_title = 'Untitled image #' . htmlspecialchars ( $f->id , ENT_QUOTES , 'UTF-8' ) ;

		$flickr_owner_url = "https://flickr.com/photos/" . urlencode ( $f->owner ) ;
		$flickr_url = "$flickr_owner_url/" . urlencode ( $f->id ) ;
		$url_t = htmlspecialchars ( $f->url_t , ENT_QUOTES , 'UTF-8' ) ;
		$ownername = htmlspecialchars ( $f->ownername , ENT_QUOTES , 'UTF-8' ) ;
		$tags = htmlspecialchars ( $f->tags , ENT_QUOTES , 'UTF-8' ) ;
		$f_id = htmlspecialchars ( $f->id , ENT_QUOTES , 'UTF-8' ) ;

		print "<tr>" ;
		print "<td $top nowrap><a href='$flickr_url' target='_blank'><img loading='lazy' style='min-width:100px;' border='0' src='$url_t' /></a></td>" ;
		print "<td $top>" ;
		print "<b>$display_title</b><br/>" ;
		print "By user <i><a target='_blank' href='$flickr_owner_url'>$ownername</a></i> on " . date ( 'r' , $f->dateupload ) . "<br/>" ;
		print "Tags : <i>$tags</i><br/>" ;
		print "License : <i>" . htmlspecialchars ( $licenses[$license] , ENT_QUOTES , 'UTF-8' ) . "</i>" ;
		print "</td><td $top><a target='_blank' href='//tools.wmflabs.org/flickr2commons/?photoid=$f_id'>Upload to Commons</a>" ;
		print "</td>" ;
		print "</tr>" ;

		$top = $tdtop ;
	}
break;
	$page++ ;
	if ( $page > 2 ) break ; // Max 2 pages available
}

print "</table>" ;
print $tfc->getCommonFooter() ;
$tfc->flush() ;

?>
