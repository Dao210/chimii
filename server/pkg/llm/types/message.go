package types

import "encoding/json"

// ContentBlockType represents a type of content block.
type ContentBlockType string

const (
	ContentBlockText       ContentBlockType = "text"
	ContentBlockToolUse    ContentBlockType = "tool_use"
	ContentBlockToolResult ContentBlockType = "tool_result"
	ContentBlockThinking   ContentBlockType = "thinking"
	ContentBlockImage      ContentBlockType = "image"
)

// ContentBlock represents a block of content in a message.
type ContentBlock struct {
	Type  ContentBlockType       `json:"type"`
	Text  string                 `json:"text,omitempty"`
	ID    string                 `json:"id,omitempty"`
	Name  string                 `json:"name,omitempty"`
	Input map[string]interface{} `json:"input,omitempty"`

	// For tool_result
	ToolUseID string         `json:"tool_use_id,omitempty"`
	Content   []ContentBlock `json:"content,omitempty"`
	IsError   bool           `json:"is_error,omitempty"`

	// For image
	Source *ImageSource `json:"source,omitempty"`

	// For thinking
	Thinking string `json:"thinking,omitempty"`
}

// MarshalJSON customizes JSON serialization per block type.
// Ensures tool_use blocks always include "input" (even if empty).
func (b ContentBlock) MarshalJSON() ([]byte, error) {
	switch b.Type {
	case ContentBlockToolUse:
		input := b.Input
		if input == nil {
			input = map[string]interface{}{}
		}
		return json.Marshal(struct {
			Type  ContentBlockType       `json:"type"`
			ID    string                 `json:"id"`
			Name  string                 `json:"name"`
			Input map[string]interface{} `json:"input"`
		}{b.Type, b.ID, b.Name, input})

	case ContentBlockToolResult:
		m := map[string]interface{}{
			"type":        b.Type,
			"tool_use_id": b.ToolUseID,
		}
		if b.IsError {
			m["is_error"] = true
		}
		if len(b.Content) > 0 {
			m["content"] = b.Content
		}
		return json.Marshal(m)

	case ContentBlockText:
		return json.Marshal(struct {
			Type string `json:"type"`
			Text string `json:"text"`
		}{string(b.Type), b.Text})

	default:
		// Fallback: use a type alias to avoid recursion
		type Alias ContentBlock
		return json.Marshal((*Alias)(&b))
	}
}

// ImageSource represents an inline image.
type ImageSource struct {
	Type      string `json:"type"` // "base64"
	MediaType string `json:"media_type"`
	Data      string `json:"data"`
}

// Usage represents token usage for a message.
type Usage struct {
	InputTokens              int `json:"input_tokens"`
	OutputTokens             int `json:"output_tokens"`
	CacheReadInputTokens     int `json:"cache_read_input_tokens,omitempty"`
	CacheCreationInputTokens int `json:"cache_creation_input_tokens,omitempty"`
}
