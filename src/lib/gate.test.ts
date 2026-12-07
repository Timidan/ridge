import assert from "node:assert/strict";
import { test } from "node:test";
import { restricted } from "./gate.ts";

test("claims are refused from countries World restricts, and when the country is unknown", () => {
  for (const country of ["US", "gb", "FR", "XX", "", null, undefined, "T1"]) assert.equal(restricted(country), true, String(country));
  for (const country of ["NG", "BR", "in"]) assert.equal(restricted(country), false, country);
});
