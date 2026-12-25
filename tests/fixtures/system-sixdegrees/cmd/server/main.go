package main

import (
	"example.com/sixdegrees/internal/api"
	"example.com/sixdegrees/internal/snapshot"
)

func main() {
	snapshot.Read()
	api.Serve()
}
