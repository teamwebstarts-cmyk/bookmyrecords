import fs from "fs";
import path from "path";
import { makeSeed } from "./seed";
import type { DB } from "./types";

const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "bmr-portal-data")
  : path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "portal-db.json");

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readPortalDb(): DB {
  try {
    ensureDir();
    if (!fs.existsSync(DB_FILE)) {
      const seed = makeSeed();
      writePortalDb(seed);
      return seed;
    }
    const raw = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as DB;
    if (!parsed || !Array.isArray(parsed.clients)) {
      const seed = makeSeed();
      writePortalDb(seed);
      return seed;
    }
    return parsed;
  } catch {
    return makeSeed();
  }
}

export function writePortalDb(db: DB): DB {
  try {
    ensureDir();
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.error("[Portal DB] Write failed:", err);
  }
  return db;
}

export function resetPortalDb(): DB {
  const seed = makeSeed();
  return writePortalDb(seed);
}
