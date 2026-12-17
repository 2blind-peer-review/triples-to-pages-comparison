#!/usr/bin/env python3
"""Extract a date-bounded subset of the OpenCitations Index as N-Triples.

Usage:
  python3 extract_oc_index_subset.py count 2024-01-15 2024-01-15
  python3 extract_oc_index_subset.py dump  2024-01-15 2024-01-15 oc_index_subset.nt [--max 150000]
  python3 extract_oc_index_subset.py meta  oc_index_subset.nt oc_meta_subset.nt [--batch 100]

Selection. The public Index endpoint exposes only rdf:type, cito:hasCitingEntity and
cito:hasCitedEntity for each citation, not cito:hasCitationCreationDate. Since in CiTO the
citation creation date is the publication date of the citing entity, the subset is drawn
equivalently in two steps:
  1. from OpenCitations Meta, the bibliographic resources whose prism:publicationDate is a
     full date (YYYY-MM-DD) in [start, end] (year-only and year-month dates are excluded),
     in OMID order;
  2. from the Index, all citations having one of those resources as citing entity, taking
     citing resources in batches until at least --max citations are reached. Each included
     citing resource keeps its complete set of outgoing citations, so the total can slightly
     exceed --max.
All triples of each selected citation entity are kept. No provenance is extracted.
The meta step fetches, from OpenCitations Meta, the description of every citing and cited
bibliographic resource: its own triples (title, type, publication date, ...), identifiers
(DOI etc.), author/editor/publisher roles with the agents holding them, and the venue chain
(up to three frbr:partOf hops: issue/volume/journal) with titles. It is resumable: rerun the same command after an interruption.
"""
import os, sys, time, urllib.parse, urllib.request

ENDPOINT = "https://sparql.opencitations.net/index"
META_ENDPOINT = "https://sparql.opencitations.net/meta"
PREFIXES = ("PREFIX cito: <http://purl.org/spar/cito/>\n"
            "PREFIX prism: <http://prismstandard.org/namespaces/basic/2.0/>\n")
DATE_FILTER = ('?br prism:publicationDate ?d . '
               'FILTER(STRLEN(STR(?d)) = 10 && STR(?d) >= "{s}" && STR(?d) <= "{e}")')

def run(query, accept, endpoint=ENDPOINT):
    data = urllib.parse.urlencode({"query": query}).encode()
    for attempt in range(5):
        try:
            req = urllib.request.Request(endpoint, data=data, headers={"Accept": accept})
            with urllib.request.urlopen(req, timeout=300) as r:
                return r.read().decode("utf-8")
        except Exception as ex:
            print(f"  retry {attempt+1}: {ex}", file=sys.stderr)
            time.sleep(10 * (attempt + 1))
    raise SystemExit("endpoint keeps failing; try a narrower window or the REST API")

def count(s, e):
    q = PREFIXES + "SELECT (COUNT(DISTINCT ?br) AS ?n) WHERE { " + DATE_FILTER.format(s=s, e=e) + " }"
    n = run(q, "text/csv", META_ENDPOINT).strip().splitlines()[-1]
    print(f"{n} resources published in the window (each cites ~20-30 others on average)")

def citing_resources(s, e, page=10000):
    brs, offset = [], 0
    while True:
        q = (PREFIXES + "SELECT DISTINCT ?br WHERE { " + DATE_FILTER.format(s=s, e=e)
             + f" }} ORDER BY ?br LIMIT {page} OFFSET {offset}")
        rows = run(q, "text/csv", META_ENDPOINT).strip().splitlines()[1:]
        brs += ["<" + r.strip().strip('"') + ">" for r in rows if r.strip()]
        print(f"  Meta: {len(brs)} resources in window", file=sys.stderr)
        if len(rows) < page:
            return brs
        offset += page

