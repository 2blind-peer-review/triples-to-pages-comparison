# Jekyll RDF — build notes

Local-only notes for building Jekyll RDF against both test graphs. This
folder and the two sibling site directories it uses
(`docs/sites/jekyll-rdf-site/`, `docs/sites/jekyll-rdf-site-oc/`) are
excluded from git and never published by GitHub Pages.

Repo: https://github.com/AKSW/jekyll-rdf — `develop`/`main` (identical
HEAD), commit `5b5de3f` (2025-06-30), matching gem release `4.2.4`.

## Summary: what was simple / complex / missing

- **Simple**: no SPARQL endpoint, no server, no write access anywhere —
  it is a Jekyll plugin that reads a local RDF file and renders static
  HTML, templated with Liquid. Writing the CHAD-KG templates (a default
  entity layout plus an overview index using the bundled `sparql_query`
  Liquid filter) took one pass, with no undocumented gotchas once the
  Ruby/gem setup was sorted out.
- **Complex**: getting a working Ruby/gem environment at all (system
  Ruby was too old; the current jekyll-rdf release conflicts with a
  dependency's default version unless pinned through Bundler — both
  one-time setup issues, not usage issues). The dominant finding,
  however, is **time**: Jekyll RDF took 40 minutes to build CHAD-KG
  (15,325 entities) and did not finish rendering even a ~1,000-entity
  *subset* of the OpenCitations graph after 39 minutes — see
  "Versatility: the OpenCitations build was stopped" below for the
  measured cause.
- **Missing / not yet verified**: the full OpenCitations build was
  deliberately not attempted (see below). Content negotiation,
  production deployment and GitHub Pages' own Jekyll build (vs. local
  `jekyll build`) were not tested either.

## Setup

System Ruby was `2.6.10` (End-of-Life since 2022), bundled with macOS.
A `gem install jekyll` attempt with it ran for several minutes without
finishing and was abandoned. Installed a current Ruby instead:

```
brew install ruby
export PATH="/opt/homebrew/opt/ruby/bin:/opt/homebrew/lib/ruby/gems/4.0.0/bin:$PATH"
```

A plain `gem install jekyll jekyll-rdf` then failed with:

```
Gem::ConflictError: Unable to activate jekyll-rdf-4.2.4, because
logger-1.7.0 conflicts with logger (~> 1.5.0)
```

`jekyll-rdf`'s dependency on `logger ~> 1.5.0` conflicts with a newer
`logger` already available in this Ruby/Jekyll install. **Workaround**:
a dedicated `Gemfile` plus `bundle install`/`bundle exec jekyll build`,
which lets Bundler resolve a mutually compatible set of versions
instead of activating whatever is latest:

```ruby
source "https://rubygems.org"
gem "jekyll", "~> 4.4"
gem "jekyll-rdf", "~> 4.2"
gem "logger", "~> 1.5.0"
```

No example/demo Jekyll site ships in the gem's repository (only small,
single-feature fixtures under `test/cases/`, used for its own test
suite); the site here (`_config.yml`, one `_layouts/default.html`, one
`_includes/statements_table.html`, and an `index.html` using the
`sparql_query` filter for an overview) was written from scratch, using
the README's own code samples as a basis rather than an adaptable
starter config.

## Maintenance status (from the project's own README)

The repository's README opens with:

> These is not a lot happening here. Further development will happen
> at: Jinja RDF, MkRdf, and kisumu.

MkRdf is described there as covering the same use case with MkDocs and
Jinja instead of Jekyll and Liquid. This is a direct, first-party
statement that the tool is in maintenance mode with its own authors
directing new work elsewhere — relevant on its own terms, independent
of the performance findings below.

## CHAD-KG: build result

```
_config.yml:
  jekyll_rdf:
    path: "_data/chad-kg.ttl"
    default_template: "default"
    restriction: "subjects"
```

```
bundle exec jekyll build
...
done in 2400.225 seconds.

real    40m10.312s
user    30m55.582s
sys     3m20.339s
```

- 15,325 entity pages + 1 index = 15,326 files, 63 MB total output.
- Peak RAM: ~440 MB (on an 8 GB machine) — not a limiting factor here.
- Verified in-browser: the overview index (triple/subject/class counts,
  a full class table, a sample entity list) and an entity page
  (`Accademia Carrara`) both render correctly, with the label resolved
  through the two-hop `crm:P1_is_identified_by`/`crm:P190_has_symbolic_content`
  path (chaining two `rdf_property` filters) and complete
  subject/object statement tables.
