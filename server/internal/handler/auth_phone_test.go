package handler

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/chimii-ai/chimii/server/internal/analytics"
	"github.com/chimii-ai/chimii/server/internal/auth"
)

type capturedSMS struct {
	mu          sync.Mutex
	phone, code string
	isNew, fail bool
	sends       int
}

func (s *capturedSMS) Configured() bool { return true }
func (s *capturedSMS) SendVerificationCode(_ context.Context, phone, code string, isNew bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.phone, s.code, s.isNew = phone, code, isNew
	s.sends++
	if s.fail {
		return errors.New("delivery failed")
	}
	return nil
}

func phoneFixture(t *testing.T) (*Handler, *capturedSMS, string) {
	t.Helper()
	number, err := rand.Int(rand.Reader, big.NewInt(100000000))
	if err != nil {
		t.Fatal(err)
	}
	phone := fmt.Sprintf("138%08d", number.Int64())
	var exists bool
	if err := testPool.QueryRow(t.Context(), `SELECT EXISTS (SELECT 1 FROM "user" WHERE phone=$1)`, phone).Scan(&exists); err != nil || exists {
		t.Fatalf("expected unused test number: %v", err)
	}
	sms := &capturedSMS{}
	h := &Handler{Queries: testHandler.Queries, TxStarter: testPool, SMSService: sms, cfg: Config{AllowSignup: true}, Analytics: analytics.NoopClient{}}
	t.Cleanup(func() {
		_, _ = testPool.Exec(context.Background(), `DELETE FROM sms_login_code WHERE target_hash=$1`, smsDigest(phone))
		_, _ = testPool.Exec(context.Background(), `DELETE FROM "user" WHERE phone=$1 AND email LIKE '%@phone.chimii.invalid'`, phone)
	})
	return h, sms, phone
}

func phoneRequest(fn http.HandlerFunc, body map[string]string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	fn(w, newRequest("POST", "/auth", body))
	return w
}

func ageSMS(t *testing.T, phone string, seconds int) {
	t.Helper()
	if _, err := testPool.Exec(t.Context(), `UPDATE sms_login_code SET sent_at=now()-$2*interval '1 second' WHERE target_hash=$1`, smsDigest(phone), seconds); err != nil {
		t.Fatal(err)
	}
}

func TestPhoneLogin(t *testing.T) {
	h, sms, phone := phoneFixture(t)
	send := map[string]string{"phone": "+86 " + phone[:3] + "-" + phone[3:]}
	if w := phoneRequest(h.SendCode, send); w.Code != 200 || sms.phone != phone || !sms.isNew || !isSixDigitCode(sms.code) {
		t.Fatalf("registration SMS not sent: status %d", w.Code)
	}
	if w := phoneRequest(h.SendCode, map[string]string{"phone": phone}); w.Code != 429 || sms.sends != 1 {
		t.Fatal("cooldown not applied to normalized phone")
	}
	verify := map[string]string{"phone": "0086" + phone, "code": sms.code}
	w := phoneRequest(h.VerifyCode, verify)
	var login LoginResponse
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &login) != nil || login.Token == "" || login.User.ID == "" || login.User.Email != "" || login.User.MaskedPhone != maskPhone(phone) || strings.Contains(w.Body.String(), phone) {
		t.Fatalf("invalid SMS login response: status %d", w.Code)
	}
	var cookie bool
	for _, c := range w.Result().Cookies() {
		if c.Name == auth.AuthCookieName && c.HttpOnly && c.Value == login.Token {
			cookie = true
		}
	}
	if !cookie {
		t.Fatal("missing HttpOnly auth cookie")
	}
	if w := phoneRequest(h.VerifyCode, verify); w.Code != 400 {
		t.Fatal("code replay succeeded")
	}
	u, err := h.Queries.GetUser(t.Context(), parseUUID(login.User.ID))
	if err != nil || u.Phone.String != phone || strings.Contains(u.Email, phone) {
		t.Fatal("bad phone identity")
	}
	if w := phoneRequest(h.SendCode, map[string]string{"email": u.Email}); w.Code != 400 {
		t.Fatal("internal address accepted for email login")
	}
	if w := phoneRequest(h.VerifyCode, map[string]string{"email": u.Email, "code": sms.code}); w.Code != 400 {
		t.Fatal("internal address accepted for verification")
	}
	childReq := newRequest("GET", "/api/me", nil)
	childReq.Header.Set("X-User-ID", login.User.ID)
	childReq.Header.Set("X-Actor-Source", "child_session")
	child := httptest.NewRecorder()
	h.GetMe(child, childReq)
	if child.Code != 200 || strings.Contains(child.Body.String(), "masked_phone") {
		t.Fatal("child session exposed parent contact")
	}
	h.cfg.AllowSignup = false
	ageSMS(t, phone, 61)
	if w := phoneRequest(h.SendCode, send); w.Code != 200 || sms.isNew {
		t.Fatal("existing account should receive login SMS")
	}
	verify["code"] = sms.code
	w = phoneRequest(h.VerifyCode, verify)
	var again LoginResponse
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &again) != nil || again.User.ID != login.User.ID {
		t.Fatal("repeat login changed identity")
	}
}

