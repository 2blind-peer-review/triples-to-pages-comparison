# MELODY — build notes

Local-only notes for building MELODY against our test graph(s). This
folder and anything generated inside it are excluded from git and never
published by GitHub Pages.

Repo: https://github.com/polifonia-project/dashboard — `main`, commit
`b1cbcb5` (2026-02-05). No Docker used, per instructions: runs directly
with Python (no Node install was actually needed — see below).

## What was simple

- **Install**: `python3 -m venv venv && pip install -r requirements.txt`
  worked on the first try, no native build failures.
- **Run**: `FLASK_APP=app flask run` starts immediately, serving on
  `http://127.0.0.1:5000/`, exactly as the README's Quickstart describes.
- **No GitHub OAuth needed to test**: `conf.py` ships with every
  credential field blank. Visiting `/melody/setup` while logged out
  auto-assigns an anonymous session (`user_type: 'random'`), which is
  enough to create, edit and preview a full data story — no app
  registration, no secrets to obtain.
- **No write access to the triplestore**: confirmed by reading the
  code — MELODY only ever issues `SELECT`/`ASK`-style read queries
  against the configured `sparql_endpoint`; nothing in `data_methods.py`
  or the query templates performs a SPARQL `INSERT`/`UPDATE`.
- **Does it actually query live data?** Yes — confirmed end to end on
  both graphs: a "counter" block with `SELECT (COUNT(*) AS ?count)
  WHERE { ?s ?p ?o }` rendered **58115** against CHAD-KG and **767412**
  against the OpenCitations subset, both matching the documented triple
  counts exactly (see "Persistent demo stories" below).
- **"Node" turned out not to be needed.** No `package.json` anywhere in
  the repo; the only "npm" strings in the codebase are `cdn.jsdelivr.net/npm/...`
  URLs for Bootstrap, loaded client-side. Python alone is enough.

## What was complex (two real bugs found and worked around)

1. **Session cookie scope mismatch.** The Flask session cookie is set
   with `Path=/melody` (`app.config["APPLICATION_ROOT"] = "/melody"`),
   but half the routes — including `/setup`, used in the README's own
   Quickstart and reachable at the bare `http://127.0.0.1:5000/` — are
   *also* registered without that prefix. A browser that follows the
   bare paths never sends the cookie back, so the "anonymous session"
   silently resets on every request.
   **Workaround**: always use the `/melody/...`-prefixed paths
   (`/melody/setup`, not `/setup`).
2. **Missing `static/temp/` directory.** Not shipped in the repo (no
   `.gitkeep`) and never created by the app itself, even though
   `data_methods.py` writes every anonymous story's temp config/HTML
   there. Submitting the setup form on a fresh clone fails with
   `[Errno 2] No such file or directory: 'static/temp/config_*.json'`.
   **Workaround**: `mkdir -p static/temp` once, before first use.
