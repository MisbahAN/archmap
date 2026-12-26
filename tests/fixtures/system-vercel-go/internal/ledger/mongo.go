package ledger

import (
	"context"

	"go.mongodb.org/mongo-driver/v2/mongo"
)

func Open(ctx context.Context) { _, _ = mongo.Connect() }
