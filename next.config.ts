import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["*.run.app", "localhost", "127.0.0.1"],
  // deck.gl / loaders.gl ship modern ESM that Next otherwise leaves untranspiled.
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
};

export default nextConfig;
