import assert from "node:assert/strict";
import test from "node:test";
import type { ProductMediaRecord } from "@content-growth/types";
import {
  buildOutputChecks,
  distributeClipDurations,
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
});

test("output quality checks enforce 30 seconds and 1080 by 1920", () => {
  assert.ok(buildOutputChecks({ durationSeconds: 30.02, width: 1080, height: 1920 }).every((check) => check.passed));
  assert.ok(buildOutputChecks({ durationSeconds: 28, width: 720, height: 1280 }).every((check) => !check.passed));
});
