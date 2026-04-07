import test from "node:test";
import assert from "node:assert/strict";
import { extractFirstJsonObject } from "../src/utils/extractJson";

test("extractJson tolerates leading/trailing noise", () => {
  assert.equal(extractFirstJsonObject("hi\n{ \"a\": 1 }\nbye"), '{ "a": 1 }');
});
