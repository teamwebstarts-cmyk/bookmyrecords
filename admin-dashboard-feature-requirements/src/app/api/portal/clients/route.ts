import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import { todayISO, uid } from "@/lib/utils";
import type { Client } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, count: db.clients.length, clients: db.clients });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Omit<Client, "id" | "createdAt">;
    if (!body?.name || !body?.email) {
      return NextResponse.json({ ok: false, error: "Client name and email are required" }, { status: 400 });
    }
    const db = readPortalDb();
    const exists = db.clients.some((c) => c.email.toLowerCase() === body.email.trim().toLowerCase());
    if (exists) {
      return NextResponse.json({ ok: false, error: "A client with this email already exists" }, { status: 409 });
    }
    const client: Client = {
      ...body,
      id: uid("cl"),
      createdAt: todayISO(),
    };
    db.clients.unshift(client);
    writePortalDb(db);
    return NextResponse.json({ ok: true, client }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to create client" },
      { status: 500 },
    );
  }
}
