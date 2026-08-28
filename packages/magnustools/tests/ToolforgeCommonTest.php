<?PHP

# Requires PHP7
# Run with ./vendor/bin/phpunit --bootstrap vendor/autoload.php ToolforgeCommonTest.php

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';
use PHPUnit\Framework\TestCase;

require_once ( __DIR__ . '/../public_html/php/ToolforgeCommon.php' ) ;

/**
 * @covers ToolforgeCommon
 */
final class ToolforgeCommonTest extends TestCase {

	private $test_url = 'https://tools.wmflabs.org/magnustools/test.file' ;

	public function testCanConnectToLanguageProject() :void {
		$tfc = new ToolforgeCommon() ;
		$db = $tfc->openDB ( 'en' , 'wikipedia' ) ;
		$this->assertEquals ( $db->ping() , true ) ;
		$sql = "SELECT * FROM page WHERE page_namespace=0 AND page_title='Main_Page'" ;
		$result = $tfc->getSQL ( $db , $sql ) ;
		$o = $result->fetch_object() ;
		$this->assertEquals ( $o->page_id , 15580374 ) ;
	}

	public function testCanConnectToWiki() :void {
		$tfc = new ToolforgeCommon() ;
		$db = $tfc->openDBwiki ( 'enwiki' ) ;
		$this->assertEquals ( $db->ping() , true ) ;
		$sql = "SELECT * FROM page WHERE page_namespace=0 AND page_title='Main_Page'" ;
		$result = $tfc->getSQL ( $db , $sql ) ;
		$o = $result->fetch_object() ;
		$this->assertEquals ( $o->page_id , 15580374 ) ;
	}

	public function testCanConnectToTool() :void {
		$tfc = new ToolforgeCommon() ;
		$db = $tfc->openDBtool ( 'mixnmatch_p' , '' , 's51434' ) ;
		$this->assertEquals ( $db->ping() , true ) ;
		$sql = "SELECT * FROM catalog WHERE id=1" ;
		$result = $tfc->getSQL ( $db , $sql ) ;
		$o = $result->fetch_object() ;
		$this->assertEquals ( $o->name , 'ODNB' ) ;
	}
	
	public function testCanDoPostRequest() :void {
		$tfc = new ToolforgeCommon() ;
		$s = $tfc->doPostRequest ( $this->test_url , [] ) ;
		$s = trim ( $s ) ;
		$this->assertEquals ( $s , 'THIS IS A TEST!' ) ;
	}
	
	public function testCanDoParallelRequests() :void {
		$tfc = new ToolforgeCommon() ;
		$urls = [ 'testing' => $this->test_url ] ;
		$result = $tfc->getMultipleURLsInParallel ( $urls ) ;
		$s = trim ( $result['testing'] ) ;
		$this->assertEquals ( $s , 'THIS IS A TEST!' ) ;
	}
	
	public function testCanDoSPARQL() :void {
		$tfc = new ToolforgeCommon() ;
		$sparql = 'SELECT ?q { ?q wdt:P214 "113230702" }' ;
		$items = $tfc->getSPARQLitems ( $sparql ) ;
		$this->assertEquals ( count($items) , 1 ) ;
		$this->assertEquals ( $items[0] , 'Q42' ) ;
	}

	public function testCanGetRequest() :void {
		$_REQUEST['test_defined'] = 'abc' ;
		$tfc = new ToolforgeCommon() ;
		$result_with_default = $tfc->getRequest ( 'test_undefined' , 'default' ) ;
		$this->assertEquals ( $result_with_default , 'default' ) ;
		$result_no_default = $tfc->getRequest ( 'test_defined' , 'default' ) ;
		$this->assertEquals ( $result_no_default , 'abc' ) ;
	}
	
	public function testCanGetPagesInCategoryTree() :void {
		$tfc = new ToolforgeCommon() ;
		$db = $tfc->openDBwiki ( 'enwiki' ) ;
		$pages = $tfc->getPagesInCategory ( $db , 'Secularism in the United Kingdom' , 2 , 0 , true ) ;
		$this->assertArrayHasKey ( 'Richard_Dawkins' , $pages ) ;
	}

	public function testHasWikidataItemEverBeenEditedWithString() :void {
		$tfc = new ToolforgeCommon() ;
		$x = $tfc->hasWikidataItemEverBeenEditedWithString ( 'Q6431265' , 'mixnmatch:microsync for catalog 238' ) ;
		$this->assertEquals ( $x , true ) ;
		$x = $tfc->hasWikidataItemEverBeenEditedWithString ( 'Q6431265' , '79vsbvisvsvbhuseghkseghk7sgevbesesfksfsekfb' ) ; # Unlikely string
		$this->assertEquals ( $x , false ) ;
	}

