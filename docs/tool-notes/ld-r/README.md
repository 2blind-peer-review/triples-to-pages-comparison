# LD-R (Linked Data Reactor) — build notes

Local-only notes for building LD-R against both test graphs. This
folder is excluded from git and never published by GitHub Pages.

Repo: https://github.com/ali1k/ld-r — default branch, commit
`9d7905c19ef5dea97384978eff5968f787310843` (2022-08-05 09:43:52 +0200,
confirmed via `git log -1 --format="%H %ci"`), matching the pre-build
notes exactly. `package.json` at this commit: `"version": "1.3.7"`. No
`package-lock.json` shipped with the repo (confirmed).

## Summary: what was simple / complex / missing

- **Simple**: once Node 16 was active and the four `configs/*.js` files
  were written, LD-R started cleanly and rendered both an entity view
  and a faceted overview/list view against Fuseki with no code changes
  — only configuration. The `endpointType: 'virtuoso'` assumption from
  the pre-build notes worked on the first try against Fuseki for both
  graphs. A notable, unscored feature on its own terms: every linked
  resource on an entity page carries an inline "eye" toggle that expands
  a preview of that resource's own label/type without leaving the page,
  and cited/citing resources on OpenCitations pages display their
  resolved titles automatically, not just raw URIs.
- **Complex**: port juggling, not LD-R itself. In dev mode LD-R starts a
  webpack-dev-server on a "main" port and proxies everything else to a
  second, *hardcoded-offset* port (`main+1`) that is not configurable
  independently of `PORT`. Three ports in a row were already taken by
  unrelated local services (prior tools' leftover Docker containers,
  macOS system services, and one port Chrome itself refuses to visit)
  before a free pair was found — see "Port conflicts" below.
- **Missing / not yet verified**: production build (`npm run build`,
  port 4000) was not exercised — only `npm run dev` was used, since nothing
  in the pre-build notes or in practice required the production bundle
  for this evaluation. Authentication, dynamic/write-capable features,
  and Virtuoso/Docker deployment were deliberately not exercised (all
  disabled by the read-only configuration, as instructed). RDF export
  was tested only for CHAD-KG (see below), not for OpenCitations.

## Setup

```
nvm install 16        # already available before this session
nvm use 16             # node v16.20.2, npm v8.19.4 — system Node left untouched
git clone https://github.com/ali1k/ld-r.git docs/sites/ld-r
cd docs/sites/ld-r
git checkout 9d7905c19ef5dea97384978eff5968f787310843
chmod +x install
./install
```

`./install` copies the four `configs/*.sample.js` files to `configs/*.js`
(and `plugins/email/config.sample.js` to `config.js`), then runs
`npm install`. Confirmed matches the pre-build notes' description of the
script exactly (read, not modified).

`npm install` under Node 16: **1m23.44s**, "added 1666 packages, and
audited 1924 packages", **148 vulnerabilities (10 low, 53 moderate, 45
high, 40 critical)**. A `package-lock.json` was generated as a side
effect (1.47 MB) and is kept in this folder for reproducibility, per the
pre-build notes' own recommendation.

Hand-writing the four config files (`general.js`, `server.js`,
`reactor.js`, `facets.js`) — starting from the untouched `.sample.js`
templates and adapting only the parts relevant to Fuseki/CHAD-KG/OC —
took a few minutes of manual editing; no trial and error was needed
here because the sample files' comments were clear about which keys
were dataset-scoped.

## Read-only configuration: applied and verified

Before any connection to Fuseki, all triplestore-write-capable and
dynamic-config flags in `configs/general.js` were set to `0`:

```
enableDynamicServerConfiguration: 0
enableDynamicReactorConfiguration: 0
enableDynamicFacetsConfiguration: 0
enableAddingNewDatasets: 0
enableDatasetAnnotation: 0
enableQuerySaveImport: 0
enableCSVImport: 0
```

