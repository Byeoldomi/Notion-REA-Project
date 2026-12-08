import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createDatabase } from "@/lib/db/client";
import {
  DEFAULT_WORKSPACE_ID,
  DEFAULT_WORKSPACE_NAME,
  initializeSchema,
} from "@/lib/db/schema";

describe("SQLite 스키마, 마이그레이션 및 제약 조건 검증", () => {
  it("필수 테이블 7종(app_settings, page_blocks, pages, schedule_tags, schedules, tags, workspaces)과 기본 워크스페이스가 생성된다", () => {
    const db = createDatabase(":memory:");
    try {
      const rows = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC"
        )
        .all() as Array<{ name: string }>;

      expect(rows.map((r) => r.name)).toEqual([
        "app_settings",
        "page_blocks",
        "pages",
        "schedule_tags",
        "schedules",
        "tags",
        "workspaces",
      ]);

      const ws = db
        .prepare("SELECT id, name FROM workspaces WHERE id = ?")
        .get(DEFAULT_WORKSPACE_ID) as { id: string; name: string } | undefined;
      expect(ws).toEqual({
        id: DEFAULT_WORKSPACE_ID,
        name: DEFAULT_WORKSPACE_NAME,
      });
    } finally {
      db.close();
    }
  });

  it("워크스페이스 삭제 시 ON DELETE CASCADE로 하위 일정·태그·문서·블록이 연쇄 삭제된다", () => {
    const db = createDatabase(":memory:");
    try {
      const now = new Date().toISOString();

      db.prepare(
        "INSERT INTO workspaces (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)"
      ).run("ws-temp", "임시 공간", now, now);

      db.prepare(
        `INSERT INTO schedules (id, workspace_id, title, memo, status, start_date, is_all_day, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        "sch-temp",
        "ws-temp",
        "설계 리뷰",
        "아키텍처 검토",
        "todo",
        "2026-12-07",
        1,
        now,
        now
      );

      db.prepare(
        `INSERT INTO tags (id, workspace_id, name, color, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run("tag-temp", "ws-temp", "업무", "#171717", now);

      db.prepare(
        "INSERT INTO schedule_tags (schedule_id, tag_id) VALUES (?, ?)"
      ).run("sch-temp", "tag-temp");

      db.prepare(
        `INSERT INTO pages (id, workspace_id, parent_page_id, title, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run("page-root", "ws-temp", null, "루트 문서", 0, now, now);

      db.prepare(
        `INSERT INTO pages (id, workspace_id, parent_page_id, title, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run("page-child", "ws-temp", "page-root", "하위 문서", 0, now, now);

      db.prepare(
        `INSERT INTO page_blocks (id, page_id, workspace_id, type, content, checked, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run("blk-1", "page-child", "ws-temp", "paragraph", "본문", 0, 0, now, now);

      db.prepare("DELETE FROM workspaces WHERE id = ?").run("ws-temp");

      const schCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM schedules WHERE workspace_id = ?")
        .get("ws-temp") as { cnt: number };
      const tagCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM tags WHERE workspace_id = ?")
        .get("ws-temp") as { cnt: number };
      const joinCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM schedule_tags WHERE schedule_id = ?")
        .get("sch-temp") as { cnt: number };
      const pageCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM pages WHERE workspace_id = ?")
        .get("ws-temp") as { cnt: number };
      const blockCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM page_blocks WHERE workspace_id = ?")
        .get("ws-temp") as { cnt: number };

      expect(schCount.cnt).toBe(0);
      expect(tagCount.cnt).toBe(0);
      expect(joinCount.cnt).toBe(0);
      expect(pageCount.cnt).toBe(0);
      expect(blockCount.cnt).toBe(0);
    } finally {
      db.close();
    }
  });

  it("workspace_id가 없는 구 스키마 DB를 기본 워크스페이스로 손실 없이 마이그레이션한다", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON;");
    try {
      const now = new Date().toISOString();
      db.exec(`
        CREATE TABLE schedules (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          memo TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
          start_date TEXT NOT NULL,
          end_date TEXT,
          start_time TEXT,
          end_time TEXT,
          is_all_day INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE tags (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          color TEXT NOT NULL DEFAULT '#171717',
          created_at TEXT NOT NULL
        );
        CREATE TABLE schedule_tags (
          schedule_id TEXT NOT NULL,
          tag_id TEXT NOT NULL,
          PRIMARY KEY (schedule_id, tag_id),
          FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
          FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
        );
      `);

      db.prepare(
        `INSERT INTO schedules (id, title, memo, status, start_date, is_all_day, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run("legacy-sch", "기존 일정", "기존 메모", "todo", "2026-12-07", 1, now, now);

      db.prepare(
        "INSERT INTO tags (id, name, color, created_at) VALUES (?, ?, ?, ?)"
      ).run("legacy-tag", "기존태그", "#171717", now);

      db.prepare(
        "INSERT INTO schedule_tags (schedule_id, tag_id) VALUES (?, ?)"
      ).run("legacy-sch", "legacy-tag");

      initializeSchema(db);

      const migratedSchedule = db
        .prepare("SELECT workspace_id, title FROM schedules WHERE id = ?")
        .get("legacy-sch") as { workspace_id: string; title: string };
      const migratedTag = db
        .prepare("SELECT workspace_id, name FROM tags WHERE id = ?")
        .get("legacy-tag") as { workspace_id: string; name: string };

      expect(migratedSchedule).toEqual({
        workspace_id: DEFAULT_WORKSPACE_ID,
        title: "기존 일정",
      });
      expect(migratedTag).toEqual({
        workspace_id: DEFAULT_WORKSPACE_ID,
        name: "기존태그",
      });
    } finally {
      db.close();
    }
  });
});
