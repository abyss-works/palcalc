import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import {
  BreedingDatasetSchema,
  type GenderRule,
  type PalSpecies,
  type SpecialCombination,
} from "../../src/data/schema.ts";
import type { PalElementId } from "../../src/design-system/tokens.ts";
import {
  gameVersions,
  palLocalizations,
  palSpecies,
  specialCombinations,
  syncRuns,
} from "../../src/server/db/schema.ts";
import { openPipelineDb } from "./db.ts";
import { runGoldenChecks } from "./golden.ts";

interface RawMonsterRow {
  OverrideNameTextID?: string;
  IsPal?: boolean;
  IsBoss?: boolean;
  IsTowerBoss?: boolean;
  IsRaidBoss?: boolean;
  Tribe?: string;
  BPClass?: string;
  ZukanIndex?: number;
  ZukanIndexSuffix?: string;
  ElementType1?: string;
  ElementType2?: string;
  CombiRank?: number;
  CombiDuplicatePriority?: number;
  IgnoreCombi?: boolean;
}

interface RawCombiUniqueRow {
  ParentTribeA?: string;
  ParentGenderA?: string;
  ParentTribeB?: string;
  ParentGenderB?: string;
  ChildCharacterID?: string;
}

interface RawNameRow {
  TextData?: {
    LocalizedString?: string;
    SourceString?: string;
  };
}

const ELEMENT_MAP: Record<string, PalElementId> = {
  "EPalElementType::Normal": "neutral",
  "EPalElementType::Fire": "fire",
  "EPalElementType::Water": "water",
  "EPalElementType::Leaf": "grass",
  "EPalElementType::Electricity": "electric",
  "EPalElementType::Ice": "ice",
  "EPalElementType::Earth": "ground",
  "EPalElementType::Dark": "dark",
  "EPalElementType::Dragon": "dragon",
};

function stripEnumPrefix(raw?: string): string {
  if (!raw) return "";
  const idx = raw.lastIndexOf("::");
  return idx >= 0 ? raw.slice(idx + 2) : raw;
}

function formatDexNo(num: number, suffix: string): string {
  const padded = String(num).padStart(3, "0");
  return suffix ? `#${padded}${suffix}` : `#${padded}`;
}

function parseArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

function readSteamBuildId(): string {
  const manifestPath =
    "C:\\Program Files (x86)\\Steam\\steamapps\\appmanifest_1623730.acf";
  if (fs.existsSync(manifestPath)) {
    const text = fs.readFileSync(manifestPath, "utf8");
    const m = text.match(/"buildid"\s+"(\d+)"/);
    if (m) return `steam-${m[1]}`;
  }
  return `pak-${new Date().toISOString().slice(0, 10)}`;
}

function extractNameText(row?: RawNameRow): string | undefined {
  const str = row?.TextData?.LocalizedString || row?.TextData?.SourceString;
  return str?.trim() || undefined;
}