	// ── getDBname() tests ──────────────────────────────────────────────

	public function testGetDBnameWikipedia() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'enwiki_p' , $tfc->getDBname('en', 'wikipedia') ) ;
		$this->assertEquals ( 'dewiki_p' , $tfc->getDBname('de', 'wikipedia') ) ;
	}

	public function testGetDBnameCommons() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'commonswiki_p' , $tfc->getDBname('commons', 'wikimedia') ) ;
	}

	public function testGetDBnameWikidata() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'wikidatawiki_p' , $tfc->getDBname('wikidata', 'wikidata') ) ;
		$this->assertEquals ( 'wikidatawiki_p' , $tfc->getDBname('www', 'wikidata') ) ;
	}

	public function testGetDBnameMeta() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'metawiki_p' , $tfc->getDBname('meta', 'wikimedia') ) ;
	}

	public function testGetDBnameSpecies() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'specieswiki_p' , $tfc->getDBname('species', 'wikispecies') ) ;
	}

	public function testGetDBnameMediawiki() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'mediawikiwiki_p' , $tfc->getDBname('mediawiki', 'mediawiki') ) ;
	}

	public function testGetDBnameSisterProjects() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'enwikisource_p' , $tfc->getDBname('en', 'wikisource') ) ;
		$this->assertEquals ( 'frwiktionary_p' , $tfc->getDBname('fr', 'wiktionary') ) ;
		$this->assertEquals ( 'dewikibooks_p' , $tfc->getDBname('de', 'wikibooks') ) ;
		$this->assertEquals ( 'eswikivoyage_p' , $tfc->getDBname('es', 'wikivoyage') ) ;
		$this->assertEquals ( 'enwikinews_p' , $tfc->getDBname('en', 'wikinews') ) ;
		$this->assertEquals ( 'enwikiversity_p' , $tfc->getDBname('en', 'wikiversity') ) ;
		$this->assertEquals ( 'enwikiquote_p' , $tfc->getDBname('en', 'wikiquote') ) ;
	}

	public function testGetDBnameInvalidThrows() :void {
		$tfc = new ToolforgeCommon() ;
		$this->expectException ( \Exception::class ) ;
		$tfc->getDBname('xx', 'nonexistent') ;
	}

	// ── escapeAttribute() tests ────────────────────────────────────────

	public function testEscapeAttributeQuotes() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertStringNotContainsString ( '"' , $tfc->escapeAttribute('he said "hello"') ) ;
		$this->assertStringNotContainsString ( "'" , $tfc->escapeAttribute("it's") ) ;
	}

	public function testEscapeAttributeAngleBrackets() :void {
		$tfc = new ToolforgeCommon() ;
		$result = $tfc->escapeAttribute('<script>alert(1)</script>') ;
		$this->assertStringNotContainsString ( '<' , $result ) ;
		$this->assertStringNotContainsString ( '>' , $result ) ;
	}

	public function testEscapeAttributeAmpersand() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( '&amp;' , $tfc->escapeAttribute('&') ) ;
	}

	public function testEscapeAttributeSafeString() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'hello world' , $tfc->escapeAttribute('hello world') ) ;
	}

	// ── getWebserverForWiki() tests ────────────────────────────────────

	public function testGetWebserverForWiki() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'en.wikipedia.org' , $tfc->getWebserverForWiki('enwiki') ) ;
		$this->assertEquals ( 'commons.wikimedia.org' , $tfc->getWebserverForWiki('commonswiki') ) ;
		$this->assertEquals ( 'www.wikidata.org' , $tfc->getWebserverForWiki('wikidatawiki') ) ;
		$this->assertEquals ( 'meta.wikimedia.org' , $tfc->getWebserverForWiki('metawiki') ) ;
		$this->assertEquals ( 'species.wikimedia.org' , $tfc->getWebserverForWiki('specieswiki') ) ;
	}

	// ── urlEncode() tests ──────────────────────────────────────────────

	public function testUrlEncode() :void {
		$tfc = new ToolforgeCommon() ;
		$this->assertEquals ( 'Main_Page' , $tfc->urlEncode('Main Page') ) ;
		$this->assertStringNotContainsString ( ' ' , $tfc->urlEncode('foo bar baz') ) ;
	}

}

?>