import type { DatabaseSync } from "node:sqlite";

/**
 * SQLite 트랜잭션 블록 안에서 작업을 실행하고 오류 발생 시 롤백합니다.
 */
export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
