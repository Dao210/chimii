# Register a built-in Chimii app

Each JSON file describes one app shipped with the release. The file name, stable ID,
URL segment and Go package name match. Start with [hanzi](hanzi.json) for practice
or [circuit](circuit.json) for AI and saved work. A Web-only app can start with
this manifest in `math.json`.

```json
{
  "id": "math",
  "order": 40,
  "clients": ["web"],
  "childViews": [""],
  "features": ["practice"]
}
```

## Client entry points

1. Use a unique order and a lowercase alphanumeric ID beginning with a letter.
   Add `nav.<id>` to the four `packages/views/locales/*/layout.json` files.
2. Add only the routes you ship. Web uses
   `apps/web/app/[workspaceSlug]/(dashboard)/<id>/page.tsx`. Desktop binds a lazy
   route in `apps/desktop/src/renderer/src/routes.tsx`. Mobile uses
   `apps/mobile/app/(app)/[workspace]/(tabs)/<id>.tsx` and needs a `mobile` title
   and Ionicons icon in the manifest. Share pure functions and types with mobile.
3. Use `paths.workspace(slug)[id]()` for shared navigation. In `childViews`,
   `""` means the root, a name means that exact subpage and `"*"` includes all
   subpages. Server authorization is enforced independently.
4. The clients advertise supported IDs through `X-Client-Capabilities`. Older
   clients without the header receive the original three IDs. Changing pins on
   a client preserves settings it cannot display. Pinning controls navigation only.

## Server module

Use `server/internal/apps/<id>/` for the app's own rules, routes and cleanup.
Avoid imports from other applications. The shared packages under
`server/internal/platform/` have no dependency on the HTTP handlers or app modules.

- Export an `API` interface and `Routes` as in
  [hanzi/routes.go](../../server/internal/apps/hanzi/routes.go). Bind the HTTP
  method, path under `/api/<id>/`, child action and handler together with
  `registry.Bind`. An empty action excludes child sessions. The HTTP adapter in
  `server/internal/handler/` implements the interface. Resolve identity with
  `access.Current` and check role, workspace and resource ownership on the server.
- Implement `Cleanup` on the supplied transaction. A valid parent ID scopes removal
  to one parent. An absent parent ID scopes it to the workspace. Return every
  failure so the caller can roll back. Use `workspace.LockWrite` before dependent
  writes. Keep workspace and member locks in that order.
- For durable AI, add `"ai"` and a unique `workflow` such as `"explain"`.
  Supply a handler method such as
  `processMath(ctx, work context.Context, turn ai.Turn) error`. Check membership,
  request identity and capacity in the submission transaction. Call `h.AI.Submit`
  with the app ID and workflow, commit, then call `h.AI.Notify()`. Use the bounded
  work context for model calls. Save resumable checkpoints with `WithLease` and
  complete with `Reply` or `Finish`. See the
  [recovery test](../../server/internal/handler/ai_extension_test.go).
  A new workflow is dispatched by its key. The existing `auto` creation prompt
  only routes between brick and circuit.
- To publish work, add `"creations"`, a unique `creation.kind` and a
  `creation.detail` route segment. Supply a scoped `summary.sql` matching
  [the circuit projection](../../server/internal/apps/circuit/summary.sql).
  Use `{{kind}}` for the source and filter ownership inside the source query.
  The generated query orders by time, ID and kind before paging. Keep full
  documents in the app. Mobile has its own detail and progress adapters.

## Generate and verify

Run from the repository root and include the generated files with the change.

```sh
pnpm generate:apps
make sqlc
pnpm check:apps
pnpm typecheck
pnpm test
make test
```

Use an isolated test database for integration tests. Exercise old client headers,
parent and child requests, cross-family denial, duplicate requests, cancellation,
task resumption and removal. Verify the other apps still open with the new entry
unpinned. Changes to generated paths, routing and source bindings are checked in CI.

## Upgrading through migration 302

Drain old workers and stop writes before applying
[migration 302](../../server/migrations/302_shared_ai_sessions.up.sql).
The session, message and job tables are renamed in place. The workflow `brick`
belongs to `build`, `circuit` belongs to `circuit`, and `auto` is pending routing.
Deploy the matching API and workers together. Check counts, result references,
message sequences and recovery of pending jobs before resuming traffic.
The down migration refuses sessions that the previous schema cannot represent.
Installed clients retain their existing `/api/build/` endpoints.

Model usage logs include estimated USD only when the exact model has applicable
rates in `CHIMII_LLM_PRICES_JSON`. Keys are model IDs. Rates use USD per million
tokens for `input`, `output`, `cache_read` and `cache_write`.
