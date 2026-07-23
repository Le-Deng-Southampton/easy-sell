import assert from "node:assert/strict";
import { test } from "node:test";
import { buildVideoTaskRecord, normalizeVideoTaskInput } from "./video-task-policy";

test("normalizeVideoTaskInput accepts script video generation input", () => {
  const input = normalizeVideoTaskInput({
    type: "video_generation",
    scriptId: " script_1 ",
    provider: " mock-video-provider ",
    approvalConfirmed: true,
    aspectRatio: "1:1",
    captions: false,
    language: " en-US ",
    qualityMode: "quality"
  });

  assert.equal(input.type, "video_generation");
  assert.equal(input.scriptId, "script_1");
  assert.equal(input.packageId, null);
  assert.equal(input.provider, "mock-video-provider");
  assert.deepEqual(input.configuration, {
    aspectRatio: "1:1",
    captions: false,
    language: "en-US",
    qualityMode: "quality",
    approvalConfirmed: true
  });
});

test("normalizeVideoTaskInput accepts digital human avatar input", () => {
  const input = normalizeVideoTaskInput({
    type: "digital_human_generation",
    scriptId: "script_2",
    avatarId: " avatar_a ",
    approvalConfirmed: true
  });

  assert.equal(input.type, "digital_human_generation");
  assert.equal(input.scriptId, "script_2");
  assert.equal(input.avatarId, "avatar_a");
});

test("normalizeVideoTaskInput accepts auto editing package input", () => {
  const input = normalizeVideoTaskInput({
    type: "auto_editing",
    packageId: " package_1 ",
    approvalConfirmed: true
  });

  assert.equal(input.type, "auto_editing");
  assert.equal(input.scriptId, null);
  assert.equal(input.packageId, "package_1");
});

test("normalizeVideoTaskInput rejects missing required refs", () => {
  assert.throws(() => normalizeVideoTaskInput({ type: "video_generation", approvalConfirmed: true }), /scriptId is required/);
  assert.throws(() => normalizeVideoTaskInput({ type: "auto_editing", approvalConfirmed: true }), /packageId is required/);
});

test("normalizeVideoTaskInput requires approval and validates production options", () => {
  assert.throws(
    () => normalizeVideoTaskInput({ type: "video_generation", scriptId: "script_1" }),
    /approvalConfirmed must be true/
  );
  assert.throws(
    () => normalizeVideoTaskInput({ type: "video_generation", scriptId: "script_1", approvalConfirmed: true, aspectRatio: "4:3" }),
    /aspectRatio must be one of/
  );
  assert.throws(
    () => normalizeVideoTaskInput({ type: "video_generation", scriptId: "script_1", approvalConfirmed: true, qualityMode: "ultra" }),
    /qualityMode must be economy or quality/
  );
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
    configuration: {
      aspectRatio: "9:16",
      captions: true,
      language: "zh-CN",
      qualityMode: "economy",
      approvalConfirmed: true
    },
    createdAt: new Date("2026-07-10T12:00:00.000Z")
  });

  assert.equal(record.id, "job_1");
  assert.equal(record.status, "queued");
  assert.equal(record.configuration.approvalConfirmed, true);
  assert.equal(record.createdAt, "2026-07-10T12:00:00.000Z");
});

test("buildVideoTaskRecord keeps legacy rows readable without inventing approval", () => {
  const record = buildVideoTaskRecord({
    id: "legacy_job",
    type: "video_generation",
    scriptId: "script_1",
    packageId: null,
    provider: "mock-video-provider",
    status: "queued",
    outputUrl: null,
    error: null,
    configuration: {},
    createdAt: new Date("2026-07-10T12:00:00.000Z")
  });

  assert.equal(record.configuration.aspectRatio, "9:16");
  assert.equal(record.configuration.approvalConfirmed, false);
});
