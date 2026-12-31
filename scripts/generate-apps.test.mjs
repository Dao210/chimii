import assert from "node:assert/strict";
import test from "node:test";
import { compileApps } from "./generate-apps.mjs";

const math = {
  id: "math",
  order: 40,
  clients: ["web"],
  features: ["practice", "ai"],
  workflow: "explain",
  childViews: ["", "practice"],
};
test("a fourth app supplies both contracts without changing the generator", () => {
  const { ts, go } = compileApps([math]);
  assert.match(ts, /appIds = \["math"\]/);
  assert.match(go, /ID:"math", Workflow:"explain"/);
});
test("fail closed on ambiguous or incomplete registrations", () => {
  for (const bad of [
    { id: "settings" },
    { clients: ["mobile"] },
    { childViews: ["../admin"] },
    { id: "math/1" },
    { workflow: "auto" },
    { creation: { kind: "math", detail: "results" } },
  ])
    assert.throws(() => compileApps([{ ...math, ...bad }]));
  assert.throws(() => compileApps([math, math]));
  assert.throws(() =>
    compileApps([math, { ...math, id: "second", order: 50 }]),
  );
});
