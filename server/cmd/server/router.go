package main

import (
	"context"
	"log/slog"
	"net/http"
	"net/netip"
	"os"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"

	"github.com/chimii-ai/chimii/server/internal/analytics"
	"github.com/chimii-ai/chimii/server/internal/auth"
	"github.com/chimii-ai/chimii/server/internal/events"
	"github.com/chimii-ai/chimii/server/internal/handler"
	"github.com/chimii-ai/chimii/server/internal/ldrawsync"
	obsmetrics "github.com/chimii-ai/chimii/server/internal/metrics"
	"github.com/chimii-ai/chimii/server/internal/middleware"
	"github.com/chimii-ai/chimii/server/internal/realtime"
	"github.com/chimii-ai/chimii/server/internal/service"
	"github.com/chimii-ai/chimii/server/internal/storage"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/chimii-ai/chimii/server/pkg/featureflag"
)

var defaultOrigins = []string{
	"http://localhost:3000", // Next.js dev
	"http://localhost:5173", // electron-vite dev
	"http://localhost:5174", // electron-vite dev (fallback port)
}

var corsAllowedHeaders = []string{
	"Accept",
	"Authorization",
	"Content-Type",
	"X-Workspace-ID",
	"X-Workspace-Slug",
	"X-Request-ID",
	"X-CSRF-Token",
	"X-Client-Platform",
	"X-Client-Version",
	"X-Client-OS",
	"X-Client-Capabilities",
}

func allowedOrigins() []string {
	raw := strings.TrimSpace(os.Getenv("CORS_ALLOWED_ORIGINS"))
	if raw == "" {
		raw = strings.TrimSpace(os.Getenv("FRONTEND_ORIGIN"))
	}
	if raw == "" {
		return defaultOrigins
	}

	parts := strings.Split(raw, ",")
	origins := make([]string, 0, len(parts))
	for _, part := range parts {
		origin := strings.TrimSpace(part)
		if origin != "" {
			origins = append(origins, origin)
		}
	}
	if len(origins) == 0 {
		return defaultOrigins
	}
	return origins
}

func appURLFromEnv() string {
	if v := strings.TrimRight(strings.TrimSpace(os.Getenv("CHIMII_APP_URL")), "/"); v != "" {
		return v
	}
	return strings.TrimRight(strings.TrimSpace(os.Getenv("FRONTEND_ORIGIN")), "/")
}

func parseTrustedProxies(raw string) []netip.Prefix {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil
	}
	var out []netip.Prefix
	for _, part := range strings.Split(raw, ",") {
		s := strings.TrimSpace(part)
		if s == "" {
			continue
		}
		p, err := netip.ParsePrefix(s)
		if err != nil {
			slog.Warn("CHIMII_TRUSTED_PROXIES: ignoring invalid CIDR",
				"value", s, "error", err)
			continue
		}
		out = append(out, p)
	}
	return out
}

func normalizeServerVersion(v string) string {
	if v == "dev" {
		return ""
	}
	return v
}

func NewRouter(pool *pgxpool.Pool, hub *realtime.Hub, bus *events.Bus, analyticsClient analytics.Client, rdb *redis.Client) chi.Router {
	r, _ := NewRouterWithOptions(pool, hub, bus, analyticsClient, rdb, RouterOptions{})
	return r
}

type RouterOptions struct {
	HTTPMetrics  *obsmetrics.HTTPMetrics
	FeatureFlags *featureflag.Service
}

