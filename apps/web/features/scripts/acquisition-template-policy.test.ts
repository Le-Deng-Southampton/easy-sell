import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProductDetail } from "@content-growth/types";
import { selectAcquisitionTemplate } from "./acquisition-template-policy";

function product(patch: Partial<ProductDetail>): ProductDetail {
  return {
    id: "product-1",
    name: "桌面收纳盒",
    category: "家居",
    price: "",
    audience: "",
    scenario: "",
    brandTone: "",
    status: "ready",
    images: [],
    media: [],
    sellingPoints: [],
    audiences: [],
    scenarios: [],
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    ...patch
  };
}

test("template routing requires real evidence before choosing a comparison structure", () => {
  const media = [1, 2].map((index) => ({
    id: `media-${index}`,
    fileUrl: `/uploads/${index}.mp4`,
    fileName: `${index}.mp4`,
    mimeType: "video/mp4",
    mediaType: "video" as const,
    width: 1080,
    height: 1920,
    durationSeconds: 5,
    source: "user_upload" as const,
    authorizationConfirmed: true,
    createdAt: new Date(0).toISOString()
  }));

  assert.equal(selectAcquisitionTemplate(product({ category: "清洁用品", media })).id, "proof_first");
  assert.equal(selectAcquisitionTemplate(product({ category: "清洁用品", media: media.slice(0, 1) })).id, "pain_stop");
  assert.equal(selectAcquisitionTemplate(product({
    sellingPoints: [
      { id: "1", title: "证据一", description: "" },
      { id: "2", title: "证据二", description: "" },
      { id: "3", title: "证据三", description: "" }
    ]
  })).id, "three_proofs");
});
