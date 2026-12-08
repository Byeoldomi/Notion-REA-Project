import type { DatabaseSync } from "node:sqlite";

export const DEFAULT_WORKSPACE_ID = "ws-default";
export const DEFAULT_WORKSPACE_NAME = "일상";
export const ACTIVE_WORKSPACE_SETTING_KEY = "active_workspace_id";

const BASE_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  title TEXT NOT NULL,
  memo TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  start_date TEXT NOT NULL,
  end_date TEXT,
  start_time TEXT,
  end_time TEXT,
  is_all_day INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#171717',
  created_at TEXT NOT NULL,
  UNIQUE (workspace_id, name),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS schedule_tags (
  schedule_id TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  PRIMARY KEY (schedule_id, tag_id),
  FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  parent_page_id TEXT,
  title TEXT NOT NULL DEFAULT '제목 없음',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (parent_page_id) REFERENCES pages(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS page_blocks (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'paragraph' CHECK (type IN ('heading1', 'heading2', 'paragraph', 'bullet_list', 'todo', 'code', 'divider')),
  content TEXT NOT NULL DEFAULT '',
  checked INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_schedules_workspace_id ON schedules(workspace_id);
CREATE INDEX IF NOT EXISTS idx_schedules_workspace_start_date ON schedules(workspace_id, start_date);
CREATE INDEX IF NOT EXISTS idx_schedules_workspace_status ON schedules(workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_tags_workspace_id ON tags(workspace_id);
CREATE INDEX IF NOT EXISTS idx_schedule_tags_tag_id ON schedule_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_pages_workspace_id ON pages(workspace_id);
CREATE INDEX IF NOT EXISTS idx_pages_workspace_parent ON pages(workspace_id, parent_page_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_page_blocks_page_id ON page_blocks(page_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_page_blocks_workspace_id ON page_blocks(workspace_id);
`;

function tableExists(db: DatabaseSync, tableName: string): boolean {
  const row = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?"
    )
    .get(tableName) as { name: string } | undefined;
  return Boolean(row);
}

function tableHasColumn(
  db: DatabaseSync,
  tableName: string,
  columnName: string
): boolean {
  if (!tableExists(db, tableName)) {
    return false;
  }
  const columns = db
    .prepare(`PRAGMA table_info(${tableName})`)
    .all() as Array<{ name: string }>;
  return columns.some((col) => col.name === columnName);
}

function ensureInitialWorkspaceAndSetting(db: DatabaseSync): string {
  const now = new Date().toISOString();
  const countRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM workspaces")
    .get() as { cnt: number };

  if (countRow.cnt === 0) {
    db.prepare(
      "INSERT INTO workspaces (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)"
    ).run(DEFAULT_WORKSPACE_ID, DEFAULT_WORKSPACE_NAME, now, now);
  }

  const firstWorkspace = db
    .prepare("SELECT id FROM workspaces ORDER BY created_at ASC, name ASC LIMIT 1")
    .get() as { id: string };

  const activeSetting = db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(ACTIVE_WORKSPACE_SETTING_KEY) as { value: string } | undefined;

  if (!activeSetting) {
    db.prepare(
      "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)"
    ).run(ACTIVE_WORKSPACE_SETTING_KEY, firstWorkspace.id, now);
    return firstWorkspace.id;
  }

  const validActive = db
    .prepare("SELECT id FROM workspaces WHERE id = ?")
    .get(activeSetting.value) as { id: string } | undefined;

  if (!validActive) {
    db.prepare(
      "UPDATE app_settings SET value = ?, updated_at = ? WHERE key = ?"
    ).run(firstWorkspace.id, now, ACTIVE_WORKSPACE_SETTING_KEY);
    return firstWorkspace.id;
  }

  return validActive.id;
}

function migrateLegacyTables(
  db: DatabaseSync,
  fallbackWorkspaceId: string
): void {
  const hasLegacySchedules =
    tableExists(db, "schedules") &&
    !tableHasColumn(db, "schedules", "workspace_id");
  const hasLegacyTags =
    tableExists(db, "tags") && !tableHasColumn(db, "tags", "workspace_id");

  if (!hasLegacySchedules && !hasLegacyTags) {
    return;
  }

  db.exec("PRAGMA foreign_keys = OFF;");
  db.exec("BEGIN;");
  try {
    db.exec(`
      CREATE TABLE schedules_new (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        title TEXT NOT NULL,
        memo TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
        start_date TEXT NOT NULL,
        end_date TEXT,
        start_time TEXT,
        end_time TEXT,
        is_all_day INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
      );

      CREATE TABLE tags_new (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#171717',
        created_at TEXT NOT NULL,
        UNIQUE (workspace_id, name),
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
      );

      CREATE TABLE schedule_tags_new (
        schedule_id TEXT NOT NULL,
        tag_id TEXT NOT NULL,
        PRIMARY KEY (schedule_id, tag_id),
        FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );
    `);

    if (tableExists(db, "tags")) {
      if (hasLegacyTags) {
        db.prepare(
          `INSERT INTO tags_new (id, workspace_id, name, color, created_at)
           SELECT id, ?, name, color, created_at FROM tags`
        ).run(fallbackWorkspaceId);
      } else {
        db.exec(
          `INSERT INTO tags_new (id, workspace_id, name, color, created_at)
           SELECT id, workspace_id, name, color, created_at FROM tags`
        );
      }
    }

    if (tableExists(db, "schedules")) {
      if (hasLegacySchedules) {
        db.prepare(
          `INSERT INTO schedules_new (
            id, workspace_id, title, memo, status, start_date, end_date,
            start_time, end_time, is_all_day, created_at, updated_at
          )
          SELECT id, ?, title, memo, status, start_date, end_date,
                 start_time, end_time, is_all_day, created_at, updated_at
          FROM schedules`
        ).run(fallbackWorkspaceId);
      } else {
        db.exec(
          `INSERT INTO schedules_new (
            id, workspace_id, title, memo, status, start_date, end_date,
            start_time, end_time, is_all_day, created_at, updated_at
          )
          SELECT id, workspace_id, title, memo, status, start_date, end_date,
                 start_time, end_time, is_all_day, created_at, updated_at
          FROM schedules`
        );
      }
    }

    if (tableExists(db, "schedule_tags")) {
      db.exec(`
        INSERT OR IGNORE INTO schedule_tags_new (schedule_id, tag_id)
        SELECT st.schedule_id, st.tag_id
        FROM schedule_tags st
        INNER JOIN schedules_new s ON s.id = st.schedule_id
        INNER JOIN tags_new t ON t.id = st.tag_id
      `);
    }

    db.exec(`
      DROP TABLE IF EXISTS schedule_tags;
      DROP TABLE IF EXISTS schedules;
      DROP TABLE IF EXISTS tags;

      ALTER TABLE schedules_new RENAME TO schedules;
      ALTER TABLE tags_new RENAME TO tags;
      ALTER TABLE schedule_tags_new RENAME TO schedule_tags;
    `);

    db.exec("COMMIT;");
  } catch (error) {
    db.exec("ROLLBACK;");
    throw error;
  } finally {
    db.exec("PRAGMA foreign_keys = ON;");
  }
}

/**
 * SQLite 데이터베이스 인스턴스에 필수 테이블·인덱스를 생성하고,
 * 구 스키마가 존재할 경우 기본 워크스페이스로 안전하게 마이그레이션합니다.
 */
export function initializeSchema(db: DatabaseSync): void {
  db.exec(BASE_TABLES_SQL);
  const fallbackWorkspaceId = ensureInitialWorkspaceAndSetting(db);
  migrateLegacyTables(db, fallbackWorkspaceId);
  db.exec(SCHEMA_SQL);
  ensureInitialWorkspaceAndSetting(db);
}
