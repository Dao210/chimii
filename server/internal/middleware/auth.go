package middleware

import (
	"context"
	"log/slog"
	"net/http"
	"strings"

	"github.com/chimii-ai/chimii/server/internal/auth"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func uuidToString(u pgtype.UUID) string { return util.UUIDToString(u) }

func Auth(queries *db.Queries) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			r.Header.Del("X-Actor-Source")

			tokenString, fromCookie := extractToken(r)
			if tokenString == "" {
				slog.Debug("auth: no token found", "path", r.URL.Path)
				http.Error(w, `{"error":"missing authorization"}`, http.StatusUnauthorized)
				return
			}

			// Cookie-based auth requires CSRF validation for state-changing methods.
			if fromCookie && !auth.ValidateCSRF(r) {
				slog.Debug("auth: CSRF validation failed", "path", r.URL.Path)
				http.Error(w, `{"error":"CSRF validation failed"}`, http.StatusForbidden)
				return
			}

			// Restricted child session. The opaque mch_ token resolves to one
			// parent identity, one child profile, and one workspace. Downstream
			// capability middleware uses the authoritative actor-source stamp to
			// expose only Build Studio operations.
			if strings.HasPrefix(tokenString, "mch_") {
				if queries == nil {
					http.Error(w, `{"error":"invalid token"}`, http.StatusUnauthorized)
					return
				}
				session, err := queries.GetActiveChildSessionByTokenHash(r.Context(), auth.HashToken(tokenString))
				if err != nil {
					slog.Warn("auth: invalid child session", "path", r.URL.Path, "error", err)
					http.Error(w, `{"error":"invalid token"}`, http.StatusUnauthorized)
					return
				}
				r.Header.Set("X-User-ID", uuidToString(session.ParentUserID))
				r.Header.Set("X-Workspace-ID", uuidToString(session.WorkspaceID))
				r.Header.Set("X-Child-Profile-ID", uuidToString(session.ProfileID))
				r.Header.Set("X-Child-Session-ID", uuidToString(session.ID))
				r.Header.Set("X-Child-Display-Name", session.DisplayName)
				r.Header.Set("X-Actor-Source", "child_session")
				go queries.TouchChildSession(context.Background(), session.ID)
				next.ServeHTTP(w, r)
				return
			}

			token, err := jwt.Parse(tokenString, func(token *jwt.Token) (any, error) {
				if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
					return nil, jwt.ErrSignatureInvalid
				}
				return auth.JWTSecret(), nil
			})
			if err != nil || !token.Valid {
				slog.Warn("auth: invalid token", "path", r.URL.Path, "error", err)
				http.Error(w, `{"error":"invalid token"}`, http.StatusUnauthorized)
				return
			}

			claims, ok := token.Claims.(jwt.MapClaims)
			if !ok {
				slog.Warn("auth: invalid claims", "path", r.URL.Path)
				http.Error(w, `{"error":"invalid claims"}`, http.StatusUnauthorized)
				return
			}

			sub, ok := claims["sub"].(string)
			if !ok || strings.TrimSpace(sub) == "" {
				slog.Warn("auth: invalid claims", "path", r.URL.Path)
				http.Error(w, `{"error":"invalid claims"}`, http.StatusUnauthorized)
				return
			}
			if !fromCookie {
				r = r.WithContext(context.WithValue(r.Context(), verifiedLoginBearer{}, true))
			}
			r.Header.Set("X-User-ID", sub)
			if email, ok := claims["email"].(string); ok {
				r.Header.Set("X-User-Email", email)
			}

			next.ServeHTTP(w, r)
		})
	}
}

// Only the verified JWT branch above may mark a login as reusable by a
// first-party native client. PATs, child sessions and cookies never qualify.
type verifiedLoginBearer struct{}

func LoginBearer(r *http.Request) (string, bool) {
	verified, _ := r.Context().Value(verifiedLoginBearer{}).(bool)
	if !verified {
		return "", false
	}
	return strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
}

// extractToken returns the bearer token and whether it came from a cookie.
// Priority: Authorization header > chimii_auth cookie.
func extractToken(r *http.Request) (token string, fromCookie bool) {
	if authHeader := r.Header.Get("Authorization"); authHeader != "" {
		tokenString := strings.TrimPrefix(authHeader, "Bearer ")
		if tokenString != authHeader {
			return tokenString, false
		}
	}

	if cookie, err := r.Cookie(auth.AuthCookieName); err == nil && cookie.Value != "" {
		return cookie.Value, true
	}

	return "", false
}
