import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const raw = execFileSync("npm", ["pack", "--dry-run", "--json"], {
  encoding: "utf8",
  env: {
    ...process.env,
    npm_config_cache: path.join(os.tmpdir(), "turnstile-edge-kit-npm-cache"),
  },
});
const parsed = JSON.parse(raw);
const pkg = Array.isArray(parsed) ? parsed[0] : parsed;
const files = (pkg?.files ?? []).map((entry) => entry.path);

const required = [
  "dist/index.js",
  "dist/index.d.ts",
  "dist/hono.js",
  "dist/hono.d.ts",
  "dist/react.js",
  "dist/react.d.ts",
  "README.md",
  "LICENSE",
  "package.json",
];
const forbidden = [/^\.env/, /^src\//, /^tests\//, /^node_modules\//, /^\.github\//];

for (const req of required) {
  if (!files.includes(req)) {
    console.error(`Missing required tarball file: ${req}`);
    process.exit(1);
  }
}

for (const file of files) {
  if (forbidden.some((re) => re.test(file))) {
    console.error(`Forbidden file included in npm tarball: ${file}`);
    process.exit(1);
  }
}

console.log(`npm pack smoke OK (${String(files.length)} files): ${files.join(", ")}`);
