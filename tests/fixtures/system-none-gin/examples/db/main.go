package main

import (
	"github.com/redis/go-redis/v9"
	"go.mongodb.org/mongo-driver/mongo"
)

var _ = redis.NewClient
var _ = mongo.Connect