(`enableAuthentication` and `enableAutomaticConfiguration` were already
`0` in the sample.) In `configs/reactor.js`, both dataset entries
(`generic` = CHAD-KG, and the OpenCitations endpoint key) were set to
`readOnly: 1`, replacing the sample's `ld-r.org/users` /
`ld-r.org/configurations` / `ld-r.org/mappings` / DBpedia-demo entries,
which were the only ones in the sample carrying write-enabling
(`allow*`) flags — all scoped either to LD-R's own internal management
graphs or to specific DBpedia-demo property URIs, never to generic
CIDOC-CRM/LRMoo/SPAR properties, so leaving the `resource`/`property`/
`object` sections of the sample otherwise untouched carried no write
risk for our two datasets.

Verification (re-grepped right before starting the app, not just
asserted):

```
$ grep -nE "enableDynamic|enableAddingNewDatasets|enableDatasetAnnotation|enableQuerySaveImport|enableCSVImport|enableAuthentication" configs/general.js
11:    enableAuthentication: 0,
33:    enableDynamicServerConfiguration: 0,
34:    enableDynamicReactorConfiguration: 0,
35:    enableDynamicFacetsConfiguration: 0,
36:    enableAddingNewDatasets: 0,
37:    enableDatasetAnnotation: 0,
38:    enableQuerySaveImport: 0,
42:    enableCSVImport: 0,

$ awk '/dataset: \{/,/^        resource: \{/' configs/reactor.js | grep -n "readOnly\|allow"
4:                readOnly: 1,
14:                readOnly: 1,
```

No `allow*` flag remained for either dataset, and no write operation was
ever issued against Fuseki during this evaluation — every HTTP call LD-R
makes for a page view is a `GET` (confirmed by reading
`services/resource.js`, `services/dataset.js`, `services/facet.js`:
every read path calls `rp.get(...)`; only `services/import.js` and the
explicit admin "update" actions, never triggered, use anything else).

## Fuseki connectivity: the `virtuoso` endpointType assumption

Read `services/utils/helpers.js` to confirm exactly what a
`virtuoso`-typed endpoint sends:

```js
case 'virtuoso':
    outputObject.uri = protocol + '://' + userPass + host + (port == '80' ? '' : ':' + port) + path;
    outputObject.params['query'] = query;
    outputObject.params['format'] = outputFormat;   // 'application/sparql-results+json'
    break;
```

— a plain SPARQL 1.1 Protocol `GET` with `query` and `format` as query
string parameters (`getHTTPGetURL` builds `uri + '?' + queryString.stringify(params)`).
Tested directly against Fuseki before ever starting the app:

```
$ curl -s -G "http://localhost:3030/chad-kg/sparql" \
  --data-urlencode "query=SELECT * WHERE { ?s ?p ?o } LIMIT 1" \
  --data-urlencode "format=application/sparql-results+json" \
  -w "\nHTTP_STATUS:%{http_code}\n"
{ "head": { "vars": [ "s" , "p" , "o" ] } , "results": { "bindings": [ ... ] } }
HTTP_STATUS:200
```

Fuseki ignores the unrecognized `format` parameter (it is a Virtuoso-
specific convention, not part of the SPARQL 1.1 Protocol) and falls back
to its own default serialisation, which happens to already be
`application/sparql-results+json` — the exact format LD-R expects. No
fallback to `sesame` was needed.

`configs/server.js`:

```js
sparqlEndpoint: {
    'generic': { host: 'localhost', port: 3030, path: '/chad-kg/sparql', graphName: 'default', endpointType: 'virtuoso' },
    'http://localhost:3031/oc-index/sparql': { host: 'localhost', port: 3031, path: '/oc-index/sparql', graphName: 'default', endpointType: 'virtuoso' }
}
```

## Port conflicts (environmental, not an LD-R defect)

