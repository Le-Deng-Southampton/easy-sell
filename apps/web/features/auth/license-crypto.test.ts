import assert from "node:assert/strict";
import test from "node:test";
import {
  createLicenseCode,
  hashDeviceId,
  hashLicenseCode,
  normalizeLicenseCode
} from "./license-crypto";
import { activateSoftwareLicense, DEMO_LICENSE_CODE } from "./license-repository";

test("normalizes activation codes before hashing", () => {
  assert.equal(normalizeLicenseCode(" yjs_abcd_1234_ef56 "), "YJS-ABCD-1234-EF56");
  assert.equal(
    hashLicenseCode("YJS-ABCD-1234-EF56"),
    hashLicenseCode(" yjs_abcd_1234_ef56 ")
  );
});

test("generates codes in the supported format", () => {
  assert.match(createLicenseCode(), /^YJS(?:-[A-F0-9]{4}){5}$/);
});

test("device identifiers are one-way hashed", () => {
  const digest = hashDeviceId("desktop-device-123456");
  assert.equal(digest.length, 64);
  assert.equal(digest.includes("desktop-device"), false);
});

test("demo activation creates a customer-only licensed session", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const result = await activateSoftwareLicense({
      code: DEMO_LICENSE_CODE,
      deviceId: "desktop-test-device-1234"
    });
    assert.equal(result.session.authMode, "license");
    assert.equal(result.session.accountLicensed, true);
    assert.equal(result.context.accessMode, "license");
    assert.equal(result.context.member.permissions.includes("admin:manage"), false);
    assert.equal(result.context.member.permissions.includes("billing:manage"), true);
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});
