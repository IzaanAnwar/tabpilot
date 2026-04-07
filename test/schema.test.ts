import test from "node:test";
import assert from "node:assert/strict";
import { ApplyRequestSchema, SnapshotRequestSchema } from "../src/actions";

test("schemas accept minimal valid payloads", () => {
  const apply = ApplyRequestSchema.parse({
    actions: [{ type: "goto", url: "https://example.com", waitUntil: "domcontentloaded" }],
  });
  assert.equal(apply.actions.length, 1);

  const snap = SnapshotRequestSchema.parse({});
  assert.ok(snap);
});

test("schemas reject invalid action types", () => {
  assert.throws(() => ApplyRequestSchema.parse({ actions: [{ type: "nope" }] }));
});

