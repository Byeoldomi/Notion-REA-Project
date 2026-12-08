import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db/client";

export const runtime = "nodejs";

export async function GET() {
  const db = getDatabase();
  const rows = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC"
    )
    .all() as Array<{ name: string }>;

  return NextResponse.json({
    status: "ok",
    database: "sqlite",
    tables: rows.map((row) => row.name),
  });
}
