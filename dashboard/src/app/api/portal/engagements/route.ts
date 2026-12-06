import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import type { Engagement } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, count: db.engagements.length, engagements: db.engagements });
}

export async function PATCH(req: Request) {
  const { id, patch } = (await req.json()) as { id: string; patch: Partial<Engagement> };
  const db = readPortalDb();
  const idx = db.engagements.findIndex((e) => e.id === id);
  if (idx < 0) return NextResponse.json({ ok: false, error: "Engagement not found" }, { status: 404 });
  db.engagements[idx] = { ...db.engagements[idx], ...patch, id };
  writePortalDb(db);
  return NextResponse.json({ ok: true, engagement: db.engagements[idx] });
}
