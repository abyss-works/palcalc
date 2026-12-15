import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import {
  BreedingDatasetSchema,
  DatasetManifestSchema,
  PalDetailsDatasetSchema,
  type GenderRule,
  type PalBossSpawn,
  type PalDetailEntry,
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

interface RawTextRow {
  TextData?: { LocalizedString?: string; SourceString?: string };
}
interface RawVec {
  X?: number;
  Y?: number;
  Z?: number;
}
interface RawDistRow {
  dayTimeLocations?: { Locations?: RawVec[] };
  nightTimeLocations?: { Locations?: RawVec[] };
}
interface RawBossRow {
  CharacterID?: string;
  Location?: RawVec;
  Level?: number;
}
interface RawWildSpawnerRow {
  SpawnerName?: string;
  SpawnerType?: string;
  Pal_1?: string;
  LvMin_1?: number;
  LvMax_1?: number;
  Pal_2?: string;
  LvMin_2?: number;
  LvMax_2?: number;
  Pal_3?: string;
  LvMin_3?: number;
  LvMax_3?: number;
}
interface RawSpawnerPlacementRow {
  SpawnerName?: string;
  LayerNames?: string[];
  PlacementType?: string;
}
interface RawMapUiRow {
  landScapeRealPositionMin?: RawVec;
  landScapeRealPositionMax?: RawVec;
}
interface RawMonsterDetailRow {
  Hp?: number;
  MeleeAttack?: number;
  ShotAttack?: number;
  Defense?: number;
  CraftSpeed?: number;
  RunSpeed?: number;
  RideSprintSpeed?: number;
  Stamina?: number;
  Rarity?: number;
  MaleProbability?: number;
  OverridePartnerSkillDescTextID?: string;
}

function readJsonOptional<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

function getText(row?: RawTextRow): string {
  return (row?.TextData?.LocalizedString || row?.TextData?.SourceString || "").trim();
}

function buildLowerLookup<T>(record: Record<string, T>): Map<string, T> {
  const map = new Map<string, T>();
  for (const [k, v] of Object.entries(record)) {
    const lower = k.toLowerCase();
    if (!map.has(lower)) map.set(lower, v);
  }
  return map;
}

function lookupInsensitive<T>(
  record: Record<string, T>,
  lowerMap: ReadonlyMap<string, T>,
  key: string,
): T | undefined {
  return record[key] ?? lowerMap.get(key.toLowerCase());
}

function cleanRichText(
  raw: string,
  palNames: ReadonlyMap<string, string>,
  itemNames: ReadonlyMap<string, string>,
  mapObjNames: ReadonlyMap<string, string>,
  uiCommon: ReadonlyMap<string, string>,
): string {
  if (!raw) return "";
  let s = raw.replace(/\r\n/g, "\n");
  s = s.replace(/<characterName\s+id=\|([^|]+)\|[^>]*\/>/gi, (_, id: string) => palNames.get(id.toLowerCase()) ?? id);
  s = s.replace(/<itemName\s+id=\|([^|]+)\|[^>]*\/>/gi, (_, id: string) => itemNames.get(id.toLowerCase()) ?? id);
  s = s.replace(/<mapObjectName\s+id=\|([^|]+)\|[^>]*\/>/gi, (_, id: string) => mapObjNames.get(id.toLowerCase()) ?? id);
  s = s.replace(/<uiCommon\s+id=\|([^|]+)\|[^>]*\/>/gi, (_, id: string) => uiCommon.get(id.toLowerCase()) ?? "");
  s = s.replace(/<img[^>]*\/>/gi, "");
  s = s.replace(/<\/?[A-Za-z0-9_]+(?:\s+[^>]*)?>/g, "");
  s = s.replace(/<\/>/g, "");
  s = s.replace(/\{[^}]+\}%/g, "일정 비율");
  s = s.replace(/\{[^}]+\}/g, "");
  s = s.replace(/\|([^|]+)\|/g, "$1");
  return s
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

