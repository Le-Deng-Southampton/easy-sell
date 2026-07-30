import assert from "node:assert/strict";
import test from "node:test";
import type { ProductMediaRecord } from "@content-growth/types";
import {
  arrangeMediaForCreative,
  buildAigcMetadata,
  buildPreRenderChecks,
  buildOutputChecks,
  distributeClipDurations,
  hasValidAigcMetadata,
  normalizeSubtitleTimeline,
  selectAuthorizedUserMedia,
  VideoRenderInputError
} from "./video-render-policy";

const media: ProductMediaRecord[] = [
  {
    id: "media-1",
    fileUrl: "/uploads/one.mp4",
    fileName: "one.mp4",
    mimeType: "video/mp4",
    mediaType: "video",
    width: 1080,
    height: 1920,
    durationSeconds: 4,
    source: "user_upload",
    authorizationConfirmed: true,
    createdAt: new Date(0).toISOString()
  }
];

test("selectAuthorizedUserMedia accepts authorized media owned by the product", () => {
  assert.deepEqual(selectAuthorizedUserMedia(media, ["media-1"]), media);
});

test("selectAuthorizedUserMedia rejects unknown and unauthorized media", () => {
  assert.throws(() => selectAuthorizedUserMedia(media, ["other"]), VideoRenderInputError);
  assert.throws(
    () => selectAuthorizedUserMedia([{ ...media[0], authorizationConfirmed: false }], ["media-1"]),
    /授权/
  );
});

test("clip durations always add up to exactly 30 seconds", () => {
  assert.equal(distributeClipDurations(7).reduce((sum, value) => sum + value, 0), 30);
  assert.equal(distributeClipDurations(7, "script-2").reduce((sum, value) => sum + value, 0), 30);
  assert.notDeepEqual(distributeClipDurations(3, "script-1"), distributeClipDurations(3, "script-2"));
});

test("creative media arrangement is deterministic and preserves all selected media", () => {
  const candidates = [1, 2, 3].map((index) => ({
    ...media[0],
    id: `media-${index}`,
    fileUrl: `/uploads/${index}.mp4`
  }));
  const first = arrangeMediaForCreative(candidates, "script-1");
  const repeated = arrangeMediaForCreative(candidates, "script-1");
  const second = arrangeMediaForCreative(candidates, "script-2");

  assert.deepEqual(first, repeated);
  assert.deepEqual(first.map((item) => item.id).sort(), candidates.map((item) => item.id).sort());
  assert.notDeepEqual(first, second);
});

test("AIGC metadata follows the required envelope and rejects malformed values", () => {
  const metadata = buildAigcMetadata("render-1");
  assert.equal(hasValidAigcMetadata(metadata), true);
  assert.equal(hasValidAigcMetadata('{"AIGC":{"Label":"2"}}'), false);
  assert.equal(hasValidAigcMetadata("not-json"), false);
});

test("output quality checks enforce 30 seconds and 1080 by 1920", () => {
  assert.ok(buildOutputChecks({
    durationSeconds: 30.02,
    width: 1080,
    height: 1920,
    hasAudio: true,
    blackDurationSeconds: 0,
    freezeDurationSeconds: 0,
    maxVisualSimilarity: 0.7,
    hasAigcMetadata: true
  }).every((check) => check.passed));
  const failed = buildOutputChecks({
    durationSeconds: 28,
    width: 720,
    height: 1280,
    hasAudio: false,
    blackDurationSeconds: 1,
    freezeDurationSeconds: 4,
    videoCodec: "vp9",
    audioCodec: "opus",
    maxVisualSimilarity: 0.97,
    hasAigcMetadata: false
  });
  assert.ok(failed.every((check) => !check.passed));
});

test("subtitle timeline is distributed and boundary checked", () => {
  const script = {
    id: "script-1",
    productId: "product-1",
    productName: "商品",
    angleId: null,
    angleTitle: "卖点",
    durationSeconds: 30 as const,
    title: "标题",
    hook: "开场",
    sections: [{ name: "主体", voiceover: "介绍", visualHint: "特写" }],
    cta: "行动",
    riskNotes: [],
    scriptText: "开场\n介绍\n行动",
    status: "draft",
    generationRunId: null,
    model: "test",
    versionNo: 1,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString()
  };
  const subtitles = normalizeSubtitleTimeline(script, []);
  assert.equal(subtitles.length, 3);
  assert.equal(subtitles.at(-1)?.end, 30);
  const checks = buildPreRenderChecks({ media, hasHighRiskText: false, subtitles });
  assert.equal(checks.find((check) => check.id === "subtitle_bounds")?.passed, true);
});
