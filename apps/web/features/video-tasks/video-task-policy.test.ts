import assert from "node:assert/strict";
import { test } from "node:test";
import { buildVideoTaskRecord, normalizeVideoTaskInput } from "./video-task-policy";

test("normalizeVideoTaskInput accepts script video generation input", () => {
  const input = normalizeVideoTaskInput({
    type: "video_generation",
    scriptId: " script_1 ",
    provider: " mock-video "
  });

  assert.equal(input.type, "video_generation");
  assert.equal(input.scriptId, "script_1");
  assert.equal(input.packageId, null);
  assert.equal(input.provider, "mock-video");
});

test("normalizeVideoTaskInput accepts digital human avatar input", () => {
  const input = normalizeVideoTaskInput({
    type: "digital_human_generation",
    scriptId: "script_2",
    avatarId: " avatar_a "
  });

  assert.equal(input.type, "digital_human_generation");
  assert.equal(input.scriptId, "script_2");
  assert.equal(input.avatarId, "avatar_a");
});

test("normalizeVideoTaskInput accepts auto editing package input", () => {
  const input = normalizeVideoTaskInput({
    type: "auto_editing",
    packageId: " package_1 "
  });

  assert.equal(input.type, "auto_editing");
  assert.equal(input.scriptId, null);
  assert.equal(input.packageId, "package_1");
});

test("normalizeVideoTaskInput rejects missing required refs", () => {
  assert.throws(() => normalizeVideoTaskInput({ type: "video_generation" }), /scriptId is required/);
  assert.throws(() => normalizeVideoTaskInput({ type: "auto_editing" }), /packageId is required/);
});

test("buildVideoTaskRecord creates a stable task view", () => {
  const record = buildVideoTaskRecord({
    id: "job_1",
    type: "video_generation",
    scriptId: "script_1",
    packageId: null,
    provider: "mock-video-provider",
    status: "queued",
    outputUrl: null,
    error: null,
    createdAt: new Date("2026-07-10T12:00:00.000Z")
  });

  assert.equal(record.id, "job_1");
  assert.equal(record.status, "queued");
  assert.equal(record.createdAt, "2026-07-10T12:00:00.000Z");
});
