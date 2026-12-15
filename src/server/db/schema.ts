import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const gameVersions = sqliteTable("game_versions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  patchTag: text("patch_tag").notNull(),
  sourceAdapter: text("source_adapter").notNull(),
  sourceRef: text("source_ref").notNull(),
  importedAt: text("imported_at").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(false),
  sha256: text("sha256").notNull(),
});

export const palSpecies = sqliteTable(
  "pal_species",
  {
    versionId: integer("version_id")
      .notNull()
      .references(() => gameVersions.id, { onDelete: "cascade" }),
    palId: text("pal_id").notNull(),
    dexNo: integer("dex_no").notNull(),
    dexSuffix: text("dex_suffix").notNull().default(""),
    elementsJson: text("elements_json").notNull(),
    combiRank: integer("combi_rank").notNull(),
    combiRankOrder: integer("combi_rank_order").notNull(),
    selfBreedOnly: integer("self_breed_only", { mode: "boolean" })
      .notNull()
      .default(false),
    uniqueOnly: integer("unique_only", { mode: "boolean" })
      .notNull()
      .default(false),
    iconPath: text("icon_path"),
    foodAmount: integer("food_amount").notNull().default(0),
    nocturnal: integer("nocturnal", { mode: "boolean" }).notNull().default(false),
    workSuitabilitiesJson: text("work_suitabilities_json").notNull().default("{}"),
    innatePassivesJson: text("innate_passives_json").notNull().default("[]"),
    partnerSkillNameKo: text("partner_skill_name_ko"),
  },
  (table) => [primaryKey({ columns: [table.versionId, table.palId] })],
);

export const passiveSkills = sqliteTable(
  "passive_skills",
  {
    versionId: integer("version_id")
      .notNull()
      .references(() => gameVersions.id, { onDelete: "cascade" }),
    skillId: text("skill_id").notNull(),
    nameKo: text("name_ko").notNull(),
    nameEn: text("name_en").notNull(),
    descKo: text("desc_ko").notNull().default(""),
    rank: integer("rank").notNull().default(1),
  },
  (table) => [primaryKey({ columns: [table.versionId, table.skillId] })],
);

export const palLocalizations = sqliteTable(
  "pal_localizations",
  {
    versionId: integer("version_id")
      .notNull()
      .references(() => gameVersions.id, { onDelete: "cascade" }),
    palId: text("pal_id").notNull(),
    locale: text("locale").notNull(),
    displayName: text("display_name").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.versionId, table.palId, table.locale] }),
  ],
);

export const specialCombinations = sqliteTable(
  "special_combinations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    versionId: integer("version_id")
      .notNull()
      .references(() => gameVersions.id, { onDelete: "cascade" }),
    parentAId: text("parent_a_id").notNull(),
    parentBId: text("parent_b_id").notNull(),
    childId: text("child_id").notNull(),
    genderRule: text("gender_rule").notNull().default("ANY"),
  },
);

export const syncRuns = sqliteTable("sync_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at").notNull(),
  sourceAdapter: text("source_adapter").notNull(),
  status: text("status").notNull(),
  diffSummaryJson: text("diff_summary_json").notNull(),
  errorMessage: text("error_message"),
});
