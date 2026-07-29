import { defineConfig } from "tsup";

// Bundles src/ into one file per format. Dependencies and peerDependencies are
// external by default, so only this SDK's own code is inlined.
export default defineConfig({
  entry: ["src/index.ts"],
  outDir: "dist",
  format: ["cjs", "esm"],
  dts: true,
  clean: true,
  sourcemap: false,
  target: "es2020",
});
