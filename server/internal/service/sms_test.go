package service

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
)

type smsTransport func(*http.Request) (*http.Response, error)

func (f smsTransport) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }

func TestSMSProvider(t *testing.T) {
	t.Setenv("SMS_ALIYUN_ACCESS_KEY_ID", "test-id")
	t.Setenv("SMS_ALIYUN_ACCESS_KEY_SECRET", "test-secret")
	t.Setenv("SMS_ALIYUN_SIGN_NAME", "测试")
	t.Setenv("SMS_TEMPLATE_REGISTER", "register")
	t.Setenv("SMS_TEMPLATE_LOGIN", "")
	s := NewSMSService()
	if s.Configured() || s.SendVerificationCode(t.Context(), "13800000000", "012345", false) == nil {
		t.Fatal("partial credentials must fail closed")
	}
	t.Setenv("SMS_TEMPLATE_LOGIN", "login")
	s = NewSMSService()
	for _, tc := range []struct {
		template, body string
		status         int
		success        bool
	}{
		{"register", `{"Code":"OK"}`, 200, true},
		{"login", `{"Code":"OK"}`, 200, true},
		{"login", `{"Code":"isv.ERROR","Message":"private-data"}`, 200, false},
		{"login", `not-json`, 200, false},
		{"login", `{"Code":"OK"}`, 500, false},
	} {
		s.client.Transport = smsTransport(func(r *http.Request) (*http.Response, error) {
			if r.Method != http.MethodPost || r.URL.String() != "https://dysmsapi.aliyuncs.com/" {
				t.Fatal("unexpected endpoint or method")
			}
			if err := r.ParseForm(); err != nil {
				t.Fatal(err)
			}
			for key, want := range map[string]string{
				"Action": "SendSms", "SignName": "测试", "TemplateCode": tc.template,
				"PhoneNumbers": "13800000000", "TemplateParam": `{"code":"012345"}`, "AccessKeyId": "test-id",
			} {
				if r.PostForm.Get(key) != want {
					t.Errorf("unexpected %s", key)
				}
			}
			if r.PostForm.Get("Signature") == "" || strings.Contains(r.PostForm.Encode(), "test-secret") {
				t.Fatal("expected a signed request without the raw secret")
			}
			return &http.Response{StatusCode: tc.status, Body: io.NopCloser(strings.NewReader(tc.body))}, nil
		})
		err := s.SendVerificationCode(t.Context(), "13800000000", "012345", tc.template == "register")
		if (err == nil) != tc.success || (err != nil && strings.Contains(err.Error(), "private-data")) {
			t.Errorf("unexpected provider result %v", err)
		}
	}
	s.client.Transport = smsTransport(func(*http.Request) (*http.Response, error) {
		return nil, errors.New("private-data")
	})
	if err := s.SendVerificationCode(context.Background(), "13800000000", "012345", false); err == nil || strings.Contains(err.Error(), "private-data") {
		t.Fatal("transport failure must not expose sensitive data")
	}
}
