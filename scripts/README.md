# Extraction scripts

Scripts used to build the second test graph of the IRCDL 2027 paper
*"From Triples to Pages"*: a citation subgraph drawn from
[OpenCitations](https://opencitations.net/) Index and Meta, reduced to a
size usable for testing.

## Requirements

Python 3, standard library only (no extra packages to install). All
commands below are run from this `scripts/` directory.

## Source

Data was pulled from the public SPARQL endpoints of:

- OpenCitations **Index** — `https://sparql.opencitations.net/index`
- OpenCitations **Meta** — `https://sparql.opencitations.net/meta`

Extraction was performed on **2026-12-16**.

## Selection criteria

The public Index endpoint does not expose the citation creation date
(`cito:hasCitationCreationDate`), only `rdf:type`,
`cito:hasCitingEntity` and `cito:hasCitedEntity`. Since in CiTO the
citation creation date is, by definition, the publication date of the
citing entity, the same selection is obtained in two steps instead:

1. From **Meta**, the bibliographic resources whose
   `prism:publicationDate` is a full date (`YYYY-MM-DD`, year-only and
   year-month dates are excluded) equal to **2024-01-15**, taken in
   OMID order.
2. From the **Index**, all citations having one of those resources as
   citing entity — taking citing resources in that same order until at
   least a target number of citations is reached, each citing resource
   kept with its *complete* set of outgoing citations (so the total can
   slightly exceed the target). All triples of each citation entity are
   kept.

For every citing and cited bibliographic resource found this way, its
full Meta description is also fetched: its own triples (title, type,
publication date, ...), identifiers (DOI, etc.), author/editor/publisher
roles together with the agents holding them, and the venue chain (up to
three `frbr:partOf` hops: issue → volume → journal) with their titles.

No provenance is extracted.

## Steps

### 1. Count the citing resources in the date window

```
python3 extract_oc_index_subset.py count 2024-01-15 2024-01-15
```

Queries Meta for the number of bibliographic resources published on
2024-01-15. Result: **7,511** resources.

### 2. Dump the citations from the Index

```
python3 extract_oc_index_subset.py dump 2024-01-15 2024-01-15 oc_index_subset.nt --max 150000
```

Takes the 7,511 citing resources from Meta in OMID order and, in
batches, fetches from the Index all citations where they are the citing
entity, writing them to `oc_index_subset.nt`. Stops once at least
`--max` citations have been collected (default 150000), after
completing the citing resource it stopped on, and prints the last
citing resource included.

### 3. Fetch the Meta metadata of citing and cited resources

```
python3 extract_oc_index_subset.py meta oc_index_subset.nt oc_meta_subset.nt
```

Reads the citing/cited resources out of `oc_index_subset.nt` and fetches
their full Meta description (see "Selection criteria" above) into
`oc_meta_subset.nt`. Progress is written to `oc_meta_subset.nt.progress`
after every batch, so if the command is interrupted, rerunning it
resumes automatically from where it left off. If a batch times out,
rerun with a smaller batch size, e.g. `--batch 50` (default 100).

### 4. Compute statistics of the full subset

```
python3 stats.py oc_index_subset.nt oc_meta_subset.nt
```

Prints distinct triples, citations, distinct bibliographic resources,
how many of them received a title from Meta, and file sizes, for the
graph produced by steps 2–3.

### 5. Reduce the subset locally (no further network queries)

```
python3 reduce_subset.py oc_index_subset.nt oc_meta_subset.nt 8500 oc_index_8k.nt oc_meta_8k.nt
```

Works entirely offline on the two files produced above. Keeps the
citations of the citing resources in OMID order (the same order used
for the extraction) until at least 8,500 citations are reached, each
citing resource with all of its citations, then keeps from the Meta
file only the descriptions reachable from the citing and cited
resources of those citations (identifiers, roles, agents, venues), with
all their triples. Prints the statistics of the reduced files,
including the number of distinct entities.

### 6. Merge into a single graph

```
cat oc_index_8k.nt oc_meta_8k.nt > oc_subset_8k.nt
wc -l oc_subset_8k.nt   # expected: 767412
```

N-Triples is line-based, so the two reduced files are concatenated as-is,
with no conversion; the result, `oc_subset_8k.nt`, is the graph used in
all tests.

## Results

### Full graph (steps 1–4)

- 152,109 citations
- ~11.6 million triples
- ~2.85 million entities
- last citing resource included: `https://w3id.org/oc/meta/br/06310360341`

### Reduced graph (steps 5–6, used in the tests)

- 8,670 citations from 273 citing resources
- 8,921 bibliographic resources
- 767,412 triples (26,010 from the Index + 741,402 from Meta), merged into
  a single 95.4 MB N-Triples file: `oc_subset_8k.nt`
- 186,804 entities
- 19 classes, 18 properties, 10 vocabularies (`rdf` excluded)

## Serving the graphs locally with Fuseki

Some of the compared tools (SAMPO-UI, LD-R, MELODY) query a live SPARQL
endpoint rather than reading RDF files directly. To test them, both
`oc_subset_8k.nt` and the CHAD-KG file are served locally with
[Apache Jena Fuseki](https://jena.apache.org/documentation/fuseki2/)
(`brew install fuseki`, requires a Java runtime).

`--file=FILE` loads the given file into a non-persistent, in-memory
dataset: nothing is written to disk, and the data must be reloaded by
restarting the server. Run each dataset on its own port:

```
fuseki-server --file=oc_subset_8k.nt --port=3031 /oc-index
fuseki-server --file=<path-to-chad-kg>.ttl --port=3030 /chad-kg
```

The SPARQL endpoints are then at `http://localhost:3031/oc-index/sparql`
and `http://localhost:3030/chad-kg/sparql`. To check that a graph loaded
correctly, compare its triple count against the figures above or in
`docs/data/tools.json`:

```
curl -H "Accept: application/sparql-results+json" \
  --data-urlencode "query=SELECT (COUNT(*) AS ?n) WHERE { ?s ?p ?o }" \
  http://localhost:3031/oc-index/sparql
```

If Fuseki reports a dataset left over from an earlier run (an
`DataAccessPointRegistry` warning on startup, or an unexpected extra
path in the log), it is picking up a stale assembler configuration from
a previous session, stored under `$(brew --prefix)/var/fuseki/configuration/`;
remove the file for the old dataset there to start clean.

## Data

The `.nt` files produced by these scripts (full and reduced graphs) are
archived on Zenodo: **DOI: TODO**.