3. Combined effect of both: because of bug 1, a logic error surfaces —
   `setup()`'s POST handler has an `else` clause that is (by
   indentation) attached to the inner `try/except` rather than to the
   outer `if session.get('name')...` check, so when the session check
   fails there is *no* matching branch and the view implicitly returns
   `None`, which Flask turns into an unhandled 500 ("did not return a
   valid response") instead of a graceful error message. Only
   reachable via bug 1, but a genuine bug in its own right.
4. **A fresh/cookie-less request to an existing story's `/melody/modify/<ts>/<slug>`
   URL hangs indefinitely** (confirmed with `curl --max-time 8`: no
   response, exit code 28) rather than erroring or redirecting to login.
   The server keeps serving other requests fine in the meantime (not a
   full server lock-up, just that one request). Practical implication:
   a modify/story URL can't be safely deep-linked or reopened in a new
   tab/session — the whole flow (`/melody/setup` → fill form → submit)
   must happen in one continuous browser session.
5. **Confirmation bias, as flagged before building**: the project's own
   README examples for the lightweight HTTP API literally use
   `http://localhost:3030/chad-kg/sparql` as the sample endpoint —
   i.e., CHAD-KG-shaped data. (CHAD-KG and MELODY both come out of the
   DHARC/Bologna digital-humanities circle, which plausibly explains
   why; worth noting as shared provenance, not coincidence.) Keep in
   the paper's limitations alongside SPUK's analogous bias.

## What's missing / not yet verified

- **Export mechanism not confirmed by automation.** The PDF/HTML/JSON
  export links on the published preview have `href="#"` (JS-driven,
  not a plain downloadable URL), and Playwright's `download` event
  never fired when clicking them headlessly. Not re-tested by hand in a
  real browser (not needed for this project — see "Exports and
  downloads" below for why).
- **"Publish" (to the GitHub Pages catalogue) not tested** — requires
  real GitHub OAuth credentials in `conf.py`, which we don't have.
  Confirmed only that the UI *says* anonymous users can download but
  not publish; the publish code path itself (`github_sync.py`) was read
  but not exercised.
- `chart`, `table` and `textsearch` were configured and verified
  against both graphs (see "Richer data stories" below); `map` was not
  — neither test graph has geographic coordinates (CHAD-KG's places
  have no lat/long; OpenCitations works carry no location data), so
  there is no real data to map, only a dummy example, which was not
  built.
- Production/WSGI deployment not tried — only `flask run`'s development
  server, as the README's own Quickstart recommends for this kind of
  local test.

## Exports and downloads

The published story offers three export formats, plus a warning that
an unsaved/not-logged-in story "will be deleted" if you leave without
downloading. What each format is actually for, and whether it matters
here:

- **HTML** — **not** a standalone snapshot, despite its "Export" label
  and despite an earlier, uncorrected draft of this README assuming it
  was. Opened the downloaded file (checked below in detail): it embeds
  only the *query definitions* (`chart_query`, `table_query`,
  `textsearch_query` as strings in a `datastory_data` JS object), no
  pre-fetched result rows, and it re-executes the same React app as the
  live page, re-querying the live SPARQL endpoint on every load. It is
  also not portable: its JS component files are referenced by
  server-relative absolute paths (`/melody/static/js/react/Chart.js`,
  etc.), so opening the downloaded file from anywhere other than under
  the original MELODY instance's own `/melody/...` path serves none of
  those scripts (confirmed: hosting the same file on a different local
  port 404s on every `/melody/static/js/react/*.js` request, and the
  widgets never initialise at all, independent of Fuseki). See
  "Endpoint independence, tested directly" below for what happens even
  when it *is* hosted correctly and Fuseki is turned off.
- **JSON** — the raw story config (`dynamic_elements`, endpoint, title,
  colours). Only useful if you intend to re-import/edit the same story
  in MELODY again later; not meant for reading directly.
- **PDF** — not independently tested after the HTML finding above; given
  the shared "Export" UI and the fact the PDF is generated by rendering
  the same page, it is unlikely to behave differently, but this is an
  inference, not a separate confirmed test.

`docs/sites/melody/` is entirely git-ignored (same as the other tools'
folders), so nothing exported here ends up in the repository or the
published site either way; screenshots document this tool's behaviour
instead (see "Persistent demo stories" and "Richer data stories"
below).

## Endpoint independence, tested directly

Directly tests the question behind criterion 1: does the published
output keep working, or at least degrade clearly, when the SPARQL
endpoint it depends on goes away?

1. Exported the CHAD-KG richer story (see below) as HTML, with Fuseki
   running. Placed the downloaded file under MELODY's own
   `docs/sites/melody/static/` so its `/melody/static/js/react/*.js`
   paths resolve against the real server, and opened it at
   `http://127.0.0.1:5000/melody/static/exported_test.html` — confirmed
   working, with the chart (title only — see the chart bug below),
   table (25 real rows: Bergamo, Alcalà de Henares, …) and textsearch
   box all present and the table populated with live data.
2. Stopped the CHAD-KG Fuseki process (`kill` on the actual process,
   not just closing a tab) and reloaded the exact same URL, same file,
   same browser.

Result:

![Exported story with Fuseki stopped](screenshots/export-fuseki-off.png)

Every data-bearing widget (chart, table, textsearch) renders **completely
empty** — titles and UI chrome are still there, but no rows, no chart,
no visible error message anywhere in the page. The browser console shows
the real cause (`net::ERR_CONNECTION_REFUSED`, then `TypeError: Failed
to fetch` inside `fetchQuery`), but nothing is surfaced to whoever is
actually looking at the page. This is a **blank page with a silent
failure** — criterion 1's level 0, not level 2 ("clear error messages,
partial rendering or cached content"). No value "remains visible" from
before the endpoint went down, because none of these blocks ever cache
or freeze a result; every page load (including reloading the *exported*
HTML) re-runs the same live query.

## Persistent demo "counter" stories (for viewing both graphs)

Two stories were created and kept (not deleted) so both graphs can be
viewed side by side, the same way SPUK and SAMPO-UI have one URL per
graph:

- CHAD-KG: `/melody/1797524807.848646/chadkg_overview` — counter shows
  **58115** (matches the documented triple count).
- OpenCitations subset: `/melody/1797524817.640731/opencitations_index_overview`
  — counter shows **767412**.

Both use a single "counter" block (`SELECT (COUNT(*) AS ?count) WHERE
{ ?s ?p ?o }`) pointed at the respective Fuseki endpoint. On the first
load, the OpenCitations counter rendered as an empty box with no value
and no error — reloaded several times with full network/console
logging (same CORS headers, same query, same response shape confirmed
identical to CHAD-KG's working case) and it resolved on every
subsequent load. Treated as a one-off client-side timing glitch, not a
reproducible bug; flagging rather than hiding it in case it recurs.

![CHAD-KG overview story](screenshots/chad-kg-story.png)

![OpenCitations Index overview story](screenshots/oc-index-story.png)

## Richer data stories (chart, table, textsearch)

The two persistent "counter"-only stories above are the minimum needed
to confirm MELODY queries live data at all, but a single number does
not show what the tool can actually do. A second, richer story was
built per graph, combining three block types in one story each:

- **CHAD-KG — "exploring the collection"**
  (`/melody/1797552433.119434/chadkg_exploring_the_collection`):
  a **chart** (entity counts by CIDOC-CRM/LRMoo class), a **table**
  (the 26 places mentioned in the collection, with resolved labels —
  Bergamo, Venezia, Roma, …), and a **textsearch** box over people and
  institutions (`crm:E39_Actor`) by name.
- **OpenCitations Index — "citation trends"**
  (`/melody/1797552835.536843/opencitations_index_citation_trends`):
  a **chart** (publications per year, 1464-2026, built from
  `prism:publicationDate`), a **table** (a sample of titled works), and
  a **textsearch** box over work titles.

![CHAD-KG richer story — table and textsearch, both working](screenshots/chad-kg-rich-story.png)

![OpenCitations richer story — table and textsearch, both working](screenshots/oc-index-rich-story.png)

![OpenCitations textsearch result for "protein"](screenshots/oc-index-search-result.png)

Table and textsearch work correctly on both graphs once two gotchas
(below) were worked around; the chart block does not, on either graph,
for a reason unrelated to either gotcha.

### Textsearch gotcha: `<<searchterm>>` is substituted already quoted

The field's own placeholder hint says: *"A SPARQL query with a
placeholder `<<searchterm>>` for the search term."* It does not say
whether the substituted value already includes the RDF-literal quotes.
The first attempt wrote the filter the way a human writing SPARQL by
hand naturally would —
`LCASE(STR(?label)), LCASE("<<searchterm>>")` — and searching for
"Agassiz" produced a 400 from Fuseki:

```
Parse error: Lexical error at line 1, column 300.
Encountered: '34' (34), after prefix "Agassiz"
```

Decoding the actual request showed why: `LCASE(""Agassiz""))` — MELODY
substitutes `<<searchterm>>` with the term **already wrapped** in
quotes, so writing the template's own surrounding quotes doubles them
into invalid SPARQL. **Fix**: drop the quotes around the placeholder —
`LCASE(STR(?label)), LCASE(<<searchterm>>)`. Confirmed working on both
graphs afterwards (e.g. CHAD-KG: "Agassiz" → `Louis Agassiz
(viaf:14832040)`; OpenCitations: "protein" → dozens of matching
titles). Worth documenting precisely since the placeholder's own hint
text does not disambiguate this, and the wrong (quoted) form fails
silently from the end user's point of view — no error is shown in the
UI, only in Fuseki's raw HTTP response and the browser console.

### Chart bug: live-endpoint charts never render, regardless of query

Both richer stories' chart blocks show their title but an **empty
canvas** — confirmed this is not about query complexity, label length,
or row count, by isolating the variable across five chart blocks built
directly against this same MELODY instance:

| Query | Source | Canvas size | Renders? |
|---|---|---|---|
| 3 fixed rows (`VALUES`) | inline, no endpoint | 638×319 | yes |
| 21 fixed rows (`VALUES`) | inline, no endpoint | 638×319 | yes |
| `SELECT ?type (COUNT(*) …) GROUP BY ?type LIMIT 3`, no `BIND` | live Fuseki | 300×150 | **no** |
| Same, with `BIND(REPLACE(...))` for short labels, `LIMIT 3` | live Fuseki | 300×150 | **no** |
| Same, full 21-row class distribution | live Fuseki | 300×150 | **no** |

![A working chart, for comparison (inline VALUES, not a live query)](screenshots/chart-working-example.png)

300×150 is Chart.js's own hardcoded default canvas size, used when the
library sizes itself before its parent container has its final
dimensions — consistent with a **race condition between the chart's
initial render and the asynchronous SPARQL fetch**: any query that is
answered by a real HTTP round-trip to Fuseki (even a trivial, 3-row,
no-`BIND` one) is "too slow" for whatever triggers Chart.js's sizing
pass, while a query answered instantly from inline `VALUES` (no network
call at all) is not. A resize nudge (`setViewportSize` to a different
value and back) and a cold, fresh reload (not just the post-save
redirect) were both tried and neither recovers the chart afterwards —
this is a persistent, not transient, broken state once it happens.
**This means: every chart in this evaluation that is driven by a real
SPARQL endpoint (the only realistic use case for this tool) is
non-functional in practice**, independent of how simple or complex the
underlying query is. Not chased further with source-level debugging,
since reproducing and isolating the failure condition was the goal
here, not patching MELODY's own client-side code.

## Reproduce

```
cd docs/sites/melody
~/.pyenv/versions/3.11.8/bin/python3 -m venv venv   # or any Python 3.11
source venv/bin/activate
pip install -r requirements.txt
mkdir -p static/temp                                 # workaround, see above
export FLASK_APP=app
flask run
# open http://127.0.0.1:5000/melody/setup  (note the /melody/ prefix)
```
