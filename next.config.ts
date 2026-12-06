import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // A self-contained server in .next/standalone for the Docker image (#54).
  // Vercel ignores this and builds as usual.
  output: "standalone",
};

export default nextConfig;