- **Local-preview-only path quirk**: entity pages are written under
  `_site/rdfsites/https/w3id.org/...` rather than at the site root.
  This is documented, expected behaviour — "RDF resources whose IRIs
  don't start with the configured Jekyll `url`/`baseurl` (resp.
  `baseiri`) are rendered to `_site/rdfsites/…`" — and happened because
  `baseiri` was left at the placeholder `localhost:4000` rather than
  set to CHAD-KG's real namespace (`https://w3id.org/changes/4/aldrovandi/`).
  Not a jekyll-rdf bug; setting `baseiri` correctly would place pages
  at the site root, as intended for an actual GitHub Pages deployment.
  Also noticed in passing: a plain `python3 -m http.server` does not
  resolve the extensionless URLs jekyll-rdf's `page_url` returns
  (`/resource` vs. the actual `/resource.html` file) — GitHub Pages
  does this resolution itself, so this only affects ad hoc local
  previews, not the intended deployment target.

## Versatility: the OpenCitations build was stopped

Per the agreed procedure: run CHAD-KG first, then test OpenCitations on
a restriction to roughly 1,000 entities (via `restriction_file`,
loading the full 767,412-triple merged graph but rendering only the
first 1,000 distinct subject IRIs) before committing to a full build.

```
_config.yml:
  jekyll_rdf:
    path: "_data/oc-subset.nt"
    default_template: "default"
    restriction_file: "_data/restriction.txt"   # 1,000 subject IRIs
```

Result: after **39 minutes**, the process had not written a single
output file (still in Jekyll's in-memory render phase; Jekyll writes
all output at the end of a build, so zero files during rendering is
expected behaviour, not a hang) and had not finished rendering the
1,000-entity subset. RAM stayed low throughout (~190 MB after loading
the graph, ~680 MB at the 39-minute mark) — memory was never close to
saturating on this 8 GB machine. The build was terminated at that
point, per the stop condition ("if the estimate is many hours, stop").

**Lower-bound extrapolation**: 39 minutes for *at most* 1,000 entities
is already ≥2.34 s/entity (the true per-entity time is higher, since
the subset was not yet complete). Scaled to the full OpenCitations
subset's 186,804 entities, that is **at least ~121 hours (5 days)** —
compare to CHAD-KG's measured ~0.157 s/entity (2400.225 s / 15,325),
roughly 15x faster per entity despite CHAD-KG not being a smaller
restricted subset but its *complete* graph.

**Why the gap is this large, not just "OC has more entities"**: the
`SIGTERM` stack trace captured at termination shows the process was
inside `Jekyll::JekyllRdf::Drops::RdfResource#statements_as_subject` →
`SPARQL::Client#query` → `SPARQL::Grammar::Parser#parse`, i.e.
**jekyll-rdf builds and re-parses a full SPARQL query string, through
the `sparql` gem's EBNF/PEG grammar parser, on every single call to
`statements_as_subject`/`statements_as_object`**, rather than doing a
direct indexed lookup against the loaded graph. The cost of this is
tied to the *total* size of the loaded repository (767,412 triples for
OpenCitations vs. 58,115 for CHAD-KG), not to how many pages are being
rendered — which is why restricting the render target to ~1,000
entities did not bring OpenCitations anywhere close to CHAD-KG's build
time. This is a plausible, falsifiable explanation grounded in a real
stack trace, not a guess; it was not chased further (e.g. by profiling)
since the stop condition had already been met.

This result — not a score — is the concrete data point for the
Versatility criterion: Jekyll RDF handled the small, richly-modelled
graph without issue, and did not complete even a small restricted
subset of the larger, structurally simpler graph in a practical amount
of time.

## Open questions / not yet tested

- The full OpenCitations build was not attempted, for the reasons
  above.
- Whether per-entity cost could be reduced by restructuring templates
  to request `statements_as_subject`/`statements_as_object` fewer times
  per page (e.g. caching the result in a Liquid variable once per page
  instead of calling it twice, as this site's own layout does) was not
  tested — plausible based on the stack trace, but unverified, and
  would not change the fundamental per-call parsing cost.
- Content negotiation / dereferenceable serialisations per entity
  (relevant to the Linked Data compliance criterion) were not
  evaluated.
- `jekyll serve` (live reload) and an actual GitHub Pages deployment
  (as opposed to local `jekyll build`) were not tried.
