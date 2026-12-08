import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  ACTIVE_WORKSPACE_SETTING_KEY,
  DEFAULT_WORKSPACE_ID,
  DEFAULT_WORKSPACE_NAME,
} from "@/lib/db/schema";
import { runInTransaction } from "@/lib/db/transaction";
import type {
  CreateWorkspaceInput,
  UpdateWorkspaceInput,
  Workspace,
} from "@/types/schedule";

interface WorkspaceRow {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export class LastWorkspaceDeleteError extends Error {
  constructor() {
    super("마지막 남은 워크스페이스는 삭제할 수 없습니다.");
    this.name = "LastWorkspaceDeleteError";
  }
}

export class WorkspaceNotFoundError extends Error {
  constructor(workspaceId: string) {
    super(`존재하지 않는 워크스페이스입니다: ${workspaceId}`);
    this.name = "WorkspaceNotFoundError";
  }
}

function mapWorkspaceRow(row: WorkspaceRow): Workspace {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * 워크스페이스가 하나도 없으면 기본 워크스페이스('일상')를 생성해 반환합니다.
 */
export function ensureDefaultWorkspace(db: DatabaseSync): Workspace {
  const existing = db
    .prepare(
      "SELECT id, name, created_at, updated_at FROM workspaces ORDER BY created_at ASC, name ASC LIMIT 1"
    )
    .get() as unknown as WorkspaceRow | undefined;

  if (existing) {
    return mapWorkspaceRow(existing);
  }

  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO workspaces (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)"
  ).run(DEFAULT_WORKSPACE_ID, DEFAULT_WORKSPACE_NAME, now, now);

  return {
    id: DEFAULT_WORKSPACE_ID,
    name: DEFAULT_WORKSPACE_NAME,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * 모든 워크스페이스를 생성일 오름차순으로 조회합니다.
 */
export function listWorkspaces(db: DatabaseSync): Workspace[] {
  ensureDefaultWorkspace(db);
  const rows = db
    .prepare(
      "SELECT id, name, created_at, updated_at FROM workspaces ORDER BY created_at ASC, name ASC"
    )
    .all() as unknown as WorkspaceRow[];
  return rows.map(mapWorkspaceRow);
}

/**
 * ID로 단일 워크스페이스를 조회합니다. 존재하지 않으면 null을 반환합니다.
 */
export function getWorkspaceById(
  db: DatabaseSync,
  id: string
): Workspace | null {
  const row = db
    .prepare(
      "SELECT id, name, created_at, updated_at FROM workspaces WHERE id = ?"
    )
    .get(id) as unknown as WorkspaceRow | undefined;
  return row ? mapWorkspaceRow(row) : null;
}

/**
 * 현재 활성화된 워크스페이스 ID를 조회합니다. 유효하지 않으면 첫 번째 공간으로 보정합니다.
 */
export function getActiveWorkspaceId(db: DatabaseSync): string {
  const fallback = ensureDefaultWorkspace(db);
  const setting = db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(ACTIVE_WORKSPACE_SETTING_KEY) as { value: string } | undefined;

  if (setting) {
    const target = getWorkspaceById(db, setting.value);
    if (target) {
      return target.id;
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(ACTIVE_WORKSPACE_SETTING_KEY, fallback.id, now);

  return fallback.id;
}

/**
 * 활성 워크스페이스 ID를 변경합니다. 존재하지 않는 공간이면 WorkspaceNotFoundError를 발생시킵니다.
 */
export function setActiveWorkspaceId(
  db: DatabaseSync,
  workspaceId: string
): string {
  const target = getWorkspaceById(db, workspaceId);
  if (!target) {
    throw new WorkspaceNotFoundError(workspaceId);
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(ACTIVE_WORKSPACE_SETTING_KEY, target.id, now);

  return target.id;
}

/**
 * 새 워크스페이스를 생성합니다.
 */
export function createWorkspace(
  db: DatabaseSync,
  input: CreateWorkspaceInput
): Workspace {
  const id = randomUUID();
  const name = input.name.trim();
  const now = new Date().toISOString();

  db.prepare(
    "INSERT INTO workspaces (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)"
  ).run(id, name, now, now);

  return {
    id,
    name,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * 워크스페이스 이름을 수정합니다. 대상이 없으면 null을 반환합니다.
 */
export function updateWorkspace(
  db: DatabaseSync,
  id: string,
  input: UpdateWorkspaceInput
): Workspace | null {
  const existing = getWorkspaceById(db, id);
  if (!existing) {
    return null;
  }

  const name = input.name.trim();
  const now = new Date().toISOString();

  db.prepare("UPDATE workspaces SET name = ?, updated_at = ? WHERE id = ?").run(
    name,
    now,
    id
  );

  return {
    ...existing,
    name,
    updatedAt: now,
  };
}

/**
 * 워크스페이스와 소속 일정·태그를 트랜잭션 안에서 연쇄 삭제합니다.
 * 마지막 1개 남은 워크스페이스 삭제 시 LastWorkspaceDeleteError를 발생시킵니다.
 */
export function deleteWorkspace(
  db: DatabaseSync,
  id: string
): { deletedId: string; activeWorkspaceId: string } | null {
  return runInTransaction(db, () => {
    const existing = getWorkspaceById(db, id);
    if (!existing) {
      return null;
    }

    const countRow = db
      .prepare("SELECT COUNT(*) AS cnt FROM workspaces")
      .get() as { cnt: number };

    if (countRow.cnt <= 1) {
      throw new LastWorkspaceDeleteError();
    }

    db.prepare("DELETE FROM workspaces WHERE id = ?").run(id);

    const remaining = db
      .prepare(
        "SELECT id FROM workspaces ORDER BY created_at ASC, name ASC LIMIT 1"
      )
      .get() as { id: string } | undefined;

    if (!remaining) {
      throw new Error("남은 워크스페이스를 찾을 수 없습니다.");
    }

    const currentSetting = db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .get(ACTIVE_WORKSPACE_SETTING_KEY) as { value: string } | undefined;

    let nextActiveId = currentSetting?.value;
    if (!nextActiveId || nextActiveId === id || !getWorkspaceById(db, nextActiveId)) {
      nextActiveId = remaining.id;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      ).run(ACTIVE_WORKSPACE_SETTING_KEY, nextActiveId, now);
    }

    return {
      deletedId: id,
      activeWorkspaceId: nextActiveId,
    };
  });
}
