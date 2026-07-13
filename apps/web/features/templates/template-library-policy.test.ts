import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTemplateKind, normalizeJsonObject, parseStringList } from "./template-library-policy";

test("assertTemplateKind accepts supported template library kinds", () => {
  assert.equal(assertTemplateKind("category"), "category");
  assert.equal(assertTemplateKind("selling-point"), "selling-point");
  assert.equal(assertTemplateKind("audience"), "audience");
  assert.equal(assertTemplateKind("scenario"), "scenario");
  assert.equal(assertTemplateKind("brand-voice"), "brand-voice");
});

test("assertTemplateKind rejects unsupported kinds", () => {
  assert.throws(() => assertTemplateKind("unknown"), /Unsupported template kind/);
});

test("normalizeJsonObject accepts objects and rejects arrays", () => {
  assert.deepEqual(normalizeJsonObject({ hook: "demo" }, "content"), { hook: "demo" });
  assert.throws(() => normalizeJsonObject([], "content"), /content must be a JSON object/);
});

test("parseStringList supports arrays and newline separated text", () => {
  assert.deepEqual(parseStringList(["a", " ", "b"]), ["a", "b"]);
  assert.deepEqual(parseStringList("a\nb\n\nc"), ["a", "b", "c"]);
});
