import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output is only used for the Docker image (the Dockerfile copies
  // .next/standalone and runs `node server.js`). On the host we run `next start`,
  // which is incompatible with standalone output — so gate it behind DOCKER_BUILD.
  ...(process.env.DOCKER_BUILD ? { output: "standalone" as const } : {}),
  // Pre-redesign pages (removed in 4.62): old bookmarks land on their replacements.
  async redirects() {
    return [
      { source: "/summary", destination: "/", permanent: false },
      { source: "/approvals", destination: "/", permanent: false },
      { source: "/analytics", destination: "/", permanent: false },
      { source: "/activity", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
