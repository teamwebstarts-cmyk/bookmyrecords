import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import { uid } from "@/lib/utils";
import type { Service } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, count: db.services.length, services: db.services });
}

export async function POST(req: Request) {
  const body = (await req.json()) as Omit<Service, "id">;
  const db = readPortalDb();
  const service: Service = { ...body, id: uid("sv") };
  db.services.unshift(service);
  writePortalDb(db);
  return NextResponse.json({ ok: true, service }, { status: 201 });
}
