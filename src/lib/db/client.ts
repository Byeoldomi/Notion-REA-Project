import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { initializeSchema } from "./schema";

const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "schedule.db");

const globalForSqlite = globalThis as typeof globalThis & {
  __scheduleDb?: DatabaseSync;
};

/**
 * 지정된 경로(또는 인메모리)에 SQLite 연결을 생성하고 WAL·외래 키·스키마를 초기화합니다.
 */
export function createDatabase(dbPath?: string): DatabaseSync {
  const resolvedPath = dbPath ?? process.env.DATABASE_PATH ?? DEFAULT_DB_PATH;
  const isMemory = resolvedPath === ":memory:";

  if (!isMemory) {
    const parentDir = path.dirname(resolvedPath);
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec("PRAGMA foreign_keys = ON;");

  if (!isMemory) {
    db.exec("PRAGMA journal_mode = WAL;");
  }

  initializeSchema(db);
  return db;
}

/**
 * 애플리케이션 전역에서 재사용하는 SQLite 싱글턴 인스턴스를 반환합니다.
 */
export function getDatabase(): DatabaseSync {
  if (!globalForSqlite.__scheduleDb) {
    globalForSqlite.__scheduleDb = createDatabase();
  }
  return globalForSqlite.__scheduleDb;
}
