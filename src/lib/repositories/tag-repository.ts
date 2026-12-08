import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  getWorkspaceById,
  WorkspaceNotFoundError,
} from "@/lib/repositories/workspace-repository";
import type { Tag } from "@/types/schedule";

interface TagRow {
  id: string;
  workspace_id: string;
  name: string;
  color: string;
  created_at: string;
}

export class DuplicateTagError extends Error {
  constructor(name: string) {
    super(`이미 존재하는 태그 이름입니다: ${name}`);
    this.name = "DuplicateTagError";
  }
}

function mapTagRow(row: TagRow): Tag {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
  };
}

/**
 * 지정된 워크스페이스에 속한 태그를 이름 오름차순으로 조회합니다.
 */
export function listTags(db: DatabaseSync, workspaceId: string): Tag[] {
  const rows = db
    .prepare(
      "SELECT id, workspace_id, name, color, created_at FROM tags WHERE workspace_id = ? ORDER BY name ASC"
    )
    .all(workspaceId) as unknown as TagRow[];
  return rows.map(mapTagRow);
}

/**
 * ID로 단일 태그를 조회합니다. workspaceId가 지정되면 소속 공간 일치 여부도 함께 검증합니다.
 */
export function getTagById(
  db: DatabaseSync,
  id: string,
  workspaceId?: string
): Tag | null {
  const row = workspaceId
    ? (db
        .prepare(
          "SELECT id, workspace_id, name, color, created_at FROM tags WHERE id = ? AND workspace_id = ?"
        )
        .get(id, workspaceId) as unknown as TagRow | undefined)
    : (db
        .prepare(
          "SELECT id, workspace_id, name, color, created_at FROM tags WHERE id = ?"
        )
        .get(id) as unknown as TagRow | undefined);
  return row ? mapTagRow(row) : null;
}

/**
 * 지정된 워크스페이스에 새 태그를 생성합니다.
 * 동일 워크스페이스에 같은 이름이 이미 있으면 DuplicateTagError를 발생시킵니다.
 */
export function createTag(
  db: DatabaseSync,
  input: { workspaceId: string; name: string; color?: string }
): Tag {
  const workspace = getWorkspaceById(db, input.workspaceId);
  if (!workspace) {
    throw new WorkspaceNotFoundError(input.workspaceId);
  }

  const name = input.name.trim();
  const existing = db
    .prepare("SELECT id FROM tags WHERE workspace_id = ? AND name = ?")
    .get(input.workspaceId, name) as unknown as { id: string } | undefined;

  if (existing) {
    throw new DuplicateTagError(name);
  }

  const id = randomUUID();
  const color = input.color ?? "#171717";
  const createdAt = new Date().toISOString();

  try {
    db.prepare(
      "INSERT INTO tags (id, workspace_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)"
    ).run(id, input.workspaceId, name, color, createdAt);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("UNIQUE constraint failed")
    ) {
      throw new DuplicateTagError(name);
    }
    throw error;
  }

  return {
    id,
    workspaceId: input.workspaceId,
    name,
    color,
    createdAt,
  };
}

/**
 * ID로 태그를 삭제합니다. workspaceId가 지정되면 해당 공간의 태그인 경우에만 삭제합니다.
 */
export function deleteTag(
  db: DatabaseSync,
  id: string,
  workspaceId?: string
): boolean {
  const result = workspaceId
    ? db
        .prepare("DELETE FROM tags WHERE id = ? AND workspace_id = ?")
        .run(id, workspaceId)
    : db.prepare("DELETE FROM tags WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}
