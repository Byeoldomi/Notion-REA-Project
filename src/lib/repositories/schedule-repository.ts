import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { runInTransaction } from "@/lib/db/transaction";
import {
  getWorkspaceById,
  WorkspaceNotFoundError,
} from "@/lib/repositories/workspace-repository";
import type {
  CreateScheduleInput,
  ScheduleFilter,
  ScheduleItem,
  ScheduleStatus,
  Tag,
  UpdateScheduleInput,
} from "@/types/schedule";

interface ScheduleRow {
  id: string;
  workspace_id: string;
  title: string;
  memo: string;
  status: ScheduleStatus;
  start_date: string;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  is_all_day: number;
  created_at: string;
  updated_at: string;
}

interface ScheduleTagJoinRow {
  schedule_id: string;
  id: string;
  workspace_id: string;
  name: string;
  color: string;
  created_at: string;
}

function mapScheduleRow(row: ScheduleRow, tags: Tag[]): ScheduleItem {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    title: row.title,
    memo: row.memo,
    status: row.status,
    startDate: row.start_date,
    endDate: row.end_date,
    startTime: row.start_time,
    endTime: row.end_time,
    isAllDay: row.is_all_day === 1,
    tags,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function fetchTagsByScheduleIds(
  db: DatabaseSync,
  scheduleIds: string[],
  workspaceId?: string
): Map<string, Tag[]> {
  const tagMap = new Map<string, Tag[]>();
  if (scheduleIds.length === 0) {
    return tagMap;
  }

  const placeholders = scheduleIds.map(() => "?").join(", ");
  const params: SQLInputValue[] = [...scheduleIds];
  let workspaceClause = "";
  if (workspaceId) {
    workspaceClause = " AND t.workspace_id = ?";
    params.push(workspaceId);
  }

  const rows = db
    .prepare(
      `SELECT st.schedule_id, t.id, t.workspace_id, t.name, t.color, t.created_at
       FROM schedule_tags st
       INNER JOIN tags t ON t.id = st.tag_id
       WHERE st.schedule_id IN (${placeholders})${workspaceClause}
       ORDER BY t.name ASC`
    )
    .all(...params) as unknown as ScheduleTagJoinRow[];

  for (const row of rows) {
    const existing = tagMap.get(row.schedule_id) ?? [];
    existing.push({
      id: row.id,
      workspaceId: row.workspace_id,
      name: row.name,
      color: row.color,
      createdAt: row.created_at,
    });
    tagMap.set(row.schedule_id, existing);
  }

  return tagMap;
}

function attachScheduleTags(
  db: DatabaseSync,
  scheduleId: string,
  workspaceId: string,
  tagIds: string[]
): void {
  if (tagIds.length === 0) {
    return;
  }

  const uniqueTagIds = Array.from(new Set(tagIds));
  const placeholders = uniqueTagIds.map(() => "?").join(", ");
  // 동일한 워크스페이스에 속한 태그만 연결해 공간 간 데이터 오염을 차단합니다.
  const existingTags = db
    .prepare(
      `SELECT id FROM tags WHERE workspace_id = ? AND id IN (${placeholders})`
    )
    .all(workspaceId, ...uniqueTagIds) as unknown as Array<{ id: string }>;

  const insertStmt = db.prepare(
    "INSERT OR IGNORE INTO schedule_tags (schedule_id, tag_id) VALUES (?, ?)"
  );
  for (const tag of existingTags) {
    insertStmt.run(scheduleId, tag.id);
  }
}

/**
 * 지정된 워크스페이스와 필터 조건에 맞는 일정 목록을 날짜·시간 오름차순으로 조회합니다.
 */
export function listSchedules(
  db: DatabaseSync,
  filter: ScheduleFilter
): ScheduleItem[] {
  const conditions: string[] = ["s.workspace_id = ?"];
  const params: SQLInputValue[] = [filter.workspaceId];

  if (filter.status) {
    conditions.push("s.status = ?");
    params.push(filter.status);
  }

  if (filter.tagId) {
    conditions.push(
      `EXISTS (
        SELECT 1
        FROM schedule_tags st
        INNER JOIN tags t ON t.id = st.tag_id
        WHERE st.schedule_id = s.id AND st.tag_id = ? AND t.workspace_id = ?
      )`
    );
    params.push(filter.tagId, filter.workspaceId);
  }

  if (filter.fromDate) {
    conditions.push("COALESCE(s.end_date, s.start_date) >= ?");
    params.push(filter.fromDate);
  }

  if (filter.toDate) {
    conditions.push("s.start_date <= ?");
    params.push(filter.toDate);
  }

  if (filter.search && filter.search.trim().length > 0) {
    const keyword = `%${filter.search.trim()}%`;
    conditions.push("(s.title LIKE ? OR s.memo LIKE ?)");
    params.push(keyword, keyword);
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;

  const rows = db
    .prepare(
      `SELECT s.id, s.workspace_id, s.title, s.memo, s.status, s.start_date, s.end_date,
              s.start_time, s.end_time, s.is_all_day, s.created_at, s.updated_at
       FROM schedules s
       ${whereClause}
       ORDER BY s.start_date ASC, COALESCE(s.start_time, '99:99') ASC, s.created_at ASC`
    )
    .all(...params) as unknown as ScheduleRow[];

  const tagMap = fetchTagsByScheduleIds(
    db,
    rows.map((row) => row.id),
    filter.workspaceId
  );

  return rows.map((row) => mapScheduleRow(row, tagMap.get(row.id) ?? []));
}

/**
 * ID로 단일 일정을 조회합니다. workspaceId가 지정되면 소속 공간 일치 여부도 함께 검증합니다.
 */
export function getScheduleById(
  db: DatabaseSync,
  id: string,
  workspaceId?: string
): ScheduleItem | null {
  const row = workspaceId
    ? (db
        .prepare(
          `SELECT id, workspace_id, title, memo, status, start_date, end_date,
                  start_time, end_time, is_all_day, created_at, updated_at
           FROM schedules
           WHERE id = ? AND workspace_id = ?`
        )
        .get(id, workspaceId) as unknown as ScheduleRow | undefined)
    : (db
        .prepare(
          `SELECT id, workspace_id, title, memo, status, start_date, end_date,
                  start_time, end_time, is_all_day, created_at, updated_at
           FROM schedules
           WHERE id = ?`
        )
        .get(id) as unknown as ScheduleRow | undefined);

  if (!row) {
    return null;
  }

  const tagMap = fetchTagsByScheduleIds(db, [row.id], row.workspace_id);
  return mapScheduleRow(row, tagMap.get(row.id) ?? []);
}

/**
 * 지정된 워크스페이스에 새 일정을 생성하고 태그 연결을 함께 저장합니다.
 */
export function createSchedule(
  db: DatabaseSync,
  input: CreateScheduleInput
): ScheduleItem {
  const workspace = getWorkspaceById(db, input.workspaceId);
  if (!workspace) {
    throw new WorkspaceNotFoundError(input.workspaceId);
  }

  const id = randomUUID();
  const now = new Date().toISOString();

  return runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO schedules (
        id, workspace_id, title, memo, status, start_date, end_date,
        start_time, end_time, is_all_day, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.workspaceId,
      input.title.trim(),
      input.memo ?? "",
      input.status ?? "todo",
      input.startDate,
      input.endDate ?? null,
      input.startTime ?? null,
      input.endTime ?? null,
      input.isAllDay === false ? 0 : 1,
      now,
      now
    );

    if (input.tagIds && input.tagIds.length > 0) {
      attachScheduleTags(db, id, input.workspaceId, input.tagIds);
    }

    const created = getScheduleById(db, id, input.workspaceId);
    if (!created) {
      throw new Error("생성된 일정을 조회할 수 없습니다.");
    }
    return created;
  });
}

