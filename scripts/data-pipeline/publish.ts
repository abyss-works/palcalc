import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import {
  BreedingDatasetSchema,
  DatasetManifestSchema,
  type GenderRule,
  type PalSpecies,
  type PassiveSkill,
  type SpecialCombination,
  type WorkSuitabilityId,
} from "../../src/data/schema.ts";
import type { PalElementId } from "../../src/design-system/tokens.ts";
import {
  gameVersions,
  palLocalizations,
  palSpecies,
  passiveSkills,
  specialCombinations,
} from "../../src/server/db/schema.ts";
import { openPipelineDb } from "./db.ts";
import { runGoldenChecks } from "./golden.ts";

function formatDexNo(num: number, suffix: string): string {
  const padded = String(num).padStart(3, "0");
  return suffix ? `#${padded}${suffix}` : `#${padded}`;
}

async function main() {
  const extractedIconsDir = path.resolve(process.cwd(), "data/extracted/icons");
  const extractedManifestPath = path.resolve(
    process.cwd(),
    "data/extracted/raw/icons_manifest.json",
  );
  const publicDataDir = path.resolve(process.cwd(), "public/data");
  const publicIconsDir = path.resolve(process.cwd(), "public/assets/pals");

  fs.mkdirSync(publicDataDir, { recursive: true });
  fs.mkdirSync(publicIconsDir, { recursive: true });

  const iconManifest: Record<string, string> = fs.existsSync(
    extractedManifestPath,
  )
    ? (JSON.parse(fs.readFileSync(extractedManifestPath, "utf8")) as Record<
        string,
        string
      >)
    : {};
  const iconByLower = new Map<string, string>();
  for (const [stem, file] of Object.entries(iconManifest)) {
    iconByLower.set(stem.toLowerCase(), file);
  }

  const { db, client } = await openPipelineDb();
  try {
    const [active] = await db
      .select()
      .from(gameVersions)
      .where(eq(gameVersions.isActive, true))
      .orderBy(desc(gameVersions.id))
      .limit(1);

    if (!active) {
      throw new Error("No active version in data/palcalc.db. Run pnpm data:sync first.");
    }

    const spRows = await db
      .select()
      .from(palSpecies)
      .where(eq(palSpecies.versionId, active.id));
    const locRows = await db
      .select()
      .from(palLocalizations)
      .where(eq(palLocalizations.versionId, active.id));
    const scRows = await db
      .select()
      .from(specialCombinations)
      .where(eq(specialCombinations.versionId, active.id));
    const psRows = await db
      .select()
      .from(passiveSkills)
      .where(eq(passiveSkills.versionId, active.id));

    const koByPal = new Map<string, string>();
    const enByPal = new Map<string, string>();
    for (const l of locRows) {
      if (l.locale === "ko") koByPal.set(l.palId, l.displayName);
      if (l.locale === "en") enByPal.set(l.palId, l.displayName);
    }

    let copiedIcons = 0;
    const species: PalSpecies[] = spRows
      .map((r) => {
        const stem = `t_${r.palId.toLowerCase()}_icon_normal`;
        const srcFile = iconByLower.get(stem);
        let iconUrl: string | undefined;

        if (srcFile) {
          const srcPath = path.join(extractedIconsDir, srcFile);
          if (fs.existsSync(srcPath)) {
            const destPath = path.join(publicIconsDir, `${r.palId}.webp`);
            fs.copyFileSync(srcPath, destPath);
            iconUrl = `/assets/pals/${r.palId}.webp`;
            copiedIcons++;
          }
        } else if (r.iconPath) {
          const existing = path.resolve(
            process.cwd(),
            "public",
            r.iconPath.replace(/^\//, ""),
          );
          if (fs.existsSync(existing)) {
            iconUrl = r.iconPath;
            copiedIcons++;
          }
        }

        return {
          id: r.palId,
          dexNo: formatDexNo(r.dexNo, r.dexSuffix),
          dexNumber: r.dexNo,
          dexSuffix: r.dexSuffix,
          nameKo: koByPal.get(r.palId) ?? r.palId,
          nameEn: enByPal.get(r.palId) ?? r.palId,
          elements: JSON.parse(r.elementsJson) as PalElementId[],
          combiRank: r.combiRank,
          combiRankOrder: r.combiRankOrder,
          selfBreedOnly: r.selfBreedOnly,
          uniqueOnly: r.uniqueOnly,
          iconUrl,
          foodAmount: r.foodAmount,
          nocturnal: r.nocturnal,
          workSuitabilities: JSON.parse(
            r.workSuitabilitiesJson,
          ) as Partial<Record<WorkSuitabilityId, number>>,
          innatePassiveIds: JSON.parse(r.innatePassivesJson) as string[],
          partnerSkillNameKo: r.partnerSkillNameKo ?? undefined,
        };
      })
      .sort(
        (a, b) =>
          a.dexNumber - b.dexNumber ||
          a.dexSuffix.localeCompare(b.dexSuffix) ||
          a.id.localeCompare(b.id),
      );

    const specials: SpecialCombination[] = scRows
      .map((r) => ({
        parentA: r.parentAId,
        parentB: r.parentBId,
        child: r.childId,
        genderRule: r.genderRule as GenderRule,
      }))
      .sort(
        (a, b) =>
          a.child.localeCompare(b.child) ||
          a.parentA.localeCompare(b.parentA) ||
          a.parentB.localeCompare(b.parentB),
      );

    const passiveList: PassiveSkill[] = psRows
      .map((r) => ({
        id: r.skillId,
        nameKo: r.nameKo,
        nameEn: r.nameEn,
        descKo: r.descKo,
        rank: r.rank,
      }))
      .sort((a, b) => b.rank - a.rank || a.nameKo.localeCompare(b.nameKo, "ko"));

    const canonicalPayload = JSON.stringify({
      species,
      specialCombinations: specials,
      passiveSkills: passiveList,
    });
    const sha256 = crypto
      .createHash("sha256")
      .update(canonicalPayload)
      .digest("hex");

    const dataset = BreedingDatasetSchema.parse({
      version: active.patchTag,
      sourceKind: "published",
      sourceAdapter: active.sourceAdapter,
      sourceRef: active.sourceRef,
      generatedAt: active.importedAt,
      sha256,
      species,
      specialCombinations: specials,
      passiveSkills: passiveList,
    });

    const golden = runGoldenChecks(dataset);
    if (golden.failed.length > 0) {
      throw new Error(`Golden check failed during publish: ${golden.failed.join("; ")}`);
    }

    const snapshotPath = path.join(publicDataDir, "breeding-latest.json");
    fs.writeFileSync(snapshotPath, JSON.stringify(dataset, null, 2) + "\n", "utf8");

    const manifest = DatasetManifestSchema.parse({
      version: dataset.version,
      sourceAdapter: dataset.sourceAdapter,
      sourceRef: dataset.sourceRef,
      generatedAt: dataset.generatedAt,
      sha256: dataset.sha256,
      speciesCount: dataset.species.length,
      specialCount: dataset.specialCombinations.length,
      iconCount: copiedIcons,
      snapshotPath: "/data/breeding-latest.json",
    });

    fs.writeFileSync(
      path.join(publicDataDir, "manifest.json"),
      JSON.stringify(manifest, null, 2) + "\n",
      "utf8",
    );

    console.log(
      `[data:publish] Published ${dataset.version}: ${dataset.species.length} species, ${dataset.specialCombinations.length} special combos, ${copiedIcons} WebP icons (sha256=${sha256.slice(0, 12)})`,
    );
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error("[data:publish] Failed:", err);
  process.exit(1);
});
