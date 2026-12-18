# SAMPO-UI — build notes

Local-only notes for building SAMPO-UI on both test graphs. This folder
and its builds are excluded from git and never published by GitHub Pages.

Repo: https://github.com/SemanticComputing/sampo-ui — `master`, commit
`d611321` (2026-09-09) — matches the pre-build notes exactly.

## Summary: what was simple / complex / missing

- **Simple**: the Docker install path itself (once Docker Desktop was
  actually running — it wasn't, had to be started manually), `.env`,
  reaching Fuseki from inside a container via `host.docker.internal`,
  and — once the gotchas below were known — writing a second, minimal
  perspective for the second graph in a fraction of the time the first
  one took.
- **Complex**: *every* facetClass guessed ahead of time was wrong for
  our actual data (0 instances for CHAD-KG, no human label at all for
  the obvious OC choice) — had to query Fuseki directly to find real,
  populated, labelled classes. Three gotchas needed to make an entity
  link, a two-hop text facet, and a multi-segment instance-page URL
  actually work are undocumented in AGENTS.md; found only by reading
  `Filters.js`/`helpers.js`. A fourth bug (a property silently missing
  from every API response) turned out not to be SAMPO-UI's fault at
  all — see the dedicated section below, found only because the user
  pushed back and asked to confirm the root cause instead of leaving it
  as an open question. Only one portal can run per server instance
  normally; running both simultaneously on separate ports/configs is
  possible but doubles the Docker/CPU load on an 8 GB machine, which
  caused a real (if temporary) "fetch failed" error in practice. A
  second, more serious consequence of running both portals at once: the
  client's own `npm run dev` script hardcodes `API_URL=http://localhost:3001/api/v1`
  — see "Fixed: the OpenCitations client silently queried the CHAD-KG
  backend" below — which is a first-party bug, not something introduced
  by this project's own configs.
- **Confirmed: a second, genuinely coordinated view type.** Added an
  `ApexCharts` bar-chart tab ("Publications by year") to the
  OpenCitations perspective, alongside its `ResultTable` — see "A second
  view: publications-by-year chart" below. Getting it from "a tab that
  exists" to "a tab that shows correct, coordinated data" surfaced three
  more undocumented gotchas (a string/number type bug in the bundled
  chart code, a missing SPARQL projection, and a `filterTarget`
  mismatch specific to aggregate charts) — all found and fixed the same
  way as the earlier three. `LeafletMap`/`Deck` were not attempted:
  neither test graph has geographic coordinates. Production/combo build
  not tried.

## Setup

```
git clone https://github.com/SemanticComputing/sampo-ui.git docs/sites/sampo-ui
cd docs/sites/sampo-ui
cp example.env .env
```

Docker Desktop was not running and had to be started manually
(`open -a Docker`, ~30s to become ready) before `docker compose up` would
work at all — worth remembering if this is run unattended.

`docker compose up` (first run): ~5 minutes total — image pulls (node:22
slim, multi-arch, no emulation needed on Apple Silicon M1 as predicted),
`npm install` for both `client/` and `server/`, then webpack 5 compiling
the client (~110s, 14,275 modules). **Webpack is v5.105.4**, not v4 —
the pre-build notes' Node/webpack-4/OpenSSL compatibility worry (flagged
for LD-R) does not apply here; Docker pins Node 22 inside the image
regardless of the host's Node version, which is exactly why the
Docker-only install path is the one to use.

## One portal per server instance