func NewRouterWithOptions(pool *pgxpool.Pool, hub *realtime.Hub, bus *events.Bus, analyticsClient analytics.Client, rdb *redis.Client, opts RouterOptions) (chi.Router, *handler.Handler) {
	queries := db.New(pool)
	emailSvc := service.NewEmailService()

	var store storage.Storage
	s3 := storage.NewS3StorageFromEnv()
	if s3 != nil {
		store = s3
	} else {
		local := storage.NewLocalStorageFromEnv()
		if local != nil {
			store = local
		}
	}

	cfSigner := auth.NewCloudFrontSignerFromEnv()
	origins := allowedOrigins()

	signupConfig := handler.Config{
		AllowSignup:              os.Getenv("ALLOW_SIGNUP") != "false",
		AllowedEmails:            splitAndTrim(os.Getenv("ALLOWED_EMAILS")),
		AllowedEmailDomains:      splitAndTrim(os.Getenv("ALLOWED_EMAIL_DOMAINS")),
		DisableWorkspaceCreation: os.Getenv("DISABLE_WORKSPACE_CREATION") == "true",
		LDrawCatalogSyncEnabled:  os.Getenv("CHIMII_LDRAW_CATALOG_SYNC_ENABLED") == "true",
		PublicURL:                strings.TrimRight(strings.TrimSpace(os.Getenv("CHIMII_PUBLIC_URL")), "/"),
		TrustedProxies:           parseTrustedProxies(os.Getenv("CHIMII_TRUSTED_PROXIES")),
		CloudRuntimeFleetURL:     cloudRuntimeFleetURLFromEnv(),
		CloudRuntimeFleetTimeout: envDuration("CHIMII_CLOUD_FLEET_TIMEOUT", 35*time.Second),
		AttachmentDownloadMode:   os.Getenv("ATTACHMENT_DOWNLOAD_MODE"),
		AttachmentDownloadURLTTL: envDuration("ATTACHMENT_DOWNLOAD_URL_TTL", 30*time.Minute),
		AttachmentFrameAncestors: origins,
		LLMAPIKey:                strings.TrimSpace(os.Getenv("CHIMII_LLM_API_KEY")),
		LLMBaseURL:               strings.TrimSpace(os.Getenv("CHIMII_LLM_BASE_URL")),
		LLMDefaultModel:          strings.TrimSpace(os.Getenv("CHIMII_LLM_DEFAULT_MODEL")),
		BuildPlannerEffort:       strings.TrimSpace(os.Getenv("CHIMII_BUILD_PLANNER_EFFORT")),
		BuildReviewEffort:        strings.TrimSpace(os.Getenv("CHIMII_BUILD_REVIEW_EFFORT")),
		ServerVersion:            normalizeServerVersion(version),
	}
	h := handler.New(queries, pool, hub, bus, emailSvc, store, cfSigner, analyticsClient, signupConfig)
	if signupConfig.LDrawCatalogSyncEnabled {
		lock, manifest, err := ldrawsync.EmbeddedCatalog()
		if err != nil {
			slog.Error("ldraw catalog sync disabled: embedded catalog is invalid", "error", err)
		} else {
			h.LDrawCatalogWorker = ldrawsync.NewCatalogWorker(pool, lock, manifest)
		}
	}
	h.FeatureFlags = opts.FeatureFlags
	h.MembershipCache = auth.NewMembershipCache(rdb)
	if rdb != nil {
		h.WebhookIPRateLimiter = handler.NewRedisWebhookRateLimiter(rdb, handler.DefaultWebhookIPRateLimit())
	}
	health := newServerHealth(pool)

	r := chi.NewRouter()

	r.Use(chimw.RequestID)
	r.Use(middleware.ClientMetadata)
	r.Use(middleware.RequestLogger)
	if opts.HTTPMetrics != nil {
		r.Use(opts.HTTPMetrics.Middleware)
	}
	r.Use(chimw.Recoverer)
	r.Use(middleware.ContentSecurityPolicy)

	realtime.SetAllowedOrigins(origins)

	realtime.SetTrustedProxies(signupConfig.TrustedProxies)

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   origins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   corsAllowedHeaders,
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Get("/health", health.liveHandler)
	r.Get("/readyz", health.readyHandler)
	r.Get("/healthz", health.readyHandler)

	r.Get("/health/realtime", realtimeMetricsHandler(os.Getenv("REALTIME_METRICS_TOKEN")))

	mc := &membershipChecker{queries: queries}
	slugResolver := realtime.SlugResolver(func(ctx context.Context, slug string) (string, error) {
		ws, err := queries.GetWorkspaceBySlug(ctx, slug)
		if err != nil {
			return "", err
		}
		return util.UUIDToString(ws.ID), nil
	})
	r.Get("/ws", func(w http.ResponseWriter, r *http.Request) {
		realtime.HandleWebSocket(hub, mc, nil, slugResolver, w, r)
	})

	if _, ok := store.(*storage.LocalStorage); ok {
		r.Get("/uploads/*", h.ServeLocalUpload)
	}

	if rdb == nil {
		slog.Warn("rate limiting disabled: REDIS_URL not configured")
	}
	trustedProxies := middleware.ParseTrustedProxies(os.Getenv("RATE_LIMIT_TRUSTED_PROXIES"))
	authRL := middleware.RateLimit(rdb, envPositiveInt("RATE_LIMIT_AUTH", 5), time.Minute, trustedProxies)
	authVerifyRL := middleware.RateLimit(rdb, envPositiveInt("RATE_LIMIT_AUTH_VERIFY", 20), time.Minute, trustedProxies)
	r.With(authRL).Post("/auth/send-code", h.SendCode)
	r.With(authVerifyRL).Post("/auth/verify-code", h.VerifyCode)
	r.With(authRL).Post("/auth/google", h.GoogleLogin)
	r.Post("/auth/logout", h.Logout)

	r.Get("/api/config", h.GetConfig)
	r.Post("/api/webhooks/stripe", h.HandleCloudBillingStripeWebhook)
	r.Group(func(r chi.Router) {
		r.Use(middleware.Auth(queries))
		r.Use(middleware.ChildCapabilities)
		r.Use(middleware.RefreshCloudFrontCookies(cfSigner))

		r.Get("/api/me", h.GetMe)
		r.Get("/api/child-mode", h.GetChildMode)
		r.Post("/api/child-mode/exit", h.ExitChildMode)
		r.Patch("/api/me", h.UpdateMe)
		r.Post("/api/me/onboarding/complete", h.CompleteOnboarding)
		r.Post("/api/desktop-token", h.DesktopToken)
		r.Post("/api/cli-token", h.DesktopToken)
		r.Post("/api/upload-file", h.UploadFile)
		r.Post("/api/feedback", h.CreateFeedback)
		r.Post("/api/client-usage", h.UpsertClientUsage)
		r.Get("/api/attachments/{id}/download", h.DownloadAttachment)

		r.Route("/api/workspaces", func(r chi.Router) {
			r.Get("/", h.ListWorkspaces)
			r.Post("/", h.CreateWorkspace)
			r.Route("/{id}", func(r chi.Router) {
				r.Group(func(r chi.Router) {
					r.Use(middleware.RequireWorkspaceMemberFromURL(queries, "id"))
					r.Get("/", h.GetWorkspace)
					r.Get("/members", h.ListMembersWithUser)
					r.Post("/leave", h.LeaveWorkspace)
					r.Get("/invitations", h.ListWorkspaceInvitations)
				})
				r.Group(func(r chi.Router) {
					r.Use(middleware.RequireWorkspaceRoleFromURL(queries, "id", "owner", "admin"))
					r.Put("/", h.UpdateWorkspace)
					r.Patch("/", h.UpdateWorkspace)
					r.Post("/members", h.CreateInvitation)
					r.Route("/members/{memberId}", func(r chi.Router) {
						r.Patch("/", h.UpdateMember)
						r.Delete("/", h.DeleteMember)
					})
					r.Delete("/invitations/{invitationId}", h.RevokeInvitation)
				})
				r.With(middleware.RequireWorkspaceRoleFromURL(queries, "id", "owner")).Delete("/", h.DeleteWorkspace)

			})
		})
		r.Get("/api/invitations", h.ListMyInvitations)
		r.Get("/api/invitations/{id}", h.GetMyInvitation)
		r.Post("/api/invitations/{id}/accept", h.AcceptInvitation)
		r.Post("/api/invitations/{id}/decline", h.DeclineInvitation)
		r.Route("/api/cloud-billing", func(r chi.Router) {

			r.Get("/balance", h.GetCloudBillingBalance)
			r.Get("/transactions", h.ListCloudBillingTransactions)
			r.Get("/batches", h.ListCloudBillingBatches)
			r.Get("/topups", h.ListCloudBillingTopups)
			r.Get("/price-tiers", h.ListCloudBillingPriceTiers)
			r.Post("/checkout-sessions", h.CreateCloudBillingCheckoutSession)
			r.Get("/checkout-sessions/{sessionId}", h.GetCloudBillingCheckoutSession)
			r.Post("/portal-sessions", h.CreateCloudBillingPortalSession)
		})

		r.Group(func(r chi.Router) {
			r.Use(middleware.RequireWorkspaceMember(queries))

			r.Route("/api/child-profiles", func(r chi.Router) {
				r.Get("/", h.ListChildProfiles)
				r.Post("/", h.CreateChildProfile)
				r.Post("/{id}/enter", h.EnterChildMode)
			})

			r.Route("/api/hanzi", func(r chi.Router) {
				r.Get("/mobile", h.HanziMobile)
				r.Get("/progress", h.HanziProgress)
				r.Post("/practice", h.HanziProgress)
				r.Post("/records", h.HanziProgress)
				r.Get("/library", h.HanziLibrary)
				r.Put("/library", h.HanziLibrary)
				r.Get("/drafts", h.HanziLibrary)
				r.Put("/drafts", h.HanziLibrary)
			})

			r.Route("/api/circuit", func(r chi.Router) {
				r.Get("/kits", h.ListCircuitKits)
				r.Get("/catalog", h.GetCircuitCatalog)
				r.Get("/inventory/{kitID}", h.GetCircuitInventory)
				r.Put("/inventory/{kitID}", h.SaveCircuitInventory)
				r.Post("/creations", h.CreateCircuitCreation)
				r.Get("/creations", h.ListCircuitCreations)
				r.Get("/creations/{id}", h.GetCircuitCreation)
				r.Put("/creations/{id}/progress", h.UpdateCircuitProgress)
				r.Get("/creations/{id}/trials", h.ListCircuitTrials)
				r.Post("/creations/{id}/trials", h.CreateCircuitTrial)
			})

			r.Route("/api/build", func(r chi.Router) {
				r.Get("/catalog", h.GetBuildCatalog)
				r.Get("/catalog/parts", h.ListBuildCatalogParts)
				r.Get("/catalog/sync", h.GetLDrawCatalogSyncStatus)
				r.Post("/catalog/sync", h.CreateLDrawCatalogSync)
				r.Get("/catalog/{catalogVersion}/parts/{partID}", h.GetBuildCatalogPart)
				r.Get("/inventory", h.GetBrickInventory)
				r.Put("/inventory", h.PutBrickInventory)
				r.Delete("/inventory", h.DeleteBrickInventory)
				r.Post("/sessions", h.CreateBuildSession)
				r.Get("/conversations/{conversationID}", h.GetBuildConversation)
				r.Post("/conversations/{conversationID}/messages", h.CreateBuildSession)
				r.Get("/inventions", h.ListInventions)
				r.Get("/sessions/{id}", h.GetBuildSession)
				r.Post("/sessions/{id}/answers", h.SubmitBuildAnswers)
				r.Post("/sessions/{id}/cancel", h.CancelBuildSession)
				r.Get("/creations", h.ListBuildCreations)
				r.Get("/creations/{id}", h.GetBuildCreation)
				r.Get("/creations/{id}/progress", h.GetBuildProgress)
				r.Put("/creations/{id}/progress", h.UpdateBuildProgress)
				r.Get("/creations/{id}/export.mpd", h.ExportBuildCreationMPD)
			})
		})
	})

	return r, h
}

type membershipChecker struct {
	queries *db.Queries
}

func (mc *membershipChecker) IsMember(ctx context.Context, userID, workspaceID string) bool {
	_, err := mc.queries.GetMemberByUserAndWorkspace(ctx, db.GetMemberByUserAndWorkspaceParams{
		UserID:      parseUUID(userID),
		WorkspaceID: parseUUID(workspaceID),
	})
	return err == nil
}

func parseUUID(s string) pgtype.UUID {
	return util.MustParseUUID(s)
}

func optionalUUID(s string) pgtype.UUID {
	if s == "" {
		return pgtype.UUID{}
	}
	return util.MustParseUUID(s)
}

func splitAndTrim(s string) []string {
	if s == "" {
		return nil
	}
	parts := strings.Split(s, ",")
	res := make([]string, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed != "" {
			res = append(res, trimmed)
		}
	}
	return res
}

func cloudRuntimeFleetURLFromEnv() string {
	if url := strings.TrimSpace(os.Getenv("CHIMII_CLOUD_FLEET_URL")); url != "" {
		return url
	}
	return strings.TrimSpace(os.Getenv("CHIMII_FLEET_URL"))
}
