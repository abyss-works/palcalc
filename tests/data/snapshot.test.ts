import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BreedingDatasetSchema,
  DatasetManifestSchema,
} from "@/data/schema";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");
const MANIFEST_PATH = path.join(PUBLIC_DIR, "data", "manifest.json");
const SNAPSHOT_PATH = path.join(PUBLIC_DIR, "data", "breeding-latest.json");

describe("published breeding snapshot", () => {
  it("has valid manifest and matching SHA-256 digest", () => {
    const manifestRaw = fs.readFileSync(MANIFEST_PATH, "utf8");
    const snapshotRaw = fs.readFileSync(SNAPSHOT_PATH, "utf8");
    const manifest = DatasetManifestSchema.parse(JSON.parse(manifestRaw));
    const dataset = BreedingDatasetSchema.parse(JSON.parse(snapshotRaw));

    expect(manifest.sha256).toBe(dataset.sha256);
    expect(manifest.version).toBe(dataset.version);
    expect(manifest.speciesCount).toBe(dataset.species.length);
    expect(manifest.specialCount).toBe(dataset.specialCombinations.length);
    expect(dataset.species.length).toBeGreaterThanOrEqual(250);
  });

  it("provides Korean/English names and WebP portrait assets for all playable species", () => {
    const dataset = BreedingDatasetSchema.parse(
      JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8")),
    );

    const missingNames = dataset.species.filter(
      (sp) => sp.nameKo.trim().length === 0 || sp.nameEn.trim().length === 0,
    );
    expect(missingNames).toHaveLength(0);

    const withIcons = dataset.species.filter((sp) => Boolean(sp.iconUrl));
    expect(withIcons.length).toBe(dataset.species.length);

    for (const sp of withIcons) {
      const iconPath = path.join(PUBLIC_DIR, sp.iconUrl!.replace(/^\//, ""));
      expect(fs.existsSync(iconPath), `missing icon ${iconPath}`).toBe(true);
      expect(fs.statSync(iconPath).size).toBeGreaterThan(100);
    }
  });
});