This was not fully explicit in the pre-build notes: `compose.yaml`
mounts the *entire* `configs/` directory, but only **one** portal is
active at a time — the one named by the top-level `configs/portalConfig.json`'s
`"portalID"` field. Both graphs' perspective folders can coexist on disk;
switching graphs means swapping `portalConfig.json` and restarting the
`server` container (confirms the notes' "dopo una modifica → `docker
compose restart server`", but clarifies *what* triggers the need: picking
a different `portalID`, not just editing a perspective file).

Two ready-to-swap root configs are kept, mirroring the two-config
pattern used for SPUK:

- `configs/portalConfig.chad.json` → `portalID: "chadkg"`, one
  perspective `items` (facetClass `lrmoo:F5_Item`, endpoint
  `http://host.docker.internal:3030/chad-kg/sparql`)
- `configs/portalConfig.oc.json` → `portalID: "ocindex"`, one
  perspective `works` (facetClass `fabio:Expression`, endpoint
  `http://host.docker.internal:3031/oc-index/sparql`)

```
cp configs/portalConfig.chad.json configs/portalConfig.json   # or .oc.json
docker compose restart server
```

`host.docker.internal` reachability from inside a container was
verified directly (`docker run --rm curlimages/curl ... http://host.docker.internal:3030/...`)
before trusting it in the app config — confirmed for both Fuseki ports.

## Choosing a facetClass (deviates from the pre-build notes' guess)

The notes suggested `crm:E22_Human-Made_Object` for CHAD-KG. That class
has **zero** instances in our graph. Queried Fuseki directly for the
real class distribution instead:

- **CHAD-KG**: the most useful class is `lrmoo:F5_Item` (514 instances,
  part of the Work/Expression/Manifestation/Item chain the paper already
  describes), not a CRM class at all.
- **OpenCitations subset**: used `fabio:Expression` (25,990 instances,
  12,246 with a `dct:title` — matches the "resources with a title in
  Meta" figure used elsewhere) rather than `cito:Citation` (8,670
  instances but no human-readable label at all, which would make for a
  faceted search with nothing to search *by*).

## Minimal perspective config (what it actually took)

One `search_perspectives/{id}.json` + one `sparql_queries/{...}.js` +
locale strings per graph. Kept deliberately minimal — a single text
facet on the label, a result table, and an instance page — since the
goal here was a working baseline, not a feature-complete portal; the
notes' point about configuration cost (criteria 4/6/7) was already
confirmed in the first few minutes of trying.

Three things the AGENTS.md reference (and the pre-build notes, which
relied on it) do **not** mention, found only by reading the client/
server source after things silently didn't work:

1. **Entity links need an explicit `dataProviderUrl` binding.**
   `ObjectListItemLink.js` falls back to plain (unclickable) text if
   `data.dataProviderUrl` is absent — `makeLink: true` alone does
   nothing. Had to add
   `BIND(CONCAT("/items/page/", ENCODE_FOR_URI(STR(?id))) AS ?prefLabel__dataProviderUrl)`
   to the query.
2. **Text facets on a two-hop label need both `textQueryPredicate` *and*
   `textQueryProperty`.** `textQueryProperty` alone only works when the
   facet target *is* the label-bearing node (one hop). CHAD-KG's
   `crm:P1_is_identified_by`/`crm:P190_has_symbolic_content` path needed
   both fields set (found in `server/src/sparql/Filters.js`,
   `generateTextFilter`); OpenCitations' direct `dct:title` only needed
   `textQueryProperty`.
3. **IDs with internal slashes need `"localIDAsURI": true`** in
   `instanceConfig`. The default instance-page routing
   (`getLocalIDFromAppLocation` in `client/src/helpers/helpers.js`) takes
   only the *last* `/`-separated path segment and reconstructs the URI
   from a `baseURI` + `URITemplate` — which breaks for CHAD-KG item URIs
   like `.../itm/vetrina_6_basso_2_t/ob00/1`, which have several segments
   after the class-identifying path. Setting `localIDAsURI: true` makes
   the client `decodeURIComponent()` the whole percent-encoded URI
   instead, matching the `ENCODE_FOR_URI(STR(?id))` used in point 1.

None of this is specific to one graph — both perspectives needed all
three fixes, so they're now reusable as a checklist rather than
per-graph quirks.

## Confirmed vs. the pre-build notes

- Confirmed: Docker/compose install path, `.env`, `host.docker.internal`,
  `defaultSparql: true` → `FILTER(CONTAINS(LCASE(...)))` (no Jena Text
  index needed), config directory structure, "server reads config at
  startup only" behaviour, configuration being the main cost (criteria
  4/6/7) — all confirmed as described.
- Not confirmed: `facetClass` guesses were wrong for both graphs (see
  above) — had to query Fuseki directly to find real, populated classes.
- Documentation gap: AGENTS.md documents the config *shape* but not
  the three gotchas above; they were only found by reading
  `Filters.js` and `helpers.js` directly. Worth noting as a concrete,
  measured example of "scarce v4 documentation" beyond the general
  impression already flagged.

## Fixed: "uri" property showed "-" — a Fuseki/ARQ quirk, not a SAMPO-UI bug

On both graphs, the `uri` property (`BIND(?id AS ?uri__id) BIND(?id AS
?uri__prefLabel)`, no triple pattern of its own) rendered as `-`
everywhere (table *and* instance page — checked both via direct API
calls, not just the UI). Root-caused by testing the query directly
against Fuseki, outside of SAMPO-UI entirely:

