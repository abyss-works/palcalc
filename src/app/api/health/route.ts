import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DatasetManifestSchema } from "@/data/schema";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    const manifestPath = path.join(
      process.cwd(),
      "public",
      "data",
      "manifest.json",
    );
    const raw = fs.readFileSync(manifestPath, "utf8");
    const manifest = DatasetManifestSchema.parse(JSON.parse(raw));
    return NextResponse.json(
      {
        status: "ok",
        version: manifest.version,
        speciesCount: manifest.speciesCount,
        specialCount: manifest.specialCount,
        iconCount: manifest.iconCount,
        sha256: manifest.sha256,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        version: null,
        speciesCount: 0,
        specialCount: 0,
        iconCount: 0,
        sha256: null,
      },
      { status: 200 },
    );
  }
}
