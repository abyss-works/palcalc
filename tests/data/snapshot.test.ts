import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BreedingDatasetSchema,
  DatasetManifestSchema,
  PalDetailsDatasetSchema,
} from "@/data/schema";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");
const MANIFEST_PATH = path.join(PUBLIC_DIR, "data", "manifest.json");
const SNAPSHOT_PATH = path.join(PUBLIC_DIR, "data", "breeding-latest.json");
const DETAILS_PATH = path.join(PUBLIC_DIR, "data", "pal-details.json");
const WORLD_MAP_PATH = path.join(PUBLIC_DIR, "assets", "map", "world-map.webp");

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

    const untranslatedKo = dataset.species.filter(
      (sp) => !/[가-힣]/.test(sp.nameKo),
    );
    expect(
      untranslatedKo.map((sp) => `${sp.dexNo} ${sp.id}`),
    ).toEqual([]);

    const speciesById = new Map(dataset.species.map((sp) => [sp.id, sp]));
    expect(speciesById.get("WindChimes")?.nameKo).toBe("건다리");
    expect(speciesById.get("WindChimes")?.nameEn).toBe("Hangyu");
    expect(speciesById.get("WindChimes_Ice")?.nameKo).toBe("유령건다리");
    expect(speciesById.get("WindChimes_Ice")?.nameEn).toBe("Hangyu Cryst");

    const withIcons = dataset.species.filter((sp) => Boolean(sp.iconUrl));
    expect(withIcons.length).toBe(dataset.species.length);

    for (const sp of withIcons) {
      const iconPath = path.join(PUBLIC_DIR, sp.iconUrl!.replace(/^\//, ""));
      expect(fs.existsSync(iconPath), `missing icon ${iconPath}`).toBe(true);
      expect(fs.statSync(iconPath).size).toBeGreaterThan(100);
    }
  });

  it("includes work suitabilities, food amount, ranch pals, and official passive skills", () => {
    const dataset = BreedingDatasetSchema.parse(
      JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8")),
    );

    const ranchPals = dataset.species.filter(
      (sp) => (sp.workSuitabilities.farming ?? 0) >= 1,
    );
    expect(ranchPals.length).toBeGreaterThanOrEqual(20);

    const withFood = dataset.species.filter((sp) => sp.foodAmount > 0);
    expect(withFood.length).toBeGreaterThanOrEqual(250);

    expect(dataset.passiveSkills.length).toBeGreaterThanOrEqual(50);
    const passiveMap = new Map(dataset.passiveSkills.map((p) => [p.id, p]));
    expect(passiveMap.get("Legend")?.nameKo).toBe("전설");
    expect(passiveMap.get("CraftSpeed_up2")?.nameKo).toBe("장인 기질");

    const speciesMap = new Map(dataset.species.map((s) => [s.id, s]));
    expect(speciesMap.get("Anubis")?.workSuitabilities.handiwork).toBeGreaterThanOrEqual(4);
    expect(speciesMap.get("Anubis")?.workSuitabilities.mining).toBeGreaterThanOrEqual(3);
    expect(speciesMap.get("JetDragon")?.workSuitabilities.gathering).toBeGreaterThanOrEqual(3);
  });

  it("publishes valid pal-details snapshot with habitats, field bosses, and world map", () => {
    const dataset = BreedingDatasetSchema.parse(
      JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8")),
    );
    const details = PalDetailsDatasetSchema.parse(
      JSON.parse(fs.readFileSync(DETAILS_PATH, "utf8")),
    );

    expect(Object.keys(details.details).length).toBe(dataset.species.length);
    expect(details.details["CowPal"]?.habitat.dayCells.length).toBeGreaterThan(0);
    expect(details.details["JetDragon"]?.habitat.bossSpawns.length).toBeGreaterThan(0);
    expect(details.details["WindChimes"]?.descriptionKo).toMatch(/[가-힣]/);
    expect(details.details["WindChimes_Ice"]?.descriptionKo).toMatch(/[가-힣]/);
    expect(fs.existsSync(WORLD_MAP_PATH)).toBe(true);
    expect(fs.statSync(WORLD_MAP_PATH).size).toBeGreaterThan(10000);
  });
});
