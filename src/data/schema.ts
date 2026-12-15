import { z } from "zod";

export const PalElementSchema = z.enum([
  "neutral",
  "fire",
  "water",
  "grass",
  "electric",
  "ice",
  "ground",
  "dark",
  "dragon",
]);

export const WORK_SUITABILITY_IDS = [
  "kindling",
  "watering",
  "planting",
  "electricity",
  "handiwork",
  "gathering",
  "lumbering",
  "mining",
  "medicine",
  "cooling",
  "transporting",
  "farming",
] as const;

export const WorkSuitabilityIdSchema = z.enum(WORK_SUITABILITY_IDS);
export type WorkSuitabilityId = z.infer<typeof WorkSuitabilityIdSchema>;

export const GenderRuleSchema = z.enum([
  "ANY",
  "PARENT_A_MALE_PARENT_B_FEMALE",
  "PARENT_A_FEMALE_PARENT_B_MALE",
]);

export const PassiveSkillSchema = z.object({
  id: z.string().min(1),
  nameKo: z.string().min(1),
  nameEn: z.string().min(1),
  descKo: z.string().default(""),
  rank: z.number().int(),
});

export const PalSpeciesSchema = z.object({
  id: z.string().min(1),
  dexNo: z.string().min(1),
  dexNumber: z.number().int().positive(),
  dexSuffix: z.string(),
  nameKo: z.string().min(1),
  nameEn: z.string().min(1),
  elements: z.array(PalElementSchema).min(1).max(2),
  combiRank: z.number().int(),
  combiRankOrder: z.number().int(),
  selfBreedOnly: z.boolean(),
  uniqueOnly: z.boolean(),
  iconUrl: z.string().optional(),
  foodAmount: z.number().int().min(0).max(10).default(0),
  nocturnal: z.boolean().default(false),
  workSuitabilities: z
    .partialRecord(WorkSuitabilityIdSchema, z.number().int().min(1).max(10))
    .default({}),
  innatePassiveIds: z.array(z.string()).default([]),
  partnerSkillNameKo: z.string().optional(),
});

export const SpecialCombinationSchema = z.object({
  parentA: z.string().min(1),
  parentB: z.string().min(1),
  child: z.string().min(1),
  genderRule: GenderRuleSchema,
});

export const BreedingDatasetSchema = z.object({
  version: z.string().min(1),
  sourceKind: z.enum(["published", "fixture"]),
  sourceAdapter: z.string().min(1),
  sourceRef: z.string().min(1),
  generatedAt: z.string().min(1),
  sha256: z.string().min(1),
  species: z.array(PalSpeciesSchema).min(1),
  specialCombinations: z.array(SpecialCombinationSchema),
  passiveSkills: z.array(PassiveSkillSchema).default([]),
});

export const DatasetManifestSchema = z.object({
  version: z.string().min(1),
  sourceAdapter: z.string().min(1),
  sourceRef: z.string().min(1),
  generatedAt: z.string().min(1),
  sha256: z.string().min(1),
  speciesCount: z.number().int().positive(),
  specialCount: z.number().int().nonnegative(),
  iconCount: z.number().int().nonnegative(),
  snapshotPath: z.string().min(1),
});

export const PalStatsSchema = z.object({
  hp: z.number().int().nonnegative(),
  meleeAttack: z.number().int().nonnegative(),
  shotAttack: z.number().int().nonnegative(),
  defense: z.number().int().nonnegative(),
  workSpeed: z.number().int().nonnegative(),
  runSpeed: z.number().int().nonnegative(),
  rideSprintSpeed: z.number().int().nonnegative(),
  stamina: z.number().int().nonnegative(),
  rarity: z.number().int().nonnegative(),
  maleProbability: z.number().int().min(0).max(100),
});

export const PalBossSpawnSchema = z.object({
  level: z.number().int().nonnegative(),
  mapX: z.number().int(),
  mapY: z.number().int(),
  uPct: z.number().min(0).max(100),
  vPct: z.number().min(0).max(100),
  mapId: z.enum(["main", "tree"]),
});

export const MapCellSchema = z.tuple([z.number(), z.number()]);

export const PalHabitatSchema = z.object({
  dayCells: z.array(MapCellSchema),
  nightCells: z.array(MapCellSchema),
  treeDayCells: z.array(MapCellSchema),
  treeNightCells: z.array(MapCellSchema),
  bossSpawns: z.array(PalBossSpawnSchema),
  regions: z.array(z.string()),
  wildLevelMin: z.number().int().positive().nullable(),
  wildLevelMax: z.number().int().positive().nullable(),
});

export const PalDetailEntrySchema = z.object({
  descriptionKo: z.string(),
  partnerSkillDescKo: z.string(),
  stats: PalStatsSchema,
  habitat: PalHabitatSchema,
});

export const PalDetailsDatasetSchema = z.object({
  version: z.string().min(1),
  generatedAt: z.string().min(1),
  hasTreeMap: z.boolean(),
  details: z.record(z.string(), PalDetailEntrySchema),
});

export type PalSpecies = z.infer<typeof PalSpeciesSchema>;
export type PassiveSkill = z.infer<typeof PassiveSkillSchema>;
export type SpecialCombination = z.infer<typeof SpecialCombinationSchema>;
export type GenderRule = z.infer<typeof GenderRuleSchema>;
export type BreedingDataset = z.infer<typeof BreedingDatasetSchema>;
export type DatasetManifest = z.infer<typeof DatasetManifestSchema>;
export type PalStats = z.infer<typeof PalStatsSchema>;
export type PalBossSpawn = z.infer<typeof PalBossSpawnSchema>;
export type PalHabitat = z.infer<typeof PalHabitatSchema>;
export type PalDetailEntry = z.infer<typeof PalDetailEntrySchema>;
export type PalDetailsDataset = z.infer<typeof PalDetailsDatasetSchema>;
