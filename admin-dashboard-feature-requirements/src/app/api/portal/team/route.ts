import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import { uid } from "@/lib/utils";
import type { Partner } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, count: db.partners.length, team: db.partners });
}

export async function POST(req: Request) {
  const body = (await req.json()) as Omit<Partner, "id">;
  const db = readPortalDb();
  const member: Partner = { ...body, id: uid("pt") };
  db.partners.unshift(member);
  writePortalDb(db);
  return NextResponse.json({ ok: true, member }, { status: 201 });
}
