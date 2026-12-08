import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/lib/db/client";
import { DEFAULT_WORKSPACE_ID } from "@/lib/db/schema";
import {
  createSchedule,
  deleteSchedule,
  getScheduleById,
  listSchedules,
  updateSchedule,
} from "@/lib/repositories/schedule-repository";
import {
  createTag,
  deleteTag,
  DuplicateTagError,
  getTagById,
  listTags,
} from "@/lib/repositories/tag-repository";
import {
  createWorkspace,
  deleteWorkspace,
  getActiveWorkspaceId,
  LastWorkspaceDeleteError,
  listWorkspaces,
  setActiveWorkspaceId,
  updateWorkspace,
  WorkspaceNotFoundError,
} from "@/lib/repositories/workspace-repository";

describe("워크스페이스·태그·일정 리포지토리 통합 검증", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = createDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });

  it("워크스페이스 생성·이름 수정·활성 전환을 처리하고 없는 공간 전환 시 예외를 발생시킨다", () => {
    const initial = listWorkspaces(db);
    expect(initial).toHaveLength(1);
    expect(getActiveWorkspaceId(db)).toBe(DEFAULT_WORKSPACE_ID);

    const projectWs = createWorkspace(db, { name: "개발 프로젝트" });
    expect(projectWs.name).toBe("개발 프로젝트");

    const renamed = updateWorkspace(db, projectWs.id, { name: "핵심 프로젝트" });
    expect(renamed?.name).toBe("핵심 프로젝트");

    expect(setActiveWorkspaceId(db, projectWs.id)).toBe(projectWs.id);
    expect(getActiveWorkspaceId(db)).toBe(projectWs.id);

    expect(() => setActiveWorkspaceId(db, "non-existent-ws")).toThrow(
      WorkspaceNotFoundError
    );
  });

  it("서로 다른 워크스페이스 간 일정·태그 데이터가 완전히 격리된다", () => {
    const wsA = DEFAULT_WORKSPACE_ID;
    const wsB = createWorkspace(db, { name: "학습 공간" }).id;

    // 동일한 이름의 태그를 각 워크스페이스에 독립 생성
    const tagA = createTag(db, { workspaceId: wsA, name: "중요" });
    const tagB = createTag(db, { workspaceId: wsB, name: "중요" });

    expect(tagA.id).not.toBe(tagB.id);
    expect(listTags(db, wsA).map((t) => t.id)).toEqual([tagA.id]);
    expect(listTags(db, wsB).map((t) => t.id)).toEqual([tagB.id]);

    // 동일 워크스페이스 내 중복 태그는 차단
    expect(() => createTag(db, { workspaceId: wsA, name: "중요" })).toThrow(
      DuplicateTagError
    );

    const schA = createSchedule(db, {
      workspaceId: wsA,
      title: "A 공간 일정",
      memo: "A 전용 메모",
      startDate: "2026-12-07",
      tagIds: [tagA.id],
    });

    // B 공간 일정 생성 시 A 공간 태그 ID를 전달해도 무시되어 격리됨
    const schB = createSchedule(db, {
      workspaceId: wsB,
      title: "B 공간 일정",
      memo: "B 전용 메모",
      startDate: "2026-12-07",
      tagIds: [tagA.id, tagB.id],
    });

    const listA = listSchedules(db, { workspaceId: wsA });
    const listB = listSchedules(db, { workspaceId: wsB });

    expect(listA.map((s) => s.id)).toEqual([schA.id]);
    expect(listB.map((s) => s.id)).toEqual([schB.id]);
    expect(listB[0].tags.map((t) => t.id)).toEqual([tagB.id]);

    // 타 워크스페이스 ID로 단건 조회·수정·삭제 차단 확인
    expect(getScheduleById(db, schA.id, wsB)).toBeNull();
    expect(updateSchedule(db, schA.id, { title: "변조" }, wsB)).toBeNull();
    expect(deleteSchedule(db, schA.id, wsB)).toBe(false);
    expect(getTagById(db, tagA.id, wsB)).toBeNull();
    expect(deleteTag(db, tagA.id, wsB)).toBe(false);
    expect(getScheduleById(db, schA.id, wsA)?.title).toBe("A 공간 일정");
  });

  it("워크스페이스 삭제 시 하위 일정·메모·태그·연결이 연쇄 삭제되고 타 공간 데이터는 보존된다", () => {
    const wsA = DEFAULT_WORKSPACE_ID;
    const wsB = createWorkspace(db, { name: "삭제 테스트 공간" }).id;

    const tagA = createTag(db, { workspaceId: wsA, name: "보존태그" });
    const schA = createSchedule(db, {
      workspaceId: wsA,
      title: "보존 일정",
      memo: "절대 삭제되면 안 됨",
      startDate: "2026-12-08",
      tagIds: [tagA.id],
    });

    const tagB = createTag(db, { workspaceId: wsB, name: "임시태그" });
    const schB = createSchedule(db, {
      workspaceId: wsB,
      title: "삭제될 일정",
      memo: "함께 삭제될 상세 메모",
      startDate: "2026-12-09",
      tagIds: [tagB.id],
    });

    // 활성 워크스페이스를 B로 전환한 상태에서 삭제
    setActiveWorkspaceId(db, wsB);
    const deleteResult = deleteWorkspace(db, wsB);

    expect(deleteResult).toEqual({
      deletedId: wsB,
      activeWorkspaceId: wsA,
    });
    expect(getActiveWorkspaceId(db)).toBe(wsA);

    // B 공간 데이터 고아 레코드 없이 완전 삭제 확인
    expect(getScheduleById(db, schB.id)).toBeNull();
    expect(getTagById(db, tagB.id)).toBeNull();
    const orphanJoin = db
      .prepare("SELECT COUNT(*) AS cnt FROM schedule_tags WHERE schedule_id = ?")
      .get(schB.id) as { cnt: number };
    expect(orphanJoin.cnt).toBe(0);

    // A 공간 데이터 100% 보존 확인
    expect(listSchedules(db, { workspaceId: wsA }).map((s) => s.id)).toEqual([
      schA.id,
    ]);
    expect(listTags(db, wsA).map((t) => t.id)).toEqual([tagA.id]);
  });

  it("마지막 1개 남은 워크스페이스 삭제 시 LastWorkspaceDeleteError로 차단한다", () => {
    const workspaces = listWorkspaces(db);
    expect(workspaces).toHaveLength(1);

    createSchedule(db, {
      workspaceId: workspaces[0].id,
      title: "기본 공간 일정",
      startDate: "2026-12-07",
    });

    expect(() => deleteWorkspace(db, workspaces[0].id)).toThrow(
      LastWorkspaceDeleteError
    );
    expect(listWorkspaces(db)).toHaveLength(1);
    expect(listSchedules(db, { workspaceId: workspaces[0].id })).toHaveLength(1);
  });

  it("일정 생성·수정·필터링·삭제가 지정된 워크스페이스 내에서 정상 동작한다", () => {
    const wsId = DEFAULT_WORKSPACE_ID;
    const tagDev = createTag(db, { workspaceId: wsId, name: "개발" });
    const tagLife = createTag(db, { workspaceId: wsId, name: "생활" });

    createSchedule(db, {
      workspaceId: wsId,
      title: "API 엔드포인트 작성",
      memo: "SQLite 연동",
      startDate: "2026-12-05",
      status: "done",
      tagIds: [tagDev.id],
    });

    const target = createSchedule(db, {
      workspaceId: wsId,
      title: "테스트 코드 보강",
      memo: "Vitest 커버리지 확인",
      startDate: "2026-12-07",
      status: "in_progress",
      tagIds: [tagDev.id],
    });

    createSchedule(db, {
      workspaceId: wsId,
      title: "장보기",
      memo: "주말 식재료",
      startDate: "2026-12-12",
      status: "todo",
      tagIds: [tagLife.id],
    });

    expect(
      listSchedules(db, { workspaceId: wsId, status: "in_progress" }).map(
        (s) => s.id
      )
    ).toEqual([target.id]);

    expect(
      listSchedules(db, { workspaceId: wsId, tagId: tagLife.id })
    ).toHaveLength(1);

    expect(
      listSchedules(db, {
        workspaceId: wsId,
        fromDate: "2026-12-06",
        toDate: "2026-12-10",
      }).map((s) => s.id)
    ).toEqual([target.id]);

    expect(
      listSchedules(db, { workspaceId: wsId, search: "Vitest" }).map(
        (s) => s.id
      )
    ).toEqual([target.id]);

    const updated = updateSchedule(db, target.id, {
      title: "수정된 제목",
      status: "done",
      memo: "완료 메모",
      tagIds: [tagLife.id],
    });
    expect(updated?.title).toBe("수정된 제목");
    expect(updated?.status).toBe("done");
    expect(updated?.tags.map((t) => t.id)).toEqual([tagLife.id]);

    expect(deleteSchedule(db, target.id, wsId)).toBe(true);
    expect(getScheduleById(db, target.id)).toBeNull();
  });
});