```
# Returns only ?id bound, NOT ?x — even with no UNION at all:
SELECT * WHERE { VALUES ?id { <...> } { BIND(?id AS ?x) } }

# Add any real triple pattern to the same group, and it works:
SELECT * WHERE { VALUES ?id { <...> } { ?id a ?t . BIND(?id AS ?x) } }
```

So this is a **Jena ARQ/Fuseki evaluation quirk**: a group graph pattern
containing *only* `BIND` clauses (no triple pattern) silently fails to
materialise its bindings when joined with externally-supplied values
(`VALUES`, a subquery, or a UNION sibling) — confirmed independent of
SAMPO-UI's server code, independent of UNION, independent of our
specific graphs. **Fix**: added the entity's own type triple to the
"uri" branch of both query files (`?id a lrmoo:F5_Item .` /
`?id a fabio:Expression .`) — harmless since it's already true for every
`?id` in scope — which makes the BIND resolve correctly. Verified via
direct API calls on both graphs after a server restart; "uri" now
appears correctly.

Lesson for any future perspective: **never write a `BIND`-only branch
without an accompanying triple pattern**, even one that looks
redundant.

## Fixed: the OpenCitations client silently queried the CHAD-KG backend

Running both portals at once (CHAD-KG on 8080/3001, OpenCitations on
8081/3002, per "One portal per server instance" above) surfaced a
genuine upstream bug. The OpenCitations perspective loaded a blank page
("Select a perspective" never appeared) with no console error at
first. Tracing actual network requests from the `oc-client` container's
browser showed every request going to **`localhost:3001`** (CHAD-KG's
server) instead of **`3002`** (its own), even though
`docker inspect sampo-ui-dev-oc-client-1` confirmed the container's own
environment correctly had `API_URL=http://localhost:3002/api/v1` (set
in `compose.oc.yaml`).

Root cause, found by reading `client/package.json`:

```json
"dev": "cross-env BABEL_ENV=browser API_URL=http://localhost:3001/api/v1 webpack serve --config webpack.client.dev.js"
```

The `dev` npm script **hardcodes** `API_URL=http://localhost:3001/api/v1`
directly in the script itself — `cross-env VAR=value` always sets `VAR`
to that literal value for the subprocess, unconditionally overriding
whatever the Docker Compose `environment:` block already injected. This
is a first-party bug in the repo's own `package.json`, not something
introduced by this project's own `compose.oc.yaml`/`.env` setup, and it
silently breaks any attempt to run a second portal with `npm run dev`
pointed at a different backend — the client always talks to `3001`
regardless of configuration.

**Fix applied** (`client/package.json`): removed the hardcoded
`API_URL=...` assignment so the script inherits whatever `API_URL` the
container's own environment provides:

```json
"dev": "cross-env BABEL_ENV=browser webpack serve --config webpack.client.dev.js"
```

Both `compose.yaml` (CHAD-KG, `API_URL: ${API_URL}` → `3001` from
`.env`) and `compose.oc.yaml` (OpenCitations, `API_URL: http://localhost:3002/api/v1`
explicitly) already set the correct per-service value, so this one-line
fix in the shared `client/` source (bind-mounted into both containers)
resolved both portals at once with no behaviour change for CHAD-KG.
Verified by tracing network requests again after restarting both client
containers: the OpenCitations client now calls `3002` exclusively, and
its portal loads and renders correctly (see screenshots below).

A second, independent symptom was observed while rebuilding the fixed
client: a webpack hot-module-reload cycle that overlapped with the
`package.json` edit left the dev server in a state where the app's
initial config fetch threw `TypeError: Failed to fetch`, caught and
swallowed by the app's own error handling, permanently stuck on the
loading spinner until the container was restarted (a plain browser
reload was not enough — the dev-server process itself needed a clean
restart). Noted here as a one-off side effect of editing source while
`npm run dev`'s file watcher was active, not a separate bug.

## A second view: publications-by-year chart

The two single-facet/single-view perspectives above are the minimum
needed for a working portal, but they understate SAMPO-UI's real
potential: `ResultTable` is the only view type either one exercises.
To show a second, genuinely coordinated view type, an `ApexCharts`
bar-chart tab was added to the OpenCitations perspective (`works.json`),
alongside its existing table, using `prism:publicationDate` (confirmed
earlier, while building MELODY's equivalent chart, to carry real,
non-trivial data: 1464–2026, with a clear growth trend). Not attempted
on CHAD-KG, which has no comparably rich additional dimension beyond
what its single text facet already covers.