def dump(s, e, out, maximum, batch=200):
    brs = citing_resources(s, e)
    seen = 0
    with open(out, "w", encoding="utf-8") as f:
        for i in range(0, len(brs), batch):
            q = (PREFIXES + "CONSTRUCT { ?c ?p ?o } WHERE { VALUES ?br { " + " ".join(brs[i:i + batch])
                 + " } ?c cito:hasCitingEntity ?br . ?c ?p ?o }")
            lines = [l for l in run(q, "application/n-triples").splitlines() if l.strip()]
            if lines:
                f.write("\n".join(lines) + "\n"); f.flush()
            seen += len({l.split(" ", 1)[0] for l in lines})
            print(f"  Index: {min(i + batch, len(brs))}/{len(brs)} citing resources, {seen} citations", file=sys.stderr)
            if seen >= maximum:
                print(f"last citing resource included: {brs[min(i + batch, len(brs)) - 1]}")
                break
    print(f"done: {seen} citations -> {out}")
    if seen < maximum:
        print("fewer than --max: widen the date window and rerun")

META_QUERY = """PREFIX datacite: <http://purl.org/spar/datacite/>
PREFIX pro: <http://purl.org/spar/pro/>
PREFIX frbr: <http://purl.org/vocab/frbr/core#>
CONSTRUCT {
  ?br ?p ?o . ?id ?ip ?io . ?ar ?ap ?ao . ?ra ?rp ?ro . ?v ?vp ?vo .
} WHERE {
  { VALUES ?br { %(v)s } ?br ?p ?o }
  UNION { VALUES ?br { %(v)s } ?br datacite:hasIdentifier ?id . ?id ?ip ?io }
  UNION { VALUES ?br { %(v)s } ?br pro:isDocumentContextFor ?ar . ?ar ?ap ?ao }
  UNION { VALUES ?br { %(v)s } ?br pro:isDocumentContextFor ?ar0 . ?ar0 pro:isHeldBy ?ra . ?ra ?rp ?ro }
  UNION { VALUES ?br { %(v)s } ?br frbr:partOf ?v . ?v ?vp ?vo }
  UNION { VALUES ?br { %(v)s } ?br frbr:partOf ?v1 . ?v1 frbr:partOf ?v . ?v ?vp ?vo }
  UNION { VALUES ?br { %(v)s } ?br frbr:partOf ?v1 . ?v1 frbr:partOf ?v2 . ?v2 frbr:partOf ?v . ?v ?vp ?vo }
}"""

def meta(index_nt, out, batch):
    CITING = "<http://purl.org/spar/cito/hasCitingEntity>"
    CITED = "<http://purl.org/spar/cito/hasCitedEntity>"
    brs = set()
    for line in open(index_nt, encoding="utf-8"):
        parts = line.split(" ", 2)
        if len(parts) == 3 and parts[1] in (CITING, CITED):
            brs.add(parts[2].rstrip(" .\n"))
    brs = sorted(brs)
    done_file = out + ".progress"
    done = int(open(done_file).read()) if os.path.exists(done_file) else 0
    print(f"{len(brs)} bibliographic resources, resuming from {done}", file=sys.stderr)
    with open(out, "a", encoding="utf-8") as f:
        for i in range(done, len(brs), batch):
            t0 = time.time()
            nt = run(META_QUERY % {"v": " ".join(brs[i:i + batch])}, "application/n-triples", META_ENDPOINT)
            lines = [l for l in nt.splitlines() if l.strip()]
            if lines:
                f.write("\n".join(lines) + "\n"); f.flush()
            open(done_file, "w").write(str(i + batch))
            print(f"  {min(i + batch, len(brs))}/{len(brs)} ({time.time() - t0:.1f}s)", file=sys.stderr)
    print(f"done -> {out} (duplicate triples are possible; stats.py counts distinct ones)")

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "count":
        count(a[1], a[2])
    elif a[0] == "meta":
        meta(a[1], a[2], int(a[a.index("--batch") + 1]) if "--batch" in a else 100)
    else:
        mx = int(a[a.index("--max") + 1]) if "--max" in a else 150000
        dump(a[1], a[2], a[3], mx)
