# triples-to-pages-comparison

Comparing web interface generators for small and medium research knowledge graphs (IRCDL 2027).

This repository contains the supporting materials for the paper *From Triples to Pages: Comparing Web Interface Generators for Small and Medium Semantic Research Graphs*, submitted to IRCDL 2027.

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

- **CHAD-KG**: the knowledge graph of the Ulisse Aldrovandi exhibition *The Other Renaissance*, modelled with CIDOC-CRM, CRMdig and LRMoo [reference withheld for double-blind review].
- **OpenCitations Index subset**: 8,670 citations and the OpenCitations Meta descriptions of the resources involved. It is structurally simpler than CHAD-KG and about an order of magnitude larger.

## Reproducing the OpenCitations subset

The subset is not stored in this repository: it can be regenerated from the public OpenCitations SPARQL endpoints with the scripts in [`scripts/`](scripts/), which also documents the commands and their order. The subset used in the paper was extracted on 16 December 2026. Since OpenCitations is continuously updated, a later extraction may yield slightly different figures.

## Evaluation criteria

Each tool is evaluated on both graphs against seven criteria:

1. Whether the graph must be kept online (live SPARQL endpoint vs static files)
2. Graph visualisation and other views (faceted search, maps, timelines, tables)
3. Linked Data compliance (dereferenceable URIs, content negotiation, RDF serialisations)
4. Extensibility and the effort needed to add a view
5. Versatility across the two graphs
6. Maintenance, documentation and ease of use for experts
7. Accessibility for users without web development skills

## Repository structure

```
scripts/      Scripts to extract and reduce the OpenCitations Index subset
[configs/]    [Configuration files used for each tool]
[docs/]       [Comparison page with screenshots of the generated sites]
```

The generated sites are currently run locally. The comparison page shows screenshots of each tool's output on both graphs.

## Licence

See [LICENSE](LICENSE).
