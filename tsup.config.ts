import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/cli.ts"],
  outDir: "dist",
  format: ["cjs"],
  target: "node18",
  platform: "node",
  clean: true,
  sourcemap: false,
  dts: false,
  splitting: false,
  shims: false,
  outExtension() {
    return { js: ".cjs" };
  },
});
