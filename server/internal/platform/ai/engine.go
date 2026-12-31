// Package ai executes registered workflows using a durable PostgreSQL queue.
package ai

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"sync"
	"time"

	workspaceguard "github.com/chimii-ai/chimii/server/internal/platform/workspace"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/chimii-ai/chimii/server/pkg/llm"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const (
	workerPollInterval = time.Second
	// The durable SKIP LOCKED queue is safe across goroutines and server
	// replicas. A small local pool prevents one slow LLM request from consuming
	// the entire child-facing latency budget for unrelated families.
	workerConcurrency = 4
	// Routing/planning and two bounded scene revisions share one deadline.
	// The SQL lease lasts 570s, leaving a terminal-write margin after 540s.
	WorkerTimeout = 540 * time.Second
)

// Turn carries a previously authenticated, durably claimed session.
type Turn struct {
	Job     db.AIJob
	Session db.AISession
	Answers map[string]string
	History []map[string]string
}

// Flow receives the worker lifetime and the shorter model/compilation deadline.
type Flow func(context.Context, context.Context, Turn) error
type Key struct{ App, Workflow string }
type Store interface {
	Begin(context.Context) (pgx.Tx, error)
}
type Outcome func(context.Context, *db.Queries, pgtype.UUID) error
type Engine struct {
	queries *db.Queries
	store   Store
	outcome Outcome
	flows   map[Key]Flow
	notify  chan struct{}
	done    chan struct{}
}

func New(q *db.Queries, store Store, outcome Outcome, flows map[Key]Flow) *Engine {
	return &Engine{queries: q, store: store, outcome: outcome, flows: maps.Clone(flows), notify: make(chan struct{}, 1), done: make(chan struct{})}
}

func (w *Engine) Dispatch(ctx, runCtx context.Context, t Turn) error {
	key := Key{App: t.Session.AppID, Workflow: t.Session.Workflow}
	flow := w.flows[key]
	if flow == nil {
		return w.Fail(ctx, t.Job, "AI_WORKFLOW_UNAVAILABLE", fmt.Errorf("unregistered workflow %q", key))
	}
	id := key.App
	if id == "" {
		id = "routing"
	}
	return flow(ctx, llm.ForApp(runCtx, id), t)
}
func (w *Engine) Notify() {
	if w == nil {
		return
	}
	select {
	case w.notify <- struct{}{}:
	default:
	}
}

func (w *Engine) Run(ctx context.Context) {
	if w == nil {
		return
	}
	defer close(w.done)
	var workers sync.WaitGroup
	workers.Add(workerConcurrency)
	for range workerConcurrency {
		go func() {
			defer workers.Done()
			w.runLoop(ctx)
		}()
	}
	workers.Wait()
}

func (w *Engine) runLoop(ctx context.Context) {
	ticker := time.NewTicker(workerPollInterval)
	defer ticker.Stop()
	for {
		worked, err := w.ProcessNext(ctx)
		if err != nil && !errors.Is(err, context.Canceled) {
			slog.Error("ai worker: process job", "error", err)
		}
		if worked {
			continue
		}
		select {
		case <-ctx.Done():
			return
		case <-w.notify:
		case <-ticker.C:
		}
	}
}

func (w *Engine) WaitWithTimeout(timeout time.Duration) bool {
	if w == nil {
		return true
	}
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case <-w.done:
		return true
	case <-timer.C:
		return false
	}
}

func (w *Engine) ProcessNext(ctx context.Context) (bool, error) {
	job, err := w.queries.ClaimAIJob(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("claim ai job: %w", err)
	}
	started := time.Now()
	defer func() {
		slog.Info("ai worker: execution finished", "job_id", util.UUIDToString(job.ID), "elapsed_ms", time.Since(started).Milliseconds())
	}()
	// Leave headroom for a final fenced transaction before the lease ends.
	runCtx, cancel := context.WithTimeout(ctx, WorkerTimeout)
	defer cancel()
	session, err := w.queries.GetAISessionForWorker(runCtx, job.SessionID)
	if err != nil {
		return true, w.Retry(ctx, job, err)
	}
	if session.WorkspaceID != job.WorkspaceID {
		return true, w.Fail(ctx, job, "AI_INVALID_SESSION", errors.New("job ownership mismatch"))
	}
	if session.ExpiresAt.Valid && session.ExpiresAt.Time.Before(time.Now()) {
		return true, w.Fail(ctx, job, "BUILD_GENERATION_FAILED", errors.New("session expired"))
	}
	err = w.WithLease(runCtx, job, func(q *db.Queries) error {
		var markErr error
		session, markErr = q.MarkAISessionGenerating(runCtx, db.MarkAISessionGeneratingParams{ID: session.ID, Revision: session.Revision, LeaseToken: job.LeaseToken})
		return markErr
	})
	if errors.Is(err, pgx.ErrNoRows) {
		_, err = w.queries.CompleteAIJob(ctx, db.CompleteAIJobParams{ID: job.ID, LeaseToken: job.LeaseToken})
		if errors.Is(err, pgx.ErrNoRows) {
			err = nil
		}
		return true, err
	}
	if err != nil {
		return true, w.Retry(ctx, job, err)
	}
	answers := map[string]string{}
	if err = json.Unmarshal(session.Answers, &answers); err != nil {
		return true, w.Fail(ctx, job, "AI_INVALID_SESSION", err)
	}
	history, historyErr := w.conversationHistory(runCtx, session)
	if historyErr != nil {
		return true, w.Retry(ctx, job, historyErr)
	}

	return true, w.Dispatch(ctx, runCtx, Turn{Job: job, Session: session, Answers: answers, History: history})
}
func (w *Engine) conversationHistory(ctx context.Context, s db.AISession) ([]map[string]string, error) {
	rows, err := w.queries.ListAIMessages(ctx, db.ListAIMessagesParams{ConversationID: s.ConversationID, PageSize: 24})
	if err != nil {
		return nil, err
	}
	out := make([]map[string]string, 0, len(rows))
	for i := len(rows) - 1; i >= 0; i-- {
		v := rows[i]
		content := []rune(v.Content)
		if len(content) > 600 {
			content = content[:600]
		}
		out = append(out, map[string]string{"role": v.Role, "content": string(content)})
	}
	return out, nil
}

