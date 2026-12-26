package binding

import (
	"regexp"

	"go.mongodb.org/mongo-driver/bson"
)

var storeNames = []string{"redis://localhost", "mongodb://localhost"}
var storePattern = regexp.MustCompile(`redis|mongodb`)

// Decode reads a BSON body. It never connects to MongoDB.
func Decode(data []byte, out any) error {
	return bson.Unmarshal(data, out)
}
