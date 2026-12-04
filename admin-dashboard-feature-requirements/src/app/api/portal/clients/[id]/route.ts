import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import type { Client } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = readPortalDb();
  const client = db.clients.find((c) => c.id === id);
  if (!client) return NextResponse.json({ ok: false, error: "Client not found" }, { status: 404 });
  return NextResponse.json({ ok: true, client });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const patch = (await req.json()) as Partial<Client>;
  const db = readPortalDb();
  const idx = db.clients.findIndex((c) => c.id === id);
  if (idx < 0) return NextResponse.json({ ok: false, error: "Client not found" }, { status: 404 });
  db.clients[idx] = { ...db.clients[idx], ...patch, id };
  writePortalDb(db);
  return NextResponse.json({ ok: true, client: db.clients[idx] });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = readPortalDb();
  db.clients = db.clients.filter((c) => c.id !== id);
  db.engagements = db.engagements.filter((e) => e.clientId !== id);
  db.compliance = db.compliance.filter((c) => c.clientId !== id);
  db.payments = db.payments.filter((p) => p.clientId !== id);
  db.messages = db.messages.filter((m) => m.clientId !== id);
  writePortalDb(db);
  return NextResponse.json({ ok: true, deleted: id });
}
