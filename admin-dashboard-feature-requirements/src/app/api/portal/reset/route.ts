import { NextResponse } from "next/server";
import { resetPortalDb } from "@/lib/server-db";

export const dynamic = "force-dynamic";

export async function POST() {
  const db = resetPortalDb();
  return NextResponse.json({ ok: true, db });
}
