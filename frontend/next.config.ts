import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The production image sets this: it ships a self-contained server instead of node_modules
  output: process.env.NEXT_OUTPUT_STANDALONE === "true" ? "standalone" : undefined,
};

export default nextConfig;
