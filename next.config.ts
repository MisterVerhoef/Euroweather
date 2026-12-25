import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function createNextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  const isVercel = Boolean(process.env.VERCEL);

  return {
    distDir: isDev ? ".next-dev" : ".next",
    ...(isVercel ? {} : { output: "standalone" }),
    compress: true,
    poweredByHeader: false,
    productionBrowserSourceMaps: false,
    images: {
      unoptimized: true,
    },
    devIndicators: false,
    allowedDevOrigins: ["*.run.app", "localhost", "127.0.0.1"],
    experimental: {
      webpackMemoryOptimizations: true,
      optimizePackageImports: [
        "@deck.gl/core",
        "@deck.gl/geo-layers",
        "@deck.gl/layers",
        "@deck.gl/maplibre",
        "@loaders.gl/3d-tiles",
      ],
      ...(isDev ? { turbopackSourceMaps: false } : {}),
    },
    ...(process.env.TURBOPACK
      ? {}
      : {
          webpack: (config: { watchOptions?: Record<string, unknown> }, { dev }: { dev: boolean }) => {
            if (dev) {
              config.watchOptions = {
                ...config.watchOptions,
                ignored: /[\\/](?:\.git|node_modules|\.next|\.next-dev|\.playwright-cli)[\\/]/,
              };
            }
            return config;
          },
        }),
    // deck.gl / loaders.gl ship modern ESM; only transpile for production builds
    // so dev server cold-start does not recompile 12 WebGL packages on boot.
    ...(isDev
      ? {}
      : {
          transpilePackages: [
            "@deck.gl/core",
            "@deck.gl/maplibre",
            "@deck.gl/geo-layers",
            "@deck.gl/layers",
            "@deck.gl/mesh-layers",
            "@loaders.gl/core",
            "@loaders.gl/3d-tiles",
            "@loaders.gl/gltf",
            "@luma.gl/core",
            "@luma.gl/engine",
            "@luma.gl/shadertools",
            "@luma.gl/webgl",
          ],
        }),
  };
}
