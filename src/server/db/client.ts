import "server-only";
import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const DEFAULT_DB_PATH = path.resolve(process.cwd(), "data/palcalc.db");

export function createServerDb(dbPath = DEFAULT_DB_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const client: Client = createClient({
    url: `file:${dbPath.replace(/\\/g, "/")}`,
  });
  const db = drizzle(client, { schema });
  return { db, client };
}