`npm run dev` runs `node ./webpack/dev-server.js`, which starts
webpack-dev-server on a "main" port (`3000` by default, overridable with
`PORT`) and proxies all non-webpack requests to a second port hardcoded
as `(PORT ? PORT+1 : 3001)` — not independently configurable. Three
consecutive attempts hit occupied or blocked ports before landing on a
free pair:

| Port tried | Result |
|---|---|
| `3000` / `3001` (default) | `3001` already held by a leftover `sampo-ui-dev-server` Docker container from the SAMPO-UI evaluation |
| `5000` / `5001` | `5000` already held by macOS Control Center (AirPlay Receiver) |
| `7000` / `7001` | `7000` answered, but with a macOS `AirTunes` service (403 Forbidden) — and separately, Chrome/Playwright refuses to navigate to port `7000` at all (`net::ERR_UNSAFE_PORT`, it is on Chromium's blocked-ports list) |
| `8100` / `8101` | both free — used for the rest of this evaluation |

```
PORT=8100 npm run dev
```

First compile (cold webpack cache): ready in roughly 15-20s before the
first `200` response. Subsequent restarts (warm cache): ready in
roughly 10-12s.

The root `/` route is a static, dataset-independent landing page (app
title, a short description of LD-R itself, links to `ld-r.org` and the
underlying frameworks) — the same for both graphs, so it is shown once
here rather than duplicated per dataset:

![LD-R landing page](screenshots/home.png)

## CHAD-KG (`http://localhost:3030/chad-kg/sparql`)

`configs/reactor.js`, dataset key `generic`:

```js
'generic': {
    readOnly: 1,
    resourceFocusType: ['http://iflastandards.info/ns/lrm/lrmoo/F5_Item'],
    resourceLabelProperty: ['http://www.cidoc-crm.org/cidoc-crm/P1_is_identified_by'],
    datasetLabel: ['CHAD-KG'],
    maxNumberOfResourcesOnPage: 20,
    datasetReactor: ['Dataset'],
    datasetViewer: ['BasicResourceList']
}
```

- **Overview/list view** (`/browse`): 200 OK, **1.0s** response time.
  Correctly reports "514 Resources of type `F5_Item` in CHAD-KG", paged
  20/page across 26 pages.
- **Entity page** (`/dataset/0/resource/<uri>`): 200 OK, **0.27s**
  response time. Renders all outgoing properties by local name
  (`P130i_features_are_also_found_on`, `P3_has_note`, …), literals
  rendered as plain text (a bilingual Italian/English museum caption
  displayed correctly), the `Type` resolved to a clickable
  `http://iflastandards.info/ns/lrm/lrmoo/F5_Item` link, and each linked
  resource shown as an expandable row with an inline "eye" preview
  toggle.
- **Label resolution, in practice**: CHAD-KG's identifiers are modelled
  two hops away from the described entity
  (`crm:P1_is_identified_by` → `crm:E42_Identifier` →
  `crm:P190_has_symbolic_content` → literal), and LD-R's
  `resourceLabelProperty` is single-hop only. In the overview list, most
  rows show the *identifier resource's own URI*
  (`https://w3id.org/changes/4/aldrovandi/idf/81/ob02/1`) rather than its
  literal value; a minority of rows show a bare `1`, which traces back
  to CHAD-KG itself modelling some items' identifiers as a direct
  literal rather than a reified `E42_Identifier` node — an
  inconsistency in the source data, not an LD-R artefact. This mirrors
  the same two-hop limitation already observed for SPUK and SAMPO-UI
  with this graph.
- **RDF export, tested**: a route not mentioned in the main
  configuration notes, `/export/NTriples/<dataset-index>/<uri>`, returns
  a plain-text N-Triples dump of the resource's local neighbourhood (200
  OK, `content-type: text/plain`, 35 KB for this entity) — and that dump
  is exactly where the two-hop identifier chain above becomes visible
  directly in the data (`P190_has_symbolic_content "106"` attached to
  the `E42_Identifier` node). Content negotiation via the `Accept`
  header on the normal HTML resource page was tested and does **not**
  work — the page always returns `text/html` regardless of
  `Accept: application/rdf+xml` — so this export route is the only
  machine-readable serialisation path found, and it must be discovered
  by reading the HTML (a hidden `<a>` link), not via standard LD
  dereferencing.