async function main() {
  const startedAt = new Date().toISOString();
  const source = parseArg("--source") ?? "pak";
  if (source !== "pak" && source !== "upstream") {
    throw new Error(`Unsupported --source: ${source} (use pak or upstream)`);
  }

  const inputDir = path.resolve(
    process.cwd(),
    parseArg("--input") ?? "data/extracted",
  );
  const rawDir = path.join(inputDir, "raw");
  const iconsDir = path.join(inputDir, "icons");
  const patchTag = parseArg("--patch-tag") ?? readSteamBuildId();

  const mpPath = path.join(rawDir, "DT_PalMonsterParameter.json");
  const cuPath = path.join(rawDir, "DT_PalCombiUnique.json");
  const koPath = path.join(rawDir, "DT_PalNameText_ko.json");
  const enPath = path.join(rawDir, "DT_PalNameText_en.json");
  const iconManifestPath = path.join(rawDir, "icons_manifest.json");

  for (const p of [mpPath, cuPath, koPath, enPath]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Missing extracted file: ${p}. Run pnpm data:extract first.`);
    }
  }

  const monsterMap = JSON.parse(fs.readFileSync(mpPath, "utf8")) as Record<
    string,
    RawMonsterRow
  >;
  const uniqueMap = JSON.parse(fs.readFileSync(cuPath, "utf8")) as Record<
    string,
    RawCombiUniqueRow
  >;
  const koNames = JSON.parse(fs.readFileSync(koPath, "utf8")) as Record<
    string,
    RawNameRow
  >;
  const enNames = JSON.parse(fs.readFileSync(enPath, "utf8")) as Record<
    string,
    RawNameRow
  >;
  const iconManifest: Record<string, string> = fs.existsSync(iconManifestPath)
    ? (JSON.parse(fs.readFileSync(iconManifestPath, "utf8")) as Record<
        string,
        string
      >)
    : {};

  // Build lookup of icon stems (case-insensitive)
  const iconByLower = new Map<string, string>();
  for (const [stem, file] of Object.entries(iconManifest)) {
    iconByLower.set(stem.toLowerCase(), file);
  }

  // Filter playable/breedable Paldeck species (excluding boss/tower/gym/raid duplicates)
  const tribeToPalId = new Map<string, string>();
  const playableRows: Array<[string, RawMonsterRow]> = [];

  for (const [id, row] of Object.entries(monsterMap)) {
    if (!row.IsPal) continue;
    if (!row.ZukanIndex || row.ZukanIndex <= 0) continue;
    if (
      row.IsBoss ||
      row.IsTowerBoss ||
      row.IsRaidBoss ||
      /^(BOSS_|GYM_|RAID_|SUMMON_|PREDATOR_|Test_|DEBUG_|Quest_)/i.test(id) ||
      /(_Oilrig$|_Quest_)/i.test(id)
    ) {
      continue;
    }
    playableRows.push([id, row]);
    const tribe = stripEnumPrefix(row.Tribe);
    if (tribe && !tribeToPalId.has(tribe)) {
      tribeToPalId.set(tribe, id);
    }
  }

  const playableIds = new Set(playableRows.map(([id]) => id));

  // Parse unique combinations
  const crossUniqueChildren = new Set<string>();
  const selfOnlyUniqueChildren = new Set<string>();
  const specialList: SpecialCombination[] = [];

  for (const row of Object.values(uniqueMap)) {
    const tribeA = stripEnumPrefix(row.ParentTribeA);
    const tribeB = stripEnumPrefix(row.ParentTribeB);
    const childId = row.ChildCharacterID?.trim() ?? "";

    const parentA = playableIds.has(tribeA)
      ? tribeA
      : tribeToPalId.get(tribeA);
    const parentB = playableIds.has(tribeB)
      ? tribeB
      : tribeToPalId.get(tribeB);

    if (!parentA || !parentB || !playableIds.has(childId)) continue;

    if (parentA === parentB && parentA === childId) {
      selfOnlyUniqueChildren.add(childId);
      continue;
    }

    crossUniqueChildren.add(childId);

    const gA = stripEnumPrefix(row.ParentGenderA);
    const gB = stripEnumPrefix(row.ParentGenderB);
    let genderRule: GenderRule = "ANY";
    if (gA === "Male" && gB === "Female") {
      genderRule = "PARENT_A_MALE_PARENT_B_FEMALE";
    } else if (gA === "Female" && gB === "Male") {
      genderRule = "PARENT_A_FEMALE_PARENT_B_MALE";
    }

    specialList.push({
      parentA,
      parentB,
      child: childId,
      genderRule,
    });
  }

  // Build normalized PalSpecies array
  const speciesList: PalSpecies[] = [];
  for (const [id, row] of playableRows) {
    const el1 = row.ElementType1 ? ELEMENT_MAP[row.ElementType1] : undefined;
    const el2 = row.ElementType2 ? ELEMENT_MAP[row.ElementType2] : undefined;
    const elements: PalElementId[] = el1 ? [el1] : ["neutral"];
    if (el2 && el2 !== el1) elements.push(el2);

    const nameKey =
      row.OverrideNameTextID && row.OverrideNameTextID !== "None"
        ? row.OverrideNameTextID
        : `PAL_NAME_${id}`;

    const nameKo =
      extractNameText(koNames[nameKey]) ??
      extractNameText(koNames[`PAL_NAME_${id}`]) ??
      id;
    const nameEn =
      extractNameText(enNames[nameKey]) ??
      extractNameText(enNames[`PAL_NAME_${id}`]) ??
      id;

    const isSelfOnly =
      (Boolean(row.IgnoreCombi) || selfOnlyUniqueChildren.has(id)) &&
      !crossUniqueChildren.has(id);
    const isUniqueOnly = crossUniqueChildren.has(id);

    const candidateIconKey = `t_${id.toLowerCase()}_icon_normal`;
    const matchedIconFile = iconByLower.get(candidateIconKey);
    const iconUrl =
      matchedIconFile && fs.existsSync(path.join(iconsDir, matchedIconFile))
        ? `/assets/pals/${id}.webp`
        : undefined;

    speciesList.push({
      id,
      dexNo: formatDexNo(row.ZukanIndex!, row.ZukanIndexSuffix ?? ""),
      dexNumber: row.ZukanIndex!,
      dexSuffix: row.ZukanIndexSuffix ?? "",
      nameKo,
      nameEn,
      elements,
      combiRank: row.CombiRank ?? 9999,
      combiRankOrder: row.CombiDuplicatePriority ?? 999999,
      selfBreedOnly: isSelfOnly,
      uniqueOnly: isUniqueOnly,
      iconUrl,
    });
  }

  speciesList.sort(
    (a, b) =>
      a.dexNumber - b.dexNumber ||
      a.dexSuffix.localeCompare(b.dexSuffix) ||
      a.id.localeCompare(b.id),
  );

  // Deduplicate special combinations deterministically
  const uniqueSpecialsMap = new Map<string, SpecialCombination>();
  for (const s of specialList) {
    const k = `${s.parentA}|${s.parentB}|${s.child}|${s.genderRule}`;
    uniqueSpecialsMap.set(k, s);
  }
  const dedupedSpecials = Array.from(uniqueSpecialsMap.values()).sort(
    (a, b) =>
      a.child.localeCompare(b.child) ||
      a.parentA.localeCompare(b.parentA) ||
      a.parentB.localeCompare(b.parentB),
  );

  const canonicalPayload = JSON.stringify({
    species: speciesList,
    specialCombinations: dedupedSpecials,
  });
  const sha256 = crypto
    .createHash("sha256")
    .update(canonicalPayload)
    .digest("hex");

  const dataset = BreedingDatasetSchema.parse({
    version: patchTag,
    sourceKind: "published",
    sourceAdapter: source,
    sourceRef: `Pal-Windows.pak (${patchTag})`,
    generatedAt: new Date().toISOString(),
    sha256,
    species: speciesList,
    specialCombinations: dedupedSpecials,
  });

  // Run Golden Breeding Regression Gate BEFORE writing to DB
  const golden = runGoldenChecks(dataset);
  if (golden.failed.length > 0) {
    throw new Error(
      `Golden breeding regression failed (${golden.failed.length} failures):\n- ${golden.failed.join("\n- ")}`,
    );
  }
  console.log(
    `[data:sync] Golden breeding checks PASSED (${golden.passed}/${golden.passed}).`,
  );

  // Persist into canonical SQLite DB with diff summary
  const { db, client } = await openPipelineDb();
  try {
    const prevVersions = await db
      .select()
      .from(gameVersions)
      .where(eq(gameVersions.isActive, true))
      .orderBy(desc(gameVersions.id))
      .limit(1);

    let prevSpeciesCount = 0;
    let prevSpecialCount = 0;
    if (prevVersions[0]) {
      const prevSp = await db
        .select()
        .from(palSpecies)
        .where(eq(palSpecies.versionId, prevVersions[0].id));
      const prevSc = await db
        .select()
        .from(specialCombinations)
        .where(eq(specialCombinations.versionId, prevVersions[0].id));
      prevSpeciesCount = prevSp.length;
      prevSpecialCount = prevSc.length;
    }

    await db.update(gameVersions).set({ isActive: false });

    const [insertedVersion] = await db
      .insert(gameVersions)
      .values({
        patchTag: dataset.version,
        sourceAdapter: dataset.sourceAdapter,
        sourceRef: dataset.sourceRef,
        importedAt: dataset.generatedAt,
        isActive: true,
        sha256: dataset.sha256,
      })
      .returning();

    const versionId = insertedVersion.id;

    for (const sp of dataset.species) {
      await db.insert(palSpecies).values({
        versionId,
        palId: sp.id,
        dexNo: sp.dexNumber,
        dexSuffix: sp.dexSuffix,
        elementsJson: JSON.stringify(sp.elements),
        combiRank: sp.combiRank,
        combiRankOrder: sp.combiRankOrder,
        selfBreedOnly: sp.selfBreedOnly,
        uniqueOnly: sp.uniqueOnly,
        iconPath: sp.iconUrl ?? null,
      });

      await db.insert(palLocalizations).values([
        { versionId, palId: sp.id, locale: "ko", displayName: sp.nameKo },
        { versionId, palId: sp.id, locale: "en", displayName: sp.nameEn },
      ]);
    }

    for (const sc of dataset.specialCombinations) {
      await db.insert(specialCombinations).values({
        versionId,
        parentAId: sc.parentA,
        parentBId: sc.parentB,
        childId: sc.child,
        genderRule: sc.genderRule,
      });
    }

    const diffSummary = {
      previousVersionId: prevVersions[0]?.id ?? null,
      newVersionId: versionId,
      speciesCount: dataset.species.length,
      speciesDelta: dataset.species.length - prevSpeciesCount,
      specialCount: dataset.specialCombinations.length,
      specialDelta: dataset.specialCombinations.length - prevSpecialCount,
      iconsMatched: dataset.species.filter((s) => Boolean(s.iconUrl)).length,
      goldenPassed: golden.passed,
    };

    await db.insert(syncRuns).values({
      startedAt,
      finishedAt: new Date().toISOString(),
      sourceAdapter: source,
      status: "success",
      diffSummaryJson: JSON.stringify(diffSummary),
      errorMessage: null,
    });

    console.log(
      `[data:sync] Committed versionId=${versionId} (${dataset.version}) to SQLite:`,
      JSON.stringify(diffSummary),
    );
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error("[data:sync] Failed:", err);
  process.exit(1);
});
