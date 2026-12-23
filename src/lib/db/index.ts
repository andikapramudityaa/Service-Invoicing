import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

type LedgerlyDb = BetterSQLite3Database<typeof schema>;

interface DbHolder {
  db: LedgerlyDb;
  sqlite: Database.Database;
}

const globalForDb = globalThis as unknown as { __ledgerlyDb?: DbHolder };

function createDb(): DbHolder {
  const databasePath = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "app.db");
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });

  const sqlite = new Database(databasePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");

  const db = drizzle(sqlite, { schema });

  const migrationsFolder = process.env.MIGRATIONS_DIR || path.resolve(process.cwd(), "drizzle");
  if (fs.existsSync(path.join(migrationsFolder, "meta", "_journal.json"))) {
    migrate(db, { migrationsFolder });
  }

  return { db, sqlite };
}

export function getDbHolder(): DbHolder {
  if (!globalForDb.__ledgerlyDb) {
    globalForDb.__ledgerlyDb = createDb();
  }
  return globalForDb.__ledgerlyDb;
}

export function getDb(): LedgerlyDb {
  return getDbHolder().db;
}

export function checkDatabase(): boolean {
  getDbHolder().sqlite.prepare("select 1").get();
  return true;
}
