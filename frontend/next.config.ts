import type { NextConfig } from "next";

const ignoredWatchPaths = [
  "**/stitch - UI components/**",
  "**/*.html",
  "**/*.zip",
  "**/errors*.txt",
  "**/tmp_convert*.js",
];

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "http://127.0.0.1:8000/api/:path*",
      },
      {
        source: "/metrics",
        destination: "http://127.0.0.1:8000/metrics",
      },
    ];
  },
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: ignoredWatchPaths,
      };
    }

    return config;
  },
};

export default nextConfig;
