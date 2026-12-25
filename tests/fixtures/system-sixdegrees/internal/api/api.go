package api

import "net/http"

func Serve() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/search", handleSearch)
	mux.HandleFunc("GET /api/ws", handleWS)
	http.ListenAndServe(":8080", mux)
}

func entityURL(id string) string { return "https://www.wikidata.org/wiki/" + id }

func handleSearch(w http.ResponseWriter, r *http.Request) {}
func handleWS(w http.ResponseWriter, r *http.Request)     {}
