package main

import (
	"flag"
	"os"

	"example.com/sixdegrees/internal/api"
	"example.com/sixdegrees/internal/snapshot"
)

func main() {
	file := flag.String("snapshot", "data/graph/graph.jsonl.gz", "graph snapshot")
	f, _ := os.Open(*file)
	snapshot.Read(f)
	api.Serve()
}
