import assert from "node:assert/strict";
import { test } from "node:test";
import { matches } from "./search.ts";

test("search ignores case and accents, and looks in every text", () => {
  assert.ok(matches(" faience ", null, "Faïence 20×20"));
  assert.ok(matches("", "anything"));
  assert.ok(!matches("pose", "Banderole", null));
});
