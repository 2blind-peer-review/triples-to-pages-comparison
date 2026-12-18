# SPUK — build notes

Local-only notes for building SPUK on both test graphs. This folder and
its builds are excluded from git and never published by GitHub Pages.

Repo: https://github.com/sbrzt/spuk — commit `805384b` (2026-12-14, `main`).

## Summary: what was simple / complex / missing

- **Simple**: install (`uv sync`, ~2s), config format, building both
  graphs (`uv run main.py`), serving the output with a plain HTTP
  server, the per-entity "Data formats" download box, the dev-server
  entity limit.
- **Complex / surprising**: the shard count estimate for OpenCitations
  was off by ~40x (75,186 actual vs. ~1,900 guessed) because shards
  group by URI-prefix clustering, not a flat per-file cap; the resulting
  OC build is 3.3 GB / 376,000 files despite loading and browsing fast;
  two of SPUK's own overview-page stats (vocabulary counts) don't match
  the figures documented on our site, for a reason not yet root-caused.
- **Confirmed**: content negotiation (`resolver.py`'s underlying
  `resolve()` logic, tested directly — see "Confirmed: content
  negotiation" below) correctly maps an entity URI plus any of four
  `Accept` headers (Turtle, N-Triples, JSON-LD, RDF/XML) or none (HTML)
  to the right real file in the build.
- **Missing / not yet tested**: the `type = "sparql"` graph source — see
  "Open questions" below.

## Setup

```
git clone https://github.com/sbrzt/spuk.git docs/sites/spuk
cd docs/sites/spuk
uv sync
```

Took ~2s (Python 3.11, `uv` 0.10.9). No native/system dependency issues on
Apple Silicon.

## Configuration

A single `config.toml` in the repo root (path is hardcoded in
`src/settings.py`; always run commands from the repo root). Since one
config can't serve two graphs, two copies are kept and swapped in before
each build:

- `config.chad.toml` — CHAD-KG: `graph_source.file_path` = our CHAD-KG
  Turtle file, `output.output_dir = "build_chad"`, `shards.site_url =
  "http://localhost:8000/"`. `[modelling]` left at the repo's defaults
  (CIDOC CRM `label_path`, CRM `controlled_vocabulary_properties`) —
  **these defaults already target CHAD-KG specifically** (see
  Limitations below).
- `config.oc.toml` — OpenCitations subset: `file_path` = our merged
  `oc_subset_8k.nt`, `file_format = "nt"`, `output_dir = "build_oc"`,
  `site_url = "http://localhost:8010/"`, `modelling.label_path =
  ["http://purl.org/dc/terms/title"]`, `controlled_vocabulary_properties
  = []` (citations have no controlled-vocabulary terms).

Before building: `cp config.chad.toml config.toml` (or `config.oc.toml`).

## Build

```
uv run main.py
```

| | CHAD-KG | OpenCitations subset |
|---|---|---|
| Triples / entities | 58,115 / 15,325 | 767,412 / 186,804 |
| Build time | 27s | **5 min 17s** |
| Shards produced | 4,343 | **75,186** |
| Output files | 21,754 | 375,986 |
| Output size | 271 MB | 3.3 GB |

Both builds report the triple/entity counts exactly matching
`docs/data/tools.json` — confirms the source files are loaded correctly.

## Serving

```
python3 -m http.server 8000 -d build_chad   # CHAD-KG
python3 -m http.server 8010 -d build_oc     # OpenCitations subset
```

(`resolver.py`'s content-negotiation logic was tested directly — see
"Confirmed: content negotiation" below.)

Both sites load fast in the browser (overview and entities-list pages
under 1s) despite the very different output sizes above — the file-count
and disk-size difference does not translate into a slow *interface*, only
into a heavy *build/output*.

## Confirmed vs. the pre-build notes

- Prerequisites, `uv sync`, config format and fields, `[graph_source]`
  mechanism, entity-page "Data formats" box (Turtle/N-Triples/JSON-LD/
  RDF/XML per entity), `max_file_mb` download fallback for the query
  page, `dev.sh`/`server.py` 500-entity dev limit (not used for this
  build).
- **Shard count estimate was wrong, by a lot.** The note estimated
  ~1,900 shards for the OC subset (assuming ~100 entities/shard); the
  actual run produced **75,186** shards (median 1 entity/shard, same as
  for CHAD-KG). Shards are grouped by common URI-prefix segments, not by
  a flat entity count, and OpenCitations' citation URIs
  (`oc/index/ci/<id1>-<id2>`) share almost no common prefix beyond `oc/
  index/ci/`, so the algorithm falls back to ~1 entity per file for most
  of the graph. `entities_per_file = 100` only works as a cap where URIs
  already cluster (as in CHAD-KG's `changes/4/aldrovandi/...` space).
- **Vocabulary count mismatch.** SPUK's own overview page reports
  **5** vocabularies for CHAD-KG and **11** for the OC subset, against
  the 3 and 10 documented on the site. Likely a different counting rule
  (e.g. SPUK may count `rdf`/`xsd`-style built-ins or split a vocabulary
  by sub-namespace); not yet root-caused. Worth checking before citing
  either number in the paper.
- Confirmed the demo-data bias noted earlier: `static/data/
  merged_graph_output.ttl`, bundled in the repo and the default in
  `config.toml`, is itself a CHAD-KG export (different line count from
  ours — 85,067 vs. our 73,447 Turtle lines — so possibly an earlier
  version of the same graph). We used our own file in both configs, not
  this bundled one.

## New observations (not in the pre-build notes)

- The entity-page **title** always shows the raw URI, even for CHAD-KG
  entities that do have a `label_path` match (e.g. "Accademia Carrara")
  — the resolved label is only used in the force-graph visualisation and
  in links *to* the entity from elsewhere, not in its own `<h1>`.
- The overview page itself reports two data-quality metrics that may be
  directly useful for scoring: **Understandability** ("21% of entities
  have a display name" for CHAD-KG vs. "6%" for OC — expected, since OC
  citations have no title) and **Completeness** ("N IRIs referred to but
  never described" — 1 for CHAD-KG, 32,878 for OC, i.e. agents/roles
  referenced by citing/cited works but outside the extracted subset).
- `rm -f .spuk-graph.sqlite` before each build avoids any chance of
  reusing a stale index from the other graph; it's recreated every run
  regardless, so this is just a safety habit, not a required step.

## Cross-tool comparison: completeness out of the box vs. extensibility

Of the three tools built so far (SPUK, SAMPO-UI, MELODY), SPUK is the
only one whose *default* configuration (just `graph_source`, pointed at
a file) produces a complete browsing interface: overview statistics,
a searchable/filterable entities list, instance pages with a relations
table and a force-graph visualisation, four downloadable RDF
serialisations per entity, and an in-browser SPARQL query page — with
no facet, view or property declared by hand. SAMPO-UI and MELODY both
start from an empty interface and require every facet, property,
result-table column or chart to be declared explicitly in JSON/SPARQL
before anything is shown at all (see their respective READMEs).

This is a genuine design trade-off, not SPUK being "better": SAMPO-UI's
and MELODY's up-front configuration cost buys a different kind of
result — a curated, narrative or domain-specific interface (a faceted
search tuned to one entity type, a data story with a chosen set of
charts) rather than a generic structural dump of the whole graph. Which
of the two is preferable depends on the project: SPUK's zero-config
completeness is a clear advantage for a user without development
skills or with limited time (directly relevant to criteria 4, 6 and 7);
SAMPO-UI/MELODY's configuration-first model is an advantage when the
interface needs to show something other than the dataset's own
structure.

Also observed, relevant to the same comparison: our SPUK build hit zero
undocumented gotchas (`config.toml`'s inline comments covered everything
needed for both graphs), whereas SAMPO-UI needed three undocumented
fixes and MELODY had two real bugs worked around (see each tool's own
README). This should be weighed against SPUK's own stated maturity:
it is the most recently created of the three (repository history and
the "prototype" wording in its own docs both point to this), and its
only bundled demo dataset is CHAD-KG itself, which suggests it has so
far mainly been exercised against the data it was built for rather than
external graphs in general. The OpenCitations build in this project is
to our knowledge among the first tests of SPUK against a graph outside
its own original development context, which is itself a useful data
point, not only a limitation.

## Limitations to carry into the paper

- **Confirmation bias**: SPUK's own demo dataset is a CHAD-KG export, as
  flagged before the build. Keep this in the paper's limitations.
- README/paper wording: SPUK's documentation still describes the output
  as a prototype with a "one page per entity" model; in practice it
  groups entities into shards by default (median 1, but up to 97–100 in
  denser URI spaces). If the paper says "one page per entity", it should
  be corrected or qualified.
- Software version: `pyproject.toml` names the package "static-site-
  generator" 1.0.0; the archived Zenodo release is v0.1.0. Cite the
  commit (`805384b`) rather than a version number.
- **Author overlap**: one of SPUK's authors is also a co-author of this
  paper. Not a reason to score it differently, but worth stating
  explicitly in the paper's limitations/conflict-of-interest
  disclosure, and a reason to keep this tool's evaluation strictly
  evidence-based (scores and observations tied to what was actually
  run and checked, not to familiarity with the tool).

## The OpenCitations build's weight on criteria 5, 6, 7

Two concrete facts about the OpenCitations build, surfaced while deciding
how far its size and completeness should be allowed to weigh on scoring:

- **3.3 GB / 375,986 files is over GitHub Pages' practical size
  guidance.** GitHub's own documentation recommends keeping a published
  Pages site under roughly 1 GB and warns that larger sites may be
  flagged or rejected; this build is more than 3x that. The site loads
  and browses fast once served (see "Serving" above), so this is a
  **publishing-size** limit, not a runtime-performance one. This bears
  directly on **criterion 5 (Versatility)** — it is exactly the kind of
  "performance degrades" / size limit on the larger graph the scale's
  note already asks to report — and, more indirectly, on **criterion 7
  (Accessibility)**: "a standard laptop and free hosting are enough" (the
  bar for levels 4-5) does not hold for this tool on this graph via
  GitHub Pages specifically, even though building it locally was fast
  and required no code.
- **The "About" page is SPUK's own unfilled sample content, in both
  builds.** `documentation/about.md`, bundled with the repo, is a
  generic "Sample Markdown Test" (a Markdown-syntax demo with a
  Table of Contents, a fake Alice/Bob/Carol table, a code-block example)
  — not a description of either CHAD-KG or OpenCitations. We did not
  write a replacement for either build; this is our own build decision,
  not a SPUK defect, but it means the "About" page in this evaluation's
  **minimal configuration actually built** (per the Views criterion's
  own rule — see `docs/data/criteria.json`) does not describe the
  dataset at all. Relevant to **criterion 6 (Maintenance &
  documentation)** only in the narrow sense that it is evidence of what
  a minimal, un-customised build looks like out of the box, not of
  SPUK's own project documentation (which is unaffected and scored
  separately).

Both facts are reported here so a later scoring pass can decide their
exact weight with the facts in hand, rather than this README silently
picking a score itself.

## Confirmed: content negotiation (`resolver.py`)

`resolver.py`'s own HTTP server (port 8001, redirecting to the static
host on port 8000) could not be kept running long enough end-to-end on
this machine to test real `303` redirects over HTTP, so the underlying
logic was tested directly instead — the same `resolve()` function the
server calls for every request, imported and called straight from a
Python shell against the real CHAD-KG build:

