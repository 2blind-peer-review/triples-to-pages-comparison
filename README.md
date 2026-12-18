# triples-to-pages-comparison

Comparing web interface generators for small and medium research knowledge graphs (IRCDL 2027).

This repository contains the supporting materials for the paper *From Triples to Pages: Comparing Web Interface Generators for Small and Medium Semantic Research Graphs*, submitted to IRCDL 2027.

**[View the project website →](https://2blind-peer-review.github.io/triples-to-pages-comparison/)**

## Purpose

Many research projects produce knowledge graphs as part of their outputs, but keeping a SPARQL endpoint online once funding ends is rarely sustainable. This project compares tools that turn such graphs into browsable web interfaces, preferably static websites that can be published with minimal infrastructure. The focus is on small and medium-scale graphs, not on large triplestores.

The study builds on a previous literature review of tools for building portals and web interfaces over triplestore-based content [reference withheld for double-blind review].

## Tools compared

| Tool | Output |
|---|---|
| [SPUK](https://github.com/sbrzt/spuk) | Static site |
| [Jekyll RDF](https://github.com/AKSW/jekyll-rdf) | Static site |
| [SAMPO-UI](https://github.com/SemanticComputing/sampo-ui) | Dynamic, requires a SPARQL endpoint |
| [LD-R](https://github.com/ali1k/ld-r) | Dynamic, requires a SPARQL endpoint |
| [MELODY](https://github.com/polifonia-project/dashboard) | Data stories exported as HTML, queries a SPARQL endpoint |

## Test graphs

| Statistic | CHAD-KG | OpenCitations Index (subset) |
|---|---|---|
| Triples | 58,115 | 767,412 |
| Distinct subjects | 15,325 | 186,804 |
| Classes | 21 | 19 |
| Properties | 39 | 18 |
| Vocabularies | 3 | 10 |

- **CHAD-KG**: the knowledge graph of the Ulisse Aldrovandi exhibition *The Other Renaissance*, modelled with CIDOC-CRM, CRMdig and LRMoo [reference withheld for double-blind review].
- **OpenCitations Index subset**: 8,670 citations and the OpenCitations Meta descriptions of the resources involved. It is structurally simpler than CHAD-KG and about an order of magnitude larger.

## Reproducing the OpenCitations subset

The subset is not stored in this repository: it can be regenerated from the public OpenCitations SPARQL endpoints with the scripts in [`scripts/`](scripts/), which also documents the commands and their order. The subset used in the paper was extracted on 16 December 2026. Since OpenCitations is continuously updated, a later extraction may yield slightly different figures.

## Evaluation criteria

Each tool is evaluated on both graphs against seven criteria, each scored 0–5. Each tool is scored on the configuration actually built for this study, kept minimal and comparable in effort across tools, not on the most the tool could do; capabilities that exist but were not built are reported in the observations, not scored.

1. **Endpoint independence** — can the site be published and used without a live SPARQL endpoint?
2. **Visualisation & other views** — which view types (entity pages, lists or tables, faceted search, graph view, maps, timelines, charts, statistics, query page) are readable and usable on each test graph? A view counts only if, on the tested graph with the built configuration, its main identifying text is a label or title rather than a full IRI, its values are complete and not misleading, and it loads in usable time; navigation pages (home, perspective picker) are not views.
3. **Linked Data compliance** — dereferenceable URIs, content negotiation, RDF serialisations per entity. This is the technical sense of the FAIR principle "Accessible" (data retrievable via a standardised protocol); not to be confused with criterion 7, a different axis.
4. **Extensibility** — mechanism (templates, components, plugins) and effort needed to add a new view.
5. **Versatility** — how the tool handles graphs of different size and data-model complexity.
6. **Maintenance & documentation** — can a technically skilled user fully understand, use and maintain the tool?
7. **Accessibility for non-developers** — can someone without programming skills publish a site with the tool? This is accessibility for non-expert users, not the FAIR principle "Accessible" (criterion 3 covers that technical sense). Each level adds one requirement (code, then further technical requirements such as SPARQL queries or a heavy runtime stack, then configuration and the command line alone, then a beginner guide, then no command line at all); SPARQL endpoint dependency is scored under criterion 1 only, not here.

The full 0–5 rubric for each criterion is published on the [project website](#project-website) (`docs/data/criteria.json`), not duplicated here.

## Project website

A single-page static site presenting the paper, the test graphs, the evaluation criteria and the tool-by-tool comparison is published via GitHub Pages from [`docs/`](docs/). Once Pages is enabled for this repository (Settings → Pages → branch `main`, folder `/docs`), it is served at `https://2blind-peer-review.github.io/triples-to-pages-comparison/`.

The page is data-driven: scores, observations and screenshots live in `docs/data/tools.json`, the seven criteria and their 0–5 rubrics in `docs/data/criteria.json`, and the test-graph build notes in `docs/data/datasets.json`, kept separate from the HTML/CSS/JS. As of now, all seven rubrics are filled in; per-tool scores, observations and screenshots are still placeholders (`TBD`) to be completed before submission. The site contains no author names, affiliations or links to Zenodo, to preserve double-blind review.

To preview it locally: `cd docs && python3 -m http.server 8000`, then open `http://localhost:8000` (opening `index.html` directly via `file://` will not work, since the page fetches the JSON data files).

## Repository structure

```
scripts/      Scripts to extract and reduce the OpenCitations Index subset
docs/         Project website (GitHub Pages): paper summary, evaluation criteria, tool comparison
[configs/]    [Configuration files used for each tool]
```

The generated sites (one per tool, per test graph) are built and run locally under `docs/sites/<tool>/` (`spuk/`, `jekyll-rdf/`, `sampo-ui/`, `ld-r/`, `melody/`), which is excluded from version control and never published by GitHub Pages; their screenshots and scores are added to `docs/data/tools.json` as the evaluation proceeds.

## Licence

See [LICENSE](LICENSE).
