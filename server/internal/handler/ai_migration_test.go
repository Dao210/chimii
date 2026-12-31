package handler

import (
	"context"
	"os"
	"testing"
)

// Exercise the real up/down SQL on a populated, private schema. Compare every
// pre-existing row, including the message sequence, leases and result ids.
func TestSharedAIRoundTrip(t *testing.T) {
	_, pool, _ := buildTestDB(t)
	ctx := context.Background()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	exec := func(sql string) {
		t.Helper()
		if _, err := tx.Exec(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
	migrate := func(dir string) {
		t.Helper()
		sql, err := os.ReadFile("../../migrations/302_shared_ai_sessions." + dir + ".sql")
		if err != nil {
			t.Fatal(err)
		}
		exec(string(sql))
	}
	migrate("down")
	exec(`UPDATE build_session SET creation_id=gen_random_uuid(), status='completed';
 WITH seed AS (SELECT gen_random_uuid() id, v.kind FROM (VALUES ('circuit'),('auto')) v(kind))
 INSERT INTO build_session(id,conversation_id,workspace_id,creator_user_id,client_request_id,kind,prompt,status,circuit_creation_id,revision,recipe)
 SELECT id,id,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),kind,'fixture',CASE WHEN kind='auto' THEN 'queued' ELSE 'completed' END,CASE WHEN kind='circuit' THEN gen_random_uuid() END,3,'{"checkpoint":true}' FROM seed;
 INSERT INTO build_message(conversation_id,session_id,role,kind,content,event_key) SELECT conversation_id,id,'user','message',prompt,'fixture' FROM build_session;
 INSERT INTO build_job(workspace_id,session_id,attempts) SELECT workspace_id,id,1 FROM build_session WHERE kind='auto';`)
	snapshot := func() string {
		var v string
		if err := tx.QueryRow(ctx, `SELECT jsonb_build_array((SELECT jsonb_agg(s ORDER BY id) FROM build_session s),(SELECT jsonb_agg(m ORDER BY sequence) FROM build_message m),(SELECT jsonb_agg(j ORDER BY id) FROM build_job j))::text`).Scan(&v); err != nil {
			t.Fatal(err)
		}
		return v
	}
	before := snapshot()
	migrate("up")
	var n int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM ai_session WHERE (app_id,workflow,result_id IS NOT NULL) IN (('build','brick',true),('circuit','circuit',true),('','auto',false))`).Scan(&n); err != nil || n != 3 {
		t.Fatal(n, err)
	}
	migrate("down")
	if before != snapshot() {
		t.Fatal("migration changed existing session data")
	}
	migrate("up")
	exec(`UPDATE ai_session SET app_id='math',workflow='explain' WHERE workflow='auto'`)
	down, err := os.ReadFile("../../migrations/302_shared_ai_sessions.down.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = tx.Exec(ctx, string(down)); err == nil {
		t.Fatal("lossy downgrade accepted")
	}
}