// All terminal writes first consume a live lease in the same transaction. A
// stale worker can neither overwrite a new question nor create a second artifact.
func (w *Engine) Finish(ctx context.Context, job db.AIJob, apply func(*db.Queries) error) error {
	tx, err := w.store.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	q := w.queries.WithTx(tx)
	session, err := q.GetAISessionForWorker(ctx, job.SessionID)
	if err != nil {
		return err
	}
	if err = workspaceguard.LockWrite(ctx, q, session.WorkspaceID, session.CreatorUserID); err != nil {
		return err
	}
	if _, err = q.LockAISessionForWorker(ctx, job.SessionID); err != nil {
		return err
	}
	if _, err = q.CompleteAIJob(ctx, db.CompleteAIJobParams{ID: job.ID, LeaseToken: job.LeaseToken}); errors.Is(err, pgx.ErrNoRows) {
		return nil
	} else if err != nil {
		return err
	}
	if err = apply(q); err != nil {
		return err
	}
	if err = w.outcome(ctx, q, job.SessionID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
func (w *Engine) Fail(ctx context.Context, job db.AIJob, code string, cause error) error {
	tx, err := w.store.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	q := w.queries.WithTx(tx)
	session, loadErr := q.GetAISessionForWorker(ctx, job.SessionID)
	if loadErr != nil {
		return loadErr
	}
	if err = workspaceguard.LockWrite(ctx, q, session.WorkspaceID, session.CreatorUserID); err != nil {
		return err
	}
	if _, err = q.LockAISessionForWorker(ctx, job.SessionID); err != nil {
		return err
	}
	if _, err = q.FailAIJob(ctx, db.FailAIJobParams{ID: job.ID, LeaseToken: job.LeaseToken, LastError: pgtype.Text{String: cause.Error(), Valid: true}}); errors.Is(err, pgx.ErrNoRows) {
		return nil
	} else if err != nil {
		return err
	}
	if err = q.FailAISession(ctx, db.FailAISessionParams{ID: job.SessionID, Error: pgtype.Text{String: code, Valid: true}}); err != nil {
		return err
	}
	if err = w.outcome(ctx, q, job.SessionID); err != nil {
		return err
	}
	if err = tx.Commit(ctx); err != nil {
		return err
	}
	slog.Warn("ai worker: permanent failure", "job_id", util.UUIDToString(job.ID), "code", code)
	return nil
}
func (w *Engine) Retry(ctx context.Context, job db.AIJob, cause error) error {
	tx, err := w.store.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	q := w.queries.WithTx(tx)
	session, loadErr := q.GetAISessionForWorker(ctx, job.SessionID)
	if loadErr != nil {
		return loadErr
	}
	if err = workspaceguard.LockWrite(ctx, q, session.WorkspaceID, session.CreatorUserID); err != nil {
		return err
	}
	if _, err = q.LockAISessionForWorker(ctx, job.SessionID); err != nil {
		return err
	}
	updated, err := q.RetryAIJob(ctx, db.RetryAIJobParams{ID: job.ID, LeaseToken: job.LeaseToken, AvailableAt: pgtype.Timestamptz{Time: time.Now().Add(time.Duration(1<<min(job.Attempts, 5)) * time.Second), Valid: true}, LastError: pgtype.Text{String: cause.Error(), Valid: true}})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if updated.Status == "failed" {
		if err = q.FailAISession(ctx, db.FailAISessionParams{ID: job.SessionID, Error: pgtype.Text{String: "BUILD_GENERATION_FAILED", Valid: true}}); err != nil {
			return err
		}
		if err = w.outcome(ctx, q, job.SessionID); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// Always lock session before job, matching answer/cancel and terminal writes.
func (w *Engine) WithLease(ctx context.Context, job db.AIJob, apply func(*db.Queries) error) error {
	tx, err := w.store.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	q := w.queries.WithTx(tx)
	if _, err = q.LockAISessionForWorker(ctx, job.SessionID); err != nil {
		return err
	}
	if _, err = q.LockAIJobLease(ctx, db.LockAIJobLeaseParams{ID: job.ID, LeaseToken: job.LeaseToken}); err != nil {
		return err
	}
	if err = apply(q); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
