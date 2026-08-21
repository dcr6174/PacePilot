import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = join(root, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

const errors = [];
if (manifest.manifest_version !== 3) errors.push("manifest_version must be 3");
if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) errors.push("version must use x.y.z format");
if (!manifest.action?.default_popup) errors.push("action.default_popup is required");
if (!manifest.background?.service_worker) errors.push("background.service_worker is required");

const referencedFiles = new Set([
  manifest.action?.default_popup,
  manifest.options_page,
  manifest.background?.service_worker,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
  ...(manifest.content_scripts || []).flatMap((entry) => [...(entry.js || []), ...(entry.css || [])])
].filter(Boolean));

for (const file of referencedFiles) {
  if (!existsSync(join(root, file))) errors.push(`Missing manifest file: ${file}`);
}

for (const file of ["background.js", "content.js", "popup.js", "options.js"]) {
  const result = spawnSync(process.execPath, ["--check", join(root, file)], { encoding: "utf8" });
  if (result.status !== 0) errors.push(`${file}: ${result.stderr.trim()}`);
}

if (errors.length) {
  console.error(`PacePilot validation failed:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}

console.log(`PacePilot ${manifest.version} passed manifest, file, and JavaScript validation.`);