- **Datasets page, in practice**: `/datasets` lists only datasets for
  which "at least one config scope is found" (the page's own banner
  text) — in this run that meant **only OpenCitations appeared there**,
  not CHAD-KG, even though both have an identical minimal `facets.js`
  entry (`rdf:type` only) and an identical `reactor.js` dataset block
  shape. The working CHAD-KG browse/resource routes had to be found by
  reading the rendered HTML directly rather than through this built-in
  dataset picker.

Screenshots:

![CHAD-KG overview/facet list](screenshots/chad-kg-browse.png)

![CHAD-KG entity page](screenshots/chad-kg-entity.png)

## OpenCitations Index subset (`http://localhost:3031/oc-index/sparql`)

`configs/reactor.js`, dataset key `http://localhost:3031/oc-index/sparql`:

```js
'http://localhost:3031/oc-index/sparql': {
    readOnly: 1,
    resourceFocusType: ['http://purl.org/spar/cito/Citation'],
    resourceLabelProperty: ['http://purl.org/dc/terms/title'],
    datasetLabel: ['OpenCitations Index (subset)'],
    maxNumberOfResourcesOnPage: 20,
    datasetReactor: ['Dataset'],
    datasetViewer: ['BasicResourceList']
}
```

The working route for this dataset was found via the `/datasets` page's
own link (`/browse/http%3A%2F%2Flocalhost%3A3031%2Foc-index%2Fsparql`),
not guessed.

- **Overview/list view**: 200 OK, **0.41s** response time. Correctly
  reports "8,670 Resources of type `Citation` in OpenCitations Index
  (subset)", paged across 434 pages. Row labels resolve cleanly to the
  OMID citation identifier strings (`dc:terms/title` is a direct literal
  on `cito:Citation` in this graph, no reification), unlike CHAD-KG's
  partial resolution above.
- **Entity page**: 200 OK, **0.11s** response time. Shows
  `HasCitedEntity` and `HasCitingEntity` with the cited/citing papers'
  *titles* already resolved (not raw URIs) — LD-R looks up the
  configured label property for linked resources automatically, not
  only for the page's own subject — and `Type` rendered with a resolved
  prefix (`cito:Citation`) rather than the raw namespace URI, both
  noticeably cleaner results than on CHAD-KG, consistent with
  OpenCitations' flatter, non-reified data model.

Screenshots:

![OpenCitations Index overview/facet list](screenshots/oc-index-browse.png)

![OpenCitations Index entity page](screenshots/oc-index-entity.png)

Both datasets were reachable from the same running instance
simultaneously (no reconfiguration or restart was needed between
CHAD-KG and OpenCitations) — `configs/server.js` and `configs/reactor.js`
simply carry one entry per dataset.

## Pre-build note verification ([D] items)

- *"Webpack 4 con Node >= 17 fallisce di solito con
  `error:0308010C:digital envelope routines::unsupported`"* —
  **not directly triggered**, by design: Node 16 was used throughout, as
  instructed, specifically to avoid this failure mode. Not falsified,
  but also not independently reproduced.
- *"Node 16 con nvm... mi risulta sia la prima linea con binari ufficiali
  per Apple Silicon"* — **confirmed**: `nvm install 16` / `nvm use 16`
  installed and ran `node v16.20.2` natively on this Apple Silicon
  machine with no Rosetta/emulation involved.
