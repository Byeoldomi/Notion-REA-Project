import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { runInTransaction } from "@/lib/db/transaction";
import {
  getWorkspaceById,
  WorkspaceNotFoundError,
} from "@/lib/repositories/workspace-repository";
import type {
  BlockType,
  CreatePageInput,
  PageBlock,
  PageBlockInput,
  PageDetail,
  PageItem,
  UpdatePageInput,
} from "@/types/page";

interface PageRow {
  id: string;
  workspace_id: string;
  parent_page_id: string | null;
  title: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface PageBlockRow {
  id: string;
  page_id: string;
  workspace_id: string;
  type: BlockType;
  content: string;
  checked: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export class CircularPageReferenceError extends Error {
  constructor(message = "자기 자신이나 하위 페이지를 상위 페이지로 지정할 수 없습니다.") {
    super(message);
    this.name = "CircularPageReferenceError";
  }
}

export class InvalidParentPageError extends Error {
  constructor(message = "상위 페이지를 찾을 수 없거나 다른 워크스페이스에 속해 있습니다.") {
    super(message);
    this.name = "InvalidParentPageError";
  }
}

function mapPageRow(row: PageRow): PageItem {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    parentPageId: row.parent_page_id,
    title: row.title,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPageBlockRow(row: PageBlockRow): PageBlock {
  return {
    id: row.id,
    pageId: row.page_id,
    workspaceId: row.workspace_id,
    type: row.type,
    content: row.content,
    checked: row.checked === 1,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizePageTitle(title?: string): string {
  if (title === undefined) {
    return "제목 없음";
  }
  const trimmed = title.trim();
  return trimmed.length > 0 ? trimmed : "제목 없음";
}

function insertPageBlocks(
  db: DatabaseSync,
  pageId: string,
  workspaceId: string,
  blocks: PageBlockInput[],
  now: string
): void {
  const insertStmt = db.prepare(
    `INSERT INTO page_blocks (
      id, page_id, workspace_id, type, content, checked, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  blocks.forEach((block, index) => {
    const blockId =
      block.id && block.id.trim().length > 0 ? block.id.trim() : randomUUID();
    const content = block.type === "divider" ? "" : block.content;
    const checked = block.type === "todo" && block.checked ? 1 : 0;
    insertStmt.run(
      blockId,
      pageId,
      workspaceId,
      block.type,
      content,
      checked,
      index,
      now,
      now
    );
  });
}

/**
 * 지정된 parentPageId가 동일 워크스페이스에 속하며 순환 참조를 유발하지 않는지 검증합니다.
 */
export function assertValidParentPage(
  db: DatabaseSync,
  workspaceId: string,
  parentPageId: string | null,
  selfPageId?: string
): void {
  if (parentPageId === null) {
    return;
  }

  if (selfPageId && parentPageId === selfPageId) {
    throw new CircularPageReferenceError();
  }

  let cursorId: string | null = parentPageId;
  const visited = new Set<string>();

  while (cursorId !== null) {
    if (visited.has(cursorId)) {
      throw new CircularPageReferenceError();
    }
    visited.add(cursorId);

    const row = db
      .prepare(
        "SELECT id, workspace_id, parent_page_id FROM pages WHERE id = ?"
      )
      .get(cursorId) as
      | { id: string; workspace_id: string; parent_page_id: string | null }
      | undefined;

    if (!row || row.workspace_id !== workspaceId) {
      throw new InvalidParentPageError();
    }

    if (selfPageId && row.id === selfPageId) {
      throw new CircularPageReferenceError();
    }

    cursorId = row.parent_page_id;
  }
}

/**
 * 지정된 워크스페이스에 속한 모든 페이지 메타데이터를 정렬 순서대로 조회합니다.
 */
export function listPages(db: DatabaseSync, workspaceId: string): PageItem[] {
  const rows = db
    .prepare(
      `SELECT id, workspace_id, parent_page_id, title, sort_order, created_at, updated_at
       FROM pages
       WHERE workspace_id = ?
       ORDER BY sort_order ASC, created_at ASC`
    )
    .all(workspaceId) as unknown as PageRow[];

  return rows.map(mapPageRow);
}

/**
 * 단일 페이지와 소속 블록 배열을 조회합니다. workspaceId 지정 시 공간 격리를 검증합니다.
 */
export function getPageById(
  db: DatabaseSync,
  id: string,
  workspaceId?: string
): PageDetail | null {
  const row = workspaceId
    ? (db
        .prepare(
          `SELECT id, workspace_id, parent_page_id, title, sort_order, created_at, updated_at
           FROM pages
           WHERE id = ? AND workspace_id = ?`
        )
        .get(id, workspaceId) as unknown as PageRow | undefined)
    : (db
        .prepare(
          `SELECT id, workspace_id, parent_page_id, title, sort_order, created_at, updated_at
           FROM pages
           WHERE id = ?`
        )
        .get(id) as unknown as PageRow | undefined);

  if (!row) {
    return null;
  }

  const blockRows = db
    .prepare(
      `SELECT id, page_id, workspace_id, type, content, checked, sort_order, created_at, updated_at
       FROM page_blocks
       WHERE page_id = ? AND workspace_id = ?
       ORDER BY sort_order ASC, created_at ASC`
    )
    .all(row.id, row.workspace_id) as unknown as PageBlockRow[];

  return {
    ...mapPageRow(row),
    blocks: blockRows.map(mapPageBlockRow),
  };
}

/**
 * 지정된 워크스페이스에 새 페이지(또는 하위 페이지)와 초기 블록을 트랜잭션으로 생성합니다.
 */
export function createPage(
  db: DatabaseSync,
  input: CreatePageInput
): PageDetail {
  const workspace = getWorkspaceById(db, input.workspaceId);
  if (!workspace) {
    throw new WorkspaceNotFoundError(input.workspaceId);
  }

  const parentPageId = input.parentPageId ?? null;

  return runInTransaction(db, () => {
    assertValidParentPage(db, input.workspaceId, parentPageId);

    const maxOrderRow =
      parentPageId === null
        ? (db
            .prepare(
              `SELECT COALESCE(MAX(sort_order), -1) AS max_order
               FROM pages
               WHERE workspace_id = ? AND parent_page_id IS NULL`
            )
            .get(input.workspaceId) as { max_order: number })
        : (db
            .prepare(
              `SELECT COALESCE(MAX(sort_order), -1) AS max_order
               FROM pages
               WHERE workspace_id = ? AND parent_page_id = ?`
            )
            .get(input.workspaceId, parentPageId) as { max_order: number });

    const id = randomUUID();
    const now = new Date().toISOString();
    const sortOrder = maxOrderRow.max_order + 1;
    const title = normalizePageTitle(input.title);

    db.prepare(
      `INSERT INTO pages (id, workspace_id, parent_page_id, title, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, input.workspaceId, parentPageId, title, sortOrder, now, now);

    const initialBlocks: PageBlockInput[] =
      input.blocks && input.blocks.length > 0
        ? input.blocks
        : [{ type: "paragraph", content: "" }];

    insertPageBlocks(db, id, input.workspaceId, initialBlocks, now);

    const created = getPageById(db, id, input.workspaceId);
    if (!created) {
      throw new Error("생성된 페이지를 조회할 수 없습니다.");
    }
    return created;
  });
}

/**
 * 페이지 제목, 상위 페이지(계층 이동), 블록 배열을 트랜잭션 안에서 수정합니다.
 */
export function updatePage(
  db: DatabaseSync,
  id: string,
  input: UpdatePageInput,
  workspaceId?: string
): PageDetail | null {
  const existing = getPageById(db, id, workspaceId);
  if (!existing) {
    return null;
  }

  return runInTransaction(db, () => {
    if (input.parentPageId !== undefined) {
      assertValidParentPage(db, existing.workspaceId, input.parentPageId, id);
    }

    const now = new Date().toISOString();
    const assignments: string[] = [];
    const params: SQLInputValue[] = [];

    if (input.title !== undefined) {
      assignments.push("title = ?");
      params.push(normalizePageTitle(input.title));
    }

    if (input.parentPageId !== undefined) {
      assignments.push("parent_page_id = ?");
      params.push(input.parentPageId);
    }

    assignments.push("updated_at = ?");
    params.push(now);
    params.push(id, existing.workspaceId);

    db.prepare(
      `UPDATE pages SET ${assignments.join(", ")} WHERE id = ? AND workspace_id = ?`
    ).run(...params);

    if (input.blocks !== undefined) {
      db.prepare(
        "DELETE FROM page_blocks WHERE page_id = ? AND workspace_id = ?"
      ).run(id, existing.workspaceId);

      if (input.blocks.length > 0) {
        insertPageBlocks(db, id, existing.workspaceId, input.blocks, now);
      }
    }

    return getPageById(db, id, existing.workspaceId);
  });
}

/**
 * 페이지와 소속 하위 페이지·블록을 트랜잭션 안에서 연쇄 삭제합니다.
 */
export function deletePage(
  db: DatabaseSync,
  id: string,
  workspaceId?: string
): boolean {
  return runInTransaction(db, () => {
    const existing = getPageById(db, id, workspaceId);
    if (!existing) {
      return false;
    }

    const result = db
      .prepare("DELETE FROM pages WHERE id = ? AND workspace_id = ?")
      .run(id, existing.workspaceId);

    return Number(result.changes) > 0;
  });
}
