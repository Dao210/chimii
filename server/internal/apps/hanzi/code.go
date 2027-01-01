package hanzi

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"unicode"
)

// CodeHash uses the same canonical form as the offline issuance list.
func CodeHash(code string) (string, bool) {
	code = strings.Map(func(r rune) rune {
		if r == '-' || unicode.IsSpace(r) {
			return -1
		}
		return unicode.ToUpper(r)
	}, code)
	if len(code) != 22 || !strings.HasPrefix(code, "QM") {
		return "", false
	}
	for _, r := range code[2:] {
		if !strings.ContainsRune("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", r) {
			return "", false
		}
	}
	sum := sha256.Sum256([]byte(code))
	return hex.EncodeToString(sum[:]), true
}
