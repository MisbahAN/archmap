package main

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"example.com/shop/internal/store"
)

func listItems(w http.ResponseWriter, r *http.Request) {}

func authMiddleware() gin.HandlerFunc { return nil }

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /items/{id}", listItems)
	http.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {})

	r := gin.Default()
	api := r.Group("/api")
	api.GET("/ping", ping)
	admin := api.Group("/admin", authMiddleware())
	admin.DELETE("/users/:id", store.RemoveUser)
	r.Run()
}

func ping(c *gin.Context) {}
