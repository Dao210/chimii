package llm

import (
	"testing"

	"github.com/chimii-ai/chimii/server/pkg/llm/types"
)

func TestEstimatedCostRequiresExactPrices(t *testing.T) {
	p := parsePrices(`{"test":{"input":2,"output":8}}`)
	u := types.Usage{InputTokens: 1000, OutputTokens: 100}
	if v, ok := p.estimate("test", u); !ok || v != 0.0028 {
		t.Fatal(v, ok)
	}
	if _, ok := p.estimate("other", u); ok {
		t.Fatal("unknown model")
	}
	u.CacheReadInputTokens = 3
	if _, ok := p.estimate("test", u); ok {
		t.Fatal("missing cache rate")
	}
}
