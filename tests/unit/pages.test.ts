import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/lib/db/client";
import { DEFAULT_WORKSPACE_ID } from "@/lib/db/schema";
import {
  CircularPageReferenceError,
  createPage,
  deletePage,
  getPageById,
  InvalidParentPageError,
  listPages,
  updatePage,
} from "@/lib/repositories/page-repository";
import {
  createWorkspace,
  deleteWorkspace,
} from "@/lib/repositories/workspace-repository";

describe("문서(페이지·블록) 계층 리포지토리 통합 검증", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = createDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });

  it("페이지·하위 페이지·6종 기본 블록 CRUD와 블록 순서를 정확히 저장한다", () => {
    const root = createPage(db, {
      workspaceId: DEFAULT_WORKSPACE_ID,
      title: "프로젝트 기획서",
      blocks: [
        { type: "heading1", content: "개요" },
        { type: "paragraph", content: "로컬 문서 정리" },
        { type: "bullet_list", content: "핵심 요구사항" },
        { type: "todo", content: "초안 작성", checked: true },
        { type: "code", content: "const ok = true;" },
        { type: "divider", content: "" },
      ],
    });

    expect(root.title).toBe("프로젝트 기획서");
    expect(root.parentPageId).toBeNull();
    expect(root.blocks.map((b) => b.type)).toEqual([
      "heading1",
      "paragraph",
      "bullet_list",
      "todo",
      "code",
      "divider",
    ]);
    expect(root.blocks[3].checked).toBe(true);
    expect(root.blocks.map((b) => b.sortOrder)).toEqual([0, 1, 2, 3, 4, 5]);

    const child = createPage(db, {
      workspaceId: DEFAULT_WORKSPACE_ID,
      parentPageId: root.id,
      title: "세부 일정 메모",
    });

    expect(child.parentPageId).toBe(root.id);
    expect(child.blocks).toHaveLength(1);
    expect(child.blocks[0].type).toBe("paragraph");

    const updated = updatePage(
      db,
      child.id,
      {
        title: "수정된 하위 페이지",
        blocks: [
          { type: "heading2", content: "체크 항목" },
          { type: "todo", content: "검증 완료", checked: false },
        ],
      },
      DEFAULT_WORKSPACE_ID
    );

    expect(updated?.title).toBe("수정된 하위 페이지");
    expect(updated?.blocks).toHaveLength(2);
    expect(updated?.blocks[0].type).toBe("heading2");
    expect(updated?.blocks[1].content).toBe("검증 완료");

    const pages = listPages(db, DEFAULT_WORKSPACE_ID);
    expect(pages.map((p) => p.id)).toEqual([root.id, child.id]);
  });

  it("서로 다른 워크스페이스 간 페이지와 블록 데이터가 완전히 격리된다", () => {
    const wsA = DEFAULT_WORKSPACE_ID;
    const wsB = createWorkspace(db, { name: "업무 공간" }).id;

    const pageA = createPage(db, {
      workspaceId: wsA,
      title: "A 공간 비밀 노트",
      blocks: [{ type: "paragraph", content: "A 전용 본문" }],
    });

    const pageB = createPage(db, {
      workspaceId: wsB,
      title: "B 공간 회의록",
      blocks: [{ type: "paragraph", content: "B 전용 본문" }],
    });

    expect(listPages(db, wsA).map((p) => p.id)).toEqual([pageA.id]);
    expect(listPages(db, wsB).map((p) => p.id)).toEqual([pageB.id]);

    // 타 공간 ID로 단건 조회·수정·삭제 차단
    expect(getPageById(db, pageA.id, wsB)).toBeNull();
    expect(
      updatePage(db, pageA.id, { title: "외부 변조" }, wsB)
    ).toBeNull();
    expect(deletePage(db, pageA.id, wsB)).toBe(false);

    // 타 공간 페이지를 상위 페이지로 지정하는 교차 참조 차단
    expect(() =>
      createPage(db, {
        workspaceId: wsB,
        parentPageId: pageA.id,
        title: "교차 하위 페이지",
      })
    ).toThrow(InvalidParentPageError);

    expect(getPageById(db, pageA.id, wsA)?.title).toBe("A 공간 비밀 노트");
  });

  it("상위 페이지 삭제 시 다단계 하위 페이지와 블록이 고아 데이터 없이 연쇄 삭제된다", () => {
    const wsA = DEFAULT_WORKSPACE_ID;
    const wsB = createWorkspace(db, { name: "보존 공간" }).id;

    const parent = createPage(db, {
      workspaceId: wsA,
      title: "상위 페이지",
      blocks: [{ type: "paragraph", content: "상위 본문" }],
    });
    const child = createPage(db, {
      workspaceId: wsA,
      parentPageId: parent.id,
      title: "자식 페이지",
      blocks: [{ type: "todo", content: "자식 할 일", checked: false }],
    });
    const grandChild = createPage(db, {
      workspaceId: wsA,
      parentPageId: child.id,
      title: "손자 페이지",
      blocks: [{ type: "code", content: "console.log('child');" }],
    });

    const unrelatedA = createPage(db, {
      workspaceId: wsA,
      title: "같은 공간 다른 루트 문서",
    });
    const unrelatedB = createPage(db, {
      workspaceId: wsB,
      title: "다른 공간 문서",
    });

    expect(deletePage(db, parent.id, wsA)).toBe(true);

    expect(getPageById(db, parent.id)).toBeNull();
    expect(getPageById(db, child.id)).toBeNull();
    expect(getPageById(db, grandChild.id)).toBeNull();

    const remainingBlocks = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM page_blocks WHERE page_id IN (?, ?, ?)"
      )
      .get(parent.id, child.id, grandChild.id) as { cnt: number };
    expect(remainingBlocks.cnt).toBe(0);

    expect(listPages(db, wsA).map((p) => p.id)).toEqual([unrelatedA.id]);
    expect(listPages(db, wsB).map((p) => p.id)).toEqual([unrelatedB.id]);
  });

  it("워크스페이스 삭제 시 소속된 모든 페이지·블록이 연쇄 삭제되고 타 공간 문서는 보존된다", () => {
    const wsA = DEFAULT_WORKSPACE_ID;
    const wsB = createWorkspace(db, { name: "삭제될 공간" }).id;

    const keepPage = createPage(db, {
      workspaceId: wsA,
      title: "보존 문서",
      blocks: [{ type: "paragraph", content: "유지 내용" }],
    });
    const removeRoot = createPage(db, {
      workspaceId: wsB,
      title: "삭제될 루트",
    });
    const removeChild = createPage(db, {
      workspaceId: wsB,
      parentPageId: removeRoot.id,
      title: "삭제될 하위",
    });

    deleteWorkspace(db, wsB);

    expect(getPageById(db, removeRoot.id)).toBeNull();
    expect(getPageById(db, removeChild.id)).toBeNull();
    const orphanBlocks = db
      .prepare("SELECT COUNT(*) AS cnt FROM page_blocks WHERE workspace_id = ?")
      .get(wsB) as { cnt: number };
    expect(orphanBlocks.cnt).toBe(0);

    expect(getPageById(db, keepPage.id, wsA)?.blocks[0].content).toBe(
      "유지 내용"
    );
  });

  it("자기 자신 또는 자신의 하위 페이지를 상위 페이지로 지정하는 순환 참조를 차단한다", () => {
    const root = createPage(db, {
      workspaceId: DEFAULT_WORKSPACE_ID,
      title: "루트",
    });
    const child = createPage(db, {
      workspaceId: DEFAULT_WORKSPACE_ID,
      parentPageId: root.id,
      title: "자식",
    });
    const grandChild = createPage(db, {
      workspaceId: DEFAULT_WORKSPACE_ID,
      parentPageId: child.id,
      title: "손자",
    });

    // 1. 자기 자신을 부모로 지정 시도 차단
    expect(() =>
      updatePage(db, root.id, { parentPageId: root.id }, DEFAULT_WORKSPACE_ID)
    ).toThrow(CircularPageReferenceError);

    // 2. 직계 자식을 부모로 지정 시도 차단
    expect(() =>
      updatePage(db, root.id, { parentPageId: child.id }, DEFAULT_WORKSPACE_ID)
    ).toThrow(CircularPageReferenceError);

    // 3. 손자 페이지를 부모로 지정하는 다단계 순환 참조 차단
    expect(() =>
      updatePage(
        db,
        root.id,
        { parentPageId: grandChild.id },
        DEFAULT_WORKSPACE_ID
      )
    ).toThrow(CircularPageReferenceError);

    expect(getPageById(db, root.id)?.parentPageId).toBeNull();
  });
});
