import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));
const distPath = resolve(projectRoot, "dist");

if (dirname(distPath) !== projectRoot || basename(distPath) !== "dist") {
  throw new Error(`Unexpected Sites output path: ${distPath}`);
}

rmSync(distPath, { recursive: true, force: true });

const vinextCli = fileURLToPath(
  new URL("../node_modules/vinext/dist/cli.js", import.meta.url),
);
const result = spawnSync(process.execPath, [vinextCli, "build"], {
  cwd: projectRoot,
  env: { ...process.env, SITES_BUILD: "1" },
  stdio: "inherit",
});

if (result.error) {
  throw result.error;
}

process.exit(result.status ?? 1);