func TestPhoneLoginLimits(t *testing.T) {
	h, sms, phone := phoneFixture(t)
	send := map[string]string{"phone": phone}
	for _, input := range []map[string]string{{"phone": "123"}, {"phone": "+1" + phone}, {"phone": phone, "email": "test@example.com"}} {
		if w := phoneRequest(h.SendCode, input); w.Code != 400 {
			t.Fatal("invalid recipient accepted")
		}
	}
	for _, cfg := range []Config{{}, {AllowSignup: true, AllowedEmails: []string{"test@example.com"}}, {AllowSignup: true, AllowedEmailDomains: []string{"example.com"}}} {
		h.cfg = cfg
		if w := phoneRequest(h.SendCode, send); w.Code != 403 || sms.sends != 0 {
			t.Fatal("signup gate bypassed")
		}
	}
	h.cfg = Config{AllowSignup: true}
	sms.fail = true
	if w := phoneRequest(h.SendCode, send); w.Code != 502 {
		t.Fatal("failed delivery reported success")
	}
	verify := func(code string) int {
		return phoneRequest(h.VerifyCode, map[string]string{"phone": phone, "code": code}).Code
	}
	if verify(sms.code) != 400 {
		t.Fatal("undelivered code accepted")
	}
	sms.fail = false
	if w := phoneRequest(h.SendCode, send); w.Code != 200 {
		t.Fatal("retry after failure was blocked")
	}
	h.cfg.AllowSignup = false
	if verify(sms.code) != 403 {
		t.Fatal("verification must recheck signup policy")
	}
	h.cfg.AllowSignup = true
	wrong := "000000"
	if sms.code == wrong {
		wrong = "111111"
	}
	t.Setenv("APP_ENV", "development")
	t.Setenv(devVerificationCodeEnv, wrong)
	for i := 0; i < 5; i++ {
		if verify(wrong) != 400 {
			t.Fatal("wrong or dev-only code accepted")
		}
	}
	if verify(sms.code) != 400 {
		t.Fatal("attempt limit bypassed")
	}
	ageSMS(t, phone, 61)
	if w := phoneRequest(h.SendCode, send); w.Code != 200 {
		t.Fatal("resend failed")
	}
	prev := sms.code
	ageSMS(t, phone, 61)
	if w := phoneRequest(h.SendCode, send); w.Code != 200 {
		t.Fatal("second resend failed")
	}
	if prev != sms.code && verify(prev) != 400 {
		t.Fatal("previous code still active")
	}
	ageSMS(t, phone, 301)
	if verify(sms.code) != 400 {
		t.Fatal("expired code accepted")
	}
	h.SMSService = nil
	if w := phoneRequest(h.SendCode, send); w.Code != 503 || verify(sms.code) != 503 {
		t.Fatal("missing service should fail closed")
	}
}

func TestPhoneLoginConcurrent(t *testing.T) {
	h, sms, phone := phoneFixture(t)
	race := func(fn http.HandlerFunc, body map[string]string, reject int) {
		t.Helper()
		status := make(chan int, 8)
		for i := 0; i < cap(status); i++ {
			go func() { status <- phoneRequest(fn, body).Code }()
		}
		success := 0
		for i := 0; i < cap(status); i++ {
			switch got := <-status; got {
			case 200:
				success++
			case reject:
			default:
				t.Errorf("unexpected status %d", got)
			}
		}
		if success != 1 {
			t.Fatalf("expected one success, got %d", success)
		}
	}
	race(h.SendCode, map[string]string{"phone": phone}, 429)
	if sms.sends != 1 {
		t.Fatal("duplicate delivery")
	}
	race(h.VerifyCode, map[string]string{"phone": phone, "code": sms.code}, 400)
}