function inferRegionsFromToken(token: string): string[] {
  const lower = token.toLowerCase();
  const out: string[] = [];
  if (lower.includes("dungeon")) out.push("던전");
  if (lower.includes("sakurajima") || lower.includes("sakura")) out.push("사쿠라지마");
  if (lower.includes("yamijima") || lower.includes("darkisland")) out.push("천락의 섬");
  if (lower.includes("skyisland")) out.push("하늘섬");
  if (lower.includes("yakushima")) out.push("야쿠시마");
  if (lower.includes("tropical")) out.push("열대 섬");
  if (lower.includes("iceblock")) out.push("유빙 섬");
  if (lower.includes("shipwreck")) out.push("난파선 섬");
  if (lower.includes("volcano")) out.push("화산");
  if (lower.includes("dessert") || lower.includes("desert")) out.push("사막");
  if (lower.includes("snow")) out.push("설산");
  if (lower.includes("forest")) out.push("숲");
  if (lower.includes("plain") || lower.includes("grass")) out.push("초원");
  return out;
}

function quantizeCell(uPct: number, vPct: number, step = 1.5): [number, number] {
  const qU = Math.max(0, Math.min(100, Math.round(uPct / step) * step));
  const qV = Math.max(0, Math.min(100, Math.round(vPct / step) * step));
  return [Number(qU.toFixed(1)), Number(qV.toFixed(1))];
}