- *"Senza lockfile, npm install risolve oggi le versioni più recenti...
  la build può differire da quella del 2020-2022"* — **confirmed**:
  1666 packages installed fresh, 148 vulnerabilities reported (40
  critical) — consistent with years of dependency drift on an unpinned
  2020-2022-era tree. `package-lock.json` was generated and is kept here
  for reproducibility, per the notes' own recommendation.
- *"`npm: ^7.0.0` ... può allungare l'installazione"* — **in practice,
  not noticeably**: the full `./install` (config copy + `npm install`,
  1666 packages) finished in 1m23.44s, unremarkable compared to the
  other four tools' installs.
- *"Alternativa Docker... richiederebbe Virtuoso anziché Fuseki...
  sconsigliata per il nostro confronto"* — **not tested**, by design: the
  native/nvm path was used throughout per the task instructions, so the
  Docker/Virtuoso alternative was never exercised either way.
- *"Proposta per Fuseki con `endpointType: 'virtuoso'`"* — **confirmed**:
  worked against both Fuseki instances with no code changes, only the
  configuration shown above.
- *"Da verificare che Fuseki accetti quel parametro `format`; se no,
  provare `sesame`"* — **confirmed (first option worked)**: Fuseki
  accepts the request and ignores the unrecognized `format` parameter,
  returning its own default serialisation, which already matches what
  LD-R expects (`application/sparql-results+json`). No fallback to
  `sesame` was necessary.
- *"Con Fuseki in sola lettura conviene mettere tutte le flag [dinamiche
  e di scrittura] a 0"* — **confirmed and applied**: done before any
  connection to Fuseki, re-verified by grep (above), and no write
  request was ever issued during the entire evaluation.
- *"reactor.js: esempio da adattare"* — **in practice, adapted further
  than the sketch**: the note's own draft left CHAD-KG's
  `resourceFocusType` empty (`[]`); in practice an empty value produces
  no usable list view, so `http://iflastandards.info/ns/lrm/lrmoo/F5_Item`
  was set explicitly (CHAD-KG's item class), which is what made the
  514-resource overview view work at all.
- *"Il servizio DBpedia Lookup/Spotlight è configurato di default verso
  host esterni... non necessario per la sola consultazione"* —
  **confirmed**: left at its external-host default, untouched, and
  never contacted during any CHAD-KG/OpenCitations browsing in this
  evaluation.
- *"Nessuna content negotiation o serializzazione RDF per entità
  documentata; esiste un plugin di export, da verificare cosa produca"*
  — **confirmed on both counts**: `Accept`-header negotiation on the
  normal resource page does nothing (always `text/html`); the
  undocumented `/export/NTriples/<dataset-index>/<uri>` route does work
  and returns a plain N-Triples neighbourhood dump of the resource (see
  CHAD-KG section above).
- *"RAM: webpack 4 in dev su 8 GB dovrebbe stare, ma con Fuseki attivo è
  meglio usare `npm run build`"* — **in practice, dev mode was
  sufficient for this evaluation**: `npm run dev` ran against both live
  Fuseki endpoints (58,115 and 767,412 triples respectively) for the
  full session with no crashes, slowdowns, or out-of-memory symptoms
  observed; precise RSS figures were not reliably obtainable for the
  dev-mode child-process tree on this machine, so no numeric RAM
  comparison is reported here (unlike the measured figures recorded for
  some of the other tools).

## Open questions / not yet tested

- Production build (`npm run build`, port 4000) was not exercised.
- RDF export was checked only for one CHAD-KG entity; not repeated for
  OpenCitations.
- Why `/datasets` lists OpenCitations but not CHAD-KG despite
  near-identical minimal configuration was not root-caused beyond
  reading the page's own banner text; this did not block using either
  graph, since the working routes were found directly in the rendered
  HTML.
- Authentication, the dynamic/write-capable features, and the
  Docker/Virtuoso deployment path were all deliberately left untested,
  consistent with the read-only, Fuseki-only scope of this evaluation.
