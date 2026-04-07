const fs = require("node:fs");
const path = require("node:path");

const distDir = path.resolve(__dirname, "..", "dist");
const target = path.join(distDir, "cli.js");
const bundle = "./cli.cjs";

fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(
  target,
  `#!/usr/bin/env node\nrequire(${JSON.stringify(bundle)});\n`,
  "utf8",
);
try {
  fs.chmodSync(target, 0o755);
} catch {
  // ignore on platforms/filesystems that don't support chmod
}

