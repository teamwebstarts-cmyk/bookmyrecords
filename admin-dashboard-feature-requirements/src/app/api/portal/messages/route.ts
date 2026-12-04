import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import { uid } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, count: db.messages.length, messages: db.messages });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    clientId: string;
    from: "admin" | "client";
    sender: string;
    text: string;
  };
  const db = readPortalDb();
  const msg = {
    id: uid("ms"),
    clientId: body.clientId,
    from: body.from,
    sender: body.sender || (body.from === "admin" ? "Admin" : "Client"),
    text: body.text,
    at: new Date().toISOString(),
    readByAdmin: body.from === "admin",
    readByClient: body.from === "client",
  };
  db.messages.push(msg);
  writePortalDb(db);
  return NextResponse.json({ ok: true, message: msg }, { status: 201 });
}