Three more undocumented gotchas, on top of the three already found
while building the base perspectives, needed fixing before the chart
showed correct data:

1. **`instanceCount` arrives from the server as a JSON string, not a
   number — `createApexBarChartData` doesn't coerce it.** The default
   result mapper (`makeObjectList`) stringifies every SPARQL literal
   value regardless of its XSD datatype. `createApexBarChartData`'s own
   code sums values with plain `+` (`results.reduce((sum, current) =>
   sum + current.instanceCount, 0)`), which **concatenates** strings
   instead of adding numbers — `"780" + "775"` becomes `"780775"`, not
   `1555` — so after summing ~80 small counts the result is an
   astronomical digit string (rendered by the browser as
   `1.111...e+146`) and the whole chart collapses into one giant
   "Other" bar. **Fix**: set `"resultMapper": "mapPieChart"` on the
   chart's result-class config — a different built-in server-side
   mapper (`server/src/sparql/Mappers.js`) that does
   `instanceCount: parseInt(b.instanceCount.value)`, i.e. the same chart
   renderer, fed correctly-typed numbers instead of the default mapper's
   strings.
2. **`mapPieChart` requires a `?category` binding the query didn't
   have.** Once the mapper above is set, it also reads `b.category`
   unconditionally — a query without that variable throws
   `TypeError: Cannot read properties of undefined (reading 'value')`
   server-side. **Fix**: added `BIND(SUBSTR(STR(?date), 1, 4) AS ?category)`
   (same value as `?prefLabel`, which `createApexBarChartData` actually
   displays) and projected it in the `SELECT` and `GROUP BY` clauses —
   SPARQL silently drops an unprojected bound variable rather than
   erroring, which is what caused the first, more confusing version of
   this failure.
3. **Coordinating the chart with the existing text facet needed an
   explicit `filterTarget`.** With the chart added but the facet left
   untouched, filtering the title facet queries correctly (table count
   drops to the right number) but the chart tab fails with a graceful
   "An error occurred while fetching data" instead of updating. Root
   cause: `filterTarget` defaults to `'id'`, but in this chart's query
   `?id` is the **year** (the aggregation key), not the entity being
   filtered — the generated constraint block tries to filter `?id` by
   title, which is nonsensical for a year string. **Fix**: set
   `"filterTarget": "work"` on the chart's result-class config, pointing
   the generated filter at the same `?work` variable the chart's own
   `COUNT(?work)` aggregates over. Confirmed working end to end:
   filtering the title facet to "protein" (285 works) now correctly
   re-draws the chart to the filtered year distribution, not just the
   table — this is the "selection in one view updates the others"
   behaviour the Views criterion's top level asks for, demonstrated with
   real, fixed data rather than claimed from the tool's own marketing.

![Publications-by-year chart, unfiltered (25,990 works)](screenshots/oc-index-chart-byyear.png)

![Same chart, coordinated with the title facet filtered to "protein" (285 works)](screenshots/oc-index-chart-byyear-filtered.png)

## Screenshots

![CHAD-KG perspective picker](screenshots/chad-kg-home.png)

![CHAD-KG faceted search — 514 items](screenshots/chad-kg-facets.png)

![CHAD-KG instance page](screenshots/chad-kg-instance.png)

![OpenCitations perspective picker](screenshots/oc-index-home.png)

![OpenCitations faceted search — 25,990 works, real titles](screenshots/oc-index-facets.png)

![OpenCitations instance page](screenshots/oc-index-instance.png)

All six were captured after the `API_URL` fix above; the CHAD-KG and
OpenCitations instance-page screenshots both show the `uri` property
resolving correctly (see "Fixed: uri property showed -" above), i.e.
neither of the two root-caused bugs in this file affects the final,
documented state of either portal.

## Open questions / not yet tested

- Facet count/response time on the full OC perspective at scale (187k
  candidate entities if a broader facetClass were chosen) — our
  `fabio:Expression` subset (25,990) loaded in a few seconds; not tested
  with a facetClass closer to the full entity count.
- `LeafletMap`/`Deck` (map/geo views) — not exercised; neither test
  graph has geographic coordinates. `ApexCharts` *was* exercised and
  confirmed working, including facet coordination — see "A second view:
  publications-by-year chart" above.
- Production build (`compose-prod.yaml`, combo image) — not tried; only
  the dev compose file was used.