function publishPalDetails(
  species: readonly PalSpecies[],
  version: string,
  generatedAt: string,
  publicDataDir: string,
) {
  const rawDir = path.resolve(process.cwd(), "data/extracted/raw");
  const mapsSrcDir = path.resolve(process.cwd(), "data/extracted/maps");
  const mapsDestDir = path.resolve(process.cwd(), "public/assets/map");
  fs.mkdirSync(mapsDestDir, { recursive: true });

  let hasTreeMap = false;
  const worldMapSrc = path.join(mapsSrcDir, "world-map.webp");
  if (fs.existsSync(worldMapSrc)) {
    fs.copyFileSync(worldMapSrc, path.join(mapsDestDir, "world-map.webp"));
  }
  const treeMapSrc = path.join(mapsSrcDir, "tree-map.webp");
  if (fs.existsSync(treeMapSrc)) {
    fs.copyFileSync(treeMapSrc, path.join(mapsDestDir, "tree-map.webp"));
    hasTreeMap = true;
  }

  const monsterRaw = readJsonOptional<Record<string, RawMonsterDetailRow>>(
    path.join(rawDir, "DT_PalMonsterParameter.json"),
  ) ?? {};
  const distRaw = readJsonOptional<Record<string, RawDistRow>>(
    path.join(rawDir, "DT_PaldexDistributionData.json"),
  ) ?? {};
  const bossRaw = readJsonOptional<Record<string, RawBossRow>>(
    path.join(rawDir, "DT_BossSpawnerLocationData.json"),
  ) ?? {};
  const mapUiRaw = readJsonOptional<Record<string, RawMapUiRow>>(
    path.join(rawDir, "DT_WorldMapUIData.json"),
  ) ?? {};
  const wildSpawnerRaw = readJsonOptional<Record<string, RawWildSpawnerRow>>(
    path.join(rawDir, "DT_PalWildSpawner.json"),
  ) ?? {};
  const placementRaw = readJsonOptional<Record<string, RawSpawnerPlacementRow>>(
    path.join(rawDir, "DT_PalSpawnerPlacement.json"),
  ) ?? {};
  const longDescRaw = readJsonOptional<Record<string, RawTextRow>>(
    path.join(rawDir, "DT_PalLongDescriptionText_ko.json"),
  ) ?? {};
  const partnerDescRaw = readJsonOptional<Record<string, RawTextRow>>(
    path.join(rawDir, "DT_PalFirstActivatedInfoText_ko.json"),
  ) ?? {};
  const itemNamesRaw = readJsonOptional<Record<string, RawTextRow>>(
    path.join(rawDir, "DT_ItemNameText_ko.json"),
  ) ?? {};
  const mapObjNamesRaw = readJsonOptional<Record<string, RawTextRow>>(
    path.join(rawDir, "DT_MapObjectNameText_ko.json"),
  ) ?? {};
  const uiCommonRaw = readJsonOptional<Record<string, RawTextRow>>(
    path.join(rawDir, "DT_UI_Common_Text_ko.json"),
  ) ?? {};

  const mainMinX = mapUiRaw.MainMap?.landScapeRealPositionMin?.X ?? -1099400;
  const mainMaxX = mapUiRaw.MainMap?.landScapeRealPositionMax?.X ?? 349400;
  const mainMinY = mapUiRaw.MainMap?.landScapeRealPositionMin?.Y ?? -724400;
  const mainMaxY = mapUiRaw.MainMap?.landScapeRealPositionMax?.Y ?? 724400;

  const treeMinX = mapUiRaw.Tree?.landScapeRealPositionMin?.X ?? 347351.5;
  const treeMaxX = mapUiRaw.Tree?.landScapeRealPositionMax?.X ?? 689148.5;
  const treeMinY = mapUiRaw.Tree?.landScapeRealPositionMin?.Y ?? -818197.0;
  const treeMaxY = mapUiRaw.Tree?.landScapeRealPositionMax?.Y ?? -476400.0;

  const projectCoord = (
    ueX: number,
    ueY: number,
  ): { mapId: "main" | "tree"; uPct: number; vPct: number } | null => {
    if (
      ueX >= mainMinX &&
      ueX <= mainMaxX &&
      ueY >= mainMinY &&
      ueY <= mainMaxY
    ) {
      const uPct = Number((((ueY - mainMinY) / (mainMaxY - mainMinY)) * 100).toFixed(1));
      const vPct = Number((((mainMaxX - ueX) / (mainMaxX - mainMinX)) * 100).toFixed(1));
      return { mapId: "main", uPct, vPct };
    }
    if (
      ueX >= treeMinX &&
      ueX <= treeMaxX &&
      ueY >= treeMinY &&
      ueY <= treeMaxY
    ) {
      const uPct = Number((((ueY - treeMinY) / (treeMaxY - treeMinY)) * 100).toFixed(1));
      const vPct = Number((((treeMaxX - ueX) / (treeMaxX - treeMinX)) * 100).toFixed(1));
      return { mapId: "tree", uPct, vPct };
    }
    return null;
  };

  const toInGameXY = (ueX: number, ueY: number): [number, number] => [
    Math.round((ueY - 157900) / 459),
    Math.round((ueX + 123900) / 459),
  ];

  const palNameMap = new Map<string, string>();
  const speciesIdByLower = new Map<string, string>();
  for (const sp of species) {
    palNameMap.set(sp.id.toLowerCase(), sp.nameKo);
    speciesIdByLower.set(sp.id.toLowerCase(), sp.id);
  }

  const itemNameMap = new Map<string, string>();
  for (const [k, v] of Object.entries(itemNamesRaw)) {
    const id = k.startsWith("ITEM_NAME_") ? k.slice("ITEM_NAME_".length) : k;
    const t = getText(v);
    if (t) itemNameMap.set(id.toLowerCase(), t);
  }

  const mapObjNameMap = new Map<string, string>();
  for (const [k, v] of Object.entries(mapObjNamesRaw)) {
    const id = k.startsWith("MAPOBJECT_NAME_") ? k.slice("MAPOBJECT_NAME_".length) : k;
    const t = getText(v);
    if (t) mapObjNameMap.set(id.toLowerCase(), t);
  }

  const uiCommonMap = new Map<string, string>();
  for (const [k, v] of Object.entries(uiCommonRaw)) {
    const t = getText(v);
    if (t) uiCommonMap.set(k.toLowerCase(), t);
  }

  const longDescLower = buildLowerLookup(longDescRaw);
  const partnerDescLower = buildLowerLookup(partnerDescRaw);

  // Index spawner placements by SpawnerName
  const placementLayersBySpawner = new Map<string, string[]>();
  for (const row of Object.values(placementRaw)) {
    const name = row.SpawnerName?.trim();
    if (!name) continue;
    const layers = placementLayersBySpawner.get(name) ?? [];
    if (row.LayerNames) layers.push(...row.LayerNames);
    if (row.PlacementType) layers.push(row.PlacementType);
    placementLayersBySpawner.set(name, layers);
  }

  // Index wild regions & levels per Pal
  const regionsByPal = new Map<string, Set<string>>();
  const lvMinByPal = new Map<string, number>();
  const lvMaxByPal = new Map<string, number>();

  for (const row of Object.values(wildSpawnerRaw)) {
    const spawnerName = row.SpawnerName ?? "";
    const extraTokens = placementLayersBySpawner.get(spawnerName) ?? [];
    const tokens = [spawnerName, ...extraTokens];
    const inferred = new Set<string>();
    for (const tok of tokens) {
      for (const r of inferRegionsFromToken(tok)) inferred.add(r);
    }

    const slots: Array<[string | undefined, number | undefined, number | undefined]> = [
      [row.Pal_1, row.LvMin_1, row.LvMax_1],
      [row.Pal_2, row.LvMin_2, row.LvMax_2],
      [row.Pal_3, row.LvMin_3, row.LvMax_3],
    ];
    for (const [rawPal, lvMin, lvMax] of slots) {
      if (!rawPal || rawPal === "None" || rawPal === "RowName") continue;
      const normalized = rawPal.replace(/^BOSS_/i, "");
      const palId = speciesIdByLower.get(normalized.toLowerCase());
      if (!palId) continue;

      if (!regionsByPal.has(palId)) regionsByPal.set(palId, new Set());
      const regSet = regionsByPal.get(palId)!;
      for (const r of inferred) regSet.add(r);

      if (!rawPal.startsWith("BOSS_") && typeof lvMin === "number" && lvMin > 0) {
        const curMin = lvMinByPal.get(palId);
        if (curMin === undefined || lvMin < curMin) lvMinByPal.set(palId, Math.trunc(lvMin));
      }
      if (!rawPal.startsWith("BOSS_") && typeof lvMax === "number" && lvMax > 0) {
        const curMax = lvMaxByPal.get(palId);
        if (curMax === undefined || lvMax > curMax) lvMaxByPal.set(palId, Math.trunc(lvMax));
      }
    }
  }

  // Index field boss spawns
  const bossesByPal = new Map<string, PalBossSpawn[]>();
  for (const row of Object.values(bossRaw)) {
    const rawId = row.CharacterID?.trim();
    const loc = row.Location;
    if (!rawId || !loc || typeof loc.X !== "number" || typeof loc.Y !== "number") continue;
    const normalized = rawId.replace(/^BOSS_/i, "");
    const palId = speciesIdByLower.get(normalized.toLowerCase());
    if (!palId) continue;
    const proj = projectCoord(loc.X, loc.Y);
    if (!proj) continue;
    const [mapX, mapY] = toInGameXY(loc.X, loc.Y);
    const list = bossesByPal.get(palId) ?? [];
    list.push({
      level: Math.max(1, Math.trunc(row.Level ?? 1)),
      mapX,
      mapY,
      uPct: proj.uPct,
      vPct: proj.vPct,
      mapId: proj.mapId,
    });
    bossesByPal.set(palId, list);
  }

  // Case-insensitive lookup for DT_PaldexDistributionData
  const distByLower = new Map<string, RawDistRow>();
  for (const [k, v] of Object.entries(distRaw)) {
    distByLower.set(k.toLowerCase(), v);
  }

  const details: Record<string, PalDetailEntry> = {};

  for (const sp of species) {
    const mp = monsterRaw[sp.id];
    const dist = distByLower.get(sp.id.toLowerCase());

    const dayMain = new Map<string, [number, number]>();
    const nightMain = new Map<string, [number, number]>();
    const dayTree = new Map<string, [number, number]>();
    const nightTree = new Map<string, [number, number]>();

    for (const loc of dist?.dayTimeLocations?.Locations ?? []) {
      if (typeof loc.X !== "number" || typeof loc.Y !== "number") continue;
      const proj = projectCoord(loc.X, loc.Y);
      if (!proj) continue;
      const cell = quantizeCell(proj.uPct, proj.vPct);
      const key = `${cell[0]},${cell[1]}`;
      if (proj.mapId === "main") dayMain.set(key, cell);
      else dayTree.set(key, cell);
    }

    for (const loc of dist?.nightTimeLocations?.Locations ?? []) {
      if (typeof loc.X !== "number" || typeof loc.Y !== "number") continue;
      const proj = projectCoord(loc.X, loc.Y);
      if (!proj) continue;
      const cell = quantizeCell(proj.uPct, proj.vPct);
      const key = `${cell[0]},${cell[1]}`;
      if (proj.mapId === "main") nightMain.set(key, cell);
      else nightTree.set(key, cell);
    }

    const bossSpawns = (bossesByPal.get(sp.id) ?? []).sort((a, b) => a.level - b.level);
    const regionSet = new Set<string>(regionsByPal.get(sp.id) ?? []);
    if (dayTree.size > 0 || nightTree.size > 0 || bossSpawns.some((b) => b.mapId === "tree")) {
      regionSet.add("세계수");
    }
    if (bossSpawns.length > 0) {
      regionSet.add("필드 보스");
    }

    const rawDesc = getText(
      lookupInsensitive(longDescRaw, longDescLower, `PAL_LONG_DESC_${sp.id}`),
    );
    const partnerDescKey =
      mp?.OverridePartnerSkillDescTextID && mp.OverridePartnerSkillDescTextID !== "None"
        ? mp.OverridePartnerSkillDescTextID
        : `PAL_FIRST_SPAWN_DESC_${sp.id}`;
    const rawPartnerDesc =
      getText(lookupInsensitive(partnerDescRaw, partnerDescLower, partnerDescKey)) ||
      getText(
        lookupInsensitive(
          partnerDescRaw,
          partnerDescLower,
          `PAL_FIRST_SPAWN_DESC_${sp.id}`,
        ),
      );

    details[sp.id] = {
      descriptionKo: cleanRichText(rawDesc, palNameMap, itemNameMap, mapObjNameMap, uiCommonMap),
      partnerSkillDescKo: cleanRichText(
        rawPartnerDesc,
        palNameMap,
        itemNameMap,
        mapObjNameMap,
        uiCommonMap,
      ),
      stats: {
        hp: Math.max(0, Math.trunc(mp?.Hp ?? 0)),
        meleeAttack: Math.max(0, Math.trunc(mp?.MeleeAttack ?? 0)),
        shotAttack: Math.max(0, Math.trunc(mp?.ShotAttack ?? 0)),
        defense: Math.max(0, Math.trunc(mp?.Defense ?? 0)),
        workSpeed: Math.max(0, Math.trunc(mp?.CraftSpeed ?? 100)),
        runSpeed: Math.max(0, Math.trunc(mp?.RunSpeed ?? 0)),
        rideSprintSpeed: Math.max(0, Math.trunc(mp?.RideSprintSpeed ?? 0)),
        stamina: Math.max(0, Math.trunc(mp?.Stamina ?? 100)),
        rarity: Math.max(0, Math.trunc(mp?.Rarity ?? 1)),
        maleProbability: Math.max(0, Math.min(100, Math.trunc(mp?.MaleProbability ?? 50))),
      },
      habitat: {
        dayCells: Array.from(dayMain.values()),
        nightCells: Array.from(nightMain.values()),
        treeDayCells: Array.from(dayTree.values()),
        treeNightCells: Array.from(nightTree.values()),
        bossSpawns,
        regions: Array.from(regionSet),
        wildLevelMin: lvMinByPal.get(sp.id) ?? null,
        wildLevelMax: lvMaxByPal.get(sp.id) ?? null,
      },
    };
  }

  const parsed = PalDetailsDatasetSchema.parse({
    version,
    generatedAt,
    hasTreeMap,
    details,
  });

  const outPath = path.join(publicDataDir, "pal-details.json");
  const json = JSON.stringify(parsed);
  fs.writeFileSync(outPath, json, "utf8");
  const kb = Math.round(Buffer.byteLength(json, "utf8") / 1024);
  console.log(
    `[data:publish] Published pal-details.json (${Object.keys(details).length} species, ${kb} KB, hasTreeMap=${hasTreeMap})`,
  );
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

    publishPalDetails(dataset.species, dataset.version, dataset.generatedAt, publicDataDir);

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
