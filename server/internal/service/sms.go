package service

import (
	"context"
	"crypto/hmac"
	"crypto/sha1"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"
)

// SMSService uses Teamify's Aliyun SendSms templates and RPC signing contract.
type SMSService struct {
	accessKeyID, accessKeySecret, signName string
	registerTemplate, loginTemplate        string
	client                                 *http.Client
}

func NewSMSService() *SMSService {
	return &SMSService{
		accessKeyID:      strings.TrimSpace(os.Getenv("SMS_ALIYUN_ACCESS_KEY_ID")),
		accessKeySecret:  strings.TrimSpace(os.Getenv("SMS_ALIYUN_ACCESS_KEY_SECRET")),
		signName:         strings.TrimSpace(os.Getenv("SMS_ALIYUN_SIGN_NAME")),
		registerTemplate: strings.TrimSpace(os.Getenv("SMS_TEMPLATE_REGISTER")),
		loginTemplate:    strings.TrimSpace(os.Getenv("SMS_TEMPLATE_LOGIN")),
		client: &http.Client{
			Timeout:       10 * time.Second,
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

func (s *SMSService) Configured() bool {
	return s != nil && s.accessKeyID != "" && s.accessKeySecret != "" && s.signName != "" &&
		s.registerTemplate != "" && s.loginTemplate != ""
}

func (s *SMSService) SendVerificationCode(ctx context.Context, phone, code string, isNew bool) error {
	if !s.Configured() {
		return errors.New("sms provider is not configured")
	}
	template := s.loginTemplate
	if isNew {
		template = s.registerTemplate
	}
	param, err := json.Marshal(map[string]string{"code": code})
	if err != nil {
		return err
	}
	params := url.Values{
		"AccessKeyId":      {s.accessKeyID},
		"Action":           {"SendSms"},
		"Format":           {"JSON"},
		"PhoneNumbers":     {phone},
		"RegionId":         {"cn-hangzhou"},
		"SignName":         {s.signName},
		"SignatureMethod":  {"HMAC-SHA1"},
		"SignatureNonce":   {uuid.NewString()},
		"SignatureVersion": {"1.0"},
		"TemplateCode":     {template},
		"TemplateParam":    {string(param)},
		"Timestamp":        {time.Now().UTC().Format(time.RFC3339)},
		"Version":          {"2017-05-25"},
	}
	// Encode sorts parameter names. RPC requires RFC 3986 spaces, not '+'.
	canonical := strings.ReplaceAll(params.Encode(), "+", "%20")
	mac := hmac.New(sha1.New, []byte(s.accessKeySecret+"&"))
	_, _ = mac.Write([]byte("POST&%2F&" + url.QueryEscape(canonical)))
	params.Set("Signature", base64.StdEncoding.EncodeToString(mac.Sum(nil)))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://dysmsapi.aliyuncs.com/", strings.NewReader(params.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := s.client.Do(req)
	if err != nil {
		return errors.New("sms provider is unreachable")
	}
	defer resp.Body.Close()
	// Never propagate a provider response body or request parameters to logs.
	var result struct{ Code string }
	if resp.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(resp.Body, 4096)).Decode(&result) != nil || result.Code != "OK" {
		return errors.New("sms provider did not accept the message")
	}
	return nil
}
