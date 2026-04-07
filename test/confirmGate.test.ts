import test from "node:test";
import assert from "node:assert/strict";
import { actionNeedsConfirm, locatorLooksRisky } from "../src/confirmGate";

test("locatorLooksRisky detects risky text", () => {
  assert.equal(locatorLooksRisky({ kind: "text", text: "Apply now" }), true);
  assert.equal(locatorLooksRisky({ kind: "role", role: "button", name: "Send" }), true);
  assert.equal(locatorLooksRisky({ kind: "selector", selector: "button.like" }), true);
  assert.equal(locatorLooksRisky({ kind: "text", text: "Open details" }), false);
});

test("actionNeedsConfirm respects mode and overrides", () => {
  assert.equal(
    actionNeedsConfirm(
      { type: "click", target: { kind: "text", text: "Apply" }, forceConfirm: false },
      "risky",
    ),
    true,
  );
  assert.equal(
    actionNeedsConfirm(
      { type: "click", target: { kind: "text", text: "Open" }, forceConfirm: true },
      "risky",
    ),
    true,
  );
  assert.equal(
    actionNeedsConfirm(
      { type: "click", target: { kind: "text", text: "Apply" }, forceConfirm: true },
      "off",
    ),
    false,
  );
  assert.equal(actionNeedsConfirm({ type: "sleep", ms: 10 }, "risky"), false);
});

