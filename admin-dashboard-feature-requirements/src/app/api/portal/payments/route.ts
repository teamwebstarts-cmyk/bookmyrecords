import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import type { Payment } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, count: db.payments.length, payments: db.payments });
}

export async function PATCH(req: Request) {
  const { id, patch } = (await req.json()) as { id: string; patch: Partial<Payment> };
  const db = readPortalDb();
  const idx = db.payments.findIndex((p) => p.id === id);
  if (idx < 0) return NextResponse.json({ ok: false, error: "Payment not found" }, { status: 404 });
  db.payments[idx] = { ...db.payments[idx], ...patch, id };
  writePortalDb(db);
  return NextResponse.json({ ok: true, payment: db.payments[idx] });
}
