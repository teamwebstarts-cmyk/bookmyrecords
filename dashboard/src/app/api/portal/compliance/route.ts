import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import type { ComplianceItem } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, count: db.compliance.length, compliance: db.compliance });
}

export async function PATCH(req: Request) {
  const { id, patch } = (await req.json()) as { id: string; patch: Partial<ComplianceItem> };
  const db = readPortalDb();
  const idx = db.compliance.findIndex((c) => c.id === id);
  if (idx < 0) return NextResponse.json({ ok: false, error: "Compliance item not found" }, { status: 404 });
  db.compliance[idx] = { ...db.compliance[idx], ...patch, id };
  writePortalDb(db);
  return NextResponse.json({ ok: true, item: db.compliance[idx] });
}
