import { createHmac, randomBytes } from "node:crypto";

const LICENSE_CODE_PATTERN = /^YJS(?:-[A-Z0-9]{4}){3,5}$/;

export function normalizeLicenseCode(value: unknown): string {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");
  if (normalized !== "YJS-DEMO-2026" && !LICENSE_CODE_PATTERN.test(normalized)) {
    throw new Error("请输入有效的激活码");
  }
  return normalized;
}

export function normalizeDeviceId(value: unknown): string {
  const normalized = String(value ?? "").trim();
  if (normalized.length < 8 || normalized.length > 200) {
    throw new Error("无法识别当前设备，请重启软件后再试");
  }
  return normalized;
}

export function hashLicenseCode(code: string): string {
  return hashValue("license-code", normalizeLicenseCode(code));
}

export function hashDeviceId(deviceId: string): string {
  return hashValue("device-id", normalizeDeviceId(deviceId));
}

export function createLicenseCode(): string {
  const body = randomBytes(10).toString("hex").toUpperCase();
  return `YJS-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12, 16)}-${body.slice(16, 20)}`;
}

function hashValue(kind: string, value: string): string {
  return createHmac("sha256", getLicenseSecret())
    .update(`${kind}:${value}`)
    .digest("hex");
}

function getLicenseSecret(): string {
  const configured = process.env.LICENSE_CODE_SECRET?.trim();
  if (configured && configured !== "replace-me") {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("LICENSE_CODE_SECRET must be configured in production.");
  }
  return "dev-license-secret-change-me";
}
