import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  transpilePackages: [
    "@content-growth/types",
    "@content-growth/ui",
    "@content-growth/utils",
    "@content-growth/ai",
    "@content-growth/video",
    "@content-growth/storage",
    "@content-growth/prompts",
    "@content-growth/compliance",
    "@content-growth/database"
  ],
  output: "standalone",
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  outputFileTracingExcludes: {
    "/*": ["../../.tools/**/*", "../../uploads/**/*", "**/*.map"]
  },
  webpack(config) {
    if (process.env.SITES_DEMO_MODE === "1") {
      config.resolve.alias["@content-growth/database"] = path.resolve(
        process.cwd(),
        "features/system/sites-database-stub.ts"
      );
    }

    return config;
  }
};

export default nextConfig;
