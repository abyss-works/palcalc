import fs from "node:fs";
import path from "node:path";
import {
  BreedingDatasetSchema,
  DatasetManifestSchema,
} from "../../src/data/schema.ts";
import { runGoldenChecks } from "./golden.ts";

function main() {
  const manifestPath = path.resolve(process.cwd(), "public/data/manifest.json");
  const snapshotPath = path.resolve(
    process.cwd(),
    "public/data/breeding-latest.json",
  );

  if (!fs.existsSync(manifestPath) || !fs.existsSync(snapshotPath)) {
    throw new Error("Published snapshot missing. Run pnpm data:publish first.");
  }

  const manifest = DatasetManifestSchema.parse(
    JSON.parse(fs.readFileSync(manifestPath, "utf8")),
  );
  const dataset = BreedingDatasetSchema.parse(
    JSON.parse(fs.readFileSync(snapshotPath, "utf8")),
  );

  if (manifest.sha256 !== dataset.sha256) {
    throw new Error(
      `SHA-256 mismatch: manifest=${manifest.sha256} vs dataset=${dataset.sha256}`,
    );
  }

  const golden = runGoldenChecks(dataset);
  if (golden.failed.length > 0) {
    throw new Error(`Golden check failed:\n- ${golden.failed.join("\n- ")}`);
  }

  console.log(
    `[data:verify] PASS (${dataset.version}): ${dataset.species.length} species, ${dataset.specialCombinations.length} special combos, ${manifest.iconCount} icons, ${golden.passed}/${golden.passed} golden checks.`,
  );
}

main();
