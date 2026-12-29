// Applies prisma/migrations/*/migration.sql to the SQLite file (same result as `prisma migrate deploy`).
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import "dotenv/config";

export function initDb() {
  const file = (process.env.DATABASE_URL ?? "file:./dev.db").replace("file:", "");
  const db = new Database(file);
  db.pragma("foreign_keys = ON");
  const has = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='User'").get();
  if (!has) {
    const dir = path.resolve("prisma/migrations");
    for (const d of fs.readdirSync(dir).sort()) {
      const f = path.join(dir, d, "migration.sql");
      if (fs.existsSync(f)) db.exec(fs.readFileSync(f, "utf8"));
    }
    console.log("Database initialised.");
  }
  db.close();
}
if (process.argv[1]?.endsWith("initdb.ts")) initDb();
