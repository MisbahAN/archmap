package main

import (
	"example.com/sixdegrees/internal/snapshot"
	"example.com/sixdegrees/internal/wikidata"
)

func main() {
	wikidata.Fetch()
	snapshot.Write(nil)
}
