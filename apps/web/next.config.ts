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
};

export default nextConfig;