```python
from src.path_resolver import load_plan
from src.purl import resolve, MIME_TYPES
from src.settings import OUTPUT_DIR
load_plan(OUTPUT_DIR)
path = "changes/4/aldrovandi/acr/accademia_carrara/1"
resolve(path, "")                      # -> changes/4/aldrovandi/acr~1.html#accademia_carrara/1
resolve(path, "text/turtle")           # -> changes/4/aldrovandi/acr~1.ttl
resolve(path, "application/n-triples") # -> changes/4/aldrovandi/acr~1.nt
resolve(path, "application/ld+json")   # -> changes/4/aldrovandi/acr~1.jsonld
resolve(path, "application/rdf+xml")   # -> changes/4/aldrovandi/acr~1.xml
```

All five target paths exist as real, substantial files in the build
(1,016,792 / 1,016,790 / 917,597 / 824,146 bytes for Turtle / N-Triples /
JSON-LD / RDF-XML, 3,276,661 bytes for the HTML page) — confirmed with
`wc -c`, not just that the function returns a plausible-looking string.
`resolver.py`'s server code around `resolve()` is a three-line wrapper
(parse the `Accept` header, call `resolve()`, send a `303` with the
result as `Location`), so this is strong evidence for, without being a
literal end-to-end HTTP test of, the **top level (5) of the Linked Data
compliance criterion**: entity URIs would resolve to their page by
default, and content negotiation picks the right RDF serialisation (or
HTML) from the same URI, exactly as the criterion's level 5 requires.

