import { NextResponse } from "next/server";
import { readPortalDb, writePortalDb } from "@/lib/server-db";
import type { Task } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readPortalDb();
  return NextResponse.json({ ok: true, count: db.tasks.length, tasks: db.tasks });
}

export async function PATCH(req: Request) {
  const { id, patch } = (await req.json()) as { id: string; patch: Partial<Task> };
  const db = readPortalDb();
  const idx = db.tasks.findIndex((t) => t.id === id);
  if (idx < 0) return NextResponse.json({ ok: false, error: "Task not found" }, { status: 404 });
  db.tasks[idx] = { ...db.tasks[idx], ...patch, id };
  writePortalDb(db);
  return NextResponse.json({ ok: true, task: db.tasks[idx] });
}
