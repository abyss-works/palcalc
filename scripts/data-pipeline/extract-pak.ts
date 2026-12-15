import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_STEAM_PAKS =
  "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Palworld\\Pal\\Content\\Paks";

const USMAP_URL =
  "https://raw.githubusercontent.com/PalworldModding/UsefulFiles/master/Mappings.usmap";

function parseArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

async function main() {
  const pakDir =
    parseArg("--pak-dir") ?? process.env.PALWORLD_PAK_DIR ?? DEFAULT_STEAM_PAKS;
  const outDir = path.resolve(
    process.cwd(),
    parseArg("--out") ?? "data/extracted",
  );
  const cacheDir = path.join(outDir, ".cache");
  const usmapPath = path.join(cacheDir, "Mappings.usmap");

  if (!fs.existsSync(pakDir)) {
    throw new Error(
      `PALWORLD_PAK_DIR not found: ${pakDir}. Pass --pak-dir <path> or set PALWORLD_PAK_DIR.`,
    );
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  if (!fs.existsSync(usmapPath)) {
    console.log(`[data:extract] Downloading Mappings.usmap...`);
    const res = await fetch(USMAP_URL);
    if (!res.ok) {
      throw new Error(`Failed to fetch Mappings.usmap: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(usmapPath, buf);
  }

  const extractorDir = path.resolve(
    process.cwd(),
    "scripts/data-pipeline/pak-extractor",
  );
  console.log(`[data:extract] Building palcalc-pak-extractor image...`);
  const build = spawnSync(
    "docker",
    ["build", "-t", "palcalc-pak-extractor", extractorDir],
    { stdio: "inherit" },
  );
  if (build.status !== 0) {
    process.exit(build.status ?? 1);
  }

  const skipIcons = process.argv.includes("--skip-icons");
  const containerArgs = ["/paks", "/out"];
  if (skipIcons) containerArgs.push("--skip-icons");

  console.log(`[data:extract] Extracting from ${pakDir} -> ${outDir}...`);
  const run = spawnSync(
    "docker",
    [
      "run",
      "--rm",
      "-v",
      `${pakDir}:/paks:ro`,
      "-v",
      `${outDir}:/out`,
      "palcalc-pak-extractor",
      ...containerArgs,
    ],
    { stdio: "inherit" },
  );
  if (run.status !== 0) {
    process.exit(run.status ?? 1);
  }

  console.log(`[data:extract] Extraction complete: ${outDir}`);
}

main().catch((err) => {
  console.error("[data:extract] Failed:", err);
  process.exit(1);
});
