package handler

import (
	"net/http"

	"example.com/once/internal/model"
)

func Handler(w http.ResponseWriter, r *http.Request) { model.Ask(r.Context()) }
