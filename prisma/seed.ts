import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.upsert({
    where: { email: "demo@example.com" },
    update: {},
    create: {
      email: "demo@example.com",
      name: "Demo Admin",
      status: "active"
    }
  });

  const plan = await prisma.plan.create({
    data: {
      name: "免费套餐",
      priceCents: 0,
      quotaJson: {
        product_analysis: 5,
        competitor_breakdown: 3,
        script_generation: 10,
        shot_plan_generation: 10,
        compliance_check: 10,
        package_export: 3,
        rewrite_generation: 5,
        batch_generation: 2,
        platform_rewrite: 5,
        video_generation: 2,
        digital_human_generation: 1,
        auto_editing: 2
      },
      featuresJson: {
        cloudAccess: true,
        batchGeneration: true,
        desktopClient: true,
        videoProvider: true,
        digitalHuman: true,
        autoEditing: true
      }
    }
  });

  const org = await prisma.organization.create({
    data: {
      name: "演示团队",
      ownerId: user.id,
      planId: plan.id
    }
  });

  await prisma.organizationMember.create({
    data: {
      orgId: org.id,
      userId: user.id,
      status: "active"
    }
  });

  const product = await prisma.product.create({
    data: {
      orgId: org.id,
      name: "茶树控油净痘精华液",
      category: "美妆",
      price: "129",
      brandTone: "专业、克制、可信",
      status: "ready"
    }
  });

  await prisma.productSellingPoint.createMany({
    data: [
      { productId: product.id, title: "控油清爽", description: "适合油痘肌日常护理表达" },
      { productId: product.id, title: "温和不刺激", description: "避免医疗化承诺，强调使用感" }
    ]
  });

  await prisma.featureFlag.createMany({
    data: [
      { key: "batch_generation", enabled: true, scope: "global" },
      { key: "desktop_client", enabled: true, scope: "global" },
      { key: "video_provider", enabled: true, scope: "global" }
    ],
    skipDuplicates: true
  });

  await prisma.systemSetting.upsert({
    where: { key: "desktop_web_url" },
    update: { valueJson: { url: "http://localhost:3000" } },
    create: { key: "desktop_web_url", valueJson: { url: "http://localhost:3000" } }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
