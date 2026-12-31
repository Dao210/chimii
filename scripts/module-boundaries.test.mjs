import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative, dirname, sep } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const ids = readdirSync("contracts/apps")
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5));
const read = (file) => readFileSync(file, "utf8");
const files = (dir, pattern) =>
  readdirSync(dir, { recursive: true })
    .filter((f) => pattern.test(f) && !/\.test\.|_test\.go$/.test(f))
    .map((f) => resolve(dir, f));

test("app modules do not import siblings", () => {
  for (const id of ids) {
    for (const path of files("server/internal/apps/" + id, /\.go$/)) {
      for (const [, dependency] of read(path).matchAll(
        /"github\.com\/chimii-ai\/chimii\/server\/internal\/(?:apps\/)?(\w+)/g,
      )) {
        assert.ok(
          dependency === id || !ids.includes(dependency),
          path + " imports " + dependency,
        );
      }
    }
    for (const root of ["packages/core", "packages/views"]) {
      const folder = resolve(root, id);
      if (!readdirSync(root).includes(id)) continue;
      for (const path of files(folder, /\.tsx?$/)) {
        for (const [, spec] of read(path).matchAll(
          /(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g,
        )) {
          const dependency = spec.startsWith(".")
            ? relative(resolve(root), resolve(dirname(path), spec)).split(
                sep,
              )[0]
            : spec.match(/^@chimii\/(?:core|views)\/(\w+)/)?.[1];
          assert.ok(
            dependency === id || !ids.includes(dependency),
            path + " imports " + spec,
          );
        }
      }
    }
  }
});

test("shared platform packages stay independent of apps and HTTP dispatch", () => {
  for (const path of files("server/internal/platform", /\.go$/)) {
    const code = read(path);
    for (const id of [...ids, "apps", "handler", "middleware"]) {
      assert.ok(
        !code.includes("/internal/" + id + '"') &&
          !code.includes("/internal/" + id + "/"),
        path + " imports " + id,
      );
    }
  }
});
