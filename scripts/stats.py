#!/usr/bin/env python3
"""Statistics of the extracted subset.

Usage: python3 stats.py oc_index_subset.nt [oc_meta_subset.nt]
Prints distinct triples, citations, distinct bibliographic resources, how many of them
received a title from Meta, and file sizes.
"""
import os, sys
CITO = "<http://purl.org/spar/cito/"
TITLE = "<http://purl.org/dc/terms/title>"

def triples(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                s, p, o = line.split(" ", 2)
                yield line, s, p, o.rstrip(" .")

index, meta = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else None)
seen, cits, brs = set(), set(), set()
for line, s, p, o in triples(index):
    seen.add(line); cits.add(s)
    if p in (CITO + "hasCitingEntity>", CITO + "hasCitedEntity>"):
        brs.add(o)
print(f"Index file: {os.path.getsize(index)/1e6:.1f} MB, {len(seen)} distinct triples")
print(f"citations: {len(cits)}")
print(f"distinct bibliographic resources (citing + cited): {len(brs)}")
if meta:
    mseen, titled = set(), set()
    for line, s, p, o in triples(meta):
        mseen.add(line)
        if p == TITLE and s in brs:
            titled.add(s)
    print(f"Meta file: {os.path.getsize(meta)/1e6:.1f} MB, {len(mseen)} distinct triples")
    print(f"resources with a title in Meta: {len(titled)} of {len(brs)}")
    print(f"total distinct triples: {len(seen | mseen)}")
