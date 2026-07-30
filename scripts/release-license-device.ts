import { PrismaClient } from "@prisma/client";
import { hashLicenseCode, normalizeLicenseCode } from "../apps/web/features/auth/license-crypto";

const prisma = new PrismaClient();

async function main() {
  const code = normalizeLicenseCode(readCode(process.argv.slice(2)));
  const license = await prisma.softwareLicense.findUnique({
    where: { codeHash: hashLicenseCode(code) }
  });
  if (!license) throw new Error("未找到该软件授权。");

  const result = await prisma.deviceActivation.updateMany({
    where: { licenseId: license.id, status: "active" },
    data: { status: "released", releasedAt: new Date() }
  });
  console.log(`已解绑 ${result.count} 台设备；客户可使用原激活码绑定新设备。`);
}

function readCode(argv: string[]) {
  const index = argv.indexOf("--code");
  if (index < 0 || !argv[index + 1]) {
    throw new Error("用法：pnpm license:release-device -- --code YJS-XXXX-XXXX-XXXX-XXXX-XXXX");
  }
  return argv[index + 1];
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
