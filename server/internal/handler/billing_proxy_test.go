package handler

import (
	"context"
	"testing"

	"github.com/chimii-ai/chimii/server/internal/cloudfleet"
)

type fakeCloudRuntimeProxy struct {
	enabled bool
	req     cloudfleet.Request
	resp    *cloudfleet.Response
	err     error
	called  bool
}

func (f *fakeCloudRuntimeProxy) Enabled() bool {
	return f.enabled
}

func (f *fakeCloudRuntimeProxy) Do(ctx context.Context, req cloudfleet.Request) (*cloudfleet.Response, error) {
	f.called = true
	f.req = req
	if f.err != nil {
		return nil, f.err
	}
	return f.resp, nil
}

func useCloudRuntimeProxy(t *testing.T, proxy cloudRuntimeProxy) {
	t.Helper()

	prevProxy := testHandler.CloudRuntime
	testHandler.CloudRuntime = proxy
	t.Cleanup(func() { testHandler.CloudRuntime = prevProxy })
}
