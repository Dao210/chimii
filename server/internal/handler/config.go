package handler

import (
	"net/http"
	"net/url"
	"os"
	"strings"

	"github.com/chimii-ai/chimii/server/internal/analytics"
)

type AppConfig struct {
	CdnDomain                 string `json:"cdn_domain"`
	CdnSigned                 bool   `json:"cdn_signed,omitempty"`
	AllowSignup               bool   `json:"allow_signup"`
	SMSLoginEnabled           bool   `json:"sms_login_enabled"`
	GoogleClientID            string `json:"google_client_id,omitempty"`
	WorkspaceCreationDisabled bool   `json:"workspace_creation_disabled,omitempty"`

	PosthogKey           string `json:"posthog_key"`
	PosthogHost          string `json:"posthog_host"`
	AnalyticsEnvironment string `json:"analytics_environment"`

	FeatureFlags map[string]bool `json:"feature_flags,omitempty"`

	ServerVersion          string `json:"server_version,omitempty"`
	BuildAvailable         bool   `json:"build_available"`
	BuildUnavailableReason string `json:"build_unavailable_reason,omitempty"`
}

func (h *Handler) GetConfig(w http.ResponseWriter, r *http.Request) {
	config := AppConfig{
		AllowSignup:               os.Getenv("ALLOW_SIGNUP") != "false",
		SMSLoginEnabled:           h.smsEnabled(),
		GoogleClientID:            os.Getenv("GOOGLE_CLIENT_ID"),
		WorkspaceCreationDisabled: os.Getenv("DISABLE_WORKSPACE_CREATION") == "true",
	}
	if h.Storage != nil {
		config.CdnDomain = h.Storage.CdnDomain()
	}
	config.CdnSigned = h.CFSigner != nil
	config.BuildAvailable = h.LLM != nil && h.LLM.Enabled()
	if !config.BuildAvailable {
		config.BuildUnavailableReason = "llm_not_configured"
	}
	if !isOfficialCloudDeployment() {
		config.ServerVersion = h.cfg.ServerVersion
	}

	if v := os.Getenv("ANALYTICS_DISABLED"); v != "true" && v != "1" {
		config.PosthogKey = os.Getenv("POSTHOG_API_KEY")
		config.PosthogHost = os.Getenv("POSTHOG_HOST")
		config.AnalyticsEnvironment = analytics.EnvironmentFromEnv()
		if config.PosthogHost == "" && config.PosthogKey != "" {
			config.PosthogHost = "https://us.i.posthog.com"
		}
	}

	if h.FeatureFlags != nil {
		const flag = "desktop_hang_stack_capture"
		config.FeatureFlags = map[string]bool{flag: h.FeatureFlags.IsEnabled(r.Context(), flag, false)}
	}
	writeJSON(w, http.StatusOK, config)
}
func resolveFrontendAppURL() string {
	appURL := normalizePublicURL(os.Getenv("CHIMII_APP_URL"))
	if appURL == "" {
		appURL = normalizePublicURL(os.Getenv("FRONTEND_ORIGIN"))
	}
	return appURL
}

func normalizePublicURL(raw string) string {
	return strings.TrimRight(strings.TrimSpace(raw), "/")
}

func isOfficialCloudDeployment() bool {
	return urlHostEquals(resolveFrontendAppURL(), "chimii.ai")
}

func urlHostEquals(raw, want string) bool {
	host := canonicalURLHost(raw)
	if host == "" {
		return false
	}
	want = strings.TrimSuffix(strings.ToLower(strings.TrimSpace(want)), ".")
	return host == want
}

func canonicalURLHost(raw string) string {
	raw = strings.TrimSpace(raw)
	u, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	host := u.Hostname()
	if host == "" && !strings.Contains(raw, "://") {
		u, err = url.Parse("https://" + raw)
		if err != nil {
			return ""
		}
		host = u.Hostname()
	}
	return strings.TrimSuffix(strings.ToLower(host), ".")
}
