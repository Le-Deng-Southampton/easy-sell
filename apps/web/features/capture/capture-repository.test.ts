import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertNoForbiddenCaptureFields,
  CaptureInputError,
  normalizeCapturedPageInput
} from "./capture-repository";

test("capture accepts only a direct Douyin video page and visible fields", () => {
  const result = normalizeCapturedPageInput({
    productId: "product_1",
    sourceUrl: "https://www.douyin.com/video/123456789?previous_page=app_code_link",
    title: "页面标题",
    author: "作者",
    visibleText: "页面上可见的文案",
    likes: 120,
    comments: 8,
    shares: 3,
    authorizationConfirmed: true
  });
  assert.equal(result.sourceUrl, "https://www.douyin.com/video/123456789");
  assert.equal(result.likes, 120);
});

test("capture rejects short links and non-video pages", () => {
  assert.throws(
    () =>
      normalizeCapturedPageInput({
        productId: "product_1",
        sourceUrl: "https://v.douyin.com/example",
        title: "标题",
        visibleText: "文案",
        authorizationConfirmed: true
      }),
    CaptureInputError
  );
});

test("capture requires an explicit authorization confirmation", () => {
  assert.throws(
    () =>
      normalizeCapturedPageInput({
        productId: "product_1",
        sourceUrl: "https://www.douyin.com/video/123456789",
        title: "标题",
        visibleText: "页面可见文案"
      }),
    /请确认/
  );
});

test("capture rejects cookies, raw html and authorization material", () => {
  assert.throws(() => assertNoForbiddenCaptureFields({ title: "x", cookies: "secret" }), /cookies/);
  assert.throws(() => assertNoForbiddenCaptureFields({ nested: { rawHtml: "<html>" } }), /rawHtml/);
  assert.throws(() => assertNoForbiddenCaptureFields({ authorization: "Bearer secret" }), /authorization/);
});
