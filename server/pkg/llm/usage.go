package llm

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/chimii-ai/chimii/server/pkg/llm/types"
)

type appKey struct{}

func ForApp(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, appKey{}, id)
}

// USD per million tokens, keyed by the exact provider model. Unknown prices
// are omitted rather than billing an unconfigured model at zero.
type prices map[string]struct {
	Input  *float64 `json:"input"`
	Output *float64 `json:"output"`
	Read   *float64 `json:"cache_read"`
	Write  *float64 `json:"cache_write"`
}

func parsePrices(raw string) prices {
	if raw == "" {
		return nil
	}
	var rates prices
	if json.Unmarshal([]byte(raw), &rates) != nil {
		slog.Warn("llm: invalid model pricing configuration")
		return nil
	}
	return rates
}
func (p prices) estimate(model string, u types.Usage) (float64, bool) {
	rates, ok := p[model]
	if !ok {
		return 0, false
	}
	total := 0.0
	for i, n := range []int{u.InputTokens, u.OutputTokens, u.CacheReadInputTokens, u.CacheCreationInputTokens} {
		if n == 0 {
			continue
		}
		price := []*float64{rates.Input, rates.Output, rates.Read, rates.Write}[i]
		if price == nil || *price < 0 || n < 0 {
			return 0, false
		}
		total += float64(n) * *price
	}
	return total / 1e6, true
}

func (c *Client) record(ctx context.Context, model string, u *types.Usage, elapsed time.Duration, failed bool) {
	app, _ := ctx.Value(appKey{}).(string)
	attrs := []any{"app", app, "model", model, "elapsed_ms", elapsed.Milliseconds(), "failed", failed}
	if u != nil {
		attrs = append(attrs, "input_tokens", u.InputTokens, "output_tokens", u.OutputTokens, "cache_read_tokens", u.CacheReadInputTokens, "cache_write_tokens", u.CacheCreationInputTokens)
		if cost, ok := c.prices.estimate(model, *u); ok {
			attrs = append(attrs, "estimated_usd", cost)
		}
	}
	slog.Info("llm: call", attrs...)
}
