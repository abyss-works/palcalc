import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "../../src/server/db/schema.ts";

export const DEFAULT_DB_PATH = path.resolve(process.cwd(), "data/palcalc.db");

export async function openPipelineDb(dbPath = DEFAULT_DB_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const client: Client = createClient({
    url: `file:${dbPath.replace(/\\/g, "/")}`,
  });

  await client.executeMultiple(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS game_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patch_tag TEXT NOT NULL,
      source_adapter TEXT NOT NULL,
      source_ref TEXT NOT NULL,
      imported_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      sha256 TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pal_species (
      version_id INTEGER NOT NULL REFERENCES game_versions(id) ON DELETE CASCADE,
      pal_id TEXT NOT NULL,
      dex_no INTEGER NOT NULL,
      dex_suffix TEXT NOT NULL DEFAULT '',
      elements_json TEXT NOT NULL,
      combi_rank INTEGER NOT NULL,
      combi_rank_order INTEGER NOT NULL,
      self_breed_only INTEGER NOT NULL DEFAULT 0,
      unique_only INTEGER NOT NULL DEFAULT 0,
      icon_path TEXT,
      PRIMARY KEY (version_id, pal_id)
    );

    CREATE TABLE IF NOT EXISTS pal_localizations (
      version_id INTEGER NOT NULL REFERENCES game_versions(id) ON DELETE CASCADE,
      pal_id TEXT NOT NULL,
      locale TEXT NOT NULL,
      display_name TEXT NOT NULL,
      PRIMARY KEY (version_id, pal_id, locale)
    );

    CREATE TABLE IF NOT EXISTS special_combinations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version_id INTEGER NOT NULL REFERENCES game_versions(id) ON DELETE CASCADE,
      parent_a_id TEXT NOT NULL,
      parent_b_id TEXT NOT NULL,
      child_id TEXT NOT NULL,
      gender_rule TEXT NOT NULL DEFAULT 'ANY'
    );

    CREATE TABLE IF NOT EXISTS sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      source_adapter TEXT NOT NULL,
      status TEXT NOT NULL,
      diff_summary_json TEXT NOT NULL,
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS passive_skills (
      version_id INTEGER NOT NULL REFERENCES game_versions(id) ON DELETE CASCADE,
      skill_id TEXT NOT NULL,
      name_ko TEXT NOT NULL,
      name_en TEXT NOT NULL,
      desc_ko TEXT NOT NULL DEFAULT '',
      rank INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (version_id, skill_id)
    );
  `);

  const info = await client.execute("PRAGMA table_info(pal_species)");
  const existingCols = new Set(info.rows.map((r) => String(r.name)));
  const migrations: Array<[string, string]> = [
    ["food_amount", "ALTER TABLE pal_species ADD COLUMN food_amount INTEGER NOT NULL DEFAULT 0"],
    ["nocturnal", "ALTER TABLE pal_species ADD COLUMN nocturnal INTEGER NOT NULL DEFAULT 0"],
    ["work_suitabilities_json", "ALTER TABLE pal_species ADD COLUMN work_suitabilities_json TEXT NOT NULL DEFAULT '{}'"],
    ["innate_passives_json", "ALTER TABLE pal_species ADD COLUMN innate_passives_json TEXT NOT NULL DEFAULT '[]'"],
    ["partner_skill_name_ko", "ALTER TABLE pal_species ADD COLUMN partner_skill_name_ko TEXT"],
  ];
  for (const [col, sql] of migrations) {
    if (!existingCols.has(col)) {
      await client.execute(sql);
    }
  }

  const db = drizzle(client, { schema });
  return { db, client };
}