/**
 * 기존 일정을 부분 수정합니다. 대상이 없거나 workspaceId가 불일치하면 null을 반환합니다.
 */
export function updateSchedule(
  db: DatabaseSync,
  id: string,
  input: UpdateScheduleInput,
  workspaceId?: string
): ScheduleItem | null {
  const existing = getScheduleById(db, id, workspaceId);
  if (!existing) {
    return null;
  }

  return runInTransaction(db, () => {
    const assignments: string[] = [];
    const params: SQLInputValue[] = [];

    if (input.title !== undefined) {
      assignments.push("title = ?");
      params.push(input.title.trim());
    }
    if (input.memo !== undefined) {
      assignments.push("memo = ?");
      params.push(input.memo);
    }
    if (input.status !== undefined) {
      assignments.push("status = ?");
      params.push(input.status);
    }
    if (input.startDate !== undefined) {
      assignments.push("start_date = ?");
      params.push(input.startDate);
    }
    if (input.endDate !== undefined) {
      assignments.push("end_date = ?");
      params.push(input.endDate);
    }
    if (input.startTime !== undefined) {
      assignments.push("start_time = ?");
      params.push(input.startTime);
    }
    if (input.endTime !== undefined) {
      assignments.push("end_time = ?");
      params.push(input.endTime);
    }
    if (input.isAllDay !== undefined) {
      assignments.push("is_all_day = ?");
      params.push(input.isAllDay ? 1 : 0);
    }

    assignments.push("updated_at = ?");
    params.push(new Date().toISOString());
    params.push(id, existing.workspaceId);

    db.prepare(
      `UPDATE schedules SET ${assignments.join(", ")} WHERE id = ? AND workspace_id = ?`
    ).run(...params);

    if (input.tagIds !== undefined) {
      db.prepare("DELETE FROM schedule_tags WHERE schedule_id = ?").run(id);
      if (input.tagIds.length > 0) {
        attachScheduleTags(db, id, existing.workspaceId, input.tagIds);
      }
    }

    return getScheduleById(db, id, existing.workspaceId);
  });
}

/**
 * ID로 일정을 삭제합니다. workspaceId가 지정되면 해당 공간의 일정인 경우에만 삭제합니다.
 */
export function deleteSchedule(
  db: DatabaseSync,
  id: string,
  workspaceId?: string
): boolean {
  const result = workspaceId
    ? db
        .prepare("DELETE FROM schedules WHERE id = ? AND workspace_id = ?")
        .run(id, workspaceId)
    : db.prepare("DELETE FROM schedules WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}
