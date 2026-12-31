package handler

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/chimii-ai/chimii/server/internal/auth"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

// The legacy user schema requires a unique email. Use an opaque, non-routable
// address that cannot be used for email login or derived from a phone number.
const phoneEmailSuffix = "@phone.chimii.invalid"

func publicEmail(email string) string {
	if strings.HasSuffix(email, phoneEmailSuffix) {
		return ""
	}
	return email
}

var mainlandMobile = regexp.MustCompile(`^1[3-9][0-9]{9}$`)
var phoneSeparators = strings.NewReplacer(" ", "", "-", "", "(", "", ")", "")

func normalizeLoginPhone(raw string) string {
	phone := phoneSeparators.Replace(strings.TrimSpace(raw))
	if strings.HasPrefix(phone, "+86") {
		phone = phone[3:]
	} else if strings.HasPrefix(phone, "0086") {
		phone = phone[4:]
	}
	if !mainlandMobile.MatchString(phone) {
		return ""
	}
	return phone
}

func maskPhone(phone string) string {
	if !mainlandMobile.MatchString(phone) {
		return ""
	}
	return phone[:3] + "****" + phone[7:]
}

func smsDigest(value string) string {
	mac := hmac.New(sha256.New, auth.JWTSecret())
	_, _ = mac.Write([]byte("chimii-sms-login:" + value))
	return hex.EncodeToString(mac.Sum(nil))
}

func (h *Handler) smsEnabled() bool {
	return h.SMSService != nil && h.SMSService.Configured()
}

// A phone doesn't prove membership in an email allowlist. Apply this gate
// both before spending a message and immediately before creating an account.
func (h *Handler) phoneAccount(ctx context.Context, q *db.Queries, phone string) (db.User, bool, error) {
	user, err := q.GetUserByPhone(ctx, pgtype.Text{String: phone, Valid: true})
	if !isNotFound(err) {
		return user, false, err
	}
	if !h.cfg.AllowSignup || len(h.cfg.AllowedEmails) > 0 || len(h.cfg.AllowedEmailDomains) > 0 {
		return db.User{}, false, ErrSignupProhibited
	}
	return db.User{}, true, nil
}

func writePhoneAccountError(w http.ResponseWriter, err error) {
	if errors.Is(err, ErrSignupProhibited) {
		writeError(w, http.StatusForbidden, err.Error())
		return
	}
	writeError(w, http.StatusInternalServerError, "failed to access account")
}

func (h *Handler) sendPhoneCode(w http.ResponseWriter, r *http.Request, phone string) {
	if !h.smsEnabled() {
		writeError(w, http.StatusServiceUnavailable, "sms login unavailable")
		return
	}
	ctx := r.Context()
	_, isNew, err := h.phoneAccount(ctx, h.Queries, phone)
	if err != nil {
		writePhoneAccountError(w, err)
		return
	}
	code, err := generateCode()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to generate code")
		return
	}
	target := smsDigest(phone)
	id, err := h.Queries.ReserveSMSCode(ctx, target)
	if isNotFound(err) {
		writeError(w, http.StatusTooManyRequests, "please wait before requesting another code")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to reserve verification code")
		return
	}
	if err := h.SMSService.SendVerificationCode(ctx, phone, code, isNew); err != nil {
		cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Second)
		defer cancel()
		_ = h.Queries.CancelSMSCode(cleanup, db.CancelSMSCodeParams{TargetHash: target, ChallengeID: id})
		writeError(w, http.StatusBadGateway, "failed to send sms verification code")
		return
	}
	n, err := h.Queries.ActivateSMSCode(ctx, db.ActivateSMSCodeParams{
		TargetHash: target, ChallengeID: id, CodeHash: smsDigest(phone + ":" + code),
	})
	if err != nil || n != 1 {
		writeError(w, http.StatusInternalServerError, "failed to activate verification code")
		return
	}
	_ = h.Queries.DeleteExpiredSMSCodes(ctx)
	writeJSON(w, http.StatusOK, map[string]string{"message": "Verification code sent"})
}

func (h *Handler) verifyPhoneCode(w http.ResponseWriter, r *http.Request, phone, code string) {
	if !h.smsEnabled() {
		writeError(w, http.StatusServiceUnavailable, "sms login unavailable")
		return
	}
	if !isSixDigitCode(code) {
		writeError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}
	ctx := r.Context()
	tx, err := h.TxStarter.Begin(ctx)
	if err != nil {
		writePhoneAccountError(w, err)
		return
	}
	defer tx.Rollback(ctx)
	q := h.Queries.WithTx(tx)
	matched, err := q.VerifySMSCode(ctx, db.VerifySMSCodeParams{
		TargetHash: smsDigest(phone), CodeHash: smsDigest(phone + ":" + code),
	})
	if isNotFound(err) {
		writeError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}
	if err != nil {
		writePhoneAccountError(w, err)
		return
	}
	if !matched {
		// Persist the failed attempt, including concurrent guesses.
		if err := tx.Commit(ctx); err != nil {
			writePhoneAccountError(w, err)
			return
		}
		writeError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}
	user, isNew, err := h.phoneAccount(ctx, q, phone)
	if err != nil {
		writePhoneAccountError(w, err)
		return
	}
	if isNew {
		user, err = q.CreatePhoneUser(ctx, db.CreatePhoneUserParams{
			Name: "Chimii " + randomID()[:6], Email: randomID() + phoneEmailSuffix,
			Phone: pgtype.Text{String: phone, Valid: true},
		})
		if err != nil {
			writePhoneAccountError(w, err)
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		writePhoneAccountError(w, err)
		return
	}
	h.finishCodeLogin(w, r, user, isNew)
}
