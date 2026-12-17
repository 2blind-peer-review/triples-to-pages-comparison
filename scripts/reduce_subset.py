#!/usr/bin/env python3
"""Reduce the extracted OpenCitations subset locally (no network).

Usage:
  python3 reduce_subset.py oc_index_subset.nt oc_meta_subset.nt 10000 small_index.nt small_meta.nt

Keeps the citations of the citing resources taken in OMID order (the same order used for the
extraction) until at least N citations are reached, each citing resource with all its
citations. Then keeps from the Meta file only the descriptions reachable from the citing and
cited resources of those citations (identifiers, roles, agents, venues), with all their triples.
Prints the statistics of the reduced files, including the number of distinct entities.
"""
import os, sys
from collections import defaultdict

CITO = "<http://purl.org/spar/cito/"
LINKS = {"<http://purl.org/spar/datacite/hasIdentifier>",
         "<http://purl.org/spar/pro/isDocumentContextFor>",
         "<http://purl.org/spar/pro/isHeldBy>",
         "<http://purl.org/vocab/frbr/core#partOf>"}

def triples(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                s, p, o = line.split(" ", 2)
                yield line, s, p, o.rstrip(" .\n")

index_in, meta_in, n, index_out, meta_out = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5]

# 1. citations grouped by citing resource
citing_of = {}
by_citing = defaultdict(set)
for _, s, p, o in triples(index_in):
    if p == CITO + "hasCitingEntity>":
        citing_of[s] = o; by_citing[o].add(s)
keep_cits = set()
for br in sorted(by_citing, key=lambda u: int(u.rsplit("/", 1)[1].rstrip(">"))):
    keep_cits |= by_citing[br]
    if len(keep_cits) >= n:
        break

# 2. write reduced Index file, collect involved resources
reach, seen = set(), set()
with open(index_out, "w", encoding="utf-8") as f:
    for line, s, p, o in triples(index_in):
        if s in keep_cits and line not in seen:
            seen.add(line); f.write(line)
            if p in (CITO + "hasCitingEntity>", CITO + "hasCitedEntity>"):
                reach.add(o)
brs = len(reach)

# 3. closure over Meta links (a few passes over the Meta file)
while True:
    before = len(reach)
    for _, s, p, o in triples(meta_in):
        if p in LINKS and s in reach:
            reach.add(o)
    print(f"  closure pass: {len(reach)} entities", file=sys.stderr)
    if len(reach) == before:
        break

# 4. write reduced Meta file
mseen, subjects = set(), set()
with open(meta_out, "w", encoding="utf-8") as f:
    for line, s, p, o in triples(meta_in):
        if s in reach and line not in mseen:
            mseen.add(line); subjects.add(s); f.write(line)

print(f"citations: {len(keep_cits)}  (citing resources: {len({citing_of[c] for c in keep_cits})})")
print(f"Index: {len(seen)} triples, {os.path.getsize(index_out)/1e6:.1f} MB")
print(f"distinct bibliographic resources (citing + cited): {brs}")
print(f"Meta: {len(mseen)} triples, {os.path.getsize(meta_out)/1e6:.1f} MB, {len(subjects)} entities")
print(f"total entities with a page (citations + Meta subjects): {len(keep_cits) + len(subjects)}")
