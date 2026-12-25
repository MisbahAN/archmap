package main

import (
	"flag"

	"example.com/sixdegrees/internal/snapshot"
	"example.com/sixdegrees/internal/wikidata"
)

func main() {
	out := flag.String("out", "data/graph/graph.jsonl.gz", "snapshot file to write")
	wikidata.Fetch()
	snapshot.Write(out)
}
