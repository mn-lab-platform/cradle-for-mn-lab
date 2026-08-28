# Cradle for Mare Nostrum LAB Thesaurus - Mare Nostrum LAB Wikibase Instance

This is a fork of [Cradle](https://github.com/magnusmanske/cradle) modified for deployment on the Mare Nostrum Lab Wikibase instance.

Cradle is a tool to help create Wikibase (e.g. Wikidata) items that are based on a specific pattern (e.g. "Pottery"). These patterns can be defined on-wiki as wikitext or ShEx. The user is then presented with a form that allows a hard-limited, soft-limited, or free addition of statements.

> [!IMPORTANT]
> **This fork adds the following to the original Cradle project:**
> * Runs against a configurable definied Wikibase instance instead of Wikidata and Toolforge, with Docker (PHP 8.2 + Apache) and a local copy of `magnustools`.
> * Form improvements: SPARQL-backed hierarchical `hardselect`, inverse claims on the parent after creating an item, `novalue` statements, rejection of duplicate label, and multilingual labels (en, pl, de, el, fr).

## Configuration

Upstream Cradle is configured with `public_html/config.js` (copied from `config.js.template`) and an `oauth.ini` in the repository root. This fork still uses those files. Wiki, API, OAuth, SPARQL, and tool URLs are derived from a single `wikibase_base` variable.

**Variables to set in `public_html/config.js` and `public_html/config.php`:**

* `wikibase_base` — your Wikibase url, e.g. `https://thesaurus.mn.cenagis.edu.pl`
* `source_page` — wiki page with form definitions, e.g. `project:Cradle`
* `langs` / `fulllangs` — UI and label languages (`en`, `pl`, `de`, `el`, `fr`)

**`oauth.ini` — MediaWiki OAuth consumer:**

```ini
[settings]
agent = cradle
consumerKey = YOUR_CONSUMER_KEY
consumerSecret = YOUR_CONSUMER_SECRET
```

## Run with Docker

`docker-compose.yml` starts **only** the Cradle service and attaches it to the existing external network `thesaurus-mn_default`. The Wikibase stack must already be running.

```bash
docker compose up --build -d
```

The app is served at `/tools/cradle` on the Wikibase host. However, it has to register the Cradle consumer in the OAuth settings of the Wikibase instance and set the callback URL to `https://thesaurus.mn.cenagis.edu.pl/tools/cradle`.
