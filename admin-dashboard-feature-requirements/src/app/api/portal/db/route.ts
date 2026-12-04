import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import type { DB } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, db });
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as { db?: DB } | DB;
    const nextDb = "db" in body && body.db ? body.db : (body as DB);
    if (!nextDb || !Array.isArray(nextDb.clients)) {
      return NextResponse.json({ ok: false, error: "Invalid portal DB payload" }, { status: 400 });
    }
    writePortalDb(nextDb);
    return NextResponse.json({ ok: true, updatedAt: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to save portal DB" },
      { status: 500 },
    );
  }
}