## Open questions / not yet tested

- `resolver.py`'s actual HTTP-level `303` redirects, as opposed to the
  `resolve()` logic directly (see above) — not re-attempted after the
  logic test above already gave a clear answer.
- `type = "sparql"` graph source (querying Fuseki directly instead of a
  file) — not tried, since the pre-build notes already recommended the
  file source for a graph this size, and the file-based build worked.

## Confirmed: query page on the large graph

As predicted, `query.html` on the OC build (dump ~95 MB, over the 20 MB
`max_file_mb` threshold) does **not** load the data client-side; it
shows "This dataset is too large to be queried inside the browser.
Download it and query it with a local SPARQL engine." The CHAD-KG build
(271 MB total output, but a small dump) loads and queries fine in the
browser. SPUK itself is MIT-licensed (shown in the page footer).

## Screenshots

![CHAD-KG entity index — 15,325 of 15,325 entities](screenshots/chad-kg-overview.png)

![CHAD-KG entity page — Accademia Carrara](screenshots/chad-kg-entity.png)

![OpenCitations Index entity index — 186,804 entities](screenshots/oc-index-overview.png)

![OpenCitations Index entity page — a Citation instance](screenshots/oc-index-entity.png)

Each entity page is one `<article>` inside a larger per-document static
HTML file (SPUK groups entities by source document, not one file per
entity) — a relationship graph rendered as inline SVG, full
subject/object statement tables, a formatted citation block with an
access date, and direct download links for the same entity in Turtle,
N-Triples, JSON-LD and RDF/XML. The CHAD-KG entity shown here sits in a
3.3 MB document file (89 co-located entities); the OpenCitations one
sits in an 11 KB document file (a single citation per document), which
is why the CHAD-KG screenshot required scrolling/cropping to isolate
one entity's `<article>` while the OpenCitations one did not.
