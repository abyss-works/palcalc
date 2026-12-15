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

export const GenderRuleSchema = z.enum([
  "ANY",
  "PARENT_A_MALE_PARENT_B_FEMALE",
  "PARENT_A_FEMALE_PARENT_B_MALE",
]);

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

export type PalSpecies = z.infer<typeof PalSpeciesSchema>;
export type SpecialCombination = z.infer<typeof SpecialCombinationSchema>;
export type GenderRule = z.infer<typeof GenderRuleSchema>;
export type BreedingDataset = z.infer<typeof BreedingDatasetSchema>;
export type DatasetManifest = z.infer<typeof DatasetManifestSchema>;
