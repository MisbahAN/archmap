package wikidata

import "net/http"

const DefaultEndpoint = "https://query.wikidata.org/sparql"

func Fetch() { http.Post(DefaultEndpoint, "application/x-www-form-urlencoded", nil) }
