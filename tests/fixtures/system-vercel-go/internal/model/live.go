package model

import (
	"context"

	"example.com/once/internal/ledger"
	"github.com/anthropics/anthropic-sdk-go/v2"
)

func Ask(ctx context.Context) { _ = anthropic.NewClient(); ledger.Open(ctx) }
